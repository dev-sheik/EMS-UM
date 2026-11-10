import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';
import { STAFF_COLUMNS } from './staff-import.service.js';

const yesNo = (v: boolean) => (v ? 1 : 0);

/**
 * Exports every staff member to an Excel workbook in the same columns the import reads, so a file can be edited and
 * imported again. It carries contact and bank details, so only users with Full access to Staff may call it.
 */
@Injectable()
export class StaffExportService {
  constructor(private readonly prisma: PrismaService) {}

  async build(): Promise<Buffer> {
    const rows = await this.prisma.staff.findMany({
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
      include: { department: { select: { name: true } }, board: { select: { name: true } } },
    });
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Staff');
    sheet.addRow([...STAFF_COLUMNS]).font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: STAFF_COLUMNS.length } };

    for (const s of rows) {
      sheet.addRow([
        s.code,
        s.name,
        s.category === 'EXTERNAL' ? 'External' : 'Internal',
        s.gender === 'MALE' ? 'M' : s.gender === 'FEMALE' ? 'F' : '',
        s.dateOfBirth,
        s.dateOfRetirement,
        s.qualification,
        s.designation,
        s.yearsOfExperience,
        s.department?.name ?? '',
        s.board?.name ?? '',
        s.institution,
        s.location,
        s.fare === null ? null : s.fare.toNumber(),
        s.distanceKm,
        s.collegeAddress,
        s.collegePin,
        s.collegePhone,
        s.collegeEmail,
        s.residentialAddress,
        s.residentialPin,
        s.residentialPhone,
        s.residentialEmail,
        s.preferredContact === 'RESIDENTIAL' ? 'Residential' : 'College',
        yesNo(s.valuationUg),
        yesNo(s.valuationPg),
        yesNo(s.practicalUg),
        yesNo(s.practicalPg),
        yesNo(s.qpSettingUg),
        yesNo(s.qpSettingPg),
        yesNo(s.vivaUg),
        yesNo(s.vivaPg),
        s.bankAccountNumber,
        s.bankAccountName,
        s.bankName,
        s.bankBranch,
        s.ifscCode,
        s.loginId ?? '',
        s.status === 'ACTIVE' ? 'Active' : s.status === 'RELIEVED' ? 'Relieved' : 'Retired',
        s.internalMarkEntryMode === 'LEGACY' ? 'Legacy' : 'Strict',
        s.attendanceEntryMode === 'LEGACY' ? 'Legacy' : 'Strict',
      ]);
    }
    STAFF_COLUMNS.forEach((h, i) => {
      sheet.getColumn(i + 1).width = h === 'Name' || h.endsWith('Address') || h === 'Institution' ? 30 : Math.max(12, h.length + 3);
    });
    for (const col of [5, 6]) sheet.getColumn(col).numFmt = 'dd-mm-yyyy';
    for (const name of ['StaffCode', 'CollegePIN', 'CollegePhone', 'ResidentialPIN', 'ResidentialPhone', 'AccountNumber']) {
      sheet.getColumn(STAFF_COLUMNS.indexOf(name as (typeof STAFF_COLUMNS)[number]) + 1).numFmt = '@';
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
