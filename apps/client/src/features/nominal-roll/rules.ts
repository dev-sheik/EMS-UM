import { isAdditional, type NominalRollOptions, type RegistrationKind, type RollStudent, type RollSubject } from '@ems/shared';

export interface RollRules {
  options: NominalRollOptions;
  term: 'END_SEMESTER' | 'SUPPLEMENTARY';
  subjectById: ReadonlyMap<number, RollSubject>;
}

export const KIND_LABEL = { REGULAR: 'Regular', ARREAR: 'Arrear', IMPROVEMENT: 'Improvement' } as const;

/** One of the subjects of the student's semester that every student of it writes. */
export const isOwnSubject = (st: Pick<RollStudent, 'candidateIds'>, subject: RollSubject | undefined): boolean =>
  subject !== undefined && subject.subjectType === 'COMMON' && st.candidateIds.includes(subject.id);

export const additionalCount = (st: Pick<RollStudent, 'subjects'>, subjectById: ReadonlyMap<number, RollSubject>): number =>
  st.subjects.filter((x) => isAdditional(x.kind, subjectById.get(x.subjectId))).length;

/** Why a registration cannot be taken off the roll, or null when it can. */
export function removeBlock(rules: RollRules, st: RollStudent, subjectId: number): string | null {
  if (!rules.options.enrollMandatory) return null;
  const entry = st.subjects.find((x) => x.subjectId === subjectId);
  if (!entry) return null;
  if (entry.kind === 'ARREAR') return 'Arrears are enrolled mandatorily (Options). Turn that off to take an arrear off.';
  if (rules.term === 'END_SEMESTER' && entry.kind === 'REGULAR' && isOwnSubject(st, rules.subjectById.get(subjectId))) {
    return 'Regular subjects are enrolled mandatorily (Options). Record a subject change to swap it, or turn that off.';
  }
  return null;
}

/** Why a subject cannot be added for the student with this kind, or null when it can. */
export function addBlock(rules: RollRules, st: RollStudent, subjectId: number, kind: RegistrationKind): string | null {
  const limit = rules.options.accPerSemester;
  if (limit !== null && isAdditional(kind, rules.subjectById.get(subjectId)) && additionalCount(st, rules.subjectById) >= limit) {
    return `Up to ${limit} additional course${limit === 1 ? '' : 's'} a semester (Options).`;
  }
  return null;
}
