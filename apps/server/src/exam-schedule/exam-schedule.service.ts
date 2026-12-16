import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import {
  isWrittenCategory,
  TIMETABLE_EXCLUDED_CATEGORY,
  paperKey,
  paperMismatches,
  type ScheduleRegistrations,
  paperSession,
  scheduleTimetable,
  studentSemester,
  timetableConflicts,
  type ExamSession,
  type SchedulerPaper,
  type ScheduleGenerateInput,
  type ScheduleGenerateResult,
  type ScheduleStartsInput,
  type StudentKind,
  type ScheduleClash,
  type ScheduleData,
  type ScheduleRow,
  type ScheduleSaveInput,
  type ScheduleScreen,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const toDate = (value: string) => new Date(`${value}T00:00:00.000Z`);

interface Registration {
  subjectId: number;
  kind: 'REGULAR' | 'ARREAR' | 'IMPROVEMENT';
  batchYear: number;
  n: number;
}

/**
 * Question paper codes, exam dates and sessions for the subjects of an exam cycle. The Question Paper Code Assignment
 * and Exam Timetable screens both read and write the same entries.
 */
@Injectable()
export class ExamScheduleService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
  ) {}

  /** First view: the exam cycles and branches plus every subject of the starting cycle, in one response. */
  async screen(cycleId?: number): Promise<ScheduleScreen> {
    const [cycles, branches] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const data = await this.data(chosen?.id ?? null);
    return { ...data, cycles: cycles.map(toCycleOption), branches };
  }

  /**
   * Every subject offered in the cycle's year or registered for in the cycle, with its registration counts and its
   * question paper code, date and session. Filtering by branch, batch and so on is done on the screen, so changing a filter needs no call.
   */
  async data(cycleId: number | null): Promise<ScheduleData> {
    const empty: ScheduleData = { cycleId, rows: [], holidays: [], clashes: [], clashTotal: 0, starts: [] };
    if (cycleId === null) return empty;
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) return empty;

    const registrations = await this.prisma.$queryRaw<Registration[]>(Prisma.sql`
      SELECT ns."subjectId" AS "subjectId", ns.kind::text AS kind, r."batchYear" AS "batchYear", COUNT(*)::int AS n
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}
      GROUP BY ns."subjectId", ns.kind, r."batchYear"`);
    const registeredIds = [...new Set(registrations.map((r) => r.subjectId))];

    const [subjects, entries, holidays, students] = await Promise.all([
      this.prisma.subject.findMany({
        // Internship subjects are never fetched for the timetable, even when students registered for them.
        where: { OR: [{ id: { in: registeredIds } }, { academicYear: cycle.year }], category: { not: TIMETABLE_EXCLUDED_CATEGORY } },
        include: { branch: { select: { name: true, code: true } } },
        orderBy: [{ branchId: 'asc' }, { semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      }),
      this.prisma.examTimetableEntry.findMany({ where: { cycleId } }),
      this.prisma.holiday.findMany({
        where: { date: { gte: toDate(`${cycle.year}-01-01`), lte: toDate(`${cycle.year + 1}-12-31`) } },
        orderBy: { date: 'asc' },
      }),
      this.prisma.student.findMany({ where: { status: 'ALIVE' }, select: { branchId: true, academicYear: true, semesterAdmitted: true } }),
    ]);
    // Students per branch and semester for this cycle: the total a subject's registered count is out of.
    const inSemester = new Map<string, number>();
    // The same by batch: a batch's regular students of a subject are out of the batch's strength in that semester.
    const batchInSemester = new Map<string, number>();
    for (const st of students) {
      const sem = studentSemester(cycle, st.academicYear, st.semesterAdmitted);
      const key = `${st.branchId}:${sem}`;
      inSemester.set(key, (inSemester.get(key) ?? 0) + 1);
      const batchKey = `${st.branchId}:${st.academicYear}:${sem}`;
      batchInSemester.set(batchKey, (batchInSemester.get(batchKey) ?? 0) + 1);
    }

    // An odd-semester cycle examines odd semesters only (and the reverse). Anything registered for in the cycle is kept regardless.
    const inCycle = subjects.filter((s) => registeredIds.includes(s.id) || (s.semesterNo % 2 === 1) === (cycle.semester === 'ODD'));

    // A subject keeps its question paper code from exam to exam: a registered subject with no code in this cycle takes
    // the one its subject code was given before, and it is stored so every later step of the exam sees it.
    const kept = new Map((await this.prisma.subjectQpCode.findMany({ where: { subjectCode: { in: [...new Set(inCycle.map((s) => s.code))] } } })).map((k) => [k.subjectCode, k.qpCode]));
    const carry = inCycle.filter((s) => registeredIds.includes(s.id) && (entries.find((e) => e.subjectId === s.id)?.qpCode ?? '') === '' && kept.has(s.code));
    if (carry.length > 0) {
      await this.prisma.$transaction(
        carry.map((s) =>
          this.prisma.examTimetableEntry.upsert({
            where: { cycleId_subjectId: { cycleId, subjectId: s.id } },
            create: { cycleId, subjectId: s.id, qpCode: kept.get(s.code) as string },
            update: { qpCode: kept.get(s.code) as string },
          }),
        ),
      );
      entries.splice(0, entries.length, ...(await this.prisma.examTimetableEntry.findMany({ where: { cycleId } })));
    }
    const entryBySubject = new Map(entries.map((e) => [e.subjectId, e]));

    const rows: ScheduleRow[] = inCycle.map((s) => {
      const mine = registrations.filter((r) => r.subjectId === s.id);
      const entry = entryBySubject.get(s.id);
      return {
        subjectId: s.id,
        code: s.code,
        name: s.name,
        semesterNo: s.semesterNo,
        category: s.category,
        subjectYear: s.academicYear,
        branchId: s.branchId,
        branch: s.branch.name,
        branchCode: s.branch.code,
        regular: mine.filter((r) => r.kind === 'REGULAR').reduce((n, r) => n + r.n, 0),
        arrear: mine.filter((r) => r.kind !== 'REGULAR').reduce((n, r) => n + r.n, 0),
        eligible: inSemester.get(`${s.branchId}:${s.semesterNo}`) ?? 0,
        batches: [...new Set(mine.map((r) => r.batchYear))].sort((a, b) => a - b),
        byBatch: [...new Set(mine.map((r) => r.batchYear))].sort((a, b) => a - b).map((batchYear) => {
          const regular = mine.filter((r) => r.batchYear === batchYear && r.kind === 'REGULAR').reduce((n, r) => n + r.n, 0);
          const arrear = mine.filter((r) => r.batchYear === batchYear && r.kind !== 'REGULAR').reduce((n, r) => n + r.n, 0);
          // The batch writing it this semester is out of its strength; for an arrear batch, who has the arrear is not known
          // until results are fed in, so it is out of those registered.
          const strength = batchInSemester.get(`${s.branchId}:${batchYear}:${s.semesterNo}`);
          return { batchYear, regular, arrear, eligible: strength !== undefined && regular > 0 ? Math.max(strength, regular + arrear) : regular + arrear };
        }),
        // Not stored for this cycle yet (nobody has registered): shown with the code its subject code already has.
        qpCode: entry?.qpCode || (kept.get(s.code) ?? ''),
        examDate: isoDate(entry?.examDate ?? null),
        session: entry?.session ?? null,
      };
    });

    const { clashes, clashTotal } = await this.clashes(cycleId);
    return {
      cycleId,
      rows,
      holidays: holidays.map((h) => ({ date: isoDate(h.date), nature: h.nature, isFullDay: h.isFullDay })),
      clashes,
      clashTotal,
      starts: (await this.prisma.examBranchStart.findMany({ where: { cycleId } })).map((x) => ({ branchId: x.branchId, date: isoDate(x.startDate) })),
    };
  }

  /**
   * Saves question paper codes (and, from the timetable, dates and sessions) for the subjects given. A subject left with no
   * code, date or session has its entry removed. Subjects that share a code must end up with the same date and session.
   */
  async save(input: ScheduleSaveInput, scope: 'codes' | 'all', actorId: number): Promise<ScheduleData> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const inputIds = input.entries.map((e) => e.subjectId);
    const subjects = await this.prisma.subject.findMany({ where: { id: { in: inputIds } }, select: { id: true, code: true, category: true } });
    if (subjects.length !== new Set(inputIds).size) throw new BadRequestException('A subject no longer exists. Reload the screen.');
    const internships = subjects.filter((s) => s.category === TIMETABLE_EXCLUDED_CATEGORY).map((s) => s.code);
    if (internships.length > 0) throw new BadRequestException(`Internship subjects are not part of the timetable: ${internships.join(', ')}. Reload the screen.`);
    const codes = new Map(subjects.map((s) => [s.id, s.code]));

    // What each subject will hold after this save: the new values, or the stored ones for what was not changed here.
    const stored = await this.prisma.examTimetableEntry.findMany({ where: { cycleId: cycle.id }, include: { subject: { select: { code: true } } } });
    const next = new Map<number, { qpCode: string; examDate: string; session: ExamSession | null; code: string }>();
    for (const e of stored) next.set(e.subjectId, { qpCode: e.qpCode, examDate: isoDate(e.examDate), session: e.session, code: e.subject.code });
    for (const e of input.entries) {
      const before = next.get(e.subjectId);
      next.set(e.subjectId, {
        code: codes.get(e.subjectId) ?? '',
        qpCode: e.qpCode.trim(),
        examDate: scope === 'all' ? e.examDate : (before?.examDate ?? ''),
        session: scope === 'all' ? e.session : (before?.session ?? null),
      });
    }
    const codePlan = await this.planCodes(cycle.id, input, codes, next, new Map(stored.map((e) => [e.subjectId, e.qpCode])));
    const ids = codePlan.ids;
    const mismatches = paperMismatches([...next.values()]);
    if (mismatches.length > 0) {
      const m = mismatches[0]!;
      throw new BadRequestException(
        `Subjects with the same question paper code are one paper, so they need the same date and session. Check ${m.qpCode}: ${m.subjects.join(', ')}.`,
      );
    }

    if (scope === 'all') await this.assertNoStudentClash(cycle.id, next, new Set(ids));

    await this.prisma.$transaction(async (tx) => {
      for (const subjectId of ids) {
        const value = next.get(subjectId)!;
        if (value.qpCode === '' && value.examDate === '' && value.session === null) {
          await tx.examTimetableEntry.deleteMany({ where: { cycleId: cycle.id, subjectId } });
          continue;
        }
        const data = { qpCode: value.qpCode, examDate: value.examDate === '' ? null : toDate(value.examDate), session: value.session };
        await tx.examTimetableEntry.upsert({
          where: { cycleId_subjectId: { cycleId: cycle.id, subjectId } },
          create: { cycleId: cycle.id, subjectId, ...data },
          update: data,
        });
      }
      // The code stays with the subject code for the exams to come. Released codes go first, so two subject codes can swap.
      const set = [...codePlan.wanted].filter(([, qp]) => qp !== '');
      await tx.subjectQpCode.deleteMany({ where: { OR: [{ subjectCode: { in: [...codePlan.wanted.keys()] } }, { qpKey: { in: set.map(([, qp]) => paperKey(qp)) } }] } });
      if (set.length > 0) await tx.subjectQpCode.createMany({ data: set.map(([subjectCode, qpCode]) => ({ subjectCode, qpCode, qpKey: paperKey(qpCode) })) });
      // Setters already appointed for a paper whose code changed follow it to the new code.
      for (const r of codePlan.renamed) {
        await tx.qpSettingOffer.updateMany({ where: { cycleId: cycle.id, qpCode: r.from }, data: { qpCode: r.to } });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: scope === 'all' ? 'EXAM_TIMETABLE_SAVED' : 'QP_CODES_SAVED',
          entity: 'exam_cycle',
          entityId: String(cycle.id),
          details: { subjects: input.entries.length },
        },
      });
    });
    return this.data(cycle.id);
  }

  /**
   * Question paper codes belong to subject codes: a subject code has one code, and a code belongs to one subject code, in
   * every exam. Works out what a save does to the codes, refusing what breaks that, and spreads each code to every subject
   * of the cycle with the same subject code (the same subject in other departments). Updates `next` in place.
   */
  private async planCodes(
    cycleId: number,
    input: ScheduleSaveInput,
    codes: Map<number, string>,
    next: Map<number, { qpCode: string; examDate: string; session: ExamSession | null; code: string }>,
    /** The codes stored in this cycle before the save, by subject. */
    storedCodes: Map<number, string>,
  ): Promise<{ ids: number[]; wanted: Map<string, string>; renamed: { from: string; to: string }[] }> {
    const wanted = new Map<string, string>();
    for (const e of input.entries) {
      const code = codes.get(e.subjectId) ?? '';
      const qp = e.qpCode.trim();
      const before = wanted.get(code);
      if (before !== undefined && paperKey(before) !== paperKey(qp)) {
        throw new BadRequestException(`Subject code ${code} is given two question paper codes, ${before || '(blank)'} and ${qp || '(blank)'}. A subject code has one question paper code.`);
      }
      wanted.set(code, qp);
    }

    // Inside this save, one code for one subject code.
    const ownerInSave = new Map<string, string>();
    for (const [code, qp] of wanted) {
      if (qp === '') continue;
      const other = ownerInSave.get(paperKey(qp));
      if (other !== undefined && other !== code) {
        throw new BadRequestException(`Question paper code ${qp} is given to subject codes ${other} and ${code}. A question paper code belongs to one subject code.`);
      }
      ownerInSave.set(paperKey(qp), code);
    }
    // Against the codes kept from earlier exams, and those already in this cycle, unless that subject code gives it up here.
    const givenUp = (code: string, key: string) => wanted.has(code) && paperKey(wanted.get(code) as string) !== key;
    const kept = await this.prisma.subjectQpCode.findMany({ where: { qpKey: { in: [...ownerInSave.keys()] } } });
    for (const k of kept) {
      if (k.subjectCode !== ownerInSave.get(k.qpKey) && !givenUp(k.subjectCode, k.qpKey)) {
        throw new BadRequestException(`Question paper code ${k.qpCode} already belongs to subject code ${k.subjectCode}. A question paper code belongs to one subject code.`);
      }
    }
    for (const v of next.values()) {
      const owner = ownerInSave.get(paperKey(v.qpCode));
      if (v.qpCode !== '' && owner !== undefined && owner !== v.code && !givenUp(v.code, paperKey(v.qpCode))) {
        throw new BadRequestException(`Question paper code ${v.qpCode} is already used in this exam for subject code ${v.code}. A question paper code belongs to one subject code.`);
      }
    }

    // The same subject code in other departments gets the same code: every subject of the cycle with that code.
    const registered = await this.prisma.$queryRaw<{ subjectId: number }[]>(Prisma.sql`
      SELECT DISTINCT ns."subjectId" AS "subjectId" FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId" JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}`);
    const candidateIds = [...new Set([...registered.map((r) => r.subjectId), ...next.keys()])];
    const same = await this.prisma.subject.findMany({ where: { id: { in: candidateIds }, code: { in: [...wanted.keys()] } }, select: { id: true, code: true } });
    const ids = new Set(input.entries.map((e) => e.subjectId));
    const renamed = new Map<string, string>();
    for (const s of same) {
      const qp = wanted.get(s.code) as string;
      const before = next.get(s.id);
      const was = storedCodes.get(s.id) ?? '';
      if (was !== '' && paperKey(was) !== paperKey(qp)) renamed.set(was, qp);
      next.set(s.id, { code: s.code, qpCode: qp, examDate: before?.examDate ?? '', session: before?.session ?? null });
      ids.add(s.id);
    }

    // A code already used for dummy numbers or attendance in this cycle is part of the conducted exam: it cannot change.
    const changing = [...renamed.keys()];
    if (changing.length > 0) {
      const [dummies, present] = await Promise.all([
        this.prisma.dummyNumber.findFirst({ where: { cycleId, qpCode: { in: changing } }, select: { qpCode: true } }),
        this.prisma.examAttendance.findFirst({ where: { cycleId, qpCode: { in: changing } }, select: { qpCode: true } }),
      ]);
      const used = dummies ?? present;
      if (used) throw new BadRequestException(`Question paper code ${used.qpCode} already has dummy numbers or attendance in this exam, so it cannot be changed.`);
      const offered = await this.prisma.qpSettingOffer.findFirst({ where: { cycleId, qpCode: { in: changing.filter((from) => renamed.get(from) === '') } }, select: { qpCode: true } });
      if (offered) throw new BadRequestException(`Question paper code ${offered.qpCode} has setters appointed, so it cannot be cleared. Give it a new code instead, or remove the appointments first.`);
    }
    return { ids: [...ids], wanted, renamed: [...renamed].filter(([, to]) => to !== '').map(([from, to]) => ({ from, to })) };
  }

  /** The start dates of each branch's examinations: a blank date removes the branch's. */
  async saveStarts(input: ScheduleStartsInput, actorId: number): Promise<ScheduleData> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const branchIds = [...new Set(input.starts.map((x) => x.branchId))];
    const known = await this.prisma.programme.count({ where: { id: { in: branchIds } } });
    if (known !== branchIds.length) throw new BadRequestException('A department no longer exists. Reload the screen.');
    await this.prisma.$transaction(async (tx) => {
      for (const x of input.starts) {
        if (x.date === '') {
          await tx.examBranchStart.deleteMany({ where: { cycleId: cycle.id, branchId: x.branchId } });
          continue;
        }
        await tx.examBranchStart.upsert({
          where: { cycleId_branchId: { cycleId: cycle.id, branchId: x.branchId } },
          create: { cycleId: cycle.id, branchId: x.branchId, startDate: toDate(x.date) },
          update: { startDate: toDate(x.date) },
        });
      }
      await tx.auditLog.create({ data: { userId: actorId, action: 'EXAM_START_DATES_SAVED', entity: 'exam_cycle', entityId: String(cycle.id), details: { branches: input.starts.length } } });
    });
    return this.data(cycle.id);
  }

  /**
   * Every paper of the cycle with its students. Subjects that share a question paper code are one paper; a subject with
   * no code is a paper of its own. A paper that already has a date and session carries them as fixed.
   */
  private async papers(cycleId: number): Promise<{ papers: (SchedulerPaper & { codes: string[]; batches: Set<number>; written: boolean })[]; bySubject: Map<number, string> }> {
    const regs = await this.prisma.$queryRaw<{ subjectId: number; studentId: number; kind: string; batchYear: number }[]>(Prisma.sql`
      SELECT ns."subjectId" AS "subjectId", rs."studentId" AS "studentId", ns.kind::text AS kind, r."batchYear" AS "batchYear"
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}`);
    const ids = [...new Set(regs.map((r) => r.subjectId))];
    const [subjects, entries] = await Promise.all([
      this.prisma.subject.findMany({ where: { id: { in: ids }, category: { not: TIMETABLE_EXCLUDED_CATEGORY } }, select: { id: true, code: true, branchId: true, semesterNo: true, serialNo: true, category: true } }),
      this.prisma.examTimetableEntry.findMany({ where: { cycleId } }),
    ]);
    const entryOf = new Map(entries.map((e) => [e.subjectId, e]));
    const bySubject = new Map<number, string>();
    const papers = new Map<string, SchedulerPaper & { codes: string[]; batches: Set<number>; written: boolean }>();
    for (const s of subjects) {
      const entry = entryOf.get(s.id);
      const key = entry && paperKey(entry.qpCode) !== '' ? `qp:${paperKey(entry.qpCode)}` : `subject:${s.id}`;
      bySubject.set(s.id, key);
      const paper = papers.get(key) ?? {
        key,
        subjectIds: [],
        branchIds: [],
        semesterNo: s.semesterNo,
        serialNo: s.serialNo ?? 0,
        students: new Map<number, StudentKind>(),
        fixed: null,
        codes: [],
        batches: new Set<number>(),
        written: false,
      };
      paper.subjectIds.push(s.id);
      paper.codes.push(s.code);
      if (!paper.branchIds.includes(s.branchId)) paper.branchIds.push(s.branchId);
      paper.semesterNo = Math.min(paper.semesterNo, s.semesterNo);
      paper.serialNo = Math.min(paper.serialNo ?? 0, s.serialNo ?? 0);
      paper.written = paper.written || isWrittenCategory(s.category);
      if (entry?.examDate && entry.session && !paper.fixed) paper.fixed = { date: isoDate(entry.examDate), session: entry.session };
      papers.set(key, paper);
    }
    for (const r of regs) {
      const paper = papers.get(bySubject.get(r.subjectId) as string);
      if (!paper) continue;
      const kind: StudentKind = r.kind === 'REGULAR' ? 'REGULAR' : 'ARREAR';
      // A student with a regular registration in any subject of the paper takes the paper as a regular.
      if (paper.students.get(r.studentId) !== 'REGULAR') paper.students.set(r.studentId, kind);
      paper.batches.add(r.batchYear);
    }
    return { papers: [...papers.values()], bySubject };
  }

  /**
   * Works out a date and session for each paper in scope, from the start date of its department. Nothing is saved.
   * Regular papers go in the forenoon, arrear papers in the afternoon; common papers get one date for every department.
   */
  async generate(input: ScheduleGenerateInput): Promise<ScheduleGenerateResult> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: input.cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const { papers } = await this.papers(cycle.id);

    let skipped = 0;
    const inScope = papers.filter((p) => {
      if (input.branchId !== null && !p.branchIds.includes(input.branchId)) return false;
      if (input.batchYear !== null && !p.batches.has(input.batchYear)) return false;
      const session = paperSession(p);
      if (input.kind === 'REGULAR' && session !== 'FORENOON') return false;
      if (input.kind === 'ARREAR' && session !== 'AFTERNOON') return false;
      if (!input.replace && p.fixed) return false;
      // Practicals, projects and the like have their own schedule; only written papers are placed here.
      if (!p.written) {
        skipped += 1;
        return false;
      }
      return true;
    });
    if (inScope.length === 0) return { entries: [], unplaced: [], skipped, warnings: [] };

    const startRows = await this.prisma.examBranchStart.findMany({ where: { cycleId: cycle.id } });
    const startDates = new Map(startRows.map((x) => [x.branchId, isoDate(x.startDate)]));
    const missing = [...new Set(inScope.flatMap((p) => p.branchIds))].filter((b) => !startDates.has(b));
    if (missing.length > 0) {
      const names = (await this.prisma.programme.findMany({ where: { id: { in: missing } }, select: { name: true } })).map((b) => b.name).sort();
      throw new BadRequestException(`Set the exam start date of: ${names.join(', ')}.`);
    }

    const holidays = await this.prisma.holiday.findMany({
      where: { isFullDay: true, date: { gte: toDate(`${cycle.year}-01-01`), lte: toDate(`${cycle.year + 2}-12-31`) } },
      select: { date: true },
    });
    const text = (v: unknown, fallback: 'ASC' | 'DESC') => (v === 'ASC' || v === 'DESC' ? v : fallback);
    const targets = new Set(inScope.map((p) => p.key));
    const result = scheduleTimetable({
      // A paper being placed again must not hold on to its old place while the others are placed.
      papers: papers.map((p) => (targets.has(p.key) ? { ...p, fixed: null } : p)),
      targets,
      startDates,
      holidays: new Set(holidays.map((h) => isoDate(h.date))),
      forenoonOrder: text(await this.settings.get('exam.forenoonOrder'), 'DESC'),
      afternoonOrder: text(await this.settings.get('exam.afternoonOrder'), 'DESC'),
      gapDays: input.gapDays,
      seatsPerSession: input.seatsPerSession,
    });
    const byKey = new Map(papers.map((p) => [p.key, p]));
    const label = (key: string) => byKey.get(key)?.codes.join(' / ') ?? key;
    return {
      entries: result.placements.flatMap((pl) => (byKey.get(pl.key)?.subjectIds ?? []).map((subjectId) => ({ subjectId, examDate: pl.date, session: pl.session }))),
      unplaced: result.unplaced.map((u) => ({ subjects: byKey.get(u.key)?.codes ?? [u.key], reason: u.reason })),
      skipped,
      warnings: result.fixedConflicts.map(
        (c) =>
          `${label(c.a)} and ${label(c.b)} on ${c.date.split('-').reverse().join('-')}: ${c.students} student${c.students === 1 ? '' : 's'} ${c.reason === 'SAME_SESSION' ? 'with both in one session' : 'with a regular and an arrear paper that day'}`,
      ),
    };
  }

  /** Every student of the cycle's nominal rolls and what each writes, for checking a timetable on the screen. */
  async registrations(cycleId: number): Promise<ScheduleRegistrations> {
    const cycle = await this.prisma.examCycle.findUnique({ where: { id: cycleId } });
    if (!cycle) throw new NotFoundException('Exam cycle not found');
    const rows = await this.prisma.$queryRaw<{ studentId: number; subjectId: number; kind: string }[]>(Prisma.sql`
      SELECT rs."studentId" AS "studentId", ns."subjectId" AS "subjectId", ns.kind::text AS kind
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      WHERE r."cycleId" = ${cycleId}`);
    const people = await this.prisma.$queryRaw<{ id: number; name: string; registerNo: string | null; admissionNo: string; branchId: number; batchYear: number; semesterNo: number }[]>(Prisma.sql`
      SELECT DISTINCT ON (st.id) st.id, st.name, st."registerNo" AS "registerNo", st."admissionNo" AS "admissionNo", r."branchId" AS "branchId", r."batchYear" AS "batchYear", rs."semesterNo" AS "semesterNo"
      FROM nominal_roll_students rs
      JOIN nominal_rolls r ON r.id = rs."rollId"
      JOIN students st ON st.id = rs."studentId"
      WHERE r."cycleId" = ${cycleId}
      ORDER BY st.id`);
    const code = { REGULAR: 'R', ARREAR: 'A', IMPROVEMENT: 'I' } as const;
    return {
      cycleId,
      students: people.map((p) => ({ id: p.id, name: p.name, registerNo: p.registerNo || p.admissionNo, branchId: p.branchId, batchYear: p.batchYear, semesterNo: p.semesterNo })),
      regs: rows.map((r) => [r.studentId, r.subjectId, code[r.kind as keyof typeof code] ?? 'A']),
    };
  }

  /**
   * A save may not leave a student with a regular and an arrear paper on one date, or two papers in one session. Only
   * papers touched by this save are checked, so older clashes elsewhere do not block it.
   */
  private async assertNoStudentClash(
    cycleId: number,
    next: Map<number, { examDate: string; session: ExamSession | null; code: string }>,
    touched: Set<number>,
  ): Promise<void> {
    const { papers, bySubject } = await this.papers(cycleId);
    const touchedKeys = new Set([...touched].map((id) => bySubject.get(id)).filter((k): k is string => k !== undefined));
    if (touchedKeys.size === 0) return;
    const slotOf = (p: SchedulerPaper) => {
      for (const id of p.subjectIds) {
        const v = next.get(id);
        if (v && v.examDate !== '' && v.session !== null) return { date: v.examDate, session: v.session };
      }
      return null;
    };
    const conflicts = timetableConflicts(papers.map((p) => ({ key: p.key, students: p.students, slot: slotOf(p) }))).filter((c) => touchedKeys.has(c.a) || touchedKeys.has(c.b));
    if (conflicts.length === 0) return;
    const label = (key: string) => papers.find((p) => p.key === key)?.codes.join(' / ') ?? key;
    const lines = conflicts.slice(0, 5).map((c) => `${label(c.a)} and ${label(c.b)} on ${c.date.split('-').reverse().join('-')} (${c.students} student${c.students === 1 ? '' : 's'}, ${c.reason === 'SAME_SESSION' ? 'same session' : 'one regular and one arrear paper'})`);
    throw new BadRequestException(
      `A student cannot have a regular and an arrear paper on one date, or two papers in one session. Change: ${lines.join('; ')}${conflicts.length > 5 ? `; and ${conflicts.length - 5} more` : ''}.`,
    );
  }

  /** Students with two different papers in the same date and session. Subjects sharing a question paper code are one paper. */
  private async clashes(cycleId: number): Promise<{ clashes: ScheduleClash[]; clashTotal: number }> {
    const found = await this.prisma.$queryRaw<{ studentId: number; date: string; session: ExamSession; codes: string[] }[]>(Prisma.sql`
      SELECT rs."studentId" AS "studentId", e."examDate"::text AS date, e.session::text AS session, array_agg(DISTINCT s.code) AS codes
      FROM nominal_roll_subjects ns
      JOIN nominal_roll_students rs ON rs.id = ns."rollStudentId"
      JOIN nominal_rolls r ON r.id = rs."rollId"
      JOIN exam_timetable_entries e ON e."subjectId" = ns."subjectId" AND e."cycleId" = r."cycleId"
      JOIN subjects s ON s.id = ns."subjectId"
      WHERE r."cycleId" = ${cycleId} AND e."examDate" IS NOT NULL AND e.session IS NOT NULL AND s.category::text <> ${TIMETABLE_EXCLUDED_CATEGORY}
      GROUP BY rs."studentId", e."examDate", e.session
      HAVING COUNT(DISTINCT CASE WHEN e."qpCode" <> '' THEN lower(e."qpCode") ELSE s.id::text END) > 1
      ORDER BY e."examDate", rs."studentId"`);
    const shown = found.slice(0, 100);
    const students = shown.length
      ? await this.prisma.student.findMany({ where: { id: { in: shown.map((c) => c.studentId) } }, select: { id: true, name: true, registerNo: true, admissionNo: true } })
      : [];
    const byId = new Map(students.map((s) => [s.id, s]));
    return {
      clashTotal: found.length,
      clashes: shown.map((c) => ({
        studentId: c.studentId,
        name: byId.get(c.studentId)?.name ?? '',
        registerNo: byId.get(c.studentId)?.registerNo ?? byId.get(c.studentId)?.admissionNo ?? '',
        date: c.date,
        session: c.session,
        subjects: c.codes,
      })),
    };
  }
}
