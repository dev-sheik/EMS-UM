import { versionFor } from '@ems/shared';
import type { Prisma } from '../generated/prisma/client.js';
import type { PrismaService } from '../prisma/prisma.service.js';

export type ProgrammeWithVersions = Prisma.ProgrammeGetPayload<{ include: { versions: true } }>;

/**
 * A programme, category, branch or level with its yearly details, from the node itself up to its level.
 * What changes with the academic year is stored as versions; a year uses the newest version not later than it.
 */
export async function loadChain(prisma: PrismaService, nodeId: number): Promise<ProgrammeWithVersions[]> {
  const chain: ProgrammeWithVersions[] = [];
  let id: number | null = nodeId;
  while (id !== null) {
    const node: ProgrammeWithVersions | null = await prisma.programme.findUnique({ where: { id }, include: { versions: true } });
    if (!node) break;
    chain.push(node);
    id = node.parentId;
  }
  return chain;
}

/** The version that applies to a year; a year earlier than every version gets the earliest one rather than nothing. */
export function applicableVersion<T extends { academicYear: number }>(versions: T[], year: number): T | undefined {
  return versionFor(versions, year) ?? [...versions].sort((a, b) => a.academicYear - b.academicYear)[0];
}
