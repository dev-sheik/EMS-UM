import { Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { rollStudentFees, rollTitle, type NominalRollData } from '@ems/shared';
import { loadInstitution, loadProgrammeFees } from '../exam-applications/programme-fees.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { NominalRollService } from './nominal-roll.service.js';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const SUFFIX = { REGULAR: '', ARREAR: ' (A)', IMPROVEMENT: '' } as const;
/** Improvement / additional (optional) courses are shown in green, as on the screen. */
const GREEN: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } };
const thin: Partial<ExcelJS.Borders> = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } };

/**
 * Exports a stored nominal roll to Excel. Export #1 ("grid"): one row per student with the subject codes in paper
 * columns. Export #2 ("list"): one line per semester a student writes papers of, with the subjects, how many and the
 * fees payable, as the nominal roll is signed by the students.
 */
@Injectable()
export class NominalRollExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolls: NominalRollService,
    private readonly settings: SettingsService,
  ) {}

  async build(cycleId: number, batchYear: number, branchId: number, format: 'grid' | 'list' = 'grid'): Promise<Buffer> {
    const [cycle, branch, roll] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: cycleId } }),
      this.prisma.programme.findUnique({ where: { id: branchId }, select: { name: true } }),
      this.rolls.load({ cycleId, batchYear, branchId }),
    ]);
    if (!cycle || !branch) throw new NotFoundException('Exam cycle or branch not found');
    if (!roll.exists) throw new NotFoundException('No nominal roll has been saved for this cycle, batch and branch yet.');
    const workbook = new ExcelJS.Workbook();
    if (format === 'list') await this.list(workbook, cycle, batchYear, branchId, roll);
    else this.grid(workbook, `${cycle.year} ${SEMESTER[cycle.semester]}, ${TERM[cycle.term]}`, `Batch ${batchYear} · ${branch.name}`, roll);
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  /** Export #1: the papers in columns, then the number of subjects and the fees. */
  private grid(workbook: ExcelJS.Workbook, title: string, subtitle: string, roll: NominalRollData): void {
    const subjectById = new Map(roll.subjects.map((s) => [s.id, s]));
    const perStudent = roll.students.map((st) => rollStudentFees(st, subjectById, roll.fees));
    const width = Math.max(1, ...perStudent.map((f) => f.papers));

    const sheet = workbook.addWorksheet('Nominal roll');
    sheet.addRow([`Nominal roll: ${title}`]).font = { bold: true, size: 13 };
    sheet.addRow([subtitle]);
    sheet.addRow([]);
    const header = sheet.addRow(['S.No', 'Reg. no.', 'Admission no.', 'Student name', 'Sem', ...Array.from({ length: width }, (_, i) => `Paper ${i + 1}`), 'Total subjects', 'Fees payable']);
    header.font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 4, ySplit: 4 }];

    roll.students.forEach((st, i) => {
      const fee = perStudent[i]!;
      // The semester's own papers first, then the arrears, improvements and courses of other semesters.
      const own = fee.lines.filter((l) => l.semesterNo === st.semesterNo);
      const papers = [...own, ...fee.lines.filter((l) => l.semesterNo !== st.semesterNo)].flatMap((l) => l.papers);
      const row = sheet.addRow([
        i + 1,
        st.registerNo,
        st.admissionNo,
        st.name,
        st.semesterNo,
        ...Array.from({ length: width }, (_, c) => (papers[c] ? `${papers[c].code}${SUFFIX[papers[c].kind]}` : '')),
        fee.papers,
        st.feeExempt ? `${fee.total} (${st.feeExempt})` : fee.total,
      ]);
      papers.forEach((p, c) => {
        if (p.additional) row.getCell(6 + c).fill = GREEN;
      });
    });
    sheet.addRow([]);
    sheet.addRow(['(A) arrear · green: improvement / additional course · fees include the application fee']);
    [8, 16, 16, 34, 6].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    for (let c = 6; c < 6 + width; c++) sheet.getColumn(c).width = 14;
    sheet.getColumn(6 + width).width = 10;
    sheet.getColumn(7 + width).width = 14;
  }

  /** Export #2: the institution heading, then a line per student and semester with the subjects and the fees. */
  private async list(
    workbook: ExcelJS.Workbook,
    cycle: { year: number; semester: 'ODD' | 'EVEN'; term: 'END_SEMESTER' | 'SUPPLEMENTARY' },
    batchYear: number,
    branchId: number,
    roll: NominalRollData,
  ): Promise<void> {
    const [institution, programme] = await Promise.all([loadInstitution(this.settings), loadProgrammeFees(this.prisma, branchId, batchYear)]);
    const subjectById = new Map(roll.subjects.map((s) => [s.id, s]));
    const semesters = [...new Set(roll.students.map((s) => s.semesterNo))].sort((a, b) => a - b);

    const sheet = workbook.addWorksheet('Nominal roll', { pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    const columns = 9;
    const centred = (text: string, bold = false, size = 11) => {
      const row = sheet.addRow([text]);
      sheet.mergeCells(row.number, 1, row.number, columns);
      row.getCell(1).alignment = { horizontal: 'center' };
      row.getCell(1).font = { bold, size };
    };
    centred(institution.name || 'Name of the institution', true, 14);
    for (const line of [institution.approval, institution.affiliation, institution.accreditation].filter(Boolean)) centred(line);
    if (institution.address) centred(institution.address);
    centred(rollTitle(cycle), true, 12);

    const info = sheet.addRow([`BATCH : ${batchYear}`, '', '', `PROGRAMME : ${programme.branch}`, '', '', '', `SEMESTER : ${semesters.join(', ')}`]);
    sheet.mergeCells(info.number, 1, info.number, 3);
    sheet.mergeCells(info.number, 4, info.number, 7);
    sheet.mergeCells(info.number, 8, info.number, columns);
    info.font = { bold: true };

    const header = sheet.addRow(['S.No.', 'Register No', 'Name of the Student', 'Sem. No.', 'List of Subjects to be registered', 'Total Subjects', 'Fees Payable', 'Total (with application fee)', 'Student Signature']);
    header.font = { bold: true };
    header.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    header.eachCell((c) => (c.border = thin));
    sheet.views = [{ state: 'frozen', ySplit: header.number }];

    roll.students.forEach((st, i) => {
      const fee = rollStudentFees(st, subjectById, roll.fees);
      const lines = fee.lines.length ? fee.lines : [{ semesterNo: st.semesterNo, papers: [], amount: 0 }];
      const first = sheet.rowCount + 1;
      lines.forEach((line, n) => {
        const subjects: ExcelJS.RichText[] = line.papers.flatMap((p, k) => [
          ...(k > 0 ? [{ text: '  ' }] : []),
          { text: p.code, font: p.additional ? { color: { argb: 'FF00703C' }, bold: true } : {} },
        ]);
        const row = sheet.addRow([
          n === 0 ? i + 1 : '',
          n === 0 ? st.registerNo || st.admissionNo : '',
          n === 0 ? st.name : '',
          line.semesterNo,
          { richText: subjects },
          line.papers.length,
          line.amount,
          n === 0 ? (st.feeExempt ? `${fee.total} (${st.feeExempt})` : fee.total) : '',
          '',
        ]);
        row.alignment = { vertical: 'top', wrapText: true };
        row.eachCell({ includeEmpty: true }, (c) => (c.border = thin));
      });
      // The student's own cells span their lines, as on the signed roll.
      const last = sheet.rowCount;
      if (last > first) for (const c of [1, 2, 3, 8, 9]) sheet.mergeCells(first, c, last, c);
    });

    sheet.addRow([]);
    sheet.addRow(['Green: improvement / additional course · fees are the subjects’ own fees, else the programme fee structure']);
    [6, 16, 28, 7, 70, 9, 11, 13, 22].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
  }
}
