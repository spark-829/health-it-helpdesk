import { useState } from "react";
import { Link, useParams } from "react-router";
import { useAuth } from "../lib/auth";
import { errMsg, invalidateFacilities, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { cellStatus, lastPeriods } from "../lib/efhsis";
import { addMonths, formatDate, manilaDate, monthShort, relativeTime } from "../lib/format";
import { READINESS_ITEMS, readinessScore } from "../lib/readiness";
import { EMR_STATUSES, type AccountRequest, type EfhsisSubmission, type Ticket, type Visit } from "../lib/types";
import Alert from "../components/Alert";
import EfhsisMark from "../components/EfhsisMark";
import EmptyState from "../components/EmptyState";
import StatusPill from "../components/StatusPill";

export default function FacilityPage() {
  const { id } = useParams();
  const ref = useRefData();
  const { isStaff } = useAuth();
  const [nhfr, setNhfr] = useState("");
  const fac = ref.facMap.get(id ?? "");
  const today = manilaDate();
  const periods = lastPeriods(addMonths(today.slice(0, 7) + "-01", -1), 6); // same 6 reporting months as the eFHSIS grid
  const [emr, setEmr] = useState<string | null>(null);
  const [ready, setReady] = useState<Record<string, boolean> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const res = useAsync(async () => {
    if (!/^[0-9a-f-]{36}$/i.test(id ?? "")) return null; // not a facility id: show "not found" without querying
    const [tickets, visits, subs, accounts] = await Promise.all([
      must<Ticket[]>(supabase.from("hd_tickets").select("id, subject, status, created_at, updated_at").eq("facility_id", id!).order("created_at", { ascending: false }).limit(8)),
      must<Visit[]>(supabase.from("hd_visits").select("id, visit_date, visit_type, purpose").eq("facility_id", id!).order("visit_date", { ascending: false }).limit(8)),
      must<EfhsisSubmission[]>(supabase.from("hd_efhsis_submissions").select("period, form, submitted_on").eq("facility_id", id!).gte("period", periods[0]).limit(50)),
      must<AccountRequest[]>(supabase.from("hd_account_requests").select("id, applicant_name, system, status, created_at").eq("facility_id", id!).order("created_at", { ascending: false }).limit(8)),
    ]);
    return { tickets, visits, subs, accounts };
  }, [id]);

  if (ref.loading) return <p>Loading...</p>;
  if (!fac) return <><Alert message={ref.error} /><EmptyState>Facility not found.</EmptyState></>;
  const d = res.data;
  const rd = ready ?? fac.readiness ?? {};
  const score = readinessScore(rd);

  async function patch(values: Record<string, unknown>, msg: string) {
    setBusy(true); setError(null); setSaved(null);
    try {
      await must(supabase.from("hd_facilities").update(values).eq("id", fac!.id));
      invalidateFacilities(); ref.reload(); setSaved(msg);
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <p className="text-sm"><Link to="/facilities">Facilities</Link> / {fac.name}</p>
      <h1 className="text-2xl font-bold">{fac.name}</h1>
      <Alert message={error ?? res.error} />
      {saved && <p role="status" className="rounded bg-[#e3f4e8] px-3 py-2 text-ok">{saved}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="min-w-0 space-y-3">
          <section className="card">
            <h2 className="mb-1 text-lg">Details</h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 [&_dd]:break-words">
              <dt className="text-muted">Code</dt><dd>{fac.code}</dd>
              <dt className="text-muted">NHFR code</dt>
              <dd>{fac.nhfr_code ? <>{fac.nhfr_code} <span className="text-muted">(fictional demo code)</span></> : <span className="font-semibold text-danger">Not registered</span>}
                {!fac.nhfr_code && isStaff && (
                  <span className="mt-1 flex gap-2">
                    <input className="input" aria-label="NHFR code" pattern="NHFR-DEMO-[0-9]{5}" placeholder="NHFR-DEMO-12345" value={nhfr} onChange={(e) => setNhfr(e.target.value)} />
                    <button className="btn" disabled={busy || !/^NHFR-DEMO-[0-9]{5}$/i.test(nhfr.trim())} onClick={() => patch({ nhfr_code: nhfr.trim().toUpperCase() }, "NHFR code saved.")}>Save code</button>
                  </span>
                )}
              </dd>
              <dt className="text-muted">Type</dt><dd>{fac.type}</dd>
              <dt className="text-muted">Location</dt><dd>{fac.municipality}, {fac.province}</dd>
              <dt className="text-muted">Systems</dt><dd>{fac.systems.join(", ") || "none"}</dd>
              <dt className="text-muted">Contact</dt><dd>{fac.contact_person ?? "-"}</dd>
              <dt className="text-muted">Phone</dt><dd>{fac.phone ?? "-"}</dd>
            </dl>
            <div className="mt-3 flex items-end gap-2">
              <label className="block min-w-0 flex-1"><span className="label">EMR status</span>
                <select className="input" value={emr ?? fac.emr_status} onChange={(e) => setEmr(e.target.value)}>{EMR_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></label>
              <button className="btn" disabled={busy || emr === null || emr === fac.emr_status || (!fac.nhfr_code && emr !== "Not started")} onClick={() => patch({ emr_status: emr }, "EMR status saved.")}>Save</button>
            </div>
            {!fac.nhfr_code && (emr ?? fac.emr_status) !== "Not started" && <p className="mt-1 text-danger">Register the facility in NHFR first.</p>}
          </section>
          <section className="card">
            <h2 className="mb-1 text-lg">eFHSIS, last 6 months</h2>
            <ul className="grid grid-cols-2 gap-x-4 gap-y-1">
              {periods.map((p) => (
                <li key={p} className="flex items-center justify-between"><span>{monthShort(p)}</span>
                  <span className="flex gap-1">{["M1", "M2"].map((form) => {
                    const s = d?.subs.find((x) => x.period === p && x.form === form);
                    return <EfhsisMark key={form} form={form} status={cellStatus(p, s?.submitted_on ?? null, today)} />;
                  })}</span></li>
              ))}
            </ul>
          </section>
        </div>
        <div className="min-w-0 space-y-3">
          {fac.type === "Hospital" && (
            <section className="card">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-lg">iHOMIS readiness</h2><b className="text-lg">{score}%</b>
              </div>
              <div className="mb-2 h-3 rounded bg-[#eef1f3]"><div className="h-3 rounded bg-primary" style={{ width: `${score}%` }} /></div>
              <ul className="space-y-1">
                {READINESS_ITEMS.map((i) => (
                  <li key={i.key}><label className="flex items-center gap-2">
                    <input type="checkbox" checked={rd[i.key] === true} onChange={(e) => setReady({ ...rd, [i.key]: e.target.checked })} />{i.label}</label></li>
                ))}
              </ul>
              <div className="mt-2 flex items-center justify-between">
                <span className="text-sm text-muted">Updated {fac.readiness_updated_at ? formatDate(fac.readiness_updated_at) : "never"}</span>
                <button className="btn" disabled={busy || ready === null}
                  onClick={() => patch({ readiness: rd, readiness_updated_at: new Date().toISOString() }, "Readiness saved.").then(() => setReady(null))}>Save checklist</button>
              </div>
            </section>
          )}
          <section className="card">
            <h2 className="mb-1 text-lg">Recent tickets</h2>
            {!d?.tickets.length ? <p className="text-muted">No tickets.</p> : (
              <ul className="divide-y divide-line">{d.tickets.map((t) => (
                <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                  <Link to={`/tickets/${t.id}`} className="min-w-0 truncate">#{t.id} {t.subject}</Link>
                  <span className="flex shrink-0 items-center gap-2"><span className="text-xs text-muted">{relativeTime(t.updated_at)}</span><StatusPill status={t.status} /></span>
                </li>))}</ul>
            )}
          </section>
          <section className="card">
            <h2 className="mb-1 text-lg">Visits</h2>
            {!d?.visits.length ? <p className="text-muted">No visits.</p> : (
              <ul className="divide-y divide-line">{d.visits.map((v) => (
                <li key={v.id} className="py-1.5"><b>{formatDate(v.visit_date)}</b> {v.visit_type}: {v.purpose}</li>))}</ul>
            )}
          </section>
          <section className="card">
            <h2 className="mb-1 text-lg">Account requests</h2>
            {!d?.accounts.length ? <p className="text-muted">No account requests.</p> : (
              <ul className="divide-y divide-line">{d.accounts.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-2 py-1.5"><span className="min-w-0 truncate">{a.applicant_name} ({a.system})</span><StatusPill status={a.status} /></li>))}</ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
