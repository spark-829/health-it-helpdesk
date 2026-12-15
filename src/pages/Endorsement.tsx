import { useState } from "react";
import { Link } from "react-router";
import { errMsg, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { formatDate, manilaDate } from "../lib/format";
import { isDelegated, type AccountRequest } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";

export default function Endorsement() {
  const ref = useRefData();
  const res = useAsync(async () => {
    const rows = await must<AccountRequest[]>(supabase.from("hd_account_requests")
      .select("id, facility_id, system, request_type, applicant_name, position, email, employee_id_masked, employment_status, status, validated_at")
      .eq("status", "Validated").order("validated_at", { ascending: true }).limit(500));
    return rows.filter((r) => !isDelegated(r.system));
  }, []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const rows = res.data ?? [];

  async function markAll() {
    if (!window.confirm(`Mark ${rows.length} request(s) as endorsed to KMITS?`)) return;
    setBusy(true); setError(null);
    try {
      await must(supabase.from("hd_account_requests").update({ status: "Endorsed to KMITS" }).in("id", rows.map((r) => r.id)));
      res.reload();
    } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">Endorsement list</h1>
        <div className="flex gap-2">
          <Link to="/accounts?tab=Validated" className="btn btn-ghost">Back</Link>
          <button className="btn btn-ghost" onClick={() => window.print()} disabled={!rows.length}>Print</button>
          <button className="btn" onClick={markAll} disabled={busy || !rows.length}>Mark all as Endorsed</button>
        </div>
      </div>
      <Alert message={error ?? res.error ?? ref.error} />
      <section className="card">
        <div className="print-only mb-3">
          <p>To: KMITS (Knowledge Management and Information Technology Service)</p>
          <p>From: ICT Unit, Regional Office (demo with fictional data)</p>
          <p>Date: {formatDate(manilaDate())}</p>
        </div>
        <h2 className="mb-2 text-lg">Endorsement of validated username and password requests</h2>
        <p className="mb-2 text-sm text-muted">The following requests were validated: employment verified, signed by the facility head, system orientation finished. Credentials are released by KMITS directly to the applicants.</p>
        <p className="print-only mb-2 text-sm">Full employee ID numbers are on the signed request forms.</p>
        {res.loading ? <p>Loading...</p> : !rows.length ? <EmptyState>No validated requests waiting for endorsement.</EmptyState> : (
          <table className="rt">
            <thead><tr><th>#</th><th>Applicant</th><th>Position</th><th>Employee ID / status</th><th>Facility</th><th>System</th><th>Type</th><th>Validated</th></tr></thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td data-label="#">{i + 1}</td><td data-label="Applicant">{r.applicant_name}</td><td data-label="Position">{r.position}</td>
                  <td data-label="Employee ID / status">{r.employee_id_masked ?? "-"} · {r.employment_status ?? "-"}</td>
                  <td data-label="Facility">{ref.facMap.get(r.facility_id)?.name ?? ""}</td><td data-label="System">{r.system}</td>
                  <td data-label="Type">{r.request_type}</td><td data-label="Validated">{formatDate(r.validated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="print-only mt-12 grid grid-cols-2 gap-12">
          <p className="border-t border-black pt-1">Prepared by (ICT support)</p>
          <p className="border-t border-black pt-1">Noted by (ICT unit head)</p>
        </div>
      </section>
    </div>
  );
}
