import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import {
  REGISTER_CATEGORIES,
  REGISTER_NO_PATTERN,
  REGISTER_SERIAL_DIGITS,
  REGISTER_SERIAL_MAX,
  type RegisterCategory,
  type RegisterGenerateInput,
  type RegisterGenerateResult,
  type RegisterPrefix,
  type RegisterPreview,
  type RegisterSortDirection,
  type RegisterSortOrder,
} from '@ems/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';

const PREVIEW_ROWS = 200;

const byName = (a: { name: string; admissionNo: string }, b: { name: string; admissionNo: string }) =>
  a.name.trim().localeCompare(b.name.trim(), undefined, { sensitivity: 'base' }) ||
  a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true });
const byAdmission = (a: { name: string; admissionNo: string }, b: { name: string; admissionNo: string }) =>
  a.admissionNo.localeCompare(b.admissionNo, undefined, { numeric: true }) || byName(a, b);

/** The order a run numbers in: by name or by admission number, ascending or descending. */
const comparator = (sortBy: RegisterSortOrder, sortDir: RegisterSortDirection) => {
  const base = sortBy === 'NAME' ? byName : byAdmission;
  return sortDir === 'DESC' ? (a: { name: string; admissionNo: string }, b: { name: string; admissionNo: string }) => base(b, a) : base;
};

const serialText = (n: number) => String(n).padStart(REGISTER_SERIAL_DIGITS, '0');

const categoryOf = (mode: RegisterCategory) => REGISTER_CATEGORIES.find((c) => c.value === mode) ?? REGISTER_CATEGORIES[0];

/** Why `count` students cannot be numbered from `start`: past the end of the mode's range, or of the serial itself. */
function serialProblems(category: (typeof REGISTER_CATEGORIES)[number], start: number, count: number): string[] {
  const last = start + count - 1;
  const problems: string[] = [];
  if (category.end !== null && last > category.end) {
    problems.push(`${category.label} numbers run from ${serialText(category.start)} to ${serialText(category.end)}; numbering ${count} students from ${serialText(start)} would go up to ${serialText(last)}.`);
  }
  if (last > REGISTER_SERIAL_MAX) problems.push(`Numbering ${count} students from ${serialText(start)} would go past ${REGISTER_SERIAL_MAX}.`);
  return problems;
}

/** Giving students their register numbers: a whole branch at a time, or one student by hand. */
@Injectable()
export class RegisterNumbersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  /** The three parts of the prefix. A part that is missing or malformed is left empty and reported as a problem. */
  private async prefixFor(academicYear: number, branchCode: string): Promise<RegisterPrefix> {
    const raw = await this.settings.get('institution.code');
    const institutionCode = typeof raw === 'string' && /^\d{4}$/.test(raw.trim()) ? raw.trim() : '';
    const yearCode = String(academicYear).slice(-2);
    const code = branchCode.trim();
    const branch = /^\d{3}$/.test(code) ? code : '';
    return { institutionCode, yearCode, branchCode: branch, prefix: institutionCode && branch ? `${institutionCode}${yearCode}${branch}` : '' };
  }

  private async branchOf(branchId: number) {
    const branch = await this.prisma.programme.findUnique({ where: { id: branchId }, select: { id: true, kind: true, code: true, name: true } });
    if (branch?.kind !== 'BRANCH') throw new BadRequestException('Choose a branch');
    return branch;
  }

  /** What a run would do, so the prefix and the first numbers can be checked before anything is saved. */
  async preview(academicYear: number, branchId: number, sortBy: RegisterSortOrder, sortDir: RegisterSortDirection, startSerial?: number, mode: RegisterCategory = 'REGULAR'): Promise<RegisterPreview> {
    const branch = await this.branchOf(branchId);
    const parts = await this.prefixFor(academicYear, branch.code);
    const students = await this.prisma.student.findMany({
      where: { academicYear, branchId },
      select: { id: true, name: true, admissionNo: true, registerNo: true, admissionMode: true },
    });

    const category = categoryOf(mode);
    const numbered = students.filter((s) => s.registerNo !== null);
    const pendingByMode = Object.fromEntries(REGISTER_CATEGORIES.map((c) => [c.value, students.filter((s) => s.registerNo === null && s.admissionMode === c.value).length])) as Record<RegisterCategory, number>;
    const pending = students.filter((s) => s.registerNo === null && s.admissionMode === mode);

    // Each mode counts on from the highest serial its own students have; with none yet, from the start of its range.
    let next = category.start;
    if (parts.prefix) {
      for (const s of numbered) {
        if (s.admissionMode !== mode || !s.registerNo?.startsWith(parts.prefix)) continue;
        const serial = Number(s.registerNo.slice(parts.prefix.length));
        if (Number.isInteger(serial) && serial >= next) next = serial + 1;
      }
    }
    const start = startSerial ?? next;

    const problems: string[] = [];
    if (!parts.institutionCode) problems.push('The institution code is not set. Enter the 4-digit code in Institution Settings first.');
    if (!parts.branchCode) problems.push(`The branch code "${branch.code}" is not 3 digits. Correct it under Programmes & Branches first.`);
    if (pending.length > 0) problems.push(...serialProblems(category, start, pending.length));

    const ordered = [...pending].sort(comparator(sortBy, sortDir));
    const rows = ordered.slice(0, PREVIEW_ROWS).map((s, i) => ({
      studentId: s.id,
      admissionNo: s.admissionNo,
      name: s.name,
      registerNo: parts.prefix ? `${parts.prefix}${serialText(start + i)}` : '',
    }));

    return {
      ...parts,
      academicYear,
      branchId,
      branchName: branch.name,
      admissionMode: mode,
      sortBy,
      sortDir,
      startSerial: start,
      totalStudents: students.length,
      alreadyNumbered: numbered.length,
      pendingByMode,
      inMode: students.filter((s) => s.admissionMode === mode).length,
      toNumber: pending.length,
      rows,
      problems,
    };
  }

  /** Numbers every student of the chosen mode of admission in the branch and year who has none yet. All or nothing. */
  async generate(input: RegisterGenerateInput, actorId: number): Promise<RegisterGenerateResult> {
    const branch = await this.branchOf(input.branchId);
    const parts = await this.prefixFor(input.academicYear, branch.code);
    if (!parts.prefix) throw new BadRequestException('The prefix is not complete. Check the institution code and the branch code.');
    if (parts.prefix !== input.confirmedPrefix) {
      throw new ConflictException(`The prefix is now ${parts.prefix}, not ${input.confirmedPrefix}. Check it again before running.`);
    }

    try {
      return await this.prisma.$transaction(async (tx) => {
        const category = categoryOf(input.admissionMode);
        const pending = await tx.student.findMany({
          where: { academicYear: input.academicYear, branchId: input.branchId, registerNo: null, admissionMode: input.admissionMode },
          select: { id: true, name: true, admissionNo: true },
        });
        if (pending.length === 0) throw new BadRequestException(`Every ${category.label.toLowerCase()} student here already has a register number.`);
        const problems = serialProblems(category, input.startSerial, pending.length);
        if (problems.length > 0) throw new BadRequestException(problems.join(' '));
        pending.sort(comparator(input.sortBy, input.sortDir));

        let serial = input.startSerial;
        for (const s of pending) {
          await tx.student.update({ where: { id: s.id }, data: { registerNo: `${parts.prefix}${serialText(serial++)}` } });
        }
        const first = `${parts.prefix}${serialText(input.startSerial)}`;
        const last = `${parts.prefix}${serialText(serial - 1)}`;
        await tx.auditLog.create({
          data: {
            userId: actorId,
            action: 'REGISTER_NUMBERS_GENERATED',
            entity: 'student',
            entityId: `${input.academicYear}/${input.branchId}`,
            details: { prefix: parts.prefix, admissionMode: input.admissionMode, sortBy: input.sortBy, sortDir: input.sortDir, count: pending.length, first, last },
          },
        });
        return { numbered: pending.length, first, last };
      });
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') {
        throw new ConflictException('One of those register numbers is already used by another student. Change the starting number and check again.');
      }
      throw error;
    }
  }

  /** One student, typed in by hand (lateral entry): no sort order, no prefix rule beyond 12 to 14 digits. */
  async setManual(studentId: number, registerNo: string, actorId: number): Promise<{ studentId: number; registerNo: string }> {
    if (!REGISTER_NO_PATTERN.test(registerNo)) throw new BadRequestException('The register number must be 12 to 14 digits');
    const student = await this.prisma.student.findUnique({ where: { id: studentId }, select: { id: true, registerNo: true } });
    if (!student) throw new NotFoundException('Student not found');
    const other = await this.prisma.student.findFirst({ where: { registerNo, id: { not: studentId } }, select: { name: true } });
    if (other) throw new ConflictException(`That register number is already used by ${other.name}.`);
    try {
      await this.prisma.$transaction([
        this.prisma.student.update({ where: { id: studentId }, data: { registerNo } }),
        this.prisma.auditLog.create({
          data: {
            userId: actorId,
            action: 'REGISTER_NUMBER_SET',
            entity: 'student',
            entityId: String(studentId),
            details: { before: student.registerNo, after: registerNo },
          },
        }),
      ]);
    } catch (error) {
      if ((error as { code?: string }).code === 'P2002') throw new ConflictException('That register number is already used by another student.');
      throw error;
    }
    return { studentId, registerNo };
  }
}
