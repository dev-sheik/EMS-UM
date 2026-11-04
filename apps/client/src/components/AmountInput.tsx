import type { InputHTMLAttributes } from 'react';
import { useState } from 'react';

interface Props extends Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type' | 'inputMode'> {
  value: number | null;
  onChange: (value: number | null) => void;
  /** How many digits may follow the decimal point (default 2). */
  decimals?: number;
}

const allowedFor = (decimals: number) => new RegExp(String.raw`^\d*\.?\d{0,${decimals}}$`);
const parse = (text: string): number | null => (text === '' || text === '.' ? null : Number(text));

/**
 * Decimal number field (amounts, marks, CGPA, credits): only digits and one decimal point can be
 * typed or pasted, with a limited number of decimals. Unlike a plain number input it keeps a
 * half-typed value such as "8." instead of wiping the point, and ignores letters, signs and "e".
 */
export function AmountInput({ value, onChange, decimals = 2, ...rest }: Props) {
  const allowed = allowedFor(decimals);
  const [text, setText] = useState(value === null ? '' : String(value));
  // Show the typed text while it still means the same number; otherwise follow the outside value
  // (for example after Cancel or after another record is selected).
  const shown = parse(text) === value ? text : value === null ? '' : String(value);

  return (
    <input
      {...rest}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      value={shown}
      onChange={(e) => {
        const next = e.target.value;
        if (!allowed.test(next)) return;
        setText(next);
        onChange(parse(next));
      }}
    />
  );
}
