import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RESULT_TEXT, type MarkEntryData, type MarkEntryFilter, type MarkEntryScreen, type PaperKind, type SubjectImportResult } from '@ems/shared';
import { ImportDialog } from '../../components/ImportDialog';
import { useAccess } from '../../lib/access';
import { api } from '../../lib/api';
import { downloadBlob, fileSlug } from '../../lib/download';
import { errorLines } from '../../lib/errors';

type Semester = 'ODD' | 'EVEN';
type Term = 'END_SEMESTER' | 'SUPPLEMENTARY';

const inputCls = 'rounded border border-line bg-surface px-2 py-1';
const btn = 'rounded border px-3 py-1 text-xs font-medium disabled:opacity-50';
const plain = `${btn} border-line bg-surface text-fg hover:bg-surface-2`;
const primary = `${btn} border-brand bg-brand text-brand-fg hover:bg-brand-2 disabled:border-line disabled:bg-surface disabled:text-muted disabled:opacity-100!`;
const n = (v: number | null) => (v === null ? '' : String(v));
const fixed2 = (v: number | null) => (v === null ? '' : v.toFixed(2));

const params = (f: MarkEntryFilter) => ({ cycleId: f.cycleId ?? undefined, batchYear: f.batchYear ?? undefined, branchId: f.branchId ?? undefined, papers: f.papers, qpCode: f.qpCode || undefined });

/** A row of checkboxes where one is always ticked, as on the mark sheet screen. */
function Ticks<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: readonly [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="flex flex-wrap items-center gap-x-4 gap-y-1">
      <legend className="sr-only">{label}</legend>
      <span aria-hidden className="text-xs font-bold uppercase text-muted">{label}</span>
      {options.map(([v, text]) => (
        <label key={v} className="inline-flex items-center gap-1.5 text-[13px] font-semibold">
          <input type="checkbox" checked={value === v} onChange={() => onChange(v)} />
          {text}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Mark Entry (consolidated): the marks of an exam cycle for one batch and major, as on the mark sheet. Marks come in
 * through an Excel upload, department by department: Export gives the sheet of the students and papers chosen, it is
 * filled in, and Upload checks every row against the student, registration, Q.P. code, dummy number and subject maxima
 * before anything is saved.
 */
export default function MarkEntryPage() {
  const { can } = useAccess();
  const canUpload = can('mark-entry', 'FULL');

  const screen = useQuery({ queryKey: ['mark-entry', 'screen'], queryFn: async () => (await api.get<MarkEntryScreen>('/mark-entry/screen')).data });
  const cycles = useMemo(() => screen.data?.cycles ?? [], [screen.data]);
  const current = cycles.find((c) => c.isCurrent) ?? cycles[0];

  const [year, setYear] = useState<number | null>(null);
  const [semester, setSemester] = useState<Semester | null>(null);
  const [term, setTerm] = useState<Term | null>(null);
  const [batchYear, setBatchYear] = useState<number | null>(null);
  const [branchId, setBranchId] = useState<number | null>(null);
  const [papers, setPapers] = useState<PaperKind>('BOTH');
  const [qpCode, setQpCode] = useState('');
  const [importing, setImporting] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [exporting, setExporting] = useState(false);

  const years = useMemo(() => [...new Set(cycles.map((c) => c.year))].sort((a, b) => b - a), [cycles]);
  const y = year ?? current?.year ?? null;
  const sem = semester ?? current?.semester ?? 'ODD';
  const trm = term ?? current?.term ?? 'END_SEMESTER';
  const cycle = cycles.find((c) => c.year === y && c.semester === sem && c.term === trm) ?? null;
  const batches = screen.data?.batches ?? [];
  const batch = batchYear ?? batches.find((b) => y === null || b < y) ?? batches[0] ?? null;
  const branches = screen.data?.branches ?? [];
  const branch = branchId ?? branches[0]?.id ?? null;
  const filter: MarkEntryFilter = { cycleId: cycle?.id ?? null, batchYear: batch, branchId: branch, papers, qpCode };

  const data = useQuery({
    queryKey: ['mark-entry', 'data', filter],
    queryFn: async () => (await api.get<MarkEntryData>('/mark-entry', { params: params(filter) })).data,
    enabled: filter.cycleId !== null && filter.batchYear !== null && filter.branchId !== null,
  });
  const rows = useMemo(() => data.data?.rows ?? [], [data.data]);
  const qpCodes = data.data?.qpCodes ?? [];
  const published = data.data?.published === true;
  const ready = filter.cycleId !== null && filter.batchYear !== null && filter.branchId !== null;
  const branchName = branches.find((b) => b.id === branch)?.name ?? '';
  const summary = useMemo(() => {
    const count = (k: string) => rows.filter((r) => RESULT_TEXT[r.result] === k).length;
    return { pass: count('PASS'), ra: count('RA'), ab: count('AB'), pending: rows.filter((r) => r.result === 'PENDING').length };
  }, [rows]);

  /** What the empty columns are waiting for, and where it is done. */
  const missing = useMemo(() => {
    const unique = (list: string[]) => [...new Set(list)].sort();
    const noDummy = unique(rows.filter((r) => r.dummyNo === null && r.valMark !== 'AB').map((r) => r.qpCode));
    const noCredits = unique(rows.filter((r) => r.credits === null).map((r) => r.subjectCode));
    const noMarks = rows.filter((r) => r.result === 'PENDING').length;
    const noGrade = rows.filter((r) => r.result === 'PASS' && r.grade === '').length;
    const lines: string[] = [];
    if (noDummy.length > 0) lines.push(`Dummy Number: ${noDummy.join(', ')} ${noDummy.length === 1 ? 'is' : 'are'} not dummy numbered yet. Number ${noDummy.length === 1 ? 'it' : 'them'} under Exam Preparation → Dummy Numbering; the upload needs the dummy numbers.`);
    if (noMarks > 0) lines.push(`CIA Mark, VAL Mark, CON Mark, ESE Mark, TOT Mark, RES., GR. and G.P.: ${noMarks} of ${rows.length} papers have no marks yet. Export the sheet, fill in the marks and Upload it; these columns fill in from the upload.`);
    if (noCredits.length > 0) lines.push(`CR.: no credits are set for ${noCredits.join(', ')}. Set them under Setup → Subjects.`);
    if (noGrade > 0) lines.push(`GR. and G.P.: ${noGrade} passed papers have a total that no band of the semester grade scheme for batch ${batch ?? ''} covers. Check Setup → Semester Grade Scheme.`);
    return { lines };
  }, [rows, batch]);

  const resetQp = () => setQpCode('');
  const exportSheet = async () => {
    setErrors([]);
    setExporting(true);
    try {
      const blob = (await api.get<Blob>('/mark-entry/export', { params: params(filter), responseType: 'blob' })).data;
      downloadBlob(blob, `mark-sheet-${filter.batchYear}-${fileSlug(branchName)}${qpCode ? `-${qpCode}` : ''}.xlsx`);
    } catch (e) {
      setErrors(errorLines(e));
    } finally {
      setExporting(false);
    }
  };
  const upload = async (file: File, dryRun: boolean): Promise<SubjectImportResult> => {
    const body = new FormData();
    body.append('file', file);
    return (await api.post<SubjectImportResult>('/mark-entry/import', body, { params: { ...params(filter), dryRun } })).data;
  };

  const th = 'sticky top-0 z-10 border-b border-r border-line bg-surface-2 px-1.5 py-1 text-center text-[11px] font-bold leading-tight';
  const td = 'border-b border-r border-line px-1.5 py-0.5 text-right tabular-nums';
  const head = ['S.No', 'Dummy Number', 'Register Number', 'Batch', 'Major', 'Q.P.Code', 'Sub.Code', 'CR.', 'CIA Max', 'CIA Min', 'CIA Mark', 'ESE Max', 'ESE Min', 'OEX Max', 'OEX Mark', 'VAL Max', 'VAL Mark', 'CON Max', 'CON Mark', 'TOT Max', 'TOT Min', 'ESE Mark', 'TOT Mark', 'RES.', 'GR.', 'G.P.', 'SEM'];

  return (
    <section aria-label="Mark entry" className="flex min-w-0 flex-col rounded border border-line bg-surface lg:max-h-full">
      <div className="flex min-h-9 items-center gap-2 rounded-t border-b border-line bg-tint px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-tint-fg">
        <span>» Mark entry — consolidated (Excel upload)</span>
        <span className="flex-1" />
        <span className="flex gap-2 normal-case tracking-normal">
          <button type="button" className={plain} disabled={!ready || exporting || rows.length === 0} onClick={() => void exportSheet()} title="Download the mark sheet of the students and papers chosen">
            {exporting ? 'Exporting…' : 'Export'}
          </button>
          {canUpload && (
            <button type="button" className={primary} disabled={!ready || published} onClick={() => setImporting(true)} title="Upload the filled mark sheet">
              Upload
            </button>
          )}
        </span>
      </div>

      <div className="min-h-0 overflow-auto pb-2">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-2 border-b border-line px-3.5 py-2.5">
          <div className="grid gap-2">
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold uppercase text-muted">
                For the exam&apos;s held
                <select className={inputCls} value={y ?? ''} onChange={(e) => (setYear(Number(e.target.value)), resetQp())}>
                  {years.length === 0 && <option value="">No exam cycles yet</option>}
                  {years.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <Ticks label="Semester" value={sem} options={[['ODD', 'Odd Semester'], ['EVEN', 'Even Semester']]} onChange={(v) => (setSemester(v), resetQp())} />
              <Ticks label="Term" value={trm} options={[['END_SEMESTER', 'End Semester'], ['SUPPLEMENTARY', 'Supplementary']]} onChange={(v) => (setTerm(v), resetQp())} />
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <label className="inline-flex items-center gap-2 text-xs font-bold uppercase text-muted">
                Batch
                <select className={inputCls} value={batch ?? ''} onChange={(e) => (setBatchYear(Number(e.target.value)), resetQp())}>
                  {batches.map((v) => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="inline-flex items-center gap-2 text-xs font-bold uppercase text-muted">
                Major
                <select className={`${inputCls} max-w-[22rem]`} value={branch ?? ''} onChange={(e) => (setBranchId(Number(e.target.value)), resetQp())}>
                  {branches.map((b) => <option key={b.id} value={b.id}>{b.path ? `${b.path} › ${b.name}` : b.name}</option>)}
                </select>
              </label>
              <Ticks label="Papers" value={papers} options={[['REGULAR', 'Regular'], ['ARREAR', 'Arrear'], ['BOTH', 'Both']]} onChange={(v) => (setPapers(v), resetQp())} />
            </div>
          </div>
          <label className="ml-auto grid justify-items-center gap-1 rounded border border-line bg-surface-2 px-6 py-2 text-xs font-bold uppercase text-muted">
            QP. Code
            <select className={`${inputCls} min-w-28`} value={qpCode} onChange={(e) => setQpCode(e.target.value)}>
              <option value="">ALL</option>
              {qpCodes.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
        </div>

        {!cycle && cycles.length > 0 && (
          <p role="alert" className="m-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">There is no {trm === 'SUPPLEMENTARY' ? 'supplementary' : 'end semester'} exam cycle for the {sem === 'ODD' ? 'odd' : 'even'} semester of {y}.</p>
        )}
        {published && (
          <p role="alert" className="m-3 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">The results of this exam cycle are published, so marks cannot be uploaded. Unpublish them under Setup → Result Publication first.</p>
        )}
        {(errors.length > 0 || data.isError) && (
          <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
            <b>That could not be done.</b>
            <ul className="mt-1 list-disc pl-5">{[...errors, ...(data.isError ? errorLines(data.error) : [])].map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}

        {ready && missing.lines.length > 0 && (
          <div role="status" className="mx-3.5 mt-2 rounded bg-warn-bg px-3 py-2 text-[13px] text-warn">
            <b>Some columns are empty because their data is not in yet:</b>
            <ul className="mt-1 list-disc pl-5">{missing.lines.map((line) => <li key={line}>{line}</li>)}</ul>
          </div>
        )}
        {ready && rows.length > 0 && (
          <p className="px-3.5 pt-2 text-[12.5px] text-muted">
            {rows.length} papers · <span className="text-ok">{summary.pass} pass</span> · <span className="text-bad">{summary.ra} RA</span> · <span className="text-bad">{summary.ab} absent</span> · {summary.pending} without marks.
            {' '}Export the sheet, fill in CIA, OEX and VAL marks, then Upload it. Nothing is saved unless every row is correct.
          </p>
        )}

        <div className="px-3.5 pb-2">
          <table className="mt-2 w-full min-w-[1500px] border-separate border-spacing-0 border-l border-t border-line text-[12px]">
            <thead>
              <tr>{head.map((h) => <th key={h} scope="col" className={th}>{h}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={`${r.studentId}:${r.subjectId}`} className="hover:bg-sel/40" title={`${r.name} · ${r.subjectName}${r.kind === 'ARREAR' ? ' · arrear' : ''}`}>
                  <td className={td}>{i + 1}</td>
                  <td className={td}>{n(r.dummyNo)}</td>
                  <td className={`${td} font-mono`}>{r.registerNo}</td>
                  <td className={td}>{r.batchYear}</td>
                  <td className={td}>{r.major}</td>
                  <td className={`${td} text-left font-mono`}>{r.qpCode}</td>
                  <td className={`${td} text-left font-mono`}>{r.subjectCode}{r.kind === 'ARREAR' && <span className="ml-1 text-warn">(A)</span>}</td>
                  <td className={td}>{fixed2(r.credits)}</td>
                  <td className={td}>{n(r.ciaMax)}</td>
                  <td className={td}>{n(r.ciaMin)}</td>
                  <td className={`${td} bg-warn-bg`}>{r.ciaMark}</td>
                  <td className={td}>{n(r.eseMax)}</td>
                  <td className={td}>{n(r.eseMin)}</td>
                  <td className={td}>{r.oexMax}</td>
                  <td className={`${td} bg-surface-2`}>{n(r.oexMark)}</td>
                  <td className={td}>{n(r.valMax)}</td>
                  <td className={`${td} bg-tint text-tint-fg`}>{r.valMark}</td>
                  <td className={td}>{n(r.conMax)}</td>
                  <td className={`${td} bg-ok-bg text-ok`}>{n(r.conMark)}</td>
                  <td className={td}>{n(r.totMax)}</td>
                  <td className={td}>{n(r.totMin)}</td>
                  <td className={`${td} bg-brand font-semibold text-brand-fg`}>{n(r.eseMark)}{r.moderation > 0 && <sup title="Moderation marks">+{r.moderation}</sup>}</td>
                  <td className={`${td} font-bold`}>{n(r.totMark)}</td>
                  <td className={`${td} text-center font-semibold ${r.result === 'PASS' ? 'text-ok' : r.result === 'PENDING' ? '' : 'text-bad'}`}>{RESULT_TEXT[r.result]}</td>
                  <td className={`${td} text-center`}>{r.grade}</td>
                  <td className={td}>{r.gradePoint === null ? '' : r.gradePoint.toFixed(1)}</td>
                  <td className={`${td} text-center`}>{r.semesterNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {ready && !data.isLoading && rows.length === 0 && !data.isError && (
            <p className="p-4 text-muted">No students of this batch and major are registered for {papers === 'BOTH' ? 'any paper' : papers === 'REGULAR' ? 'regular papers' : 'arrear papers'} on this cycle&apos;s nominal roll.</p>
          )}
          {(screen.isLoading || data.isLoading) && <p className="p-4 text-muted">Loading…</p>}
        </div>
      </div>

      <ImportDialog
        open={importing}
        onClose={() => setImporting(false)}
        title="Upload mark sheet"
        intro={`Upload the filled mark sheet of batch ${batch ?? ''}, ${branchName} for ${cycle?.name ?? 'this cycle'}. Download the blank template to fill in from scratch, or use Export for the sheet of this batch with its students already listed. Every row is checked against the student's register number, batch, major, registration, Q.P. code, dummy number and the subject's maxima. Nothing is saved unless every row is correct.`}
        noun="marks"
        invalidateKey="mark-entry"
        upload={(file, dryRun) => upload(file, dryRun)}
        template={async () => (await api.get<Blob>('/mark-entry/template', { responseType: 'blob' })).data}
        templateName="mark-sheet-template.xlsx"
        allowSkip={false}
        codeLabel="Register Number"
        nameLabel="Paper"
      />
    </section>
  );
}
