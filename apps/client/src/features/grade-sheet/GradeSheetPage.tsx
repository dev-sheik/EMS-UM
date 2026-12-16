import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { GradeSheet, GradeSheetIssued, GradeSheetScreen } from '@ems/shared';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';
import { GradeSheetView } from './GradeSheetView';

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';
const dmy = (iso: string) => iso.slice(0, 10).split('-').reverse().join('-');

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * Consolidated Grade Sheet (UG): a student's cleared courses from published results, with the CGPA and classification, laid out
 * for A4. Printing records the sheet in the issue register with a serial number; a reprint is a numbered duplicate.
 */
export default function GradeSheetPage() {
  const { can } = useAccess();
  const canIssue = can('consolidated-grade-sheet', 'FULL');
  const queryClient = useQueryClient();

  const [choice, setChoice] = useState<{ batchYear?: number; branchId?: number }>({});
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState<number | null>(null);
  const [folio, setFolio] = useState('');
  const [serial, setSerial] = useState('');
  const [topMm, setTopMm] = useState(0);
  const [leftMm, setLeftMm] = useState(0);
  const [duplicate, setDuplicate] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [printing, setPrinting] = useState<GradeSheetIssued | null>(null);

  const screen = useQuery({
    queryKey: ['grade-sheets', 'screen', choice.batchYear ?? null, choice.branchId ?? null],
    queryFn: async () => (await api.get<GradeSheetScreen>('/grade-sheets/screen', { params: choice })).data,
    placeholderData: (previous) => previous,
  });
  // The branches Programmes & Branches lists for the batch on screen.
  const allBranches = screen.data?.branches ?? [];
  const batchBranches = branchesOfBatch(allBranches, screen.data?.batchYear, screen.data?.batches);
  const students = (screen.data?.students ?? []).filter((s) => `${s.name} ${s.registerNo}`.toLowerCase().includes(search.trim().toLowerCase()));
  const picked = students.find((s) => s.studentId === studentId) ?? students[0] ?? null;

  const sheetQuery = useQuery({
    queryKey: ['grade-sheets', 'sheet', picked?.studentId],
    queryFn: async () => (await api.get<GradeSheet>(`/grade-sheets/student/${picked?.studentId}`)).data,
    enabled: picked !== null,
  });
  const sheet = sheetQuery.data;
  const original = sheet?.issues.find((i) => !i.isDuplicate);
  const issuedBefore = original !== undefined;

  const choose = (id: number) => {
    setStudentId(id);
    setFolio('');
    setSerial('');
    setDuplicate(false);
    setErrors([]);
  };

  const issue = useMutation({
    mutationFn: async () =>
      (await api.post<GradeSheetIssued>('/grade-sheets/issue', { studentId: picked?.studentId, folioNo: folio, serialNo: serial, duplicate: duplicate || issuedBefore })).data,
    onSuccess: (result) => {
      setPrinting(result);
      setErrors([]);
      void queryClient.invalidateQueries({ queryKey: ['grade-sheets'] });
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  // Printing: show only the sheet, then open the print dialog.
  useEffect(() => {
    if (printing === null) return;
    const finish = () => setPrinting(null);
    window.addEventListener('afterprint', finish, { once: true });
    const timer = setTimeout(() => window.print(), 80);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [printing]);

  const isDuplicate = duplicate || issuedBefore;
  let emptyText = 'No students match.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.students.length ?? 0) === 0) emptyText = 'There are no students in this batch and branch.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="gs-batch" label="Batch">
            <select
              id="gs-batch"
              className={inputCls}
              value={screen.data?.batchYear ?? ''}
              onChange={(e) => {
                // A branch that is not in the new batch gives way to the batch's first.
                const batchYear = Number(e.target.value);
                const keep = branchInBatch(branchesOfBatch(allBranches, batchYear, screen.data?.batches), screen.data?.branchId);
                setChoice({ ...choice, batchYear, ...(keep !== null ? { branchId: keep } : {}) });
                setStudentId(null);
              }}
            >
              {(screen.data?.batches ?? []).map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </Field>
          <Field id="gs-branch" label="Programme / branch">
            <select id="gs-branch" className={inputCls} value={screen.data?.branchId ?? ''} onChange={(e) => (setChoice({ ...choice, branchId: Number(e.target.value) }), setStudentId(null))}>
              {batchBranches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </Field>
          <Field id="gs-search" label="Find a student">
            <input id="gs-search" className={inputCls} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Name or register number" />
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <aside aria-label="Students" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Students</div>
            {students.length === 0 ? (
              <p className="p-4 text-muted">{emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['Register no.', 'Name', 'Cleared', 'Not cleared', 'CGPA', 'Last serial'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {students.map((s) => (
                      <tr key={s.studentId} aria-selected={picked?.studentId === s.studentId} onClick={() => choose(s.studentId)} className={`cursor-pointer border-t border-line ${picked?.studentId === s.studentId ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                        <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo}</td>
                        <td className="px-2 py-1.5">{s.name}</td>
                        <td className="px-2 py-1.5 text-right">{s.cleared}</td>
                        <td className="px-2 py-1.5 text-right">{s.notCleared || ''}</td>
                        <td className="px-2 py-1.5 text-right">{s.cgpa ?? ''}</td>
                        <td className="px-2 py-1.5 font-mono text-xs">{s.lastSerial}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </aside>

          <section aria-label="Grade sheet" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>Consolidated grade sheet</span>
              <span className="flex-1" />
              {canIssue && (
                <button type="button" className={`${btn} ${primary} normal-case tracking-normal`} disabled={!sheet || sheet.courses.length === 0 || sheet.notCleared > 0 || issue.isPending} onClick={() => issue.mutate()}>
                  {issue.isPending ? 'Saving…' : isDuplicate ? 'Print duplicate' : 'Print'}
                </button>
              )}
            </div>
            <div className="min-h-0 overflow-auto px-3.5 py-3">
              {errors.length > 0 && (
                <div role="alert" className="mb-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                  <b>That could not be done.</b>
                  <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                </div>
              )}
              {!sheet ? (
                <p className="text-muted">{sheetQuery.isFetching ? 'Loading…' : 'Choose a student on the left.'}</p>
              ) : (
                <>
                  {sheet.notCleared > 0 && (
                    <p role="alert" className="mb-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
                      {sheet.notCleared} registered course(s) are not cleared yet, so the sheet cannot be printed. Only cycles marked published under Result Publication are used.
                    </p>
                  )}
                  {sheet.courses.length === 0 && sheet.notCleared === 0 && (
                    <p className="mb-3 rounded bg-tint px-3 py-2 text-[13px]">This student has no cleared courses in published results yet.</p>
                  )}
                  {canIssue && (
                    <div className="mb-3 grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] items-end gap-3">
                      <Field id="gs-folio" label="Folio number"><input id="gs-folio" className={inputCls} maxLength={30} value={folio} onChange={(e) => setFolio(e.target.value)} /></Field>
                      <Field id="gs-serial" label="Serial number">
                        <input id="gs-serial" className={inputCls} maxLength={40} value={serial} placeholder={sheet.nextSerial} onChange={(e) => setSerial(e.target.value)} />
                      </Field>
                      <Field id="gs-top" label="TOP (mm)"><input id="gs-top" type="number" min={0} max={50} className={inputCls} value={topMm} onChange={(e) => setTopMm(Math.max(0, Number(e.target.value) || 0))} /></Field>
                      <Field id="gs-left" label="LEFT (mm)"><input id="gs-left" type="number" min={0} max={50} className={inputCls} value={leftMm} onChange={(e) => setLeftMm(Math.max(0, Number(e.target.value) || 0))} /></Field>
                      <label className="flex items-center gap-2 pb-1.5 text-[13px]">
                        <input type="checkbox" checked={isDuplicate} disabled={issuedBefore} onChange={(e) => setDuplicate(e.target.checked)} />
                        Print as duplicate
                      </label>
                    </div>
                  )}
                  {issuedBefore && <p className="mb-3 text-[12.5px] text-muted">Already issued ({original?.serialNo}), so any further print is a numbered duplicate.</p>}
                  {sheet.issues.length > 0 && (
                    <details className="mb-3 text-[13px]">
                      <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-muted">Issue register ({sheet.issues.length})</summary>
                      <table className="mt-1 w-full border-collapse text-[12.5px]">
                        <thead>
                          <tr className="text-left text-xs">{['Serial no.', 'Folio', 'Printed', 'Type'].map((h) => <th key={h} className="px-2 py-1 font-bold">{h}</th>)}</tr>
                        </thead>
                        <tbody>
                          {sheet.issues.map((i) => (
                            <tr key={i.id} className="border-t border-line">
                              <td className="px-2 py-1 font-mono text-xs">{i.serialNo}</td>
                              <td className="px-2 py-1">{i.folioNo}</td>
                              <td className="px-2 py-1">{dmy(i.printedAt)}</td>
                              <td className="px-2 py-1">{i.isDuplicate ? `Duplicate of ${i.copyOfSerial}` : 'Original'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </details>
                  )}
                  <div className="overflow-auto rounded border border-line bg-neutral-100 p-2">
                    <div className="origin-top-left scale-[0.72]" style={{ width: '190mm', marginBottom: '-30%' }}>
                      <GradeSheetView sheet={sheet} serialNo={serial || sheet.nextSerial} folioNo={folio} duplicateOf={isDuplicate ? (original?.serialNo ?? '') : ''} topMm={topMm} leftMm={leftMm} />
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {printing && (
        <div className="page-application hidden print:block">
          <GradeSheetView sheet={printing.sheet} serialNo={printing.issue.serialNo} folioNo={printing.issue.folioNo} duplicateOf={printing.issue.copyOfSerial} topMm={topMm} leftMm={leftMm} />
        </div>
      )}
    </>
  );
}
