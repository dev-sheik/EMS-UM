import { yearChoices } from '@ems/shared';

interface Props {
  id: string;
  className?: string;
  /** The regulation as stored (a year such as "2024", or blank). */
  value: string;
  onChange: (value: string) => void;
  /** Regulation years from Setup → Entity Setting, newest first. */
  regulations: readonly number[];
  /** Text of the blank choice. */
  blankLabel?: string;
}

/**
 * A regulation drop-down listing the regulations kept under Setup → Entity Setting. A value
 * saved before the list existed (or since taken out of it) is still shown, marked "not in the list", so opening a record
 * never changes it.
 */
export function RegulationSelect({ id, className, value, onChange, regulations, blankLabel = 'Select…' }: Readonly<Props>) {
  const stored = value.trim();
  const legacy = stored !== '' && !/^\d{4}$/.test(stored);
  return (
    <select id={id} className={className} value={stored} onChange={(e) => onChange(e.target.value)}>
      <option value="">{blankLabel}</option>
      {yearChoices(regulations, legacy ? null : stored).map((y) => (
        <option key={y} value={String(y)}>
          {y}
          {regulations.includes(y) ? '' : ' (not in the list)'}
        </option>
      ))}
      {legacy && <option value={stored}>{stored} (not in the list)</option>}
    </select>
  );
}
