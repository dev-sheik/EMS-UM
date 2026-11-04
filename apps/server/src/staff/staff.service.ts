import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  SENSITIVE_STAFF_FIELDS,
  emptyStaff,
  type StaffDetail,
  type StaffFields,
  type StaffInput,
  type StaffNode,
  type StaffScreen,
} from '@ems/shared';
import type { Staff } from '../generated/prisma/client.js';
import { AccessService } from '../access/access.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const toDate = (value: string): Date | null => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));
const fromDate = (value: Date | null): string => (value === null ? '' : value.toISOString().slice(0, 10));

/** The columns a form can edit, in database form. */
function fieldsData(f: StaffFields) {
  return {
    category: f.category,
    name: f.name,
    code: f.code,
    gender: f.gender,
    dateOfBirth: toDate(f.dateOfBirth),
    dateOfRetirement: toDate(f.dateOfRetirement),
    qualification: f.qualification,
    designation: f.designation,
    yearsOfExperience: f.yearsOfExperience,
    departmentId: f.departmentId,
    boardId: f.boardId,
    institution: f.institution,
    location: f.location,
    fare: f.fare,
    distanceKm: f.distanceKm,
    collegeAddress: f.collegeAddress,
    collegePin: f.collegePin,
    collegePhone: f.collegePhone,
    collegeEmail: f.collegeEmail,
    residentialAddress: f.residentialAddress,
    residentialPin: f.residentialPin,
    residentialPhone: f.residentialPhone,
    residentialEmail: f.residentialEmail,
    preferredContact: f.preferredContact,
    valuationUg: f.valuationUg,
    valuationPg: f.valuationPg,
    practicalUg: f.practicalUg,
    practicalPg: f.practicalPg,
    qpSettingUg: f.qpSettingUg,
    qpSettingPg: f.qpSettingPg,
    vivaUg: f.vivaUg,
    vivaPg: f.vivaPg,
    bankAccountNumber: f.bankAccountNumber,
    bankAccountName: f.bankAccountName,
    bankName: f.bankName,
    bankBranch: f.bankBranch,
    ifscCode: f.ifscCode,
    loginId: f.loginId === '' ? null : f.loginId,
    status: f.status,
    internalMarkEntryMode: f.internalMarkEntryMode,
    attendanceEntryMode: f.attendanceEntryMode,
  };
}

function toFields(row: Staff): StaffFields {
  return {
    category: row.category,
    name: row.name,
    code: row.code,
    gender: row.gender,
    dateOfBirth: fromDate(row.dateOfBirth),
    dateOfRetirement: fromDate(row.dateOfRetirement),
    qualification: row.qualification,
    designation: row.designation,
    yearsOfExperience: row.yearsOfExperience,
    departmentId: row.departmentId,
    boardId: row.boardId,
    institution: row.institution,
    location: row.location,
    fare: row.fare === null ? null : row.fare.toNumber(),
    distanceKm: row.distanceKm,
    collegeAddress: row.collegeAddress,
    collegePin: row.collegePin,
    collegePhone: row.collegePhone,
    collegeEmail: row.collegeEmail,
    residentialAddress: row.residentialAddress,
    residentialPin: row.residentialPin,
    residentialPhone: row.residentialPhone,
    residentialEmail: row.residentialEmail,
    preferredContact: row.preferredContact,
    valuationUg: row.valuationUg,
    valuationPg: row.valuationPg,
    practicalUg: row.practicalUg,
    practicalPg: row.practicalPg,
    qpSettingUg: row.qpSettingUg,
    qpSettingPg: row.qpSettingPg,
    vivaUg: row.vivaUg,
    vivaPg: row.vivaPg,
    bankAccountNumber: row.bankAccountNumber,
    bankAccountName: row.bankAccountName,
    bankName: row.bankName,
    bankBranch: row.bankBranch,
    ifscCode: row.ifscCode,
    loginId: row.loginId ?? '',
    status: row.status,
    internalMarkEntryMode: row.internalMarkEntryMode,
    attendanceEntryMode: row.attendanceEntryMode,
  };
}

/** Names of the fields that differ. Values are never listed, so contact and bank data stay out of the log. */
function changedFields(before: StaffFields, after: StaffFields): string[] {
  return (Object.keys(after) as (keyof StaffFields)[]).filter((k) => before[k] !== after[k]);
}

@Injectable()
export class StaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: AccessService,
    private readonly lookups: LookupsService,
  ) {}

  /** First view: the whole list, the pick-lists and one person's detail, in a single response. */
  async screen(userId: number, selectedId?: number): Promise<StaffScreen> {
    const [rows, boards, departments] = await Promise.all([
      this.prisma.staff.findMany({
        orderBy: [{ name: 'asc' }, { id: 'asc' }],
        select: {
          id: true,
          name: true,
          code: true,
          category: true,
          status: true,
          departmentId: true,
          institution: true,
          department: { select: { name: true } },
          board: { select: { name: true } },
        },
      }),
      this.lookups.boards(),
      this.lookups.departments(),
    ]);
    const staff: StaffNode[] = rows.map((r) => ({
      id: r.id,
      name: r.name,
      code: r.code,
      category: r.category,
      status: r.status,
      departmentId: r.departmentId,
      departmentOrBoard: r.department?.name ?? r.board?.name ?? '',
      institution: r.institution,
    }));
    const id = selectedId ?? staff[0]?.id;
    const selected = id === undefined ? null : await this.find(id, userId);
    return { staff, boards, departments, selected };
  }

  async detail(id: number, userId: number): Promise<StaffDetail> {
    const detail = await this.find(id, userId);
    if (!detail) throw new NotFoundException('Staff member not found');
    return detail;
  }

  async create(input: StaffInput, actorId: number): Promise<StaffDetail> {
    const row = await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        const created = await tx.staff.create({ data: fieldsData(input) });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STAFF_CREATED', entity: 'staff', entityId: String(created.id), details: { name: input.name, category: input.category } },
        });
        return created;
      }),
    );
    return this.detail(row.id, actorId);
  }

  async update(id: number, input: StaffInput, actorId: number): Promise<StaffDetail> {
    const existing = await this.prisma.staff.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Staff member not found');
    await this.write(() =>
      this.prisma.$transaction(async (tx) => {
        await tx.staff.update({ where: { id }, data: fieldsData(input) });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STAFF_UPDATED', entity: 'staff', entityId: String(id), details: { changed: changedFields(toFields(existing), input) } },
        });
      }),
    );
    return this.detail(id, actorId);
  }

  async remove(id: number, actorId: number): Promise<void> {
    const existing = await this.prisma.staff.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Staff member not found');
    try {
      await this.prisma.$transaction(async (tx) => {
        await tx.staff.delete({ where: { id } });
        await tx.auditLog.create({
          data: { userId: actorId, action: 'STAFF_DELETED', entity: 'staff', entityId: String(id), details: { name: existing.name } },
        });
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2003') {
        throw new ConflictException('This person handles subjects, so cannot be deleted. Set the status to Relieved or Retired instead.');
      }
      throw error;
    }
  }

  /* ---------- helpers ---------- */

  private async find(id: number, userId: number): Promise<StaffDetail | null> {
    const [row, map] = await Promise.all([
      this.prisma.staff.findUnique({
        where: { id },
        include: {
          subjects: {
            select: {
              section: true,
              subject: { select: { id: true, academicYear: true, code: true, name: true, branch: { select: { name: true } } } },
            },
            orderBy: [{ subject: { academicYear: 'desc' } }, { subject: { code: 'asc' } }],
          },
        },
      }),
      this.access.getAccessMap(userId),
    ]);
    if (!row) return null;

    const fields = toFields(row);
    const sensitiveHidden = map['staff'] !== 'FULL';
    if (sensitiveHidden) {
      const blank = emptyStaff();
      for (const key of SENSITIVE_STAFF_FIELDS) fields[key] = blank[key];
    }
    return {
      ...fields,
      id: row.id,
      subjects: row.subjects.map((s) => ({
        subjectId: s.subject.id,
        academicYear: s.subject.academicYear,
        branch: s.subject.branch.name,
        code: s.subject.code,
        name: s.subject.name,
        section: s.section,
      })),
      sensitiveHidden,
      updatedAt: row.updatedAt.toISOString(),
    };
  }

  private async write<T>(action: () => Promise<T>): Promise<T> {
    try {
      return await action();
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code === 'P2002') throw new ConflictException('That login ID is already used by another staff member.');
      if (code === 'P2003') throw new ConflictException('Choose the department and board from the lists.');
      throw error;
    }
  }
}
