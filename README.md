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

## Requirements

- Node 24 and npm 10.8.3 (`.nvmrc` pins 24)
- Docker (for the local PostgreSQL 18 container)

## First-time setup

```bash
npm install
cp .env.example .env        # Windows: copy .env.example .env, then set JWT_ACCESS_SECRET
npm run db:up               # PostgreSQL 18 on 127.0.0.1:5435
npm run db:generate         # generate the Prisma client
npm run db:migrate          # apply migrations
npm run db:seed             # creates user "admin"; the generated password is printed once
npm run build -w @ems/shared
npm run dev                 # client on :5173, server on :4000
```

The client proxies `/api` to the server. Open http://localhost:5173 and check that
the server status card shows the database as `up`.

## Common commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Run client and server in watch mode |
| `npm run build` | Build everything through Turborepo |
| `npm run typecheck` | Type-check every package |
| `npm run lint` | Lint every package |
| `npm run db:migrate` | Create and apply a Prisma migration |

## Notes

- Prisma schema and migrations live in `apps/server/prisma`. The generated client goes to
  `apps/server/src/generated` (git-ignored); run `npm run db:generate` after pulling schema changes.
- The server is ESM (NestJS 12 is ESM-only), so relative imports end in `.js`.
- The module catalog (`packages/shared/src/modules.ts`) is the source of truth for access control.
