import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  SENSITIVE_STAFF_FIELDS,
  emptyStaff,
  type StaffDetail,
  type StaffFields,
  type StaffInput,
  type StaffNode,
  type StaffScreen,
  type SubjectOption,
} from '@ems/shared';
import type { Prisma, Staff } from '../generated/prisma/client.js';
import { AccessService } from '../access/access.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

const toDate = (value: string): Date | null => (value === '' ? null : new Date(`${value}T00:00:00.000Z`));
const fromDate = (value: Date | null): string => (value === null ? '' : value.toISOString().slice(0, 10));

/** The columns a form can edit, in database form. */
export function fieldsData(f: Omit<StaffFields, 'handling'>) {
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
    handling: [],
  };
}

/** Names of the fields that differ. Values are never listed, so contact and bank data stay out of the log. */
function changedFields(before: StaffFields, after: Omit<StaffFields, 'handling'>): string[] {
  return (Object.keys(after) as (keyof Omit<StaffFields, 'handling'>)[]).filter((k) => (k as string) !== 'handling' && before[k] !== after[k]);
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
    const [rows, boards, departments, branches, yearRows] = await Promise.all([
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
      this.lookups.branches(),
      this.prisma.subject.findMany({ distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } }),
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
    return { staff, boards, departments, subjectYears: yearRows.map((r) => r.academicYear), branches, selected };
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
        if (input.handling !== undefined) await this.syncHandling(tx, created.id, input.handling);
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'STAFF_CREATED',
            entity: 'staff',
            entityId: String(created.id),
            details: { name: input.name, category: input.category, subjects: input.handling?.length ?? 0 },
          },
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
        const subjectsChanged = input.handling === undefined ? false : await this.syncHandling(tx, id, input.handling);
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'STAFF_UPDATED',
            entity: 'staff',
            entityId: String(id),
            details: { changed: changedFields(toFields(existing), input), ...(subjectsChanged ? { subjects: input.handling?.length ?? 0 } : {}) },
          },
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
        throw new ConflictException('This person handles subjects or has question paper or examiner appointments, so cannot be deleted. Set the status to Relieved or Retired instead.');
      }
      throw error;
    }
  }

  /** Subjects of one year and course, to pick from when giving someone subjects to handle. */
  async subjectOptions(year: number, branchId: number): Promise<SubjectOption[]> {
    const rows = await this.prisma.subject.findMany({
      where: { academicYear: year, branchId },
      orderBy: [{ semesterNo: 'asc' }, { serialNo: 'asc' }, { code: 'asc' }],
      select: { id: true, code: true, name: true, semesterNo: true },
    });
    return rows;
  }

  /* ---------- helpers ---------- */

  /**
   * Makes the person's handling subjects exactly the given list: rows no longer listed are removed and new ones added.
   * Returns whether anything changed. Runs inside the save transaction, so the person and their subjects change together.
   */
  private async syncHandling(tx: Prisma.TransactionClient, staffId: number, wanted: { subjectId: number; section: string }[]): Promise<boolean> {
    const ids = [...new Set(wanted.map((w) => w.subjectId))];
    const found = await tx.subject.count({ where: { id: { in: ids } } });
    if (found !== ids.length) throw new BadRequestException('One of the chosen subjects no longer exists. Reload the screen and choose again.');
    const current = await tx.subjectStaff.findMany({ where: { staffId }, select: { subjectId: true, section: true } });
    const key = (r: { subjectId: number; section: string }) => `${r.subjectId}:${r.section}`;
    const have = new Set(current.map(key));
    const want = new Set(wanted.map(key));
    const same = have.size === want.size && [...want].every((k) => have.has(k));
    if (same) return false;
    await tx.subjectStaff.deleteMany({ where: { staffId } });
    await tx.subjectStaff.createMany({ data: [...want].map((k) => ({ staffId, subjectId: Number(k.split(':')[0]), section: k.slice(k.indexOf(':') + 1) })) });
    return true;
  }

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
    // The subjects this person handles are part of the record the form edits.
    fields.handling = row.subjects.map((s) => ({
      subjectId: s.subject.id,
      academicYear: s.subject.academicYear,
      branch: s.subject.branch.name,
      code: s.subject.code,
      name: s.subject.name,
      section: s.section,
    }));
    return {
      ...fields,
      id: row.id,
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
