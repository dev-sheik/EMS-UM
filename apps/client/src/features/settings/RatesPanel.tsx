import type { RateRow, RateUnit } from '@ems/shared';
import { AmountInput } from '../../components/AmountInput';
import { SectionBar } from '../../components/MasterDetail';

interface Props {
  rates: RateRow[];
  onChange: (rates: RateRow[]) => void;
}

type Field = 'claimHalfDay' | 'claimFullDay' | 'claimPerUnit' | 'daLocal' | 'daOutstation';

const COLUMNS: { field: Field; label: string }[] = [
  { field: 'claimHalfDay', label: 'Claim, half day' },
  { field: 'claimFullDay', label: 'Claim, full day' },
  { field: 'claimPerUnit', label: 'Rate, per unit' },
  { field: 'daLocal', label: 'D.A., local' },
  { field: 'daOutstation', label: 'D.A., outstation' },
];

const UNIT_LABEL: Record<RateUnit, string> = {
  DAY: 'Per day',
  PER_SCRIPT: 'Per script',
  PER_BATCH: 'Per batch',
  PER_SCHEME: 'Per scheme',
  PER_PAPER: 'Per question paper',
  FIXED: 'Fixed rate',
};

/** Which amounts make sense for a duty depends on how it is paid. */
function applies(unit: RateUnit, field: Field): boolean {
  if (unit === 'DAY') return field !== 'claimPerUnit';
  if (unit === 'FIXED') return field === 'claimPerUnit';
  return field === 'claimPerUnit' || field === 'daLocal' || field === 'daOutstation';
}

export function RatesPanel({ rates, onChange }: Props) {
  const set = (dutyKey: string, field: Field, value: number | null) =>
    onChange(rates.map((r) => (r.dutyKey === dutyKey ? { ...r, [field]: value } : r)));

  return (
    <>
      <SectionBar aside="Amounts are entered by the college; nothing is pre-filled">Claims and allowances</SectionBar>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse">
          <thead>
            <tr className="text-left text-xs text-fg">
              <th className="border-b border-line px-3 py-1.5 font-bold">Duty</th>
              <th className="border-b border-line px-2 py-1.5 font-bold">Paid</th>
              {COLUMNS.map((c) => (
                <th key={c.field} className="border-b border-line px-2 py-1.5 font-bold">
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rates.map((rate) => (
              <tr key={rate.dutyKey}>
                <td className="border-b border-line px-3 py-1">{rate.label}</td>
                <td className="border-b border-line px-2 py-1 text-xs text-muted">{UNIT_LABEL[rate.unit]}</td>
                {COLUMNS.map((c) => (
                  <td key={c.field} className="border-b border-line px-2 py-1">
                    <AmountInput
                      aria-label={`${rate.label}: ${c.label}`}
                      disabled={!applies(rate.unit, c.field)}
                      value={rate[c.field] ?? null}
                      onChange={(v) => set(rate.dutyKey, c.field, v)}
                      className="w-28 rounded border border-line bg-surface px-2 py-1 disabled:bg-surface-2 disabled:opacity-40"
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
