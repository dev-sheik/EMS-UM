interface ProgrammeRow {
  id: number;
  parentId: number | null;
  kind: string;
  code: string;
  name: string;
  /** Only present while branches still exist once per academic year; the earliest copy is the one kept. */
  academicYear?: number;
}

export interface CanonicalBranch {
  id: number;
  code: string;
  name: string;
  /** Names of the levels above the branch, outermost first, for example ["Under Graduate", "Engineering"]. */
  ancestors: string[];
}

/** Every branch once, with where it sits. Yearly copies of the same level, category and branch code count as one branch. */
export function canonicalBranches(rows: readonly ProgrammeRow[]): CanonicalBranch[] {
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chain = (row: ProgrammeRow): ProgrammeRow[] => {
    const up: ProgrammeRow[] = [];
    for (let p = row.parentId === null ? undefined : byId.get(row.parentId); p && up.length < 10; p = p.parentId === null ? undefined : byId.get(p.parentId)) {
      up.unshift(p);
    }
    return up;
  };

  const kept = new Map<string, { row: ProgrammeRow; ancestors: ProgrammeRow[] }>();
  for (const row of rows) {
    if (row.kind !== 'BRANCH') continue;
    const ancestors = chain(row);
    const key = [...ancestors.map((a) => a.code), row.code].join('/');
    const have = kept.get(key);
    const earlier = have === undefined || (row.academicYear ?? 0) < (have.row.academicYear ?? 0) || ((row.academicYear ?? 0) === (have.row.academicYear ?? 0) && row.id < have.row.id);
    if (earlier) kept.set(key, { row, ancestors });
  }
  return [...kept.values()].map(({ row, ancestors }) => ({ id: row.id, code: row.code, name: row.name, ancestors: ancestors.map((a) => a.name) }));
}
