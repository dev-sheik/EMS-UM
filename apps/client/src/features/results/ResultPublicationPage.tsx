import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { PublicationList, PublicationRow, PublicationSaveInput } from '@ems/shared';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { askConfirm } from '../../lib/confirm';

const publicationsApi = {
  list: async () => (await api.get<PublicationList>('/result-publications')).data,
  save: async (body: PublicationSaveInput) => (await api.put<PublicationList>('/result-publications', body)).data,
};

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const queryKey = ['result-publications'];

type Edit = Pick<PublicationRow, 'published' | 'publishedOn'>;

/**
 * Result publication: for each exam cycle (year, semester, term) whether its results are published
 * and on what date. Every cycle arrives in one call and all changes are saved together.
 */
export default function ResultPublicationPage() {
  const queryClient = useQueryClient();
  const [yearChoice, setYearChoice] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<number, Edit>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const publications = useQuery({ queryKey, queryFn: publicationsApi.list });
  const rows = useMemo(() => publications.data?.rows ?? [], [publications.data]);
  const years = useMemo(() => [...new Set(rows.map((r) => r.examYear))], [rows]);
  const year = yearChoice ?? years[0] ?? null;
  const yearRows = rows.filter((r) => r.examYear === year);

  const valueOf = (r: PublicationRow): Edit => edits[r.cycleId] ?? { published: r.published, publishedOn: r.publishedOn };
  const changedRows = yearRows.filter((r) => {
    const e = edits[r.cycleId];
    return e !== undefined && (e.published !== r.published || e.publishedOn !== r.publishedOn);
  });
  const dirty = changedRows.length > 0;

  const save = useMutation({
    mutationFn: () => publicationsApi.save({ updates: changedRows.map((r) => ({ cycleId: r.cycleId, ...valueOf(r) })) }),
    onSuccess: (data) => {
      queryClient.setQueryData(queryKey, data);
      setEdits({});
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  const change = (r: PublicationRow, next: Partial<Edit>) => {
    setEdits({ ...edits, [r.cycleId]: { ...valueOf(r), ...next } });
    setSaved(false);
  };
  const chooseYear = async (y: number) => {
    if (dirty && !(await askConfirm('Discard your unsaved changes?'))) return;
    setYearChoice(y);
    setEdits({});
    setErrors([]);
    setSaved(false);
  };

  const status = dirty ? 'EDITING' : saved ? 'SAVED' : '';
  const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';

  let emptyText = 'Choose an examination year on the left.';
  if (publications.isError) emptyText = 'Could not load this screen.';
  else if (publications.isLoading) emptyText = 'Loading…';
  else if (rows.length === 0) emptyText = 'There are no examination cycles yet. Add them under Setup → Exam Settings first.';

  return (
    <MasterDetail
      storageKey="result-publication"
      listTitle="Examination years"
      listCount={years.length}
      list={
        <ul className="pb-1.5">
          {years.map((y) => {
            const ofYear = rows.filter((r) => r.examYear === y);
            const live = ofYear.filter((r) => r.live).length;
            return (
              <li key={y}>
                <button
                  type="button"
                  aria-current={y === year}
                  onClick={() => chooseYear(y)}
                  className="block w-full border-b border-l-[3px] border-b-line border-l-transparent px-3 py-2 text-left hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <b className="block font-semibold">{y}</b>
                  <span className="text-[12.5px] text-muted">{live} of {ofYear.length} published</span>
                </button>
              </li>
            );
          })}
          {years.length === 0 && <li className="p-3 text-muted">{publications.isLoading ? 'Loading…' : 'No examination cycles yet.'}</li>}
        </ul>
      }
      detailTitle="Result publications"
      detailStatus={status}
      detailActions={
        yearRows.length > 0 ? (
          <>
            <button type="button" disabled={!dirty || save.isPending} onClick={() => { setEdits({}); setErrors([]); }} className={`${btn} border-line bg-surface text-fg`}>
              Cancel
            </button>
            <button type="button" disabled={!dirty || save.isPending} onClick={() => save.mutate()} className={`${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface`}>
              {save.isPending ? 'Saving…' : 'Update'}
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
      {yearRows.length === 0 ? (
        <p className="p-4 text-muted">{emptyText}</p>
      ) : (
        <>
          <SectionBar aside="A result is visible to students once it is published and its date has arrived">{`Examination year ${year}`}</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            <table className="w-full min-w-[620px] border-collapse text-[13px]">
              <thead>
                <tr className="text-left text-xs text-fg">
                  <th className="px-2 py-1 font-bold">S.No</th>
                  <th className="px-2 py-1 font-bold">Ex. year</th>
                  <th className="px-2 py-1 font-bold">Semester</th>
                  <th className="px-2 py-1 font-bold">Term</th>
                  <th className="px-2 py-1 font-bold">Published</th>
                  <th className="px-2 py-1 font-bold">Publication on</th>
                  <th className="px-2 py-1 font-bold">Status</th>
                </tr>
              </thead>
              <tbody>
                {yearRows.map((r, i) => {
                  const v = valueOf(r);
                  return (
                    <tr key={r.cycleId} className="border-t border-line">
                      <td className="px-2 py-1.5">{i + 1}</td>
                      <td className="px-2 py-1.5">{r.examYear}</td>
                      <td className="px-2 py-1.5">{SEMESTER[r.semester]}</td>
                      <td className="px-2 py-1.5">{TERM[r.term]}</td>
                      <td className="px-2 py-1.5">
                        <input type="checkbox" aria-label={`Published: ${SEMESTER[r.semester]}, ${TERM[r.term]}`} checked={v.published} onChange={(e) => change(r, { published: e.target.checked })} />
                      </td>
                      <td className="px-2 py-1.5">
                        <input type="date" aria-label={`Publication date: ${SEMESTER[r.semester]}, ${TERM[r.term]}`} className="rounded border border-line bg-surface px-2 py-1" value={v.publishedOn} onChange={(e) => change(r, { publishedOn: e.target.value })} />
                      </td>
                      <td className="px-2 py-1.5">
                        {r.live ? 'Live' : r.published ? 'Scheduled' : 'Not published'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </MasterDetail>
  );
}
