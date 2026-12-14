import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "../lib/auth";
import { OPEN_STATUSES, TICKET_COLS, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { PRIORITIES, SYSTEMS, type Ticket } from "../lib/types";
import { artaDeadline } from "../lib/deadlines";
import { formatDate, relativeTime } from "../lib/format";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import PriorityTag from "../components/PriorityTag";
import SlaText from "../components/SlaText";
import StatusPill from "../components/StatusPill";

const STAFF_VIEWS: [string, string][] = [
  ["mine", "Your open"], ["unassigned", "Unassigned"], ["open", "All open"], ["pending", "Pending"],
  ["overdue", "Overdue (internal target)"], ["solved", "Solved (30 days)"], ["all", "All"],
];
const FACILITY_VIEWS: [string, string][] = [["open", "All open"], ["solved", "Solved (30 days)"], ["all", "All"]];
const PAGE = 25;

export default function Tickets() {
  const { profile, isStaff } = useAuth();
  const [params, setParams] = useSearchParams();
  const views = isStaff ? STAFF_VIEWS : FACILITY_VIEWS;
  const view = views.some(([k]) => k === params.get("view")) ? params.get("view")! : isStaff ? "mine" : "open";
  const [system, setSystem] = useState("");
  const [priority, setPriority] = useState("");
  const [province, setProvince] = useState("");
  const [text, setText] = useState(params.get("q") ?? "");
  const [limit, setLimit] = useState(PAGE);
  const ref = useRefData();

  const res = useAsync(async () => {
    let q = supabase.from("hd_tickets").select(TICKET_COLS, { count: "exact" });
    const nowIso = new Date().toISOString();
    if (view === "mine") q = q.eq("assignee_id", profile!.id).in("status", OPEN_STATUSES);
    else if (view === "unassigned") q = q.is("assignee_id", null).in("status", OPEN_STATUSES);
    else if (view === "open") q = q.in("status", OPEN_STATUSES);
    else if (view === "pending") q = q.eq("status", "Pending");
    else if (view === "overdue") q = q.in("status", OPEN_STATUSES)
      .or(`resolve_due.lt.${nowIso},and(first_response_at.is.null,first_response_due.lt.${nowIso})`);
    else if (view === "solved") q = q.eq("status", "Solved").gte("solved_at", new Date(Date.now() - 30 * 86400000).toISOString());
    if (system) q = q.eq("system", system);
    if (priority) q = q.eq("priority", priority);
    if (province) {
      const ids = ref.facilities.filter((f) => f.province === province).map((f) => f.id);
      q = q.in("facility_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    }
    const t = text.trim().replace(/[,()%*]/g, " ").trim();
    if (t) q = /^\d+$/.test(t) ? q.or(`id.eq.${t},subject.ilike.*${t}*`) : q.ilike("subject", `%${t}%`);
    const { data, error, count } = await q.order("updated_at", { ascending: false }).range(0, limit - 1);
    if (error) throw new Error(error.message);
    return { rows: data as Ticket[], count: count ?? 0 };
    // ref.facilities identity changes each render; depend on its length
  }, [view, system, priority, province, text, limit, profile?.id, ref.facilities.length]);

  function setView(k: string) {
    setLimit(PAGE);
    const p = new URLSearchParams(params);
    p.set("view", k);
    setParams(p);
  }

  const rows = res.data?.rows ?? [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Tickets</h1>
        <Link to="/tickets/new" className="btn">{isStaff ? "Log a call" : "Submit a request"}</Link>
      </div>
      <div className="tabs" role="tablist" aria-label="Ticket views">
        {views.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={view === k} className="tab" onClick={() => setView(k)}>{label}</button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2 min-[900px]:grid-cols-5">
        <input className="input col-span-2" type="search" aria-label="Filter by text" placeholder="Filter by number or subject"
          value={text} onChange={(e) => { setText(e.target.value); setLimit(PAGE); }} />
        <select className="input" aria-label="System" value={system} onChange={(e) => { setSystem(e.target.value); setLimit(PAGE); }}>
          <option value="">All systems</option>{SYSTEMS.map((s) => <option key={s}>{s}</option>)}
        </select>
        <select className="input" aria-label="Priority" value={priority} onChange={(e) => { setPriority(e.target.value); setLimit(PAGE); }}>
          <option value="">All priorities</option>{PRIORITIES.map((s) => <option key={s}>{s}</option>)}
        </select>
        {isStaff && (
          <select className="input" aria-label="Province" value={province} onChange={(e) => { setProvince(e.target.value); setLimit(PAGE); }}>
            <option value="">All provinces</option>{ref.provinces.map((s) => <option key={s}>{s}</option>)}
          </select>
        )}
      </div>
      <Alert message={res.error ?? ref.error} onRetry={() => { res.reload(); ref.reload(); }} />
      {res.loading && !res.data ? <p>Loading...</p> : !rows.length && !res.error ? <EmptyState>No tickets match this view.</EmptyState> : (
        <div className="card !p-0 overflow-x-auto">
          <table className="rt rt-compact">
            <thead><tr><th>#</th><th>Subject</th><th>System</th><th>Priority</th><th>Status</th><th>Assignee</th><th>Target</th><th>Updated</th></tr></thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id}>
                  <td data-label="#" className="rt-hide-sm"><Link to={`/tickets/${t.id}`}>{t.id}</Link></td>
                  <td data-label="" className="rt-full">
                    <Link to={`/tickets/${t.id}`} className="font-bold text-ink no-underline hover:underline"><span className="font-normal text-muted sm:hidden">#{t.id} </span>{t.subject}</Link>
                    <span className="block text-sm text-muted">{ref.facMap.get(t.facility_id)?.name ?? ""}</span>
                  </td>
                  <td data-label="System">{t.system}</td>
                  <td data-label="Priority"><PriorityTag priority={t.priority} /></td>
                  <td data-label="Status"><StatusPill status={t.status} /></td>
                  <td data-label="Assignee">{t.assignee_id ? ref.staffMap.get(t.assignee_id)?.full_name ?? "Staff" : <span className="text-muted">Unassigned</span>}</td>
                  <td data-label="Target"><SlaText t={t} status={t.status} />
                    {OPEN_STATUSES.includes(t.status) && (() => {
                      const a = artaDeadline(t);
                      return a.overdue
                        ? <span className="block text-sm font-semibold text-danger">ARTA overdue</span>
                        : <span className="block text-sm text-muted">ARTA due {formatDate(a.due)}</span>;
                    })()}</td>
                  <td data-label="Updated">{relativeTime(t.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res.data && res.data.count > rows.length && (
        <div className="text-center">
          <button className="btn btn-ghost" onClick={() => setLimit(limit + PAGE)}>Show more ({rows.length} of {res.data.count})</button>
        </div>
      )}
    </div>
  );
}
