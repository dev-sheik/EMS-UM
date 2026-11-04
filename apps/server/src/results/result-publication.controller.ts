import { Body, Controller, Get, Put } from '@nestjs/common';
import { publicationSaveSchema, type PublicationList, type PublicationSaveInput } from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { ResultPublicationService } from './result-publication.service.js';

/** Result Publication is an Allow / Deny module: anyone allowed can view and change it. */
@Controller('result-publications')
@RequireAccess('result-publication')
export class ResultPublicationController {
  constructor(private readonly publications: ResultPublicationService) {}

  @Get()
  list(): Promise<PublicationList> {
    return this.publications.list();
  }

  @Put()
  save(@Body(new ZodPipe(publicationSaveSchema)) body: PublicationSaveInput, @CurrentUser() actor: AuthUser): Promise<PublicationList> {
    return this.publications.save(body, actor.id);
  }
}
