import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Post, Put, Query, Res, StreamableFile, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_SOURCES,
  documentSchema,
  type DocumentInput,
  type DocumentRecord,
  type DocumentSource,
  type DocumentSummary,
} from '@ems/shared';
import { RequireAccess } from '../access/require-access.decorator.js';
import type { AuthUser } from '../auth/auth.types.js';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { ZodPipe } from '../common/zod.pipe.js';
import { DocumentsService } from './documents.service.js';

/** Reading and downloading need Read access; adding, uploading and deleting need Full access. */
@Controller('documents')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get()
  @RequireAccess('documents', 'READ')
  list(): Promise<DocumentSummary[]> {
    return this.documents.list();
  }

  /** Declared before ':id' so "files" is never read as an id. */
  @Get('files/:fileId/download')
  @RequireAccess('documents', 'READ')
  async download(@Param('fileId', ParseIntPipe) fileId: number, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const file = await this.documents.file(fileId);
    res.set({
      'Content-Type': file.mimeType || 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(file.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(file.data);
  }

  @Delete('files/:fileId')
  @HttpCode(204)
  @RequireAccess('documents', 'FULL')
  removeFile(@Param('fileId', ParseIntPipe) fileId: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.documents.removeFile(fileId, actor.id);
  }

  @Get(':id')
  @RequireAccess('documents', 'READ')
  get(@Param('id', ParseIntPipe) id: number): Promise<DocumentRecord> {
    return this.documents.get(id);
  }

  @Post()
  @RequireAccess('documents', 'FULL')
  create(@Body(new ZodPipe(documentSchema)) body: DocumentInput, @CurrentUser() actor: AuthUser): Promise<DocumentRecord> {
    return this.documents.create(body, actor.id);
  }

  @Put(':id')
  @RequireAccess('documents', 'FULL')
  update(@Param('id', ParseIntPipe) id: number, @Body(new ZodPipe(documentSchema)) body: DocumentInput, @CurrentUser() actor: AuthUser): Promise<DocumentRecord> {
    return this.documents.update(id, body, actor.id);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequireAccess('documents', 'FULL')
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<void> {
    return this.documents.remove(id, actor.id);
  }

  /** Stores a file under a document. source is APP_GENERATED or CLIENT_ORIGINAL. */
  @Post(':id/files')
  @RequireAccess('documents', 'FULL')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: DOCUMENT_MAX_BYTES, files: 1 } }))
  upload(
    @Param('id', ParseIntPipe) id: number,
    @Query('source') source: string | undefined,
    @UploadedFile() file: { originalname: string; mimetype: string; size: number; buffer: Buffer } | undefined,
    @CurrentUser() actor: AuthUser,
  ): Promise<DocumentRecord> {
    if (!(DOCUMENT_SOURCES as readonly string[]).includes(source ?? '')) throw new BadRequestException('Say whether the file is application-generated or a client original.');
    if (!file || file.size === 0) throw new BadRequestException('Choose a file to upload. An empty file cannot be stored.');
    return this.documents.addFile(id, source as DocumentSource, file, actor.id);
  }
}
