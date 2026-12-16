import type { BranchOption, SubjectRecord } from '@ems/shared';

interface Props {
  years: number[];
  year: number;
  onYear: (year: number) => void;
  branches: BranchOption[];
  branchId: number | null;
  onBranch: (id: number) => void;
  semester: number | null;
  onSemester: (semester: number | null) => void;
  semesterChoices: number[];
  subjects: SubjectRecord[];
  selectedId: number | null;
  loading: boolean;
  onSelect: (id: number) => void;
}

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';

function Filter({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">
        {label}
      </label>
      {children}
    </div>
  );
}

/**
 * Filters on top, then the subjects of the chosen year and branch as a table. With "All" semesters the serial
 * numbers run on across semesters (subjects come ordered by semester, then serial number); with one semester
 * chosen they are the serial numbers entered for the subjects.
 */
export function SubjectList(props: Props) {
  const { subjects, semester } = props;
  const shown = semester === null ? subjects : subjects.filter((s) => s.semesterNo === semester);

  return (
    <>
      <div className="grid grid-cols-2 gap-2 border-b border-line p-2">
        <Filter label="Academic year" htmlFor="f-year">
          <select id="f-year" className={selectCls} value={props.year} onChange={(e) => props.onYear(Number(e.target.value))}>
            {props.years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </Filter>
        <Filter label="Semester" htmlFor="f-sem">
          <select
            id="f-sem"
            className={selectCls}
            value={semester ?? ''}
            onChange={(e) => props.onSemester(e.target.value === '' ? null : Number(e.target.value))}
          >
            <option value="">All</option>
            {props.semesterChoices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </Filter>
        <div className="col-span-2">
          <Filter label="Programme / branch" htmlFor="f-branch">
            <select
              id="f-branch"
              className={selectCls}
              value={props.branchId ?? ''}
              onChange={(e) => props.onBranch(Number(e.target.value))}
            >
              {props.branches.length === 0 && <option value="">No branches yet</option>}
              {props.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.path ? `${b.name} (${b.path})` : b.name}
                </option>
              ))}
            </select>
          </Filter>
        </div>
      </div>

      {props.branches.length === 0 ? (
        <p className="p-3 text-muted">Add a branch under Setup → Programmes &amp; Branches first.</p>
      ) : (
        <div className="">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-2 py-1.5 text-right font-bold" title={semester === null ? 'Numbered on across all semesters' : 'Serial number entered for the subject'}>S.No</th>
                <th className="px-2 py-1.5 font-bold">Sem</th>
                <th className="px-2 py-1.5 font-bold">Code</th>
                <th className="px-2 py-1.5 font-bold">Title</th>
                <th className="px-2 py-1.5 text-right font-bold">Credit</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s, index) => (
                <tr
                  key={s.id}
                  aria-current={s.id === props.selectedId}
                  onClick={() => props.onSelect(s.id)}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-2 py-1.5 text-right tabular-nums">{semester === null ? index + 1 : (s.serialNo ?? '')}</td>
                  <td className="px-2 py-1.5">{s.semesterNo}</td>
                  <td className="px-2 py-1.5 font-mono text-xs">
                    <button type="button" onClick={() => props.onSelect(s.id)} className="text-left">
                      {s.code}
                    </button>
                  </td>
                  <td className="px-2 py-1.5">{s.name}</td>
                  <td className="px-2 py-1.5 text-right">{s.credits ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && (
            <p className="p-3 text-muted">
              {props.loading ? 'Loading…' : subjects.length === 0 ? 'No subjects for this year and branch yet.' : 'No subjects in this semester.'}
            </p>
          )}
        </div>
      )}
    </>
  );
}
