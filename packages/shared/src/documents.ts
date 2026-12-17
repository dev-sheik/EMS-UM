import { z } from 'zod';

/** Where a stored file came from: made by the application, or the client's own original. */
export const DOCUMENT_SOURCES = ['APP_GENERATED', 'CLIENT_ORIGINAL'] as const;
export type DocumentSource = (typeof DOCUMENT_SOURCES)[number];
export const DOCUMENT_SOURCE_LABEL: Record<DocumentSource, string> = {
  APP_GENERATED: 'Application-generated',
  CLIENT_ORIGINAL: 'Client original',
};

/** Largest file that can be stored, in bytes. */
export const DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;

export const documentSchema = z.object({
  title: z.string().trim().min(1, { error: 'Enter the document title' }).max(150, { error: 'The title can be up to 150 characters' }),
  notes: z.string().trim().max(1000, { error: 'The notes can be up to 1000 characters' }),
});
export type DocumentInput = z.infer<typeof documentSchema>;

export interface DocumentFileRecord {
  id: number;
  source: DocumentSource;
  fileName: string;
  mimeType: string;
  size: number;
  uploadedBy: string;
  uploadedAt: string;
}

/** A row of the list. */
export interface DocumentSummary {
  id: number;
  title: string;
  appFiles: number;
  clientFiles: number;
  updatedAt: string;
}

export interface DocumentRecord {
  id: number;
  title: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
  /** Newest first. The newest file of each source is the current one. */
  files: DocumentFileRecord[];
}
