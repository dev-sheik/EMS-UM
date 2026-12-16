import { useEffect, useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toPassportJpeg } from '../../lib/image';
import { errorLines } from '../../lib/errors';
import { studentsApi } from './api';
import { askConfirm } from '../../lib/confirm';

interface Props {
  /** The saved student, or null for a student that has not been saved yet. */
  studentId: number | null;
  /** When the saved photo last changed (null: none). Used to reload the picture after an upload. */
  photoUpdatedAt: string | null;
  /** A picture chosen for a student that is not saved yet; it is uploaded right after the first save. */
  pending: Blob | null;
  onPending: (photo: Blob | null) => void;
  disabled: boolean;
}

/** Turns a blob into a picture address and releases it when it is no longer shown. */
function useObjectUrl(blob: Blob | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const made = URL.createObjectURL(blob);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [blob]);
  return url;
}

/** The passport-size photo shown with the bio data, with upload, change and remove. */
export function StudentPhoto({ studentId, photoUpdatedAt, pending, onPending, disabled }: Readonly<Props>) {
  const queryClient = useQueryClient();
  const picker = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string[]>([]);

  const saved = useQuery({
    queryKey: ['students', 'photo', studentId, photoUpdatedAt],
    queryFn: () => studentsApi.photo(studentId as number),
    enabled: studentId !== null && photoUpdatedAt !== null && pending === null,
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
  const src = useObjectUrl(pending ?? (photoUpdatedAt !== null ? saved.data : null));

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['students', 'detail', studentId] });
  };
  const upload = useMutation({
    mutationFn: (photo: Blob) => studentsApi.setPhoto(studentId as number, photo),
    onSuccess: () => {
      setProblem([]);
      refresh();
    },
    onError: (e) => setProblem(errorLines(e)),
  });
  const remove = useMutation({
    mutationFn: () => studentsApi.removePhoto(studentId as number),
    onSuccess: () => {
      setProblem([]);
      refresh();
    },
    onError: (e) => setProblem(errorLines(e)),
  });
  const busy = upload.isPending || remove.isPending;

  const choose = async (file: File | undefined) => {
    if (picker.current) picker.current.value = '';
    if (!file) return;
    try {
      const photo = await toPassportJpeg(file);
      setProblem([]);
      if (studentId === null) onPending(photo);
      else upload.mutate(photo);
    } catch (e) {
      setProblem([e instanceof Error ? e.message : 'That picture could not be used.']);
    }
  };

  const has = pending !== null || photoUpdatedAt !== null;
  const btn = 'flex-1 rounded border border-line bg-surface px-2 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50';

  return (
    <figure className="m-0 w-[152px] shrink-0">
      {/* The box takes the picture's own proportions, so none of it is cropped. */}
      <div className="grid w-[152px] place-items-center overflow-hidden rounded border border-line bg-surface-2">
        {src ? (
          <img src={src} alt="Student photo" className="block h-auto max-h-[280px] w-full object-contain" />
        ) : (
          <span className="grid h-[198px] place-items-center px-3 text-center text-xs text-muted">
            {studentId !== null && photoUpdatedAt !== null && saved.isLoading ? 'Loading…' : 'No photo'}
          </span>
        )}
      </div>
      {!disabled && (
        <figcaption className="mt-1.5 flex gap-1.5">
          <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => void choose(e.target.files?.[0])} aria-label="Choose student photo" />
          <button type="button" disabled={busy} onClick={() => picker.current?.click()} className={btn}>
            {busy ? 'Saving…' : has ? 'Change' : 'Upload photo'}
          </button>
          {has && (
            <button
              type="button"
              disabled={busy}
              onClick={() => (pending !== null ? onPending(null) : void askConfirm('Remove this photo?', { danger: true }).then((ok) => ok && remove.mutate()))}
              className={`${btn} text-bad`}
            >
              Remove
            </button>
          )}
        </figcaption>
      )}
      {studentId === null && pending !== null && <p className="mt-1 text-[11px] text-muted">The photo is saved with the student.</p>}
      {problem.length > 0 && (
        <p role="alert" className="mt-1 text-[11px] text-bad">
          {problem.join(' ')}
        </p>
      )}
    </figure>
  );
}
