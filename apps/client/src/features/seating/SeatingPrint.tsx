import { seatGrid, isSeatDamaged, type SeatAllotment, type SeatHall, type SeatStudent } from '@ems/shared';

export type SeatingReport = 'CHARTS' | 'REGISTER' | 'HALL_LISTS';

interface Props {
  report: SeatingReport;
  title: string;
  halls: SeatHall[];
  allotments: SeatAllotment[];
  students: Map<number, SeatStudent>;
}

const cell = 'border border-black px-1.5 py-0.5 align-top';
const natural = (a: string, b: string) => a.localeCompare(b, undefined, { numeric: true });

/** The printed seating reports, laid out for A4: hall charts, the register number to seat list, and the hall-wise lists. */
export function SeatingPrint({ report, title, halls, allotments, students }: Readonly<Props>) {
  const hallOf = new Map(halls.map((h) => [h.id, h]));
  const sheet = (key: string | number, heading: string, body: React.ReactNode) => (
    <article key={key} className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[11px] leading-snug text-black">
      <h1 className="text-center text-[14px] font-bold uppercase">{heading}</h1>
      <p className="mb-2 text-center">{title}</p>
      {body}
    </article>
  );

  if (report === 'REGISTER') {
    const rows = allotments
      .map((a) => ({ a, s: students.get(a.studentId) as SeatStudent }))
      .filter((r) => r.s)
      .sort((x, y) => natural(x.s.registerNo, y.s.registerNo));
    return sheet(
      'register',
      'Register number, hall and seat',
      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">{['Register No.', 'Name', 'Hall', 'Seat'].map((h) => <th key={h} className={cell}>{h}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map(({ a, s }) => (
            <tr key={a.studentId}>
              <td className={`${cell} font-mono`}>{s.registerNo}</td>
              <td className={cell}>{s.name}</td>
              <td className={cell}>{hallOf.get(a.hallId)?.name}</td>
              <td className={cell}>{a.seatNo}</td>
            </tr>
          ))}
        </tbody>
      </table>,
    );
  }

  return (
    <>
      {halls.map((h) => {
        const mine = allotments.filter((a) => a.hallId === h.id);
        if (mine.length === 0) return null;
        if (report === 'HALL_LISTS') {
          const rows = [...mine].sort((x, y) => x.seatNo - y.seatNo);
          return sheet(
            h.id,
            `${h.name}: students`,
            <table className="w-full border-collapse">
              <thead>
                <tr className="bg-neutral-200 text-left">{['Seat', 'Register No.', 'Name', 'Paper'].map((x) => <th key={x} className={cell}>{x}</th>)}</tr>
              </thead>
              <tbody>
                {rows.map((a) => {
                  const s = students.get(a.studentId);
                  return (
                    <tr key={a.studentId}>
                      <td className={cell}>{a.seatNo}</td>
                      <td className={`${cell} font-mono`}>{s?.registerNo}</td>
                      <td className={cell}>{s?.name}</td>
                      <td className={cell}>{a.paperKey}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>,
          );
        }
        const grid = seatGrid(h);
        const at = new Map(mine.map((a) => [`${a.row}:${a.column}`, a]));
        return sheet(
          h.id,
          `${h.name}: seating chart`,
          <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${h.columnCount}, 1fr)` }}>
            {grid.flatMap((cells, r) =>
              cells.map((n, c) => {
                if (n === null) return <div key={`${r}-${c}`} />;
                const a = at.get(`${r + 1}:${c + 1}`);
                const s = a ? students.get(a.studentId) : undefined;
                const damaged = isSeatDamaged(h.damagedSeats, r + 1, c + 1);
                return (
                  <div key={`${r}-${c}`} className={`border border-black px-0.5 py-1 text-center ${damaged ? 'bg-neutral-300' : ''}`}>
                    <div className="text-[9px] text-neutral-600">{n}</div>
                    <div className="font-mono text-[10px] font-semibold">{damaged ? 'X' : (s?.registerNo ?? '')}</div>
                  </div>
                );
              }),
            )}
          </div>,
        );
      })}
    </>
  );
}
