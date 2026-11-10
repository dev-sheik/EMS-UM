import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  STAFF_IMPORT_REQUIRED,
  emptyStaff,
  staffCreateSchema,
  type EntryMode,
  type StaffCategory,
  type StaffImportResult,
  type StaffImportRowResult,
  type StaffInput,
  type StaffStatus,
} from '@ems/shared';
import { cellText, norm, toIsoDate } from '../common/import-helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fieldsData } from './staff.service.js';

/* ---------- column names ---------- */

type Field =
  | 'code' | 'name' | 'category' | 'gender' | 'dateOfBirth' | 'dateOfRetirement' | 'qualification' | 'designation'
  | 'yearsOfExperience' | 'department' | 'board' | 'institution' | 'location' | 'fare' | 'distanceKm'
  | 'collegeAddress' | 'collegePin' | 'collegePhone' | 'collegeEmail'
  | 'residentialAddress' | 'residentialPin' | 'residentialPhone' | 'residentialEmail' | 'preferredContact'
  | 'valuationUg' | 'valuationPg' | 'practicalUg' | 'practicalPg' | 'qpSettingUg' | 'qpSettingPg' | 'vivaUg' | 'vivaPg'
  | 'bankAccountNumber' | 'bankAccountName' | 'bankName' | 'bankBranch' | 'ifscCode'
  | 'loginId' | 'status' | 'internalMarkEntryMode' | 'attendanceEntryMode';

/** Colleges name these columns differently; each spelling is the same field underneath. */
const ALIASES: Record<Field, string[]> = {
  code: ['staffcode', 'code', 'empcode', 'employeecode', 'employeeid', 'empid', 'staffid', 'facultyid'],
  name: ['name', 'staffname', 'facultyname', 'employeename', 'nameofthestaff'],
  category: ['category', 'stafftype', 'type', 'staffcategory'],
  gender: ['gender', 'sex'],
  dateOfBirth: ['dob', 'dateofbirth', 'birthdate'],
  dateOfRetirement: ['dor', 'dateofretirement', 'retirementdate', 'retirementon'],
  qualification: ['qualification', 'qualifications'],
  designation: ['designation', 'post', 'rank'],
  yearsOfExperience: ['experience', 'yearsofexperience', 'yearsofexp', 'exp', 'experienceyears'],
  department: ['department', 'dept'],
  board: ['board'],
  institution: ['institution', 'college', 'organisation', 'organization', 'institutionname'],
  location: ['location', 'place', 'city'],
  fare: ['fare', 'travelfare', 'travelallowance'],
  distanceKm: ['distance', 'distancekm', 'distanceinkm', 'km'],
  collegeAddress: ['collegeaddress', 'officeaddress', 'institutionaddress'],
  collegePin: ['collegepin', 'collegepincode', 'officepin'],
  collegePhone: ['collegephone', 'officephone', 'collegemobile', 'collegecontactno'],
  collegeEmail: ['collegeemail', 'officeemail', 'email', 'emailid'],
  residentialAddress: ['residentialaddress', 'homeaddress', 'address', 'residenceaddress'],
  residentialPin: ['residentialpin', 'residentialpincode', 'homepin', 'pin', 'pincode'],
  residentialPhone: ['residentialphone', 'homephone', 'mobile', 'mobileno', 'phone', 'phoneno', 'contactno'],
  residentialEmail: ['residentialemail', 'homeemail', 'personalemail'],
  preferredContact: ['preferredcontact', 'contactpreference', 'preferredaddress'],
  valuationUg: ['valuationug', 'ugvaluation'],
  valuationPg: ['valuationpg', 'pgvaluation'],
  practicalUg: ['practicalug', 'ugpractical'],
  practicalPg: ['practicalpg', 'pgpractical'],
  qpSettingUg: ['qpsettingug', 'qpug', 'questionpapersettingug', 'ugqpsetting'],
  qpSettingPg: ['qpsettingpg', 'qppg', 'questionpapersettingpg', 'pgqpsetting'],
  vivaUg: ['vivaug', 'ugviva'],
  vivaPg: ['vivapg', 'pgviva'],
  bankAccountNumber: ['accountnumber', 'bankaccountnumber', 'accountno', 'bankaccountno'],
  bankAccountName: ['accountname', 'bankaccountname', 'accountholder', 'accountholdername'],
  bankName: ['bankname', 'bank'],
  bankBranch: ['bankbranch', 'branch', 'branchname'],
  ifscCode: ['ifsc', 'ifsccode'],
  loginId: ['loginid', 'login', 'username', 'userid', 'userlogin'],
  status: ['status', 'staffstatus'],
  internalMarkEntryMode: ['internalmarkentrymode', 'internalmarkentry', 'internalmarkmode'],
  attendanceEntryMode: ['attendanceentrymode', 'attendanceentry', 'attendancemode'],
};

const INDEX = new Map<string, Field>();
for (const [field, names] of Object.entries(ALIASES) as [Field, string[]][]) for (const n of names) INDEX.set(n, field);

/* ---------- values ---------- */

const CATEGORY: Record<string, StaffCategory> = { '': 'INTERNAL', internal: 'INTERNAL', i: 'INTERNAL', '0': 'INTERNAL', external: 'EXTERNAL', e: 'EXTERNAL', '1': 'EXTERNAL' };
const STATUS: Record<string, StaffStatus> = { '': 'ACTIVE', active: 'ACTIVE', a: 'ACTIVE', relieved: 'RELIEVED', relieve: 'RELIEVED', resigned: 'RELIEVED', retired: 'RETIRED', retire: 'RETIRED' };
const ENTRY: Record<string, EntryMode> = { '': 'STRICT', strict: 'STRICT', strictmode: 'STRICT', s: 'STRICT', legacy: 'LEGACY', legacymode: 'LEGACY', l: 'LEGACY' };
const GENDER: Record<string, 'MALE' | 'FEMALE'> = { m: 'MALE', male: 'MALE', f: 'FEMALE', female: 'FEMALE' };
const CONTACT: Record<string, 'COLLEGE' | 'RESIDENTIAL'> = { '': 'COLLEGE', college: 'COLLEGE', office: 'COLLEGE', c: 'COLLEGE', residential: 'RESIDENTIAL', home: 'RESIDENTIAL', residence: 'RESIDENTIAL', r: 'RESIDENTIAL' };
const YES = new Set(['1', 'y', 'yes', 'true', 'x', 't']);
const NO = new Set(['', '0', 'n', 'no', 'false', 'f', '-']);

const key = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

/* ---------- the service ---------- */

interface Parsed {
  row: number;
  result: StaffImportRowResult;
  input: StaffInput | null;
  newDepartment: string | null;
  newBoard: string | null;
}

@Injectable()
export class StaffImportService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the workbook, checks every row and, unless dryRun, saves them together. By default nothing is saved when any row
   * has an error; with skipInvalid the correct rows are saved and the others are left out.
   */
  async run(file: Buffer, dryRun: boolean, actorId: number, skipInvalid = false): Promise<StaffImportResult> {
    const workbook = new ExcelJS.Workbook();
    try {
      await workbook.xlsx.load(file as unknown as ArrayBuffer);
    } catch {
      throw new BadRequestException('That file could not be read. Upload an Excel workbook (.xlsx).');
    }
    const sheet = workbook.worksheets[0];
    if (!sheet || sheet.rowCount < 2) throw new BadRequestException('The workbook has no rows to import.');

    const columns = new Map<Field, number>();
    const ignored: string[] = [];
    const headerRow = sheet.getRow(1);
    for (let c = 1; c <= sheet.columnCount; c++) {
      const raw = cellText(headerRow.getCell(c).value);
      if (!norm(raw)) continue;
      const field = INDEX.get(norm(raw));
      if (field && !columns.has(field)) columns.set(field, c);
      else ignored.push(raw.replace(/\s+/g, ' ').trim());
    }
    if (!columns.has('name')) {
      throw new BadRequestException(`The first row must hold the column names. Missing: Name. Required columns: ${STAFF_IMPORT_REQUIRED.join(', ')}.`);
    }

    const [departments, boards] = await Promise.all([this.prisma.department.findMany(), this.prisma.board.findMany()]);
    const lookups = {
      departments: new Map(departments.map((d) => [d.name.toLowerCase(), d.id])),
      boards: new Map(boards.map((b) => [b.name.toLowerCase(), b.id])),
    };

    const used = [...columns.values()];
    const parsed: Parsed[] = [];
    for (let r = 2; r <= sheet.rowCount; r++) {
      const row = sheet.getRow(r);
      if (!used.some((c) => cellText(row.getCell(c).value) !== '')) continue;
      parsed.push(this.parseRow(r, row, columns, lookups));
    }
    if (parsed.length === 0) throw new BadRequestException('The workbook has no rows to import.');

    await this.markDuplicates(parsed);

    const rows = parsed.map((p) => p.result);
    const valid = rows.filter((r) => r.errors.length === 0).length;
    const base = { dryRun, total: rows.length, valid, ignoredColumns: ignored, rows };
    if (dryRun || valid === 0 || (valid !== rows.length && !skipInvalid)) return { ...base, imported: 0 };

    await this.save(
      parsed.filter((p) => p.input),
      actorId,
    );
    return { ...base, imported: valid };
  }

  /* ---------- one row ---------- */

  private parseRow(
    rowNo: number,
    row: ExcelJS.Row,
    columns: Map<Field, number>,
    lookups: { departments: Map<string, number>; boards: Map<string, number> },
  ): Parsed {
    const errors: string[] = [];
    const notes: string[] = [];
    const cell = (f: Field) => {
      const c = columns.get(f);
      return c === undefined ? null : row.getCell(c).value;
    };
    const get = (f: Field) => cellText(cell(f) ?? null).replace(/\s+/g, ' ').trim();
    const result: StaffImportRowResult = { row: rowNo, code: get('code') || get('loginId'), name: get('name'), target: '', errors, notes };
    const fail = (m: string) => errors.push(m);

    const number = (f: Field, label: string): number | null => {
      const text = get(f);
      if (text === '') return null;
      const n = Number(text);
      if (!Number.isFinite(n)) {
        fail(`${label}: "${text}" is not a number.`);
        return null;
      }
      return n;
    };
    const date = (f: Field, label: string): string => {
      const text = get(f);
      if (text === '') return '';
      const iso = toIsoDate(cell(f) ?? null, text);
      if (iso === null) {
        fail(`${label}: "${text}" is not a date. Use DD-MM-YYYY.`);
        return '';
      }
      const year = Number(iso.slice(0, 4));
      if (year < 1900 || year > 2100) fail(`${label}: ${iso} does not look right.`);
      return iso;
    };
    const choice = <T extends string>(f: Field, label: string, map: Record<string, T>, hint: string): T | null => {
      const text = get(f);
      const found = map[key(text)];
      if (found === undefined) {
        fail(`${label}: "${text}" is not recognised. Use ${hint}.`);
        return null;
      }
      return found;
    };
    const flag = (f: Field, label: string): boolean => {
      const text = key(get(f));
      if (YES.has(text)) return true;
      if (NO.has(text)) return false;
      fail(`${label}: "${get(f)}" must be Yes or No (1 or 0).`);
      return false;
    };

    const input = emptyStaff();
    input.name = get('name');
    input.code = get('code');
    input.qualification = get('qualification');
    input.designation = get('designation');
    input.institution = get('institution');
    input.location = get('location');
    input.collegeAddress = get('collegeAddress');
    input.collegePin = get('collegePin').replace(/^(\d{3})\s(\d{3})$/, '$1$2');
    input.collegePhone = get('collegePhone');
    input.collegeEmail = get('collegeEmail').replace(/\s+/g, '');
    input.residentialAddress = get('residentialAddress');
    input.residentialPin = get('residentialPin').replace(/^(\d{3})\s(\d{3})$/, '$1$2');
    input.residentialPhone = get('residentialPhone');
    input.residentialEmail = get('residentialEmail').replace(/\s+/g, '');
    input.bankAccountNumber = get('bankAccountNumber');
    input.bankAccountName = get('bankAccountName');
    input.bankName = get('bankName');
    input.bankBranch = get('bankBranch');
    input.ifscCode = get('ifscCode').toUpperCase();
    input.loginId = get('loginId');
    input.dateOfBirth = date('dateOfBirth', 'DOB');
    input.dateOfRetirement = date('dateOfRetirement', 'Date of retirement');
    input.yearsOfExperience = number('yearsOfExperience', 'Experience');
    input.fare = number('fare', 'Fare');
    const km = number('distanceKm', 'Distance');
    input.distanceKm = km === null ? null : Number.isInteger(km) ? km : Math.round(km);

    input.category = choice('category', 'Category', CATEGORY, 'Internal or External') ?? 'INTERNAL';
    input.status = choice('status', 'Status', STATUS, 'Active, Relieved or Retired') ?? 'ACTIVE';
    input.internalMarkEntryMode = choice('internalMarkEntryMode', 'Internal mark entry mode', ENTRY, 'Strict or Legacy') ?? 'STRICT';
    input.attendanceEntryMode = choice('attendanceEntryMode', 'Attendance entry mode', ENTRY, 'Strict or Legacy') ?? 'STRICT';
    input.preferredContact = choice('preferredContact', 'Preferred contact', CONTACT, 'College or Residential') ?? 'COLLEGE';
    const genderText = get('gender');
    input.gender = genderText === '' ? null : choice('gender', 'Gender', GENDER, 'M or F');

    input.valuationUg = flag('valuationUg', 'Valuation UG');
    input.valuationPg = flag('valuationPg', 'Valuation PG');
    input.practicalUg = flag('practicalUg', 'Practical UG');
    input.practicalPg = flag('practicalPg', 'Practical PG');
    input.qpSettingUg = flag('qpSettingUg', 'QP setting UG');
    input.qpSettingPg = flag('qpSettingPg', 'QP setting PG');
    input.vivaUg = flag('vivaUg', 'Viva UG');
    input.vivaPg = flag('vivaPg', 'Viva PG');

    // Department and board by name; a new name is added to the list when the import is saved.
    let newDepartment: string | null = null;
    let newBoard: string | null = null;
    const department = get('department');
    if (department) {
      const id = lookups.departments.get(department.toLowerCase());
      if (id === undefined) {
        newDepartment = department;
        notes.push(`Department "${department}" will be added to the list.`);
      } else input.departmentId = id;
    }
    const board = get('board');
    if (board) {
      const id = lookups.boards.get(board.toLowerCase());
      if (id === undefined) {
        newBoard = board;
        notes.push(`Board "${board}" will be added to the list.`);
      } else input.boardId = id;
    }

    result.target = [input.category === 'INTERNAL' ? 'Internal' : 'External', department || board || input.institution].filter(Boolean).join(' · ');

    let parsed: StaffInput | null = null;
    if (errors.length === 0) {
      const check = staffCreateSchema.safeParse(input);
      if (check.success) parsed = check.data;
      else for (const issue of check.error.issues) fail(issue.message);
    }
    return { row: rowNo, result, input: errors.length === 0 ? parsed : null, newDepartment, newBoard };
  }

  /** A login ID or staff code used twice in the file, or already saved, is an error on the later row. */
  private async markDuplicates(parsed: Parsed[]): Promise<void> {
    const candidates = parsed.filter((p) => p.input);
    const seenLogin = new Map<string, number>();
    const seenCode = new Map<string, number>();
    for (const p of candidates) {
      const { loginId, code } = p.input!;
      if (loginId !== '') {
        const k = loginId.toLowerCase();
        const first = seenLogin.get(k);
        if (first !== undefined) p.result.errors.push(`Row ${first} already has login id ${loginId}.`);
        else seenLogin.set(k, p.row);
      }
      if (code !== '') {
        const first = seenCode.get(code.toLowerCase());
        if (first !== undefined) p.result.errors.push(`Row ${first} already has staff code ${code}.`);
        else seenCode.set(code.toLowerCase(), p.row);
      }
    }
    if (candidates.length > 0) {
      const logins = candidates.map((p) => p.input!.loginId).filter((x) => x !== '');
      const codes = candidates.map((p) => p.input!.code).filter((x) => x !== '');
      const existing = await this.prisma.staff.findMany({
        where: {
          OR: [
            ...(logins.length ? logins.map((l) => ({ loginId: { equals: l, mode: 'insensitive' as const } })) : []),
            ...(codes.length ? codes.map((c) => ({ code: { equals: c, mode: 'insensitive' as const } })) : []),
          ],
        },
        select: { loginId: true, code: true },
      });
      const haveLogin = new Set(existing.map((e) => (e.loginId ?? '').toLowerCase()).filter(Boolean));
      const haveCode = new Set(existing.map((e) => e.code.toLowerCase()).filter(Boolean));
      for (const p of candidates) {
        if (p.input!.loginId !== '' && haveLogin.has(p.input!.loginId.toLowerCase())) p.result.errors.push('This login id is already used by a saved staff member.');
        if (p.input!.code !== '' && haveCode.has(p.input!.code.toLowerCase())) p.result.errors.push('This staff code is already used by a saved staff member.');
      }
    }
    for (const p of parsed) if (p.result.errors.length > 0) p.input = null;
  }

  private async save(parsed: Parsed[], actorId: number): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const made = { department: new Map<string, number>(), board: new Map<string, number>() };
        const resolve = async (list: 'department' | 'board', name: string) => {
          const hit = made[list].get(name.toLowerCase());
          if (hit !== undefined) return hit;
          const created = list === 'department' ? await tx.department.create({ data: { name } }) : await tx.board.create({ data: { name } });
          await tx.auditLog.create({
            data: { userId: actorId, action: `${list.toUpperCase()}_CREATED`, entity: list, entityId: String(created.id), details: { name, via: 'staff import' } },
          });
          made[list].set(name.toLowerCase(), created.id);
          return created.id;
        };
        for (const p of parsed) {
          const input = p.input!;
          if (p.newDepartment) input.departmentId = await resolve('department', p.newDepartment);
          if (p.newBoard) input.boardId = await resolve('board', p.newBoard);
          await tx.staff.create({ data: fieldsData(input) });
        }
        // Only the count is logged: contact and bank details stay out of the audit trail.
        await tx.auditLog.create({ data: { userId: actorId, action: 'STAFF_IMPORTED', entity: 'staff', entityId: 'import', details: { count: parsed.length } } });
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }

  /* ---------- template ---------- */

  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Staff');
    sheet.addRow([...STAFF_COLUMNS]).font = { bold: true };
    sheet.views = [{ state: 'frozen', xSplit: 2, ySplit: 1 }];
    STAFF_COLUMNS.forEach((h, i) => {
      sheet.getColumn(i + 1).width = Math.max(12, h.length + 3);
    });
    // Dates stay dates; long numbers and codes stay text so Excel does not turn them into 9.75E+09.
    for (const col of [5, 6]) sheet.getColumn(col).numFmt = 'dd-mm-yyyy';
    for (const name of ['StaffCode', 'CollegePIN', 'CollegePhone', 'ResidentialPIN', 'ResidentialPhone', 'AccountNumber']) {
      sheet.getColumn(STAFF_COLUMNS.indexOf(name as (typeof STAFF_COLUMNS)[number]) + 1).numFmt = '@';
    }

    const help = workbook.addWorksheet('How to fill');
    const lines: [string, string][] = [
      ['Name', 'Required. Everything else is optional.'],
      ['StaffCode / LoginID', 'Each may be used once. The login id is also how Handling staff is matched when subjects are imported.'],
      ['Category', 'Internal or External. Empty means Internal.'],
      ['Gender', 'M or F.'],
      ['DOB / DateOfRetirement', 'Dates, for example 25-12-1985 (a real Excel date also works).'],
      ['Experience', 'Years, for example 12 or 7.5.'],
      ['Department / Board', 'Names. A name not in the list yet is added when the file is imported. Boards are for external staff.'],
      ['Institution / Location', 'Where an external staff member works.'],
      ['Fare / DistanceKm', 'Travel fare and distance, for external staff.'],
      ['College... / Residential...', 'Address, PIN (6 digits), phone and email for each. PreferredContact is College or Residential.'],
      ['ValuationUG ... VivaPG', 'Examination duties: Yes or No (1 or 0), separately for UG and PG.'],
      ['AccountNumber ... IFSC', 'Bank details for remuneration.'],
      ['Status', 'Active, Relieved or Retired. Empty means Active.'],
      ['InternalMarkEntryMode / AttendanceEntryMode', 'Strict or Legacy. Empty means Strict.'],
    ];
    help.addRow(['Column', 'What to enter']).font = { bold: true };
    for (const l of lines) help.addRow(l);
    help.getColumn(1).width = 44;
    help.getColumn(2).width = 110;
    help.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}

/** The column names of the template and of the export, in this order (so an export can be edited and imported again). */
export const STAFF_COLUMNS = [
  'StaffCode', 'Name', 'Category', 'Gender', 'DOB', 'DateOfRetirement', 'Qualification', 'Designation', 'Experience',
  'Department', 'Board', 'Institution', 'Location', 'Fare', 'DistanceKm',
  'CollegeAddress', 'CollegePIN', 'CollegePhone', 'CollegeEmail',
  'ResidentialAddress', 'ResidentialPIN', 'ResidentialPhone', 'ResidentialEmail', 'PreferredContact',
  'ValuationUG', 'ValuationPG', 'PracticalUG', 'PracticalPG', 'QPSettingUG', 'QPSettingPG', 'VivaUG', 'VivaPG',
  'AccountNumber', 'AccountName', 'BankName', 'BankBranch', 'IFSC',
  'LoginID', 'Status', 'InternalMarkEntryMode', 'AttendanceEntryMode',
] as const;
