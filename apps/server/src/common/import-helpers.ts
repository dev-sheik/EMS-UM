import type ExcelJS from 'exceljs';

/**
 * Column names in a workbook vary: "CIA Maximum", "cia_max", "StudentName(Name after initial)" or a name followed by
 * a remark on the next line. Only the first line is the name, and anything after "(" or ":" is a remark.
 * What is left is lower-cased and stripped of everything but letters and digits.
 */
export const norm = (header: string): string =>
  (header.split(/[\r\n]/)[0] ?? '')
    .replace(/[(:].*$/s, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** A cell's value as plain text. Numbers keep their digits (no "2,024", no exponent for 12-digit ids). */
export function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return '';
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === 'object') {
    if ('richText' in value) return value.richText.map((r) => r.text).join('').trim();
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue);
    if ('text' in value) return String(value.text).trim();
    return '';
  }
  return String(value).trim();
}

const pad = (n: number) => String(n).padStart(2, '0');

/**
 * A date as yyyy-mm-dd. Accepts what Excel hands over (a date, or a serial number such as 39383) and what people type:
 * 25-12-2006, 25/12/2006, 25.12.2006 (day first) or 2006-12-25. Returns null when it is not a date.
 */
export function toIsoDate(cell: ExcelJS.CellValue, text: string): string | null {
  if (cell instanceof Date) return Number.isNaN(cell.getTime()) ? null : cell.toISOString().slice(0, 10);
  const typed = text.trim();
  if (typed === '') return null;
  if (/^\d{4,6}(\.\d+)?$/.test(typed)) {
    // An Excel serial day count (1900 system): day 25569 is 1970-01-01.
    const serial = Math.floor(Number(typed));
    if (serial < 1 || serial > 80_000) return null;
    return new Date(Math.round((serial - 25569) * 86_400_000)).toISOString().slice(0, 10);
  }
  let m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(typed);
  let y: number, mo: number, d: number;
  if (m) {
    d = Number(m[1]);
    mo = Number(m[2]);
    y = Number(m[3]);
  } else {
    m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(typed);
    if (!m) return null;
    y = Number(m[1]);
    mo = Number(m[2]);
    d = Number(m[3]);
  }
  const check = new Date(Date.UTC(y, mo - 1, d));
  if (check.getUTCFullYear() !== y || check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d) return null;
  return `${y}-${pad(mo)}-${pad(d)}`;
}

export interface ImportBranch {
  id: number;
  code: string;
  name: string;
  /** Where it sits, for example "Under Graduate › Engineering › Civil". */
  path: string;
}

/** Finds the one branch a "Major" value means: by code first, then by name. Returns a message when it cannot. */
export function resolveBranch(branches: ImportBranch[], value: string): { branch: ImportBranch } | { error: string } {
  const wanted = value.trim().toLowerCase();
  if (wanted === '') return { error: 'Major (the branch code) is empty.' };
  let found = branches.filter((b) => b.code.toLowerCase() === wanted);
  if (found.length === 0) found = branches.filter((b) => b.name.toLowerCase() === wanted);
  if (found.length === 0) return { error: `Major "${value}" is not a branch code. Create the branch under Programmes & Branches first.` };
  if (found.length > 1) {
    return { error: `Major "${value}" matches more than one branch (${found.map((b) => b.path).join('; ')}). Give each branch its own code.` };
  }
  return { branch: found[0]! };
}
