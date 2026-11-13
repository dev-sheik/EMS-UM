import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { paperKey, type ExamSession, type ScheduleData, type ScheduleRow, type ScheduleSaveInput, type ScheduleScreen } from '@ems/shared';
import { api } from '../../lib/api';
import { errorLines } from '../../lib/errors';

/** A change to one subject's question paper code, exam date or session that has not been saved yet. */
export type RowEdit = Partial<Pick<ScheduleRow, 'qpCode' | 'examDate' | 'session'>>;

/** The two screens use the same data under different addresses (and different access). */
export type ScheduleScope = 'qp-codes' | 'exam-timetable';

const scheduleApi = (scope: ScheduleScope) => ({
  screen: async () => (await api.get<ScheduleScreen>(`/${scope}/screen`)).data,
  rows: async (cycleId: number) => (await api.get<ScheduleData>(`/${scope}`, { params: { cycleId } })).data,
  save: async (body: ScheduleSaveInput) => (await api.put<ScheduleData>(`/${scope}`, body)).data,
});

/**
 * Everything a question paper code or timetable screen needs: the cycles and branches, every subject of the chosen cycle
 * (filtering is done on the screen, so it costs no calls), the unsaved edits, and saving.
 * The first view is one call, choosing another cycle is one call, and a save is one call.
 */
export function useSchedule(scope: ScheduleScope) {
  const queryClient = useQueryClient();
  const client = useMemo(() => scheduleApi(scope), [scope]);
  const [cycleChoice, setCycleChoice] = useState<number | null>(null);
  const [edits, setEdits] = useState<Record<number, RowEdit>>({});
  const [errors, setErrors] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);

  const screen = useQuery({ queryKey: [scope, 'screen'], queryFn: client.screen });
  const startCycle = screen.data?.cycleId ?? null;
  const cycleId = cycleChoice ?? startCycle;
  const loaded = useQuery({
    queryKey: [scope, 'rows', cycleId],
    queryFn: () => client.rows(cycleId as number),
    enabled: screen.data !== undefined && cycleId !== null && cycleId !== startCycle,
  });
  const data: ScheduleData | undefined = cycleId === startCycle ? screen.data : loaded.data;

  /** The rows with unsaved edits applied. */
  const rows = useMemo(() => (data?.rows ?? []).map((r) => ({ ...r, ...edits[r.subjectId] })), [data, edits]);
  const changed = Object.keys(edits).length;
  const dirty = changed > 0;

  /**
   * Changes one subject. Subjects with the same question paper code are one paper, so a date or session set on one is
   * set on the others too, and a code typed to match an existing paper takes over that paper's date and session.
   */
  const edit = (subjectId: number, patch: RowEdit) => {
    setSaved(false);
    setEdits((current) => {
      const effective = (data?.rows ?? []).map((r) => ({ ...r, ...current[r.subjectId] }));
      const target = effective.find((r) => r.subjectId === subjectId);
      if (!target) return current;
      const next = { ...current, [subjectId]: { ...current[subjectId], ...patch } };
      const merged = { ...target, ...patch };
      const key = paperKey(merged.qpCode);
      if (key === '') return next;
      if (patch.examDate !== undefined || patch.session !== undefined) {
        for (const other of effective) {
          if (other.subjectId !== subjectId && paperKey(other.qpCode) === key) {
            next[other.subjectId] = { ...next[other.subjectId], examDate: merged.examDate, session: merged.session };
          }
        }
      } else if (patch.qpCode !== undefined) {
        const sibling = effective.find((o) => o.subjectId !== subjectId && paperKey(o.qpCode) === key && (o.examDate !== '' || o.session !== null));
        if (sibling) next[subjectId] = { ...next[subjectId], examDate: sibling.examDate, session: sibling.session };
      }
      return next;
    });
  };

  /** Applies the same change to many subjects at once (clearing codes, setting a date for the selected rows). */
  const editMany = (subjectIds: number[], patch: RowEdit) => {
    for (const id of subjectIds) edit(id, patch);
  };

  const save = useMutation({
    mutationFn: () =>
      client.save({
        cycleId: cycleId as number,
        entries: Object.keys(edits).map((id) => {
          const r = rows.find((x) => x.subjectId === Number(id)) as ScheduleRow;
          return { subjectId: r.subjectId, qpCode: r.qpCode, examDate: r.examDate, session: r.session as ExamSession | null };
        }),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData([scope, 'rows', result.cycleId], result);
      if (result.cycleId === startCycle) queryClient.setQueryData([scope, 'screen'], (old: ScheduleScreen | undefined) => (old ? { ...old, ...result } : old));
      // The other screen shows the same entries.
      void queryClient.invalidateQueries({ queryKey: [scope === 'qp-codes' ? 'exam-timetable' : 'qp-codes'] });
      setEdits({});
      setErrors([]);
      setSaved(true);
    },
    onError: (error) => setErrors(errorLines(error)),
  });

  const reset = () => {
    setEdits({});
    setErrors([]);
  };
  const chooseCycle = (id: number) => {
    setCycleChoice(id);
    setEdits({});
    setErrors([]);
    setSaved(false);
  };

  return {
    screen,
    cycles: screen.data?.cycles ?? [],
    branches: screen.data?.branches ?? [],
    cycleId,
    chooseCycle,
    data,
    loading: screen.isLoading || loaded.isFetching,
    rows,
    changed,
    dirty,
    saved,
    errors,
    saving: save.isPending,
    edit,
    editMany,
    reset,
    save: () => save.mutate(),
    setErrors,
  };
}
