import ExcelJS from 'exceljs';
import { MARK_SHEET_COLUMNS, RESULT_TEXT, type MarkEntryRow } from '@ems/shared';

/** The values of one line of the mark sheet, in the order of MARK_SHEET_COLUMNS (without S.No). */
export interface MarkSheetLine {
  dummyNo: number | null;
  registerNo: string;
  batchYear: number;
  major: string;
  qpCode: string;
  subjectCode: string;
  credits: number | null;
  ciaMax: number | null;
  ciaMin: number | null;
  ciaMark: string | number | null;
  eseMax: number | null;
  eseMin: number | null;
  oexMax: number;
  oexMark: number | null;
  valMax: number | null;
  valMark: string | number | null;
  conMax: number | null;
  conMark: number | null;
  totMax: number | null;
  totMin: number | null;
  eseMark: number | null;
  totMark: number | null;
  result: string;
  grade: string;
  gradePoint: number | null;
  semesterNo: number;
  name: string;
}

/** A screen row as a sheet line; marks that are not entered stay empty. */
export function lineOf(r: MarkEntryRow): MarkSheetLine {
  const asNumber = (t: string) => (/^\d+(\.\d+)?$/.test(t) ? Number(t) : t === '' ? null : t);
  return {
    dummyNo: r.dummyNo, registerNo: r.registerNo, batchYear: r.batchYear, major: r.major, qpCode: r.qpCode, subjectCode: r.subjectCode,
    credits: r.credits, ciaMax: r.ciaMax, ciaMin: r.ciaMin, ciaMark: asNumber(r.ciaMark), eseMax: r.eseMax, eseMin: r.eseMin,
    oexMax: r.oexMax, oexMark: r.oexMark, valMax: r.valMax, valMark: asNumber(r.valMark), conMax: r.conMax, conMark: r.conMark,
    totMax: r.totMax, totMin: r.totMin, eseMark: r.eseMark, totMark: r.totMark, result: RESULT_TEXT[r.result], grade: r.grade,
    gradePoint: r.gradePoint, semesterNo: r.semesterNo, name: r.name,
  };
}

const WIDTHS = [6, 10, 16, 7, 8, 11, 12, 6, 7, 7, 9, 7, 7, 7, 9, 7, 9, 7, 9, 7, 7, 9, 9, 7, 6, 6, 5, 30];
/** Columns the person fills in: CIA, OEX and VAL marks. */
const INPUT_COLUMNS = new Set(['CIA Mark', 'OEX Mark', 'VAL Mark']);
/** Columns the system works out; they may be left empty, and are checked when filled. */
const COMPUTED_COLUMNS = new Set(['CON Mark', 'ESE Mark', 'TOT Mark', 'RES.', 'GR.', 'G.P.']);

/** The mark sheet workbook: a "Marks" sheet in the upload's layout and a sheet of instructions. */
export async function markSheetWorkbook(lines: MarkSheetLine[], heading: string): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Marks', { views: [{ state: 'frozen', ySplit: 1, xSplit: 3 }] });
  const header = sheet.addRow([...MARK_SHEET_COLUMNS]);
  header.font = { bold: true };
  header.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
  header.height = 30;
  MARK_SHEET_COLUMNS.forEach((name, i) => {
    const cell = header.getCell(i + 1);
    const color = INPUT_COLUMNS.has(name) ? 'FFFFF2CC' : COMPUTED_COLUMNS.has(name) ? 'FFDDEBF7' : 'FFE7E6E6';
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    cell.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };
  });
  lines.forEach((l, i) => {
    const row = sheet.addRow([
      i + 1, l.dummyNo, l.registerNo, l.batchYear, l.major, l.qpCode, l.subjectCode, l.credits, l.ciaMax, l.ciaMin, l.ciaMark,
      l.eseMax, l.eseMin, l.oexMax, l.oexMark, l.valMax, l.valMark, l.conMax, l.conMark, l.totMax, l.totMin, l.eseMark,
      l.totMark, l.result, l.grade, l.gradePoint, l.semesterNo, l.name,
    ]);
    // Register numbers and codes stay text, so Excel never turns 713924106001 into 7.13924E+11.
    for (const col of [3, 5, 6, 7]) row.getCell(col).numFmt = '@';
    for (const name of INPUT_COLUMNS) row.getCell(MARK_SHEET_COLUMNS.indexOf(name as never) + 1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFFF2CC' } };
  });
  WIDTHS.forEach((w, i) => (sheet.getColumn(i + 1).width = w));

  const notes = workbook.addWorksheet('How to fill this in');
  notes.addRows([
    [heading],
    [],
    ['Column', 'What it holds'],
    ['Dummy Number', "The dummy number of the student's answer script for this paper, as given under Exam Preparation → Dummy Numbering. Required unless VAL Mark is AB."],
    ['Register Number', 'The register number of the student. The student must be in the batch and major (branch) chosen on the screen.'],
    ['Batch / Major', 'The admission batch and the branch code (or short name). Every row must be of the batch and major chosen on the screen.'],
    ['Q.P.Code / Sub.Code', "The question paper code and subject code of the paper, as in the cycle's exam timetable. The student must be registered for it on the nominal roll."],
    ['CR. … TOT Min, SEM', 'The credits, maxima, minima and semester of the subject. They are filled in for you and must not be changed: a different value means the sheet is not of this subject.'],
    ['CIA Mark', 'The internal (continuous assessment) mark, AB (absent) or AS (shortage of attendance).'],
    ['OEX Mark', 'The online exam mark, when the subject has one (OEX Max above 0). Leave empty or 0 otherwise.'],
    ['VAL Mark', 'The valuation mark of the answer script, out of VAL Max; AB when the student was absent in the end semester exam; WH when the result is withheld.'],
    ['CON Mark … G.P.', 'Worked out by the system: CON = VAL + OEX; ESE = CON converted to ESE Max and rounded to a whole mark; TOT = CIA + ESE; RES. is PASS, RA, AB or WH. You may leave them empty; when filled, they must agree with what the system works out.'],
    [],
    ['The upload saves nothing unless every row is correct. Results of a published exam cycle cannot be changed.'],
  ]);
  notes.getRow(1).font = { bold: true, size: 13 };
  notes.getRow(3).font = { bold: true };
  notes.getColumn(1).width = 22;
  notes.getColumn(2).width = 120;
  return Buffer.from(await workbook.xlsx.writeBuffer());
}
