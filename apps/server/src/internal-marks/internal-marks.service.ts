import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  markText,
  parseMarkText,
  type MarkCell,
  type MarksData,
  type MarksFilter,
  type MarksImportError,
  type MarksImportResult,
  type MarksSaveInput,
  type MarksScreen,
  type MarksStudent,
  type MarksSubject,
} from '@ems/shared';
import { cellText, norm } from '../common/import-helpers.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { semesterCycles, toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const STUDENT_COLUMNS = ['registerno', 'registernumber', 'regno', 'registrationno', 'admissionno', 'admissionnumber'];

interface Pending {
  studentId: number;
  subjectId: number;
  cell: MarkCell;
}

/** Internal marks of the students on a nominal roll: one mark, AB or AS per student and subject. */
@Injectable()
export class InternalMarksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
  ) {}

  async screen(filter: MarksFilter): Promise<MarksScreen> {
    const [allCycles, branches, batchRows] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
      // The batches kept under Setup → Entity Setting.
      this.lookups.batches(),
    ]);
    const { cycles, chosen } = semesterCycles(allCycles, filter.cycleId);
    const batches = batchRows;
    const batchYear = filter.batchYear ?? batches.find((b) => chosen === undefined || b <= chosen.year) ?? batches[0] ?? null;
    const data = await this.data({
      cycleId: chosen?.id ?? null,
      batchYear,
      // Starts on the first branch of the batch (as Programmes & Branches lists it).
      branchId: filter.branchId ?? (branches.find((b) => batchYear !== null && b.batches.includes(batchYear)) ?? branches[0])?.id ?? null,
      section: filter.section,
    });
    return { ...data, cycles: cycles.map(toCycleOption), branches, batches };
  }

  async data(filter: MarksFilter): Promise<MarksData> {
    const decimals = await this.decimals();
    const empty: MarksData = { filter, rollExists: false, subjects: [], students: [], sections: [], decimals };
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) return empty;
    const roll = await this.prisma.nominalRoll.findUnique({
      where: { cycleId_batchYear_branchId: { cycleId: filter.cycleId, batchYear: filter.batchYear, branchId: filter.branchId } },
      include: {
        students: {
          include: { student: { select: { name: true, registerNo: true, admissionNo: true, section: true } }, subjects: { select: { subjectId: true } } },
        },
      },
    });
    if (!roll) return empty;

    const sections = [...new Set(roll.students.map((s) => s.student.section).filter((s) => s !== ''))].sort();
    const inRoll = roll.students.filter((s) => filter.section === '' || s.student.section.toLowerCase() === filter.section.toLowerCase());
    const subjectIds = [...new Set(inRoll.flatMap((s) => s.subjects.map((x) => x.subjectId)))];
    const [subjects, marks] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: subjectIds } }, orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }] }),
      this.prisma.internalMark.findMany({ where: { cycleId: filter.cycleId, studentId: { in: inRoll.map((s) => s.studentId) }, subjectId: { in: subjectIds } } }),
    ]);
    const byStudent = new Map<number, Record<number, MarkCell>>();
    for (const m of marks) {
      const row = byStudent.get(m.studentId) ?? {};
      row[m.subjectId] = { status: m.status, mark: m.mark === null ? null : Number(m.mark) };
      byStudent.set(m.studentId, row);
    }
    const students: MarksStudent[] = inRoll
      .map((s) => ({
        studentId: s.studentId,
        registerNo: s.student.registerNo ?? s.student.admissionNo,
        name: s.student.name,
        section: s.student.section,
        subjectIds: s.subjects.map((x) => x.subjectId),
        marks: byStudent.get(s.studentId) ?? {},
      }))
      .sort((a, b) => a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true }));
    const columns: MarksSubject[] = subjects.map((s) => ({ id: s.id, code: s.code, name: s.name, semesterNo: s.semesterNo, internalMax: s.internalMax }));
    return { filter, rollExists: true, subjects: columns, students, sections, decimals };
  }

  /** Saves the given cells. A cell set to NONE removes the saved mark. Nothing is saved when any cell is refused. */
  async save(input: MarksSaveInput, filter: MarksFilter, actorId: number): Promise<MarksData> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const decimals = await this.decimals();
    const { pending, errors } = await this.check(
      input.cycleId,
      input.entries.map((e, i) => ({ row: i + 1, studentId: e.studentId, subjectId: e.subjectId, cell: { status: e.status, mark: e.mark } as MarkCell })),
      decimals,
    );
    if (errors.length > 0) throw new BadRequestException(errors.slice(0, 5).map((e) => e.message));
    await this.commit(input.cycleId, pending, actorId, 'INTERNAL_MARKS_SAVED');
    return this.data({ ...filter, cycleId: input.cycleId });
  }

  /** A workbook with the students down the side and a column per subject; the mark cells are empty. */
  async template(filter: MarksFilter): Promise<Buffer> {
    return this.workbook(await this.data(filter), false);
  }

  async export(filter: MarksFilter): Promise<Buffer> {
    return this.workbook(await this.data(filter), true);
  }

  /** Reads a filled template. Empty cells change nothing. With dryRun the file is only checked. */
  async importFile(buffer: Buffer, filter: MarksFilter, dryRun: boolean, skipInvalid: boolean, actorId: number): Promise<MarksImportResult> {
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) {
      throw new BadRequestException('Choose the exam cycle, batch and programme / branch first.');
    }
    const cycleId = filter.cycleId;
    const data = await this.data({ ...filter, section: '' });
    if (!data.rollExists) throw new BadRequestException('There is no saved nominal roll for this cycle, batch and branch.');
    const byRegister = new Map(data.students.map((s) => [s.registerNo.toLowerCase(), s]));
    const bySubject = new Map(data.subjects.map((s) => [norm(s.code), s]));

    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('That file could not be read. Upload an Excel workbook (.xlsx).');
    }
    const sheet = workbook.worksheets[0];
    if (!sheet) throw new BadRequestException('The workbook is empty.');
    let studentCol: number | undefined;
    const subjectCols = new Map<number, MarksSubject>();
    sheet.getRow(1).eachCell((cell, col) => {
      const key = norm(cellText(cell.value));
      if (STUDENT_COLUMNS.includes(key)) studentCol = col;
      else if (bySubject.has(key)) subjectCols.set(col, bySubject.get(key) as MarksSubject);
    });
    if (studentCol === undefined) throw new BadRequestException('The first row needs a "Register no" column.');
    if (subjectCols.size === 0) throw new BadRequestException('No column heading matches a subject code of this roll. Use Export Blank to get the layout.');

    const errors: MarksImportError[] = [];
    const rows: { row: number; studentId: number; subjectId: number; cell: MarkCell }[] = [];
    let totalRows = 0;
    const decimals = data.decimals;
    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const register = cellText(row.getCell(studentCol as number).value);
      if (register === '') return;
      totalRows++;
      const student = byRegister.get(register.toLowerCase());
      if (!student) {
        errors.push({ row: rowNumber, message: `"${register}" is not on this roll.` });
        return;
      }
      for (const [col, subject] of subjectCols) {
        const text = cellText(row.getCell(col).value);
        if (text === '') continue;
        const parsed = parseMarkText(text, decimals);
        if ('error' in parsed) errors.push({ row: rowNumber, message: `${register} · ${subject.code}: ${parsed.error}` });
        else rows.push({ row: rowNumber, studentId: student.studentId, subjectId: subject.id, cell: parsed.cell });
      }
    });
    if (totalRows > 5000) throw new BadRequestException('A file can hold up to 5000 rows.');

    const checked = await this.check(cycleId, rows, decimals);
    errors.push(...checked.errors);
    // A mark equal to the saved one is not a change.
    const saved = new Map(data.students.map((s) => [s.studentId, s.marks]));
    const changed = checked.pending.filter((p) => markText(saved.get(p.studentId)?.[p.subjectId]) !== markText(p.cell));
    const result: MarksImportResult = { dryRun, committed: false, totalRows, validMarks: changed.length, unchanged: checked.pending.length - changed.length, errors };
    if (dryRun || (errors.length > 0 && !skipInvalid) || changed.length === 0) return result;
    await this.commit(cycleId, changed, actorId, 'INTERNAL_MARKS_IMPORTED');
    return { ...result, committed: true };
  }

  /** Each cell must belong to a student registered for the subject, and a mark cannot exceed the internal maximum. */
  private async check(
    cycleId: number,
    rows: { row: number; studentId: number; subjectId: number; cell: MarkCell }[],
    decimals: number,
  ): Promise<{ pending: Pending[]; errors: MarksImportError[] }> {
    const studentIds = [...new Set(rows.map((r) => r.studentId))];
    const subjectIds = [...new Set(rows.map((r) => r.subjectId))];
    const [registrations, subjects, students] = await Promise.all([
      this.prisma.nominalRollSubject.findMany({
        where: { rollStudent: { roll: { cycleId }, studentId: { in: studentIds } }, subjectId: { in: subjectIds } },
        select: { subjectId: true, rollStudent: { select: { studentId: true } } },
      }),
      this.prisma.subject.findMany({ where: { id: { in: subjectIds } }, select: { id: true, code: true, internalMax: true } }),
      this.prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, registerNo: true, admissionNo: true } }),
    ]);
    const registered = new Set(registrations.map((r) => `${r.rollStudent.studentId}:${r.subjectId}`));
    const subjectOf = new Map(subjects.map((s) => [s.id, s]));
    const nameOf = new Map(students.map((s) => [s.id, s.registerNo ?? s.admissionNo]));
    const factor = 10 ** decimals;
    const errors: MarksImportError[] = [];
    const pending: Pending[] = [];
    for (const r of rows) {
      const subject = subjectOf.get(r.subjectId);
      const who = `${nameOf.get(r.studentId) ?? r.studentId} · ${subject?.code ?? r.subjectId}`;
      if (!registered.has(`${r.studentId}:${r.subjectId}`)) {
        errors.push({ row: r.row, message: `${who}: the student is not registered for this subject in this cycle.` });
        continue;
      }
      const mark = r.cell.mark === null ? null : Math.round(r.cell.mark * factor) / factor;
      if (r.cell.status === 'MARK' && subject?.internalMax != null && (mark ?? 0) > subject.internalMax) {
        errors.push({ row: r.row, message: `${who}: ${mark} is above the internal maximum of ${subject.internalMax}.` });
        continue;
      }
      pending.push({ studentId: r.studentId, subjectId: r.subjectId, cell: { status: r.cell.status, mark: r.cell.status === 'MARK' ? mark : null } });
    }
    return { pending, errors };
  }

  private async commit(cycleId: number, pending: Pending[], actorId: number, action: string): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        for (const p of pending) {
          const key = { cycleId_studentId_subjectId: { cycleId, studentId: p.studentId, subjectId: p.subjectId } };
          if (p.cell.status === 'NONE') {
            await tx.internalMark.deleteMany({ where: { cycleId, studentId: p.studentId, subjectId: p.subjectId } });
            continue;
          }
          const data = { status: p.cell.status, mark: p.cell.mark, updatedById: actorId };
          await tx.internalMark.upsert({ where: key, create: { cycleId, studentId: p.studentId, subjectId: p.subjectId, ...data }, update: data });
        }
        await tx.auditLog.create({ data: { userId: actorId, action, entity: 'exam_cycle', entityId: String(cycleId), details: { marks: pending.length } } });
      },
      { timeout: 60_000 },
    );
  }

  private async workbook(data: MarksData, withMarks: boolean): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Internal marks');
    sheet.addRow(['Register no', 'Name', ...data.subjects.map((s) => (s.internalMax === null ? s.code : `${s.code} (max ${s.internalMax})`))]).font = { bold: true };
    for (const s of data.students) {
      sheet.addRow([s.registerNo, s.name, ...data.subjects.map((sub) => (s.subjectIds.includes(sub.id) && withMarks ? markText(s.marks[sub.id]) : ''))]);
    }
    [16, 30, ...data.subjects.map(() => 14)].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
    const notes = workbook.addWorksheet('How to fill this in');
    notes.addRows([
      ['Marks', 'Enter the mark as a number, AB for absent or AS for shortage of attendance. A mark cannot be above the maximum in the column heading.'],
      ['Headings', 'Leave the first row as it is: Register no and the subject codes are used to match the marks. The text in brackets is ignored.'],
      ['Empty cells', 'An empty cell changes nothing when the file is imported.'],
    ]);
    notes.getColumn(1).width = 14;
    notes.getColumn(2).width = 110;
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async decimals(): Promise<number> {
    const value = await this.settings.get('exam.decimals.marks');
    return typeof value === 'number' && value >= 0 && value <= 2 ? value : 0;
  }
}
