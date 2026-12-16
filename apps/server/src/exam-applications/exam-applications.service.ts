import { Injectable } from '@nestjs/common';
import {
  applicationFeeFor,
  applicationFeeSummary,
  FEE_NAME,
  paperFee,
  type ApplicationFees,
  type ApplicationFeeLine,
  type ApplicationFilter,
  type ApplicationForm,
  type ApplicationInstitution,
  type ApplicationPaper,
  type SubjectCategory,
  type ApplicationsData,
  type ApplicationsScreen,
  type RegistrationKind,
} from '@ems/shared';
import { AccessService } from '../access/access.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SettingsService } from '../settings/settings.service.js';
import { loadInstitution, loadProgrammeFees } from './programme-fees.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));

/** Examination application forms: one per student of a cycle, batch and branch, worked out from the saved nominal roll. */
@Injectable()
export class ExamApplicationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly lookups: LookupsService,
    private readonly settings: SettingsService,
    private readonly access: AccessService,
  ) {}

  /** First view: the filter choices plus the forms for the starting filter, in one response. */
  async screen(userId: number, cycleId?: number, batchYear?: number, branchId?: number): Promise<ApplicationsScreen> {
    const [cycles, branches] = await Promise.all([
      this.prisma.examCycle.findMany({ orderBy: [{ year: 'desc' }, { semester: 'asc' }, { term: 'asc' }] }),
      this.lookups.branches(),
    ]);
    const chosen = cycles.find((c) => c.id === cycleId) ?? cycles.find((c) => c.isCurrent) ?? cycles[0];
    const branch = branches.find((b) => b.id === branchId)?.id ?? branches[0]?.id ?? null;
    const data = await this.forms(userId, { cycleId: chosen?.id ?? null, batchYear: batchYear ?? null, branchId: branch, kind: 'BOTH' });
    return { ...data, cycles: cycles.map(toCycleOption), branches };
  }

  /**
   * The forms for a cycle, batch and branch. Regular lists the regular papers of students who have any, Arrear lists the
   * arrear and improvement papers, and Both lists every paper on one form per student.
   */
  async forms(userId: number, filter: ApplicationFilter): Promise<ApplicationsData> {
    const batches = await this.batchesOf(filter.branchId);
    const cycle = filter.cycleId === null ? null : await this.prisma.examCycle.findUnique({ where: { id: filter.cycleId } });
    const batchYear = filter.batchYear ?? batches.find((b) => cycle === null || b <= cycle.year) ?? batches[0] ?? null;
    const resolved: ApplicationFilter = { ...filter, batchYear };
    const institution = await this.institution();
    const map = await this.access.getAccessMap(userId);
    const sensitiveHidden = map['exam-application-forms'] !== 'FULL';
    const empty: ApplicationsData = {
      filter: resolved, batches, rollExists: false, cycle: cycle ? toCycleOption(cycle) : null, institution, rates: null, forms: [], warnings: [], sensitiveHidden,
    };
    if (cycle === null || filter.branchId === null || batchYear === null) return empty;

    const roll = await this.prisma.nominalRoll.findUnique({
      where: { cycleId_batchYear_branchId: { cycleId: cycle.id, batchYear, branchId: filter.branchId } },
      include: {
        students: {
          include: { student: { include: { photo: { select: { studentId: true } } } }, subjects: true },
          orderBy: [{ student: { section: 'asc' } }, { student: { rollNo: 'asc' } }, { student: { admissionNo: 'asc' } }],
        },
      },
    });
    if (!roll) return empty;

    const subjectIds = [...new Set(roll.students.flatMap((s) => s.subjects.map((x) => x.subjectId)))];
    const subjects = new Map(
      (await this.prisma.subject.findMany({ where: { id: { in: subjectIds } } })).map((s) => [s.id, s]),
    );
    const { fees, level, branch, semesters } = await loadProgrammeFees(this.prisma, filter.branchId, batchYear);

    const wanted = (kindOfEntry: RegistrationKind) =>
      filter.kind === 'BOTH' || (filter.kind === 'REGULAR' ? kindOfEntry === 'REGULAR' : kindOfEntry !== 'REGULAR');
    const missingAll = new Set<keyof ApplicationFees>();
    const noSubjectFee = new Set<string>();

    const forms: ApplicationForm[] = [];
    for (const rs of roll.students) {
      const entries = rs.subjects.filter((e) => wanted(e.kind) && subjects.has(e.subjectId));
      if (entries.length === 0) continue;
      const papers: (ApplicationPaper & { category: SubjectCategory; serial: number })[] = entries
        .map((e) => {
          const subject = subjects.get(e.subjectId)!;
          const fee = paperFee(
            { kind: e.kind, category: subject.category, quota: rs.student.admissionQuota, examFee: subject.examFee?.toNumber() ?? null, arrearFee: subject.arrearFee?.toNumber() ?? null },
            fees,
          );
          for (const m of fee.missing) missingAll.add(m);
          if (fee.noSubjectFee) noSubjectFee.add(subject.code);
          return {
            subjectId: subject.id,
            semesterNo: subject.semesterNo,
            code: subject.code,
            title: subject.name,
            kind: e.kind,
            appearance: e.kind === 'REGULAR' ? ('First appearance' as const) : ('Re-appearance' as const),
            fee: fee.amount,
            category: subject.category,
            serial: subject.serialNo ?? 0,
          };
        })
        .sort((a, b) => a.semesterNo - b.semesterNo || a.serial - b.serial || a.code.localeCompare(b.code));

      const student = rs.student;
      // Students of the 7.5% government school quota pay no regular fees; arrears are still charged.
      const feeExempt = student.admissionQuota === 'SEVEN_POINT_FIVE' ? '7.5%' : '';
      const { summary, missing } = applicationFeeSummary(papers, fees, { exempt: feeExempt !== '', finalSemester: semesters !== null && rs.semesterNo >= semesters });
      for (const m of missing) missingAll.add(m);
      const lines: ApplicationFeeLine[] = [];
      const application = applicationFeeFor(entries.map((e) => ({ category: subjects.get(e.subjectId)!.category })), rs.student.admissionQuota, fees);
      for (const m of application.missing) missingAll.add(m);
      lines.push({ label: FEE_NAME.applicationFee, papers: 1, amount: application.amount });
      for (const [label, kinds] of [['Regular papers', ['REGULAR']], ['Arrear papers', ['ARREAR']], ['Improvement papers', ['IMPROVEMENT']]] as const) {
        const group = papers.filter((p) => (kinds as readonly string[]).includes(p.kind));
        if (group.length) lines.push({ label, papers: group.length, amount: Math.round(group.reduce((n, p) => n + p.fee, 0) * 100) / 100 });
      }
      const regular = papers.some((p) => p.kind === 'REGULAR');
      const repeat = papers.some((p) => p.kind !== 'REGULAR');
      // "S/O" or "D/O" before a parent's name by the student's gender; "C/O" for any other guardian.
      const relation = student.guardianRelation.trim().toLowerCase();
      const prefix = relation === 'guardian' || !student.gender ? 'C/O' : student.gender === 'FEMALE' ? 'D/O' : 'S/O';
      forms.push({
        studentId: student.id,
        name: student.name,
        nameInTamil: student.nameInTamil,
        registerNo: student.registerNo ?? '',
        admissionNo: student.admissionNo,
        regulation: student.regulation,
        programme: level,
        branch,
        semesterNo: rs.semesterNo,
        dateOfBirth: isoDate(student.dateOfBirth),
        aadhaarNo: sensitiveHidden ? '' : student.aadhaarNo,
        guardianLine: sensitiveHidden || student.guardianName.trim() === '' ? '' : `${prefix} ${student.guardianName.trim()}`,
        addressLines: sensitiveHidden ? [] : [student.doorNoStreet, student.townTaluk, student.cityDistrict].filter((l) => l.trim() !== ''),
        state: sensitiveHidden ? '' : student.state,
        pinCode: sensitiveHidden ? '' : student.pinCode,
        phone: sensitiveHidden ? '' : student.phone,
        email: sensitiveHidden ? '' : student.email,
        classification: regular && repeat ? 'Regular & Arrear' : regular ? 'Regular' : 'Arrear',
        feeExempt,
        papers: papers.map(({ serial: _serial, category: _category, ...paper }) => paper),
        feeLines: lines,
        fees: summary,
        feeTotal: summary.total,
        hasPhoto: student.photo !== null,
      });
    }

    return {
      ...empty,
      rollExists: true,
      rates: fees,
      forms,
      warnings: [
        ...[...missingAll].map((key) => `${FEE_NAME[key]} is not set for ${level}: it counts as zero on the forms.`),
        ...(noSubjectFee.size > 0
          ? [`The exam or arrear fee is not set under Setup → Subjects for ${[...noSubjectFee].sort().join(', ')}: it counts as zero on the forms.`]
          : []),
      ],
    };
  }

  /** The photos of the students on these forms as data URLs, in one call, for printing. */
  async photos(filter: ApplicationFilter): Promise<Record<number, string>> {
    if (filter.cycleId === null || filter.batchYear === null || filter.branchId === null) return {};
    const rows = await this.prisma.studentPhoto.findMany({
      where: { student: { rollEntries: { some: { roll: { cycleId: filter.cycleId, batchYear: filter.batchYear, branchId: filter.branchId } } } } },
    });
    return Object.fromEntries(rows.map((p) => [p.studentId, `data:${p.contentType};base64,${Buffer.from(p.data).toString('base64')}`]));
  }

  /* ---------- helpers ---------- */

  private async batchesOf(branchId: number | null): Promise<number[]> {
    if (branchId === null) return [];
    const rows = await this.prisma.student.findMany({ where: { branchId }, distinct: ['academicYear'], select: { academicYear: true }, orderBy: { academicYear: 'desc' } });
    return rows.map((r) => r.academicYear);
  }


  /** The institution's name, approvals, address, logos and signatures from Setup → Institution Settings. */
  institution(): Promise<ApplicationInstitution> {
    return loadInstitution(this.settings);
  }
}
