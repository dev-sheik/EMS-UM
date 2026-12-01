import { applicationTitle, semesterWord, type ApplicationFeeSummary, type ApplicationFees, type ApplicationForm, type ApplicationInstitution, type CycleOption, type FeeCount } from '@ems/shared';
import { Barcode } from './Barcode';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
/** An amount as the form prints it: 2000, 52.5, or "--" when there is nothing to pay. */
const amount = (n: number | null | undefined) => (n === null || n === undefined || n === 0 ? '--' : Number.isInteger(n) ? String(n) : n.toFixed(2));
const up = (s: string) => s.toUpperCase();
/** The barcode as the university's form prints it: Code 39, narrow bars 0.238 mm wide (wide ones 3×), 9.1 mm tall. */
const BARCODE_PRINT = { moduleMm: 0.2377, heightMm: 9.1, maxWidthMm: 55 };

interface Props {
  form: ApplicationForm;
  institution: ApplicationInstitution;
  cycle: CycleOption | null;
  /** The programme's fee rates for the batch ("Examination fee details"). */
  rates: ApplicationFees | null;
  photo?: string;
}

/** The left-hand "Examination fee details": the programme's rates, as set under Setup → Programmes & Branches. */
const RATE_ROWS: [string, keyof ApplicationFees][] = [
  ['APPLICATION / PROCESSING FEE', 'applicationFee'],
  ['THEORY PAPER FEE', 'theoryFee'],
  ['PRACTICAL FEE', 'practicalRegularFee'],
  ['THEORY CUM PRACTICAL FEE', 'theoryCumPracticalFee'],
  ['PROJECT/VIVA VOCE', 'projectVivaFee'],
  ['SEMESTER GRADE SHEET FEE', 'semesterMarksheetFee'],
  ['CONSOLIDATED GRADE SHEET FEE', 'consolidatedMarksheetFee'],
  ['UNIVERSITY CERTIFICATES (PC & DEGREE) FEE', 'universityCertificatesFee'],
  ['OTHER CERTIFICATE FEE', 'collegeCertificatesFee'],
  ['LATE FEE PER DAY', 'lateFee'],
  ['Other Fee', 'otherFee'],
];

/** One row of the "Fee payment particulars": a label, an optional paper count and the amount. */
type PayRow = { label: string; count?: string; fee: string; bold?: boolean };

function payRows(f: ApplicationFeeSummary): PayRow[] {
  // A count of no papers prints as "-" (as on the college's form; the arrear theory cum practical row prints "--").
  const count = (c: FeeCount, empty = '-') => (c.papers > 0 ? String(c.papers) : empty);
  return [
    { label: 'REGULAR THEORY PAPERS', count: count(f.regular.theory), fee: amount(f.regular.theory.amount) },
    { label: 'REGULAR PRACTICAL PAPERS', count: count(f.regular.practical), fee: amount(f.regular.practical.amount) },
    { label: 'THEORY CUM PRACTICAL PAPERS', count: count(f.regular.theoryCumPractical), fee: amount(f.regular.theoryCumPractical.amount) },
    { label: 'SOFT SKILL TRAINING / PROJECT / VIVA VOCE', fee: amount(f.regular.softSkill.amount) },
    { label: 'APPLICATION / PROCESSING FEE', fee: amount(f.applicationFee) },
    { label: 'SEMESTER GRADE SHEET FEE', fee: amount(f.semesterGradeSheetFee) },
    { label: 'CONSOLIDATED GRADE SHEET FEE', fee: amount(f.consolidatedGradeSheetFee) },
    { label: 'UNIVERSITY CERTIFICATES (PC & DEGREE) FEE', fee: amount(f.universityCertificatesFee) },
    { label: 'Other Fee', fee: amount(f.otherFee) },
    { label: 'SUB TOTAL FOR REGULAR (A)', fee: amount(f.subtotalRegular) },
    { label: 'ARREAR THEORY PAPERS', count: count(f.arrear.theory), fee: amount(f.arrear.theory.amount) },
    { label: 'ARREAR PRACTICAL PAPERS', count: count(f.arrear.practical), fee: amount(f.arrear.practical.amount) },
    { label: 'THOERY CUM PRACTICAL PAPERS', count: count(f.arrear.theoryCumPractical, '--'), fee: amount(f.arrear.theoryCumPractical.amount) },
    { label: 'SOFT SKILL TRAINING / PROJECT / VIVA VOCE', fee: amount(f.arrear.softSkill.amount) },
    { label: 'SUB TOTAL FOR ARREAR (B)', fee: amount(f.subtotalArrear) },
    { label: 'TOTAL AMOUNT (A)+(B)', fee: Number.isInteger(f.total) ? String(f.total) : f.total.toFixed(2) },
  ];
}

/**
 * One student's application for the end semester examination, drawn to the college's printed form on A4 portrait:
 * the institution's heading, the candidate's particulars with photo and barcode, the courses applied for (F: first
 * appearance, R: re-appearance), the programme's fee rates and the fees payable. Always black on white, whatever the
 * screen theme, because it is made to be printed; the preview is the same sheet that goes to the printer.
 */
export function ApplicationSheet({ form, institution, cycle, rates, photo }: Readonly<Props>) {
  const b = 'border-black';
  const regNo = form.registerNo || form.admissionNo;
  const rows = payRows(form.fees);
  const approval = [institution.approval, institution.affiliation].filter(Boolean).join(' ');
  return (
    <article className="application-sheet mx-auto box-border flex h-[286mm] w-[200mm] flex-col border border-black bg-white font-[Arial,Helvetica,sans-serif] text-[7.5pt] leading-[1.2] text-black">
      {/* Heading: the institution, as entered under Setup → Institution Settings. */}
      {/* A div, not a header: the print styles hide the app's header elements. */}
      <div className={`relative flex h-[23mm] shrink-0 flex-col items-center justify-center border-b ${b} px-[30mm] text-center`}>
        {institution.logoLeft && <img src={institution.logoLeft.src} alt="" className="absolute left-[14mm] top-1/2 max-h-[15mm] max-w-[15mm] -translate-y-1/2 object-contain" />}
        <div className="text-[11pt] leading-tight">{institution.name || 'Name of the institution'}</div>
        {approval && <div className="text-[10.5pt] leading-tight">{approval}</div>}
        {institution.accreditation && <div className="text-[8pt] leading-tight">{institution.accreditation}</div>}
        {institution.street && <div className="text-[8pt] leading-tight">{institution.street}</div>}
        {institution.logoRight && <img src={institution.logoRight.src} alt="" className="absolute right-[9.5mm] top-1/2 max-h-[15mm] max-w-[15mm] -translate-y-1/2 object-contain" />}
      </div>

      <div className={`flex h-[7mm] shrink-0 items-center justify-center border-b ${b} text-[10.5pt]`}>{cycle ? applicationTitle(cycle) : 'APPLICATION FOR THE EXAMINATION'}</div>

      {/* Particulars: two rows of boxes, the photo beside the second row and the address. */}
      <div className="grid shrink-0 grid-cols-[100mm_35mm_35mm_1fr] grid-rows-[11.5mm_11.5mm_24mm]">
        <Field className="col-start-1" label="NAME OF THE CANDIDATE" value={up(form.name)} />
        <Field className={`border-l ${b}`} label="REGULAR SEMESTER" value={semesterWord(form.semesterNo)} />
        <Field className={`border-l ${b}`} label="REGISTER NUMBER" value={regNo} />
        <Field className={`border-l ${b}`} label="REGULATIONS" value={form.regulation} />

        <div className={`col-span-3 grid grid-cols-[110mm_25mm_35mm] border-t ${b}`}>
          <Field label="PROGRAMME & BRANCH" value={up(form.branch)} />
          <Field className={`border-l ${b}`} label="DOB" value={dmy(form.dateOfBirth)} />
          <Field className={`border-l ${b}`} label="AADHAAR NUMBER" value={form.aadhaarNo} />
        </div>
        <div className={`row-span-2 border-l border-t ${b} p-[0.8mm]`}>
          {photo && <img src={photo} alt={`Photo of ${form.name}`} className="h-full w-full object-cover" />}
        </div>

        <div className={`relative col-span-3 border-t ${b} px-[1mm] pt-[0.5mm] text-[7pt] leading-[1.25]`}>
          <div>PERMANENT ADDRESS</div>
          {form.guardianLine && <div>{up(form.guardianLine)}</div>}
          {/* Keyed by position: two lines can read the same (town and district both PERAMBALUR). */}
          {form.addressLines.map((line, i) => (
            <div key={i}>{up(line)}</div>
          ))}
          <div className="absolute bottom-[1mm] left-[1mm] flex w-[165mm]">
            <span className="w-[37mm]">{up(form.state)}</span>
            <span className="w-[51mm]">{form.pinCode && `Pin Code: ${form.pinCode}`}</span>
            <span>{form.phone && `Phone No: ${form.phone}`}</span>
          </div>
          {/* The register number as a barcode, its digits spread out under the bars. */}
          <div className={`absolute right-[1mm] top-[1mm] flex h-[15mm] w-[58mm] flex-col items-center justify-center border ${b} px-[1mm]`}>
            <Barcode value={regNo} showText={false} format="CODE39" print={BARCODE_PRINT} />
            <div className="flex w-[50mm] justify-between text-[8pt] leading-none">
              {regNo.split('').map((ch, i) => (
                <span key={i}>{ch}</span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* The courses applied for. The column lines run down to the fee particulars. */}
      <div className={`relative grid min-h-0 flex-1 grid-cols-[5mm_5mm_20mm_1fr] grid-rows-[5.5mm_1fr] border-t ${b} text-[7pt]`}>
        <div className={`col-span-2 flex items-center justify-center border-b ${b}`}>SEM</div>
        <div className={`flex items-center justify-center border-b border-l ${b}`}>Course Code</div>
        <div className={`flex items-center justify-center border-b border-l ${b}`}>Course Title</div>
        <div className="col-span-4 grid grid-cols-subgrid leading-[3.9mm]">
          <div className="pl-[1mm] pt-[0.5mm]">{form.papers.map((p, i) => <div key={`${p.subjectId}-${i}`}>{p.semesterNo}</div>)}</div>
          <div className={`border-l ${b} pl-[1mm] pt-[0.5mm]`}>{form.papers.map((p, i) => <div key={`${p.subjectId}-${i}`}>{p.kind === 'REGULAR' ? 'F' : 'R'}</div>)}</div>
          <div className={`border-l ${b} pl-[1mm] pt-[0.5mm]`}>{form.papers.map((p, i) => <div key={`${p.subjectId}-${i}`}>{p.code}</div>)}</div>
          <div className={`border-l ${b} pl-[1mm] pt-[0.5mm]`}>{form.papers.map((p, i) => <div key={`${p.subjectId}-${i}`} className="truncate">{up(p.title)}</div>)}</div>
        </div>
        {form.feeExempt && (
          <div aria-label={`${form.feeExempt} quota: no regular fees`} className="absolute bottom-[23mm] right-[6mm] grid h-[10mm] w-[10mm] rotate-45 place-items-center border border-black">
            <span className="-rotate-90 text-[10pt]">{form.feeExempt}</span>
          </div>
        )}
      </div>

      {/* Fee details: the programme's rates on the left, what this candidate pays on the right. */}
      <div className={`grid h-[110mm] shrink-0 grid-cols-[100mm_1fr] border-t ${b}`}>
        <div className="flex flex-col">
          <div className={`flex h-[5mm] items-center justify-center border-b ${b}`}>ABBREVIATIONS</div>
          <div className={`flex h-[5mm] items-center justify-center border-b ${b}`}>F:FIRST APPEARANCE &nbsp;R:RE-APPEARANCE</div>
          <div className={`grid h-[5mm] grid-cols-[1fr_14mm] border-b ${b}`}>
            <div className="flex items-center justify-center">EXAMINATION FEE DETAILS</div>
            <div className={`flex items-center justify-center border-l ${b}`}>FEES</div>
          </div>
          {RATE_ROWS.map(([label, key]) => (
            <div key={label} className={`grid h-[5mm] grid-cols-[1fr_14mm] border-b ${b}`}>
              <div className="flex items-center pl-[1mm]">{label}</div>
              <div className={`flex items-center justify-center border-l ${b}`}>{amount(rates?.[key])}</div>
            </div>
          ))}
          <div className={`h-[15mm] border-b ${b}`} />
          <div className={`flex h-[5mm] items-center border-b ${b} pl-[1mm]`}>I hereby declare that the particulars furnished above are correct.</div>
          <div className="flex-1 pl-[1mm] pt-[2mm] leading-[1.35]">
            <div>MOBILE :</div>
            <div>STATION :</div>
            <div className="flex justify-between pr-[8mm]"><span>DATE :</span><span>Signature of the Candidate</span></div>
          </div>
        </div>

        <div className={`flex flex-col border-l ${b}`}>
          <div className={`flex h-[5mm] items-center justify-center border-b ${b}`}>FEE PAYMENT PARTICULARS</div>
          <div className={`grid h-[5mm] grid-cols-[1fr_30mm] border-b ${b}`}>
            <div className="flex items-center justify-center">PARTICULARS</div>
            <div className={`flex items-center justify-center border-l ${b}`}>FEES</div>
          </div>
          {rows.map((r, i) => (
            <div key={`${r.label}-${i}`} className={`grid h-[5mm] grid-cols-[1fr_20mm_30mm] border-b ${b}`}>
              <div className={`flex items-center justify-end pr-[1mm] ${r.count === undefined ? 'col-span-2' : ''}`}>{r.label}</div>
              {r.count !== undefined && <div className={`flex items-center justify-end border-l ${b} pr-[1mm]`}>{r.count}</div>}
              <div className={`flex items-center justify-end border-l ${b} pr-[1mm]`}>{r.fee}</div>
            </div>
          ))}
          <div className="flex flex-1 items-end justify-between px-[3mm] pb-[3mm]">
            <span>Signature of the Mentor</span>
            <span>Signature of the HOD</span>
          </div>
        </div>
      </div>
    </article>
  );
}

/** A box of the particulars: a small label on top and the value under it, both centred. */
function Field({ label, value, className = '' }: Readonly<{ label: string; value: string; className?: string }>) {
  return (
    <div className={`flex flex-col items-center justify-center text-center ${className}`}>
      <div className="text-[7pt] leading-tight">{label}</div>
      <div className="text-[9.5pt] leading-tight">{value}</div>
    </div>
  );
}
