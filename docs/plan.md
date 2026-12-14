# Health IT Helpdesk demo: build plan

## Goal

A small, working demo of the support desk a DOH-CHD-CAR **Computer Programmer I**
would run: log calls and portal tickets from health facilities (RHU, Health
Center, BHS, Hospital), record site visits and trainings, validate
username/password requests and endorse them to KMITS, monitor eFHSIS
submission compliance, keep a searchable FAQ, and generate the monthly report
of queries and actions plus service statistics, with approval by the unit head.

Demo only: fictional facilities, people and numbers. **No patient data
anywhere.** Not affiliated with DOH; no logos, seals or DOH branding.

## Duties to features (job notice, Computer Programmer I)

| Duty | Feature |
| --- | --- |
| 1 Oversee iClinicSys / iHOMIS rollout | Facilities page: systems, EMR status (Not started, Installed, Trained, Live), per-province rollout bar |
| 2 Hospital readiness for iHOMIS | Readiness checklist on hospital facility pages, score % |
| 3 Orient and train staff | Visits of type Training with persons trained; totals in report |
| 4 Install systems | Visits of type Installation; EMR status |
| 5 Visits, troubleshooting, monitoring | Site visits log + tickets |
| 6 Validate username/password requests, endorse to KMITS | Account requests: 3-point validation, endorse (printable endorsement list), issue |
| 7 eFHSIS compliance | Facility x month grid, on time / late / missing, compliance % by province, follow-up list |
| 8 Phone calls and FAQs | "Log a call" ticket form, FAQ base, suggested articles while typing, "Save reply as FAQ" |
| 9 Monthly report of all queries and actions | Monthly report page, printable, full list of queries and actions |
| 10 Service statistics, subject to approval | Stats + CSV; report goes Draft -> For approval -> Approved by unit head |

## Stack

- Vite + React 19 + TypeScript (strict) + Tailwind CSS 4 (`@tailwindcss/vite`),
  `react-router` with **HashRouter** (GitHub Pages has no server rewrites).
- `@supabase/supabase-js` in the browser with the public publishable key.
  All access rules are in the database (RLS + guard triggers in
  `supabase/migrations/20261214000100_hd_schema.sql`); the app never holds a
  service key. Read that file for exact columns, statuses and rules.
- No chart library: CSS bars. No UI kit. Keep the bundle small.
- Vitest for pure logic in `src/lib/`.
- Hosting: GitHub Pages via Actions (`.github/workflows/deploy.yml`); `ci.yml`
  on pull requests runs `npm ci`, type check, tests, build. Vite `base` is
  `/health-it-helpdesk/`.

Config (`src/lib/config.ts`): `SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL ??
"https://zocbkfargjtueqnqgumf.supabase.co"`, `SUPABASE_KEY = ... ??
"sb_publishable_x4J0KnJdLGi1oQR92DfNCQ_8iV0frG3"` (public values).

## Roles (from `hd_profiles.role`)

- `agent`: ICT support (the Computer Programmer). Everything except approving reports.
- `supervisor`: ICT unit head. Everything, plus approve or return the monthly report.
- `facility`: a facility's focal person. Sees only their facility: submit and
  follow their tickets (public replies only, never internal notes), request
  accounts, see their eFHSIS status, read the FAQ.

On sign-in, load the profile from `hd_profiles` (id = user id). No row or
`is_active = false` -> sign out and show "This account has no helpdesk access".

Demo accounts, password `Helpdesk@2026` (shown on the login page with
one-click "Try as" buttons):

| Email | Who |
| --- | --- |
| `ict.support@helpdesk-demo.test` | Rafael Dumalo, Computer Programmer I (agent) |
| `ict.support2@helpdesk-demo.test` | Joanna Bayangan, Computer Programmer I (agent) |
| `ictmu.head@helpdesk-demo.test` | Marites Lagman, ICT unit head (supervisor) |
| `rhu.latrinidad@helpdesk-demo.test` | Nurse focal, RHU La Trinidad (facility) |
| `hospital.bauko@helpdesk-demo.test` | IT focal, District Hospital Bauko (facility) |

## Screens (UX modelled on Zendesk / Freshdesk agent workspace)

Layout: left sidebar (icon + label, collapses to a top bar with a menu button
under 900px) and a slim top bar (search tickets by number or subject, user
menu with role and Sign out). A thin notice strip at the very top, always:
"Demo with fictional data. Not an official DOH system."

Staff sidebar: Home, Tickets, Site visits, Account requests, eFHSIS, FAQ,
Reports, Facilities. Facility sidebar: Home, Submit a request, Account
requests, eFHSIS status, FAQ.

1. **Login** `/login`: email + password form, and a compact "Try a demo
   account" list (5 buttons, each with the role in one line). Short "What this
   demo shows" list of the 10 duties beside it (folded on phones).
2. **Home (staff)** `/`: KPI tiles in one row (Open tickets, Unassigned,
   Overdue SLA, Account requests to validate, eFHSIS compliance last month %,
   Visits this month), then two balanced columns: "Your queue" (assigned to
   me, open/pending, oldest SLA first, max 8) and "Needs attention"
   (unassigned new tickets + overdue). Each tile links to the filtered list.
   **Home (facility)**: their open tickets, account requests, last 3 months
   eFHSIS status, "Submit a request" button.
3. **Tickets** `/tickets`: view tabs like Zendesk: Your open, Unassigned, All
   open (New+Open+Pending), Pending, Solved (last 30 days), All. Filters:
   system, priority, province, text. Table: #id, subject (bold) + facility
   below, system, priority, status pill, assignee, SLA (time left or "Overdue
   2h", red when breached; for solved show "Met"/"Missed"), updated
   (relative). Page size 25 with "Show more". Button "Log a call".
4. **New ticket** `/tickets/new`: staff "Log a call": facility (searchable
   select, shows type + municipality), caller name, channel (default Phone),
   system, category, priority, subject, description. Facility users: same
   minus facility/channel/priority. While typing the subject (debounced 300ms,
   3+ chars) show "Suggested answers" from the FAQ (`fts` websearch); clicking
   one opens it inline (and calls `hd_faq_viewed`). This is ticket deflection.
5. **Ticket** `/tickets/:id`: two columns. Left: subject, requester +
   facility + channel + created; description; conversation (public replies
   white, internal notes pale yellow labelled "Internal note"); composer with
   tabs "Public reply" / "Internal note" (facility users: reply only), "Insert
   FAQ answer" picker for staff. Submit buttons: "Submit as Open/Pending/Solved"
   (staff split button or select + button). Right panel: status, priority,
   assignee (staff list; "Take it" link), system, category, Save; SLA box
   (first response due/met, resolution due/met); facility card (type,
   systems, EMR status, contact, last visit date, link); "Save as FAQ"
   (prefills FAQ editor with subject and last public reply, sets
   `source_ticket_id`); History (folded): `hd_audit_log` rows for this ticket.
6. **Site visits** `/visits`: list (date, facility, type, systems, persons
   trained, staff) with filters (type, province, month) + "Log a visit" form
   in a side panel (facility, date, type, systems checkboxes, purpose,
   findings, actions taken, persons trained (Training only), optional ticket #).
   Row click expands details inline.
7. **Account requests** `/accounts`: tabs by status (To validate =
   Submitted, Validated, Endorsed to KMITS, Issued, Returned, All). Row click
   opens a side panel: applicant, position, facility, system, type; the three
   checks as checkboxes (employment verified, office head approval verified
   on the signed form, finished system orientation); actions depend on status (Validate, Return
   with reason, Endorse to KMITS or Issue (eFHSIS is delegated:
   `hd_is_delegated`), Mark issued). Never store or show passwords: show
   "Credentials are released by KMITS directly to the applicant." Button
   "Print endorsement" on the Validated tab: printable page listing the
   validated non-delegated requests (`/accounts/endorsement`), then a button to
   mark them all Endorsed. Facility users: their requests + "New request" form.
   The form follows the KMITS ICT Account Request Form (KMITS-ICTARF): request
   type (Add account, Edit information, Delete/disable account, Password
   reset), employee ID, employment status, office head name and approval date.
   See "DOH process alignment (demo)".
8. **eFHSIS** `/efhsis`: grid rows = facilities (grouped by province), columns
   = last 6 reporting months, each cell shows M1 and M2 as small marks: green
   On time, amber Late, red Missing, grey Not due yet. Due date = 15th of the
   month after the period (`src/lib/efhsis.ts`). Top: compliance % per month
   and per province (on-time / due). Filter province. Click a cell (staff) to
   record or edit a submission date. Below or in a tab: "Follow up" list of
   facilities with missing reports past due, with contact person and phone.
9. **FAQ** `/faq`: big search box (fts), chips per system, answers folded
   (accordion), most viewed first when no search. Staff: Edit, New article,
   Unpublish, shows views and source ticket.
10. **Reports** `/reports`: month picker (default last full month).
    "Monthly report of queries and actions" with: totals (tickets received,
    solved, still open, first response SLA met %, resolution SLA met %, median
    resolution hours), tables by system, category, channel, province; top 5
    facilities; visits by type and persons trained; account requests by status;
    eFHSIS compliance; then the full list of queries and actions (ticket #,
    date, facility, system, subject, action taken = last public reply,
    status). Approval bar at top: status Draft / For approval / Approved
    (`hd_monthly_reports`), "Send for approval" (agent, freezes `summary`),
    "Approve" / "Return" (supervisor). Approved shows "Approved by X on date".
    "Print" (print CSS, A4, addressed "To: the Regional Director, through the
    Field Implementation and Coordination Team") and "Download CSV" (service
    statistics). Pure aggregation in `src/lib/report.ts` from rows of that month.
11. **Facilities** `/facilities` and `/facilities/:id`: list with type,
    province, systems, EMR status, open tickets, last visit; rollout bar per
    province (Live/Trained/Installed/Not started). Facility page: details,
    readiness checklist (hospitals; items in `src/lib/readiness.ts`, saves
    `readiness` jsonb + `readiness_updated_at`, shows score %), recent tickets,
    visits, eFHSIS last 6 months, account requests.

Data loading: query only what a screen shows (`select` named columns,
`range` paging, filters in the query). Map names via one cached load of
`hd_facilities` and staff `hd_profiles` per session.

## Pure logic (`src/lib/`, each with a test in `tests/`)

- `sla.ts`: `slaState(ticket, now)` -> { label, breached, met } for first
  response and resolution, using `first_response_due`, `resolve_due`,
  `first_response_at`, `solved_at`.
- `efhsis.ts`: `dueDate(period)`, `cellStatus(period, submittedOn | null, today)`
  -> 'on_time' | 'late' | 'missing' | 'not_due', `complianceRate(cells)`.
- `report.ts`: `buildMonthlyReport({tickets, comments, visits, accounts, efhsis, facilities}, month)`
  -> plain object used by the report page, the frozen `summary`, and CSV.
  `toCsv(report)`.
- `readiness.ts`: checklist items (8 items: server or host PC, workstations,
  stable internet, UPS/power backup, LAN cabling, trained encoders, data
  migration plan, IT focal person named) and `readinessScore(obj)`.
- `format.ts`: relative time, dates in Asia/Manila (`Intl` with fixed timeZone).

## Design

Staff tool, dense like Zendesk but readable: base 16px, tables 15px, row
height ~44px, 8px spacing grid. Palette (not DOH branding): primary
`#0e6378` (buttons, links, 6.9:1 on white), primary-dark `#0a4a5a`, page
`#f5f7f8`, line `#d6dde2`, ink `#1f2a33`, muted `#4a5a66`; status pills: New
`#b42318` on `#fde8e7`, Open `#0e6378` on `#e0f1f5`, Pending `#7a4b00` on
`#fff1d6`, Solved `#1d6b3a` on `#e3f4e8`, Closed `#4a5a66` on `#eef1f3`.
Priority: Urgent red, High orange, Normal/Low neutral text. All text >= 4.5:1.
Visible focus rings, labels on every input, keyboard reachable, buttons say
what they do. No useless whitespace: columns end at about the same height,
long lists folded or paged, no big empty areas. Phones (375px): tables become
stacked cards, side panels become full-screen sheets. Print CSS for the report
and endorsement pages (hide navigation).

## Files

`index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`,
`src/main.tsx`, `src/app.tsx` (routes), `src/index.css` (Tailwind + tokens),
`src/lib/{config,supabase,auth,data,sla,efhsis,report,readiness,format,types}.ts`,
`src/components/` (Layout, Sidebar, StatusPill, PriorityTag, KpiTile,
SidePanel, FacilitySelect, EmptyState, Fold), `src/pages/` one file per
screen, `tests/*.test.ts`, `.github/workflows/{ci,deploy}.yml`, `README.md`.

## Tests

Vitest for `sla`, `efhsis`, `report`, `readiness`. `npx tsc --noEmit`,
`npm test`, `npm run build` must pass. Access rules are tested in SQL by the
main session (impersonating each role).

## Risks

- Public demo accounts can write: RLS limits damage to `hd_` tables; no deletes.
- Shared Auth project with RMS: helpdesk users have no `rms_profiles` row and
  RMS users have no `hd_profiles` row, so each app refuses the other's users.
- GitHub Pages is static: deep links use `#/`.

## DOH process alignment (demo)

- KMITS-ICTARF: the head's approval (name and date) comes before ICT
  validation; validation then endorsement to KMITS, target 3 working days from
  endorsement to issue (overdue flag in the list and panel).
- The employee ID is write-only: stored in `employee_id` (no client read grant),
  shown as `employee_id_masked` (`****` plus the last 3 characters). It never
  reaches `hd_audit_log`. New app selects must never list `employee_id`.
- NHFR: every facility has a fictional code `NHFR-DEMO-nnnnn`. Without one the
  database blocks new account requests, installation visits and any EMR status
  above "Not started". Three facilities are left unregistered on purpose.
- ARTA (RA 11032) deadline per ticket: Simple 3, Complex 7, Highly technical 20
  working days (`src/lib/deadlines.ts`, fixed holidays only). The hour targets
  stay and are labelled "internal target (demo)".
- PACD intake: channel "Facebook page"; `acknowledged_at` (stamped on the first
  staff action); "Endorse to another unit" closes the ticket and tells the
  requester; one Client Satisfaction Measurement (CSM) form per solved ticket,
  rated by the requester. The monthly report shows ARTA met %, endorsed count
  and CSM results.
