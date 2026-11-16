import type { ApplicationForm, ApplicationInstitution, CycleOption } from '@ems/shared';
import { Barcode } from './Barcode';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

interface Props {
  form: ApplicationForm;
  institution: ApplicationInstitution;
  cycle: CycleOption | null;
  photo?: string;
}

/**
 * One student's examination application, laid out for A4. It is always black on white, whatever the screen theme,
 * because it is made to be printed. The same sheet is shown as the preview and sent to the printer.
 */
export function ApplicationSheet({ form, institution, cycle, photo }: Readonly<Props>) {
  const cell = 'border border-black px-1.5 py-0.5 align-top';
  const label = `${cell} w-[34mm] font-semibold`;
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[11px] leading-snug text-black">
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-2">
        <div className="w-[26mm] shrink-0">
          {institution.logoLeft && <img src={institution.logoLeft.src} alt="" style={{ width: institution.logoLeft.width, height: institution.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold uppercase">{institution.name || 'Name of the institution'}</h1>
          {institution.affiliation && <p>{institution.affiliation}</p>}
          {institution.approval && <p>{institution.approval}</p>}
          {institution.accreditation && <p>{institution.accreditation}</p>}
          {institution.address && <p>{institution.address}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {institution.logoRight && <img src={institution.logoRight.src} alt="" style={{ width: institution.logoRight.width, height: institution.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <h2 className="my-2 text-center text-[13px] font-bold uppercase">
        Application for examination{cycle ? `: ${cycle.name} · ${SEMESTER[cycle.semester]} ${cycle.year} · ${TERM[cycle.term]}` : ''}
      </h2>

      <div className="flex gap-3">
        <table className="w-full flex-1 border-collapse">
          <tbody>
            <tr><td className={label}>Name of the candidate</td><td className={cell}>{form.name}</td></tr>
            {form.nameInTamil && <tr><td className={label}>Name in Tamil</td><td className={cell}>{form.nameInTamil}</td></tr>}
            <tr><td className={label}>Register number</td><td className={`${cell} font-mono`}>{form.registerNo || form.admissionNo}</td></tr>
            <tr><td className={label}>Application</td><td className={cell}>{form.classification}</td></tr>
            <tr><td className={label}>Regulation</td><td className={cell}>{form.regulation}</td></tr>
            <tr><td className={label}>Programme and branch</td><td className={cell}>{form.programme} · {form.branch}</td></tr>
            <tr><td className={label}>Date of birth</td><td className={cell}>{dmy(form.dateOfBirth)}</td></tr>
            {form.addressLines.length > 0 && (
              <tr><td className={label}>Address</td><td className={cell}>{form.addressLines.map((l) => <div key={l}>{l}</div>)}</td></tr>
            )}
            {(form.phone || form.email) && (
              <tr><td className={label}>Contact</td><td className={cell}>{[form.phone, form.email].filter(Boolean).join(' · ')}</td></tr>
            )}
          </tbody>
        </table>
        <div className="flex w-[34mm] shrink-0 flex-col items-center gap-2">
          <div className="grid h-[40mm] w-[32mm] place-items-center border border-black text-[10px] text-neutral-500">
            {photo ? <img src={photo} alt={`Photo of ${form.name}`} className="h-full w-full object-cover" /> : 'Photo'}
          </div>
          <Barcode value={form.registerNo || form.admissionNo} />
        </div>
      </div>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200">
            <th className={`${cell} w-[12mm] text-left`}>Sem</th>
            <th className={`${cell} w-[28mm] text-left`}>Course code</th>
            <th className={`${cell} text-left`}>Course title</th>
            <th className={`${cell} w-[30mm] text-left`}>Appearance</th>
            <th className={`${cell} w-[22mm] text-right`}>Fee (Rs.)</th>
          </tr>
        </thead>
        <tbody>
          {form.papers.map((p) => (
            <tr key={p.subjectId}>
              <td className={cell}>{p.semesterNo}</td>
              <td className={`${cell} font-mono`}>{p.code}</td>
              <td className={cell}>{p.title}</td>
              <td className={cell}>{p.appearance}</td>
              <td className={`${cell} text-right`}>{money(p.fee)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <table className="mt-3 w-[90mm] border-collapse">
        <caption className="mb-0.5 text-left font-semibold">Fee particulars</caption>
        <tbody>
          {form.feeLines.map((l) => (
            <tr key={l.label}>
              <td className={cell}>{l.label}{l.label === 'Application fee' ? '' : ` (${l.papers} paper${l.papers === 1 ? '' : 's'})`}</td>
              <td className={`${cell} w-[26mm] text-right`}>{money(l.amount)}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={cell}>Total payable</td>
            <td className={`${cell} text-right`}>{money(form.feeTotal)}</td>
          </tr>
        </tbody>
      </table>

      <p className="mt-3 border border-black px-2 py-1.5">
        For office use: fee paid Rs. ______________ &nbsp; Receipt no. ______________ &nbsp; Date ______________
      </p>

      <div className="mt-8 grid grid-cols-3 items-end gap-4 text-center">
        <div><div className="h-10" /><div className="border-t border-black pt-0.5">Signature of the candidate</div></div>
        <div>
          <div className="flex h-10 items-end justify-center">{institution.principalSignature && <img src={institution.principalSignature} alt="" className="max-h-10 object-contain" />}</div>
          <div className="border-t border-black pt-0.5">Principal</div>
        </div>
        <div>
          <div className="flex h-10 items-end justify-center">{institution.coeSignature && <img src={institution.coeSignature} alt="" className="max-h-10 object-contain" />}</div>
          <div className="border-t border-black pt-0.5">Controller of Examinations</div>
        </div>
      </div>
    </article>
  );
}
