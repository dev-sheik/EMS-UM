import {
  ENTRY_MODES,
  EXAM_PREFERENCES,
  GENDERS,
  PREFERRED_CONTACTS,
  STAFF_CATEGORIES,
  STAFF_STATUSES,
  type HandledSubject,
  type LookupOption,
  type PreferenceField,
  type StaffFields,
} from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { ChoiceBoxes } from '../../components/ChoiceBoxes';
import { LookupField } from '../../components/LookupField';
import { SectionBar } from '../../components/MasterDetail';

interface Props {
  form: StaffFields;
  onChange: (next: StaffFields) => void;
  context?: string;
  departments: LookupOption[];
  boards: LookupOption[];
  onAddDepartment: (name: string) => Promise<LookupOption>;
  onAddBoard: (name: string) => Promise<LookupOption>;
  /** Subjects this person handles (set from the Subjects screen). */
  subjects: HandledSubject[];
  /** Contact and bank details were left out because the user has Read access only. */
  sensitiveHidden: boolean;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const grid = 'grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3';
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

function Field({ label, htmlFor, children, wide }: { label: string; htmlFor: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? 'col-span-full' : undefined}>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

type TextKey =
  | 'name' | 'code' | 'qualification' | 'designation' | 'institution' | 'location'
  | 'collegePin' | 'collegePhone' | 'collegeEmail' | 'residentialPin' | 'residentialPhone' | 'residentialEmail'
  | 'bankAccountNumber' | 'bankAccountName' | 'bankName' | 'bankBranch' | 'ifscCode' | 'loginId'
  | 'dateOfBirth' | 'dateOfRetirement';

export function StaffForm({ form, onChange, context, departments, boards, onAddDepartment, onAddBoard, subjects, sensitiveHidden }: Readonly<Props>) {
  const set = (change: Partial<StaffFields>) => onChange({ ...form, ...change });

  const text = (key: TextKey, label: string, max: number, opts: { type?: string; wide?: boolean } = {}) => (
    <Field label={label} htmlFor={`st-${key}`} wide={opts.wide}>
      <input id={`st-${key}`} type={opts.type ?? 'text'} className={inputCls} maxLength={max} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );
  const area = (key: 'collegeAddress' | 'residentialAddress', label: string) => (
    <Field label={label} htmlFor={`st-${key}`} wide>
      <textarea id={`st-${key}`} rows={3} className={inputCls} maxLength={500} value={form[key]} onChange={(e) => set({ [key]: e.target.value })} />
    </Field>
  );

  const hiddenNote = sensitiveHidden && (
    <p className="px-3.5 pt-3 text-[12.5px] text-muted">These details are only shown to users with Full access to Staff.</p>
  );

  return (
    <>
      <SectionBar aside={context}>Personal and professional information</SectionBar>
      <div className={grid}>
        <ChoiceBoxes legend="Category" options={STAFF_CATEGORIES} value={form.category} onChange={(category) => set({ category })} />
        {text('name', 'Name of staff', 120)}
        {text('code', 'Code', 30)}
        <ChoiceBoxes legend="Gender" options={GENDERS} value={form.gender} onChange={(gender) => set({ gender })} />
        {text('dateOfBirth', 'Date of birth', 10, { type: 'date' })}
        {text('dateOfRetirement', 'Date of retirement', 10, { type: 'date' })}
        {text('qualification', 'Qualification', 120)}
        {text('designation', 'Designation', 120)}
        <Field label="Years of experience" htmlFor="st-yearsOfExperience">
          <AmountInput id="st-yearsOfExperience" decimals={1} className={inputCls} value={form.yearsOfExperience}
            onChange={(yearsOfExperience) => set({ yearsOfExperience })} />
        </Field>
      </div>

      <SectionBar>Department and institution</SectionBar>
      <div className={grid}>
        <LookupField id="st-department" label="Department" options={departments} value={form.departmentId}
          onChange={(departmentId) => set({ departmentId })} onAdd={onAddDepartment} />
        <LookupField id="st-board" label="Board" options={boards} value={form.boardId}
          onChange={(boardId) => set({ boardId })} onAdd={onAddBoard} />
        {text('institution', 'Institution', 200)}
        {text('location', 'Location', 120)}
        <Field label="Fare / travelling allowance" htmlFor="st-fare">
          <AmountInput id="st-fare" className={inputCls} value={form.fare} onChange={(fare) => set({ fare })} />
        </Field>
        <Field label="Distance (kms)" htmlFor="st-distanceKm">
          <input id="st-distanceKm" type="number" min={0} className={inputCls} value={form.distanceKm ?? ''}
            onChange={(e) => set({ distanceKm: toNumber(e.target.value) })} />
        </Field>
      </div>

      <SectionBar aside="Visible to users with Full access">Address and contact information</SectionBar>
      {hiddenNote}
      <div className={grid}>
        {area('collegeAddress', 'College address')}
        {text('collegePin', 'College PIN code', 12)}
        {text('collegePhone', 'College contact number', 40)}
        {text('collegeEmail', 'College email', 120, { type: 'email' })}
        {area('residentialAddress', 'Residential address')}
        {text('residentialPin', 'Residential PIN code', 12)}
        {text('residentialPhone', 'Residential contact number', 40)}
        {text('residentialEmail', 'Residential email', 120, { type: 'email' })}
        <ChoiceBoxes wide legend="Preferred contact" options={PREFERRED_CONTACTS} value={form.preferredContact} onChange={(preferredContact) => set({ preferredContact })} />
      </div>

      <SectionBar>Examination preferences</SectionBar>
      <div className="overflow-x-auto px-3.5 py-3">
        <table className="w-full min-w-[320px] max-w-md border-collapse">
          <thead>
            <tr className="text-left text-xs text-fg">
              <th className="px-2 py-1 font-bold">Examination activity</th>
              <th className="px-2 py-1 font-bold">UG</th>
              <th className="px-2 py-1 font-bold">PG</th>
            </tr>
          </thead>
          <tbody>
            {EXAM_PREFERENCES.map((p) => (
              <tr key={p.key}>
                <td className="px-2 py-1">{p.label}</td>
                {(['Ug', 'Pg'] as const).map((level) => {
                  const field = `${p.key}${level}` as PreferenceField;
                  return (
                    <td key={level} className="px-2 py-1">
                      <input type="checkbox" aria-label={`${p.label} ${level.toUpperCase()}`} checked={form[field]} onChange={(e) => set({ [field]: e.target.checked })} />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionBar aside="Set on the Subjects screen">Subjects handling</SectionBar>
      <div className="px-3.5 py-3">
        {subjects.length === 0 ? (
          <p className="text-[13px] text-muted">No subjects assigned. Assign staff under Handling staff details on the Subjects screen.</p>
        ) : (
          <table className="w-full min-w-[420px] border-collapse text-[13px]">
            <thead>
              <tr className="text-left text-xs text-fg">
                <th className="px-2 py-1 font-bold">Year</th>
                <th className="px-2 py-1 font-bold">Branch</th>
                <th className="px-2 py-1 font-bold">Code</th>
                <th className="px-2 py-1 font-bold">Subject</th>
                <th className="px-2 py-1 font-bold">Sec.</th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((s) => (
                <tr key={`${s.subjectId}:${s.section}`} className="border-t border-line">
                  <td className="px-2 py-1">{s.academicYear}</td>
                  <td className="px-2 py-1">{s.branch}</td>
                  <td className="px-2 py-1 font-mono text-xs">{s.code}</td>
                  <td className="px-2 py-1">{s.name}</td>
                  <td className="px-2 py-1">{s.section}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <SectionBar aside="Visible to users with Full access">Bank information</SectionBar>
      {hiddenNote}
      <div className={grid}>
        {text('bankAccountNumber', 'Bank A/c. number', 40)}
        {text('bankAccountName', 'Bank A/c. name', 120)}
        {text('bankName', 'Bank name', 120)}
        {text('bankBranch', 'Branch', 120)}
        {text('ifscCode', 'IFSC code', 20)}
      </div>

      <SectionBar>Login and status information</SectionBar>
      <div className={grid}>
        {text('loginId', 'Login ID', 40)}
        <ChoiceBoxes legend="Status" options={STAFF_STATUSES} value={form.status} onChange={(status) => set({ status })} />
        <ChoiceBoxes legend="Internal mark entry" options={ENTRY_MODES} value={form.internalMarkEntryMode} onChange={(internalMarkEntryMode) => set({ internalMarkEntryMode })} />
        <ChoiceBoxes legend="Attendance entry" options={ENTRY_MODES} value={form.attendanceEntryMode} onChange={(attendanceEntryMode) => set({ attendanceEntryMode })} />
      </div>
    </>
  );
}
