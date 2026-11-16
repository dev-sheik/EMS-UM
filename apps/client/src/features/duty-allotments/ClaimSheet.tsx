import { sessionLabel, type DutySetup, type StaffClaim } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const money = (n: number) => n.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** One person's exam duty claim, laid out for A4. Always black on white because it is made to be printed. */
export function ClaimSheet({ claim, setup }: Readonly<{ claim: StaffClaim; setup: DutySetup }>) {
  const { institution: inst } = setup;
  const cell = 'border border-black px-1.5 py-0.5 align-top';
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[11px] leading-snug text-black">
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-2">
        <div className="w-[26mm] shrink-0">
          {inst.logoLeft && <img src={inst.logoLeft.src} alt="" style={{ width: inst.logoLeft.width, height: inst.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
          {inst.address && <p>{inst.address}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {inst.logoRight && <img src={inst.logoRight.src} alt="" style={{ width: inst.logoRight.width, height: inst.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <h2 className="my-2 text-center text-[13px] font-bold uppercase">Examination duty claim</h2>
      <p className="mb-2 text-center">{setup.examName}</p>
      <p>Name: <b>{claim.name}</b></p>
      {claim.institution && <p>Institution: {claim.institution}</p>}

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">
            {['S.No', 'Date', 'Session', 'Duty', 'Hall', 'Sub. code', 'Qty', 'Claim (Rs.)', 'D.A. (Rs.)'].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {claim.lines.map((l, i) => (
            <tr key={`${l.date}-${l.duty}`}>
              <td className={cell}>{i + 1}</td>
              <td className={cell}>{dmy(l.date)}</td>
              <td className={cell}>{l.sessions.map(sessionLabel).join(' + ')}</td>
              <td className={cell}>{l.duty}</td>
              <td className={cell}>{l.hall}</td>
              <td className={cell}>{l.subjectCode}</td>
              <td className={`${cell} text-right`}>{l.quantity ?? ''}</td>
              <td className={`${cell} text-right`}>{money(l.claim)}</td>
              <td className={`${cell} text-right`}>{money(l.allowance)}</td>
            </tr>
          ))}
          <tr className="font-bold">
            <td className={cell} colSpan={7}>Total</td>
            <td className={`${cell} text-right`}>{money(claim.claimTotal)}</td>
            <td className={`${cell} text-right`}>{money(claim.allowanceTotal)}</td>
          </tr>
          <tr className="font-bold">
            <td className={cell} colSpan={7}>Amount payable</td>
            <td className={`${cell} text-right`} colSpan={2}>{money(claim.total)}</td>
          </tr>
        </tbody>
      </table>

      <div className="mt-16 grid grid-cols-3 gap-4 text-center">
        <div className="border-t border-black pt-0.5">Signature of the claimant</div>
        <div className="flex flex-col items-center">
          {inst.coeSignature && <img src={inst.coeSignature} alt="" className="mb-1 max-h-10 object-contain" />}
          <div className="w-full border-t border-black pt-0.5">Controller of Examinations</div>
        </div>
        <div className="border-t border-black pt-0.5">Principal</div>
      </div>
    </article>
  );
}
