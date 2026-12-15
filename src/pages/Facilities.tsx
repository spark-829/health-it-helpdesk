import { useMemo, useState } from "react";
import { Link } from "react-router";
import { must, OPEN_STATUSES, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { formatDate } from "../lib/format";
import { EMR_STATUSES, type EmrStatus } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";

const COLORS: Record<EmrStatus, string> = { Live: "#1d6b3a", Trained: "#0e6378", Installed: "#c58a00", "Not started": "#8a99a5" };

export default function Facilities() {
  const ref = useRefData();
  const [text, setText] = useState("");
  const [province, setProvince] = useState("");
  const extra = useAsync(async () => {
    const [tickets, visits] = await Promise.all([
      must<{ facility_id: string }[]>(supabase.from("hd_tickets").select("facility_id").in("status", OPEN_STATUSES).limit(1000)),
      must<{ facility_id: string; visit_date: string }[]>(supabase.from("hd_visits").select("facility_id, visit_date").order("visit_date", { ascending: false }).limit(1000)),
    ]);
    const open = new Map<string, number>();
    tickets.forEach((t) => open.set(t.facility_id, (open.get(t.facility_id) ?? 0) + 1));
    const last = new Map<string, string>();
    visits.forEach((v) => { if (!last.has(v.facility_id)) last.set(v.facility_id, v.visit_date); });
    return { open, last };
  }, []);

  const rollout = useMemo(() => ref.provinces.map((p) => {
    const list = ref.facilities.filter((f) => f.province === p);
    return { p, total: list.length, counts: EMR_STATUSES.map((s) => ({ s, n: list.filter((f) => f.emr_status === s).length })) };
  }), [ref.provinces, ref.facilities]);

  const rows = ref.facilities.filter((f) => (!province || f.province === province)
    && (!text || `${f.name} ${f.municipality}`.toLowerCase().includes(text.toLowerCase())));

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">Facilities</h1>
      <Alert message={ref.error ?? extra.error} />
      <section className="card">
        <h2 className="mb-2 text-lg">EMR rollout by province</h2>
        {!rollout.length ? <p className="text-muted">No facilities yet.</p> : (
          <ul className="grid gap-x-6 gap-y-2 md:grid-cols-2">
            {rollout.map((r) => (
              <li key={r.p}>
                <div className="flex justify-between text-sm"><b>{r.p}</b><span className="text-muted">{r.total} facilities</span></div>
                <div className="flex h-3 overflow-hidden rounded bg-[#eef1f3]" role="img"
                  aria-label={r.counts.map((c) => `${c.s} ${c.n}`).join(", ")}>
                  {r.counts.map((c) => c.n > 0 && <span key={c.s} style={{ width: `${(c.n / r.total) * 100}%`, background: COLORS[c.s] }} title={`${c.s}: ${c.n}`} />)}
                </div>
                <div className="text-xs text-muted">{r.counts.map((c) => `${c.s} ${c.n}`).join(" / ")}</div>
              </li>
            ))}
          </ul>
        )}
        <p className="mt-2 flex flex-wrap gap-3 text-xs">
          {EMR_STATUSES.slice().reverse().map((s) => <span key={s} className="flex items-center gap-1"><span className="inline-block h-3 w-3 rounded" style={{ background: COLORS[s] }} />{s}</span>)}
        </p>
      </section>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <input className="input md:col-span-2" type="search" aria-label="Search facilities" placeholder="Search by name or municipality" value={text} onChange={(e) => setText(e.target.value)} />
        <select className="input" aria-label="Province" value={province} onChange={(e) => setProvince(e.target.value)}>
          <option value="">All provinces</option>{ref.provinces.map((p) => <option key={p}>{p}</option>)}</select>
      </div>
      {ref.loading ? <p>Loading...</p> : !rows.length ? <EmptyState>No facilities match.</EmptyState> : (
        <div className="card !p-0 overflow-x-auto">
          <table className="rt">
            <thead><tr><th>Facility</th><th>Type</th><th>Province</th><th>Systems</th><th>EMR status</th><th>Open tickets</th><th>Last visit</th></tr></thead>
            <tbody>
              {rows.map((f) => (
                <tr key={f.id}>
                  <td data-label="Facility"><Link to={`/facilities/${f.id}`} className="font-semibold">{f.name}</Link>{!f.nhfr_code && <span className="block text-sm text-danger">No NHFR code</span>}<span className="block text-sm text-muted">{f.municipality}</span></td>
                  <td data-label="Type">{f.type}</td><td data-label="Province">{f.province}</td>
                  <td data-label="Systems">{f.systems.join(", ") || "-"}</td><td data-label="EMR status">{f.emr_status}</td>
                  <td data-label="Open tickets">{extra.data?.open.get(f.id) ?? (extra.data ? 0 : "...")}</td>
                  <td data-label="Last visit">{extra.data ? formatDate(extra.data.last.get(f.id)) : "..."}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
