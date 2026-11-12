import { BadRequestException, Injectable, NotFoundException, type OnModuleInit } from '@nestjs/common';
import {
  findGroup,
  groupFields,
  groupSchema,
  scopeDefaults,
  SECRET_MASK,
  SETTING_GROUPS,
  type CurrentExam,
  type RateRow,
  type RatesSaveInput,
  type SettingsScope,
  type SettingsScreenResponse,
  type SettingValue,
} from '@ems/shared';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

const SECRET_KEYS = new Set(
  (['institution', 'exam'] as const).flatMap((scope) =>
    SETTING_GROUPS[scope].flatMap((g) => groupFields(g).filter((f) => f.type === 'password').map((f) => f.key)),
  ),
);

const asNumber =(value: { toString(): string } | null): number | null =>
  value === null ? null : Number(value.toString());

@Injectable()
export class SettingsService implements OnModuleInit {
  /** Every setting value, loaded once and cleared whenever something is saved. */
  private cache: Record<string, SettingValue> | null = null;

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Makes sure every setting has a row, so the table always shows the full set with its defaults. Only
   * missing rows are added; values already saved are never touched. New settings added later appear on the next start.
   */
  async onModuleInit(): Promise<void> {
    const defaults = { ...scopeDefaults('institution'), ...scopeDefaults('exam') };
    const data = Object.entries(defaults).map(([key, value]) => ({ key, value: value ?? Prisma.JsonNull }));
    const { count } = await this.prisma.setting.createMany({ data, skipDuplicates: true });
    if (count > 0) this.cache = null;
  }

  private async loadAll(): Promise<Record<string, SettingValue>> {
    if (this.cache) return this.cache;
    const values = { ...scopeDefaults('institution'), ...scopeDefaults('exam') };
    for (const row of await this.prisma.setting.findMany()) {
      if (row.key in values) values[row.key] = row.value as SettingValue;
    }
    this.cache = values;
    return values;
  }

  /** For other modules that need one setting, for example the decimal places in marks. */
  async get(key: string): Promise<SettingValue | undefined> {
    return (await this.loadAll())[key];
  }

  /** Replaces every saved password with a mask so it never reaches the browser. */
  private masked(values: Record<string, SettingValue>): Record<string, SettingValue> {
    const out = { ...values };
    for (const key of SECRET_KEYS) if (out[key]) out[key] = SECRET_MASK;
    return out;
  }

  /** First view of a settings screen: every group's values, plus the rates or cycles table. */
  async screen(scope: SettingsScope): Promise<SettingsScreenResponse> {
    const all = await this.loadAll();
    const values = this.masked(Object.fromEntries(Object.keys(scopeDefaults(scope)).map((key) => [key, all[key] ?? null])));
    return scope === 'institution'
      ? { values, rates: await this.rates() }
      : { values, currentExam: await this.currentExam() };
  }

  async saveGroup(
    scope: SettingsScope,
    groupId: string,
    body: unknown,
    actorId: number,
  ): Promise<Record<string, SettingValue>> {
    const group = findGroup(scope, groupId);
    if (!group || group.kind !== 'form') throw new NotFoundException('Unknown settings group');

    const labels = new Map(groupFields(group).map((f) => [f.key, f.label]));
    const parsed = groupSchema(group).safeParse(body);
    if (!parsed.success) {
      throw new BadRequestException({
        message: 'Validation failed',
        issues: parsed.error.issues.map((issue) => {
          const key = String(issue.path[1] ?? '');
          const label = labels.get(key);
          return { path: issue.path.join('.'), message: label ? `${label}: ${issue.message}` : issue.message };
        }),
      });
    }
    const values = parsed.data.values as Record<string, SettingValue>;
    const current = await this.loadAll();

    if (groupId === 'attendance' && values['attendance.from'] && values['attendance.to'] &&
        (values['attendance.to'] as string) < (values['attendance.from'] as string)) {
      throw new BadRequestException({
        message: 'Validation failed',
        issues: [{ path: 'values.attendance.to', message: 'The end date must not be before the start date' }],
      });
    }

    // A password sent back as the mask means "unchanged".
    for (const key of SECRET_KEYS) if (values[key] === SECRET_MASK) values[key] = current[key] ?? '';
    const imageKeys = new Set(groupFields(group).filter((f) => f.type === 'image').map((f) => f.key));
    // Pictures are large and passwords are secret, so the audit log records only that they were set or removed.
    const forLog = (key: string, v: SettingValue): SettingValue =>
      imageKeys.has(key) ? (v ? '[picture]' : '') : SECRET_KEYS.has(key) ? (v ? '[secret]' : '') : v;
    const changes: Record<string, { before: SettingValue; after: SettingValue }> = {};
    const logged: Record<string, { before: SettingValue; after: SettingValue }> = {};
    for (const [key, after] of Object.entries(values)) {
      if (current[key] !== after) {
        changes[key] = { before: current[key] ?? null, after };
        logged[key] = { before: forLog(key, current[key] ?? null), after: forLog(key, after) };
      }
    }

    if (Object.keys(changes).length > 0) {
      await this.prisma.$transaction([
        ...Object.entries(changes).map(([key, { after }]) =>
          this.prisma.setting.upsert({
            where: { key },
            update: { value: after ?? Prisma.JsonNull, updatedById: actorId },
            create: { key, value: after ?? Prisma.JsonNull, updatedById: actorId },
          }),
        ),
        this.prisma.auditLog.create({
          data: {
            userId: actorId,
            action: 'SETTINGS_UPDATED',
            entity: 'settings',
            entityId: `${scope}/${groupId}`,
            details: logged as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
      this.cache = null;
    }
    return this.masked(Object.fromEntries(Object.keys(values).map((key) => [key, values[key] ?? null])));
  }

  /* ---------- remuneration rates ---------- */

  async rates(): Promise<RateRow[]> {
    const rows = await this.prisma.remunerationRate.findMany({ orderBy: { sortOrder: 'asc' } });
    return rows.map((r) => ({
      dutyKey: r.dutyKey,
      label: r.label,
      unit: r.unit,
      claimHalfDay: asNumber(r.claimHalfDay),
      claimFullDay: asNumber(r.claimFullDay),
      claimPerUnit: asNumber(r.claimPerUnit),
      daHalfDay: asNumber(r.daHalfDay),
      daFullDay: asNumber(r.daFullDay),
    }));
  }

  async saveRates(input: RatesSaveInput, actorId: number): Promise<RateRow[]> {
    const before = await this.rates();
    const known = new Map(before.map((r) => [r.dutyKey, r]));
    const changed = input.rates.filter((r) => {
      const old = known.get(r.dutyKey);
      if (!old) throw new BadRequestException(`Unknown duty "${r.dutyKey}"`);
      return (['claimHalfDay', 'claimFullDay', 'claimPerUnit', 'daHalfDay', 'daFullDay'] as const).some(
        (k) => old[k] !== r[k],
      );
    });

    if (changed.length > 0) {
      await this.prisma.$transaction([
        ...changed.map((r) =>
          this.prisma.remunerationRate.update({
            where: { dutyKey: r.dutyKey },
            data: {
              claimHalfDay: r.claimHalfDay,
              claimFullDay: r.claimFullDay,
              claimPerUnit: r.claimPerUnit,
              daHalfDay: r.daHalfDay,
              daFullDay: r.daFullDay,
            },
          }),
        ),
        this.prisma.auditLog.create({
          data: {
            userId: actorId,
            action: 'RATES_UPDATED',
            entity: 'settings',
            entityId: 'institution/rates',
            details: {
              changes: changed.map((r) => ({ dutyKey: r.dutyKey, before: known.get(r.dutyKey), after: r })),
            } as unknown as Prisma.InputJsonValue,
          },
        }),
      ]);
    }
    return this.rates();
  }

  /* ---------- current exam ---------- */

  /** The exam marked current, or null before one has been set. */
  async currentExam(): Promise<CurrentExam | null> {
    const c = await this.prisma.examCycle.findFirst({ where: { isCurrent: true }, orderBy: { id: 'desc' } });
    return c ? { name: c.name, year: c.year, semester: c.semester, term: c.term } : null;
  }

  /**
   * Makes the given exam current. An earlier exam with the same year, semester and term is reused, so its
   * published results and other records stay attached; otherwise a new one is created.
   */
  async saveCurrentExam(input: CurrentExam, actorId: number): Promise<CurrentExam> {
    const before = await this.currentExam();
    await this.prisma.$transaction(async (tx) => {
      await tx.examCycle.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      const cycle = await tx.examCycle.upsert({
        where: { year_semester_term: { year: input.year, semester: input.semester, term: input.term } },
        update: { name: input.name, isCurrent: true },
        create: { year: input.year, semester: input.semester, term: input.term, name: input.name, isCurrent: true },
      });
      if (JSON.stringify(before) !== JSON.stringify(input)) {
        await tx.auditLog.create({
          data: {
            userId: actorId, action: 'EXAM_CURRENT_CHANGED', entity: 'exam_cycle', entityId: String(cycle.id),
            details: { before, after: input } as unknown as Prisma.InputJsonValue,
          },
        });
      }
    });
    return input;
  }
}
