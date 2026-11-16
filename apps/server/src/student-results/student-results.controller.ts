import { BadRequestException, Body, Controller, Get, Put, Query } from '@nestjs/common';
import { resultsSaveSchema, type ResultsSaveInput, type ResultsScreen, type StudentResults } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { StudentResultsService } from './student-results.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Individual Mark Entry: reading needs Read access; changing marks needs Full access. */
@Controller('individual-marks')
export class StudentResultsController {
  constructor(private readonly results: StudentResultsService) {}

  @Get('screen')
  @RequireAccess('individual-mark-entry', 'READ')
  screen(): Promise<ResultsScreen> {
    return this.results.screen();
  }

  @Get()
  @RequireAccess('individual-mark-entry', 'READ')
  get(@Query('cycleId') cycleId?: string, @Query('q') q?: string): Promise<StudentResults> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.results.get(id, q ?? '');
  }

  @Put()
  @RequireAccess('individual-mark-entry', 'FULL')
  save(@Body(new ZodPipe(resultsSaveSchema)) body: ResultsSaveInput, @CurrentUser() actor: AuthUser): Promise<StudentResults> {
    return this.results.save(body, actor.id);
  }
}
