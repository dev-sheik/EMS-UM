import { sessionLabel, type DummySetup, type TestAttendancePaper, type TestAttendanceStudent } from '@ems/shared';
import { Barcode } from '../exam-applications/Barcode';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const cell = 'border border-black px-2 py-0.5';

/** The attendance report of one subject of an internal test, laid out for A4. */
export function TestAttendanceReport({
  setup,
  testName,
  paper,
  students,
  hallName = '',
}: Readonly<{ setup: DummySetup; testName: string; paper: TestAttendancePaper; students: TestAttendanceStudent[]; hallName?: string }>) {
  const { institution: inst } = setup;
  const absent = students.filter((s) => !s.present);
  const seats = students.some((s) => s.hallName !== '');
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[12px] leading-snug text-black">
      <header className="border-b-2 border-black pb-2 text-center">
        <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
        {inst.address && <p>{inst.address}</p>}
      </header>
      <h2 className="my-3 text-center text-[14px] font-bold uppercase">{testName}: attendance report</h2>
      <p className="text-center">{setup.examName}</p>
      <p className="mt-2">
        Subject: <b>{paper.subjectCode}</b> · {paper.subjectName} · {paper.branch} · {dmy(paper.examDate)} {paper.session ? sessionLabel(paper.session) : ''}{hallName ? ` · Hall: ${hallName}` : ''}
      </p>
      <p>
        Registered: <b>{students.length}</b> · Present: <b>{students.length - absent.length}</b> · Absent: <b>{absent.length}</b>
      </p>
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">
            {['S.No', 'Register No.', 'Name of the student', 'Attendance', ...(seats ? ['Hall', 'Seat'] : [])].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {students.map((s, i) => (
            <tr key={s.studentId}>
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} font-mono`}>{s.registerNo}</td>
              <td className={cell}>{s.name}</td>
              <td className={cell}>{s.present ? 'Present' : 'Absent'}</td>
              {seats && <td className={cell}>{s.hallName}</td>}
              {seats && <td className={cell}>{s.seatNo ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-12 grid grid-cols-2 gap-4 text-center">
        <div className="border-t border-black pt-0.5">Invigilator</div>
        <div className="border-t border-black pt-0.5">Chief superintendent</div>
      </div>
    </article>
  );
}

/** Answer booklet cover labels, with a barcode of the register number, for the students who appeared. */
export function CoverLabels({ testName, paper, students }: Readonly<{ testName: string; paper: TestAttendancePaper; students: TestAttendanceStudent[] }>) {
  const perSheet = 24;
  const sheets: TestAttendanceStudent[][] = [];
  for (let i = 0; i < students.length; i += perSheet) sheets.push(students.slice(i, i + perSheet));
  return (
    <>
      {sheets.map((sheet) => (
        <article key={sheet[0]?.studentId} className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-black">
          <div className="grid grid-cols-3 gap-2">
            {sheet.map((s) => (
              <div key={s.studentId} className="flex flex-col items-center border border-black px-2 py-2 text-center text-[10px]">
                <Barcode value={s.registerNo} />
                <div className="mt-1 font-semibold">{s.name}</div>
                <div>{testName} · {paper.subjectCode}</div>
                <div>{dmy(paper.examDate)} {paper.session ? sessionLabel(paper.session) : ''}</div>
                {s.hallName && <div>{s.hallName} · seat {s.seatNo}</div>}
              </div>
            ))}
          </div>
        </article>
      ))}
    </>
  );
}
