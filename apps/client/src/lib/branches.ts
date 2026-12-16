import type { BranchOption } from '@ems/shared';

/**
 * The branches of one batch, as Programmes & Branches lists them: a branch removed from that batch (or not yet brought into
 * it) is left out. A year outside the batch list (an old year kept for its records) lists every branch, so nothing
 * recorded under it becomes unreachable. Without the batch list, a year no branch belongs to counts as outside it.
 */
export function branchesOfBatch<T extends Pick<BranchOption, 'batches'>>(
  branches: readonly T[],
  year: number | null | undefined,
  batchList?: readonly number[],
): T[] {
  if (year === null || year === undefined) return [...branches];
  const isBatch = batchList ? batchList.includes(year) : branches.some((b) => b.batches.includes(year));
  return isBatch ? branches.filter((b) => b.batches.includes(year)) : [...branches];
}

/** The branch kept when the batch changes: the one chosen when it is in the batch, else the batch's first. */
export function branchInBatch<T extends Pick<BranchOption, 'id'>>(shown: readonly T[], wanted: number | null | undefined): number | null {
  return shown.some((b) => b.id === wanted) ? (wanted as number) : (shown[0]?.id ?? null);
}
