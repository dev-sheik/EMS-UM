import { Injectable, NotFoundException } from '@nestjs/common';
import type { DocumentFileRecord, DocumentInput, DocumentRecord, DocumentSource, DocumentSummary } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** Everything of a file except its bytes, so lists stay light. */
const fileSelect = { id: true, source: true, fileName: true, mimeType: true, size: true, uploadedAt: true, uploadedBy: { select: { name: true } } } as const;

/** Browsers send file names in Latin-1 inside multipart; restore the UTF-8 name and drop any folder part. */
const cleanName = (raw: string): string => {
  const name = Buffer.from(raw, 'latin1').toString('utf8');
  const base = (name.includes('\uFFFD') ? raw : name).split(/[\\/]/).pop()?.trim() ?? '';
  return base.slice(0, 200) || 'document';
};

@Injectable()
export class DocumentsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<DocumentSummary[]> {
    const rows = await this.prisma.document.findMany({
      orderBy: { updatedAt: 'desc' },
      include: { files: { select: { source: true } } },
    });
    return rows.map((d) => ({
      id: d.id,
      title: d.title,
      appFiles: d.files.filter((f) => f.source === 'APP_GENERATED').length,
      clientFiles: d.files.filter((f) => f.source === 'CLIENT_ORIGINAL').length,
      updatedAt: d.updatedAt.toISOString(),
    }));
  }

  async get(id: number): Promise<DocumentRecord> {
    const d = await this.prisma.document.findUnique({
      where: { id },
      include: { files: { select: fileSelect, orderBy: [{ uploadedAt: 'desc' }, { id: 'desc' }] } },
    });
    if (!d) throw new NotFoundException('Document not found');
    const files: DocumentFileRecord[] = d.files.map((f) => ({
      id: f.id,
      source: f.source,
      fileName: f.fileName,
      mimeType: f.mimeType,
      size: f.size,
      uploadedBy: f.uploadedBy.name,
      uploadedAt: f.uploadedAt.toISOString(),
    }));
    return { id: d.id, title: d.title, notes: d.notes, createdAt: d.createdAt.toISOString(), updatedAt: d.updatedAt.toISOString(), files };
  }

  async create(input: DocumentInput, actorId: number): Promise<DocumentRecord> {
    const created = await this.prisma.$transaction(async (tx) => {
      const row = await tx.document.create({ data: input });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DOCUMENT_CREATED', entity: 'document', entityId: String(row.id), details: { title: input.title } } });
      return row;
    });
    return this.get(created.id);
  }

  async update(id: number, input: DocumentInput, actorId: number): Promise<DocumentRecord> {
    const existing = await this.prisma.document.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Document not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.document.update({ where: { id }, data: input });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DOCUMENT_UPDATED', entity: 'document', entityId: String(id), details: { before: { title: existing.title, notes: existing.notes }, after: { ...input } } } });
    });
    return this.get(id);
  }

  /** Removes the document and every file under it. */
  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.document.findUnique({ where: { id }, include: { _count: { select: { files: true } } } });
    if (!existing) throw new NotFoundException('Document not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.document.delete({ where: { id } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DOCUMENT_DELETED', entity: 'document', entityId: String(id), details: { title: existing.title, files: existing._count.files } } });
    });
  }

  async addFile(
    id: number,
    source: DocumentSource,
    file: { originalname: string; mimetype: string; size: number; buffer: Buffer },
    actorId: number,
  ): Promise<DocumentRecord> {
    const existing = await this.prisma.document.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Document not found');
    const fileName = cleanName(file.originalname);
    await this.prisma.$transaction(async (tx) => {
      const row = await tx.documentFile.create({
        data: { documentId: id, source, fileName, mimeType: file.mimetype.slice(0, 100), size: file.size, data: new Uint8Array(file.buffer), uploadedById: actorId },
        select: { id: true },
      });
      await tx.document.update({ where: { id }, data: { updatedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DOCUMENT_FILE_UPLOADED', entity: 'document', entityId: String(id), details: { fileId: row.id, source, fileName, size: file.size } } });
    });
    return this.get(id);
  }

  /** A file with its bytes, for download. */
  async file(fileId: number): Promise<{ fileName: string; mimeType: string; data: Buffer }> {
    const f = await this.prisma.documentFile.findUnique({ where: { id: fileId }, select: { fileName: true, mimeType: true, data: true } });
    if (!f) throw new NotFoundException('File not found');
    return { fileName: f.fileName, mimeType: f.mimeType, data: Buffer.from(f.data) };
  }

  async removeFile(fileId: number, actorId: number): Promise<void> {
    const f = await this.prisma.documentFile.findUnique({ where: { id: fileId }, select: { id: true, documentId: true, source: true, fileName: true } });
    if (!f) throw new NotFoundException('File not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.documentFile.delete({ where: { id: fileId } });
      await tx.document.update({ where: { id: f.documentId }, data: { updatedAt: new Date() } });
      await tx.auditLog.create({ data: { userId: actorId, action: 'DOCUMENT_FILE_DELETED', entity: 'document', entityId: String(f.documentId), details: { fileId, source: f.source, fileName: f.fileName } } });
    });
  }
}
