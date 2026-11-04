import type { FinalClassificationSchemeInput } from '@ems/shared';
import { api } from '../../lib/api';
import { SchemePage, type BandColumn, type SchemeRecord } from './SchemePage';

const columns: BandColumn[] = [
  { key: 'cgpaFrom', label: 'CGPA from', kind: 'decimal' },
  { key: 'cgpaTo', label: 'CGPA to', kind: 'decimal' },
  { key: 'grade', label: 'Grade', kind: 'text' },
  { key: 'firstAttemptClassification', label: 'Classification: first attempt', kind: 'text' },
  { key: 'arrearClassification', label: 'Classification: cleared with arrear', kind: 'text' },
  { key: 'rejoinClassification', label: 'Classification: for rejoin categories', kind: 'text' },
];

const emptyBand = () => ({
  cgpaFrom: null,
  cgpaTo: null,
  grade: '',
  firstAttemptClassification: '',
  arrearClassification: '',
  rejoinClassification: '',
});

const schemeApi = {
  list: async () => (await api.get<SchemeRecord[]>('/final-classification')).data,
  create: async (body: unknown) => (await api.post<SchemeRecord>('/final-classification', body as FinalClassificationSchemeInput)).data,
  update: async (id: number, body: unknown) => (await api.put<SchemeRecord>(`/final-classification/${id}`, body as FinalClassificationSchemeInput)).data,
  remove: async (id: number) => {
    await api.delete(`/final-classification/${id}`);
  },
};

export default function FinalClassificationPage() {
  return (
    <SchemePage
      module="final-classification"
      title="Final grades"
      rangeNoun="CGPA range"
      hint="CGPA ranges must not overlap"
      api={schemeApi}
      columns={columns}
      emptyBand={emptyBand}
    />
  );
}
