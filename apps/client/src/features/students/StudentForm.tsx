import {
  ADMISSION_MODES,
  ADMISSION_QUOTAS,
  BLOOD_GROUPS,
  BOARDING_STATUSES,
  DOB_MIN,
  HSC_MEDIUMS,
  NCRF_ELIGIBILITIES,
  STUDENT_STATUSES,
  GENDERS,
  todayIso,
  type LookupOption,
  type StudentFields,
} from '@ems/shared';
import { FieldError } from '../../components/FieldError';
import { ChoiceBoxes } from '../../components/ChoiceBoxes';
import { LookupField } from '../../components/LookupField';
import { RegulationSelect } from '../../components/RegulationSelect';
import { SectionBar } from '../../components/MasterDetail';

interface Props {
  form: StudentFields;
  /** Validation messages from the last save, by field name. */
  fieldErrors: Record<string, string>;
  onChange: (next: StudentFields) => void;
  /** Text next to the heading, for example "2026 · B.E. Civil Engineering". */
  context?: string;
  /** Parent contact and identification numbers were left out because the user has Read access only. */
  sensitiveHidden: boolean;
  partOneOptions: LookupOption[];
  onAddPartOne: (name: string) => Promise<LookupOption>;
  /** Regulation years to choose from (Setup → Entity Setting). */
  regulations: number[];
  /** The student photo box, shown beside the personal information. */
  photo?: React.ReactNode;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const grid = 'grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3';
/** A closer grid for the top blocks. */
const tightGrid = 'grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] items-end gap-x-4 gap-y-2.5';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

function Field({ label, htmlFor, children, wide, error }: { label: string; htmlFor: string; children: React.ReactNode; wide?: boolean; error?: string }) {
  return (
    <div className={wide ? 'col-span-full' : undefined}>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
      <FieldError message={error} />
    </div>
  );
}

type TextKey =
  | 'admissionNo' | 'admissionDate' | 'rollNo' | 'section' | 'registerNo' | 'name' | 'initial' | 'nameInTamil' | 'nameInUnicode'
  | 'dateOfBirth' | 'nationality' | 'religion' | 'community' | 'caste' | 'guardianName' | 'guardianRelation'
  | 'doorNoStreet' | 'townTaluk' | 'cityDistrict' | 'state' | 'country' | 'pinCode' | 'phone' | 'email'
  | 'aadhaarNo' | 'nameInAadhaar' | 'emisNo' | 'umisNo' | 'nadAbcId' | 'remarks' | 'specialization';

export function StudentForm({ form, fieldErrors, onChange, context, sensitiveHidden, partOneOptions, onAddPartOne, regulations, photo }: Readonly<Props>) {
  const set = (change: Partial<StudentFields>) => onChange({ ...form, ...change });

  const text = (key: TextKey, label: string, max: number, opts: { type?: string; wide?: boolean; upper?: boolean; min?: string; max?: string } = {}) => (
    <Field label={label} htmlFor={`stu-${key}`} wide={opts.wide}>
      <input
        id={`stu-${key}`}
        type={opts.type ?? 'text'}
        className={inputCls}
        maxLength={max}
        min={opts.min}
        max={opts.max}
        value={form[key]}
        onChange={(e) => set({ [key]: opts.upper ? e.target.value.toUpperCase() : e.target.value })}
      />
    </Field>
  );
  const semester = (key: 'semesterAdmitted' | 'statusSemester', label: string) => (
    <Field label={label} htmlFor={`stu-${key}`} error={fieldErrors[key]}>
      <input id={`stu-${key}`} aria-invalid={!!fieldErrors[key]} type="number" min={1} max={20} className={inputCls} value={form[key] ?? ''} onChange={(e) => set({ [key]: toNumber(e.target.value) })} />
    </Field>
  );

  const hiddenNote = sensitiveHidden && (
    <p className="px-3.5 pt-3 text-[12.5px] text-muted">These details are only shown to users with Full access to Students.</p>
  );

  return (
    <>
      {/* The first block: who the student is, with the photo beside the fields so no space is left empty. */}
      <SectionBar aside={context}>Name and personal information</SectionBar>
      <div className="flex flex-wrap items-start gap-x-5 px-3.5 py-2.5">
        <div className={`${tightGrid} min-w-[300px] flex-1`}>
          {text('name', 'Full name', 120)}
          {text('initial', 'Initial', 20)}
          <ChoiceBoxes legend="Gender" options={GENDERS} value={form.gender} error={fieldErrors.gender} onChange={(gender) => set({ gender })} />
          {text('nameInTamil', 'Name in Tamil', 200)}
          {text('nameInUnicode', 'Name in Unicode', 200)}
          <Field label="Blood group" htmlFor="stu-bloodGroup" error={fieldErrors.bloodGroup}>
            <select id="stu-bloodGroup" className={inputCls} value={form.bloodGroup} onChange={(e) => set({ bloodGroup: e.target.value })}>
              <option value="">Select…</option>
              {BLOOD_GROUPS.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </Field>
          {text('dateOfBirth', 'Date of birth', 10, { type: 'date', min: DOB_MIN, max: todayIso() })}
        </div>
        {photo}
      </div>

      <SectionBar>Admission and academic identification</SectionBar>
      <div className={tightGrid + ' px-3.5 py-2.5'}>
        {text('admissionNo', 'Admission no.', 30, { upper: true })}
        {text('admissionDate', 'Admission date', 10, { type: 'date' })}
        {text('rollNo', 'Roll number', 30)}
        {text('section', 'Section', 10)}
        {text('registerNo', 'Register number', 30)}
      </div>

      <SectionBar>Educational background</SectionBar>
      <div className={grid}>
        <ChoiceBoxes legend="Medium in HSC" options={HSC_MEDIUMS} value={form.hscMedium} error={fieldErrors.hscMedium} onChange={(hscMedium) => set({ hscMedium })} />
        <div>
          <LookupField id="stu-partISelected" label="Part I selected" options={partOneOptions} value={form.partISelectedId}
            onChange={(partISelectedId) => set({ partISelectedId })} onAdd={onAddPartOne} />
          <FieldError message={fieldErrors.partISelectedId} />
        </div>
      </div>

      <SectionBar>Demographic and community information</SectionBar>
      <div className={grid}>
        {text('nationality', 'Nationality', 60)}
        {text('religion', 'Religion', 60)}
        {text('community', 'Community', 60)}
        {text('caste', 'Caste', 60)}
      </div>

      <SectionBar aside="Visible to users with Full access">Parent and contact information</SectionBar>
      {hiddenNote}
      <div className={grid}>
        {text('guardianName', 'Parent / guardian name', 120)}
        {text('guardianRelation', 'Parent relation (Father / Mother / Guardian)', 30)}
        {/* Starts the address fields on a new line. */}
        <div aria-hidden className="col-span-full -my-1.5" />
        {text('doorNoStreet', 'Door number and street', 200)}
        {text('townTaluk', 'Town / taluk', 120)}
        {text('cityDistrict', 'City / district', 120)}
        {text('state', 'State', 60)}
        {text('country', 'Country', 60)}
        {text('pinCode', 'PIN code', 12)}
        {text('phone', 'Phone number', 40)}
        {text('email', 'Email address', 120, { type: 'email' })}
      </div>

      <SectionBar aside="Visible to users with Full access">Government and education identification</SectionBar>
      {hiddenNote}
      <div className={grid}>
        {text('aadhaarNo', 'Aadhaar number', 20)}
        {text('nameInAadhaar', 'Name in Aadhaar', 120)}
        {text('emisNo', 'EMIS number', 40)}
        {text('umisNo', 'UMIS number', 40)}
        {text('nadAbcId', 'NAD ABC ID', 40)}
      </div>

      <SectionBar>Admission information</SectionBar>
      <div className={grid}>
        <ChoiceBoxes wide legend="Boarding status" options={BOARDING_STATUSES} value={form.boardingStatus} error={fieldErrors.boardingStatus} onChange={(boardingStatus) => set({ boardingStatus })} />
        <ChoiceBoxes wide legend="Admission quota" options={ADMISSION_QUOTAS} value={form.admissionQuota} error={fieldErrors.admissionQuota} onChange={(admissionQuota) => set({ admissionQuota })} />
        <ChoiceBoxes wide legend="Mode of admission" options={ADMISSION_MODES} value={form.admissionMode} error={fieldErrors.admissionMode} onChange={(admissionMode) => set({ admissionMode })} />
        {semester('semesterAdmitted', 'Semester number admitted')}
        <Field label="Regulation" htmlFor="st-regulation" error={fieldErrors.regulation}>
          <RegulationSelect id="st-regulation" className={inputCls} value={form.regulation} regulations={regulations} onChange={(regulation) => set({ regulation })} />
        </Field>
        <ChoiceBoxes wide legend="Status" options={STUDENT_STATUSES} value={form.status} error={fieldErrors.status} onChange={(status) => set({ status })} />
        {semester('statusSemester', 'Semester (for the status)')}
        <ChoiceBoxes wide legend="NCRF eligibility" options={NCRF_ELIGIBILITIES} value={form.ncrfEligibility} error={fieldErrors.ncrfEligibility} onChange={(ncrfEligibility) => set({ ncrfEligibility })} />
        {text('remarks', 'Remarks', 500, { wide: true })}
        {text('specialization', 'Specialization', 120, { wide: true })}
      </div>
    </>
  );
}
