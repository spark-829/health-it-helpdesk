import { Fragment, useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { errMsg, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { addMonths, formatDate, manilaDate, monthStartOf } from "../lib/format";
import { SYSTEMS, VISIT_TYPES, type Visit } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import Field from "../components/Field";
import FacilitySelect from "../components/FacilitySelect";
import SidePanel from "../components/SidePanel";

const COLS = "id, facility_id, visit_date, visit_type, systems, purpose, findings, actions_taken, persons_trained, ticket_id, staff_id, created_at";
const PAGE = 25;
const VISIT_SYSTEMS = SYSTEMS.slice(0, 3).concat(["Network", "Hardware"]) as string[];

function LogVisit({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { facilities, facMap } = useRefData();
  const [f, setF] = useState({ facility_id: "", visit_date: manilaDate(), visit_type: "Troubleshooting", purpose: "", findings: "", actions_taken: "", persons_trained: "0", ticket_id: "" });
  const [systems, setSystems] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const fac = facMap.get(f.facility_id);
  const blocked = f.visit_type === "Installation" && !!fac && !fac.nhfr_code;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await must(supabase.from("hd_visits").insert({
        facility_id: f.facility_id, visit_date: f.visit_date, visit_type: f.visit_type, systems, purpose: f.purpose.trim(),
        findings: f.findings.trim() || null, actions_taken: f.actions_taken.trim() || null,
        persons_trained: f.visit_type === "Training" ? Number(f.persons_trained) || 0 : 0,
        ticket_id: f.ticket_id ? Number(f.ticket_id) : null,
      }));
      onSaved(); onClose();
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  }

  return (
    <SidePanel title="Log a visit" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert message={error} />
        {blocked && <Alert message="Register the facility in NHFR first." />}
        <FacilitySelect facilities={facilities} value={f.facility_id} onChange={(v) => set("facility_id", v)} required />
        <div className="grid grid-cols-2 gap-2">
          <Field label="Date"><input className="input" type="date" required value={f.visit_date} onChange={(e) => set("visit_date", e.target.value)} /></Field>
          <Field label="Type"><select className="input" value={f.visit_type} onChange={(e) => set("visit_type", e.target.value)}>{VISIT_TYPES.map((v) => <option key={v}>{v}</option>)}</select></Field>
        </div>
        <fieldset>
          <legend className="label">Systems</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {VISIT_SYSTEMS.map((s) => (
              <label key={s} className="flex items-center gap-1.5">
                <input type="checkbox" checked={systems.includes(s)} onChange={(e) => setSystems(e.target.checked ? [...systems, s] : systems.filter((x) => x !== s))} />{s}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Purpose"><input className="input" required minLength={3} maxLength={500} value={f.purpose} onChange={(e) => set("purpose", e.target.value)} /></Field>
        <Field label="Findings"><textarea className="input" value={f.findings} onChange={(e) => set("findings", e.target.value)} /></Field>
        <Field label="Actions taken"><textarea className="input" value={f.actions_taken} onChange={(e) => set("actions_taken", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          {f.visit_type === "Training" && (
            <Field label="Persons trained"><input className="input" type="number" min={0} max={500} value={f.persons_trained} onChange={(e) => set("persons_trained", e.target.value)} /></Field>
          )}
          <Field label="Ticket # (optional)"><input className="input" type="number" min={1} value={f.ticket_id} onChange={(e) => set("ticket_id", e.target.value)} /></Field>
        </div>
        <button className="btn w-full" disabled={busy || blocked || !f.facility_id}>{busy ? "Saving..." : "Save visit"}</button>
      </form>
    </SidePanel>
  );
}

export default function Visits() {
  const ref = useRefData();
  const [type, setType] = useState("");
  const [province, setProvince] = useState("");
  const [params] = useSearchParams();
  const [month, setMonth] = useState(() => /^\d{4}-\d{2}$/.test(params.get("month") ?? "") ? params.get("month")! : "");
  const [limit, setLimit] = useState(PAGE);
  const [panel, setPanel] = useState(false);
  const [open, setOpen] = useState<number | null>(null);

  const res = useAsync(async () => {
    let q = supabase.from("hd_visits").select(COLS, { count: "exact" });
    if (type) q = q.eq("visit_type", type);
    if (province) {
      const ids = ref.facilities.filter((f) => f.province === province).map((f) => f.id);
      q = q.in("facility_id", ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]);
    }
    if (month) {
      const p = monthStartOf(month + "-01");
      q = q.gte("visit_date", p).lt("visit_date", addMonths(p, 1));
    }
    const { data, error, count } = await q.order("visit_date", { ascending: false }).order("id", { ascending: false }).range(0, limit - 1);
    if (error) throw new Error(error.message);
    return { rows: data as Visit[], count: count ?? 0 };
  }, [type, province, month, limit, ref.facilities.length]);

  const rows = res.data?.rows ?? [];
  const reset = () => setLimit(PAGE);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Site visits</h1>
        <button className="btn" onClick={() => setPanel(true)}>Log a visit</button>
      </div>
      <div className="grid grid-cols-2 gap-2 min-[900px]:grid-cols-4">
        <select className="input" aria-label="Type" value={type} onChange={(e) => { setType(e.target.value); reset(); }}>
          <option value="">All types</option>{VISIT_TYPES.map((v) => <option key={v}>{v}</option>)}</select>
        <select className="input" aria-label="Province" value={province} onChange={(e) => { setProvince(e.target.value); reset(); }}>
          <option value="">All provinces</option>{ref.provinces.map((v) => <option key={v}>{v}</option>)}</select>
        <input className="input" type="month" aria-label="Month" value={month} onChange={(e) => { setMonth(e.target.value); reset(); }} />
        {(type || province || month) && <button className="btn btn-ghost" onClick={() => { setType(""); setProvince(""); setMonth(""); reset(); }}>Clear filters</button>}
      </div>
      <Alert message={res.error ?? ref.error} onRetry={() => { res.reload(); ref.reload(); }} />
      {res.loading && !res.data ? <p>Loading...</p> : !rows.length && !res.error ? <EmptyState>No visits match these filters.</EmptyState> : (
        <div className="card !p-0 overflow-x-auto">
          <table className="rt">
            <thead><tr><th>Date</th><th>Facility</th><th>Type</th><th>Systems</th><th>Trained</th><th>Staff</th></tr></thead>
            <tbody>
              {rows.map((v) => (
                <Fragment key={v.id}>
                  <tr className="clickable" onClick={() => setOpen(open === v.id ? null : v.id)}>
                    <td data-label="Date">
                      <button className="font-semibold text-primary underline" aria-expanded={open === v.id}
                        onClick={(e) => { e.stopPropagation(); setOpen(open === v.id ? null : v.id); }}>{formatDate(v.visit_date)}</button>
                    </td>
                    <td data-label="Facility">{ref.facMap.get(v.facility_id)?.name ?? ""}</td>
                    <td data-label="Type">{v.visit_type}</td>
                    <td data-label="Systems">{v.systems.join(", ") || "-"}</td>
                    <td data-label="Trained">{v.visit_type === "Training" ? v.persons_trained : "-"}</td>
                    <td data-label="Staff">{v.staff_id ? ref.staffMap.get(v.staff_id)?.full_name ?? "" : ""}</td>
                  </tr>
                  {open === v.id && (
                    <tr><td colSpan={6} className="!bg-[#f7fafb]">
                      <dl className="grid gap-x-3 gap-y-1 text-sm md:grid-cols-[auto_1fr]">
                        <dt className="font-semibold">Purpose</dt><dd>{v.purpose}</dd>
                        <dt className="font-semibold">Findings</dt><dd className="whitespace-pre-wrap">{v.findings ?? "-"}</dd>
                        <dt className="font-semibold">Actions taken</dt><dd className="whitespace-pre-wrap">{v.actions_taken ?? "-"}</dd>
                        {v.ticket_id && <><dt className="font-semibold">Ticket</dt><dd><Link to={`/tickets/${v.ticket_id}`}>#{v.ticket_id}</Link></dd></>}
                      </dl>
                    </td></tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res.data && res.data.count > rows.length && (
        <div className="text-center"><button className="btn btn-ghost" onClick={() => setLimit(limit + PAGE)}>Show more ({rows.length} of {res.data.count})</button></div>
      )}
      {panel && <LogVisit onClose={() => setPanel(false)} onSaved={res.reload} />}
    </div>
  );
}
