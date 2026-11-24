import type { ExaminerLetter, ValuationDate } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

/** "02-11-2026 FULL DAY" when both sessions of a date are given, else the one session. */
function dateLines(dates: ValuationDate[]): string[] {
  const byDate = new Map<string, Set<ValuationDate['session']>>();
  for (const d of dates) byDate.set(d.date, (byDate.get(d.date) ?? new Set()).add(d.session));
  return [...byDate].sort(([a], [b]) => a.localeCompare(b)).map(([date, sessions]) => {
    const part = sessions.size === 2 ? 'FULL DAY' : sessions.has('FORENOON') ? 'FORENOON' : 'AFTERNOON';
    return `${dmy(date)} ${part}`;
  });
}

/**
 * The examiner appointment order, laid out for A4 in the college's format: letterhead, reference and date, the examiner's
 * address, then a table of the examination, the dates, the session timings and the number of students.
 * Always black on white because it is made to be printed.
 */
export function ExaminerLetterSheet({ letter }: Readonly<{ letter: ExaminerLetter }>) {
  const { institution: inst, examiner } = letter;
  const cell = 'border border-black px-2 py-1 align-middle';
  const label = `${cell} w-[52mm] text-center`;
  const practical = letter.mode === 'PRACTICAL';
  const kind = letter.mode === 'THEORY' ? 'Theory' : practical ? 'Practical' : 'Theory and Practical';
  const usedSessions = new Set(letter.valuationDates.map((d) => d.session));
  const contact = [letter.institutionPhone && `Mobile : ${letter.institutionPhone}`, letter.institutionEmail && `email : ${letter.institutionEmail}`].filter(Boolean).join(' ');

  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] font-serif text-[12.5px] leading-snug text-black">
      <p className="text-right font-bold underline">CONFIDENTIAL</p>
      <header className="flex items-center justify-between gap-3 pb-1">
        <div className="w-[26mm] shrink-0">
          {inst.logoLeft && <img src={inst.logoLeft.src} alt="" style={{ width: inst.logoLeft.width, height: inst.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[14px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
          {inst.approval && <p className="text-[11.5px]">{inst.approval}</p>}
          {inst.affiliation && <p className="text-[11.5px]">{inst.affiliation}</p>}
          {inst.address && <p className="text-[11.5px]">{inst.address}</p>}
          {contact && <p className="text-[11.5px]">{contact}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {inst.logoRight && <img src={inst.logoRight.src} alt="" style={{ width: inst.logoRight.width, height: inst.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <div className="mt-2 text-center font-bold">
        <p className="underline">OFFICE OF THE CONTROLLER OF EXAMINATIONS</p>
        <p className="mt-1 underline">APPOINTMENT ORDER</p>
      </div>

      <div className="mt-3 flex justify-between">
        <p>Ref. No. : <b>{letter.refNo}</b></p>
        <p>Date : <b>{dmy(letter.letterDate)}</b></p>
      </div>

      <div className="mt-3">
        <p>To</p>
        <div className="pl-8">
          <p className="font-bold">{examiner.name}</p>
          {(examiner.designation || examiner.department) && (
            <p className="font-bold uppercase">{[examiner.designation, examiner.department].filter(Boolean).join(' / ')}</p>
          )}
          {examiner.institution && <p className="uppercase">{examiner.institution}</p>}
          {examiner.address && <p className="whitespace-pre-line uppercase">{examiner.address}</p>}
          {examiner.phone && <p>Mobile : {examiner.phone}</p>}
          {examiner.email && <p>Mail : {examiner.email}</p>}
        </div>
      </div>

      <p className="mt-3">Sir/Madam,</p>
      <p className="mt-2 pl-8">
        Sub: UG / PG Degree {kind} Examinations - {letter.examMonths} – Appointment Order – Reg.
      </p>
      <p className="mt-2">Greetings!</p>
      <p className="mt-2 pl-8 text-justify">
        We are happy to inform you that our academic committee has recommended you as an expert member of the {letter.termName} {kind} Examinations in {letter.examMonths} for the following date(s).
      </p>

      <table className="mt-3 w-full border-collapse">
        <tbody>
          <tr><td className={label}>Programme &amp; Branch</td><td className={cell}>{letter.branch.toUpperCase()}</td></tr>
          <tr><td className={label}>Course Code</td><td className={cell}>{letter.subjectCode}</td></tr>
          <tr><td className={label}>Course Name</td><td className={cell}>{letter.subjectName.toUpperCase()}</td></tr>
          <tr>
            <td className={label}>Date of Examinations</td>
            <td className={cell}>
              {letter.valuationDates.length === 0 ? '' : dateLines(letter.valuationDates).map((line) => <div key={line}>{line}</div>)}
            </td>
          </tr>
          <tr>
            <td className={label}>Duration of Examinations</td>
            <td className={cell}>
              {usedSessions.has('FORENOON') && <div>SESSION - I : {letter.sessionTimes.forenoon}</div>}
              {usedSessions.has('AFTERNOON') && <div>SESSION - II : {letter.sessionTimes.afternoon}</div>}
            </td>
          </tr>
          <tr><td className={label}>Total Number of Students</td><td className={cell}>{letter.scripts}</td></tr>
        </tbody>
      </table>

      <p className="mt-3 text-justify">
        You are asked to report in exam section 15 minutes before the commencement of Examinations. The above order has to be kept <b>CONFIDENTIAL</b> and I seek your kind cooperation for the smooth and successful completion of the valuation.
      </p>
      <p className="mt-3 text-justify">You may decline the offer if any of your wards or blood relatives is currently undergoing the same course at our institution</p>
      {letter.remuneration && <p className="mt-3 whitespace-pre-line text-justify">{letter.remuneration}</p>}

      <p className="mt-4 text-right">Thanking you.</p>
      <div className="mt-2 flex justify-end text-right">
        <div className="min-w-[60mm]">
          <div className="flex h-12 items-end justify-end">{inst.coeSignature && <img src={inst.coeSignature} alt="" className="max-h-12 object-contain" />}</div>
          {letter.coeName && <div className="font-bold">{letter.coeName}</div>}
          <div className="font-bold">Controller of Examinations</div>
        </div>
      </div>
    </article>
  );
}
