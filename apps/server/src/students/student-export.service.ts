import { Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import { PrismaService } from '../prisma/prisma.service.js';

const QUOTA: Record<string, string> = { MANAGEMENT: 'M', GOVERNMENT_MERIT: 'G', SPORTS: 'S', SEVEN_POINT_FIVE: '7.5', OTHERS: 'O' };
const MODE: Record<string, string> = { REGULAR: 'O', REJOIN: 'R', TRANSFER: 'T', LATERAL: 'L', TRANSFER_CUM_REJOIN: 'TR' };

/**
 * Exports students to an Excel workbook in the same columns the import reads, so a file can be edited and imported again.
 * It carries parent contact and identification numbers, so only users with Full access to Students may call it.
 */
@Injectable()
export class StudentExportService {
  constructor(private readonly prisma: PrismaService) {}

  /** Students admitted in one academic year, for one branch or (without branchId) for every branch. */
  async build(year: number | undefined, branchId: number | undefined): Promise<Buffer> {
    const rows = await this.prisma.student.findMany({
      where: { ...(year === undefined ? {} : { academicYear: year }), ...(branchId === undefined ? {} : { branchId }) },
      orderBy: [{ academicYear: 'asc' }, { branch: { code: 'asc' } }, { admissionNo: 'asc' }],
      include: { branch: { select: { code: true } }, partISelected: { select: { name: true } } },
    });

    const headers = [
      'Admission no', 'Year', 'Major', 'Section', 'Name', 'Initial', 'DOB', 'DOJ', 'Gender', 'BloodGroup', 'Nationality',
      'Religion', 'Community', 'Caste', 'BoardingStatus', 'ParentName', 'ParentRelation', 'DoorNoStreet', 'TownTaluk',
      'CityDistrict', 'State', 'Country', 'EmailId', 'PinNo', 'PhoneNo', 'RegisterNo', 'RollNo', 'PartIKey',
      'ModeOfAdmission', 'AdmittedSemester', 'Medium', 'AdmissionQuota', 'AadhaarNumber', 'NameInTamil', 'RegulationYear',
    ];
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Students');
    sheet.addRow(headers).font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 5, ySplit: 1 }];
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };

    for (const s of rows) {
      sheet.addRow([
        s.admissionNo,
        s.academicYear,
        s.branch.code,
        s.section,
        s.name,
        s.initial,
        s.dateOfBirth,
        s.admissionDate,
        s.gender === 'MALE' ? 'M' : s.gender === 'FEMALE' ? 'F' : '',
        s.bloodGroup,
        s.nationality,
        s.religion,
        s.community,
        s.caste,
        s.boardingStatus === 'HOSTELLER' ? 'HOSTELLER' : s.boardingStatus === 'DAY_SCHOLAR' ? 'DAY SCHOLAR' : '',
        s.guardianName,
        s.guardianRelation,
        s.doorNoStreet,
        s.townTaluk,
        s.cityDistrict,
        s.state,
        s.country,
        s.email,
        s.pinCode,
        s.phone,
        s.registerNo ?? '',
        s.rollNo,
        s.partISelected?.name ?? '',
        MODE[s.admissionMode] ?? '',
        s.semesterAdmitted,
        s.hscMedium === 'TAMIL' ? 0 : s.hscMedium === 'OTHER' ? 1 : '',
        s.admissionQuota ? (QUOTA[s.admissionQuota] ?? '') : '',
        s.aadhaarNo,
        s.nameInTamil,
        s.regulation,
      ]);
    }
    headers.forEach((h, i) => {
      sheet.getColumn(i + 1).width = h === 'Name' || h === 'EmailId' || h === 'DoorNoStreet' ? 30 : Math.max(12, h.length + 3);
    });
    for (const col of [7, 8]) sheet.getColumn(col).numFmt = 'dd-mm-yyyy';
    // Long numbers and codes stay text so Excel does not turn them into 9.75E+09 or drop leading zeros.
    for (const col of [1, 24, 25, 26, 27, 33]) sheet.getColumn(col).numFmt = '@';
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
