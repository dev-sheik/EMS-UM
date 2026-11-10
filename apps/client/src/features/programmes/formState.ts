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
  config: LevelConfig;
}

export const emptyForm = (): ProgrammeForm => ({ code: '', name: '', shortName: '', config: emptyLevelConfig() });

export const fromDetail = (d: ProgrammeDetail): ProgrammeForm => ({
  code: d.code,
  name: d.name,
  shortName: d.shortName,
  config: d.config,
});

export const toPayload = (form: ProgrammeForm) => ({
  code: form.code.trim(),
  name: form.name.trim(),
  shortName: form.shortName.trim(),
  config: form.config,
});
