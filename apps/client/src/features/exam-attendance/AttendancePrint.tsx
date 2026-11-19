import { sessionLabel, type AttendancePaper, type AttendanceStudent, type DummySetup } from '@ems/shared';
import { Barcode } from '../exam-applications/Barcode';

const dmy = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');
const cell = 'border border-black px-2 py-0.5';

function Header({ setup, title, paper, hallName }: Readonly<{ setup: DummySetup; title: string; paper: AttendancePaper; hallName: string }>) {
  const { institution: inst } = setup;
  return (
    <>
      <header className="border-b-2 border-black pb-2 text-center">
        <h1 className="text-[15px] font-bold uppercase">{inst.name || 'Name of the institution'}</h1>
        {inst.address && <p>{inst.address}</p>}
      </header>
      <h2 className="my-3 text-center text-[14px] font-bold uppercase">{title}</h2>
      <p className="text-center">{setup.examName}</p>
      <p className="mt-2">
        Question paper: <b>{paper.qpCode}</b> · {paper.subjectName}
        {paper.examDate ? ` · ${dmy(paper.examDate)}` : ''}
        {paper.session ? ` ${sessionLabel(paper.session)}` : ''}
        {hallName ? ` · Hall: ${hallName}` : ''}
      </p>
    </>
  );
}

/** The attendance report (every student, present or absent) or the list of absentees, laid out for A4. */
export function AttendanceReport({
  setup,
  paper,
  students,
  absenteesOnly,
  hallName = '',
}: Readonly<{ setup: DummySetup; paper: AttendancePaper; students: AttendanceStudent[]; absenteesOnly: boolean; hallName?: string }>) {
  const absent = students.filter((s) => !s.present);
  const rows = absenteesOnly ? absent : students;
  const seats = students.some((s) => s.hallName !== '');
  return (
    <article className="application-sheet mx-auto box-border w-[190mm] bg-white p-[6mm] text-[12px] leading-snug text-black">
      <Header setup={setup} title={absenteesOnly ? 'Absentees' : 'Attendance report'} paper={paper} hallName={hallName} />
      <p>
        Registered: <b>{students.length}</b> · Present: <b>{students.length - absent.length}</b> · Absent: <b>{absent.length}</b>
      </p>
      <table className="mt-3 w-full border-collapse">
        <thead>
          <tr className="bg-neutral-200 text-left">
            {[...(absenteesOnly ? ['S.No', 'Register No.', 'Name of the student'] : ['S.No', 'Register No.', 'Name of the student', 'Attendance']), ...(seats ? ['Hall', 'Seat'] : [])].map((h) => <th key={h} className={cell}>{h}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((s, i) => (
            <tr key={s.studentId}>
              <td className={cell}>{i + 1}</td>
              <td className={`${cell} font-mono`}>{s.registerNo}</td>
              <td className={cell}>{s.name}</td>
              {!absenteesOnly && <td className={cell}>{s.present ? 'Present' : 'Absent'}</td>}
              {seats && <td className={cell}>{s.hallName}</td>}
              {seats && <td className={cell}>{s.seatNo ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-12 grid grid-cols-2 gap-4 text-center">
        <div className="border-t border-black pt-0.5">Hall superintendent</div>
        <div className="border-t border-black pt-0.5">Chief superintendent</div>
      </div>
    </article>
  );
}

/** Barcode labels for the answer booklet covers of the students who appeared. */
export function BarcodeLabels({ paper, students }: Readonly<{ paper: AttendancePaper; students: AttendanceStudent[] }>) {
  const perSheet = 24;
  const sheets: AttendanceStudent[][] = [];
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
                <div>{paper.qpCode} · {paper.subjectCode}</div>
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
