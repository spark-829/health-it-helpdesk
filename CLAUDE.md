# CLAUDE.md

Health IT Helpdesk demo (DOH-CHD-CAR Computer Programmer I portfolio piece).
Vite + React + TS + Tailwind 4, Supabase (shared project with the Baguio RMS,
every object prefixed `hd_`), static hosting on GitHub Pages. Fake data only,
no patient data.

Start with `docs/plan.md` (features, screens, roles, design) and
`supabase/migrations/` (schema and access rules).

## Commands

- `npx tsc --noEmit`, `npm test`, `npm run build`

## Rules

- Access rules live in the database (RLS + guard triggers). The app uses the
  publishable key only, never a service key. New tables: RLS, `hd_audit` trigger.
- Schema changes: new idempotent file `supabase/migrations/YYYYMMDDHHMMSS_hd_<what>.sql`. Avoid DROP/DELETE.
- Pure logic in `src/lib/` with a test in `tests/`.
- Saving tokens: read only the files a task needs (Grep, then read ranges);
  never read `package-lock.json`, `node_modules/`, `dist/`; pipe noisy output
  through `tail -n 40`; keep replies short. One feature per thread; small
  fixes skip planner/reviewer; Opus HIGH effort only for security, access
  rules or database work. No big redesigns unless Vic asks.
- No useless whitespace: fold long content, balance column heights.
