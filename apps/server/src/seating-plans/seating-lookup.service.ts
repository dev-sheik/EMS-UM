import { Injectable } from '@nestjs/common';
import type { ExamSession, SeatingKind } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

export interface SeatOf {
  hallId: number;
  hallName: string;
  seatNo: number;
}

export interface SessionSeating {
  /** The halls of the plan, in fill order. */
  halls: { id: number; name: string }[];
  byStudent: Map<number, SeatOf>;
}

/** Where students sit in a saved seating plan, for the screens and printouts that show a student's hall and seat. */
@Injectable()
export class SeatingLookupService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * The saved plan for a session, or null when there is none. An internal test looks for the plan of that test first, then for
   * the plan made for all the tests held in the session.
   */
  async forSession(q: { cycleId: number; kind: SeatingKind; testId: number | null; date: Date; session: ExamSession }): Promise<SessionSeating | null> {
    const keys = q.kind === 'END_SEMESTER' ? [0] : [...new Set([q.testId ?? 0, 0])];
    for (const testKey of keys) {
      const plan = await this.prisma.seatingPlan.findFirst({
        where: { cycleId: q.cycleId, kind: q.kind, testKey, examDate: q.date, session: q.session },
        include: {
          halls: { orderBy: { position: 'asc' }, include: { hall: { select: { name: true } } } },
          allotments: { select: { studentId: true, hallId: true, seatNo: true, hall: { select: { name: true } } } },
        },
      });
      if (!plan) continue;
      return {
        halls: plan.halls.map((h) => ({ id: h.hallId, name: h.hall.name })),
        byStudent: new Map(plan.allotments.map((a) => [a.studentId, { hallId: a.hallId, hallName: a.hall.name, seatNo: a.seatNo }])),
      };
    }
    return null;
  }

  /** For each hall, how many students the saved plans seat in it on the given date and session. */
  async seatedByHall(cycleId: number, date: Date, session: ExamSession): Promise<Map<number, number>> {
    const rows = await this.prisma.seatingAllotment.groupBy({ by: ['hallId'], where: { plan: { cycleId, examDate: date, session } }, _count: { _all: true } });
    return new Map(rows.map((r) => [r.hallId, r._count._all]));
  }
}
