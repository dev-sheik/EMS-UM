import type { QpOrder } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

/**
 * The appointment order sent to a question paper setter, laid out for A4. It is always black on white because it is
 * made to be printed; the preview is not shown on screen, it goes straight to the printer.
 */
export function QpOrderSheet({ order }: Readonly<{ order: QpOrder }>) {
  const { institution: inst } = order;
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
        <p>Ref. No.: <b>{order.refNo}</b></p>
        <p>Date: <b>{dmy(order.letterDate)}</b></p>
      </div>

      <div className="mt-3">
        <p>To</p>
        <p className="pl-6 font-semibold">{order.setter.name}</p>
        {order.setter.designation && <p className="pl-6">{order.setter.designation}</p>}
        {order.setter.department && <p className="pl-6">{order.setter.department}</p>}
        {order.setter.institution && <p className="pl-6">{order.setter.institution}</p>}
      </div>

      <p className="mt-3">Sir / Madam,</p>
      <p className="mt-1 font-semibold">Sub: Appointment as question paper setter for the {order.examName} examination.</p>
      <p className="mt-2">
        You are appointed to set the question paper described below. Kindly confirm your acceptance and send the question paper by the date given.
      </p>

      <table className="mt-3 w-full border-collapse">
        <tbody>
          <tr><td className={label}>Examination</td><td className={cell}>{order.examName}</td></tr>
          <tr><td className={label}>Programme / branch</td><td className={cell}>{order.branch}</td></tr>
          {order.regulation && <tr><td className={label}>Regulation</td><td className={cell}>{order.regulation}</td></tr>}
          <tr><td className={label}>Subject code</td><td className={`${cell} font-mono`}>{order.subjectCode}</td></tr>
          <tr><td className={label}>Subject name</td><td className={cell}>{order.subjectName}</td></tr>
          <tr><td className={label}>Duration</td><td className={cell}>{order.durationHours} hour{order.durationHours === 1 ? '' : 's'}</td></tr>
          <tr><td className={label}>Maximum marks</td><td className={cell}>{order.maxMarks ?? ''}</td></tr>
          <tr>
            <td className={label}>Number of question papers</td>
            <td className={cell}>
              {order.setCount} set{order.setCount === 1 ? '' : 's'}, with {order.schemeCount} scheme{order.schemeCount === 1 ? '' : 's'} of valuation
              {order.translation ? ', and the Tamil translation' : ''}
            </td>
          </tr>
          <tr><td className={label}>To be received on or before</td><td className={cell}><b>{dmy(order.expectedDate)}</b></td></tr>
        </tbody>
      </table>

      {order.instructions && <p className="mt-3 whitespace-pre-line">{order.instructions}</p>}
      {order.remuneration && <p className="mt-2 whitespace-pre-line">{order.remuneration}</p>}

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
