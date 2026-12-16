import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put } from '@nestjs/common';
import {
  masterNameSchema,
  masterYearSchema,
  type MasterList,
  type MasterNameInput,
  type MastersScreen,
  type MasterYearInput,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { LookupsService } from './lookups.service.js';

const yearList = (list: string): 'batches' | 'regulations' => {
  if (list === 'batches' || list === 'regulations') return list;
  throw new BadRequestException('Unknown list');
};
const nameList = (list: string): 'boards' | 'departments' => {
  if (list === 'boards' || list === 'departments') return list;
  throw new BadRequestException('Unknown list');
};

/** Setup → Entity Setting. Reading needs Read access; every change needs Full access. */
@Controller('masters')
export class MastersController {
  constructor(private readonly lookups: LookupsService) {}

  @Get()
  @RequireAccess('academic-masters', 'READ')
  screen(): Promise<MastersScreen> {
    return this.lookups.mastersScreen();
  }

  @Post(':list/years')
  @RequireAccess('academic-masters', 'FULL')
  async addYear(@Param('list') list: MasterList, @Body(new ZodPipe(masterYearSchema)) body: MasterYearInput, @CurrentUser() actor: AuthUser): Promise<MastersScreen> {
    await this.lookups.addYear(yearList(list), body.year, actor.id);
    return this.lookups.mastersScreen();
  }

  @Post(':list/names')
  @RequireAccess('academic-masters', 'FULL')
  async addName(@Param('list') list: MasterList, @Body(new ZodPipe(masterNameSchema)) body: MasterNameInput, @CurrentUser() actor: AuthUser): Promise<MastersScreen> {
    await this.lookups.addName(nameList(list), body.name, actor.id);
    return this.lookups.mastersScreen();
  }

  @Put(':list/names/:id')
  @RequireAccess('academic-masters', 'FULL')
  async rename(
    @Param('list') list: MasterList,
    @Param('id', ParseIntPipe) id: number,
    @Body(new ZodPipe(masterNameSchema)) body: MasterNameInput,
    @CurrentUser() actor: AuthUser,
  ): Promise<MastersScreen> {
    await this.lookups.renameName(nameList(list), id, body.name, actor.id);
    return this.lookups.mastersScreen();
  }

  @Delete(':list/:id')
  @HttpCode(200)
  @RequireAccess('academic-masters', 'FULL')
  async remove(@Param('list') list: MasterList, @Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<MastersScreen> {
    if (list === 'batches' || list === 'regulations') await this.lookups.removeYear(list, id, actor.id);
    else await this.lookups.removeName(nameList(list), id, actor.id);
    return this.lookups.mastersScreen();
  }
}
