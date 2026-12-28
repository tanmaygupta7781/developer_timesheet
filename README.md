# developer_timesheet (TimeTrack)

Self-reported developer time tracking with weekly timesheet submission, manager/admin approvals, public holiday/weekend locks with per-employee overrides, and scoped CSV reporting.

## Tech Stack

- **Framework:** Next.js 16 (App Router, Turbopack) + React 19 + TypeScript
- **Styling:** Tailwind CSS v4 + shadcn/ui (Base UI)
- **Database:** PostgreSQL + Drizzle ORM
- **Auth:** Auth.js v5 (`next-auth`) Credentials + JWT (`scrypt`)

## Local Setup

1. **Install dependencies** (requires `pnpm` 12+):
   ```bash
   pnpm install
   ```

2. **Configure environment variables:**
   Copy `.env.example` to `.env` and fill in:
   - `DATABASE_URL` (and `DATABASE_URL_UNPOOLED` for migrations/seed if using Neon)
   - `AUTH_SECRET` — generate with:
     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
     ```
   - `SEED_DEFAULT_PASSWORD` (min 8 chars, local/dev only)

3. **Run migrations and seed demo data:**
   ```bash
   pnpm run db:migrate
   pnpm run db:seed
   ```

4. **Start the dev server:**
   ```bash
   pnpm run dev
   ```

## Available Scripts

- `pnpm run dev` — Start local Next.js dev server
- `pnpm run build` / `pnpm run start` — Production build & server
- `pnpm run typecheck` — Run `tsc --noEmit`
- `pnpm run lint` — Run ESLint
- `pnpm run db:generate` / `db:migrate` / `db:check` / `db:studio` / `db:seed` — Drizzle database tasks
