import type { SemesterGradeSchemeInput } from '@ems/shared';
import { api } from '../../lib/api';
import { SchemePage, type BandColumn, type SchemeRecord } from './SchemePage';

const columns: BandColumn[] = [
  { key: 'marksFrom', label: 'Marks from', kind: 'decimal' },
  { key: 'marksTo', label: 'Marks to', kind: 'decimal' },
  { key: 'classification', label: 'Classification', kind: 'text' },
  { key: 'grade', label: 'Grade', kind: 'text' },
  { key: 'gradePoint', label: 'Grade point', kind: 'decimal' },
];

const emptyBand = () => ({ marksFrom: null, marksTo: null, classification: '', grade: '', gradePoint: null });

const schemeApi = {
  list: async () => (await api.get<SchemeRecord[]>('/semester-grades')).data,
  create: async (body: unknown) => (await api.post<SchemeRecord>('/semester-grades', body as SemesterGradeSchemeInput)).data,
  update: async (id: number, body: unknown) => (await api.put<SchemeRecord>(`/semester-grades/${id}`, body as SemesterGradeSchemeInput)).data,
  remove: async (id: number) => {
    await api.delete(`/semester-grades/${id}`);
  },
};

export default function SemesterGradesPage() {
  return (
    <SchemePage
      module="semester-grades"
      title="Semester grades"
      rangeNoun="grade range"
      hint="Marks ranges must not overlap"
      api={schemeApi}
      columns={columns}
      emptyBand={emptyBand}
    />
  );
}
