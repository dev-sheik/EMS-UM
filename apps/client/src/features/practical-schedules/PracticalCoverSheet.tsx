import { sessionLabel, type PracticalCoverSetup, type PracticalSchedule } from '@ems/shared';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

/** The cover sheet of one practical sitting, laid out for A4 and always black on white because it is made to be printed. */
export function PracticalCoverSheet({ schedule: s, setup }: Readonly<{ schedule: PracticalSchedule; setup: PracticalCoverSetup }>) {
  const { institution: inst } = setup;
  const cell = 'border border-black px-1.5 py-1 align-top';
  const label = `${cell} w-[45mm] font-semibold`;
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[12px] leading-snug text-black">
      <header className="flex items-center justify-between gap-3 border-b-2 border-black pb-2">
        <div className="w-[26mm] shrink-0">
          {inst.logoLeft && <img src={inst.logoLeft.src} alt="" style={{ width: inst.logoLeft.width, height: inst.logoLeft.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
          {inst.affiliation && <p>{inst.affiliation}</p>}
          {inst.address && <p>{inst.address}</p>}
        </div>
        <div className="flex w-[26mm] shrink-0 justify-end">
          {inst.logoRight && <img src={inst.logoRight.src} alt="" style={{ width: inst.logoRight.width, height: inst.logoRight.height }} className="max-h-[24mm] max-w-[26mm] object-contain" />}
        </div>
      </header>

      <h2 className="my-3 text-center text-[14px] font-bold uppercase">Practical examination: cover sheet</h2>
      <p className="mb-2 text-center">{setup.examName}</p>

      <table className="w-full border-collapse">
        <tbody>
          <tr><td className={label}>Course</td><td className={cell}><span className="font-mono">{s.subjectCode}</span> · {s.subjectName}</td></tr>
          <tr><td className={label}>Programme / branch</td><td className={cell}>{s.branch}</td></tr>
          {s.department && <tr><td className={label}>Department</td><td className={cell}>{s.department}</td></tr>}
          <tr><td className={label}>Batch</td><td className={cell}>{s.batchYear}{s.section ? ` · section ${s.section}` : ''}</td></tr>
          <tr><td className={label}>Date and session</td><td className={cell}>{dmy(s.examDate)} · {sessionLabel(s.session)}{s.fromTime ? ` · ${s.fromTime} to ${s.toTime}` : ''}</td></tr>
          <tr><td className={label}>Venue</td><td className={cell}>{s.venue}</td></tr>
          <tr><td className={label}>Register numbers</td><td className={cell}>{s.regFrom || '—'} to {s.regTo || '—'}</td></tr>
          <tr><td className={label}>Number of students</td><td className={cell}>{s.strength}</td></tr>
          <tr><td className={label}>Internal examiner</td><td className={cell}>{s.internalName}</td></tr>
          <tr><td className={label}>External examiner</td><td className={cell}>{s.externalName}</td></tr>
        </tbody>
      </table>

      <table className="mt-4 w-full border-collapse">
        <caption className="mb-1 text-left font-semibold">Attendance and marks summary</caption>
        <tbody>
          {['Students present', 'Students absent', 'Marks sheets enclosed', 'Answer scripts / records enclosed'].map((t) => (
            <tr key={t}><td className={label}>{t}</td><td className={`${cell} h-8`} /></tr>
          ))}
        </tbody>
      </table>

      <div className="mt-16 grid grid-cols-3 gap-4 text-center">
        <div className="border-t border-black pt-0.5">Internal examiner</div>
        <div className="border-t border-black pt-0.5">External examiner</div>
        <div className="border-t border-black pt-0.5">Chief superintendent</div>
      </div>
    </article>
  );
}
