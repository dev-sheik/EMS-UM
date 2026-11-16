import { EXAMINER_MODES, type ExaminerLetter } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

/** The examiner appointment letter, laid out for A4. Always black on white because it is made to be printed. */
export function ExaminerLetterSheet({ letter }: Readonly<{ letter: ExaminerLetter }>) {
  const { institution: inst } = letter;
  const cell = 'border border-black px-1.5 py-0.5 align-top';
  const label = `${cell} w-[48mm] font-semibold`;
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[12px] leading-snug text-black">
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-2">
        <div className="w-[26mm] shrink-0">
          {inst.logoLeft && <img src={inst.logoLeft.src} alt="" style={{ width: inst.logoLeft.width, height: inst.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
          {inst.affiliation && <p>{inst.affiliation}</p>}
          {inst.approval && <p>{inst.approval}</p>}
          {inst.accreditation && <p>{inst.accreditation}</p>}
          {inst.address && <p>{inst.address}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {inst.logoRight && <img src={inst.logoRight.src} alt="" style={{ width: inst.logoRight.width, height: inst.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <p className="mt-2 text-right font-bold uppercase tracking-wider">Confidential</p>
      <div className="mt-1 flex justify-between">
        <p>Ref. No.: <b>{letter.refNo}</b></p>
        <p>Date: <b>{dmy(letter.letterDate)}</b></p>
      </div>

      <div className="mt-3">
        <p>To</p>
        <p className="pl-6 font-semibold">{letter.examiner.name}</p>
        {letter.examiner.designation && <p className="pl-6">{letter.examiner.designation}</p>}
        {letter.examiner.department && <p className="pl-6">{letter.examiner.department}</p>}
        {letter.examiner.institution && <p className="pl-6">{letter.examiner.institution}</p>}
      </div>

      <p className="mt-3">Sir / Madam,</p>
      <p className="mt-1 font-semibold">Sub: Appointment as examiner for the valuation of answer scripts, {letter.examName}.</p>
      <p className="mt-2">You are appointed as an examiner to value the answer scripts of the subject below. Kindly attend on the date given.</p>

      <table className="mt-3 w-full border-collapse">
        <tbody>
          <tr><td className={label}>Examination</td><td className={cell}>{letter.examName}</td></tr>
          <tr><td className={label}>Programme / branch</td><td className={cell}>{letter.branch}</td></tr>
          {letter.regulation && <tr><td className={label}>Regulation</td><td className={cell}>{letter.regulation}</td></tr>}
          <tr><td className={label}>Subject code</td><td className={`${cell} font-mono`}>{letter.subjectCode}</td></tr>
          <tr><td className={label}>Subject name</td><td className={cell}>{letter.subjectName}</td></tr>
          <tr><td className={label}>Valuation of</td><td className={cell}>{EXAMINER_MODES.find((m) => m.value === letter.mode)?.label}</td></tr>
          <tr><td className={label}>Number of answer scripts</td><td className={cell}>{letter.scripts}</td></tr>
          <tr><td className={label}>Date of valuation</td><td className={cell}><b>{dmy(letter.valuationDate)}</b></td></tr>
        </tbody>
      </table>

      {letter.remuneration && <p className="mt-3 whitespace-pre-line">{letter.remuneration}</p>}

      <p className="mt-3">Thanking you,</p>
      <div className="mt-6 flex justify-end text-center">
        <div className="w-[60mm]">
          <div className="flex h-12 items-end justify-center">{inst.coeSignature && <img src={inst.coeSignature} alt="" className="max-h-12 object-contain" />}</div>
          <div className="border-t border-black pt-0.5 font-semibold">Controller of Examinations</div>
        </div>
      </div>
    </article>
  );
}
