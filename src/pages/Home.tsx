import { Link } from "react-router";
import { useAuth } from "../lib/auth";
import { must, mustCount, OPEN_STATUSES, TICKET_COLS, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import type { AccountRequest, EfhsisSubmission, Ticket } from "../lib/types";
import { cellStatus, complianceRate, lastPeriods, latestDuePeriod } from "../lib/efhsis";
import { manilaDate, monthShort, monthStartOf } from "../lib/format";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import KpiTile from "../components/KpiTile";
import StatusPill from "../components/StatusPill";
import SlaText from "../components/SlaText";
import EfhsisMark from "../components/EfhsisMark";
import { formatDate } from "../lib/format";

function MiniList({ tickets, facName }: { tickets: Ticket[]; facName: (id: string) => string }) {
  if (!tickets.length) return <EmptyState>Nothing here.</EmptyState>;
  return (
    <ul className="divide-y divide-line">
      {tickets.map((t) => (
        <li key={t.id}>
          <Link to={`/tickets/${t.id}`} className="flex items-start justify-between gap-3 py-2 text-ink no-underline hover:bg-[#f1f6f8]">
            <span className="min-w-0">
              <span className="block truncate font-semibold">#{t.id} {t.subject}</span>
              <span className="block truncate text-sm text-muted">{facName(t.facility_id)}</span>
            </span>
            <span className="shrink-0 text-right text-sm"><StatusPill status={t.status} /><br /><SlaText t={t} status={t.status} /></span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function StaffHome() {
  const { profile } = useAuth();
  const { facilities, facMap, loading: refLoading, error: refError } = useRefData();
  const latest = latestDuePeriod(manilaDate());
  const data = useAsync(async () => {
    const nowIso = new Date().toISOString();
    const overdue = `resolve_due.lt.${nowIso},and(first_response_at.is.null,first_response_due.lt.${nowIso})`;
    const open = () => supabase.from("hd_tickets").select("id", { count: "exact", head: true }).in("status", OPEN_STATUSES);
    const [openN, unassignedN, overdueN, toValidate, visits, subs, mine, unassigned, overdueRows] = await Promise.all([
      mustCount(open()),
      mustCount(open().is("assignee_id", null)),
      mustCount(open().or(overdue)),
      mustCount(supabase.from("hd_account_requests").select("id", { count: "exact", head: true }).eq("status", "Submitted")),
      mustCount(supabase.from("hd_visits").select("id", { count: "exact", head: true }).gte("visit_date", monthStartOf())),
      must<Pick<EfhsisSubmission, "facility_id" | "form" | "submitted_on">[]>(
        supabase.from("hd_efhsis_submissions").select("facility_id, form, submitted_on").eq("period", latest).limit(1000)),
      must<Ticket[]>(supabase.from("hd_tickets").select(TICKET_COLS).eq("assignee_id", profile!.id)
        .in("status", ["Open", "Pending"]).order("resolve_due", { ascending: true }).limit(8)),
      must<Ticket[]>(supabase.from("hd_tickets").select(TICKET_COLS).eq("status", "New")
        .is("assignee_id", null).order("created_at", { ascending: true }).limit(8)),
      must<Ticket[]>(supabase.from("hd_tickets").select(TICKET_COLS).in("status", OPEN_STATUSES)
        .or(overdue).order("resolve_due", { ascending: true }).limit(16)),
    ]);
    // Unassigned new tickets plus overdue ones; tickets already in "Your queue" are left out.
    const attention = [...new Map([...unassigned, ...overdueRows.filter((t) => t.assignee_id !== profile!.id)].map((t) => [t.id, t])).values()].slice(0, 8);
    return { openN, unassignedN, overdueN, toValidate, visits, subs, mine, attention };
  }, [profile?.id]);

  const d = data.data;
  let compliance = "-";
  if (d) {
    const sub = new Map(d.subs.map((s) => [`${s.facility_id}|${s.form}`, s.submitted_on]));
    const cells = facilities.filter((f) => f.systems.includes("eFHSIS"))
      .flatMap((f) => ["M1", "M2"].map((form) => cellStatus(latest, sub.get(`${f.id}|${form}`) ?? null, manilaDate())));
    const r = complianceRate(cells).rate;
    compliance = r === null ? "-" : `${r}%`;
  }
  const facName = (id: string) => facMap.get(id)?.name ?? "";
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Home</h1>
      <Alert message={data.error ?? refError} />
      <div className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-6">
        <KpiTile label="Open tickets" value={d?.openN ?? "..."} to="/tickets?view=open" />
        <KpiTile label="Unassigned" value={d?.unassignedN ?? "..."} to="/tickets?view=unassigned" />
        <KpiTile label="Overdue (internal target)" value={d?.overdueN ?? "..."} to="/tickets?view=overdue" alert={!!d?.overdueN} />
        <KpiTile label="Account requests to validate" value={d?.toValidate ?? "..."} to="/accounts" />
        <KpiTile label={`eFHSIS compliance, ${monthShort(latest)}`} value={d ? compliance : "..."} to="/efhsis" />
        <KpiTile label="Visits this month" value={d?.visits ?? "..."} to={`/visits?month=${monthStartOf().slice(0, 7)}`} />
      </div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 text-lg">Your queue</h2>
          {data.loading || refLoading ? <p>Loading...</p> : <MiniList tickets={d?.mine ?? []} facName={facName} />}
        </section>
        <section className="card">
          <h2 className="mb-2 text-lg">Needs attention</h2>
          {data.loading || refLoading ? <p>Loading...</p> : <MiniList tickets={d?.attention ?? []} facName={facName} />}
        </section>
      </div>
    </div>
  );
}

function FacilityHome() {
  const { profile } = useAuth();
  const periods = lastPeriods(manilaDate(), 3);
  const data = useAsync(async () => {
    const [tickets, accounts, subs] = await Promise.all([
      must<Ticket[]>(supabase.from("hd_tickets").select(TICKET_COLS).in("status", OPEN_STATUSES).order("updated_at", { ascending: false }).limit(10)),
      must<AccountRequest[]>(supabase.from("hd_account_requests")
        .select("id, system, request_type, applicant_name, status, created_at").order("created_at", { ascending: false }).limit(5)),
      must<EfhsisSubmission[]>(supabase.from("hd_efhsis_submissions").select("facility_id, period, form, submitted_on").gte("period", periods[0]).limit(100)),
    ]);
    return { tickets, accounts, subs };
  }, []);
  const d = data.data;
  const today = manilaDate();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Welcome, {profile?.full_name}</h1>
        <Link to="/tickets/new" className="btn">Submit a request</Link>
      </div>
      <Alert message={data.error} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="card">
          <h2 className="mb-2 text-lg">Your open tickets</h2>
          {data.loading ? <p>Loading...</p> : !d?.tickets.length ? <EmptyState>No open tickets.</EmptyState> : (
            <ul className="divide-y divide-line">
              {d.tickets.map((t) => (
                <li key={t.id}><Link to={`/tickets/${t.id}`} className="flex justify-between gap-2 py-2 no-underline">
                  <span className="truncate font-semibold">#{t.id} {t.subject}</span><StatusPill status={t.status} /></Link></li>
              ))}
            </ul>
          )}
          <p className="mt-2 text-sm"><Link to="/tickets?view=all">All your tickets</Link></p>
        </section>
        <div className="space-y-4">
          <section className="card">
            <h2 className="mb-2 text-lg">eFHSIS, last 3 months</h2>
            <ul className="space-y-1">
              {periods.slice().reverse().map((p) => (
                <li key={p} className="flex items-center justify-between">
                  <span>{monthShort(p)}</span>
                  <span className="flex gap-1">
                    {["M1", "M2"].map((form) => {
                      const s = d?.subs.find((x) => x.period === p && x.form === form);
                      return <EfhsisMark key={form} form={form} status={cellStatus(p, s?.submitted_on ?? null, today)} />;
                    })}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2 className="mb-2 text-lg">Account requests</h2>
            {!d?.accounts.length ? <EmptyState>No account requests yet.</EmptyState> : (
              <ul className="divide-y divide-line">
                {d.accounts.map((a) => (
                  <li key={a.id} className="flex items-center justify-between gap-2 py-1.5">
                    <span className="truncate">{a.applicant_name} ({a.system}, {formatDate(a.created_at)})</span><StatusPill status={a.status} />
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-2 text-sm"><Link to="/accounts">Open account requests</Link></p>
          </section>
        </div>
      </div>
    </div>
  );
}

export default function Home() {
  const { isStaff } = useAuth();
  return isStaff ? <StaffHome /> : <FacilityHome />;
}
