import { ConflictException, Injectable } from '@nestjs/common';
import type { BranchOption, LookupOption } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** Pick-lists shared by several screens: boards and departments. */
@Injectable()
export class LookupsService {
  constructor(private readonly prisma: PrismaService) {}

  /** Every branch with where it sits, for example "Under Graduate › Engineering". */
  async branches(): Promise<BranchOption[]> {
    const rows = await this.prisma.programme.findMany({
      select: { id: true, parentId: true, kind: true, name: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    const byId = new Map(rows.map((r) => [r.id, r]));
    const parentOf = (r: { parentId: number | null }) => (r.parentId === null ? undefined : byId.get(r.parentId));
    return rows
      .filter((r) => r.kind === 'BRANCH')
      .map((r) => {
        const path: string[] = [];
        for (let up = parentOf(r); up; up = parentOf(up)) path.unshift(up.name);
        return { id: r.id, name: r.name, path: path.join(' › ') };
      });
  }

  boards(): Promise<LookupOption[]> {
    return this.prisma.board.findMany({ orderBy: { name: 'asc' } });
  }

  departments(): Promise<LookupOption[]> {
    return this.prisma.department.findMany({ orderBy: { name: 'asc' } });
  }

  partOneOptions(): Promise<LookupOption[]> {
    return this.prisma.partOneOption.findMany({ orderBy: { name: 'asc' } });
  }

  addPartOne(name: string, actorId: number): Promise<LookupOption> {
    return this.add('partOne', name, actorId);
  }

  addBoard(name: string, actorId: number): Promise<LookupOption> {
    return this.add('board', name, actorId);
  }

  addDepartment(name: string, actorId: number): Promise<LookupOption> {
    return this.add('department', name, actorId);
  }

  private async add(list: 'board' | 'department' | 'partOne', name: string, actorId: number): Promise<LookupOption> {
    const where = { name: { equals: name, mode: 'insensitive' as const } };
    const found = { select: { id: true } };
    let clash: { id: number } | null;
    if (list === 'board') clash = await this.prisma.board.findFirst({ where, ...found });
    else if (list === 'department') clash = await this.prisma.department.findFirst({ where, ...found });
    else clash = await this.prisma.partOneOption.findFirst({ where, ...found });
    if (clash) throw new ConflictException(`That ${list === 'partOne' ? 'Part I choice' : list} is already in the list.`);
    const row = await this.prisma.$transaction(async (tx) => {
      let created: { id: number; name: string };
      if (list === 'board') created = await tx.board.create({ data: { name } });
      else if (list === 'department') created = await tx.department.create({ data: { name } });
      else created = await tx.partOneOption.create({ data: { name } });
      await tx.auditLog.create({
        data: { userId: actorId, action: `${list === 'partOne' ? 'PART_ONE' : list.toUpperCase()}_CREATED`, entity: list, entityId: String(created.id), details: { name } },
      });
      return created;
    });
    return { id: row.id, name: row.name };
  }
}
