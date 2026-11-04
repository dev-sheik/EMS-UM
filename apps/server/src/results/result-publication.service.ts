import { BadRequestException, Injectable } from '@nestjs/common';
import type { PublicationList, PublicationRow, PublicationSaveInput } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));

@Injectable()
export class ResultPublicationService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Every exam cycle with its publication state, newest year first. There are only a few cycles a
   * year, so one call returns all of them. A cycle with no saved record counts as not published.
   */
  async list(): Promise<PublicationList> {
    const cycles = await this.prisma.examCycle.findMany({
      include: { publication: true },
      orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }],
    });
    const today = new Date().toISOString().slice(0, 10);
    const rows = cycles.map((c): PublicationRow => {
      const published = c.publication?.published ?? false;
      const publishedOn = isoDate(c.publication?.publishedOn ?? null);
      return {
        cycleId: c.id,
        examYear: c.year,
        semester: c.semester,
        term: c.term,
        name: c.name,
        published,
        publishedOn,
        live: published && publishedOn !== '' && publishedOn <= today,
      };
    });
    return { rows };
  }

  /** Saves the changed rows in one transaction, then returns the refreshed list. */
  async save(input: PublicationSaveInput, actorId: number): Promise<PublicationList> {
    const ids = [...new Set(input.updates.map((u) => u.cycleId))];
    const known = await this.prisma.examCycle.findMany({ where: { id: { in: ids } }, select: { id: true } });
    if (known.length !== ids.length) throw new BadRequestException('One of the exam cycles no longer exists. Reload the screen.');

    await this.prisma.$transaction(async (tx) => {
      for (const u of input.updates) {
        const data = {
          published: u.published,
          publishedOn: u.publishedOn === '' ? null : new Date(`${u.publishedOn}T00:00:00.000Z`),
          updatedById: actorId,
        };
        await tx.resultPublication.upsert({ where: { cycleId: u.cycleId }, create: { cycleId: u.cycleId, ...data }, update: data });
      }
      await tx.auditLog.create({
        data: {
          userId: actorId,
          action: 'RESULT_PUBLICATION_UPDATED',
          entity: 'result_publication',
          entityId: ids.join(','),
          details: { updates: input.updates.map((u) => ({ cycleId: u.cycleId, published: u.published, publishedOn: u.publishedOn })) },
        },
      });
    });
    return this.list();
  }
}
