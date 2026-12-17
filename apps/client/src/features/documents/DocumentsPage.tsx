import { useMemo, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  DOCUMENT_MAX_BYTES,
  DOCUMENT_SOURCE_LABEL,
  type DocumentFileRecord,
  type DocumentInput,
  type DocumentRecord,
  type DocumentSource,
  type DocumentSummary,
} from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { askConfirm } from '../../lib/confirm';
import { downloadBlob } from '../../lib/download';
import { splitErrors } from '../../lib/errors';

type Selection = { type: 'document'; id: number } | { type: 'new' };

const blank: DocumentInput = { title: '', notes: '' };
const FIELD_KEYS = new Set(['title', 'notes']);
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

const documentsApi = {
  list: async () => (await api.get<DocumentSummary[]>('/documents')).data,
  get: async (id: number) => (await api.get<DocumentRecord>(`/documents/${id}`)).data,
  create: async (body: DocumentInput) => (await api.post<DocumentRecord>('/documents', body)).data,
  update: async (id: number, body: DocumentInput) => (await api.put<DocumentRecord>(`/documents/${id}`, body)).data,
  remove: async (id: number) => {
    await api.delete(`/documents/${id}`);
  },
  upload: async (id: number, source: DocumentSource, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<DocumentRecord>(`/documents/${id}/files`, body, { params: { source } })).data;
  },
  removeFile: async (fileId: number) => {
    await api.delete(`/documents/files/${fileId}`);
  },
  download: async (file: DocumentFileRecord) => {
    const res = await api.get<Blob>(`/documents/files/${file.id}/download`, { responseType: 'blob' });
    downloadBlob(res.data, file.fileName);
  },
};

const sizeLabel = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`);
const dateLabel = (iso: string) => {
  const d = new Date(iso);
  return `${String(d.getDate()).padStart(2, '0')}-${String(d.getMonth() + 1).padStart(2, '0')}-${d.getFullYear()}`;
};

/**
 * Register of documents. Each document keeps two kinds of file side by side: what the application generated
 * (download it, send it to the client) and the client's own original (upload it when it comes back).
 */
export default function DocumentsPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('documents', 'FULL');

  const [selection, setSelection] = useState<Selection | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const showError = (error: unknown) => {
    const { fields, general } = splitErrors(error, FIELD_KEYS);
    setFieldErrors(fields);
    setErrors(general);
  };

  const documents = useQuery({ queryKey: ['documents'], queryFn: documentsApi.list });
  const list = useMemo(() => documents.data ?? [], [documents.data]);

  const active: Selection | null = selection ?? (list[0] ? { type: 'document', id: list[0].id } : null);
  const isNew = active?.type === 'new';
  const activeId = active?.type === 'document' ? active.id : null;
  const detail = useQuery({ queryKey: ['documents', activeId], queryFn: () => documentsApi.get(activeId as number), enabled: activeId !== null });
  const record = detail.data;

  const initial = useMemo<DocumentInput | null>(() => {
    if (isNew) return blank;
    return record ? { title: record.title, notes: record.notes } : null;
  }, [isNew, record]);
  const initialKey = isNew ? 'new' : record ? `${record.id}:${record.title}:${record.notes}` : 'none';

  const [loadedKey, setLoadedKey] = useState('');
  const [form, setForm] = useState<DocumentInput>(blank);
  if (loadedKey !== initialKey) {
    setLoadedKey(initialKey);
    if (initial) setForm(initial);
  }
  const dirty = initial !== null && JSON.stringify(form) !== JSON.stringify(initial);

  const refresh = () => void queryClient.invalidateQueries({ queryKey: ['documents'] });
  const afterChange = (id: number | null) => {
    refresh();
    setSelection(id === null ? null : { type: 'document', id });
    setErrors([]);
    setFieldErrors({});
  };

  const save = useMutation({
    mutationFn: () => (isNew ? documentsApi.create(form) : documentsApi.update((record as DocumentRecord).id, form)),
    onSuccess: (result) => {
      afterChange(result.id);
      setSaved(true);
    },
    onError: showError,
  });
  const remove = useMutation({
    mutationFn: () => documentsApi.remove((record as DocumentRecord).id),
    onSuccess: () => afterChange(null),
    onError: showError,
  });
  const upload = useMutation({
    mutationFn: (v: { source: DocumentSource; file: File }) => documentsApi.upload((record as DocumentRecord).id, v.source, v.file),
    onSuccess: () => {
      refresh();
      setErrors([]);
    },
    onError: showError,
  });
  const removeFile = useMutation({
    mutationFn: (file: DocumentFileRecord) => documentsApi.removeFile(file.id),
    onSuccess: () => {
      refresh();
      setErrors([]);
    },
    onError: showError,
  });
  const download = useMutation({ mutationFn: documentsApi.download, onError: showError });
  const busy = save.isPending || remove.isPending || upload.isPending || removeFile.isPending;

  const confirmDiscard = async () => !dirty || (await askConfirm('Discard your unsaved changes?'));
  const reset = (next: Selection | null) => {
    setSelection(next);
    setErrors([]);
    setFieldErrors({});
    setSaved(false);
  };
  const change = (next: Partial<DocumentInput>) => {
    setFieldErrors((old) => Object.fromEntries(Object.entries(old).filter(([k]) => !(k in next))));
    setForm({ ...form, ...next });
    setSaved(false);
  };

  const pickFile = (source: DocumentSource, file: File | undefined) => {
    if (!file) return;
    if (file.size === 0) return setErrors(['That file is empty. Choose a file with content.']);
    if (file.size > DOCUMENT_MAX_BYTES) return setErrors([`"${file.name}" is ${sizeLabel(file.size)}. A file can be up to ${sizeLabel(DOCUMENT_MAX_BYTES)}.`]);
    upload.mutate({ source, file });
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';

  let emptyText = 'Choose a document on the left.';
  if (documents.isError) emptyText = 'Could not load this screen.';
  else if (documents.isLoading || detail.isLoading) emptyText = 'Loading…';
  else if (list.length === 0) emptyText = canEdit ? 'No documents yet. Use "New document" to add one.' : 'No documents yet.';

  return (
    <MasterDetail
      storageKey="documents"
      listTitle="List of documents"
      listCount={list.length}
      listActions={
        canEdit ? (
          <button type="button" onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'new' }))} className="rounded border border-line bg-surface px-2.5 py-1 text-xs font-medium text-fg hover:border-brand-2">
            New document
          </button>
        ) : undefined
      }
      list={
        <div className="max-h-[560px] overflow-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-2 py-1.5 font-bold">S.No</th>
                <th className="px-2 py-1.5 font-bold">Title</th>
                <th className="px-2 py-1.5 font-bold" title="Application-generated files">App</th>
                <th className="px-2 py-1.5 font-bold" title="Client original files">Client</th>
                <th className="px-2 py-1.5 font-bold">Updated</th>
              </tr>
            </thead>
            <tbody>
              {list.map((d, i) => (
                <tr
                  key={d.id}
                  aria-current={activeId === d.id}
                  onClick={() => void confirmDiscard().then((ok) => ok && reset({ type: 'document', id: d.id }))}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-2 py-1.5">{i + 1}</td>
                  <td className="px-2 py-1.5">
                    <button type="button" className="text-left">{d.title}</button>
                  </td>
                  <td className="px-2 py-1.5">{d.appFiles}</td>
                  <td className="px-2 py-1.5">{d.clientFiles}</td>
                  <td className="whitespace-nowrap px-2 py-1.5">{dateLabel(d.updatedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {list.length === 0 && <p className="p-3 text-muted">{documents.isLoading ? 'Loading…' : 'No documents yet.'}</p>}
        </div>
      }
      focusFirstOn={isNew ? selection : null}
      detailTitle="Dashboard"
      detailStatus={status}
      detailActions={
        canEdit && initial ? (
          <>
            {!isNew && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void askConfirm(`Delete "${record?.title ?? ''}" and all ${record?.files.length ?? 0} file(s) stored under it? This cannot be undone.`, { danger: true }).then((ok) => ok && remove.mutate())}
                className={`${btn} border-line bg-surface text-bad`}
              >
                Delete
              </button>
            )}
            <button type="button" disabled={!dirty || busy} onClick={() => { setForm(initial); setFieldErrors({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || busy} onClick={() => save.mutate()} className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface`}>
              {save.isPending ? 'Saving…' : 'Save'}
            </button>
          </>
        ) : undefined
      }
    >
      {errors.length > 0 && (
        <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>That could not be done.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {initial === null ? (
        <p className="p-4 text-muted">{emptyText}</p>
      ) : (
        <>
          <fieldset disabled={!canEdit} className="contents">
            <SectionBar>Document</SectionBar>
            <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] items-start gap-x-5 gap-y-3 px-3.5 py-3">
              <div>
                <label htmlFor="doc-title" className="mb-0.5 block text-xs text-muted">Title</label>
                <input id="doc-title" className={inputCls} maxLength={150} value={form.title} aria-invalid={fieldErrors.title ? true : undefined} onChange={(e) => change({ title: e.target.value })} />
                <FieldError message={fieldErrors.title} />
              </div>
              <div>
                <label htmlFor="doc-notes" className="mb-0.5 block text-xs text-muted">Notes</label>
                <textarea id="doc-notes" rows={2} className={inputCls} maxLength={1000} value={form.notes} aria-invalid={fieldErrors.notes ? true : undefined} onChange={(e) => change({ notes: e.target.value })} />
                <FieldError message={fieldErrors.notes} />
              </div>
            </div>
          </fieldset>
          {isNew ? (
            <p className="px-3.5 pb-4 text-muted">Save the document first, then upload its files.</p>
          ) : record ? (
            (['APP_GENERATED', 'CLIENT_ORIGINAL'] as const).map((source) => (
              <FilesPanel
                key={source}
                source={source}
                files={record.files.filter((f) => f.source === source)}
                canEdit={canEdit}
                busy={busy || download.isPending}
                onPick={(file) => pickFile(source, file)}
                onDownload={(f) => download.mutate(f)}
                onDelete={(f) => void askConfirm(`Delete the file "${f.fileName}"? This cannot be undone.`, { danger: true }).then((ok) => ok && removeFile.mutate(f))}
              />
            ))
          ) : null}
        </>
      )}
    </MasterDetail>
  );
}

const HINT: Record<DocumentSource, string> = {
  APP_GENERATED: 'Files made by the application. Download the current one to send to the client, or store here the file you downloaded from a report.',
  CLIENT_ORIGINAL: 'The client’s own original. Upload it when it comes back; the newest file is the current one.',
};

function FilesPanel({ source, files, canEdit, busy, onPick, onDownload, onDelete }: {
  source: DocumentSource;
  files: DocumentFileRecord[];
  canEdit: boolean;
  busy: boolean;
  onPick: (file: File | undefined) => void;
  onDownload: (file: DocumentFileRecord) => void;
  onDelete: (file: DocumentFileRecord) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const label = DOCUMENT_SOURCE_LABEL[source];
  return (
    <section aria-label={label}>
      <SectionBar>{label} documents</SectionBar>
      <div className="px-3.5 py-3">
        <p className="mb-2 text-xs text-muted">{HINT[source]}</p>
        {canEdit && (
          <>
            <input
              ref={input}
              type="file"
              hidden
              aria-label={`Choose ${label.toLowerCase()} file`}
              onChange={(e) => {
                onPick(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button type="button" disabled={busy} onClick={() => input.current?.click()} className={`${btn} mb-2 border-line bg-surface text-fg hover:border-brand-2`}>
              Upload file
            </button>
          </>
        )}
        {files.length === 0 ? (
          <p className="text-muted">No {label.toLowerCase()} file yet.</p>
        ) : (
          <table className="w-full border-collapse text-[13px]">
            <thead className="bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-2 py-1.5 font-bold">File</th>
                <th className="px-2 py-1.5 font-bold">Size</th>
                <th className="px-2 py-1.5 font-bold">Uploaded by</th>
                <th className="px-2 py-1.5 font-bold">On</th>
                <th className="px-2 py-1.5" />
              </tr>
            </thead>
            <tbody>
              {files.map((f, i) => (
                <tr key={f.id} className="border-b border-line">
                  <td className="px-2 py-1.5 break-all">
                    {f.fileName}
                    {i === 0 && <span className="ml-2 rounded bg-sel px-1.5 py-0.5 text-[11px] font-medium">Current</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5">{sizeLabel(f.size)}</td>
                  <td className="px-2 py-1.5">{f.uploadedBy}</td>
                  <td className="whitespace-nowrap px-2 py-1.5">{dateLabel(f.uploadedAt)}</td>
                  <td className="whitespace-nowrap px-2 py-1.5 text-right">
                    <button type="button" disabled={busy} onClick={() => onDownload(f)} className={`${btn} mr-1 border-line bg-surface text-fg hover:border-brand-2`}>
                      Download
                    </button>
                    {canEdit && (
                      <button type="button" disabled={busy} onClick={() => onDelete(f)} className={`${btn} border-line bg-surface text-bad`}>
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
}
