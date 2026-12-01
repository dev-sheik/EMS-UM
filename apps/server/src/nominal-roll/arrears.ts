import { computeResult, type ExternalCell, type MarkCell } from '@ems/shared';
import type { ExamCycle } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

/** Where a cycle comes in time: year, then odd before even, then the end semester exam before its supplementary. */
export const cycleOrder = (c: Pick<ExamCycle, 'year' | 'semester' | 'term'>) => c.year * 4 + (c.semester === 'EVEN' ? 2 : 0) + (c.term === 'SUPPLEMENTARY' ? 1 : 0);

const NO_SPECIAL = { absent: 'UA', reappear: 'U', withheld: 'WH' };

/**
 * The subjects each student still has to clear before `cycle`, from the marks stored for the earlier cycles.
 * Attempts at a subject are grouped by subject code, so a subject offered again in another year counts as the same paper.
 * The latest attempt with a result decides: re-appear (RA) or absent (UA) makes it an arrear, a pass clears it. Attempts
 * still pending (marks not all in) and withheld results do not decide. The arrear is registered for the subject of that
 * latest attempt. A subject that may be re-attempted only in its own odd / even semester is left out of the other end
 * semester exams.
 */
export async function pendingArrears(prisma: PrismaService, cycle: ExamCycle, studentIds: number[]): Promise<Map<number, number[]>> {
  const out = new Map<number, number[]>();
  if (studentIds.length === 0) return out;
  const cycles = await prisma.examCycle.findMany({ select: { id: true, year: true, semester: true, term: true } });
  const here = cycleOrder(cycle);
  const orderOf = new Map(cycles.filter((c) => cycleOrder(c) < here).map((c) => [c.id, cycleOrder(c)]));
  if (orderOf.size === 0) return out;
  const cycleIds = [...orderOf.keys()];

  const [internal, external] = await Promise.all([
    prisma.internalMark.findMany({ where: { cycleId: { in: cycleIds }, studentId: { in: studentIds } }, select: { cycleId: true, studentId: true, subjectId: true, status: true, mark: true } }),
    prisma.externalMark.findMany({ where: { cycleId: { in: cycleIds }, studentId: { in: studentIds } }, select: { cycleId: true, studentId: true, subjectId: true, status: true, mark: true, moderationMarks: true } }),
  ]);
  const subjectIds = [...new Set([...internal, ...external].map((m) => m.subjectId))];
  const subjects = await prisma.subject.findMany({
    where: { id: { in: subjectIds } },
    select: { id: true, code: true, semesterNo: true, reattempt: true, internalMax: true, internalMin: true, externalMax: true, externalMin: true, totalMax: true, totalMin: true },
  });
  const subjectOf = new Map(subjects.map((s) => [s.id, s]));

  type Attempt = { cycleId: number; studentId: number; subjectId: number; internal?: MarkCell; external?: ExternalCell; moderation: number };
  const attempts = new Map<string, Attempt>();
  const attempt = (m: { cycleId: number; studentId: number; subjectId: number }) => {
    const k = `${m.cycleId}:${m.studentId}:${m.subjectId}`;
    const found = attempts.get(k) ?? { cycleId: m.cycleId, studentId: m.studentId, subjectId: m.subjectId, moderation: 0 };
    attempts.set(k, found);
    return found;
  };
  for (const m of internal) attempt(m).internal = { status: m.status, mark: m.mark === null ? null : Number(m.mark) };
  for (const m of external) {
    const a = attempt(m);
    a.external = m.status === 'MARK' && m.mark === null ? { status: 'NONE', mark: null } : { status: m.status, mark: m.mark === null ? null : Number(m.mark) };
    a.moderation = Number(m.moderationMarks);
  }

  // The latest decided attempt per student and subject code.
  const latest = new Map<string, { order: number; subjectId: number; failed: boolean }>();
  for (const a of attempts.values()) {
    const s = subjectOf.get(a.subjectId);
    if (!s) continue;
    const { result } = computeResult(s, a.internal ?? { status: 'NONE', mark: null }, a.external ?? { status: 'NONE', mark: null }, a.moderation, [], NO_SPECIAL);
    if (result === 'PENDING' || result === 'WITHHELD') continue;
    const order = orderOf.get(a.cycleId) ?? 0;
    const k = `${a.studentId}:${s.code.trim().toLowerCase()}`;
    const before = latest.get(k);
    if (!before || order > before.order) latest.set(k, { order, subjectId: a.subjectId, failed: result !== 'PASS' });
  }

  for (const [k, v] of latest) {
    if (!v.failed) continue;
    const s = subjectOf.get(v.subjectId);
    if (s?.reattempt === 'RESPECTIVE_ODD_EVEN' && cycle.term === 'END_SEMESTER' && (s.semesterNo % 2 === 1) !== (cycle.semester === 'ODD')) continue;
    const studentId = Number(k.split(':')[0]);
    out.set(studentId, [...(out.get(studentId) ?? []), v.subjectId]);
  }
  return out;
}
