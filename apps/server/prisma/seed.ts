import { randomBytes } from 'node:crypto';
import { resolve } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import { config } from 'dotenv';
import { MENUS } from '@ems/shared';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { DUTIES, ROLES } from './seed-data.js';

config({ path: resolve(import.meta.dirname, '../../../.env'), quiet: true });

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
});

/** Menus and modules always follow the catalog in @ems/shared. */
async function seedCatalog() {
  let sortOrder = 0;
  for (const [menuIndex, menu] of MENUS.entries()) {
    const row = await prisma.menu.upsert({
      where: { key: menu.key },
      update: { name: menu.name, sortOrder: menuIndex },
      create: { key: menu.key, name: menu.name, sortOrder: menuIndex },
    });
    for (const m of menu.modules) {
      const data = {
        menuId: row.id,
        code: m.code,
        name: m.name,
        type: m.type,
        route: `/${menu.key}/${m.key}`,
        showInNav: 'showInNav' in m ? m.showInNav : true,
        sortOrder: sortOrder++,
      };
      await prisma.module.upsert({ where: { key: m.key }, update: data, create: { key: m.key, ...data } });
    }
  }
  // A module taken out of the catalog is removed here too; its access rows go with it.
  const keys = MENUS.flatMap((menu) => menu.modules.map((m) => m.key));
  const removed = await prisma.module.deleteMany({ where: { key: { notIn: keys } } });
  console.log(`Seed: catalog synced (${MENUS.length} menus${removed.count ? `, ${removed.count} removed module(s)` : ''}).`);
}

/** Roles are created once; an existing role keeps whatever was edited in the app. */
async function seedRoles() {
  const modules = await prisma.module.findMany({ select: { id: true, key: true } });
  const idByKey = new Map(modules.map((m) => [m.key, m.id]));

  for (const role of ROLES) {
    const existing = await prisma.role.findUnique({ where: { name: role.name } });
    if (existing) continue;
    const created = await prisma.role.create({
      data: {
        name: role.name,
        description: role.description,
        isSystem: role.isSystem,
        grantsAll: role.grantsAll,
      },
    });
    const rows = Object.entries(role.grants).map(([key, level]) => ({
      roleId: created.id,
      moduleId: idByKey.get(key)!,
      level,
    }));
    if (rows.length) await prisma.roleAccess.createMany({ data: rows });
    console.log(`Seed: created role "${role.name}" (${rows.length} grants).`);
  }
}

/** Duty rows are created if missing; amounts entered in the app are never overwritten. */
async function seedRates() {
  for (const [index, duty] of DUTIES.entries()) {
    await prisma.remunerationRate.upsert({
      where: { dutyKey: duty.dutyKey },
      update: { label: duty.label, unit: duty.unit, sortOrder: index },
      create: { ...duty, sortOrder: index },
    });
  }
  console.log(`Seed: ${DUTIES.length} duty rates synced.`);
}

async function seedAdmin() {
  let admin = await prisma.user.findUnique({ where: { loginId: 'admin' } });
  if (!admin) {
    const generated = !process.env.SEED_ADMIN_PASSWORD;
    const password = process.env.SEED_ADMIN_PASSWORD ?? randomBytes(12).toString('base64url');
    admin = await prisma.user.create({
      data: { loginId: 'admin', name: 'Administrator', passwordHash: await bcrypt.hash(password, 12) },
    });
    console.log('Seed: created user "admin".');
    if (generated) console.log(`Seed: initial password (shown once): ${password}`);
  }

  const superRole = await prisma.role.findUniqueOrThrow({ where: { name: 'Super Administrator' } });
  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: admin.id, roleId: superRole.id } },
    update: {},
    create: { userId: admin.id, roleId: superRole.id },
  });
}

async function main() {
  await seedCatalog();
  await seedRoles();
  await seedRates();
  await seedAdmin();
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
