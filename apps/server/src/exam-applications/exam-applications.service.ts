import { Injectable } from '@nestjs/common';
import {
  FEE_NAME,
  paperFee,
  type ApplicationFees,
  type ApplicationFeeLine,
  type ApplicationFilter,
  type ApplicationForm,
  type ApplicationInstitution,
  type ApplicationPaper,
  type ApplicationPicture,
  type ApplicationsData,
  type ApplicationsScreen,
  type RegistrationKind,
} from '@ems/shared';
import { AccessService } from '../access/access.service.js';
import { LookupsService } from '../lookups/lookups.service.js';
import { toCycleOption } from '../nominal-roll/nominal-roll.helpers.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { applicableVersion, loadChain } from '../programmes/versions.js';
import { SettingsService } from '../settings/settings.service.js';

const isoDate = (d: Date | null) => (d === null ? '' : d.toISOString().slice(0, 10));
const asNumber = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const asText = (v: unknown): string => (typeof v === 'string' ? v : '');

const NO_FEES: ApplicationFees = {
  applicationFee: null,
  theoryFee: null,
  practicalRegularFee: null,
  projectVivaFee: null,
  internshipFee: null,
  arrearPerPaperFee: null,
  improvementFee: null,
};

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
      filter: resolved, batches, rollExists: false, cycle: cycle ? toCycleOption(cycle) : null, institution, forms: [], warnings: [], sensitiveHidden,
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
    const { fees, level, branch } = await this.programmeFees(filter.branchId, filter.batchYear);

    const wanted = (kindOfEntry: RegistrationKind) =>
      filter.kind === 'BOTH' || (filter.kind === 'REGULAR' ? kindOfEntry === 'REGULAR' : kindOfEntry !== 'REGULAR');
    const missingAll = new Set<keyof ApplicationFees>();

    const forms: ApplicationForm[] = [];
    for (const rs of roll.students) {
      const entries = rs.subjects.filter((e) => wanted(e.kind) && subjects.has(e.subjectId));
      if (entries.length === 0) continue;
      const papers: ApplicationPaper[] = entries
        .map((e) => {
          const subject = subjects.get(e.subjectId)!;
          const fee = paperFee(
            { kind: e.kind, category: subject.category, examFee: subject.examFee === null ? null : subject.examFee.toNumber(), arrearFee: subject.arrearFee === null ? null : subject.arrearFee.toNumber() },
            fees,
          );
          for (const m of fee.missing) missingAll.add(m);
          return {
            subjectId: subject.id,
            semesterNo: subject.semesterNo,
            code: subject.code,
            title: subject.name,
            kind: e.kind,
            appearance: e.kind === 'REGULAR' ? ('First appearance' as const) : ('Re-appearance' as const),
            fee: fee.amount,
            serial: subject.serialNo ?? 0,
          };
        })
        .sort((a, b) => a.semesterNo - b.semesterNo || a.serial - b.serial || a.code.localeCompare(b.code))
        .map(({ serial: _serial, ...paper }) => paper);

      const lines: ApplicationFeeLine[] = [];
      const applicationFee = fees.applicationFee ?? 0;
      if (fees.applicationFee === null) missingAll.add('applicationFee');
      lines.push({ label: FEE_NAME.applicationFee, papers: 1, amount: applicationFee });
      for (const [label, kinds] of [['Regular papers', ['REGULAR']], ['Arrear papers', ['ARREAR']], ['Improvement papers', ['IMPROVEMENT']]] as const) {
        const group = papers.filter((p) => (kinds as readonly string[]).includes(p.kind));
        if (group.length) lines.push({ label, papers: group.length, amount: Math.round(group.reduce((n, p) => n + p.fee, 0) * 100) / 100 });
      }
      const student = rs.student;
      const regular = papers.some((p) => p.kind === 'REGULAR');
      const repeat = papers.some((p) => p.kind !== 'REGULAR');
      forms.push({
        studentId: student.id,
        name: student.name,
        nameInTamil: student.nameInTamil,
        registerNo: student.registerNo ?? '',
        admissionNo: student.admissionNo,
        regulation: student.regulation,
        programme: level,
        branch,
        dateOfBirth: isoDate(student.dateOfBirth),
        addressLines: sensitiveHidden ? [] : [student.doorNoStreet, student.townTaluk, [student.cityDistrict, student.state].filter(Boolean).join(', '), [student.country, student.pinCode].filter(Boolean).join(' - ')].filter((l) => l.trim() !== ''),
        phone: sensitiveHidden ? '' : student.phone,
        email: sensitiveHidden ? '' : student.email,
        classification: regular && repeat ? 'Regular & Arrear' : regular ? 'Regular' : 'Arrear',
        papers,
        feeLines: lines,
        feeTotal: Math.round(lines.reduce((n, l) => n + l.amount, 0) * 100) / 100,
        hasPhoto: student.photo !== null,
      });
    }

    return {
      ...empty,
      rollExists: true,
      forms,
      warnings: [...missingAll].map((key) => `${FEE_NAME[key]} is not set for ${level}: it counts as zero on the forms.`),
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

  /** The fee structure the batch follows (its branch, else category, else level, in the batch's academic year), with the level's and the branch's names. */
  private async programmeFees(branchId: number, batchYear: number | null): Promise<{ fees: ApplicationFees; level: string; branch: string }> {
    const chain = await loadChain(this.prisma, branchId);
    const year = batchYear ?? new Date().getFullYear();
    const withFees = chain.map((n) => applicableVersion(n.versions, year)).find((v) => v?.fees);
    const stored = (withFees?.fees ?? {}) as Record<string, unknown>;
    const fees: ApplicationFees = { ...NO_FEES };
    for (const key of Object.keys(NO_FEES) as (keyof ApplicationFees)[]) fees[key] = asNumber(stored[key]);
    return { fees, level: chain.find((n) => n.kind === 'LEVEL')?.name ?? '', branch: chain[0]?.name ?? '' };
  }

  /** The institution's name, approvals, address, logos and signatures from Setup → Institution Settings. */
  async institution(): Promise<ApplicationInstitution> {
    const get = async (key: string) => asText(await this.settings.get(key));
    const picture = async (key: string): Promise<ApplicationPicture | null> => {
      const src = await get(`institution.${key}`);
      if (src === '') return null;
      const width = asNumber(await this.settings.get(`institution.${key}Width`)) ?? 80;
      const height = asNumber(await this.settings.get(`institution.${key}Height`)) ?? 80;
      return { src, width, height };
    };
    const place = [await get('institution.location'), await get('institution.state')].filter(Boolean).join(', ');
    const pin = await get('institution.pincode');
    const address = [await get('institution.address'), [place, pin].filter(Boolean).join(' - ')].filter(Boolean).join(', ');
    return {
      name: await get('institution.name'),
      affiliation: await get('institution.affiliation'),
      approval: await get('institution.approval'),
      accreditation: await get('institution.accreditation'),
      address,
      logoLeft: await picture('logoLeft'),
      logoRight: await picture('logoRight'),
      principalSignature: (await get('institution.principalSignature')) || null,
      coeSignature: (await get('institution.coeSignature')) || null,
    };
  }
}
