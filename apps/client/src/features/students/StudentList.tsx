import { useMemo, useState } from 'react';
import { STUDENT_STATUSES, type BranchOption, type StudentNode, type StudentStatus } from '@ems/shared';

interface Props {
  years: number[];
  year: number;
  onYear: (year: number) => void;
  branches: BranchOption[];
  branchId: number | null;
  onBranch: (id: number) => void;
  students: StudentNode[];
  selectedId: number | null;
  loading: boolean;
  onSelect: (id: number) => void;
}

const selectCls = 'w-full rounded border border-line bg-surface px-2 py-1.5';

function Filter({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-0.5 block text-xs text-muted">{label}</label>
      {children}
    </div>
  );
}

const genderLetter = (g: StudentNode['gender']) => (g === 'MALE' ? 'M' : g === 'FEMALE' ? 'F' : '');
const displayDate = (iso: string) => (iso ? iso.split('-').reverse().join('-') : '');

/** Filters on top (year, branch, status, search), then the students as a table. */
export function StudentList(props: Readonly<Props>) {
  const { students } = props;
  const [status, setStatus] = useState<StudentStatus | ''>('');
  const [search, setSearch] = useState('');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter(
      (s) =>
        (status === '' || s.status === status) &&
        (q === '' || `${s.name} ${s.admissionNo} ${s.registerNo}`.toLowerCase().includes(q)),
    );
  }, [students, status, search]);

  return (
    <>
      <div className="grid grid-cols-2 gap-2 border-b border-line p-2">
        <Filter label="Academic year" htmlFor="f-year">
          <select id="f-year" className={selectCls} value={props.year} onChange={(e) => props.onYear(Number(e.target.value))}>
            {props.years.map((y) => (
              <option key={y} value={y}>{y}</option>
            ))}
          </select>
        </Filter>
        <Filter label="Status" htmlFor="f-status">
          <select id="f-status" className={selectCls} value={status} onChange={(e) => setStatus(e.target.value as StudentStatus | '')}>
            <option value="">All</option>
            {STUDENT_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>
        </Filter>
        <div className="col-span-2">
          <Filter label="Programme / branch" htmlFor="f-branch">
            <select id="f-branch" className={selectCls} value={props.branchId ?? ''} onChange={(e) => props.onBranch(Number(e.target.value))}>
              {props.branches.length === 0 && <option value="">No branches yet</option>}
              {props.branches.map((b) => (
                <option key={b.id} value={b.id}>{b.path ? `${b.name} (${b.path})` : b.name}</option>
              ))}
            </select>
          </Filter>
        </div>
        <input
          type="search"
          aria-label="Search students by name, admission number or register number"
          placeholder="Search by name or number"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="col-span-2 rounded border border-line bg-surface-2 px-2.5 py-1.5"
        />
      </div>

      {props.branches.length === 0 ? (
        <p className="p-3 text-muted">Add a branch under Setup → Programmes &amp; Branches first.</p>
      ) : (
        <div className="max-h-[620px] overflow-auto">
          <table className="w-full border-collapse text-[13px]">
            <thead className="sticky top-0 bg-surface-2 text-left text-xs text-fg">
              <tr>
                <th className="px-2 py-1.5 font-bold">S.No</th>
                <th className="px-2 py-1.5 font-bold">Adm. no.</th>
                <th className="px-2 py-1.5 font-bold">Student name</th>
                <th className="px-2 py-1.5 font-bold">D.O.B.</th>
                <th className="px-2 py-1.5 font-bold">G</th>
                <th className="px-2 py-1.5 font-bold">Reg. no.</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((s, i) => (
                <tr
                  key={s.id}
                  aria-current={s.id === props.selectedId}
                  onClick={() => props.onSelect(s.id)}
                  className="cursor-pointer border-b border-l-[3px] border-b-line border-l-transparent hover:bg-surface-2 aria-[current=true]:border-l-accent aria-[current=true]:bg-sel"
                >
                  <td className="px-2 py-1.5">{i + 1}</td>
                  <td className="px-2 py-1.5 font-mono text-xs">{s.admissionNo}</td>
                  <td className="px-2 py-1.5">
                    <button type="button" onClick={() => props.onSelect(s.id)} className="text-left">{s.name}</button>
                    {s.status !== 'ALIVE' && <span className="ml-1.5 text-[11px] text-muted">({s.status.toLowerCase()})</span>}
                  </td>
                  <td className="whitespace-nowrap px-2 py-1.5">{displayDate(s.dateOfBirth)}</td>
                  <td className="px-2 py-1.5">{genderLetter(s.gender)}</td>
                  <td className="px-2 py-1.5 font-mono text-xs">{s.registerNo}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length === 0 && (
            <p className="p-3 text-muted">
              {props.loading ? 'Loading…' : students.length === 0 ? 'No students for this year and branch yet.' : 'Nobody matches these filters.'}
            </p>
          )}
        </div>
      )}
    </>
  );
}
