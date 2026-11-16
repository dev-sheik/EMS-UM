import { isSeatDamaged, seatGrid, type HallUse, type SeatAllotment, type SeatHall, type SeatStudent } from '@ems/shared';

/** A soft background for a paper, picked by its position in the paper order so neighbouring papers differ. */
export const paperColor = (index: number) => `hsl(${(index * 67) % 360} 75% 86%)`;

interface Props {
  halls: SeatHall[];
  uses: HallUse[];
  allotments: SeatAllotment[];
  students: Map<number, SeatStudent>;
  paperIndex: Map<string, number>;
  /** Students whose seat changed with the last change; shown with a ring. */
  moved: Set<number>;
}

/** The generated seating, one card per hall: each seat with its number and the register number sitting there. */
export function SeatingGalley({ halls, uses, allotments, students, paperIndex, moved }: Readonly<Props>) {
  const at = new Map(allotments.map((a) => [`${a.hallId}:${a.row}:${a.column}`, a]));
  return (
    <div className="space-y-4">
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] text-muted" aria-label="Legend">
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-4 rounded-sm border border-line" style={{ background: paperColor(0) }} /> A seated student (a colour per paper)</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-4 rounded-sm border-2 border-dashed border-bad" /> Unused seat</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-4 rounded-sm bg-bad" /> Damaged seat</li>
        <li className="flex items-center gap-1.5"><span className="inline-block h-3 w-4 rounded-sm ring-2 ring-brand" /> Moved by the last change</li>
      </ul>
      {halls.map((h) => {
        const grid = seatGrid(h);
        const use = uses.find((u) => u.hallId === h.id);
        return (
          <section key={h.id} aria-label={`Hall ${h.name}`} className="rounded border border-line">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-line bg-tint px-3 py-1.5 text-[12.5px]">
              <b>{h.name}</b>
              <span className="text-muted">{h.rowCount} rows × {h.columnCount} columns · {h.numberingOrder === 'VERTICAL' ? 'vertical' : 'horizontal'} · {h.direction === 'CURVED' ? 'curved' : 'straight'}</span>
              <span className="flex-1" />
              <span>Seated {use?.used ?? 0} of {use?.capacity ?? 0} · unused {use?.unused ?? 0}</span>
            </div>
            <div className="overflow-x-auto p-2">
              <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${h.columnCount}, minmax(64px, 1fr))` }}>
                {grid.flatMap((cells, r) =>
                  cells.map((n, c) => {
                    const key = `${h.id}:${r + 1}:${c + 1}`;
                    if (n === null) return <div key={key} aria-hidden />;
                    const damaged = isSeatDamaged(h.damagedSeats, r + 1, c + 1);
                    const a = at.get(key);
                    const s = a ? students.get(a.studentId) : undefined;
                    if (damaged) {
                      return (
                        <div key={key} title={`Seat ${n}: damaged`} className="rounded bg-bad px-1 py-1 text-center text-[10px] text-white">
                          <div>{n}</div>
                          <div>damaged</div>
                        </div>
                      );
                    }
                    if (!a || !s) {
                      return (
                        <div key={key} title={`Seat ${n}: unused`} className="rounded border-2 border-dashed border-bad px-1 py-1 text-center text-[10px] text-bad">
                          <div>{n}</div>
                          <div>unused</div>
                        </div>
                      );
                    }
                    return (
                      <div
                        key={key}
                        title={`Seat ${n}: ${s.name} (${s.registerNo}) · ${a.paperKey}`}
                        className={`rounded px-1 py-1 text-center text-[10px] text-black ${moved.has(a.studentId) ? 'ring-2 ring-brand' : ''}`}
                        style={{ background: paperColor(paperIndex.get(a.paperKey) ?? 0) }}
                      >
                        <div className="text-neutral-600">{n}</div>
                        <div className="font-mono text-[10.5px] font-semibold">{s.registerNo}</div>
                      </div>
                    );
                  }),
                )}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}
