import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import type { CycleRow } from '@ems/shared';
import { SectionBar } from '../../components/MasterDetail';
import { errorLines } from '../../lib/errors';
import { settingsApi } from './api';

interface Props {
  cycles: CycleRow[];
  onChange: (cycles: CycleRow[]) => void;
}

const api = settingsApi('exam');
const SEMESTER = { ODD: 'Odd', EVEN: 'Even' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';

export function CyclesPanel({ cycles, onChange }: Props) {
  const [year, setYear] = useState<number | null>(new Date().getFullYear());
  const [semester, setSemester] = useState<CycleRow['semester']>('ODD');
  const [term, setTerm] = useState<CycleRow['term']>('END_SEMESTER');
  const [name, setName] = useState('END SEMESTER');
  const [makeCurrent, setMakeCurrent] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const add = useMutation({
    mutationFn: () => api.createCycle({ year: year as number, semester, term, name, makeCurrent }),
    onSuccess: (next) => {
      onChange(next);
      setErrors([]);
      setMakeCurrent(false);
    },
    onError: (error) => setErrors(errorLines(error)),
  });
  const choose = useMutation({
    mutationFn: (id: number) => api.setCurrentCycle(id),
    onSuccess: (next) => {
      onChange(next);
      setErrors([]);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  return (
    <>
      <SectionBar aside="The current cycle is the one new exam work is recorded against">Exam cycles</SectionBar>
      {errors.length > 0 && (
        <div role="alert" className="m-3 rounded bg-bad-bg px-3 py-2 text-[13px] text-bad">
          <ul className="list-disc pl-5">
            {errors.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] border-collapse">
          <thead>
            <tr className="text-left text-xs text-fg">
              <th className="border-b border-line px-3 py-1.5 font-bold">Year</th>
              <th className="border-b border-line px-2 py-1.5 font-bold">Semester</th>
              <th className="border-b border-line px-2 py-1.5 font-bold">Term</th>
              <th className="border-b border-line px-2 py-1.5 font-bold">Name</th>
              <th className="border-b border-line px-2 py-1.5" />
            </tr>
          </thead>
          <tbody>
            {cycles.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-3 text-muted">
                  No exam cycles yet. Add the first one below; it becomes the current cycle.
                </td>
              </tr>
            )}
            {cycles.map((c) => (
              <tr key={c.id} className={c.isCurrent ? 'bg-sel' : ''}>
                <td className="border-b border-line px-3 py-1.5 font-mono">{c.year}</td>
                <td className="border-b border-line px-2 py-1.5">{SEMESTER[c.semester]}</td>
                <td className="border-b border-line px-2 py-1.5">{TERM[c.term]}</td>
                <td className="border-b border-line px-2 py-1.5">{c.name}</td>
                <td className="border-b border-line px-2 py-1.5 text-right">
                  {c.isCurrent ? (
                    <span className="rounded-full bg-ok-bg px-2 text-[11.5px] text-ok">Current</span>
                  ) : (
                    <button
                      type="button"
                      disabled={choose.isPending}
                      onClick={() => choose.mutate(c.id)}
                      className="rounded border border-line bg-surface px-2.5 py-0.5 text-xs hover:border-brand-2 disabled:opacity-50"
                    >
                      Make current
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <SectionBar>Add an exam cycle</SectionBar>
      <form
        className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] items-end gap-x-4 gap-y-3 px-3.5 py-3"
        onSubmit={(e) => {
          e.preventDefault();
          add.mutate();
        }}
      >
        <div>
          <label htmlFor="c-year" className="mb-0.5 block text-xs text-muted">Year</label>
          <input id="c-year" type="number" className={inputCls} value={year ?? ''}
            onChange={(e) => setYear(e.target.value === '' ? null : Number(e.target.value))} />
        </div>
        <div>
          <label htmlFor="c-sem" className="mb-0.5 block text-xs text-muted">Semester</label>
          <select id="c-sem" className={inputCls} value={semester} onChange={(e) => setSemester(e.target.value as CycleRow['semester'])}>
            <option value="ODD">Odd</option>
            <option value="EVEN">Even</option>
          </select>
        </div>
        <div>
          <label htmlFor="c-term" className="mb-0.5 block text-xs text-muted">Term</label>
          <select id="c-term" className={inputCls} value={term}
            onChange={(e) => {
              const next = e.target.value as CycleRow['term'];
              if (name === 'END SEMESTER' || name === 'SUPPLEMENTARY') setName(next === 'END_SEMESTER' ? 'END SEMESTER' : 'SUPPLEMENTARY');
              setTerm(next);
            }}>
            <option value="END_SEMESTER">End semester</option>
            <option value="SUPPLEMENTARY">Supplementary</option>
          </select>
        </div>
        <div>
          <label htmlFor="c-name" className="mb-0.5 block text-xs text-muted">Name</label>
          <input id="c-name" className={inputCls} value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </div>
        <label className="inline-flex items-center gap-2 pb-1.5">
          <input type="checkbox" checked={makeCurrent} onChange={(e) => setMakeCurrent(e.target.checked)} />
          Make it the current cycle
        </label>
        <div>
          <button type="submit" disabled={add.isPending}
            className="rounded border border-brand bg-brand px-4 py-1.5 font-medium text-brand-fg hover:bg-brand-2 disabled:opacity-50">
            {add.isPending ? 'Adding…' : 'Add cycle'}
          </button>
        </div>
      </form>
    </>
  );
}
