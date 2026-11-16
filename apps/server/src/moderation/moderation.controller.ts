import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { moderationUpdateSchema, type ModerationData, type ModerationFilter, type ModerationScreen, type ModerationUpdateInput } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DEFAULT_ALLOWANCE, ModerationService } from './moderation.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};
const filterOf = (q: Record<string, string | undefined>): ModerationFilter => ({
  cycleId: positiveInt(q.cycleId) ?? null,
  batchYear: positiveInt(q.batchYear) ?? null,
  levelId: positiveInt(q.levelId) ?? null,
  semesterNo: positiveInt(q.semesterNo) ?? null,
  maxPerSemester: positiveInt(q.maxPerSemester) ?? DEFAULT_ALLOWANCE,
  maxPerSubject: positiveInt(q.maxPerSubject) ?? null,
});
const FILTER_QUERY = ['cycleId', 'batchYear', 'levelId', 'semesterNo', 'maxPerSemester', 'maxPerSubject'] as const;

/** Reading and running moderation needs Read access; applying or reversing it needs Full access. */
@Controller('moderation')
export class ModerationController {
  constructor(private readonly moderation: ModerationService) {}

  @Get('screen')
  @RequireAccess('moderation', 'READ')
  screen(@Query() q: Record<string, string | undefined>): Promise<ModerationScreen> {
    return this.moderation.screen(filterOf(pick(q)));
  }

  /** Run: works out who is eligible and the analysis, without saving anything. */
  @Get()
  @RequireAccess('moderation', 'READ')
  run(@Query() q: Record<string, string | undefined>): Promise<ModerationData> {
    return this.moderation.data(filterOf(pick(q)));
  }

  /** Update: applies the required marks to the selected rows. */
  @Post('update')
  @HttpCode(200)
  @RequireAccess('moderation', 'FULL')
  update(@Body(new ZodPipe(moderationUpdateSchema)) body: ModerationUpdateInput, @CurrentUser() actor: AuthUser): Promise<ModerationData> {
    return this.moderation.update(body, actor.id);
  }

  /** Reverse: takes back the latest applied run for the scope. */
  @Post('reverse')
  @HttpCode(200)
  @RequireAccess('moderation', 'FULL')
  reverse(@Body() body: Record<string, string | number | null | undefined>, @CurrentUser() actor: AuthUser): Promise<ModerationData> {
    return this.moderation.reverse(filterOf(Object.fromEntries(Object.entries(body).map(([k, v]) => [k, v == null ? undefined : String(v)]))), actor.id);
  }
}

function pick(q: Record<string, string | undefined>): Record<string, string | undefined> {
  return Object.fromEntries(FILTER_QUERY.map((k) => [k, q[k]]));
}
