import type { GradeSheet } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

interface Props {
  sheet: GradeSheet;
  serialNo: string;
  folioNo: string;
  /** The serial of the original when this is a duplicate; empty for an original. */
  duplicateOf: string;
  /** Shifts the printed content down and to the right, in millimetres, for pre-printed stationery. */
  topMm: number;
  leftMm: number;
}

/**
 * A student's consolidated grade sheet, laid out for A4. Always black on white because it is made to be printed. The same
 * sheet is the on-screen preview and what is sent to the printer.
 */
export function GradeSheetView({ sheet, serialNo, folioNo, duplicateOf, topMm, leftMm }: Readonly<Props>) {
  const { institution: inst, student: s } = sheet;
  const cell = 'border border-black px-1.5 py-0.5 align-top';
  const semesters = [...new Set(sheet.courses.map((c) => c.semesterNo))];
  return (
    <article
      className="application-sheet relative mx-auto box-border w-[190mm] bg-white text-[11px] leading-snug text-black"
      style={{ padding: `${6 + topMm}mm 6mm 6mm ${6 + leftMm}mm` }}
    >
      {duplicateOf && (
        <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center">
          <span className="-rotate-30 text-[80px] font-black uppercase tracking-widest text-neutral-300/60">Duplicate</span>
        </div>
      )}
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-2">
        <div className="w-[26mm] shrink-0">
          {inst.logoLeft && <img src={inst.logoLeft.src} alt="" style={{ width: inst.logoLeft.width, height: inst.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
          {inst.affiliation && <p>{inst.affiliation}</p>}
          {inst.approval && <p>{inst.approval}</p>}
          {inst.address && <p>{inst.address}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {inst.logoRight && <img src={inst.logoRight.src} alt="" style={{ width: inst.logoRight.width, height: inst.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <h2 className="my-2 text-center text-[13px] font-bold uppercase">{sheet.examTitle}{duplicateOf ? ' (duplicate)' : ''}</h2>

      <div className="flex gap-3">
        <table className="w-full flex-1 border-collapse">
          <tbody>
            <tr><td className={`${cell} w-[40mm] font-semibold`}>Name of the student</td><td className={cell}>{s.name}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Register number</td><td className={`${cell} font-mono`}>{s.registerNo}</td></tr>
            {s.umisNo && <tr><td className={`${cell} font-semibold`}>UMIS number</td><td className={`${cell} font-mono`}>{s.umisNo}</td></tr>}
            <tr><td className={`${cell} font-semibold`}>Date of birth</td><td className={cell}>{dmy(s.dateOfBirth)}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Programme and branch</td><td className={cell}>{s.branch}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Regulation</td><td className={cell}>{s.regulation}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Last appearance</td><td className={cell}>{sheet.lastAppearance}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Medium of instruction</td><td className={cell}>{sheet.medium}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Folio number</td><td className={cell}>{folioNo}</td></tr>
            <tr><td className={`${cell} font-semibold`}>Statement serial number</td><td className={`${cell} font-mono`}>{serialNo}{duplicateOf ? ` (copy of ${duplicateOf})` : ''}</td></tr>
          </tbody>
        </table>
        <div className="grid h-[40mm] w-[32mm] shrink-0 place-items-center border border-black text-[10px] text-neutral-500">
          {s.photo ? <img src={s.photo} alt={`Photo of ${s.name}`} className="h-full w-full object-cover" /> : 'Photo'}
        </div>
      </div>

      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">
            <th className={`${cell} w-[12mm]`}>Sem</th>
            <th className={`${cell} w-[26mm]`}>Course code</th>
            <th className={cell}>Course title</th>
            <th className={`${cell} w-[14mm] text-right`}>Credits (C)</th>
            <th className={`${cell} w-[16mm] text-center`}>Letter grade (LG)</th>
            <th className={`${cell} w-[16mm] text-right`}>Grade point (GP)</th>
            <th className={`${cell} w-[36mm]`}>Month &amp; year of passing</th>
          </tr>
        </thead>
        <tbody>
          {semesters.flatMap((sem) =>
            sheet.courses.filter((c) => c.semesterNo === sem).map((c, i) => (
              <tr key={`${sem}-${c.code}`}>
                <td className={cell}>{i === 0 ? sem : ''}</td>
                <td className={`${cell} font-mono`}>{c.code}</td>
                <td className={cell}>{c.title}</td>
                <td className={`${cell} text-right`}>{c.credits ?? ''}</td>
                <td className={`${cell} text-center`}>{c.grade}</td>
                <td className={`${cell} text-right`}>{c.gradePoint ?? ''}</td>
                <td className={cell}>{c.passedOn}</td>
              </tr>
            )),
          )}
        </tbody>
      </table>

      <table className="mt-3 w-[110mm] border-collapse">
        <tbody>
          <tr><td className={`${cell} font-semibold`}>Total credits earned</td><td className={`${cell} text-right`}>{sheet.totalCredits}</td></tr>
          <tr><td className={`${cell} font-semibold`}>Cumulative grade point average (CGPA)</td><td className={`${cell} text-right`}>{sheet.cgpa ?? ''}</td></tr>
          <tr><td className={`${cell} font-semibold`}>Final classification</td><td className={`${cell} text-right`}>{sheet.classification}</td></tr>
        </tbody>
      </table>

      <div className="mt-10 grid grid-cols-3 items-end gap-4 text-center">
        <div><div className="h-10" /><div className="border-t border-black pt-0.5">Prepared by</div></div>
        <div>
          <div className="flex h-10 items-end justify-center">{sheet.showPrincipalSignature && inst.principalSignature && <img src={inst.principalSignature} alt="" className="max-h-10 object-contain" />}</div>
          <div className="border-t border-black pt-0.5">Principal</div>
        </div>
        <div>
          <div className="flex h-10 items-end justify-center">{sheet.showCoeSignature && inst.coeSignature && <img src={inst.coeSignature} alt="" className="max-h-10 object-contain" />}</div>
          <div className="border-t border-black pt-0.5">Controller of Examinations</div>
        </div>
      </div>
    </article>
  );
}
