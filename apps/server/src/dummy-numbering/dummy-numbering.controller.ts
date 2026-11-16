import { BadRequestException, Body, Controller, Delete, Get, Header, Put, Query, StreamableFile } from '@nestjs/common';
import { dummySaveSchema, type DummyData, type DummySaveInput, type DummyScreen, type DummySetup, type DummyStudents } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DummyNumberingService } from './dummy-numbering.service.js';

const positiveInt = (value?: string) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : undefined;
};

/** Dummy numbering is a confidential function: everything here needs the module, which is either given or not. */
@Controller('dummy-numbering')
@RequireAccess('dummy-numbering')
export class DummyNumberingController {
  constructor(private readonly dummy: DummyNumberingService) {}

  @Get('screen')
  screen(@Query('cycleId') cycleId?: string): Promise<DummyScreen> {
    return this.dummy.screen(positiveInt(cycleId));
  }

  /** The students of a paper with their numbers. */
  @Get('students')
  students(@Query('cycleId') cycleId?: string, @Query('qpCode') qpCode?: string): Promise<DummyStudents> {
    const id = positiveInt(cycleId);
    if (id === undefined || !qpCode) throw new BadRequestException('Choose the exam cycle and question paper first.');
    return this.dummy.students(id, qpCode);
  }

  @Get('setup')
  setup(@Query('cycleId') cycleId?: string): Promise<DummySetup> {
    const id = positiveInt(cycleId);
    if (id === undefined) throw new BadRequestException('Choose the exam cycle first.');
    return this.dummy.setup(id);
  }

  @Get('export')
  @Header('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
  @Header('Content-Disposition', 'attachment; filename="dummy-numbers.xlsx"')
  async export(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string, @Query('qpCode') qpCode?: string): Promise<StreamableFile> {
    const id = positiveInt(cycleId);
    if (id === undefined || !qpCode) throw new BadRequestException('Choose the exam cycle and question paper first.');
    return new StreamableFile(await this.dummy.export(id, qpCode, actor.id));
  }

  @Get()
  data(@Query('cycleId') cycleId?: string): Promise<DummyData> {
    return this.dummy.data(positiveInt(cycleId) ?? null);
  }

  @Put()
  save(@Body(new ZodPipe(dummySaveSchema)) body: DummySaveInput, @CurrentUser() actor: AuthUser): Promise<DummyData> {
    return this.dummy.save(body, actor.id);
  }

  @Delete()
  clear(@CurrentUser() actor: AuthUser, @Query('cycleId') cycleId?: string, @Query('qpCode') qpCode?: string): Promise<DummyData> {
    const id = positiveInt(cycleId);
    if (id === undefined || !qpCode) throw new BadRequestException('Choose the exam cycle and question paper first.');
    return this.dummy.clear(id, qpCode, actor.id);
  }
}
