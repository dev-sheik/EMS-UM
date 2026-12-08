import {
  FEE_FIELDS,
  SCHEME_ROWS,
  TERM_ROWS,
  type FeeKey,
  type LevelConfig,
  type ProgrammeKind,
  type SchemeComponent,
  type TermKey,
} from '@ems/shared';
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
  /** True while a batch is being added: the regulation it follows can then be chosen. */
  regulationEditable?: boolean;
  onRegulation?: (value: string) => void;
  /** A record being created: it has no earlier details to follow, so its regulation is its own batch year (shown, not stored separately). */
  regulationFollowsBatch?: boolean;
  onChange: (next: FormState) => void;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const cellInput = 'w-full rounded border border-line bg-surface px-2 py-1';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

export function ProgrammeForm({ kind, context, parentLabel, form, regulationEditable, onRegulation, regulationFollowsBatch, onChange }: Props) {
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
        <Field label="Code" htmlFor="p-code">
          <input id="p-code" className={inputCls} maxLength={20} value={form.code} onChange={(e) => set({ code: e.target.value })} />
        </Field>
        <Field label="Full name" htmlFor="p-name">
          <input id="p-name" className={inputCls} maxLength={200} value={form.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="Programme (parent)" htmlFor="p-parent">
          <input id="p-parent" className={`${inputCls} bg-surface-2 text-muted`} readOnly tabIndex={-1} value={parentLabel || 'None (top level)'} />
        </Field>
        <Field label="Branch" htmlFor="p-branch">
          <input id="p-branch" className={`${inputCls} bg-surface-2 text-muted`} readOnly tabIndex={-1}
            value={kind === 'BRANCH' ? form.name : 'Not applicable'} />
        </Field>
        <Field label="Batch" htmlFor="p-academic-year">
          <input
            id="p-academic-year"
            className={inputCls}
            inputMode="numeric"
            maxLength={4}
            placeholder="e.g. 2026"
            autoComplete="off"
            value={form.academicYear}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => set({ academicYear: e.target.value.replace(/\D/g, '').slice(0, 4) })}
          />
        </Field>
        <Field label="Regulation year" htmlFor="p-regulation-year">
          <input
            id="p-regulation-year"
            className={regulationEditable ? inputCls : `${inputCls} bg-surface-2 text-muted`}
            inputMode="numeric"
            maxLength={4}
            autoComplete="off"
            readOnly={!regulationEditable}
            tabIndex={regulationEditable ? undefined : -1}
            value={regulationFollowsBatch ? form.academicYear : form.regulationYear}
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => onRegulation?.(e.target.value.replace(/\D/g, '').slice(0, 4))}
            title={
              regulationEditable
                ? 'The regulation this batch follows. Enter an earlier year to follow it, or the batch year to start a new regulation.'
                : regulationFollowsBatch
                  ? 'A new record starts its own regulation, which is the batch year'
                  : 'The regulation this batch follows'
            }
          />
        </Field>
        <Field label="Short name" htmlFor="p-short">
          <input id="p-short" className={inputCls} maxLength={40} value={form.shortName} onChange={(e) => set({ shortName: e.target.value })} />
        </Field>
      </div>

      {(
        <>
          <SectionBar>Academic details</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(230px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
            <Field label="Number of years" htmlFor="p-years">
              <input id="p-years" type="number" min={1} max={10} className={inputCls} value={config.years ?? ''}
                onChange={(e) => setConfig({ years: toNumber(e.target.value) })} />
            </Field>
            <Field label="Semesters" htmlFor="p-sem">
              <input id="p-sem" type="number" min={1} max={20} className={inputCls} value={config.semesters ?? ''}
                onChange={(e) => setConfig({ semesters: toNumber(e.target.value) })} />
            </Field>
            <fieldset>
              <legend className="mb-0.5 text-xs text-muted">Need part number in subjects?</legend>
              <div className="flex gap-5 py-1.5">
                <label className="inline-flex items-center gap-2">
                  <input type="radio" name="part" checked={config.needPartNumber} onChange={() => setConfig({ needPartNumber: true })} />
                  Yes
                </label>
                <label className="inline-flex items-center gap-2">
                  <input type="radio" name="part" checked={!config.needPartNumber} onChange={() => setConfig({ needPartNumber: false })} />
                  No
                </label>
              </div>
            </fieldset>
          </div>

          <SectionBar aside="Amounts are entered by the college">Default exam fee structure</SectionBar>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(340px,1fr))] gap-x-8 gap-y-2 px-3.5 py-3">
            {FEE_FIELDS.map((f) => (
              <div key={f.key} className="flex items-center justify-between gap-3">
                <label htmlFor={`fee-${f.key}`} className="text-[13px]">
                  {f.label}
                </label>
                <AmountInput id={`fee-${f.key}`}
                  className="w-28 rounded border border-line bg-surface px-2 py-1 text-right"
                  value={config.fees[f.key as FeeKey] ?? null}
                  onChange={(v) => setConfig({ fees: { ...config.fees, [f.key]: v } })} />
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
