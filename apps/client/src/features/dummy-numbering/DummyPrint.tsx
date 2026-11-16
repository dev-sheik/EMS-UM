import { coverRanges, type DummySetup } from '@ems/shared';

/** A4 sheets of dummy number stickers: only the number and the paper code, never a name or register number. */
export function StickerSheets({ numbers, qpCode }: Readonly<{ numbers: number[]; qpCode: string }>) {
  const perSheet = 48;
  const sheets: number[][] = [];
  for (let i = 0; i < numbers.length; i += perSheet) sheets.push(numbers.slice(i, i + perSheet));
  return (
    <>
      {sheets.map((sheet) => (
        <article key={sheet[0]} className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-black">
          <div className="grid grid-cols-4 gap-2">
            {sheet.map((n) => (
              <div key={n} className="border border-black px-2 py-3 text-center">
                <div className="text-[10px] text-neutral-600">{qpCode}</div>
                <div className="font-mono text-[20px] font-bold tracking-wider">{n}</div>
              </div>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}

/** The book reference: the covers of a numbered paper with their dummy number ranges. No student is named. */
export function BookReference({
  setup,
  qpCode,
  subject,
  bookRefNo,
  numbers,
  coverSize,
}: Readonly<{ setup: DummySetup; qpCode: string; subject: string; bookRefNo: string; numbers: number[]; coverSize: number }>) {
  const { institution: inst } = setup;
  const cell = 'border border-black px-2 py-1';
  const covers = coverRanges(numbers, coverSize);
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[12px] leading-snug text-black">
      <header className="border-b-2 border-black pb-2 text-center">
        <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
        {inst.address && <p>{inst.address}</p>}
      </header>
      <h2 className="my-3 text-center text-[14px] font-bold uppercase">Book reference · confidential</h2>
      <p className="text-center">{setup.examName}</p>
      <p className="mt-2">Question paper: <b>{qpCode}</b> · {subject}</p>
      <p>B.R.No.: <b>{bookRefNo || '—'}</b> · Answer scripts: <b>{numbers.length}</b> · Scripts per cover: <b>{coverSize}</b></p>
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">
            {['Cover', 'From', 'To', 'Scripts'].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {covers.map((c) => (
            <tr key={c.cover}>
              <td className={cell}>{c.cover}</td>
              <td className={`${cell} font-mono`}>{c.fromNo}</td>
              <td className={`${cell} font-mono`}>{c.toNo}</td>
              <td className={cell}>{c.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </article>
  );
}
