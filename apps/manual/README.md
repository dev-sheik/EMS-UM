# EMS User Manual

React 19 + Vite + TypeScript + Tailwind v4 front end, Cloudflare Worker API, **Cloudflare D1** (free tier) database.
No manual text is in the code: menus, articles and search all come from D1 and are edited at `/admin`.

## Run it
```bash
npm run dev          # from this folder, or from the repo root (turbo starts it with the other apps)
```
Creates `.dev.vars` (editor token `dev-token`), applies migrations to a local D1, then starts the API (8787) and
UI (http://localhost:5180). Needs Node 24 (`.nvmrc`); wrangler needs at least 22.19. On older Node only the UI starts.

| Command | What it does |
| --- | --- |
| `npm run build` | Type-check, then build the UI |
| `npm run typecheck` / `npm run lint` | Checks |
| `npm run content:import` (`:remote`) | Load `content/*.md` into the local (or live) D1 |
| `npm run db:remote` | Apply migrations to the live D1 |
| `npm run deploy` | Build and publish the Worker + UI |

## Structure
```
shared/            Zod schemas + types used by both the Worker and React
worker/            Cloudflare Worker: router.ts, routes/ (public, admin), db/queries.ts (all SQL), lib/
src/app/           providers, routes (lazy), app shell, error boundary
src/features/      manual/ (public pages, hooks, api)  admin/ (editor: auth, hooks, components)
src/components/    ui/ (Panel, Button, Field, State) and Markdown
src/lib/ config/   http client, markdown renderer, env
migrations/        D1 schema (0001) and starting menus/articles (0002)
content/           One Markdown manual page per EMS screen (source for content:import)
```

## First-time cloud setup
`npx wrangler d1 create ems-manual` (put the id in `wrangler.toml`), `npx wrangler secret put ADMIN_TOKEN`,
`npm run db:remote`, `npm run content:import:remote`, `npm run deploy`.
