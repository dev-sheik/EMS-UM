import { FieldError } from './FieldError';

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  legend: string;
  options: readonly Option<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Spans the whole row of its grid. */
  wide?: boolean;
  /** Validation message, shown under the boxes. */
  error?: string;
}

/** A row of checkboxes where exactly one can be ticked (ticking another moves the tick). */
export function ChoiceBoxes<T extends string>({ legend, options, value, onChange, wide, error }: Props<T>) {
  return (
    <fieldset className={wide ? 'col-span-full' : undefined}>
      <legend className="mb-0.5 text-xs text-muted">{legend}</legend>
      <div className="flex flex-wrap gap-x-5 gap-y-1 py-1.5">
        {options.map((o) => (
          <label key={o.value} className="inline-flex items-center gap-2">
            <input type="checkbox" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      <FieldError message={error} />
    </fieldset>
  );
}
