import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "../lib/auth";
import { errMsg, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { buildMonthlyReport, toCsv, type Count, type MonthlyReport, type ReportInput } from "../lib/report";
import { addMonths, formatDate, manilaDate, monthLabel, monthShort, monthStartIso, monthStartOf } from "../lib/format";
import type { MonthlyReportRow } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import StatusPill from "../components/StatusPill";

const T_COLS = "id, facility_id, system, category, channel, subject, status, created_at, first_response_due, resolve_due, first_response_at, solved_at, arta_class, endorsed_unit";
const pct = (n: number | null) => (n === null ? "-" : `${n}%`);

function CountTable({ title, rows }: { title: string; rows: Count[] }) {
  return (
    <section className="card">
      <h3 className="mb-1 text-base">{title}</h3>
      {!rows.length ? <p className="text-sm text-muted">No data.</p> : (
        <table className="w-full text-sm"><tbody>
          {rows.map((r) => <tr key={r.key} className="border-b border-[#e8edf0]"><td className="py-1">{r.key}</td><td className="py-1 text-right font-semibold">{r.count}</td></tr>)}
        </tbody></table>
      )}
    </section>
  );
}

export default function Reports() {
  const { profile, isSupervisor } = useAuth();
  const ref = useRefData();
  const [month, setMonth] = useState(addMonths(monthStartOf(manilaDate()), -1));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [returning, setReturning] = useState(false);
  const [reason, setReason] = useState("");

  const res = useAsync(async () => {
    const start = monthStartIso(month);
    const end = monthStartIso(addMonths(month, 1));
    const tickets = await must<ReportInput["tickets"]>(supabase.from("hd_tickets").select(T_COLS)
      .gte("created_at", start).lt("created_at", end).order("created_at", { ascending: true }).limit(1000));
    const ids = tickets.map((t) => t.id);
    const chunks: number[][] = [];
    for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
    const [commentParts, visits, accounts, efhsis, rows, csm] = await Promise.all([
      Promise.all(chunks.map((c) => must<ReportInput["comments"]>(supabase.from("hd_ticket_comments")
        .select("ticket_id, body, is_internal, created_at").in("ticket_id", c).eq("is_internal", false).limit(1000)))),
      must<ReportInput["visits"]>(supabase.from("hd_visits").select("visit_type, persons_trained, facility_id")
        .gte("visit_date", month).lt("visit_date", addMonths(month, 1)).limit(1000)),
      must<ReportInput["accounts"]>(supabase.from("hd_account_requests").select("status").gte("created_at", start).lt("created_at", end).limit(1000)),
      must<ReportInput["efhsis"]>(supabase.from("hd_efhsis_submissions").select("facility_id, period, form, submitted_on")
        .eq("period", addMonths(month, -1)).limit(1000)),
      must<MonthlyReportRow[]>(supabase.from("hd_monthly_reports")
        .select("id, period, status, summary, remarks, prepared_by, prepared_at, approved_by, approved_at").eq("period", month).limit(1)),
      must<NonNullable<ReportInput["csm"]>>(supabase.from("hd_csm_responses").select("sqd_time, sqd_communication, sqd_courtesy, sqd_outcome")
        .gte("created_at", start).lt("created_at", end).limit(1000)),
    ]);
    return { tickets, comments: commentParts.flat(), visits, accounts, efhsis, csm, row: rows[0] ?? null };
  }, [month]);

  const live = useMemo<MonthlyReport | null>(() => res.data && !ref.loading
    ? buildMonthlyReport({ ...res.data, facilities: ref.facilities }, month) : null, [res.data, ref.loading, ref.facilities, month]);
  const row = res.data?.row ?? null;
  const known = !!res.data; // status is only shown once this month's row has loaded
  const status = row?.status ?? "Draft";
  const report = status !== "Draft" && row?.summary ? (row.summary as MonthlyReport) : live;

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); res.reload(); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }
  const send = () => run(async () => {
    let id = row?.id;
    if (!id) id = (await must<{ id: number }>(supabase.from("hd_monthly_reports").insert({ period: month }).select("id").single())).id;
    await must(supabase.from("hd_monthly_reports").update({ status: "For approval", summary: live, remarks: null }).eq("id", id));
  });
  const approve = () => run(async () => {
    await must(supabase.from("hd_monthly_reports").update({ status: "Approved" }).eq("id", row!.id));
  });
  const giveBack = () => run(async () => {
    await must(supabase.from("hd_monthly_reports").update({ status: "Draft", remarks: reason.trim() }).eq("id", row!.id));
    setReturning(false); setReason("");
  });

  function download() {
    if (!report) return;
    const url = URL.createObjectURL(new Blob([toCsv(report)], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `service-statistics-${month.slice(0, 7)}.csv`; a.click();
    URL.revokeObjectURL(url);
  }

  const name = (id: string | null) => (id ? ref.staffMap.get(id)?.full_name ?? "unit head" : "");
  const currentMonth = monthStartOf(manilaDate());
  const max = addMonths(currentMonth, -1).slice(0, 7);
  const preparedBy = (row?.prepared_by ? ref.staffMap.get(row.prepared_by)?.full_name : null) ?? (status === "Draft" && !row?.prepared_by ? profile?.full_name : null) ?? "ICT unit staff";
  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-end justify-between gap-2">
        <h1 className="text-2xl font-bold">Monthly report</h1>
        <label className="block"><span className="label">Month</span>
          <input className="input" type="month" max={max} value={month.slice(0, 7)} onChange={(e) => { if (e.target.value) { setMonth(e.target.value + "-01"); setReturning(false); } }} /></label>
      </div>
      <Alert message={error ?? res.error ?? ref.error} onRetry={error ? undefined : () => { res.reload(); ref.reload(); }} />

      <section className="card no-print flex flex-wrap items-center gap-3" aria-label="Approval">
        <span className="font-semibold">Status:</span>{known ? <StatusPill status={status} /> : <span className="text-muted">...</span>}
        {known && status === "Approved" && <span>Approved by {name(row?.approved_by ?? null)} on {formatDate(row?.approved_at)}. Approved reports are locked.</span>}
        {known && status === "For approval" && <span className="text-muted">Figures are frozen. Waiting for the unit head.</span>}
        {known && status === "Draft" && row?.remarks && <span className="text-danger">Returned by the unit head: {row.remarks}</span>}
        <span className="ml-auto flex flex-wrap gap-2">
          {known && status === "Draft" && <button className="btn" disabled={busy || !live || month >= currentMonth} onClick={send}>Send for approval</button>}
          {known && status === "For approval" && isSupervisor && !returning && (
            <>
              <button className="btn" disabled={busy} onClick={approve}>Approve</button>
              <button className="btn btn-danger" disabled={busy} onClick={() => setReturning(true)}>Return</button>
            </>
          )}
          <button className="btn btn-ghost" onClick={() => window.print()} disabled={!report}>Print</button>
          <button className="btn btn-ghost" onClick={download} disabled={!report}>Download CSV</button>
        </span>
        {returning && (
          <form className="flex w-full flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); giveBack(); }}>
            <label className="block min-w-0 flex-1"><span className="label">Reason for returning</span>
              <input className="input" required minLength={5} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)}
                placeholder="What should the staff fix before sending again?" autoFocus /></label>
            <button className="btn btn-danger" disabled={busy || reason.trim().length < 5}>Return to staff</button>
            <button type="button" className="btn btn-ghost" onClick={() => { setReturning(false); setReason(""); }}>Cancel</button>
          </form>
        )}
      </section>

      {res.loading && !res.data ? <p>Loading...</p> : !report ? null : (
        <div className="space-y-3">
          <header className="card">
            <div className="print-only mb-2">
              <p>To: the Regional Director, through the Field Implementation and Coordination Team</p>
              <p>From: ICT Unit (Computer Programmer I), prepared by {preparedBy}</p>
              <p>Demo with fictional data. Not an official DOH system.</p>
              {status !== "Approved" && <p><b>{status}</b></p>}
            </div>
            <h2 className="text-xl">Monthly report of queries and actions, {monthLabel(report.month)}</h2>
          </header>
          <section className="grid grid-cols-2 gap-3 min-[900px]:grid-cols-4" aria-label="Totals">
            {([["Tickets received", report.totals.received], ["Solved", report.totals.solved], ["Still open", report.totals.stillOpen],
              ["First response target met (internal)", pct(report.totals.firstResponseMetPct)], ["Resolution target met (internal)", pct(report.totals.resolutionMetPct)],
              ["Median resolution (hours)", report.totals.medianResolutionHours ?? "-"],
              ["ARTA deadline met", pct(report.totals.artaMetPct ?? null)], ["Endorsed to other units", report.totals.endorsed ?? "-"]] as [string, string | number][]).map(([l, v]) => (
              <div key={l} className="card"><span className="block text-2xl font-bold">{v}</span><span className="text-sm text-muted">{l}</span></div>
            ))}
          </section>
          <div className="gap-3 md:columns-2 min-[1100px]:columns-3 [&>*]:mb-3 [&>*]:break-inside-avoid">
            <CountTable title="By system" rows={report.bySystem} />
            <CountTable title="By category" rows={report.byCategory} />
            <CountTable title="By channel" rows={report.byChannel} />
            <CountTable title="By province" rows={report.byProvince} />
            <CountTable title="Top 5 facilities" rows={report.topFacilities} />
            <CountTable title="Account requests by status" rows={report.accounts} />
            <section className="card">
              <h3 className="mb-1 text-base">Visits</h3>
              <p className="text-sm">{report.visits.total} visits, {report.visits.personsTrained} persons trained</p>
              <table className="w-full text-sm"><tbody>
                {report.visits.byType.map((v) => <tr key={v.key} className="border-b border-[#e8edf0]"><td className="py-1">{v.key}</td><td className="py-1 text-right font-semibold">{v.count}</td></tr>)}
              </tbody></table>
            </section>
          </div>
          <div className="space-y-3">
            <section className="card">
              <h3 className="mb-1 text-base">Client satisfaction (CSM)</h3>
              <p className="text-sm">
                {report.csm?.responses ? `${report.csm.responses} responses, average ${report.csm.average}/5, ${report.csm.satisfiedPct}% satisfied` : "No responses this month."}
              </p>
            </section>
            <section className="card">
              <h3 className="mb-1 text-base">eFHSIS compliance, {monthShort(report.efhsis.period)} reports due this month</h3>
              <p className="text-sm">On time {report.efhsis.onTime} of {report.efhsis.due} ({pct(report.efhsis.rate)})</p>
              <ul className="mt-1 grid gap-x-4 text-sm sm:grid-cols-2">
                {report.efhsis.byProvince.map((p) => <li key={p.province} className="flex justify-between border-b border-[#e8edf0] py-1"><span>{p.province}</span><b>{pct(p.rate)}</b></li>)}
              </ul>
            </section>
          </div>
          <section className="card">
            <h3 className="mb-2 text-base">Queries and actions ({report.actions.length})</h3>
            {!report.actions.length ? <EmptyState>No tickets were received this month.</EmptyState> : (
              <div className="overflow-x-auto"><table className="rt">
                <thead><tr><th>#</th><th>Date</th><th>Facility</th><th>System</th><th>Subject</th><th>Action taken</th><th>Status</th></tr></thead>
                <tbody>
                  {report.actions.map((a) => (
                    <tr key={a.id}>
                      <td data-label="#"><Link to={`/tickets/${a.id}`}>{a.id}</Link></td>
                      <td data-label="Date">{formatDate(a.date)}</td>
                      <td data-label="Facility">{a.facility}</td>
                      <td data-label="System">{a.system}</td>
                      <td data-label="Subject">{a.subject}</td>
                      <td data-label="Action taken">{a.action || "-"}</td>
                      <td data-label="Status">{a.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
