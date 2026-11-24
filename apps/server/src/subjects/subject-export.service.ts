import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { EXTERNAL_VALUATION_CHOICES, SUBJECT_COMPONENTS, type SubjectCategory } from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';

/** The numbers the course list uses for paper types (the same ones the import reads). */
const CATEGORY_CODE: Record<SubjectCategory, string> = {
  THEORY: '0',
  PRACTICAL: '1',
  INTERNSHIP: '2',
  PROJECT_VIVA: '3',
  THEORY_CUM_PRACTICAL: '5',
  EXTENSION: 'EXTENSION',
  SWAYAM: 'SWAYAM',
};

/** Exports subjects to an Excel workbook in the same columns the import reads, so a file can be edited and imported again. */
@Injectable()
export class SubjectExportService {
  constructor(private readonly prisma: PrismaService) {}

  /** Subjects of one academic year, for one branch or (without branchId) for every branch. */
  async build(year: number | undefined, branchId: number | undefined): Promise<Buffer> {
    const rows = await this.prisma.subject.findMany({
      where: { ...(year === undefined ? {} : { academicYear: year }), ...(branchId === undefined ? {} : { branchId }) },
      orderBy: [{ academicYear: 'asc' }, { branch: { code: 'asc' } }, { semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      include: {
        branch: { select: { code: true } },
        board: { select: { name: true } },
        department: { select: { name: true } },
        handlingStaff: { orderBy: { id: 'asc' }, include: { staff: { select: { loginId: true, code: true } } } },
        outcomes: { orderBy: { coNo: 'asc' } },
      },
    });

    const coCount = Math.max(7, ...rows.map((r) => r.outcomes.length));
    const hasBt = rows.some((r) => r.outcomes.some((o) => o.btLevel !== ''));
    const headers = [
      'Year', 'Major', 'SemesterNo', 'SubjectOrderNo', 'PartNo', 'PaperNo', 'Component', 'Code', 'Name', 'AliasName',
      'Department', 'Board', 'SubjectType', 'PaperType', 'InternalMaximum', 'InternalMinimum', 'ExternalMaximum',
      'ExternalMinimum', 'OnlineExamMaximum', 'TotalMaximum', 'TotalMinimum', 'LTPC', 'ValuateTo', 'Fees', 'Valuation',
      'ArrearFees', 'RegulationYear', 'ReAttemptRepeatsIn', 'IgnoreInThisSem', 'HandlingStaffs', 'PrescribedHours',
      'NumberOfExperiments',
      ...Array.from({ length: coCount }, (_, i) => `CO${i + 1}POs`),
      ...(hasBt ? Array.from({ length: coCount }, (_, i) => `CO${i + 1}BT`) : []),
    ];

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Subjects');
    sheet.addRow(headers).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

    for (const s of rows) {
      const outcome = (i: number) => s.outcomes.find((o) => o.coNo === i + 1);
      sheet.addRow([
        s.academicYear,
        s.branch.code,
        s.semesterNo,
        s.serialNo,
        s.partNo,
        s.paperNo,
        s.components.filter((c) => (SUBJECT_COMPONENTS as readonly string[]).includes(c)).join(', '),
        s.code,
        s.name,
        s.aliasName,
        s.department?.name ?? '',
        s.board?.name ?? '',
        s.subjectType === 'OPTIONAL' ? 1 : 0,
        CATEGORY_CODE[s.category],
        s.internalMax,
        s.internalMin,
        s.externalMax,
        s.externalMin,
        s.onlineExamMax,
        s.totalMax,
        s.totalMin,
        s.ltpc ?? '',
        s.externalValuationMax !== null && (EXTERNAL_VALUATION_CHOICES as readonly number[]).includes(s.externalValuationMax) ? s.externalValuationMax : 1,
        s.examFee === null ? null : s.examFee.toNumber(),
        s.valuationMode,
        s.arrearFee === null ? null : s.arrearFee.toNumber(),
        s.regulation,
        s.reattempt === 'EVERY_SEMESTER' ? 'A' : 'R',
        s.ignoreInSemester ? 1 : 0,
        s.handlingStaff.map((h) => `${h.staff.loginId ?? h.staff.code}${h.section ? `:${h.section}` : ''}`).join('; '),
        s.prescribedHours,
        s.labExperiments,
        ...Array.from({ length: coCount }, (_, i) => outcome(i)?.poMapping ?? ''),
        ...(hasBt ? Array.from({ length: coCount }, (_, i) => outcome(i)?.btLevel ?? '') : []),
      ]);
    }
    headers.forEach((h, i) => {
      sheet.getColumn(i + 1).width = h === 'Name' ? 46 : Math.max(11, h.length + 3);
    });
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
