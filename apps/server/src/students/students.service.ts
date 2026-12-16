import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  SENSITIVE_STUDENT_FIELDS,
  STUDENT_PHOTO_MAX_BYTES,
  emptyStudent,
  isRealDate,
  type StudentCreateInput,
  type StudentDetail,
  type StudentFields,
  type StudentNode,
  type StudentsList,
  type StudentsScreen,
  type StudentUpdateInput,
} from '@ems/shared';
import type { Student } from '../generated/prisma/client.js';
import { AccessService } from '../access/access.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

/** JPEG, PNG or WebP by the first bytes of the file. */
function sniffImage(b: Buffer): string | null {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return 'image/png';
  if (b.length > 12 && b.subarray(0, 4).toString('ascii') === 'RIFF' && b.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

const toDate = (value: string): Date | null => {
  if (value === '') return null;
  // The schema already rejects these; this stops a bad date being rolled over (31 Feb → 3 Mar) or reaching the database.
  if (!isRealDate(value)) throw new BadRequestException(`"${value}" is not a valid date.`);
  return new Date(`${value}T00:00:00.000Z`);
};
const fromDate = (value: Date | null): string => (value === null ? '' : value.toISOString().slice(0, 10));

/** The columns a form can edit, in database form. */
export function fieldsData(f: StudentFields) {
  return {
    admissionNo: f.admissionNo,
    admissionDate: toDate(f.admissionDate),
    rollNo: f.rollNo,
    section: f.section,
    registerNo: f.registerNo === '' ? null : f.registerNo,
    name: f.name,
    initial: f.initial,
    nameInTamil: f.nameInTamil,
    nameInUnicode: f.nameInUnicode,
    gender: f.gender,
    bloodGroup: f.bloodGroup,
    dateOfBirth: toDate(f.dateOfBirth),
    hscMedium: f.hscMedium,
    partISelectedId: f.partISelectedId,
    nationality: f.nationality,
    religion: f.religion,
    community: f.community,
    caste: f.caste,
    guardianName: f.guardianName,
    guardianRelation: f.guardianRelation,
    doorNoStreet: f.doorNoStreet,
    townTaluk: f.townTaluk,
    cityDistrict: f.cityDistrict,
    state: f.state,
    country: f.country,
    pinCode: f.pinCode,
    phone: f.phone,
    email: f.email,
    aadhaarNo: f.aadhaarNo,
    nameInAadhaar: f.nameInAadhaar,
    emisNo: f.emisNo,
    umisNo: f.umisNo,
    nadAbcId: f.nadAbcId,
    boardingStatus: f.boardingStatus,
    admissionQuota: f.admissionQuota,
    admissionMode: f.admissionMode,
    semesterAdmitted: f.semesterAdmitted,
    regulation: f.regulation,
    status: f.status,
    statusSemester: f.statusSemester,
    ncrfEligibility: f.ncrfEligibility,
    remarks: f.remarks,
    specialization: f.specialization,
  };
}

function toFields(row: Student): StudentFields {
  return {
    admissionNo: row.admissionNo,
    admissionDate: fromDate(row.admissionDate),
    rollNo: row.rollNo,
    section: row.section,
    registerNo: row.registerNo ?? '',
    name: row.name,
    initial: row.initial,
    nameInTamil: row.nameInTamil,
    nameInUnicode: row.nameInUnicode,
    gender: row.gender,
    bloodGroup: row.bloodGroup,
    dateOfBirth: fromDate(row.dateOfBirth),
    hscMedium: row.hscMedium,
    partISelectedId: row.partISelectedId,
    nationality: row.nationality,
    religion: row.religion,
    community: row.community,
    caste: row.caste,
    guardianName: row.guardianName,
    guardianRelation: row.guardianRelation,
    doorNoStreet: row.doorNoStreet,
    townTaluk: row.townTaluk,
    cityDistrict: row.cityDistrict,
    state: row.state,
    country: row.country,
    pinCode: row.pinCode,
    phone: row.phone,
    email: row.email,
    aadhaarNo: row.aadhaarNo,
    nameInAadhaar: row.nameInAadhaar,
    emisNo: row.emisNo,
    umisNo: row.umisNo,
    nadAbcId: row.nadAbcId,
    boardingStatus: row.boardingStatus,
    admissionQuota: row.admissionQuota,
    admissionMode: row.admissionMode,
    semesterAdmitted: row.semesterAdmitted,
    regulation: row.regulation,
    status: row.status,
    statusSemester: row.statusSemester,
    ncrfEligibility: row.ncrfEligibility,
    remarks: row.remarks,
    specialization: row.specialization,
  };
}

/** Names of the fields that differ. Values are never listed, so personal data stays out of the log. */
function changedFields(before: StudentFields, after: StudentFields): string[] {
  return (Object.keys(after) as (keyof StudentFields)[]).filter((k) => before[k] !== after[k]);
}

const toNode = (r: Student): StudentNode => ({
  id: r.id,
  admissionNo: r.admissionNo,
  name: r.name,
  dateOfBirth: fromDate(r.dateOfBirth),
  gender: r.gender,
  registerNo: r.registerNo ?? '',
  section: r.section,
  status: r.status,
});

@Injectable()
export class StudentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: filter choices plus the students (and the first one's detail) for the starting filter. */
  async screen(userId: number, year?: number, branchId?: number): Promise<StudentsScreen> {
    const [branches, partOneOptions, yearRows, regulations] = await Promise.all([
      this.lookups.branches(),
      this.lookups.partOneOptions(),
      // The batches and regulations kept under Setup → Entity Setting.
      this.lookups.batches(),
      this.lookups.regulations(),
    ]);
    const years = [...yearRows];
    const startYear = year ?? years[0] ?? new Date().getFullYear();
    if (!years.includes(startYear)) years.unshift(startYear);
    const startBranch = branchId ?? branches[0]?.id;
    return { branches, years, regulations, partOneOptions, ...(await this.list(userId, startYear, startBranch)) };
  }

  async list(userId: number, year?: number, branchId?: number): Promise<StudentsList> {
    const academicYear = year ?? new Date().getFullYear();
    if (branchId === undefined) return { academicYear, branchId: null, students: [], selected: null };
    const rows = await this.prisma.student.findMany({
      where: { academicYear, branchId },
      orderBy: [{ section: 'asc' }, { rollNo: 'asc' }, { admissionNo: 'asc' }],
    });
    const first = rows[0];
    const selected = first ? await this.toDetail(first, userId) : null;
    return { academicYear, branchId, students: rows.map(toNode), selected };
  }

  async detail(id: number, userId: number): Promise<StudentDetail> {
    const row = await this.prisma.student.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Student not found');
    return this.toDetail(row, userId);
  }

  async create(input: StudentCreateInput, actorId: number): Promise<StudentDetail> {
    const branch = await this.prisma.programme.findUnique({ where: { id: input.branchId } });
    if (branch?.kind !== 'BRANCH') throw new BadRequestException('Choose a branch');
    await this.assertUnique(input);
    await this.lookups.assertBatch(input.academicYear);
    await this.lookups.assertRegulation(input.regulation);
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.student.create({ data: { academicYear: input.academicYear, branchId: input.branchId, ...fieldsData(input) } });
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'STUDENT_CREATED',
            entity: 'student',
            entityId: String(created.id),
            details: { admissionNo: input.admissionNo, academicYear: input.academicYear, branchId: input.branchId },
          },
        });
        return created;
      }),
    );
    return this.toDetail(row, actorId);
  }

  async update(id: number, input: StudentUpdateInput, actorId: number): Promise<StudentDetail> {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Student not found');
    await this.assertUnique(input, id);
    // A regulation saved before the list existed is kept as it is; a changed one must come from the list.
    if (input.regulation.trim() !== existing.regulation.trim()) await this.lookups.assertRegulation(input.regulation);
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const updated = await tx.student.update({ where: { id }, data: fieldsData(input) });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STUDENT_UPDATED', entity: 'student', entityId: String(id), details: { changed: changedFields(toFields(existing), input) } },
        });
        return updated;
      }),
    );
    return this.toDetail(row, actorId);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.student.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Student not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.student.delete({ where: { id } });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STUDENT_DELETED', entity: 'student', entityId: String(id), details: { admissionNo: existing.admissionNo } },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') {
        throw new ConflictException('This student has registrations or results, so cannot be deleted. Set the status to Discontinued instead.');
      }
      throw error;
    }
  }

  /* ---------- helpers ---------- */

  /** The photo bytes, or null when the student has none. */
  async getPhoto(id: number): Promise<{ data: Buffer; contentType: string; updatedAt: Date } | null> {
    const photo = await this.prisma.studentPhoto.findUnique({ where: { studentId: id } });
    return photo ? { data: Buffer.from(photo.data), contentType: photo.contentType, updatedAt: photo.updatedAt } : null;
  }

  /** Saves (or replaces) the photo. The type is read from the bytes, not trusted from the upload. */
  async setPhoto(id: number, data: Buffer, actorId: number): Promise<void> {
    if (data.length === 0) throw new BadRequestException('The photo file is empty.');
    if (data.length > STUDENT_PHOTO_MAX_BYTES) throw new BadRequestException('The photo is too large. Use a passport-size picture under 1 MB.');
    const contentType = sniffImage(data);
    if (!contentType) throw new BadRequestException('The photo must be a JPEG, PNG or WebP picture.');
    const exists = await this.prisma.student.findUnique({ where: { id }, select: { id: true } });
    if (!exists) throw new NotFoundException('Student not found');
    const bytes = new Uint8Array(data);
    await this.prisma.$transaction(async (tx) => {
      await tx.studentPhoto.upsert({
        where: { studentId: id },
        create: { studentId: id, contentType, data: bytes, size: bytes.length },
        update: { contentType, data: bytes, size: bytes.length },
      });
      await tx.auditLog.create({ data: { userId: actorId, action: 'STUDENT_PHOTO_SET', entity: 'student', entityId: String(id), details: { size: data.length } } });
    });
  }

  async removePhoto(id: number, actorId: number): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      const gone = await tx.studentPhoto.deleteMany({ where: { studentId: id } });
      if (gone.count > 0) {
        await tx.auditLog.create({ data: { userId: actorId, action: 'STUDENT_PHOTO_REMOVED', entity: 'student', entityId: String(id), details: {} } });
      }
    });
  }

  private async toDetail(row: Student, userId: number): Promise<StudentDetail> {
    const map = await this.access.getAccessMap(userId);
    const fields = toFields(row);
    const sensitiveHidden = map['students'] !== 'FULL';
    if (sensitiveHidden) {
      const blank = emptyStudent();
      for (const key of SENSITIVE_STUDENT_FIELDS) fields[key] = blank[key];
    }
    const photo = await this.prisma.studentPhoto.findUnique({ where: { studentId: row.id }, select: { updatedAt: true } });
    return {
      ...fields,
      id: row.id,
      academicYear: row.academicYear,
      branchId: row.branchId,
      photoUpdatedAt: photo ? photo.updatedAt.toISOString() : null,
      sensitiveHidden,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  /** Admission numbers are always unique; register numbers are unique when one is given. */
  private async assertUnique(input: StudentFields, ignoreId?: number): Promise<void> {
    const notSelf = ignoreId === undefined ? {} : { id: { not: ignoreId } };
    const sameAdmission = await this.prisma.student.findFirst({ where: { admissionNo: { equals: input.admissionNo, mode: 'insensitive' }, ...notSelf }, select: { id: true } });
    if (sameAdmission) throw new ConflictException('That admission number is already used by another student.');
    if (input.registerNo !== '') {
      const sameRegister = await this.prisma.student.findFirst({ where: { registerNo: input.registerNo, ...notSelf }, select: { id: true } });
      if (sameRegister) throw new ConflictException('That register number is already used by another student.');
    }
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2002') {
        throw new ConflictException('That admission number or register number is already used by another student.');
      }
      if (code === 'P2003') throw new BadRequestException('Choose the Part I value from the list.');
      throw error;
    }
  }
}
