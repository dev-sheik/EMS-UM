import { Injectable, NotFoundException } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';
import { NominalRollService } from './nominal-roll.service.js';

const SEMESTER = { ODD: 'Odd semester', EVEN: 'Even semester' } as const;
const TERM = { END_SEMESTER: 'End semester', SUPPLEMENTARY: 'Supplementary' } as const;
const SUFFIX = { REGULAR: '', ARREAR: ' (A)', IMPROVEMENT: ' (I)' } as const;

/** Exports a stored nominal roll to Excel: one row per student, with the subject codes in paper columns. */
@Injectable()
export class NominalRollExportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rolls: NominalRollService,
  ) {}

  async build(cycleId: number, batchYear: number, branchId: number): Promise<Buffer> {
    const [cycle, branch, roll] = await Promise.all([
      this.prisma.examCycle.findUnique({ where: { id: cycleId } }),
      this.prisma.programme.findUnique({ where: { id: branchId }, select: { name: true } }),
      this.rolls.load({ cycleId, batchYear, branchId }),
    ]);
    if (!cycle || !branch) throw new NotFoundException('Exam cycle or branch not found');
    if (!roll.exists) throw new NotFoundException('No nominal roll has been saved for this cycle, batch and branch yet.');

    const subjectById = new Map(roll.subjects.map((s) => [s.id, s]));
    // Each student's subjects in paper order: the ones they can be registered for first, then arrears and improvements.
    const papers = roll.students.map((st) => {
      const order = (id: number) => {
        const at = st.candidateIds.indexOf(id);
        return at === -1 ? st.candidateIds.length + id / 1e9 : at;
      };
      return [...st.subjects].sort((a, b) => order(a.subjectId) - order(b.subjectId));
    });
    const width = Math.max(1, ...papers.map((p) => p.length));

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Nominal roll');
    sheet.addRow([`Nominal roll: ${cycle.year} ${SEMESTER[cycle.semester]}, ${TERM[cycle.term]}`]).font = { bold: true, size: 13 };
    sheet.addRow([`Batch ${batchYear} · ${branch.name}`]);
    sheet.addRow([]);
    const header = sheet.addRow(['S.No', 'Reg. no.', 'Admission no.', 'Student name', 'Sem', ...Array.from({ length: width }, (_, i) => `Paper ${i + 1}`)]);
    header.font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 4, ySplit: 4 }];

    roll.students.forEach((st, i) => {
      const codes = (papers[i] ?? []).map((p) => `${subjectById.get(p.subjectId)?.code ?? p.subjectId}${SUFFIX[p.kind]}`);
      sheet.addRow([i + 1, st.registerNo, st.admissionNo, st.name, st.semesterNo, ...codes]);
    });
    sheet.addRow([]);
    sheet.addRow(['(A) arrear · (I) improvement']);
    [8, 16, 16, 34, 6].forEach((w, i) => (sheet.getColumn(i + 1).width = w));
    for (let c = 6; c < 6 + width; c++) sheet.getColumn(c).width = 14;

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
