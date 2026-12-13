# Health IT Helpdesk (demo)

A small, working demo of the support desk a regional health office **Computer Programmer I** would run: log calls and portal tickets from health facilities, record site visits and trainings, validate username and password requests and endorse them to KMITS, monitor eFHSIS submission compliance, keep a searchable FAQ, and produce the monthly report of queries and actions with unit head approval.

- Demo only. Facilities, people and numbers are **fictional**. **No patient data** is stored anywhere.
- Not affiliated with the Department of Health (DOH). No DOH logos, seals or branding.
- Live site: https://<your-github-user>.github.io/health-it-helpdesk/ (GitHub Pages, hash routes such as `#/tickets`).

## Duties to features

| Duty | Feature |
| --- | --- |
| 1 Oversee iClinicSys / iHOMIS rollout | Facilities page: systems, EMR status (Not started, Installed, Trained, Live), per-province rollout bar |
| 2 Hospital readiness for iHOMIS | Readiness checklist on hospital facility pages, score % |
| 3 Orient and train staff | Visits of type Training with persons trained; totals in report |
| 4 Install systems | Visits of type Installation; EMR status |
| 5 Visits, troubleshooting, monitoring | Site visits log + tickets |
| 6 Validate username/password requests, endorse to KMITS | Account requests: 3-point validation, endorse (printable endorsement list), issue |
| 7 eFHSIS compliance | Facility x month grid, on time / late / missing, compliance % by province, follow-up list |
| 8 Phone calls and FAQs | "Log a call" ticket form, FAQ base, suggested articles while typing, "Save as FAQ" |
| 9 Monthly report of all queries and actions | Monthly report page, printable, full list of queries and actions |
| 10 Service statistics, subject to approval | Stats + CSV; report goes Draft -> For approval -> Approved by unit head |

## Demo accounts

Password for all: `Helpdesk@2026` (the login page has one-click "Try as" buttons).

| Email | Who |
| --- | --- |
| `ict.support@helpdesk-demo.test` | Rafael Dumalo, Computer Programmer I (agent) |
| `ict.support2@helpdesk-demo.test` | Joanna Bayangan, Computer Programmer I (agent) |
| `ictmu.head@helpdesk-demo.test` | Marites Lagman, ICT unit head (supervisor, approves reports) |
| `rhu.latrinidad@helpdesk-demo.test` | Nurse focal, RHU La Trinidad (facility) |
| `hospital.bauko@helpdesk-demo.test` | IT focal, District Hospital Bauko (facility) |

## Stack

- Vite, React 19, TypeScript (strict), Tailwind CSS 4, `react-router` with a hash router (GitHub Pages has no server rewrites).
- Supabase (Postgres, Auth, RLS) through `@supabase/supabase-js` with the public publishable key. No service key is ever used.
- No chart or UI library: CSS bars only. Pages are lazy-loaded.
- Vitest for the pure logic in `src/lib/` (SLA, eFHSIS dates and compliance, report aggregation, readiness score).
- GitHub Actions: `ci.yml` (type check, tests, build on pull requests) and `deploy.yml` (build and publish to GitHub Pages on push to `main`).

## How access rules work

All rules live in the database, in `supabase/migrations/20261214000100_hd_schema.sql`; the app never relies on the UI for security.

- Row level security on every `hd_` table. Roles come from `hd_profiles.role`: `agent` and `supervisor` (staff) and `facility`.
- Facility users only see their own facility's tickets, public replies (never internal notes), account requests and eFHSIS rows, and can only create tickets, replies and account requests.
- Guard triggers enforce ticket assignment, SLA targets, account request status transitions (including the three validation checks) and report approval (only the unit head approves). The UI only offers valid transitions.
- Audit triggers write every change to `hd_audit_log` (staff read only). Nothing can be deleted.
- This project shares a Supabase project with another app: helpdesk users have no row in the other app's profiles, and the reverse, so each app refuses the other's users.

## Local development

```bash
npm ci
npm run dev        # http://localhost:5173/health-it-helpdesk/
npx tsc --noEmit   # type check
npm test           # unit tests
npm run build      # production build into dist/
```

`VITE_SUPABASE_URL` and `VITE_SUPABASE_KEY` can override the built-in public demo values (`src/lib/config.ts`).

## License

All rights reserved, for evaluation only. See [LICENSE](LICENSE). Copyright 2026 Vicson Yaris.
