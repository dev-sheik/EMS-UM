import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { BranchOption, MovementInput, MovementStudent, StudentNode } from '@ems/shared';
import { MasterDetail, SectionBar } from '../../components/MasterDetail';
import { api } from '../../lib/api';
import { useAccess } from '../../lib/access';
import { branchInBatch, branchesOfBatch } from '../../lib/branches';
import { splitErrors } from '../../lib/errors';
import { FieldError } from '../../components/FieldError';
import { RegulationSelect } from '../../components/RegulationSelect';
import { StudentList } from '../students/StudentList';
import { askConfirm } from '../../lib/confirm';

interface List {
  academicYear: number;
  branchId: number | null;
  students: StudentNode[];
}
interface Screen extends List {
  branches: BranchOption[];
  /** The batches from Setup → Entity Setting. */
  years: number[];
  regulations: number[];
}

const movementsApi = {
  screen: async () => (await api.get<Screen>('/transfer-rejoin/screen')).data,
  list: async (year: number, branchId: number) => (await api.get<List>('/transfer-rejoin', { params: { year, branchId } })).data,
  student: async (id: number) => (await api.get<MovementStudent>(`/transfer-rejoin/students/${id}`)).data,
  record: async (id: number, body: MovementInput) => (await api.post<MovementStudent>(`/transfer-rejoin/students/${id}`, body)).data,
};

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const displayDate = (iso: string) => iso.split('-').reverse().join('-');
/** Form fields whose validation message is shown beside them. */
const FIELD_KEYS = new Set(['movedOn', 'toAcademicYear', 'toBranchId', 'semesterNo', 'regulation', 'reference', 'remarks']);
const toNumber = (v: string): number | null => (v === '' ? null : Number(v));

const blank = (year: number): Omit<MovementInput, 'type'> => ({
  movedOn: new Date().toISOString().slice(0, 10),
  toAcademicYear: year,
  toBranchId: 0,
  semesterNo: null,
  regulation: '',
  reference: '',
  remarks: '',
});

/**
 * Transfers and rejoins. An active student can be transferred to another year or branch; a student
 * on a break or discontinued can rejoin. Each is kept as history and moves the student.
 */
export default function TransferRejoinPage() {
  const queryClient = useQueryClient();
  const { can } = useAccess();
  const canEdit = can('transfer-rejoin', 'FULL');

  const [filter, setFilter] = useState<{ year?: number; branchId?: number }>({});
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  /** Validation messages shown beside the field they belong to, by field name. */
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [done, setDone] = useState('');

  const screen = useQuery({ queryKey: ['movements', 'screen'], queryFn: movementsApi.screen });
  const year = filter.year ?? screen.data?.academicYear;
  const branches = useMemo(() => screen.data?.branches ?? [], [screen.data]);
  // Only the branches Programmes & Branches lists for the batch on screen; a branch not in it gives way to the first that is.
  const yearBranches = useMemo(() => branchesOfBatch(branches, year, screen.data?.years), [branches, year, screen.data]);
  const branchId = branchInBatch(yearBranches, filter.branchId ?? screen.data?.branchId);
  const startsHere = screen.data !== undefined && year === screen.data.academicYear && branchId === screen.data.branchId;
  const listQuery = useQuery({
    queryKey: ['movements', 'list', year, branchId],
    queryFn: () => movementsApi.list(year as number, branchId as number),
    enabled: screen.data !== undefined && !startsHere && year !== undefined && branchId !== null,
  });
  const list = startsHere ? screen.data : listQuery.data;
  const students = useMemo(() => list?.students ?? [], [list]);
  const regulations = useMemo(() => screen.data?.regulations ?? [], [screen.data]);
  // The batches from Setup → Entity Setting (the year on screen is kept so it never shows blank).
  const years = useMemo(() => {
    const all = new Set(screen.data?.years ?? []);
    if (year !== undefined) all.add(year);
    return [...all].sort((a, b) => b - a);
  }, [screen.data, year]);

  const activeId = selectedId ?? students[0]?.id ?? null;
  const studentQuery = useQuery({
    queryKey: ['movements', 'student', activeId],
    queryFn: () => movementsApi.student(activeId as number),
    enabled: activeId !== null,
  });
  const student = activeId === null ? undefined : studentQuery.data;
  const type: MovementInput['type'] = student?.status === 'ALIVE' ? 'TRANSFER' : 'REJOIN';

  const [form, setForm] = useState(() => blank(new Date().getFullYear()));
  const [loadedFor, setLoadedFor] = useState('');
  const loadKey = student ? `${student.id}:${student.academicYear}:${student.branchId}` : '';
  if (loadedFor !== loadKey) {
    setLoadedFor(loadKey);
    if (student) setForm({ ...blank(student.academicYear), toBranchId: student.branchId });
  }

  // The branches of the year the student moves to (the one already chosen is kept so the field never shows wrong).
  const targetBranches = (() => {
    const inYear = branchesOfBatch(branches, form.toAcademicYear, screen.data?.years);
    const current = branches.find((b) => b.id === form.toBranchId);
    return current && !inYear.includes(current) ? [...inYear, current] : inYear;
  })();

  const startForm = student ? { ...blank(student.academicYear), toBranchId: student.branchId, movedOn: form.movedOn } : null;
  const dirty = startForm !== null && JSON.stringify(form) !== JSON.stringify(startForm);

  const record = useMutation({
    mutationFn: () => movementsApi.record(student?.id as number, { ...form, type }),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: ['movements'] });
      void queryClient.invalidateQueries({ queryKey: ['students'] });
      setErrors([]);
      setFieldErrors({});
      setDone(`${result.name} is now in ${result.academicYear}, ${result.branch}.`);
      setSelectedId(null);
    },
    onError: (error) => {
      setDone('');
      const split = splitErrors(error, FIELD_KEYS);
      setFieldErrors(split.fields);
      setErrors(split.general);
    },
  });

  const pick = (id: number) => {
    setSelectedId(id);
    setErrors([]);
    setFieldErrors({});
    setDone('');
  };
  const changeFilter = (change: Partial<typeof filter>) => {
    setFilter({ ...filter, ...change });
    setSelectedId(null);
    setErrors([]);
    setFieldErrors({});
    setDone('');
  };
  const set = (change: Partial<typeof form>) => {
    // Editing a field clears its message.
    setFieldErrors((old) => {
      const rest = { ...old };
      for (const key of Object.keys(change)) delete rest[key];
      return rest;
    });
    setForm({ ...form, ...change });
  };

  let emptyText = 'Choose a student on the left.';
  if (screen.isError) emptyText = 'Could not load this screen.';
  else if (screen.isLoading) emptyText = 'Loading…';
  else if (branches.length === 0) emptyText = 'There are no branches yet.';
  else if (students.length === 0) emptyText = 'No students in this year and branch.';

  return (
    <MasterDetail
      storageKey="transfer-rejoin"
      listTitle="Students"
      listCount={students.length}
      list={
        <StudentList
          years={years}
          year={year ?? new Date().getFullYear()}
          onYear={(y) => changeFilter({ year: y })}
          branches={yearBranches}
          branchId={branchId}
          onBranch={(id) => changeFilter({ branchId: id })}
          students={students}
          selectedId={activeId}
          loading={screen.isLoading || listQuery.isFetching}
          onSelect={pick}
        />
      }
      detailTitle="Transfer and rejoin"
      detailStatus={done ? 'SAVED' : dirty ? 'EDITING' : ''}
    >
      {done && <div role="status" className="m-3 rounded bg-tint px-3 py-2 text-[13px] text-tint-fg">{done}</div>}
      {errors.length > 0 && (
        <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <b>That could not be done.</b>
          <ul className="mt-1 list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      {!student ? (
        <p className="p-4 text-muted">{studentQuery.isLoading ? 'Loading…' : emptyText}</p>
      ) : (
        <>
          <SectionBar aside={`${student.academicYear} · ${student.branch}`}>Student</SectionBar>
          <dl className="grid grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-x-5 gap-y-2 px-3.5 py-3 text-[13px]">
            <div><dt className="text-xs text-muted">Name</dt><dd>{student.name}</dd></div>
            <div><dt className="text-xs text-muted">Admission no.</dt><dd className="font-mono">{student.admissionNo}</dd></div>
            <div><dt className="text-xs text-muted">Register no.</dt><dd className="font-mono">{student.registerNo || '—'}</dd></div>
            <div><dt className="text-xs text-muted">Status</dt><dd>{student.status.charAt(0) + student.status.slice(1).toLowerCase()}</dd></div>
          </dl>

          {canEdit && (
            <>
              <SectionBar aside={type === 'TRANSFER' ? 'For an active student' : 'For a student on a break or discontinued'}>
                {type === 'TRANSFER' ? 'Record a transfer' : 'Record a rejoin'}
              </SectionBar>
              <div className="grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] items-end gap-x-5 gap-y-3 px-3.5 py-3">
                <div>
                  <label htmlFor="m-date" className="mb-0.5 block text-xs text-muted">Date</label>
                  <input id="m-date" type="date" className={inputCls} value={form.movedOn} onChange={(e) => set({ movedOn: e.target.value })} />
                  <FieldError message={fieldErrors.movedOn} />
                </div>
                <div>
                  <label htmlFor="m-year" className="mb-0.5 block text-xs text-muted">{type === 'TRANSFER' ? 'Moves to academic year' : 'Rejoins academic year'}</label>
                  <select
                    id="m-year"
                    className={inputCls}
                    value={form.toAcademicYear}
                    onChange={(e) => {
                      // A branch that is not in the new year gives way to the year's first.
                      const toAcademicYear = Number(e.target.value);
                      const keep = branchInBatch(branchesOfBatch(branches, toAcademicYear, screen.data?.years), form.toBranchId);
                      set({ toAcademicYear, ...(keep !== null && keep !== form.toBranchId ? { toBranchId: keep } : {}) });
                    }}
                  >
                    {years.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                  <FieldError message={fieldErrors.toAcademicYear} />
                </div>
                <div>
                  <label htmlFor="m-branch" className="mb-0.5 block text-xs text-muted">{type === 'TRANSFER' ? 'Moves to branch' : 'Rejoins branch'}</label>
                  <select id="m-branch" className={inputCls} value={form.toBranchId} onChange={(e) => set({ toBranchId: Number(e.target.value) })}>
                    {targetBranches.map((b) => (
                      <option key={b.id} value={b.id}>{b.path ? `${b.name} (${b.path})` : b.name}</option>
                    ))}
                  </select>
                  <FieldError message={fieldErrors.toBranchId} />
                </div>
                <div>
                  <label htmlFor="m-sem" className="mb-0.5 block text-xs text-muted">Semester joined</label>
                  <input id="m-sem" type="number" min={1} max={20} className={inputCls} value={form.semesterNo ?? ''} onChange={(e) => set({ semesterNo: toNumber(e.target.value) })} />
                  <FieldError message={fieldErrors.semesterNo} />
                </div>
                <div>
                  <label htmlFor="m-reg" className="mb-0.5 block text-xs text-muted">Regulation (if it changes)</label>
                  <RegulationSelect id="m-reg" className={inputCls} value={form.regulation} regulations={regulations} blankLabel="No change" onChange={(regulation) => set({ regulation })} />
                  <FieldError message={fieldErrors.regulation} />
                </div>
                <div>
                  <label htmlFor="m-ref" className="mb-0.5 block text-xs text-muted">Order / reference no.</label>
                  <input id="m-ref" className={inputCls} maxLength={80} value={form.reference} onChange={(e) => set({ reference: e.target.value })} />
                  <FieldError message={fieldErrors.reference} />
                </div>
                <div className="col-span-full">
                  <label htmlFor="m-remarks" className="mb-0.5 block text-xs text-muted">Remarks</label>
                  <textarea id="m-remarks" rows={2} className={inputCls} maxLength={500} value={form.remarks} onChange={(e) => set({ remarks: e.target.value })} />
                  <FieldError message={fieldErrors.remarks} />
                </div>
              </div>
              <div className="px-3.5 pb-3">
                <button
                  type="button"
                  disabled={record.isPending || form.toBranchId === 0}
                  onClick={() => void askConfirm(`${type === 'TRANSFER' ? 'Transfer' : 'Rejoin'} ${student.name}? This moves the student to the chosen year and branch.`).then((ok) => ok && record.mutate())}
                  className="rounded border border-brand bg-brand px-3 py-1 text-xs font-medium text-brand-fg hover:bg-brand-2 disabled:opacity-50"
                >
                  {record.isPending ? 'Saving…' : type === 'TRANSFER' ? 'Transfer student' : 'Rejoin student'}
                </button>
              </div>
            </>
          )}

          <SectionBar>History</SectionBar>
          <div className="overflow-x-auto px-3.5 py-3">
            {student.movements.length === 0 ? (
              <p className="text-[13px] text-muted">No transfers or rejoins recorded for this student.</p>
            ) : (
              <table className="w-full min-w-[560px] border-collapse text-[13px]">
                <thead>
                  <tr className="text-left text-xs text-fg">
                    <th className="px-2 py-1 font-bold">Date</th>
                    <th className="px-2 py-1 font-bold">Type</th>
                    <th className="px-2 py-1 font-bold">From</th>
                    <th className="px-2 py-1 font-bold">To</th>
                    <th className="px-2 py-1 font-bold">Sem.</th>
                    <th className="px-2 py-1 font-bold">Reference</th>
                    <th className="px-2 py-1 font-bold">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {student.movements.map((m) => (
                    <tr key={m.id} className="border-t border-line">
                      <td className="whitespace-nowrap px-2 py-1">{displayDate(m.movedOn)}</td>
                      <td className="px-2 py-1">{m.type === 'TRANSFER' ? 'Transfer' : 'Rejoin'}</td>
                      <td className="px-2 py-1">{m.fromAcademicYear} · {m.fromBranch}</td>
                      <td className="px-2 py-1">{m.toAcademicYear} · {m.toBranch}</td>
                      <td className="px-2 py-1">{m.semesterNo ?? ''}</td>
                      <td className="px-2 py-1">{m.reference}</td>
                      <td className="px-2 py-1">{m.remarks}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </MasterDetail>
  );
}
