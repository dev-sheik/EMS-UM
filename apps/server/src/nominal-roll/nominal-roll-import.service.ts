import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { studentSemester, type NominalRollFilter, type RollImportError, type RollImportResult } from '@ems/shared';
import { cellText, norm } from '../common/import-helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** The column names people use for each field; spelling and spacing do not matter. */
const ALIASES = {
  student: ['registerno', 'registernumber', 'regno', 'registrationno', 'admissionno', 'admissionnumber'],
  code: ['subjectcode', 'code', 'coursecode', 'papercode'],
  year: ['subjectyear', 'year', 'academicyear', 'offeredyear', 'subjectacademicyear'],
  kind: ['kind', 'type', 'category', 'arrearorimprovement', 'registrationtype'],
} as const;

const parseKind = (text: string): 'ARREAR' | 'IMPROVEMENT' | null => {
  const t = text.trim().toLowerCase();
  if (t === '' || t === 'arrear' || t === 'a') return 'ARREAR';
  if (t === 'improvement' || t === 'imp' || t === 'i') return 'IMPROVEMENT';
  return null;
};

interface ParsedRow {
  row: number;
  student: string;
  code: string;
  year: string;
  kind: string;
}

@Injectable()
export class NominalRollImportService {
  constructor(private readonly prisma: PrismaService) {}

  /** A blank workbook with the columns this upload reads, and one example row. */
  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Arrears');
    sheet.addRow(['Register no', 'Subject code', 'Subject year', 'Kind']).font = { bold: true };
    sheet.addRow(['21CE014', 'CE305', 2024, 'Arrear']);
    [18, 16, 14, 14].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    const notes = workbook.addWorksheet('How to fill this in');
    notes.addRows([
      ['Register no', "The student's register number (or admission number). The student must be in the batch and branch chosen on the screen."],
      ['Subject code', 'The code of the subject, as in Setup → Subjects.'],
      ['Subject year', 'The academic year the subject was offered. Needed when the same code exists in more than one year.'],
      ['Kind', 'Arrear or Improvement. Empty means Arrear.'],
    ]);
    notes.getColumn(1).width = 16;
    notes.getColumn(2).width = 100;
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /**
   * Adds arrear and improvement subjects from a workbook to the roll for the cycle, batch and branch. With dryRun the
   * file is only checked. Nothing is added when any row has an error, unless skipInvalid is set (then only the good rows are).
   */
  async run(buffer: Buffer, filter: NominalRollFilter, dryRun: boolean, skipInvalid: boolean, actorId: number): Promise<RollImportResult> {
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) {
      throw new BadRequestException('Choose the exam cycle, batch and programme / branch first.');
    }
    const { cycleId, batchYear, branchId } = { cycleId: filter.cycleId, batchYear: filter.batchYear, branchId: filter.branchId };
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');

    const rows = await this.read(buffer);
    const [students, subjects] = await Promise.all([
      this.prisma.student.findMany({ where: { academicYear: batchYear, branchId } }),
      this.prisma.subject.findMany({ where: { branchId }, select: { id: true, code: true, academicYear: true } }),
    ]);
    const byStudent = new Map<string, (typeof students)[number]>();
    for (const s of students) {
      byStudent.set(s.admissionNo.toLowerCase(), s);
      if (s.registerNo) byStudent.set(s.registerNo.toLowerCase(), s);
    }
    const existing = await this.prisma.nominalRollSubject.findMany({
      where: { rollStudent: { roll: { cycleId, batchYear, branchId } } },
      select: { subjectId: true, rollStudent: { select: { studentId: true } } },
    });
    const has = new Set(existing.map((e) => `${e.rollStudent.studentId}:${e.subjectId}`));

    const errors: RollImportError[] = [];
    const good: { studentId: number; subjectId: number; kind: 'ARREAR' | 'IMPROVEMENT' }[] = [];
    const seen = new Set<string>();
    let alreadyRegistered = 0;
    for (const r of rows) {
      const fail = (message: string) => errors.push({ row: r.row, message });
      if (r.student === '') {
        fail('Register no is empty.');
        continue;
      }
      const student = byStudent.get(r.student.toLowerCase());
      if (!student) {
        fail(`"${r.student}" is not a student of this batch and branch.`);
        continue;
      }
      if (r.code === '') {
        fail('Subject code is empty.');
        continue;
      }
      const kind = parseKind(r.kind);
      if (!kind) {
        fail(`Kind "${r.kind}" must be Arrear or Improvement.`);
        continue;
      }
      let matches = subjects.filter((s) => s.code.toLowerCase() === r.code.toLowerCase());
      if (r.year !== '') matches = matches.filter((s) => String(s.academicYear) === r.year);
      const subject = matches[0];
      if (!subject) {
        fail(`No subject "${r.code}"${r.year ? ` for ${r.year}` : ''} in this branch.`);
        continue;
      }
      if (matches.length > 1) {
        fail(`Subject "${r.code}" exists in more than one year (${matches.map((m) => m.academicYear).join(', ')}). Fill in the subject year.`);
        continue;
      }
      const key = `${student.id}:${subject.id}`;
      if (seen.has(key)) {
        fail(`"${r.student}" and "${r.code}" are listed twice.`);
        continue;
      }
      seen.add(key);
      if (has.has(key)) {
        alreadyRegistered++;
        continue;
      }
      good.push({ studentId: student.id, subjectId: subject.id, kind });
    }

    const result: RollImportResult = { dryRun, committed: false, totalRows: rows.length, validRows: good.length + alreadyRegistered, alreadyRegistered, errors };
    if (dryRun || (errors.length > 0 && !skipInvalid) || good.length === 0) return result;

    await this.prisma.$transaction(async (tx) => {
      const roll = await tx.nominalRoll.upsert({
        where: { cycleId_batchYear_branchId: { cycleId, batchYear, branchId } },
        create: { cycleId, batchYear, branchId, generatedById: actorId },
        update: { generatedAt: new Date(), generatedById: actorId },
      });
      const rollStudentId = new Map<number, number>();
      for (const student of students.filter((s) => good.some((g) => g.studentId === s.id))) {
        const row = await tx.nominalRollStudent.upsert({
          where: { rollId_studentId: { rollId: roll.id, studentId: student.id } },
          create: { rollId: roll.id, studentId: student.id, semesterNo: studentSemester(cycle, student.academicYear, student.semesterAdmitted) },
          update: {},
        });
        rollStudentId.set(student.id, row.id);
      }
      await tx.nominalRollSubject.createMany({
        data: good.map((g) => ({ rollStudentId: rollStudentId.get(g.studentId) as number, subjectId: g.subjectId, kind: g.kind, origin: 'MANUAL' as const })),
        skipDuplicates: true,
      });
      await tx.auditLog.create({
        data: { userId: actorId, action: 'NOMINAL_ROLL_IMPORTED', entity: 'nominal_roll', entityId: String(roll.id), details: { cycleId, batchYear, branchId, added: good.length, rowsWithErrors: errors.length } },
      });
    });
    return { ...result, committed: true };
  }

  /** The rows of the first sheet that has a student and a subject code column. */
  private async read(buffer: Buffer): Promise<ParsedRow[]> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('That file could not be read. Upload an Excel workbook (.xlsx).');
    }
    for (const sheet of workbook.worksheets) {
      const columns = new Map<string, number>();
      sheet.getRow(1).eachCell((cell, col) => columns.set(norm(cellText(cell.value)), col));
      const find = (names: readonly string[]) => names.map((n) => columns.get(n)).find((c) => c !== undefined);
      const student = find(ALIASES.student);
      const code = find(ALIASES.code);
      if (student === undefined || code === undefined) continue;
      const year = find(ALIASES.year);
      const kind = find(ALIASES.kind);
      const out: ParsedRow[] = [];
      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const parsed: ParsedRow = {
          row: rowNumber,
          student: cellText(row.getCell(student).value),
          code: cellText(row.getCell(code).value),
          year: year === undefined ? '' : cellText(row.getCell(year).value),
          kind: kind === undefined ? '' : cellText(row.getCell(kind).value),
        };
        if (parsed.student !== '' || parsed.code !== '') out.push(parsed);
      });
      if (out.length > 5000) throw new BadRequestException('A file can hold up to 5000 rows.');
      return out;
    }
    throw new BadRequestException('The workbook needs a header row with at least "Register no" and "Subject code".');
  }
}
