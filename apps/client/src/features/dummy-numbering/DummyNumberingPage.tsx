import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  EXAM_SESSIONS,
  assignDummyNumbers,
  canSequenceShuffle,
  sessionLabel,
  type CycleOption,
  type DummyData,
  type DummyMode,
  type DummyScreen,
  type DummySetup,
  type DummyStudents,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { StatusBadge } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { askConfirm } from '../../lib/confirm';
import { errorLines } from '../../lib/errors';
import { BookReference, StickerSheets } from './DummyPrint';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const cycleLabel = (c: CycleOption) => `${c.year} · ${SEMESTER[c.semester]} · ${TERM[c.term]}${c.isCurrent ? ' (current)' : ''}`;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

const inputCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg`;
const primary =
  'border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100! disabled:hover:bg-surface';

function Field({ id, label, children }: Readonly<{ id: string; label: string; children: React.ReactNode }>) {
  return (
    <div>
      <label htmlFor={id} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

/**
 * Dummy Numbering: gives each student a confidential number for a paper. Numbers are worked out on screen (ordered, random
 * or shuffled by cover) and only stored when saved. This module is all-or-nothing: whoever has it sees the register
 * number to dummy number list.
 */
export default function DummyNumberingPage() {
  const queryClient = useQueryClient();
  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [date, setDate] = useState('');
  const [session, setSession] = useState('');
  const [qpCode, setQpCode] = useState<string | null>(null);
  // undefined: not typed yet (show the saved start, if the paper is numbered); null: cleared by the user.
  const [fromNo, setFromNo] = useState<number | null | undefined>(undefined);
  const [toNo, setToNo] = useState<number | null>(null);
  const [preview, setPreview] = useState<Map<number, number> | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const [printing, setPrinting] = useState<{ kind: 'STICKERS' | 'BOOKREF'; setup: DummySetup | null } | null>(null);

  const screen = useQuery({ queryKey: ['dummy', 'screen'], queryFn: async () => (await api.get<DummyScreen>('/dummy-numbering/screen')).data });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: ['dummy', 'data', cycleId],
    queryFn: async () => (await api.get<DummyData>('/dummy-numbering', { params: { cycleId } })).data,
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: DummyData | undefined = cycleId === startCycle ? screen.data : loaded.data;
  const coverSize = screen.data?.scriptsPerCover ?? 25;

  const papers = useMemo(() => (data?.papers ?? []).filter((p) => (date === '' || p.examDate === date) && (session === '' || p.session === session)), [data, date, session]);
  const paper = papers.find((p) => p.qpCode === qpCode) ?? papers[0] ?? null;

  const studentsQuery = useQuery({
    queryKey: ['dummy', 'students', cycleId, paper?.qpCode],
    queryFn: async () => (await api.get<DummyStudents>('/dummy-numbering/students', { params: { cycleId, qpCode: paper?.qpCode } })).data,
    enabled: paper !== null && cycleId !== null,
  });
  const students = studentsQuery.data?.students ?? [];
  const savedNumbers = students.map((s) => s.dummyNo).filter((n): n is number => n !== null);
  const shownNumber = (id: number, saved: number | null) => preview?.get(id) ?? saved;
  const shownAll = students.map((s) => shownNumber(s.studentId, s.dummyNo)).filter((n): n is number => n !== null);
  // Given automatically by the paper's place in the cycle's exam order, and kept once saved.
  const bundleRefValue = studentsQuery.data?.bundleRefNo ?? paper?.bundleRefNo ?? '';
  const fromValue: number | null = fromNo === undefined ? (paper?.fromNo ?? null) : fromNo;

  const changePaper = (code: string) => {
    setQpCode(code);
    setFromNo(undefined);
    setToNo(null);
    setPreview(null);
    setErrors([]);
    setSaved(false);
  };

  const store = (result: DummyData) => {
    queryClient.setQueryData(['dummy', 'data', result.cycleId], result);
    if (result.cycleId === startCycle) queryClient.setQueryData(['dummy', 'screen'], (old: DummyScreen | undefined) => (old ? { ...old, ...result } : old));
    void queryClient.invalidateQueries({ queryKey: ['dummy', 'students', result.cycleId] });
  };
  const save = useMutation({
    mutationFn: async () =>
      (
        await api.put<DummyData>('/dummy-numbering', {
          cycleId,
          qpCode: paper?.qpCode,
          assignments: students.map((s) => ({ studentId: s.studentId, dummyNo: shownNumber(s.studentId, s.dummyNo) as number })),
        })
      ).data,
    onSuccess: (result) => {
      store(result);
      setPreview(null);
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const clear = useMutation({
    mutationFn: async () => (await api.delete<DummyData>('/dummy-numbering', { params: { cycleId, qpCode: paper?.qpCode } })).data,
    onSuccess: (result) => {
      store(result);
      setPreview(null);
      setErrors([]);
      setSaved(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const download = useMutation({
    mutationFn: async () => (await api.get<Blob>('/dummy-numbering/export', { params: { cycleId, qpCode: paper?.qpCode }, responseType: 'blob' })).data,
    onSuccess: (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'dummy-numbers.xlsx';
      link.click();
      URL.revokeObjectURL(url);
    },
    onError: () => setErrors(['Could not export the numbers.']),
  });

  // Printing: show only the sheets, then open the print dialog.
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
  const print = async (kind: 'STICKERS' | 'BOOKREF') => {
    try {
      const setup = kind === 'BOOKREF' ? (await api.get<DummySetup>('/dummy-numbering/setup', { params: { cycleId } })).data : null;
      setPrinting({ kind, setup });
    } catch (error) {
      setErrors(errorLines(error));
    }
  };

  const assign = async (mode: DummyMode) => {
    if (students.length === 0) return;
    if (fromValue === null || fromValue < 1) {
      setErrors(['Enter the starting number (From) first.']);
      return;
    }
    if (toNo !== null && toNo - fromValue + 1 < students.length) {
      setErrors([`The range ${fromValue} to ${toNo} holds ${Math.max(0, toNo - fromValue + 1)} numbers, but ${students.length} students need one.`]);
      return;
    }
    // A dummy number is used once in the cycle: the new numbers may not overlap another paper's.
    const last = fromValue + students.length - 1;
    const clash = (data?.papers ?? []).find((p) => p.qpCode !== paper?.qpCode && p.fromNo !== null && p.toNo !== null && fromValue <= p.toNo && last >= p.fromNo);
    if (clash) {
      setErrors([`${fromValue} to ${last} overlaps the numbers ${clash.fromNo} to ${clash.toNo} already given to ${clash.qpCode}. Start after ${clash.toNo} or choose another range.`]);
      return;
    }
    if (mode === 'SEQUENCE' && !canSequenceShuffle(students.length)) {
      setErrors([`Sequence shuffle gives each ten students a run of ten consecutive numbers and mixes the runs, and ${students.length} students make fewer than two full runs of ten, so it would give the same result as Ordered. Use Random shuffle instead.`]);
      return;
    }
    if (savedNumbers.length > 0 && preview === null && !(await askConfirm('This paper already has dummy numbers. Number it again?'))) return;
    const result = assignDummyNumbers(students.map((s) => s.studentId), fromValue, mode);
    setPreview(new Map(result.map((r) => [r.studentId, r.dummyNo])));
    setErrors([]);
    setSaved(false);
  };

  const status = preview ? 'EDITING' : saved ? 'SAVED' : '';
  const dates = [...new Set((data?.papers ?? []).map((p) => p.examDate).filter(Boolean))].sort();
  let emptyText = 'No question papers match these filters.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if ((screen.data?.cycles.length ?? 0) === 0) emptyText = 'There are no exam cycles yet. Add one under Setup → Exam Settings first.';
  else if ((data?.papers.length ?? 0) === 0) emptyText = 'No question paper codes are assigned for this cycle yet. Assign them under Exam Preparation → Question Paper Code Assignment first.';

  return (
    <>
      <div className="flex min-h-0 flex-col gap-3 print:hidden lg:h-full">
        <div className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-3 rounded border border-line bg-surface px-3.5 py-3">
          <Field id="dn-cycle" label="Exam cycle">
            <select id="dn-cycle" className={inputCls} value={cycleId ?? ''} onChange={(e) => (setCycleChoice(Number(e.target.value)), setQpCode(null), setPreview(null))}>
              {(screen.data?.cycles ?? []).length === 0 && <option value="">No exam cycles yet</option>}
              {(screen.data?.cycles ?? []).map((c) => <option key={c.id} value={c.id}>{cycleLabel(c)}</option>)}
            </select>
          </Field>
          <Field id="dn-date" label="Exam date">
            <select id="dn-date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)}>
              <option value="">All</option>
              {dates.map((d) => <option key={d} value={d}>{dmy(d)}</option>)}
            </select>
          </Field>
          <Field id="dn-session" label="Session">
            <select id="dn-session" className={inputCls} value={session} onChange={(e) => setSession(e.target.value)}>
              <option value="">All</option>
              {EXAM_SESSIONS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        </div>

        <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <section aria-label="Papers" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">Question papers</div>
            {papers.length === 0 ? (
              <p className="p-4 text-muted">{loaded.isFetching ? 'Loading…' : emptyText}</p>
            ) : (
              <div className="min-h-0 overflow-auto">
                <table className="w-full min-w-[560px] border-collapse text-[13px]">
                  <thead>
                    <tr className="text-left text-xs">
                      {['Q.P. code', 'Subject name', 'Date', 'Reg.', 'Abs.', 'App.', 'From', 'To', 'B.R.No.'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {papers.map((p) => (
                      <tr key={p.qpCode} aria-selected={paper?.qpCode === p.qpCode} onClick={() => changePaper(p.qpCode)} className={`cursor-pointer border-t border-line ${paper?.qpCode === p.qpCode ? 'bg-tint' : 'hover:bg-tint/50'}`}>
                        <td className="px-2 py-1.5 font-mono text-xs">{p.qpCode}</td>
                        <td className="px-2 py-1.5">{p.subjectName}{p.alsoFor.length > 0 && <span className="text-muted"> (+{p.alsoFor.length})</span>}</td>
                        <td className="px-2 py-1.5">{dmy(p.examDate)}{p.session ? ` ${sessionLabel(p.session)}` : ''}</td>
                        <td className="px-2 py-1.5 text-right">{p.registered}</td>
                        <td className="px-2 py-1.5 text-right">{p.absent}</td>
                        <td className="px-2 py-1.5 text-right">{p.appeared}</td>
                        <td className="px-2 py-1.5">{p.fromNo ?? ''}</td>
                        <td className="px-2 py-1.5">{p.toNo ?? ''}</td>
                        <td className="px-2 py-1.5">{p.bundleRefNo}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section aria-label="Numbering" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
            <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
              <span>{paper ? `Dummy numbers · ${paper.qpCode}` : 'Dummy numbers'}</span>
              <span className="flex-1" />
              {status && <StatusBadge>{status}</StatusBadge>}
            </div>
            <div className="min-h-0 overflow-y-auto px-3.5 py-3">
              {!paper && <p className="text-muted">{emptyText}</p>}
              {paper && (
                <>
                  <div className="grid grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-x-4 gap-y-3">
                    <Field id="dn-from" label="From"><AmountInput id="dn-from" decimals={0} className={inputCls} placeholder="Starting number" value={fromValue} onChange={setFromNo} /></Field>
                    <Field id="dn-to" label="To (optional)"><AmountInput id="dn-to" decimals={0} className={inputCls} value={toNo} onChange={setToNo} /></Field>
                    <Field id="dn-ref" label="B.R.No. (automatic)"><input id="dn-ref" readOnly className={`${inputCls} bg-surface-2 font-mono`} value={bundleRefValue} title="Given automatically, in order of exam date and session" /></Field>
                  </div>
                  <p className="mt-2 text-[12.5px] text-muted">
                    {students.length} students · {coverSize} scripts per cover{screen.data?.scriptsPerCover ? '' : ' (not set in Exam Settings; 25 used)'}.
                    {screen.data?.autoShuffle ? ' Auto shuffle is on in Exam Settings: Random shuffle is the usual choice.' : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <button type="button" className={plain} disabled={students.length === 0} onClick={() => void assign('ORDERED')}>Ordered</button>
                    <button type="button" className={plain} disabled={students.length === 0} onClick={() => void assign('RANDOM')}>Random shuffle</button>
                    <button type="button" className={plain} disabled={students.length === 0} onClick={() => void assign('SEQUENCE')}>Sequence shuffle</button>
                    <button type="button" className={`${btn} ${primary}`} disabled={preview === null || save.isPending || shownAll.length !== students.length} onClick={() => save.mutate()}>
                      {save.isPending ? 'Saving…' : 'Save'}
                    </button>
                    <button type="button" className={`${plain} text-bad`} disabled={savedNumbers.length === 0 || clear.isPending} onClick={() => void askConfirm(`Clear the dummy numbers of ${paper.qpCode}?`, { danger: true }).then((ok) => ok && clear.mutate())}>Clear</button>
                    <span className="flex-1" />
                    <button type="button" className={plain} disabled={shownAll.length === 0} onClick={() => void print('STICKERS')}>Sticker</button>
                    <button type="button" className={plain} disabled={shownAll.length === 0} onClick={() => void print('BOOKREF')}>Print B.REF</button>
                    <button type="button" className={plain} disabled={savedNumbers.length === 0 || download.isPending} onClick={() => download.mutate()}>Export</button>
                  </div>

                  {errors.length > 0 && (
                    <div role="alert" className="mt-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
                      <b>That could not be done.</b>
                      <ul className="mt-1 list-disc pl-5">{errors.map((line) => <li key={line}>{line}</li>)}</ul>
                    </div>
                  )}

                  {students.length === 0 ? (
                    <p className="mt-3 text-muted">{studentsQuery.isFetching ? 'Loading…' : 'Nobody is registered for this paper on the saved nominal roll.'}</p>
                  ) : (
                    <table className="mt-3 w-full border-collapse text-[13px]">
                      <thead>
                        <tr className="text-left text-xs">
                          {['S.No', 'Register No.', 'Student name', 'Dummy No.'].map((h) => <th key={h} className="px-2 py-1.5 font-bold">{h}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {students.map((s, i) => (
                          <tr key={s.studentId} className="border-t border-line">
                            <td className="px-2 py-1.5">{i + 1}</td>
                            <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo}</td>
                            <td className="px-2 py-1.5">{s.name}</td>
                            <td className="px-2 py-1.5 font-mono font-semibold">{shownNumber(s.studentId, s.dummyNo) ?? ''}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </>
              )}
            </div>
          </section>
        </div>
      </div>

      {printing && paper && (
        <div className={`${printing.kind === 'BOOKREF' ? 'page-bundle-reference' : 'page-application'} hidden print:block`}>
          {printing.kind === 'STICKERS' ? (
            <StickerSheets numbers={[...shownAll].sort((a, b) => a - b)} qpCode={paper.qpCode} />
          ) : (
            printing.setup && <BookReference setup={printing.setup} paper={paper} bundleRefNo={bundleRefValue} numbers={shownAll} coverSize={coverSize} />
          )}
        </div>
      )}
    </>
  );
}
