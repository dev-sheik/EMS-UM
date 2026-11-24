import {
  emptyLevelConfig,
  type LevelConfig,
  type ProgrammeDetail,
} from '@ems/shared';

/** The editable copy of a programme node. The configuration is only used for levels. */
export interface ProgrammeForm {
  code: string;
  name: string;
  shortName: string;
  /** Kept as text while typing; converted to a number on save. */
  academicYear: string;
  /** The regulation the batch follows: its own year, or an earlier one (chosen when a batch is added). */
  regulationYear: string;
  config: LevelConfig;
}

export const emptyForm = (): ProgrammeForm => ({ code: '', name: '', shortName: '', academicYear: String(new Date().getFullYear()), regulationYear: '', config: emptyLevelConfig() });

export const fromDetail = (d: ProgrammeDetail): ProgrammeForm => ({
  code: d.code,
  name: d.name,
  shortName: d.shortName,
  academicYear: String(d.year),
  regulationYear: String(d.regulationYear ?? d.year),
  config: d.config,
});

export const toPayload = (form: ProgrammeForm) => ({
  code: form.code.trim(),
  name: form.name.trim(),
  shortName: form.shortName.trim(),
  academicYear: Number(form.academicYear),
  ...(form.regulationYear ? { regulationYear: Number(form.regulationYear) } : {}),
  config: form.config,
});
