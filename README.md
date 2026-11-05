# EMS: Examination Management System

Web app for examination management, run on a local server and reachable only from the local network.

## Structure

```
apps/client            React 19 + Vite + Tailwind + Redux Toolkit + TanStack Query
apps/server            NestJS 12 + Prisma 7 + PostgreSQL 18
packages/shared        Zod schemas, enums, module catalog, DTO types (used by both apps)
packages/tsconfig      Shared TypeScript configs
packages/eslint-config Shared ESLint configs
```

## What you need installed

| Tool | Version | Check with |
| --- | --- | --- |
| Git | any recent | `git --version` |
| Node.js | 24 (`.nvmrc` pins it) | `node -v` |
| npm | 10.8.3 (comes with Node 24) | `npm -v` |
| Docker Desktop | any recent, running | `docker --version` |

Docker only runs the PostgreSQL 18 database. Nothing else needs to be installed globally.

## First-time setup

Run these once, from the folder you cloned into.

```bash
# 1. Get the code and install packages
git clone https://github.com/srinivasansuit/ems.git
cd ems
npm install

# 2. Create your own settings file
cp .env.example .env            # Windows (cmd): copy .env.example .env
```

Open `.env` and replace `JWT_ACCESS_SECRET` with a long random value. This command prints one:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
```

Never commit `.env`; it is git-ignored. Then:

```bash
# 3. Start the database (PostgreSQL 18 on 127.0.0.1:5435)
npm run db:up

# 4. Create the Prisma client, the tables and the starting data
npm run db:generate
npm run db:deploy
npm run db:seed
```

`npm run db:seed` creates the roles, the menus and modules, and a sign-in called **`admin`**.
The first time it runs it prints a generated password **once**: copy it then. To choose the
password yourself, set `SEED_ADMIN_PASSWORD` for that one command:

```bash
SEED_ADMIN_PASSWORD='choose-a-password' npm run db:seed        # PowerShell: $env:SEED_ADMIN_PASSWORD='...'; npm run db:seed
```

If you lose the password, an administrator can reset it from **Setup → User Privileges**, or you can
recreate the database (see "Start again from scratch" below).

## Run it every day

```bash
npm run db:up        # only if the database container is not already running
npm run dev          # starts the client and the server together
```

| What | Address |
| --- | --- |
| App (open this) | http://localhost:5173 |
| API | http://localhost:4000/api (the app forwards `/api` to it) |
| Health check | http://localhost:4000/api/health |

Sign in as `admin`. Press `Ctrl+C` in the terminal to stop. `npm run db:down` stops the database
(your data is kept in a Docker volume).

The server also listens on the network, so a colleague on the same LAN can open
`http://<your-ip>:5173`. To allow that, add the address to `CORS_ORIGINS` in `.env`.
Do not leave a weak password on `admin` when others can reach your machine.

## After pulling changes from teammates

```bash
git pull
npm install               # if package files changed
npm run db:generate       # regenerates the Prisma client (it is git-ignored)
npm run db:deploy         # applies any new migrations
```

Then restart `npm run dev`. If the server complains that a Prisma type or column is missing, this is
almost always the missing `db:generate` or `db:deploy`.

## Common commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run client and server in watch mode |
| `npm run build` | Build everything through Turborepo |
| `npm run typecheck` | Type-check every package |
| `npm run lint` | Lint every package |
| `npm run db:up` / `db:down` | Start / stop the PostgreSQL container |
| `npm run db:generate` | Regenerate the Prisma client after a schema change or pull |
| `npm run db:deploy` | Apply existing migrations (safe, non-interactive) |
| `npm run db:migrate` | Create a new migration after you edit `schema.prisma` (interactive; run it in a normal terminal) |
| `npm run db:seed` | Sync roles, menus and modules; create `admin` if missing |

Before you push, run `npm run typecheck` and `npm run lint`.

## Browser tests (Playwright)

These drive the real screens in a real browser, against their **own** database (`ems_test`) and their own
ports (server 4100, client 5174), so they never touch your development data or interfere with `npm run dev`.

First time only: `npm run install-browsers -w @ems/automation` (downloads Chromium). Docker and the database
container (`npm run db:up`) must be running. Then:

```bash
npm run test:e2e                              # run everything (about a minute)
cd apps/automation && npx playwright test --ui       # pick and watch tests interactively
cd apps/automation && npx playwright show-report     # open the last HTML report (screenshots, videos, traces)
```

In the UI, click **Projects** at the top of the left panel and tick both `setup` and `chromium`; run
`setup.ts` once first (it creates a read-only user the tests need).

Each run recreates `ems_test` from the migrations, so a new migration is picked up automatically. A failed
test keeps a screenshot, a video and a trace in `apps/automation/test-results`; attach them to the bug report.
Tests live in `apps/automation/tests`; so far they cover Programmes & Branches.

## Changing the database

1. Edit `apps/server/prisma/schema.prisma`.
2. Stop `npm run dev` (the watcher can go stale after schema changes).
3. `npm run db:migrate` and give the migration a short name, then `npm run db:generate`.
4. Start `npm run dev` again and commit the new folder under `apps/server/prisma/migrations`.

## Start again from scratch

This deletes all data in your local database.

```bash
npm run db:down
docker volume rm ems_ems_pgdata      # the volume name is <folder>_ems_pgdata; list with: docker volume ls
npm run db:up
npm run db:deploy
npm run db:seed
```

## Notes for developers

- Prisma schema and migrations live in `apps/server/prisma`. The generated client goes to
  `apps/server/src/generated` (git-ignored).
- The server is ESM (NestJS 12 is ESM-only), so relative imports end in `.js`.
- The module catalog (`packages/shared/src/modules.ts`) is the source of truth for the menus and access
  control. Adding or removing a module there and running `npm run db:seed` updates the database.
- Screens are registered in `apps/client/src/features/modules/screens.ts`; modules without one show a
  "planned but not built yet" page.
- Keep database column names the same as the form field names; fee amounts end in `Fee`.
- Look at an existing screen (for example Staff or Students) and copy its structure for a new one.
- Port 5435 is used for PostgreSQL so it does not clash with another Postgres on 5432.
