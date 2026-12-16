import {
  FEE_FIELDS,
  SCHEME_ROWS,
  TERM_ROWS,
  type FeeKey,
  type LevelConfig,
  type ProgrammeKind,
  type SchemeComponent,
  type TermKey,
  yearChoices,
} from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { AmountInput } from '../../components/AmountInput';
import { SectionBar } from '../../components/MasterDetail';
import type { ProgrammeForm as FormState } from './formState';

interface Props {
  kind: ProgrammeKind;
  /** Text under the heading, for example "Under: Under Graduate › Engineering". */
  context?: string;
  /** Where this node sits, for example "Under Graduate › Engineering"; empty for a top-level node. */
  parentLabel?: string;
  form: FormState;
  /** Validation messages by field name ("code", "config.years", "config.fees.lateFee"). */
  fieldErrors?: Record<string, string>;
  /** Shows the regulation as a drop-down that can be changed (otherwise it is read-only). */
  regulationEditable?: boolean;
  onRegulation?: (value: string) => void;
  /** The batches (Setup → Entity Setting), newest first. */
  batches: number[];
  /** The regulations to choose from, newest first. */
  regulations: number[];
  onChange: (next: FormState) => void;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const cellInput = 'w-full rounded border border-line bg-surface px-2 py-1';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

function Field({ label, htmlFor, error, children }: { label: string; htmlFor: string; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

export function ProgrammeForm({ kind, context, parentLabel, form, fieldErrors = {}, regulationEditable, onRegulation, batches, regulations, onChange }: Props) {
  const set = (change: Partial<FormState>) => onChange({ ...form, ...change });
  const setConfig = (change: Partial<LevelConfig>) => set({ config: { ...form.config, ...change } });
  const { config } = form;

  const setComponent = (key: 'internal' | 'external' | 'total', change: Partial<SchemeComponent>) =>
    setConfig({ valuation: { ...config.valuation, [key]: { ...config.valuation[key], ...change } } });

  const setSheetCaption = (group: 'semesterSheets' | 'consolidatedSheets', key: TermKey, value: string) =>
    setConfig({ termCaptions: { ...config.termCaptions, [group]: { ...config.termCaptions[group], [key]: value } } });

  const setReportCaption = (key: TermKey, change: Partial<{ caption: string; yearPlus: boolean }>) =>
    setConfig({
      termCaptions: {
        ...config.termCaptions,
        allReports: { ...config.termCaptions.allReports, [key]: { ...config.termCaptions.allReports[key], ...change } },
      },
    });

  return (
    <>
      <SectionBar aside={context}>Basic information</SectionBar>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] gap-x-5 gap-y-3 px-3.5 py-3">
        <Field label="Code" htmlFor="p-code" error={fieldErrors.code}>
          <input id="p-code" className={inputCls} aria-invalid={fieldErrors.code ? true : undefined} maxLength={20} value={form.code} onChange={(e) => set({ code: e.target.value })} />
        </Field>
        <Field label="Full name" htmlFor="p-name" error={fieldErrors.name}>
          <input id="p-name" className={inputCls} aria-invalid={fieldErrors.name ? true : undefined} maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Programme (parent)" htmlFor="p-parent">
          <input id="p-parent" className={`${inputCls} bg-surface-2 text-muted`} readOnly tabIndex={-1} value={parentLabel || 'None (top level)'} />
        </Field>
        <Field label="Branch" htmlFor="p-branch">
          <input id="p-branch" className={`${inputCls} bg-surface-2 text-muted`} readOnly tabIndex={-1}
            value={kind === 'BRANCH' ? form.name : 'Not applicable'} />
        </Field>
        <Field label="Batch" htmlFor="p-academic-year" error={fieldErrors.academicYear}>
          {/* The batches kept under Setup → Entity Setting. */}
          <select id="p-academic-year" aria-invalid={fieldErrors.academicYear ? true : undefined} className={inputCls} value={form.academicYear} onChange={(e) => set({ academicYear: e.target.value })}>
            {form.academicYear === '' && <option value="">Select…</option>}
            {yearChoices(batches, form.academicYear).map((y) => (
              <option key={y} value={String(y)}>
                {y}
                {batches.includes(y) ? '' : ' (not in the list)'}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Regulation year" htmlFor="p-regulation-year" error={fieldErrors.regulationYear}>
          {regulationEditable ? (
            // Regulations from Setup → Entity Setting; one later than the batch cannot be chosen.
            <select
              id="p-regulation-year"
              aria-invalid={fieldErrors.regulationYear ? true : undefined}
              className={inputCls}
              value={form.regulationYear}
              onChange={(e) => onRegulation?.(e.target.value)}
              title="The regulation this batch follows (from Setup → Entity Setting)"
            >
              {form.regulationYear === '' && <option value="">Select…</option>}
              {yearChoices(regulations, form.regulationYear || null)
                .filter((y) => form.academicYear === '' || y <= Number(form.academicYear) || String(y) === form.regulationYear)
                .map((y) => (
                  <option key={y} value={String(y)}>
                    {y}
                    {regulations.includes(y) ? '' : ' (not in the list)'}
                  </option>
                ))}
            </select>
          ) : (
            <input
              id="p-regulation-year"
              className={`${inputCls} bg-surface-2 text-muted`}
              readOnly
              tabIndex={-1}
              placeholder={form.academicYear}
              value={form.regulationYear}
              title="The regulation this batch follows"
            />
          )}
        </Field>
        <Field label="Short name" htmlFor="p-short" error={fieldErrors.shortName}>
          <input id="p-short" className={inputCls} aria-invalid={fieldErrors.shortName ? true : undefined} maxLength={40} value={form.shortName} onChange={(e) => set({ shortName: e.target.value })} />
        </Field>
      </div>

      {(
        <>
          <SectionBar>Academic details</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <Field label="Number of years" htmlFor="p-years" error={fieldErrors["config.years"]}>
              <input id="p-years" type="number" min={1} max={10} className={inputCls} aria-invalid={fieldErrors["config.years"] ? true : undefined} value={config.years ?? ''}
                onChange={(e) => setConfig({ years: toNumber(e.target.value) })} />
            </Field>
            <Field label="Semesters" htmlFor="p-sem" error={fieldErrors["config.semesters"]}>
              <input id="p-sem" type="number" min={1} max={20} className={inputCls} aria-invalid={fieldErrors["config.semesters"] ? true : undefined} value={config.semesters ?? ''}
                onChange={(e) => setConfig({ semesters: toNumber(e.target.value) })} />
            </Field>
          </div>

          <SectionBar aside="Amounts are entered by the college">Default exam fee structure</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-x-8 gap-y-2 px-3.5 py-3">
            {FEE_FIELDS.map((f) => (
              <div key={f.key}>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor={`fee-${f.key}`} className="text-[13px]">
                    {f.label}
                  </label>
                  <AmountInput id={`fee-${f.key}`}
                    className="w-28 rounded border border-line bg-surface px-2 py-1 text-right"
                    aria-invalid={fieldErrors[`config.fees.${f.key}`] ? true : undefined}
                    value={config.fees[f.key as FeeKey] ?? null}
                    onChange={(v) => setConfig({ fees: { ...config.fees, [f.key]: v } })} />
                </div>
                <div className="text-right"><FieldError message={fieldErrors[`config.fees.${f.key}`]} /></div>
              </div>
            ))}
          </div>

          {/* Hidden for now (stored as null): default valuation scheme and the three default examination terms tables.
          <SectionBar aside="Total maximum = internal + external">Default valuation scheme</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            <table className="w-full min-w-[640px] border-collapse">
              <thead>
                <tr className="text-left text-xs text-fg">
                  <th className="px-2 py-1 font-bold">Component</th>
                  <th className="px-2 py-1 font-bold">Max.</th>
                  <th className="px-2 py-1 font-bold">Min.</th>
                  <th className="px-2 py-1 font-bold">Caption</th>
                  <th className="px-2 py-1 font-bold">Description</th>
                </tr>
              </thead>
              <tbody>
                {SCHEME_ROWS.map((row) => {
                  const c = config.valuation[row.key];
                  return (
                    <tr key={row.key}>
                      <td className="px-2 py-1">{row.label}</td>
                      <td className="px-2 py-1"><input aria-label={`${row.label} maximum`} type="number" min={0} className={`${cellInput} w-20`} value={c.max ?? ''} onChange={(e) => setComponent(row.key, { max: toNumber(e.target.value) })} /></td>
                      <td className="px-2 py-1"><input aria-label={`${row.label} minimum`} type="number" min={0} className={`${cellInput} w-20`} value={c.min ?? ''} onChange={(e) => setComponent(row.key, { min: toNumber(e.target.value) })} /></td>
                      <td className="px-2 py-1"><input aria-label={`${row.label} caption`} className={`${cellInput} w-24`} maxLength={60} value={c.caption} onChange={(e) => setComponent(row.key, { caption: e.target.value })} /></td>
                      <td className="px-2 py-1"><input aria-label={`${row.label} description`} className={cellInput} maxLength={120} value={c.description} onChange={(e) => setComponent(row.key, { description: e.target.value })} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <SectionBar>Default examination terms: for all reports</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            <table className="w-full min-w-[520px] border-collapse">
              <thead>
                <tr className="text-left text-xs text-fg">
                  <th className="px-2 py-1 font-bold">Examination term</th>
                  <th className="px-2 py-1 font-bold">Caption</th>
                  <th className="px-2 py-1 font-bold">Year+</th>
                </tr>
              </thead>
              <tbody>
                {TERM_ROWS.map((t) => (
                  <tr key={t.key}>
                    <td className="px-2 py-1">{t.label}</td>
                    <td className="px-2 py-1"><input aria-label={`${t.label} caption`} className={cellInput} maxLength={60}
                      value={config.termCaptions.allReports[t.key].caption} onChange={(e) => setReportCaption(t.key, { caption: e.target.value })} /></td>
                    <td className="px-2 py-1"><input aria-label={`${t.label} year plus`} type="checkbox"
                      checked={config.termCaptions.allReports[t.key].yearPlus} onChange={(e) => setReportCaption(t.key, { yearPlus: e.target.checked })} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {([
            ['semesterSheets', 'Default examination terms: for semester mark and grade sheets'],
            ['consolidatedSheets', 'Default examination terms: for consolidated mark and grade sheets'],
          ] as const).map(([group, title]) => (
            <div key={group}>
              <SectionBar>{title}</SectionBar>
              <div className="overflow-x-auto px-3.5 py-3">
                <table className="w-full min-w-[420px] border-collapse">
                  <thead>
                    <tr className="text-left text-xs text-fg">
                      <th className="px-2 py-1 font-bold">Examination term</th>
                      <th className="px-2 py-1 font-bold">Caption</th>
                    </tr>
                  </thead>
                  <tbody>
                    {TERM_ROWS.map((t) => (
                      <tr key={t.key}>
                        <td className="px-2 py-1">{t.label}</td>
                        <td className="px-2 py-1"><input aria-label={`${t.label} caption`} className={`${cellInput} w-40`} maxLength={60}
                          value={config.termCaptions[group][t.key]} onChange={(e) => setSheetCaption(group, t.key, e.target.value)} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
          */}
        </>
      )}
    </>
  );
}
