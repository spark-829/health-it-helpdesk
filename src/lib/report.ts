import { cellStatus, complianceRate, type CellStatus } from "./efhsis";
import { ARTA_DAYS, addWorkingDays } from "./deadlines";
import { csmSummary } from "./csm";
import { addMonths, formatDate, manilaDate, monthLabel } from "./format";
import type {
  AccountRequest, CsmResponse, EfhsisSubmission, Facility, Ticket, TicketComment, Visit,
} from "./types";

export interface ReportInput {
  tickets: Pick<Ticket, "id" | "facility_id" | "system" | "category" | "channel" | "subject" | "status" | "created_at"
    | "first_response_due" | "resolve_due" | "first_response_at" | "solved_at" | "arta_class" | "endorsed_unit">[];
  comments: Pick<TicketComment, "ticket_id" | "body" | "is_internal" | "created_at">[];
  visits: Pick<Visit, "visit_type" | "persons_trained" | "facility_id">[];
  accounts: Pick<AccountRequest, "status">[];
  /** submissions for the period reported on (the month before `month`, due on the 15th of `month`) */
  efhsis: Pick<EfhsisSubmission, "facility_id" | "period" | "form" | "submitted_on">[];
  facilities: Pick<Facility, "id" | "name" | "province" | "systems">[];
  csm?: Pick<CsmResponse, "sqd_time" | "sqd_communication" | "sqd_courtesy" | "sqd_outcome">[];
}

export interface Count { key: string; count: number }

export interface MonthlyReport {
  month: string;
  label: string;
  totals: {
    received: number;
    solved: number;
    stillOpen: number;
    firstResponseMetPct: number | null;
    resolutionMetPct: number | null;
    medianResolutionHours: number | null;
    /** optional: summaries frozen before the DOH alignment lack these */
    artaMetPct?: number | null;
    endorsed?: number;
  };
  csm?: { responses: number; average: number | null; satisfiedPct: number | null };
  bySystem: Count[];
  byCategory: Count[];
  byChannel: Count[];
  byProvince: Count[];
  topFacilities: Count[];
  visits: { total: number; personsTrained: number; byType: (Count & { persons: number })[] };
  accounts: Count[];
  efhsis: {
    period: string;
    onTime: number;
    due: number;
    rate: number | null;
    byProvince: { province: string; onTime: number; due: number; rate: number | null }[];
  };
  actions: { id: number; date: string; facility: string; system: string; subject: string; action: string; status: string }[];
}

function tally(keys: string[]): Count[] {
  const m = new Map<string, number>();
  for (const k of keys) m.set(k, (m.get(k) ?? 0) + 1);
  return [...m.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

function pct(met: number, total: number): number | null {
  return total === 0 ? null : Math.round((met / total) * 100);
}

function median(nums: number[]): number | null {
  if (!nums.length) return null;
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  const v = s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
  return Math.round(v * 10) / 10;
}

export function buildMonthlyReport(input: ReportInput, month: string, now: Date = new Date()): MonthlyReport {
  const { tickets, comments, visits, accounts, efhsis, facilities } = input;
  const fac = new Map(facilities.map((f) => [f.id, f]));
  // A running ticket counts as missed only once its due time has passed (month end, or now for the current month).
  const endMs = Math.min(new Date(addMonths(month, 1).slice(0, 7) + "-01T00:00:00+08:00").getTime(), now.getTime());

  const solvedSet = tickets.filter((t) => t.status === "Solved" || t.status === "Closed");
  const stillOpen = tickets.filter((t) => t.status === "New" || t.status === "Open" || t.status === "Pending");

  // SLA: answered tickets count by their own timestamps; unanswered ones count as missed once the target fell before month end
  let frMet = 0, frTotal = 0, rsMet = 0, rsTotal = 0;
  for (const t of tickets) {
    if (t.first_response_due) {
      const due = new Date(t.first_response_due).getTime();
      if (t.first_response_at) { frTotal++; if (new Date(t.first_response_at).getTime() <= due) frMet++; }
      else if (due < endMs) frTotal++;
    }
    if (t.resolve_due) {
      const due = new Date(t.resolve_due).getTime();
      if (t.solved_at) { rsTotal++; if (new Date(t.solved_at).getTime() <= due) rsMet++; }
      else if (due < endMs) rsTotal++;
    }
  }
  // ARTA (RA 11032): working-day deadline by ticket class, counted from the day of receipt
  let artaMet = 0, artaTotal = 0;
  const nowYmd = manilaDate(now);
  const monthEnd = addMonths(month, 1) < nowYmd ? addMonths(month, 1) : nowYmd;
  for (const t of tickets) {
    const due = addWorkingDays(manilaDate(new Date(t.created_at)), ARTA_DAYS[t.arta_class]);
    if (t.solved_at) { artaTotal++; if (manilaDate(new Date(t.solved_at)) <= due) artaMet++; }
    else if (due < monthEnd) artaTotal++;
  }
  const hours = tickets
    .filter((t) => t.solved_at)
    .map((t) => (new Date(t.solved_at as string).getTime() - new Date(t.created_at).getTime()) / 3600000);

  const provinceOf = (id: string) => fac.get(id)?.province ?? "Unknown";
  const nameOf = (id: string) => fac.get(id)?.name ?? "Unknown facility";

  const vtypes = new Map<string, { count: number; persons: number }>();
  for (const v of visits) {
    const e = vtypes.get(v.visit_type) ?? { count: 0, persons: 0 };
    e.count++; e.persons += v.persons_trained;
    vtypes.set(v.visit_type, e);
  }

  // eFHSIS: reports due in this month cover the previous month
  const period = addMonths(month, -1);
  const today = addMonths(month, 1).slice(0, 7) + "-01";
  const sub = new Map(efhsis.filter((e) => e.period === period).map((e) => [`${e.facility_id}|${e.form}`, e.submitted_on]));
  const cellsByProv = new Map<string, CellStatus[]>();
  const all: CellStatus[] = [];
  for (const f of facilities) {
    if (!f.systems.includes("eFHSIS")) continue;
    for (const form of ["M1", "M2"]) {
      const c = cellStatus(period, sub.get(`${f.id}|${form}`) ?? null, today);
      all.push(c);
      cellsByProv.set(f.province, [...(cellsByProv.get(f.province) ?? []), c]);
    }
  }
  const total = complianceRate(all);

  const lastReply = new Map<number, string>();
  for (const c of [...comments].filter((c) => !c.is_internal).sort((a, b) => a.created_at.localeCompare(b.created_at))) {
    lastReply.set(c.ticket_id, c.body);
  }

  return {
    month,
    label: monthLabel(month),
    totals: {
      received: tickets.length,
      solved: solvedSet.length,
      stillOpen: stillOpen.length,
      firstResponseMetPct: pct(frMet, frTotal),
      resolutionMetPct: pct(rsMet, rsTotal),
      medianResolutionHours: median(hours),
      artaMetPct: pct(artaMet, artaTotal),
      endorsed: tickets.filter((t) => t.endorsed_unit).length,
    },
    csm: csmSummary(input.csm ?? []),
    bySystem: tally(tickets.map((t) => t.system)),
    byCategory: tally(tickets.map((t) => t.category)),
    byChannel: tally(tickets.map((t) => t.channel)),
    byProvince: tally(tickets.map((t) => provinceOf(t.facility_id))),
    topFacilities: tally(tickets.map((t) => nameOf(t.facility_id))).slice(0, 5),
    visits: {
      total: visits.length,
      personsTrained: visits.reduce((s, v) => s + v.persons_trained, 0),
      byType: [...vtypes.entries()].map(([key, v]) => ({ key, ...v })).sort((a, b) => b.count - a.count),
    },
    accounts: tally(accounts.map((a) => a.status)),
    efhsis: {
      period,
      onTime: total.onTime,
      due: total.due,
      rate: total.rate,
      byProvince: [...cellsByProv.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([province, cells]) => ({ province, ...complianceRate(cells) })),
    },
    actions: [...tickets]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((t) => ({
        id: t.id,
        date: t.created_at.slice(0, 10),
        facility: nameOf(t.facility_id),
        system: t.system,
        subject: t.subject,
        action: lastReply.get(t.id) ?? "",
        status: t.status,
      })),
  };
}

function csvCell(v: string | number | null): string {
  let s = v === null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Service statistics as CSV: Section, Item, Value. */
export function toCsv(r: MonthlyReport): string {
  const rows: (string | number | null)[][] = [["Section", "Item", "Value"]];
  const t = r.totals;
  rows.push(["Totals", "Tickets received", t.received], ["Totals", "Solved", t.solved], ["Totals", "Still open", t.stillOpen]);
  rows.push(["Totals", "First response internal target met %", t.firstResponseMetPct],
    ["Totals", "Resolution internal target met %", t.resolutionMetPct]);
  rows.push(["Totals", "ARTA deadline met %", t.artaMetPct ?? null], ["Totals", "Endorsed to other units", t.endorsed ?? null]);
  rows.push(["Totals", "Median resolution hours", t.medianResolutionHours]);
  rows.push(["CSM", "Responses", r.csm?.responses ?? null], ["CSM", "Average score (1-5)", r.csm?.average ?? null],
    ["CSM", "Satisfied %", r.csm?.satisfiedPct ?? null]);
  for (const [name, list] of [["By system", r.bySystem], ["By category", r.byCategory], ["By channel", r.byChannel],
    ["By province", r.byProvince], ["Top facilities", r.topFacilities], ["Account requests", r.accounts]] as const) {
    for (const c of list) rows.push([name, c.key, c.count]);
  }
  rows.push(["Visits", "Total visits", r.visits.total], ["Visits", "Persons trained", r.visits.personsTrained]);
  for (const v of r.visits.byType) rows.push(["Visits by type", v.key, v.count]);
  rows.push(["eFHSIS", "On time", r.efhsis.onTime], ["eFHSIS", "Due", r.efhsis.due], ["eFHSIS", "Compliance %", r.efhsis.rate]);
  for (const p of r.efhsis.byProvince) rows.push(["eFHSIS by province", p.province, p.rate]);
  rows.push([], ["Queries and actions"], ["Ticket", "Date", "Facility", "System", "Subject", "Action taken", "Status"]);
  for (const a of r.actions) rows.push([a.id, formatDate(a.date), a.facility, a.system, a.subject, a.action, a.status]);
  return rows.map((row) => row.map(csvCell).join(",")).join("\n") + "\n";
}
