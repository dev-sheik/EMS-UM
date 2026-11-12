import type { CurrentExam } from '@ems/shared';
import { SectionBar } from '../../components/MasterDetail';

interface Props {
  exam: CurrentExam;
  onChange: (exam: CurrentExam) => void;
}

const inputCls = 'w-full rounded border border-line bg-surface px-2.5 py-1.5';
const defaultName = (term: CurrentExam['term']) => (term === 'END_SEMESTER' ? 'END SEMESTER' : 'SUPPLEMENTARY');

/** The one exam the college is working on. Each year, semester and term keeps its own history behind the scenes. */
export function CurrentExamPanel({ exam, onChange }: Props) {
  return (
    <>
      <SectionBar aside="New exam work is recorded against this exam">Current exam</SectionBar>
      <div className="grid grid-cols-[repeat(auto-fit,minmax(260px,1fr))] gap-x-5 gap-y-3 px-3.5 py-3">
        <div>
          <label htmlFor="exam-name" className="mb-0.5 block text-xs text-muted">Exam name</label>
          <input id="exam-name" className={inputCls} maxLength={60} value={exam.name}
            onChange={(e) => onChange({ ...exam, name: e.target.value })} />
        </div>
        <div>
          <label htmlFor="exam-year" className="mb-0.5 block text-xs text-muted">Current exam year</label>
          <input id="exam-year" type="number" className={inputCls} value={Number.isFinite(exam.year) ? exam.year : ''}
            onChange={(e) => onChange({ ...exam, year: e.target.value === '' ? NaN : Number(e.target.value) })} />
        </div>
        <div>
          <label htmlFor="exam-semester" className="mb-0.5 block text-xs text-muted">Semester</label>
          <select id="exam-semester" className={inputCls} value={exam.semester}
            onChange={(e) => onChange({ ...exam, semester: e.target.value as CurrentExam['semester'] })}>
            <option value="ODD">Odd semester</option>
            <option value="EVEN">Even semester</option>
          </select>
        </div>
        <div>
          <label htmlFor="exam-term" className="mb-0.5 block text-xs text-muted">Term</label>
          <select id="exam-term" className={inputCls} value={exam.term}
            onChange={(e) => {
              const term = e.target.value as CurrentExam['term'];
              // Keep the name in step with the term while it still holds one of the standard names.
              const standard = exam.name === defaultName(exam.term);
              onChange({ ...exam, term, name: standard ? defaultName(term) : exam.name });
            }}>
            <option value="END_SEMESTER">End semester</option>
            <option value="SUPPLEMENTARY">Supplementary</option>
          </select>
        </div>
      </div>
    </>
  );
}
