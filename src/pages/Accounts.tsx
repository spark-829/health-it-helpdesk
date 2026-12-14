import { useState, type FormEvent } from "react";
import { Link, useSearchParams } from "react-router";
import { useAuth } from "../lib/auth";
import { errMsg, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { kmitsDeadline } from "../lib/deadlines";
import { formatDate, manilaDate } from "../lib/format";
import { ACCOUNT_SYSTEMS, ACCOUNT_TYPES, EMPLOYMENT_STATUSES, isDelegated, type AccountRequest } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import Field from "../components/Field";
import FacilitySelect from "../components/FacilitySelect";
import SidePanel from "../components/SidePanel";
import StatusPill from "../components/StatusPill";

const COLS = "id, facility_id, system, request_type, applicant_name, position, email, employee_id_masked, employment_status, head_name, head_approved_on, check_employment, check_head_approval, check_training, status, remarks, validated_by, validated_at, endorsed_at, issued_at, created_at, updated_at";
const TABS: [string, string][] = [
  ["Submitted", "To validate"], ["Validated", "Validated"], ["Endorsed to KMITS", "Endorsed to KMITS"],
  ["Issued", "Issued"], ["Returned", "Returned"], ["all", "All"],
];

function RequestPanel({ r, onClose, onChanged }: { r: AccountRequest; onClose: () => void; onChanged: () => void }) {
  const { isStaff } = useAuth();
  const ref = useRefData();
  const [checks, setChecks] = useState({ check_employment: r.check_employment, check_head_approval: r.check_head_approval, check_training: r.check_training });
  const [remarks, setRemarks] = useState(r.remarks ?? "");
  const [head, setHead] = useState({ head_name: r.head_name ?? "", head_approved_on: r.head_approved_on ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const allChecked = checks.check_employment && checks.check_head_approval && checks.check_training;
  const editableChecks = isStaff && r.status === "Submitted";
  const headMissing = !r.head_name || !r.head_approved_on;
  const editHead = isStaff && (r.status === "Submitted" || r.status === "Returned") && headMissing;
  const headPatch = editHead ? { head_name: head.head_name.trim() || null, head_approved_on: head.head_approved_on || null } : {};
  const headOk = !headMissing || (head.head_name.trim().length >= 2 && !!head.head_approved_on);
  const kmits = kmitsDeadline(r);

  async function act(patch: Record<string, unknown>) {
    setBusy(true); setError(null);
    try {
      await must(supabase.from("hd_account_requests").update(patch).eq("id", r.id));
      onChanged(); onClose();
    } catch (e) { setError(errMsg(e)); setBusy(false); }
  }
  const remarksValue = remarks.trim() || null;
  const delegated = isDelegated(r.system);

  return (
    <SidePanel title={`Request #${r.id}`} onClose={onClose}>
      <Alert message={error} />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
        <dt className="text-muted">Status</dt><dd><StatusPill status={r.status} /></dd>
        <dt className="text-muted">Applicant</dt><dd>{r.applicant_name}</dd>
        <dt className="text-muted">Position</dt><dd>{r.position}</dd>
        <dt className="text-muted">Facility</dt><dd>{ref.facMap.get(r.facility_id)?.name ?? ""}</dd>
        <dt className="text-muted">System</dt><dd>{r.system}</dd>
        <dt className="text-muted">Type</dt><dd>{r.request_type}</dd>
        <dt className="text-muted">Email</dt><dd>{r.email ?? "-"}</dd>
        <dt className="text-muted">Employee ID</dt><dd>{r.employee_id_masked ?? "-"}</dd>
        <dt className="text-muted">Employment</dt><dd>{r.employment_status ?? "-"}</dd>
        <dt className="text-muted">Office head approval</dt>
        <dd>{r.head_name && r.head_approved_on ? `${r.head_name}, ${formatDate(r.head_approved_on)}` : <span className="font-semibold text-danger">Missing</span>}</dd>
        <dt className="text-muted">Requested</dt><dd>{formatDate(r.created_at)}</dd>
        {r.validated_at && <><dt className="text-muted">Validated</dt><dd>{formatDate(r.validated_at)}</dd></>}
        {r.endorsed_at && <><dt className="text-muted">Endorsed</dt><dd>{formatDate(r.endorsed_at)}</dd></>}
        {kmits && <><dt className="text-muted">KMITS target</dt>
          <dd className={kmits.overdue ? "font-semibold text-danger" : ""}>3 working days, {kmits.label}</dd></>}
        {r.issued_at && <><dt className="text-muted">Issued</dt><dd>{formatDate(r.issued_at)}</dd></>}
      </dl>
      <p className="rounded bg-[#e0f1f5] p-2 text-sm">Credentials are released by KMITS directly to the applicant.</p>
      <fieldset className="space-y-1">
        <legend className="label">Validation checks</legend>
        {([["check_employment", "Employment verified"], ["check_head_approval", "Office head approval verified on the signed form"], ["check_training", "Finished the system orientation"]] as const).map(([k, label]) => (
          <label key={k} className="flex items-center gap-2">
            <input type="checkbox" checked={checks[k]} disabled={!editableChecks || busy} onChange={(e) => setChecks({ ...checks, [k]: e.target.checked })} />{label}
          </label>
        ))}
      </fieldset>
      {editHead && (
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="label">Approved by office head</legend>
          <Field label="Head name"><input className="input" minLength={2} maxLength={120} value={head.head_name} onChange={(e) => setHead({ ...head, head_name: e.target.value })} /></Field>
          <Field label="Approval date"><input className="input" type="date" max={manilaDate()} value={head.head_approved_on} onChange={(e) => setHead({ ...head, head_approved_on: e.target.value })} /></Field>
        </fieldset>
      )}
      {r.status === "Returned" && !isStaff && <p className="rounded bg-[#fde8e7] p-2 text-danger">Returned: {r.remarks}</p>}
      {isStaff && (
        <>
          <Field label={r.status === "Submitted" ? "Remarks (required when returning)" : "Remarks"}>
            <textarea className="input" value={remarks} onChange={(e) => setRemarks(e.target.value)} />
          </Field>
          <div className="flex flex-wrap gap-2">
            {r.status === "Submitted" && (
              <>
                <button className="btn" disabled={busy || !allChecked || !headOk} onClick={() => act({ ...checks, ...headPatch, remarks: remarksValue, status: "Validated" })}>Validate</button>
                <button className="btn btn-danger" disabled={busy || !remarksValue} onClick={() => act({ ...checks, remarks: remarksValue, status: "Returned" })}>Return with reason</button>
                <button className="btn btn-ghost" disabled={busy} onClick={() => act({ ...checks, ...headPatch, remarks: remarksValue })}>Save checks</button>
              </>
            )}
            {r.status === "Validated" && (delegated
              ? <button className="btn" disabled={busy} onClick={() => act({ remarks: remarksValue, status: "Issued" })}>Issue (delegated to the region)</button>
              : <button className="btn" disabled={busy} onClick={() => act({ remarks: remarksValue, status: "Endorsed to KMITS" })}>Endorse to KMITS</button>)}
            {r.status === "Endorsed to KMITS" && <button className="btn" disabled={busy} onClick={() => act({ remarks: remarksValue, status: "Issued" })}>Mark issued</button>}
            {r.status === "Returned" && <button className="btn btn-ghost" disabled={busy} onClick={() => act({ ...headPatch, status: "Submitted" })}>Reopen as submitted</button>}
            {(r.status === "Validated" || r.status === "Endorsed to KMITS" || r.status === "Issued" || r.status === "Returned") && (
              <button className="btn btn-ghost" disabled={busy || remarksValue === (r.remarks ?? null)} onClick={() => act({ remarks: remarksValue })}>Save remarks</button>
            )}
          </div>
        </>
      )}
    </SidePanel>
  );
}

function NewRequest({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const { profile, isStaff } = useAuth();
  const { facilities, facMap } = useRefData();
  const [f, setF] = useState({ facility_id: "", system: "iClinicSys", request_type: "Add account", applicant_name: "", position: "", email: "",
    employee_id: "", employment_status: "", head_name: "", head_approved_on: "" });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      // no .select() here: the full employee ID is never readable by the app
      await must(supabase.from("hd_account_requests").insert({
        facility_id: isStaff ? f.facility_id : profile!.facility_id, system: f.system, request_type: f.request_type,
        applicant_name: f.applicant_name.trim(), position: f.position.trim(), email: f.email.trim() || null,
        employee_id: f.employee_id.trim(), employment_status: f.employment_status,
        head_name: f.head_name.trim(), head_approved_on: f.head_approved_on,
      }));
      onSaved(); onClose();
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  }
  const fac = facMap.get(isStaff ? f.facility_id : (profile?.facility_id ?? ""));
  const noNhfr = !!fac && !fac.nhfr_code;
  return (
    <SidePanel title="New account request" onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-muted">Based on the DOH KMITS ICT Account Request Form (KMITS-ICTARF).</p>
        <Alert message={error} />
        {noNhfr && <Alert message="Register the facility in NHFR first." />}
        {isStaff && <FacilitySelect facilities={facilities} value={f.facility_id} onChange={(v) => set("facility_id", v)} required />}
        <div className="grid grid-cols-2 gap-2">
          <Field label="System"><select className="input" value={f.system} onChange={(e) => set("system", e.target.value)}>{ACCOUNT_SYSTEMS.map((s) => <option key={s}>{s}</option>)}</select></Field>
          <Field label="Request type"><select className="input" value={f.request_type} onChange={(e) => set("request_type", e.target.value)}>{ACCOUNT_TYPES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        </div>
        <Field label="Applicant name"><input className="input" required minLength={2} maxLength={120} value={f.applicant_name} onChange={(e) => set("applicant_name", e.target.value)} /></Field>
        <Field label="Position"><input className="input" required minLength={2} maxLength={120} value={f.position} onChange={(e) => set("position", e.target.value)} /></Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Employee ID number"><input className="input" required pattern="[A-Za-z0-9-]{3,20}" maxLength={20} value={f.employee_id} onChange={(e) => set("employee_id", e.target.value)} />
            <span className="text-sm text-muted">Shown masked (last 3 characters) after saving</span></Field>
          <Field label="Employment status"><select className="input" required value={f.employment_status} onChange={(e) => set("employment_status", e.target.value)}>
            <option value="">Choose...</option>{EMPLOYMENT_STATUSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
        </div>
        <Field label="Email (optional)"><input className="input" type="email" value={f.email} onChange={(e) => set("email", e.target.value)} /></Field>
        <fieldset className="grid grid-cols-2 gap-2">
          <legend className="label">Approved by office head</legend>
          <Field label="Head name"><input className="input" required minLength={2} maxLength={120} value={f.head_name} onChange={(e) => set("head_name", e.target.value)} /></Field>
          <Field label="Approval date"><input className="input" type="date" required max={manilaDate()} value={f.head_approved_on} onChange={(e) => set("head_approved_on", e.target.value)} /></Field>
        </fieldset>
        <p className="text-sm text-muted">Do not send passwords. Credentials are released by KMITS directly to the applicant.</p>
        <button className="btn w-full" disabled={busy || noNhfr || (isStaff && !f.facility_id)}>{busy ? "Saving..." : "Submit request"}</button>
      </form>
    </SidePanel>
  );
}

export default function Accounts() {
  const { isStaff } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(([k]) => k === params.get("tab")) ? params.get("tab")! : isStaff ? "Submitted" : "all";
  const ref = useRefData();
  const [sel, setSel] = useState<AccountRequest | null>(null);
  const [creating, setCreating] = useState(false);
  const [limit, setLimit] = useState(50);

  const res = useAsync(async () => {
    let q = supabase.from("hd_account_requests").select(COLS, { count: "exact" });
    if (tab !== "all") q = q.eq("status", tab);
    const { data, error, count } = await q.order("created_at", { ascending: false }).range(0, limit - 1);
    if (error) throw new Error(error.message);
    return { rows: data as AccountRequest[], count: count ?? 0 };
  }, [tab, limit]);
  const rows = res.data?.rows ?? [];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Account requests</h1>
        <div className="flex gap-2">
          {isStaff && tab === "Validated" && <Link to="/accounts/endorsement" className="btn btn-ghost">Print endorsement</Link>}
          <button className="btn" onClick={() => setCreating(true)}>New request</button>
        </div>
      </div>
      <div className="tabs" role="tablist" aria-label="Request status">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className="tab" onClick={() => setParams({ tab: k })}>{label}</button>
        ))}
      </div>
      <Alert message={res.error ?? ref.error} onRetry={() => { res.reload(); ref.reload(); }} />
      {res.loading && !res.data ? <p>Loading...</p> : !rows.length && !res.error ? <EmptyState>No requests in this view.</EmptyState> : (
        <div className="card !p-0 overflow-x-auto">
          <table className="rt">
            <thead><tr><th>#</th><th>Applicant</th><th>Facility</th><th>System</th><th>Type</th><th>Status</th><th>Requested</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} className="clickable" onClick={() => setSel(r)}>
                  <td data-label="#">{r.id}</td>
                  <td data-label="Applicant"><button className="text-left font-semibold text-primary underline" onClick={(e) => { e.stopPropagation(); setSel(r); }}>{r.applicant_name}</button>
                    <span className="block text-sm text-muted">{r.position}</span></td>
                  <td data-label="Facility">{ref.facMap.get(r.facility_id)?.name ?? ""}</td>
                  <td data-label="System">{r.system}</td>
                  <td data-label="Type">{r.request_type}</td>
                  <td data-label="Status"><StatusPill status={r.status} />
                    {r.status === "Endorsed to KMITS" && (() => {
                      const k = kmitsDeadline(r);
                      return k && (k.overdue
                        ? <span className="block text-sm font-semibold text-danger">KMITS overdue</span>
                        : <span className="block text-sm text-muted">KMITS due {formatDate(k.due)}</span>);
                    })()}</td>
                  <td data-label="Requested">{formatDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {res.data && res.data.count > rows.length && (
        <div className="text-center"><button className="btn btn-ghost" onClick={() => setLimit(limit + 50)}>Show more ({rows.length} of {res.data.count})</button></div>
      )}
      {sel && <RequestPanel r={sel} onClose={() => setSel(null)} onChanged={res.reload} />}
      {creating && <NewRequest onClose={() => setCreating(false)} onSaved={res.reload} />}
    </div>
  );
}
