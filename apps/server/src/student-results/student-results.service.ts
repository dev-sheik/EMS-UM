import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  computeResult,
  externalText,
  markText,
  type ExternalCell,
  type MarkCell,
  type ResultRow,
  type ResultsSaveInput,
  type ResultsScreen,
  type SemesterGradeBand,
  type SpecialGrades,
  type StudentResults,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const num = (d: Prisma.Decimal | null) => (d === null ? null : Number(d));
const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() !== '' ? v : fallback);

/** One student's marks and results for an exam cycle: internal and end semester marks, total, grade and result per subject. */
@Injectable()
export class StudentResultsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async screen(): Promise<ResultsScreen> {
    const cycles = await this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] });
    return { cycles: cycles.map(toCycleOption) };
  }

  /** The student whose register number, roll number or admission number is `query`, and who is on the cycle's nominal roll. */
  async get(cycleId: number, query: string): Promise<StudentResults> {
    const q = query.trim();
    if (q === '') throw new BadRequestException('Enter a register number or roll number.');
    const rollRows = await this.prisma.nominalRollStudent.findMany({
      where: {
        roll: { cycleId },
        student: { OR: [{ registerNo: { equals: q, mode: 'insensitive' } }, { rollNo: { equals: q, mode: 'insensitive' } }, { admissionNo: { equals: q, mode: 'insensitive' } }] },
      },
      include: { student: { include: { branch: { select: { name: true } } } }, subjects: { select: { subjectId: true } } },
    });
    const students = [...new Map(rollRows.map((r) => [r.studentId, r])).values()];
    if (students.length === 0) throw new NotFoundException(`No student with register or roll number "${q}" is on the nominal roll of this exam cycle.`);
    if (students.length > 1) throw new BadRequestException(`More than one student has the number "${q}". Use the register number.`);
    const roll = students[0]!;
    return this.build(cycleId, roll);
  }

  async save(input: ResultsSaveInput, actorId: number): Promise<StudentResults> {
    const publication = await this.prisma.resultPublication.findUnique({ where: { cycleId: input.cycleId } });
    if (publication?.published) throw new ConflictException('The results of this exam cycle are published, so marks cannot be changed. Unpublish them under Setup → Result Publication first.');
    const rollStudent = await this.prisma.nominalRollStudent.findFirst({
      where: { roll: { cycleId: input.cycleId }, studentId: input.studentId },
      include: { student: { include: { branch: { select: { name: true } } } }, subjects: { select: { subjectId: true } } },
    });
    if (!rollStudent) throw new NotFoundException('That student is not on the nominal roll of this exam cycle.');
    const decimals = await this.decimals();
    const subjectIds = new Set(rollStudent.subjects.map((s) => s.subjectId));
    const touched = [...new Set([...input.internal, ...input.external, ...input.attendance].map((e) => e.subjectId))];
    if (touched.some((id) => !subjectIds.has(id))) throw new BadRequestException('A subject is not registered for this student in this cycle. Reload the screen.');

    const [subjects, internalNow, externalNow] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: touched } }, select: { id: true, code: true, internalMax: true, externalMax: true } }),
      this.prisma.internalMark.findMany({ where: { cycleId: input.cycleId, studentId: input.studentId, subjectId: { in: touched } } }),
      this.prisma.externalMark.findMany({ where: { cycleId: input.cycleId, studentId: input.studentId, subjectId: { in: touched } } }),
    ]);
    const subjectOf = new Map(subjects.map((s) => [s.id, s]));
    const timetable = await this.prisma.examTimetableEntry.findMany({ where: { cycleId: input.cycleId, subjectId: { in: touched } }, select: { subjectId: true, qpCode: true } });
    const qpOf = new Map(timetable.filter((t) => t.qpCode !== '').map((t) => [t.subjectId, t.qpCode]));
    const attendanceNow = await this.prisma.examAttendance.findMany({ where: { cycleId: input.cycleId, studentId: input.studentId, qpCode: { in: [...qpOf.values()] } } });
    const unscheduled = input.attendance.filter((a) => !qpOf.has(a.subjectId)).map((a) => subjectOf.get(a.subjectId)?.code ?? String(a.subjectId));
    if (unscheduled.length > 0) throw new BadRequestException(`Attendance cannot be set for ${unscheduled.join(', ')}: it has no question paper code in the exam timetable.`);
    const factor = 10 ** decimals;
    const round = (n: number) => Math.round(n * factor) / factor;

    const errors: string[] = [];
    for (const e of input.internal) {
      const s = subjectOf.get(e.subjectId);
      if (e.status === 'MARK' && s?.internalMax != null && round(e.mark ?? 0) > s.internalMax) errors.push(`${s.code}: the internal mark ${e.mark} is above the maximum of ${s.internalMax}.`);
    }
    for (const e of input.external) {
      const s = subjectOf.get(e.subjectId);
      if (e.status === 'MARK' && s?.externalMax != null && round(e.mark ?? 0) > s.externalMax) errors.push(`${s.code}: the end semester mark ${e.mark} is above the maximum of ${s.externalMax}.`);
    }
    if (errors.length > 0) throw new BadRequestException(errors);

    const changes: { subject: string; field: string; from: string; to: string }[] = [];
    await this.prisma.$transaction(async (tx) => {
      const base = { cycleId: input.cycleId, studentId: input.studentId };
      for (const e of input.internal) {
        const code = subjectOf.get(e.subjectId)?.code ?? String(e.subjectId);
        const before = internalNow.find((m) => m.subjectId === e.subjectId);
        const cell: MarkCell = { status: e.status, mark: e.status === 'MARK' ? round(e.mark ?? 0) : null };
        const was = markText(before ? { status: before.status, mark: num(before.mark) } : undefined);
        if (was === markText(cell)) continue;
        changes.push({ subject: code, field: 'internal', from: was, to: markText(cell) });
        if (e.status === 'NONE') {
          await tx.internalMark.deleteMany({ where: { ...base, subjectId: e.subjectId } });
          continue;
        }
        const data = { status: e.status, mark: cell.mark, updatedById: actorId };
        await tx.internalMark.upsert({ where: { cycleId_studentId_subjectId: { ...base, subjectId: e.subjectId } }, create: { ...base, subjectId: e.subjectId, ...data }, update: data });
      }
      for (const e of input.external) {
        const code = subjectOf.get(e.subjectId)?.code ?? String(e.subjectId);
        const before = externalNow.find((m) => m.subjectId === e.subjectId);
        const cell: ExternalCell = { status: e.status, mark: e.status === 'MARK' ? round(e.mark ?? 0) : null };
        const was = externalText(before ? this.externalCell(before) : undefined);
        if (was === externalText(cell)) continue;
        changes.push({ subject: code, field: 'external', from: was, to: externalText(cell) });
        if (e.status === 'NONE') {
          // Moderation marks stay with the row; without any, the row is removed.
          if (before && Number(before.moderationMarks) > 0) await tx.externalMark.update({ where: { id: before.id }, data: { status: 'MARK', mark: null, valuationMark: null, onlineExamMark: null, updatedById: actorId } });
          else await tx.externalMark.deleteMany({ where: { ...base, subjectId: e.subjectId } });
          continue;
        }
        // A mark typed here replaces the uploaded valuation, so the VAL and OEX it came from no longer apply.
        const data = { status: e.status, mark: cell.mark, valuationMark: null, onlineExamMark: null, updatedById: actorId };
        await tx.externalMark.upsert({ where: { cycleId_studentId_subjectId: { ...base, subjectId: e.subjectId } }, create: { ...base, subjectId: e.subjectId, ...data }, update: data });
      }
      // Attendance is kept per question paper code, so it changes for every subject that shares the paper.
      for (const a of input.attendance) {
        const qpCode = qpOf.get(a.subjectId);
        const code = subjectOf.get(a.subjectId)?.code ?? String(a.subjectId);
        if (!qpCode) continue;
        const before = attendanceNow.find((x) => x.qpCode === qpCode);
        if (before?.present === a.present) continue;
        changes.push({ subject: code, field: 'attendance', from: before ? (before.present ? 'Present' : 'Absent') : '', to: a.present ? 'Present' : 'Absent' });
        await tx.examAttendance.upsert({
          where: { cycleId_qpCode_studentId: { ...base, qpCode } },
          create: { ...base, qpCode, present: a.present, markedById: actorId },
          update: { present: a.present, markedById: actorId, markedAt: new Date() },
        });
      }
      if (changes.length > 0) {
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STUDENT_MARKS_UPDATED', entity: 'student', entityId: String(input.studentId), details: { cycleId: input.cycleId, changes } },
        });
      }
    });
    return this.build(input.cycleId, rollStudent);
  }

  private externalCell(row: { status: 'MARK' | 'ABSENT' | 'WITHHELD'; mark: Prisma.Decimal | null }): ExternalCell {
    // A moderated row with no mark yet reads as an empty cell.
    if (row.status === 'MARK' && row.mark === null) return { status: 'NONE', mark: null };
    return { status: row.status, mark: num(row.mark) };
  }

  private async build(
    cycleId: number,
    roll: Prisma.NominalRollStudentGetPayload<{ include: { student: { include: { branch: { select: { name: true } } } }; subjects: { select: { subjectId: true } } } }>,
  ): Promise<StudentResults> {
    const studentId = roll.studentId;
    const subjectIds = roll.subjects.map((s) => s.subjectId);
    const [subjects, internal, external, timetable, schemes, publication, special, decimals] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: subjectIds } }, orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }] }),
      this.prisma.internalMark.findMany({ where: { cycleId, studentId } }),
      this.prisma.externalMark.findMany({ where: { cycleId, studentId } }),
      this.prisma.examTimetableEntry.findMany({ where: { cycleId, subjectId: { in: subjectIds } }, select: { subjectId: true, qpCode: true } }),
      this.prisma.semesterGradeScheme.findMany({ where: { effectiveFrom: { lte: roll.student.academicYear } }, orderBy: { effectiveFrom: 'desc' }, take: 1, include: { bands: { orderBy: { marksFrom: 'desc' } } } }),
      this.prisma.resultPublication.findUnique({ where: { cycleId } }),
      this.specialGrades(),
      this.decimals(),
    ]);
    const codes = [...new Set(timetable.map((t) => t.qpCode).filter((c) => c !== ''))];
    const attendance = await this.prisma.examAttendance.findMany({ where: { cycleId, studentId, qpCode: { in: codes } } });
    const presentAt = new Map(attendance.map((a) => [a.qpCode, a.present]));
    const codeOf = new Map(timetable.map((t) => [t.subjectId, t.qpCode]));
    const bands: SemesterGradeBand[] = (schemes[0]?.bands ?? []).map((b) => ({
      marksFrom: Number(b.marksFrom), marksTo: Number(b.marksTo), classification: b.classification, grade: b.grade, gradePoint: Number(b.gradePoint),
    }));

    const rows: ResultRow[] = subjects.map((s) => {
      const i = internal.find((m) => m.subjectId === s.id);
      const e = external.find((m) => m.subjectId === s.id);
      const internalCell: MarkCell = i ? { status: i.status, mark: num(i.mark) } : { status: 'NONE', mark: null };
      const externalCell: ExternalCell = e ? this.externalCell(e) : { status: 'NONE', mark: null };
      const moderation = e ? Number(e.moderationMarks) : 0;
      const scheme = { internalMax: s.internalMax, internalMin: s.internalMin, externalMax: s.externalMax, externalMin: s.externalMin, totalMax: s.totalMax, totalMin: s.totalMin };
      const present = presentAt.get(codeOf.get(s.id) ?? '');
      return {
        subjectId: s.id, semesterNo: s.semesterNo, code: s.code, name: s.name, credits: s.credits,
        // As on the attendance sheet, a student not marked absent is present.
        attendance: present === false ? 'ABSENT' : 'PRESENT',
        qpCode: codeOf.get(s.id) ?? '',
        ...scheme, internal: internalCell, external: externalCell, moderation,
        ...computeResult(scheme, internalCell, externalCell, moderation, bands, special),
      };
    });
    const { student } = roll;
    return {
      cycleId,
      student: { studentId, name: student.name, registerNo: student.registerNo ?? student.admissionNo, rollNo: student.rollNo, branch: student.branch.name, batchYear: student.academicYear, semesterNo: roll.semesterNo },
      rows,
      published: publication?.published === true,
      decimals,
    };
  }

  private async specialGrades(): Promise<SpecialGrades> {
    return {
      absent: text(await this.settings.get('exam.grade.absent'), 'UA'),
      reappear: text(await this.settings.get('exam.grade.reappear'), 'U'),
      withheld: text(await this.settings.get('exam.grade.withheld'), 'WH'),
    };
  }

  private async decimals(): Promise<number> {
    const value = await this.settings.get('exam.decimals.marks');
    return typeof value === 'number' && value >= 0 && value <= 2 ? value : 0;
  }
}
