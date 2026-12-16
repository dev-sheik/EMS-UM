import {
  EXTERNAL_VALUATION_CHOICES,
  REATTEMPT_RULES,
  SUBJECT_CATEGORIES,
  SUBJECT_COMPONENTS,
  SUBJECT_TYPES,
  type ReattemptRule,
  type SubjectCategory,
  type MarkLabels,
  type SubjectFields,
  type LookupOption,
  type StaffOption,
  type SubjectType,
} from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { AmountInput } from '../../components/AmountInput';
import { SectionBar } from '../../components/MasterDetail';
// import { HandlingStaff } from './HandlingStaff';
import { LookupField } from '../../components/LookupField';
import { RegulationSelect } from '../../components/RegulationSelect';
import { Outcomes } from './Outcomes';

interface Props {
  form: SubjectFields;
  /** Validation messages from the last save, by field name. */
  fieldErrors: Record<string, string>;
  onChange: (next: SubjectFields) => void;
  /** Text next to the heading, for example "2026 · B.E. Civil Engineering". */
  context?: string;
  boards: LookupOption[];
  departments: LookupOption[];
  staff: StaffOption[];
  /** Regulation years to choose from (Setup → Entity Setting). */
  regulations: number[];
  /** What this institution calls the marks columns (for example CIA / ESE); stored as internal / external. */
  markLabels: MarkLabels;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const grid = 'grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] items-start gap-x-5 gap-y-3 px-3.5 py-3';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

function Field({ label, htmlFor, required = false, error, children }: { label: string; htmlFor: string; required?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
        {required && <span className="ml-0.5 text-bad" aria-hidden="true">*</span>}
      </label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

export function SubjectForm({ form, fieldErrors, onChange, context, boards, departments, staff, regulations, markLabels }: Props) {
  const set = (change: Partial<SubjectFields>) => onChange({ ...form, ...change });

  const text = (key: 'paperNo' | 'code' | 'aliasName' | 'name' | 'regulation', label: string, max: number, required = false) => (
    <Field label={label} htmlFor={`s-${key}`} required={required} error={fieldErrors[key]}>
      <input id={`s-${key}`} aria-invalid={!!fieldErrors[key]} className={inputCls} maxLength={max} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );

  type NumberKey =
    | 'semesterNo' | 'partNo' | 'serialNo' | 'prescribedHours' | 'labExperiments'
    | 'internalMax' | 'internalMin' | 'externalMax' | 'externalMin' | 'totalMax' | 'totalMin'
    | 'lectureHours' | 'tutorialHours' | 'practicalHours' | 'credits';
  const number = (key: NumberKey, label: string, step: string = '1', required = false) => (
    <Field label={label} htmlFor={`s-${key}`} required={required} error={fieldErrors[key]}>
      {step === 'any' ? (
        <AmountInput id={`s-${key}`} aria-invalid={!!fieldErrors[key]} className={inputCls} value={form[key]} onChange={(v) => set({ [key]: v })} />
      ) : (
        <input id={`s-${key}`} aria-invalid={!!fieldErrors[key]} type="number" min={0} step={step} className={inputCls} value={form[key] ?? ''}
          onChange={(e) => set({ [key]: toNumber(e.target.value) })} />
      )}
    </Field>
  );

  /** Total maximum follows internal + external whenever both are filled in. */
  const setMark = (key: 'internalMax' | 'internalMin' | 'externalMax' | 'externalMin' | 'totalMax' | 'totalMin', value: number | null) => {
    const next = { ...form, [key]: value };
    if ((key === 'internalMax' || key === 'externalMax') && next.internalMax !== null && next.externalMax !== null) {
      next.totalMax = next.internalMax + next.externalMax;
    }
    onChange(next);
  };

  const toggleComponent = (c: (typeof SUBJECT_COMPONENTS)[number]) =>
    set({ components: form.components.includes(c) ? form.components.filter((x) => x !== c) : [...form.components, c] });

  return (
    <>
      <SectionBar aside={context}>Basic subject information</SectionBar>
      <div className={grid}>
        {number('semesterNo', 'Semester no.', '1', true)}
        {number('partNo', 'Part no.')}
        {number('serialNo', 'Serial no.')}
        {text('paperNo', 'Paper no.', 20)}
        {text('code', 'Subject code', 30, true)}
        {text('aliasName', 'Alias name', 60)}
        <div className="col-span-full">{text('name', 'Subject name', 250, true)}</div>
        <fieldset>
          <legend className="mb-0.5 text-xs text-muted">Subject type</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1 py-1.5">
            {SUBJECT_TYPES.map((t) => (
              <label key={t.value} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={form.subjectType === t.value} onChange={() => set({ subjectType: t.value as SubjectType })} />
                {t.label}
              </label>
            ))}
          </div>
          <FieldError message={fieldErrors.subjectType} />
        </fieldset>
        <Field label="Regulation" htmlFor="s-regulation">
          <RegulationSelect id="s-regulation" className={inputCls} value={form.regulation} regulations={regulations} onChange={(regulation) => set({ regulation })} />
        </Field>
      </div>

      <SectionBar>Subject classification</SectionBar>
      <div className={grid}>
        <fieldset className="col-span-full">
          <legend className="mb-0.5 text-xs text-muted">Category</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1 py-1">
            {SUBJECT_CATEGORIES.map((c) => (
              <label key={c.value} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={form.category === c.value} onChange={() => set({ category: c.value as SubjectCategory })} />
                {c.label}
              </label>
            ))}
          </div>
          <FieldError message={fieldErrors.category} />
        </fieldset>
        {number('prescribedHours', 'Prescribed hours')}
        {number('labExperiments', 'Number of experiments in lab')}
        <fieldset className="col-span-full">
          <legend className="mb-0.5 text-xs text-muted">Subject components</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1 py-1">
            {SUBJECT_COMPONENTS.map((c) => (
              <label key={c} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={form.components.includes(c)} onChange={() => toggleComponent(c)} />
                {c}
              </label>
            ))}
          </div>
          <FieldError message={fieldErrors.components} />
        </fieldset>
      </div>

      <SectionBar aside={`${markLabels.total} maximum = ${markLabels.internal} + ${markLabels.external}`}>Scheme of examination</SectionBar>
      <div className="overflow-x-auto px-3.5 py-3">
        <table className="w-full min-w-[480px] border-collapse">
          <thead>
            <tr className="text-left text-xs text-fg">
              <th className="w-28 px-2 py-1 font-bold" />
              <th className="px-2 py-1 font-bold">{markLabels.internal}</th>
              <th className="px-2 py-1 font-bold">{markLabels.external}</th>
              <th className="px-2 py-1 font-bold">{markLabels.total}</th>
            </tr>
          </thead>
          <tbody>
            {(
              [
                ['Maximum', 'internalMax', 'externalMax', 'totalMax'],
                ['Minimum', 'internalMin', 'externalMin', 'totalMin'],
              ] as const
            ).map(([label, internal, external, total]) => (
              <tr key={label}>
                <th scope="row" className="px-2 py-1 text-left font-bold">{label}</th>
                {[internal, external, total].map((key) => (
                  <td key={key} className="px-2 py-1">
                    <input
                      aria-label={`${label} ${markLabels[key.startsWith('internal') ? 'internal' : key.startsWith('external') ? 'external' : 'total']} marks`}
                      type="number"
                      min={0}
                      className={inputCls}
                      value={form[key] ?? ''}
                      aria-invalid={!!fieldErrors[key]}
                      onChange={(e) => setMark(key, toNumber(e.target.value))}
                    />
                    <FieldError message={fieldErrors[key]} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionBar aside="The marks the external paper is valued out of">External valuation</SectionBar>
      <div className={grid}>
        <fieldset className="col-span-full">
          <legend className="mb-0.5 text-xs text-muted">Valued out of</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-1 py-1">
            <label className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.externalValuationMax === null} onChange={() => set({ externalValuationMax: null })} />
              Ext. max.
            </label>
            {EXTERNAL_VALUATION_CHOICES.map((n) => (
              <label key={n} className="inline-flex items-center gap-2">
                <input type="checkbox" checked={form.externalValuationMax === n} onChange={() => set({ externalValuationMax: n })} />
                {n}
              </label>
            ))}
          </div>
          <FieldError message={fieldErrors.externalValuationMax} />
        </fieldset>
        <Field label="Valuation mode" htmlFor="s-valuationMode" error={fieldErrors.valuationMode}>
          <input id="s-valuationMode" type="number" min={0} max={99} className={inputCls} value={form.valuationMode}
            onChange={(e) => set({ valuationMode: Number(e.target.value) || 0 })} />
        </Field>
        <Field label="Less: online exam, max. mark of" htmlFor="s-onlineExamMax" error={fieldErrors.onlineExamMax}>
          <input id="s-onlineExamMax" type="number" min={0} className={inputCls} value={form.onlineExamMax}
            onChange={(e) => set({ onlineExamMax: Number(e.target.value) || 0 })} />
        </Field>
      </div>

      <SectionBar>Credit and fee configuration</SectionBar>
      <div className={grid}>
        {number('lectureHours', 'Lecture (L)', 'any')}
        {number('tutorialHours', 'Tutorial (T)', 'any')}
        {number('practicalHours', 'Practical (P)', 'any')}
        {number('credits', 'Credits (C)', 'any')}
        <Field label="Exam fee" htmlFor="s-examFee" required error={fieldErrors.examFee}>
          <AmountInput id="s-examFee" required aria-required="true" className={inputCls} value={form.examFee} onChange={(v) => set({ examFee: v })} />
        </Field>
        <Field label="Arrear fee" htmlFor="s-arrearFee" required error={fieldErrors.arrearFee}>
          <AmountInput id="s-arrearFee" required aria-required="true" className={inputCls} value={form.arrearFee} onChange={(v) => set({ arrearFee: v })} />
        </Field>
      </div>

      <SectionBar>Reattempt configuration</SectionBar>
      <fieldset className="px-3.5 py-3">
        <legend className="sr-only">Reattempt</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-1">
          {REATTEMPT_RULES.map((r) => (
            <label key={r.value} className="inline-flex items-center gap-2">
              <input type="checkbox" checked={form.reattempt === r.value} onChange={() => set({ reattempt: r.value as ReattemptRule })} />
              {r.label}
            </label>
          ))}
        </div>
        <label className="mt-2 inline-flex items-center gap-2">
          <input type="checkbox" checked={form.ignoreInSemester} onChange={(e) => set({ ignoreInSemester: e.target.checked })} />
          Ignore in this semester
        </label>
        <FieldError message={fieldErrors.reattempt || fieldErrors.ignoreInSemester} />
      </fieldset>

      <SectionBar aside="Boards and departments are added under Setup → Entity Setting">Board and department</SectionBar>
      <div className={grid}>
        <div>
          <LookupField id="s-board" label="Board" options={boards} value={form.boardId}
            onChange={(boardId) => set({ boardId })} />
          <FieldError message={fieldErrors.boardId} />
        </div>
        <div>
          <LookupField id="s-department" label="Department" options={departments} value={form.departmentId}
            onChange={(departmentId) => set({ departmentId })} />
          <FieldError message={fieldErrors.departmentId} />
        </div>
      </div>

      {/* <HandlingStaff rows={form.handlingStaff} staff={staff} onChange={(handlingStaff) => set({ handlingStaff })} /> */}
      <Outcomes rows={form.outcomes} onChange={(outcomes) => set({ outcomes })} />
      {fieldErrors.outcomes && <div className="px-3.5"><FieldError message={fieldErrors.outcomes} /></div>}
    </>
  );
}
