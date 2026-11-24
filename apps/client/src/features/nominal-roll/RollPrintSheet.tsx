import { rollStudentFees, rollTitle, type ApplicationFees, type CycleOption, type NominalRollPrintData, type RollStudent, type RollSubject } from '@ems/shared';

const dmy = (iso: string | undefined) => (iso ? iso.split('-').reverse().join('-') : '');
const GENDER: Record<string, string> = { MALE: 'MALE', FEMALE: 'FEMALE', TRANSGENDER: 'TRANSGENDER', OTHER: 'OTHER' };

interface Props {
  print: NominalRollPrintData;
  cycle: CycleOption;
  batchYear: number;
  students: RollStudent[];
  subjectById: ReadonlyMap<number, RollSubject>;
  fees: ApplicationFees | undefined;
}

/**
 * The nominal roll as students sign it, laid out for A4 portrait: the institution heading, then one row per student with
 * their photo, name, gender and date of birth, the subjects they are registered for, how many, the fees payable and a
 * space to sign. Always black on white, whatever the screen theme. The table heading repeats on every page.
 */
export function RollPrintSheet({ print, cycle, batchYear, students, subjectById, fees }: Readonly<Props>) {
  const { institution } = print;
  const cell = 'border border-black px-1.5 py-1 align-top';
  return (
    <article className="page-nominal-roll mx-auto box-border w-[190mm] bg-white text-[10.5px] leading-snug text-black">
      <header className="flex items-center justify-between gap-3 pb-1">
        <div className="w-[24mm] shrink-0">
          {institution.logoLeft && <img src={institution.logoLeft.src} alt="" style={{ width: institution.logoLeft.width, height: institution.logoLeft.height }} className="max-h-[22mm] max-w-[24mm] object-contain" />}
        </div>
        <div className="min-w-0 flex-1 text-center">
          <h1 className="text-[15px] font-bold">{institution.name || 'Name of the institution'}</h1>
          {institution.approval && <p className="text-[10px]">{institution.approval}</p>}
          {institution.affiliation && <p className="text-[10px]">{institution.affiliation}</p>}
          {institution.accreditation && <p className="text-[10px]">{institution.accreditation}</p>}
          {institution.address && <p className="text-[10px]">{institution.address}</p>}
          <p className="mt-1 font-semibold">{rollTitle(cycle)}</p>
        </div>
        <div className="flex w-[24mm] shrink-0 justify-end">
          {institution.logoRight && <img src={institution.logoRight.src} alt="" style={{ width: institution.logoRight.width, height: institution.logoRight.height }} className="max-h-[22mm] max-w-[24mm] object-contain" />}
        </div>
      </header>

      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th colSpan={7} className={`${cell} py-1.5 text-center text-[12px] font-bold`}>
              BATCH : {batchYear} &nbsp; PROGRAMME : {print.programme.toUpperCase()}
            </th>
          </tr>
          <tr className="bg-neutral-100">
            <th className={`${cell} w-[9mm]`}>S.No</th>
            <th className={`${cell} w-[25mm]`}>Register No</th>
            <th className={`${cell} w-[52mm] text-left`}>Student Name / Gender / DOB</th>
            <th className={cell}>List of Subjects to be registered</th>
            <th className={`${cell} w-[13mm]`}>Total Subjects</th>
            <th className={`${cell} w-[15mm]`}>Fees Payable</th>
            <th className={`${cell} w-[26mm]`}>Student Signature</th>
          </tr>
        </thead>
        <tbody>
          {students.map((st, i) => {
            const fee = rollStudentFees(st, subjectById, fees);
            const photo = print.photos[st.studentId];
            return (
              <tr key={st.studentId} className="break-inside-avoid">
                <td className={`${cell} text-center`}>{i + 1}</td>
                <td className={`${cell} font-mono`}>{st.registerNo || st.admissionNo}</td>
                <td className={cell}>
                  <div className="flex gap-2">
                    <div className="grid h-[22mm] w-[17mm] shrink-0 place-items-center border border-neutral-400 text-[8px] text-neutral-500">
                      {photo ? <img src={photo} alt={`Photo of ${st.name}`} className="h-full w-full object-cover" /> : 'Photo'}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold">{st.name}</div>
                      {st.gender && <div>GENDER : {GENDER[st.gender] ?? st.gender}</div>}
                      {st.dateOfBirth && <div>D.O.B. : {dmy(st.dateOfBirth)}</div>}
                    </div>
                  </div>
                </td>
                <td className={cell}>
                  {fee.lines.flatMap((l) => l.papers).map((p) => (
                    <span key={p.subjectId} className={`mr-2 inline-block font-mono ${p.additional ? 'font-bold underline' : ''}`}>
                      {p.code}
                    </span>
                  ))}
                </td>
                <td className={`${cell} text-center`}>{fee.papers}</td>
                <td className={`${cell} text-center`}>
                  {fee.total.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                  {st.feeExempt && <div>({st.feeExempt})</div>}
                </td>
                <td className={cell} />
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[9px]">Underlined: improvement / additional course · fees include the application fee.</p>
    </article>
  );
}
