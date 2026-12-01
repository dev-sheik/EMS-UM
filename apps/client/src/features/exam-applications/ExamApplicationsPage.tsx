import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { ApplicationFilter, ApplicationKindFilter, ApplicationsData, CycleOption } from '@ems/shared';
import { MasterDetail } from '../../components/MasterDetail';
import { applicationsApi } from './api';
import { ApplicationSheet } from './ApplicationSheet';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border border-line bg-surface px-3 py-1 text-xs font-medium text-fg hover:border-brand-2 disabled:opacity-50';

/**
 * Exam Application Forms: one form per student of an exam cycle, batch and branch, worked out from the saved nominal
 * roll and the programme fees. The preview is the printed page, so "Print" sends exactly what is shown.
 */
export default function ExamApplicationsPage() {
  const [choice, setChoice] = useState<Partial<ApplicationFilter>>({});
  const [studentChoice, setStudentChoice] = useState<number | null>(null);
  const [printing, setPrinting] = useState<'one' | 'all' | null>(null);

  // One call for the first view: the filter choices and the forms for the starting filter.
  const screen = useQuery({ queryKey: ['exam-applications', 'screen'], queryFn: applicationsApi.screen });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);

  const filter: ApplicationFilter = {
    cycleId: choice.cycleId ?? screen.data?.filter.cycleId ?? null,
    branchId: choice.branchId ?? screen.data?.filter.branchId ?? null,
    batchYear: choice.batchYear ?? null,
    kind: choice.kind ?? 'BOTH',
  };
  const start = screen.data?.filter;
  const startsHere =
    screen.data !== undefined &&
    filter.cycleId === start?.cycleId &&
    filter.branchId === start?.branchId &&
    filter.kind === 'BOTH' &&
    (filter.batchYear === null || filter.batchYear === start?.batchYear);

  // Changing a filter is one more call; the starting filter is already loaded.
  const loaded = useQuery({
    queryKey: ['exam-applications', 'forms', filter.cycleId, filter.batchYear, filter.branchId, filter.kind],
    queryFn: () => applicationsApi.forms(filter),
    enabled: screen.data !== undefined && !startsHere,
  });
  const data: ApplicationsData | undefined = startsHere ? screen.data : loaded.data;
  const forms = useMemo(() => data?.forms ?? [], [data]);
  const resolved = data?.filter ?? filter;

  // Photos are bigger, so they come in a second call, only when someone on these forms has one.
  const photos = useQuery({
    queryKey: ['exam-applications', 'photos', resolved.cycleId, resolved.batchYear, resolved.branchId],
    queryFn: () => applicationsApi.photos(resolved),
    enabled: forms.some((f) => f.hasPhoto),
    staleTime: 60_000,
  });

  const selected = forms.find((f) => f.studentId === studentChoice) ?? forms[0];

  // Printing: show only the sheets to print, then open the print dialog.
  useEffect(() => {
    if (printing === null) return;
    const done = () => setPrinting(null);
    window.addEventListener('afterprint', done, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', done);
    };
  }, [printing]);

  const change = (next: Partial<ApplicationFilter>) => {
    setChoice({ ...choice, ...next, ...(next.batchYear === undefined && (next.cycleId !== undefined || next.branchId !== undefined) ? { batchYear: undefined } : {}) });
    setStudentChoice(null);
  };

  let emptyText = 'Choose a student on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (cycles.length === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if (branches.length === 0) emptyText = 'There are no branches yet. Add one under Setup → Programmes & Branches first.';
  else if (data && !data.rollExists) emptyText = 'No nominal roll has been saved for this cycle, batch and branch yet. Build it under Exam Preparation → Nominal Roll first.';
  else if (data && forms.length === 0) emptyText = 'No student has papers of this kind on the saved roll.';

  const sheetsToPrint = printing === 'all' ? forms : printing === 'one' && selected ? [selected] : [];

  return (
    <>
      <div className="h-full print:hidden">
        <MasterDetail
          storageKey="exam-application-forms"
          listTitle="Students"
          listCount={forms.length}
          list={
            <>
              <div className="grid gap-2 border-b border-line p-2">
                <div>
                  <label htmlFor="ap-cycle" className="mb-0.5 block text-xs text-muted">Exam cycle</label>
                  <select id="ap-cycle" className={selectCls} value={filter.cycleId ?? ''} onChange={(e) => change({ cycleId: Number(e.target.value) })}>
                    {cycles.length === 0 && <option value="">No exam cycles yet</option>}
                    {cycles.map((c) => (
                      <option key={c.id} value={c.id}>{cycleLabel(c)}</option>
                    ))}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label htmlFor="ap-batch" className="mb-0.5 block text-xs text-muted">Batch</label>
                    <select id="ap-batch" className={selectCls} value={resolved.batchYear ?? ''} onChange={(e) => change({ batchYear: Number(e.target.value) })}>
                      {(data?.batches.length ?? 0) === 0 && <option value="">No batches</option>}
                      {(data?.batches ?? []).map((b) => (
                        <option key={b} value={b}>{b}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="ap-kind" className="mb-0.5 block text-xs text-muted">Application</label>
                    <select id="ap-kind" className={selectCls} value={filter.kind} onChange={(e) => change({ kind: e.target.value as ApplicationKindFilter })}>
                      <option value="BOTH">Both</option>
                      <option value="REGULAR">Regular</option>
                      <option value="ARREAR">Arrear</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label htmlFor="ap-branch" className="mb-0.5 block text-xs text-muted">Programme / branch</label>
                  <select id="ap-branch" className={selectCls} value={filter.branchId ?? ''} onChange={(e) => change({ branchId: Number(e.target.value) })}>
                    {branches.length === 0 && <option value="">No branches yet</option>}
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
                    <tr>
                      <th className="px-2 py-1.5 font-bold">Reg. no.</th>
                      <th className="px-2 py-1.5 font-bold">Student name</th>
                      <th className="px-2 py-1.5 text-right font-bold">Papers</th>
                      <th className="px-2 py-1.5 text-right font-bold">Fee</th>
                    </tr>
                  </thead>
                  <tbody>
                    {forms.map((f) => (
                      <tr
                        key={f.studentId}
                        aria-current={f.studentId === selected?.studentId}
                        onClick={() => setStudentChoice(f.studentId)}
                        className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                      >
                        <td className="px-2 py-1.5 font-mono text-xs">{f.registerNo || f.admissionNo}</td>
                        <td className="px-2 py-1.5">
                          <button type="button" onClick={() => setStudentChoice(f.studentId)} className="text-left">{f.name}</button>
                        </td>
                        <td className="px-2 py-1.5 text-right">{f.papers.length}</td>
                        <td className="px-2 py-1.5 text-right">{money(f.feeTotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {forms.length === 0 && <p className="p-3 text-muted">{loaded.isFetching ? 'Loading…' : 'No forms.'}</p>}
              </div>
            </>
          }
          detailTitle="Application form"
          detailActions={
            forms.length > 0 ? (
              <>
                <button type="button" onClick={() => setPrinting('one')} className={btn}>Print this form</button>
                <button type="button" onClick={() => setPrinting('all')} className={btn}>{`Print all (${forms.length} forms)`}</button>
              </>
            ) : undefined
          }
        >
          {data && data.warnings.length > 0 && (
            <div role="status" className="m-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
              <ul className="list-disc pl-5">
                {data.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}
          {data?.sensitiveHidden && forms.length > 0 && (
            <p className="px-3.5 pt-2 text-[12.5px] text-muted">Addresses and contact details are left off these forms because you have Read access only.</p>
          )}
          {selected && data ? (
            <div className="overflow-auto bg-surface-2 p-3">
              <ApplicationSheet form={selected} institution={data.institution} cycle={data.cycle} rates={data.rates} photo={photos.data?.[selected.studentId]} />
            </div>
          ) : (
            <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
          )}
        </MasterDetail>
      </div>

      {/* Only what is sent to the printer: one sheet, or every sheet, each on its own page. */}
      {data && sheetsToPrint.length > 0 && (
        <div className="page-application hidden print:block">
          {sheetsToPrint.map((f) => (
            <ApplicationSheet key={f.studentId} form={f} institution={data.institution} cycle={data.cycle} rates={data.rates} photo={photos.data?.[f.studentId]} />
          ))}
        </div>
      )}
    </>
  );
}
