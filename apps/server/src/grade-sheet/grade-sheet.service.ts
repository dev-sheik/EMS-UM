import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  cgpaOf,
  computeResult,
  countsInCgpa,
  type ExternalCell,
  type GradeSheet,
  type GradeSheetCourse,
  type GradeSheetIssueInput,
  type GradeSheetIssued,
  type GradeSheetIssueRecord,
  type GradeSheetScreen,
  type MarkCell,
  type SemesterGradeBand,
  type SpecialGrades,
} from '@ems/shared';
import { ExamApplicationsService } from '../exam-applications/exam-applications.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const num = (d: { toString(): string } | null) => (d === null ? null : Number(d));
const text = (v: unknown, fallback: string) => (typeof v === 'string' && v.trim() !== '' ? v : fallback);
const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;

interface Gathered {
  courses: GradeSheetCourse[];
  notCleared: number;
  /** True when every course was cleared at its first attempt. */
  firstAttempt: boolean;
  lastAppearance: string;
}

/** The consolidated grade sheet of a student, built from the results of published exam cycles, and the register of printed sheets. */
@Injectable()
export class GradeSheetService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
    private readonly applications: ExamApplicationsService,
  ) {}

  async screen(batchYear?: number, branchId?: number): Promise<GradeSheetScreen> {
    const [branches, batchRows] = await Promise.all([
      this.lookups.branches(),
      // The batches kept under Setup → Entity Setting.
      this.lookups.batches(),
    ]);
    const batches = batchRows;
    const batch = batchYear ?? batches[0] ?? null;
    // Starts on the first branch of the batch (as Programmes & Branches lists it).
    const branch = branchId ?? (branches.find((b) => batch !== null && b.batches.includes(batch)) ?? branches[0])?.id ?? null;
    if (batch === null || branch === null) return { batches, branches, batchYear: batch, branchId: branch, students: [] };

    const students = await this.prisma.student.findMany({ where: { academicYear: batch, branchId: branch }, select: { id: true, name: true, registerNo: true, admissionNo: true } });
    const [gathered, issues, decimals] = await Promise.all([
      this.gather(students.map((s) => s.id)),
      this.prisma.gradeSheetIssue.findMany({ where: { studentId: { in: students.map((s) => s.id) } }, orderBy: { id: 'desc' }, select: { studentId: true, serialNo: true } }),
      this.cgpaDecimals(),
    ]);
    const lastSerial = new Map<number, string>();
    for (const i of issues) if (!lastSerial.has(i.studentId)) lastSerial.set(i.studentId, i.serialNo);
    return {
      batches, branches, batchYear: batch, branchId: branch,
      students: students
        .map((s) => {
          const g = gathered.get(s.id);
          return {
            studentId: s.id, name: s.name, registerNo: s.registerNo ?? s.admissionNo, cleared: g?.courses.length ?? 0, notCleared: g?.notCleared ?? 0,
            cgpa: g ? cgpaOf(g.courses, decimals).cgpa : null, lastSerial: lastSerial.get(s.id) ?? '',
          };
        })
        .sort((a, b) => a.registerNo.localeCompare(b.registerNo, undefined, { numeric: true })),
    };
  }

  /** The sheet as it would print now. */
  async sheet(studentId: number): Promise<GradeSheet> {
    const student = await this.prisma.student.findUnique({ where: { id: studentId }, include: { branch: { select: { name: true } }, photo: true } });
    if (!student) throw new NotFoundException('Student not found');
    const [gathered, decimals, issues, nextSerial, schemes, medium, coeOn, principalOn, institution] = await Promise.all([
      this.gather([studentId]),
      this.cgpaDecimals(),
      this.prisma.gradeSheetIssue.findMany({ where: { studentId }, orderBy: { id: 'desc' }, include: { copyOf: { select: { serialNo: true } } } }),
      this.nextSerial(),
      this.prisma.finalClassificationScheme.findMany({ where: { effectiveFrom: { lte: student.academicYear } }, orderBy: { effectiveFrom: 'desc' }, take: 1, include: { bands: true } }),
      this.settings.get('exam.gradeSheetMedium'),
      this.settings.get('institution.coeSignatureOnMarkStatement'),
      this.settings.get('institution.principalSignatureOnMarkStatement'),
      this.applications.institution(),
    ]);
    const g = gathered.get(studentId) ?? { courses: [], notCleared: 0, firstAttempt: true, lastAppearance: '' };
    const { cgpa, credits } = cgpaOf(g.courses, decimals);
    const band = cgpa === null ? undefined : schemes[0]?.bands.find((b) => cgpa >= Number(b.cgpaFrom) && cgpa <= Number(b.cgpaTo));
    const classification = band ? (g.firstAttempt ? band.firstAttemptClassification : band.arrearClassification) || band.grade : '';
    return {
      institution,
      student: {
        studentId, name: student.name, registerNo: student.registerNo ?? student.admissionNo, umisNo: student.umisNo,
        dateOfBirth: student.dateOfBirth?.toISOString().slice(0, 10) ?? '', branch: student.branch.name, regulation: student.regulation,
        photo: student.photo ? `data:${student.photo.contentType};base64,${Buffer.from(student.photo.data).toString('base64')}` : null,
      },
      examTitle: 'Consolidated grade sheet',
      medium: text(medium, 'English'),
      lastAppearance: g.lastAppearance,
      courses: g.courses,
      totalCredits: credits,
      cgpa,
      classification,
      notCleared: g.notCleared,
      issues: issues.map((i) => this.record(i, i.copyOf?.serialNo ?? '')),
      nextSerial,
      showCoeSignature: coeOn !== false,
      showPrincipalSignature: principalOn === true,
    };
  }

  /** Records a printed sheet in the register. The first print of a student, or a duplicate of an earlier one. */
  async issue(input: GradeSheetIssueInput, actorId: number): Promise<GradeSheetIssued> {
    const sheet = await this.sheet(input.studentId);
    if (sheet.courses.length === 0) throw new BadRequestException('This student has no cleared courses in published results, so there is nothing to print.');
    if (sheet.notCleared > 0) throw new BadRequestException(`${sheet.notCleared} course(s) are not cleared yet. A consolidated grade sheet is printed only when every registered course is cleared.`);
    const previous = await this.prisma.gradeSheetIssue.findFirst({ where: { studentId: input.studentId, isDuplicate: false }, orderBy: { id: 'asc' } });
    if (!input.duplicate && previous) {
      throw new ConflictException(`A grade sheet was already issued to this student (${previous.serialNo}). Tick "Print as duplicate" to print another.`);
    }
    if (input.duplicate && !previous) throw new BadRequestException('No grade sheet has been issued to this student yet, so there is no original to duplicate.');
    const serialNo = input.serialNo !== '' ? input.serialNo : await this.nextSerial();
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.gradeSheetIssue.create({
          data: {
            studentId: input.studentId, serialNo, folioNo: input.folioNo, isDuplicate: input.duplicate, copyOfId: input.duplicate ? previous!.id : null,
            cgpa: sheet.cgpa ?? 0, credits: sheet.totalCredits, printedById: actorId,
          },
          include: { copyOf: { select: { serialNo: true } } },
        });
        await tx.auditLog.create({
          data: { userId: actorId, action: input.duplicate ? 'GRADE_SHEET_DUPLICATE_ISSUED' : 'GRADE_SHEET_ISSUED', entity: 'student', entityId: String(input.studentId), details: { serialNo, folioNo: input.folioNo } },
        });
        return row;
      });
      return { sheet: await this.sheet(input.studentId), issue: this.record(created, created.copyOf?.serialNo ?? '') };
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException(`The serial number ${serialNo} is already used.`);
      throw error;
    }
  }

  private record(i: { id: number; serialNo: string; folioNo: string; isDuplicate: boolean; printedAt: Date }, copyOfSerial: string): GradeSheetIssueRecord {
    return { id: i.id, serialNo: i.serialNo, folioNo: i.folioNo, isDuplicate: i.isDuplicate, copyOfSerial, printedAt: i.printedAt.toISOString() };
  }

  /** CGS/<year>/<nnnnn>: one more than the largest number already used this year. */
  private async nextSerial(): Promise<string> {
    const prefix = `CGS/${new Date().getFullYear()}`;
    const rows = await this.prisma.gradeSheetIssue.findMany({ where: { serialNo: { startsWith: `${prefix}/` } }, select: { serialNo: true } });
    let max = 0;
    for (const r of rows) {
      const n = Number(r.serialNo.slice(prefix.length + 1));
      if (Number.isInteger(n) && n > max) max = n;
    }
    return `${prefix}/${String(max + 1).padStart(5, '0')}`;
  }

  /**
   * The cleared courses of each student from the results of published cycles: one line per course with its latest passing
   * attempt, plus how many registered courses are not cleared. Subjects with no marks (extension activities) are left out.
   */
  private async gather(studentIds: number[]): Promise<Map<number, Gathered>> {
    const out = new Map<number, Gathered>();
    if (studentIds.length === 0) return out;
    const publications = await this.prisma.resultPublication.findMany({ where: { published: true }, select: { cycleId: true } });
    const cycleIds = publications.map((p) => p.cycleId);
    if (cycleIds.length === 0) return out;

    const [cycles, rolls, students, schemes, special] = await Promise.all([
      this.prisma.examCycle.findMany({ where: { id: { in: cycleIds } }, orderBy: [{ year: 'asc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.prisma.nominalRollStudent.findMany({ where: { studentId: { in: studentIds }, roll: { cycleId: { in: cycleIds } } }, include: { subjects: { select: { subjectId: true } } } }),
      this.prisma.student.findMany({ where: { id: { in: studentIds } }, select: { id: true, academicYear: true } }),
      this.prisma.semesterGradeScheme.findMany({ orderBy: { effectiveFrom: 'desc' }, include: { bands: { orderBy: { marksFrom: 'desc' } } } }),
      this.specialGrades(),
    ]);
    const rollCycle = await this.prisma.nominalRoll.findMany({ where: { id: { in: [...new Set(rolls.map((r) => r.rollId))] } }, select: { id: true, cycleId: true } });
    const cycleOfRoll = new Map(rollCycle.map((r) => [r.id, r.cycleId]));
    const subjectIds = [...new Set(rolls.flatMap((r) => r.subjects.map((s) => s.subjectId)))];
    const [subjects, internal, external] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: subjectIds }, NOT: { category: 'EXTENSION' } } }),
      this.prisma.internalMark.findMany({ where: { studentId: { in: studentIds }, cycleId: { in: cycleIds }, subjectId: { in: subjectIds } } }),
      this.prisma.externalMark.findMany({ where: { studentId: { in: studentIds }, cycleId: { in: cycleIds }, subjectId: { in: subjectIds } } }),
    ]);
    const subjectOf = new Map(subjects.map((s) => [s.id, s]));
    const cycleOrder = new Map(cycles.map((c, i) => [c.id, i]));
    const cycleOf = new Map(cycles.map((c) => [c.id, c]));
    const internalOf = new Map(internal.map((m) => [`${m.cycleId}:${m.studentId}:${m.subjectId}`, m]));
    const externalOf = new Map(external.map((m) => [`${m.cycleId}:${m.studentId}:${m.subjectId}`, m]));
    const batchOf = new Map(students.map((s) => [s.id, s.academicYear]));
    const bandsFor = (batch: number): SemesterGradeBand[] =>
      (schemes.find((s) => s.effectiveFrom <= batch)?.bands ?? []).map((b) => ({
        marksFrom: Number(b.marksFrom), marksTo: Number(b.marksTo), classification: b.classification, grade: b.grade, gradePoint: Number(b.gradePoint),
      }));

    for (const studentId of studentIds) {
      const mine = rolls.filter((r) => r.studentId === studentId).sort((a, b) => (cycleOrder.get(cycleOfRoll.get(a.rollId) ?? 0) ?? 0) - (cycleOrder.get(cycleOfRoll.get(b.rollId) ?? 0) ?? 0));
      if (mine.length === 0) continue;
      const bands = bandsFor(batchOf.get(studentId) ?? 0);
      const attempts = new Map<number, { pass: boolean; cycleId: number; grade: string; gp: number | null }[]>();
      let lastCycle = 0;
      for (const rs of mine) {
        const cycleId = cycleOfRoll.get(rs.rollId) as number;
        for (const { subjectId } of rs.subjects) {
          const s = subjectOf.get(subjectId);
          if (!s) continue;
          const i = internalOf.get(`${cycleId}:${studentId}:${subjectId}`);
          const e = externalOf.get(`${cycleId}:${studentId}:${subjectId}`);
          if (!i && !e) continue;
          const internalCell: MarkCell = i ? { status: i.status, mark: num(i.mark) } : { status: 'NONE', mark: null };
          const externalCell: ExternalCell = e && !(e.status === 'MARK' && e.mark === null) ? { status: e.status, mark: num(e.mark) } : { status: 'NONE', mark: null };
          const r = computeResult(
            { internalMax: s.internalMax, internalMin: s.internalMin, externalMax: s.externalMax, externalMin: s.externalMin, totalMax: s.totalMax, totalMin: s.totalMin },
            internalCell, externalCell, e ? Number(e.moderationMarks) : 0, bands, special,
          );
          if (r.result === 'PENDING' || r.result === 'WITHHELD') continue;
          attempts.set(subjectId, [...(attempts.get(subjectId) ?? []), { pass: r.result === 'PASS', cycleId, grade: r.grade, gp: r.gradePoint }]);
          lastCycle = Math.max(lastCycle, cycleOrder.get(cycleId) ?? 0);
        }
      }
      const courses: GradeSheetCourse[] = [];
      let notCleared = 0;
      let firstAttempt = true;
      for (const [subjectId, list] of attempts) {
        const s = subjectOf.get(subjectId)!;
        if (!list[0]!.pass) firstAttempt = false;
        const best = [...list].reverse().find((a) => a.pass);
        if (!best) {
          notCleared++;
          continue;
        }
        const c = cycleOf.get(best.cycleId)!;
        courses.push({ semesterNo: s.semesterNo, code: s.code, title: s.name, credits: s.credits, inCgpa: countsInCgpa(s.components), grade: best.grade, gradePoint: best.gp, passedOn: `${SEMESTER[c.semester]} ${c.year}` });
      }
      courses.sort((a, b) => a.semesterNo - b.semesterNo || a.code.localeCompare(b.code));
      const last = cycles[lastCycle];
      out.set(studentId, { courses, notCleared, firstAttempt, lastAppearance: last ? `${SEMESTER[last.semester]} ${last.year}` : '' });
    }
    return out;
  }

  private async specialGrades(): Promise<SpecialGrades> {
    return {
      absent: text(await this.settings.get('exam.grade.absent'), 'UA'),
      reappear: text(await this.settings.get('exam.grade.reappear'), 'U'),
      withheld: text(await this.settings.get('exam.grade.withheld'), 'WH'),
    };
  }

  private async cgpaDecimals(): Promise<number> {
    const value = await this.settings.get('exam.decimals.cgpa');
    return typeof value === 'number' && value >= 1 && value <= 3 ? value : 2;
  }
}
