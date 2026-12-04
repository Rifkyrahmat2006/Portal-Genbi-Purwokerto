# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Project

Portal GenBI Purwokerto — a mobile-first PWA for attendance, activity tracking, social-media reports, achievements, "busyness" records, leaderboard, and printable evaluation reports (rapor) for three GenBI komisariat: UMP, UIN Saizu, and Unsoed. Full product spec: `docs/prd_website_genbi_ump.md`. Project guidelines (in Indonesian): `agent.md`.

Stack: Next.js 16 (App Router, `cacheComponents: true`), React 19, TypeScript, Tailwind CSS v4 (via `@tailwindcss/turbopack`), MariaDB/MySQL via Drizzle ORM + mysql2, zod v4, sharp. Hosted on Hostinger (Node.js web app).

## Commands

```bash
npm run dev      # dev server (localhost:3000)
npm run build    # production build — also the main type-check gate
npm run lint     # eslint (flat config, eslint-config-next)
npm test         # access-control and scoring tests (needs the `genbi_test` database; it is wiped)
npm run db:generate && npm run db:migrate   # after editing src/db/schema.ts
```

Run a single test: `npx tsx --test --test-name-pattern="<name>" tests/akses.test.ts`. Local setup (MariaDB container, `.env.local`, seed, first super admin) is in `README.md`.

## Conventions from agent.md

- All UI text in Bahasa Indonesia. Code comments are also in Indonesian.
- Mobile-first: members get a bottom nav bar on phones; desktop/admin uses a sidebar. Check pages at 390px and 1280px widths.
- Colors: BI dark blue `#003366`, GenBI blue `#0066B3`, background `#F8FAFC`.
- Enforce role checks (`member` / `admin` / `super_admin`) on the server (`src/server/services/`), not just in the UI.
- Write an implementation plan before building a new feature.

## Architecture

There is no row-level security. The browser never talks to the database, so **every server function that reads or writes data must check the actor itself**.

### Layers
- `src/db/`: Drizzle schema (source of truth for types; `src/types/database.ts` derives from it) and the pool. `db()` is lazy so `next build` needs no database. Each connection forces strict `sql_mode` and UTC, because the hosting server is not strict by default.
- `src/server/services/`: all business rules. Each function takes an `Actor` (from the session, never from input), asserts permissions with `server/guard.ts`, and validates input with zod. Services do not import `next/*`, so tests call them directly.
- `src/server/actions/`: thin `"use server"` wrappers returning `ActionResult`; clients use `unwrap()` from `lib/action-result.ts`. Throw `SafeAppError` for user-facing messages; anything else is logged and replaced by a generic message.
- `src/app/api/`: route handlers (upload, file serving, attendance, role/PIN, maps). Wrap them in `withActor()` (`server/route.ts`), which also rejects cross-site and sibling-subdomain requests.

### Campuses
Data is isolated per campus in application code. `profiles.campus_id` decides access:
- **pusat** = `super_admin` with `campus_id` NULL: sees and manages everything.
- **ketua** = `super_admin` with a campus; **admin** = `admin` with a campus: own campus only.
- `campus_id` NULL on events, announcements, polls, and medsos targets means joint (all campuses); only pusat manages those.

Use the helpers instead of checking roles by hand: `canAdminCampus` / `assertCampusAdmin` / `isPusat` (`server/guard.ts`) and `visibleTo` / `ownedBy` / `ownedOrJoint` / `adminScope` (`server/scope.ts`). Pusat pages filter with `?kampus=` (`CampusFilter`).

Fixed campus identity (name, logo, default coordinates) is in `lib/campuses.ts`. Editable data (faculties, programs, divisions, leader name, email domains) is in the database and managed at `/admin/kampus` (`server/services/campus.ts`). Members store copies of faculty/program/division names; renaming or deleting a division moves them.

One-time data changes go through `once()` in `server/seed.ts`, so they never overwrite manual edits.

### Auth
NIM or campus email + PIN, plus optional Google sign-in. `profiles` holds role (member/admin/super_admin) and status (pending/active/inactive/rejected); hashes live apart in `credentials` so profile rows are safe to send to clients. Sessions are random tokens stored hashed in `sessions`, in an httpOnly cookie. Login, registration, PIN change and upload are rate limited (`server/rate-limit.ts`).

Google (`server/google-oauth.ts`, `server/services/google.ts`, `api/auth/google/*`) is authorization code + PKCE. Login only works for accounts the owner linked from Profil (matched by Google `sub`, never by email alone); changing the campus email removes the link. Routes that read optional env vars must call `await connection()`, otherwise the build prerenders them without the variables.

`src/proxy.ts` redirects: no session → `/login`; pending/rejected → `/waiting-approval`; `/admin/*` needs an active admin; `/admin/pengaturan` needs super_admin. It skips `/api/*`.

### Notifications
`server/services/notifications.ts` `notify()` stores one row per recipient (unique `dedupe_key`) and sends Web Push in the background; it never throws into the caller. Pick recipients with `audienceIds()` / `adminIds()`. Reminders (`services/reminders.ts`) run from `GET /api/cron/pengingat`, unauthenticated by design because it is idempotent and rate limited. `web-push` v4 has named exports only. VAPID keys are generated into `app_settings`.

### Pages
`(member)/*` (with `MemberNavShell`), `admin/*` (with `AdminNavShell`; `kampus` and `pengaturan` are super_admin only), and the printable `rapor/[userId]`. Each `page.tsx` is a Server Component: `await connection()`, then `requireMember()` / `requireAdminPage()`, query, and render a client component inside `<Suspense>` (required by `cacheComponents`). Live-ish data uses `hooks/useAutoRefresh.ts`.

### Files
Stored under `UPLOAD_DIR` (outside the app folder, which each deploy overwrites) as `{bucket}/{userId}/{uuid}.{ext}`; the database keeps `{userId}/{uuid}.{ext}`. `/api/upload` checks magic bytes, rejects markup, re-encodes images with sharp (strips EXIF/GPS), and scans PDFs. `/api/files/...` serves them: private buckets to the owner or an admin, avatars to active users. Writes must verify ownership with `assertOwnFile()`.

### Scores
Computed in `server/services/scores.ts` with the pure formula in `server/score-formula.ts`, per campus: the campus's active `scoring_configs` row, and mandatory events/polls of that campus plus joint ones.

### Time
All date logic uses the `Asia/Jakarta` (WIB) timezone. Use the helpers in `lib/event-helpers.ts` and `lib/portal-helpers.ts` (`getWibTodayDate`, `getWibPeriodMonth`, `toJakartaDatetimeLocal`, etc.) rather than raw `Date` methods. The database stores UTC `DATETIME(3)`; `db/columns.ts` exposes ISO strings, and `DATE` columns stay `YYYY-MM-DD`.

### Security headers
`next.config.ts` sets a strict CSP. Any new external origin (tiles, images, APIs) must be added to the matching CSP directive or it will be blocked. The PWA consists of `public/manifest.json` and a pass-through `public/sw.js`, which `PwaInstallPrompt` registers.
