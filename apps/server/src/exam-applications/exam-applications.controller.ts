import { Controller, Get, Query } from '@nestjs/common';
import type { ApplicationFilter, ApplicationKindFilter, ApplicationsData, ApplicationsScreen } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ExamApplicationsService } from './exam-applications.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

const filterOf = (cycleId?: string, batchYear?: string, branchId?: string, kind?: string): ApplicationFilter => ({
  cycleId: positiveInt(cycleId) ?? null,
  batchYear: positiveInt(batchYear) ?? null,
  branchId: positiveInt(branchId) ?? null,
  kind: (['REGULAR', 'ARREAR'].includes(kind ?? '') ? kind : 'BOTH') as ApplicationKindFilter,
});

/** Reading needs Read access; addresses and contact details on the forms need Full access. */
@Controller('exam-applications')
export class ExamApplicationsController {
  constructor(private readonly applications: ExamApplicationsService) {}

  @Get('screen')
  @RequireAccess('exam-application-forms', 'READ')
  screen(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<ApplicationsScreen> {
    return this.applications.screen(actor.id, positiveInt(cycleId), positiveInt(batchYear), positiveInt(branchId));
  }

  /** Student photos for the forms as data URLs, in one call. Declared before the plain GET. */
  @Get('photos')
  @RequireAccess('exam-application-forms', 'READ')
  photos(@Query('cycleId') cycleId?: string, @Query('batchYear') batchYear?: string, @Query('branchId') branchId?: string): Promise<Record<number, string>> {
    return this.applications.photos(filterOf(cycleId, batchYear, branchId));
  }

  @Get()
  @RequireAccess('exam-application-forms', 'READ')
  forms(
    @CurrentUser() actor: AuthUser,
    @Query('cycleId') cycleId?: string,
    @Query('batchYear') batchYear?: string,
    @Query('branchId') branchId?: string,
    @Query('kind') kind?: string,
  ): Promise<ApplicationsData> {
    return this.applications.forms(actor.id, filterOf(cycleId, batchYear, branchId, kind));
  }
}
