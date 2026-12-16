import { BadRequestException, Injectable } from '@nestjs/common';
import ExcelJS from 'exceljs';
import {
  BLOOD_GROUPS,
  STUDENT_IMPORT_REQUIRED,
  dateOfBirthError,
  emptyStudent,
  studentCreateSchema,
  type AdmissionMode,
  type AdmissionQuota,
  type BoardingStatus,
  type HscMedium,
  type StudentCreateInput,
  type StudentImportResult,
  type StudentImportRowResult,
} from '@ems/shared';
import { cellText, norm, resolveBranch, toIsoDate, type ImportBranch } from '../common/import-helpers.js';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { canonicalBranches } from '../lookups/branches.js';
import { fieldsData } from './students.service.js';

/* ---------- column names ---------- */

type Field =
  | 'admissionNo' | 'year' | 'major' | 'section' | 'name' | 'initial' | 'dateOfBirth' | 'admissionDate' | 'gender'
  | 'bloodGroup' | 'nationality' | 'religion' | 'community' | 'caste' | 'boardingStatus' | 'guardianName'
  | 'guardianRelation' | 'doorNoStreet' | 'townTaluk' | 'cityDistrict' | 'state' | 'country' | 'email' | 'pinCode'
  | 'phone' | 'registerNo' | 'rollNo' | 'partI' | 'admissionMode' | 'semesterAdmitted' | 'hscMedium' | 'admissionQuota'
  | 'aadhaarNo' | 'nameInTamil' | 'nameInUnicode' | 'nameInAadhaar' | 'regulation' | 'emisNo' | 'umisNo' | 'nadAbcId'
  | 'remarks' | 'specialization';

/** Different colleges name these columns differently; each is the same field underneath. */
const ALIASES: Record<Field, string[]> = {
  admissionNo: ['adminno', 'admissionno', 'admissionnumber', 'admno', 'applicationno'],
  year: ['year', 'academicyear', 'batch', 'admissionyear'],
  major: ['majorid', 'major', 'branch', 'branchcode', 'programmecode', 'course'],
  section: ['section', 'sec'],
  name: ['studentname', 'name', 'nameofthestudent'],
  initial: ['initial', 'initials'],
  dateOfBirth: ['dob', 'dateofbirth', 'birthdate'],
  admissionDate: ['doj', 'dateofjoining', 'admissiondate', 'joiningdate'],
  gender: ['gender', 'sex'],
  bloodGroup: ['bloodgroup', 'blood'],
  nationality: ['nationality'],
  religion: ['religion'],
  community: ['community'],
  caste: ['caste'],
  boardingStatus: ['boardingstatus', 'boarding', 'hostelstatus', 'residence'],
  guardianName: ['parentname', 'guardianname', 'fathername'],
  guardianRelation: ['parentrelation', 'guardianrelation', 'relation', 'relationship'],
  doorNoStreet: ['doornostreetname', 'doornostreet', 'doorno', 'address', 'addressline1'],
  townTaluk: ['towntaluk', 'town', 'taluk'],
  cityDistrict: ['citydistrict', 'city', 'district'],
  state: ['state'],
  country: ['country'],
  email: ['emailid', 'email', 'emailaddress'],
  pinCode: ['pinno', 'pincode', 'pin', 'postalcode'],
  phone: ['phoneno', 'phone', 'mobile', 'mobileno', 'contactno'],
  registerNo: ['registerno', 'regno', 'registrationno', 'registernumber'],
  rollNo: ['rollno', 'rollnumber'],
  partI: ['partikey', 'partiselected', 'partone', 'partionelanguage', 'parti'],
  admissionMode: ['modeofadmission', 'admissionmode', 'mode'],
  semesterAdmitted: ['admittedsemester', 'semesteradmitted', 'admissionsemester'],
  hscMedium: ['medium', 'hscmedium', 'mediumofinstruction'],
  admissionQuota: ['admissionquota', 'quota'],
  aadhaarNo: ['aadhaarnumber', 'aadhaarno', 'aadhaar', 'aadharno', 'aadharnumber', 'aadhar'],
  nameInTamil: ['nameintamil', 'tamilname'],
  nameInUnicode: ['nameinunicode', 'unicodename'],
  nameInAadhaar: ['nameinaadhaar', 'nameasperaadhaar'],
  regulation: ['regulationyear', 'regulation'],
  emisNo: ['emisno', 'emisnumber', 'emis'],
  umisNo: ['umisno', 'umisnumber', 'umis'],
  nadAbcId: ['nadabcid', 'abcid', 'nadid', 'abcno'],
  remarks: ['remarks', 'remark'],
  specialization: ['specialization', 'specialisation'],
};

const INDEX = new Map<string, Field>();
for (const [field, names] of Object.entries(ALIASES) as [Field, string[]][]) for (const n of names) INDEX.set(n, field);

/* ---------- values ---------- */

const GENDER: Record<string, 'MALE' | 'FEMALE'> = { m: 'MALE', male: 'MALE', f: 'FEMALE', female: 'FEMALE' };

const BOARDING: Record<string, BoardingStatus> = {
  '0': 'DAY_SCHOLAR', dayscholar: 'DAY_SCHOLAR', day: 'DAY_SCHOLAR', dayscholars: 'DAY_SCHOLAR',
  '1': 'HOSTELLER', hosteller: 'HOSTELLER', hostler: 'HOSTELLER', hostel: 'HOSTELLER', hostellers: 'HOSTELLER',
};

const MEDIUM: Record<string, HscMedium> = { '0': 'TAMIL', tamil: 'TAMIL', tamilmedium: 'TAMIL', '1': 'OTHER', other: 'OTHER', othermedium: 'OTHER', english: 'OTHER' };

const QUOTA: Record<string, AdmissionQuota> = {
  m: 'MANAGEMENT', management: 'MANAGEMENT',
  g: 'GOVERNMENT_MERIT', govt: 'GOVERNMENT_MERIT', government: 'GOVERNMENT_MERIT', governmentmerit: 'GOVERNMENT_MERIT', merit: 'GOVERNMENT_MERIT',
  s: 'SPORTS', sports: 'SPORTS',
  '75': 'SEVEN_POINT_FIVE', seven: 'SEVEN_POINT_FIVE', sevenpointfive: 'SEVEN_POINT_FIVE',
  o: 'OTHERS', others: 'OTHERS', other: 'OTHERS',
};

const MODE: Record<string, AdmissionMode> = {
  o: 'REGULAR', regular: 'REGULAR', '': 'REGULAR',
  r: 'REJOIN', rejoin: 'REJOIN',
  t: 'TRANSFER', transfer: 'TRANSFER',
  l: 'LATERAL', lateral: 'LATERAL',
  tr: 'TRANSFER_CUM_REJOIN', transfercumrejoin: 'TRANSFER_CUM_REJOIN', 'transfer cum rejoin': 'TRANSFER_CUM_REJOIN',
};

/** "B-ve", "A1+", "AB +ve" and similar become the standard groups; anything that cannot be read is left blank with a note. */
function bloodGroup(raw: string): { value: string; note?: string } {
  if (raw === '') return { value: '' };
  const compact = raw.toUpperCase().replace(/\s+/g, '');
  const sign = /(\+VE|POSITIVE|\+)$/.test(compact) ? '+' : /(-VE|NEGATIVE|-)$/.test(compact) ? '-' : '';
  const group = compact.replace(/(\+VE|-VE|POSITIVE|NEGATIVE|\+|-)$/, '').replace(/^A1B$/, 'AB').replace(/^A1$/, 'A').replace(/^A2$/, 'A');
  const value = `${group}${sign}`;
  if ((BLOOD_GROUPS as readonly string[]).includes(value)) {
    return value === raw ? { value } : { value, note: `Blood group "${raw}" was read as ${value}.` };
  }
  return { value: '', note: `Blood group "${raw}" is not one of ${BLOOD_GROUPS.join(', ')}; left empty.` };
}

/* ---------- the service ---------- */

interface Lookups {
  branches: ImportBranch[];
  partOnes: Map<string, number>;
  /** Setup → Entity Setting: a row may only use a batch and regulation from these lists. */
  batches: Set<number>;
  regulations: Set<string>;
}

interface Parsed {
  row: number;
  result: StudentImportRowResult;
  input: StudentCreateInput | null;
  newPartOne: string | null;
}

@Injectable()
export class StudentImportService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Reads the workbook, checks every row and, unless dryRun, saves them together. By default nothing is saved when any row
   * has an error; with skipInvalid the correct rows are saved and the others are left out.
   */
  async run(file: Buffer, dryRun: boolean, actorId: number, skipInvalid = false): Promise<StudentImportResult> {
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
    const missing = [
      ...(columns.has('admissionNo') ? [] : ['Admission no']),
      ...(columns.has('year') ? [] : ['Year']),
      ...(columns.has('major') ? [] : ['Major (the branch code)']),
      ...(columns.has('name') ? [] : ['Name']),
    ];
    if (missing.length > 0) {
      throw new BadRequestException(
        `The first row must hold the column names. Missing: ${missing.join(', ')}. Required columns: ${STUDENT_IMPORT_REQUIRED.join(', ')}.`,
      );
    }

    const lookups = await this.loadLookups();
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

  private parseRow(rowNo: number, row: ExcelJS.Row, columns: Map<Field, number>, lookups: Lookups): Parsed {
    const errors: string[] = [];
    const notes: string[] = [];
    const cell = (f: Field) => {
      const c = columns.get(f);
      return c === undefined ? null : row.getCell(c).value;
    };
    const get = (f: Field) => cellText(cell(f) ?? null).replace(/\s+/g, ' ').trim();
    const result: StudentImportRowResult = { row: rowNo, code: get('admissionNo'), name: get('name'), target: '', errors, notes };
    const fail = (m: string) => errors.push(m);

    const whole = (f: Field, label: string): number | null => {
      const text = get(f);
      if (text === '') return null;
      const n = Number(text);
      if (!Number.isInteger(n)) {
        fail(`${label}: "${text}" must be a whole number.`);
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
      // A date of birth follows the same range as the screen; other dates only need to look sensible.
      const problem = f === 'dateOfBirth' ? dateOfBirthError(iso) : null;
      if (problem) fail(`${label}: ${iso}. ${problem}.`);
      else if (f !== 'dateOfBirth') {
        const year = Number(iso.slice(0, 4));
        if (year < 1940 || year > 2100) fail(`${label}: ${iso} does not look right.`);
      }
      return iso;
    };
    const choice = <T extends string>(f: Field, label: string, map: Record<string, T>, hint: string): T | null => {
      const text = get(f);
      if (text === '') return null;
      const found = map[text.toLowerCase().replace(/[^a-z0-9]/g, '')] ?? map[text.toLowerCase()];
      if (!found) fail(`${label}: "${text}" is not recognised. Use ${hint}.`);
      return found ?? null;
    };

    const year = whole('year', 'Year');
    if (get('year') === '') fail('Year is empty.');
    else if (year !== null && !lookups.batches.has(year)) fail(`Year: batch ${year} is not in the list of batches. Add it under Setup → Entity Setting first.`);
    let branchId: number | null = null;
    const major = resolveBranch(lookups.branches, get('major'));
    if ('error' in major) fail(major.error);
    else {
      branchId = major.branch.id;
      result.target = `${year ?? '?'} · ${major.branch.name} (${major.branch.code})`;
    }

    const input = emptyStudent();
    input.admissionNo = get('admissionNo').toUpperCase();
    input.name = get('name');
    input.initial = get('initial');
    input.section = get('section');
    input.rollNo = get('rollNo');
    input.registerNo = get('registerNo');
    input.nameInTamil = get('nameInTamil');
    input.nameInUnicode = get('nameInUnicode');
    input.nameInAadhaar = get('nameInAadhaar');
    input.nationality = get('nationality');
    input.religion = get('religion');
    input.community = get('community');
    input.caste = get('caste');
    input.guardianName = get('guardianName');
    input.guardianRelation = get('guardianRelation');
    input.doorNoStreet = get('doorNoStreet');
    input.townTaluk = get('townTaluk');
    input.cityDistrict = get('cityDistrict');
    input.state = get('state');
    input.country = get('country');
    input.email = get('email').replace(/\s+/g, '');
    input.pinCode = get('pinCode').replace(/^(\d{3})\s(\d{3})$/, '$1$2');
    input.phone = get('phone');
    input.regulation = get('regulation');
    if (input.regulation !== '' && !lookups.regulations.has(input.regulation)) {
      fail(`RegulationYear: "${input.regulation}" is not in the list of regulations. Use a regulation year from Setup → Entity Setting, or leave it empty.`);
    }
    input.emisNo = get('emisNo');
    input.umisNo = get('umisNo');
    input.nadAbcId = get('nadAbcId');
    input.remarks = get('remarks');
    input.specialization = get('specialization');
    input.dateOfBirth = date('dateOfBirth', 'DOB');
    input.admissionDate = date('admissionDate', 'DOJ');
    input.semesterAdmitted = whole('semesterAdmitted', 'Admitted semester');
    input.aadhaarNo = get('aadhaarNo').replace(/\s+/g, '');

    input.gender = choice('gender', 'Gender', GENDER, 'M or F');
    input.boardingStatus = choice('boardingStatus', 'Boarding status', BOARDING, '0 / Day scholar or 1 / Hosteller');
    input.hscMedium = choice('hscMedium', 'Medium', MEDIUM, '0 (Tamil) or 1 (Other)');
    input.admissionQuota = choice('admissionQuota', 'Admission quota', QUOTA, 'M (management), G (government), S (sports), 7.5 or O (others)');
    input.admissionMode = choice('admissionMode', 'Mode of admission', MODE, 'O (regular), R (rejoin), T (transfer), L (lateral) or TR (transfer cum rejoin)') ?? 'REGULAR';

    const blood = bloodGroup(get('bloodGroup'));
    input.bloodGroup = blood.value;
    if (blood.note) notes.push(blood.note);
    if (input.pinCode !== '' && !/^\d{6}$/.test(input.pinCode)) notes.push(`PIN "${input.pinCode}" is not 6 digits; check it.`);

    // Part I: by name; a new name is added to the list when the import is saved.
    let newPartOne: string | null = null;
    const partI = get('partI');
    if (partI) {
      const id = lookups.partOnes.get(partI.toLowerCase());
      if (id === undefined) {
        newPartOne = partI;
        notes.push(`Part I choice "${partI}" will be added to the list.`);
      } else input.partISelectedId = id;
    }

    let parsed: StudentCreateInput | null = null;
    if (errors.length === 0 && branchId !== null && year !== null) {
      const check = studentCreateSchema.safeParse({ ...input, academicYear: year, branchId });
      if (check.success) parsed = check.data;
      else for (const issue of check.error.issues) fail(issue.message);
    }
    return { row: rowNo, result, input: errors.length === 0 ? parsed : null, newPartOne };
  }

  /** An admission number (or register number) used twice in the file, or already saved, is an error on the later row. */
  private async markDuplicates(parsed: Parsed[]): Promise<void> {
    const candidates = parsed.filter((p) => p.input);
    const seenAdmission = new Map<string, number>();
    const seenRegister = new Map<string, number>();
    for (const p of candidates) {
      const { admissionNo, registerNo } = p.input!;
      const a = seenAdmission.get(admissionNo);
      if (a !== undefined) p.result.errors.push(`Row ${a} already has admission no ${admissionNo}.`);
      else seenAdmission.set(admissionNo, p.row);
      if (registerNo !== '') {
        const r = seenRegister.get(registerNo);
        if (r !== undefined) p.result.errors.push(`Row ${r} already has register no ${registerNo}.`);
        else seenRegister.set(registerNo, p.row);
      }
    }
    if (candidates.length > 0) {
      const existing = await this.prisma.student.findMany({
        where: { registerNo: { in: candidates.map((p) => p.input!.registerNo).filter((x) => x !== '') } },
        select: { registerNo: true },
      });
      // Admission numbers match regardless of case, so older lowercase records still count as duplicates.
      const savedAdmission = await this.prisma.$queryRaw<{ admissionNo: string }[]>(Prisma.sql`
        SELECT UPPER("admissionNo") AS "admissionNo" FROM students
        WHERE UPPER("admissionNo") = ANY(${candidates.map((p) => p.input!.admissionNo)})`);
      const haveAdmission = new Set(savedAdmission.map((e) => e.admissionNo));
      const haveRegister = new Set(existing.map((e) => e.registerNo).filter((x): x is string => x !== null));
      for (const p of candidates) {
        if (haveAdmission.has(p.input!.admissionNo)) p.result.errors.push('This admission no is already saved.');
        if (p.input!.registerNo !== '' && haveRegister.has(p.input!.registerNo)) p.result.errors.push('This register no is already saved.');
      }
    }
    for (const p of parsed) if (p.result.errors.length > 0) p.input = null;
  }

  private async save(parsed: Parsed[], actorId: number): Promise<void> {
    await this.prisma.$transaction(
      async (tx) => {
        const partOnes = new Map<string, number>();
        for (const p of parsed) {
          const input = p.input!;
          if (p.newPartOne) {
            const key = p.newPartOne.toLowerCase();
            let id = partOnes.get(key);
            if (id === undefined) {
              const created = await tx.partOneOption.create({ data: { name: p.newPartOne } });
              await tx.auditLog.create({
                data: { userId: actorId, action: 'PART_ONE_CREATED', entity: 'partOne', entityId: String(created.id), details: { name: p.newPartOne, via: 'student import' } },
              });
              id = created.id;
              partOnes.set(key, id);
            }
            input.partISelectedId = id;
          }
          await tx.student.create({ data: { academicYear: input.academicYear, branchId: input.branchId, ...fieldsData(input) } });
        }
        // Only the count is logged: student details stay out of the audit trail.
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STUDENTS_IMPORTED', entity: 'student', entityId: 'import', details: { count: parsed.length } },
        });
      },
      { timeout: 120_000, maxWait: 10_000 },
    );
  }

  /* ---------- lookups ---------- */

  private async loadLookups(): Promise<Lookups> {
    const [programmes, partOnes, batches, regulations] = await Promise.all([
      this.prisma.programme.findMany({ select: { id: true, parentId: true, kind: true, code: true, name: true } }),
      this.prisma.partOneOption.findMany(),
      this.prisma.batch.findMany({ select: { year: true } }),
      this.prisma.regulation.findMany({ select: { year: true } }),
    ]);
    // Each branch once: its yearly copies (one per academic year) are the same branch.
    const branches = canonicalBranches(programmes).map((b) => ({ id: b.id, code: b.code, name: b.name, path: [...b.ancestors, b.name].join(' › ') }));
    return {
      branches,
      partOnes: new Map(partOnes.map((o) => [o.name.toLowerCase(), o.id])),
      batches: new Set(batches.map((b) => b.year)),
      regulations: new Set(regulations.map((r) => String(r.year))),
    };
  }

  /* ---------- template ---------- */

  async template(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Students');
    const headers = [
      'Admission no', 'Year', 'Major', 'Section', 'Name', 'Initial', 'DOB', 'DOJ', 'Gender', 'BloodGroup', 'Nationality',
      'Religion', 'Community', 'Caste', 'BoardingStatus', 'ParentName', 'ParentRelation', 'DoorNoStreet', 'TownTaluk',
      'CityDistrict', 'State', 'Country', 'EmailId', 'PinNo', 'PhoneNo', 'RegisterNo', 'RollNo', 'PartIKey',
      'ModeOfAdmission', 'AdmittedSemester', 'Medium', 'AdmissionQuota', 'AadhaarNumber', 'NameInTamil', 'RegulationYear',
    ];
    sheet.addRow(headers).font = { bold: true };
    sheet.views = [{ state: 'frozen', ySplit: 1 }];
    headers.forEach((h, i) => {
      sheet.getColumn(i + 1).width = Math.max(12, h.length + 3);
    });
    for (const col of [7, 8]) sheet.getColumn(col).numFmt = 'dd-mm-yyyy';
    // Long numbers and codes stay as text so Excel does not turn them into 9.75E+09 or drop leading zeros.
    for (const col of [1, 24, 25, 26, 27, 33]) sheet.getColumn(col).numFmt = '@';

    const help = workbook.addWorksheet('How to fill');
    const lines: [string, string][] = [
      ['Admission no', 'Required. Must be different for every student.'],
      ['Year', 'Academic year of admission, for example 2026.'],
      ['Major', 'The branch code, exactly as on Programmes & Branches.'],
      ['Name / Initial', 'The name as written after the initial, and the initial separately.'],
      ['DOB / DOJ', 'Dates, for example 25-12-2007 (a real Excel date also works).'],
      ['Gender', 'M or F.'],
      ['BloodGroup', 'A+, A-, B+, B-, AB+, AB-, O+ or O-. B-ve and A1+ are read as B- and A+.'],
      ['BoardingStatus', '0 or Day scholar; 1 or Hosteller.'],
      ['ParentName / ParentRelation', 'Parent or guardian, and Father, Mother or Guardian.'],
      ['Address columns', 'DoorNoStreet, TownTaluk, CityDistrict, State, Country, PinNo (6 digits).'],
      ['EmailId / PhoneNo', 'Email address and phone number.'],
      ['RegisterNo / RollNo', 'Register number (must be different for every student, may be empty) and roll number.'],
      ['PartIKey', 'The Part I choice by name. A name not in the list yet is added when the file is imported.'],
      ['ModeOfAdmission', 'O = regular, R = rejoin, T = transfer, L = lateral. Empty means regular.'],
      ['AdmittedSemester', 'The semester the student joined, for example 1 (or 3 for a lateral entry).'],
      ['Medium', '0 = Tamil medium, 1 = other medium.'],
      ['AdmissionQuota', 'M = management, G = government (merit), S = sports, 7.5, O = others.'],
      ['AadhaarNumber', '12 digits; spaces are fine.'],
      ['NameInTamil / RegulationYear', 'The name in Tamil, and the regulation year, for example 2024.'],
    ];
    help.addRow(['Column', 'What to enter']).font = { bold: true };
    for (const l of lines) help.addRow(l);
    help.getColumn(1).width = 34;
    help.getColumn(2).width = 110;
    help.getColumn(2).alignment = { wrapText: true, vertical: 'top' };
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
