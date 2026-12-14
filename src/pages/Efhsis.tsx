import { useMemo, useState, type FormEvent } from "react";
import { useAuth } from "../lib/auth";
import { errMsg, must, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { cellStatus, complianceRate, dueDate, lastPeriods, type CellStatus } from "../lib/efhsis";
import { addMonths, dayMonth, formatDate, manilaDate, monthShort } from "../lib/format";
import type { EfhsisSubmission, Facility } from "../lib/types";
import Alert from "../components/Alert";
import EfhsisMark, { STATUS_TITLE } from "../components/EfhsisMark";
import EmptyState from "../components/EmptyState";
import Field from "../components/Field";
import SidePanel from "../components/SidePanel";

type Edit = { facility: Facility; period: string; form: "M1" | "M2"; existing?: EfhsisSubmission };

function RecordPanel({ edit, onClose, onSaved }: { edit: Edit; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(edit.existing?.submitted_on ?? manilaDate());
  const [remarks, setRemarks] = useState(edit.existing?.remarks ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await must(supabase.from("hd_efhsis_submissions").upsert(
        { facility_id: edit.facility.id, period: edit.period, form: edit.form, submitted_on: date, remarks: remarks.trim() || null },
        { onConflict: "facility_id,period,form" }));
      onSaved(); onClose();
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  }
  return (
    <SidePanel title={`${edit.form} ${monthShort(edit.period)}`} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <p>{edit.facility.name}. Due {formatDate(dueDate(edit.period))}.</p>
        <Alert message={error} />
        <Field label="Date submitted"><input className="input" type="date" required max={manilaDate()} value={date} onChange={(e) => setDate(e.target.value)} /></Field>
        <Field label="Remarks"><textarea className="input" value={remarks} onChange={(e) => setRemarks(e.target.value)} /></Field>
        <button className="btn w-full" disabled={busy}>{busy ? "Saving..." : "Save submission date"}</button>
      </form>
    </SidePanel>
  );
}

export default function Efhsis() {
  const { isStaff, profile } = useAuth();
  const ref = useRefData();
  const today = manilaDate();
  const periods = useMemo(() => lastPeriods(addMonths(today.slice(0, 7) + "-01", -1), 6), [today]);
  const [province, setProvince] = useState("");
  const [tab, setTab] = useState<"grid" | "followup">("grid");
  const [edit, setEdit] = useState<Edit | null>(null);

  const res = useAsync(() => must<EfhsisSubmission[]>(supabase.from("hd_efhsis_submissions")
    .select("id, facility_id, period, form, submitted_on, remarks").gte("period", periods[0]).limit(1000)), [periods[0]]);

  const subMap = useMemo(() => new Map((res.data ?? []).map((s) => [`${s.facility_id}|${s.period}|${s.form}`, s])), [res.data]);
  const facs = ref.facilities.filter((f) => f.systems.includes("eFHSIS") && (isStaff || f.id === profile?.facility_id));
  const shown = facs.filter((f) => !province || f.province === province);
  const status = (f: Facility, p: string, form: string): CellStatus => cellStatus(p, subMap.get(`${f.id}|${p}|${form}`)?.submitted_on ?? null, today);

  const ready = !res.loading && !ref.loading && !!res.data;
  const byMonth = ready ? periods.map((p) => {
    const cells = shown.flatMap((f) => ["M1", "M2"].map((form) => status(f, p, form)));
    return { p, ...complianceRate(cells), pending: today <= dueDate(p), expected: cells.length, submitted: cells.filter((c) => c === "on_time" || c === "late").length };
  }) : [];
  const provinces = [...new Set(facs.map((f) => f.province))].sort();
  const byProvince = !ready ? [] : provinces.map((pr) => ({
    pr, ...complianceRate(facs.filter((f) => f.province === pr).flatMap((f) => periods.flatMap((p) => ["M1", "M2"].map((form) => status(f, p, form))))),
  }));
  const grouped = provinces.filter((pr) => !province || pr === province).map((pr) => ({ pr, list: shown.filter((f) => f.province === pr) }));

  const follow = shown.flatMap((f) => periods.flatMap((p) => ["M1", "M2"].filter((form) => status(f, p, form) === "missing").map((form) => ({ f, p, form }))))
    .sort((a, b) => a.p.localeCompare(b.p));

  const pctText = (r: number | null) => (r === null ? "-" : `${r}%`);

  return (
    <div className="space-y-3">
      <h1 className="text-2xl font-bold">{isStaff ? "eFHSIS submission compliance" : "eFHSIS status"}</h1>
      <p className="text-sm text-muted">Reports are due on the 15th of the month after the reporting period. M1 and M2 are shown for each month.</p>
      <Alert message={res.error ?? ref.error} onRetry={() => { res.reload(); ref.reload(); }} />
      {isStaff && (
        <div className="grid gap-3 md:grid-cols-2">
          <section className="card">
            <h2 className="mb-1 text-base">On-time rate by month{province ? ` (${province})` : ""}</h2>
            <ul className="space-y-1">
              {!ready && <li className="text-sm text-muted">Loading...</li>}
              {byMonth.map((m) => m.pending ? (
                <li key={m.p} className="grid grid-cols-[80px_1fr] items-center gap-2 text-sm min-[560px]:grid-cols-[80px_1fr_190px]">
                  <span>{monthShort(m.p)}</span>
                  <span className="h-3 rounded bg-[#eef1f3]"><span className="block h-3 rounded bg-[#9aa7b0]" style={{ width: `${m.expected ? Math.round((m.submitted / m.expected) * 100) : 0}%` }} /></span>
                  <span className="col-span-2 text-muted min-[560px]:col-span-1 min-[560px]:text-right">Due {dayMonth(dueDate(m.p))}: {m.submitted} of {m.expected} in</span>
                </li>
              ) : (
                <li key={m.p} className="grid grid-cols-[80px_1fr_100px] items-center gap-2 text-sm">
                  <span>{monthShort(m.p)}</span>
                  <span className="h-3 rounded bg-[#eef1f3]"><span className="block h-3 rounded bg-[#1d6b3a]" style={{ width: `${m.rate ?? 0}%` }} /></span>
                  <span className="text-right">{pctText(m.rate)} ({m.onTime}/{m.due})</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <h2 className="mb-1 text-base">On-time rate by province (6 months)</h2>
            <ul className="space-y-1">
              {!ready && <li className="text-sm text-muted">Loading...</li>}
              {byProvince.map((m) => (
                <li key={m.pr} className="grid grid-cols-[9.5rem_1fr_100px] items-center gap-2 text-sm">
                  <span>{m.pr}</span>
                  <span className="h-3 rounded bg-[#eef1f3]"><span className="block h-3 rounded bg-primary" style={{ width: `${m.rate ?? 0}%` }} /></span>
                  <span className="text-right">{pctText(m.rate)} ({m.onTime}/{m.due})</span>
                </li>
              ))}
              {ready && !byProvince.length && <li className="text-sm text-muted">No facilities yet.</li>}
            </ul>
          </section>
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="tabs" role="tablist">
          <button role="tab" aria-selected={tab === "grid"} className="tab" onClick={() => setTab("grid")}>Grid</button>
          {isStaff && <button role="tab" aria-selected={tab === "followup"} className="tab" onClick={() => setTab("followup")}>Follow up ({follow.length})</button>}
        </div>
        {isStaff && (
          <select className="input !w-auto" aria-label="Province" value={province} onChange={(e) => setProvince(e.target.value)}>
            <option value="">All provinces</option>{ref.provinces.map((p) => <option key={p}>{p}</option>)}
          </select>
        )}
      </div>
      <p className="flex flex-wrap gap-3 text-sm">
        {(["on_time", "late", "missing", "not_due"] as CellStatus[]).map((s) => <span key={s} className="flex items-center gap-1"><EfhsisMark form="" status={s} />{STATUS_TITLE(s)}</span>)}
      </p>
      {(res.loading || ref.loading) && !res.data ? <p>Loading...</p> : tab === "grid" ? (
        !shown.length ? <EmptyState>No facilities to show.</EmptyState> : (
          <div className="card !p-0 overflow-x-auto">
            <table className="rt">
              <thead><tr><th>Facility</th>{periods.map((p) => <th key={p}>{monthShort(p)}</th>)}</tr></thead>
              <tbody>
                {grouped.map(({ pr, list }) => (
                  <GroupRows key={pr} province={pr} list={list} periods={periods} cols={periods.length + 1}
                    status={status} subMap={subMap} canEdit={isStaff} onEdit={setEdit} />
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : !follow.length ? <EmptyState>No missing reports past due.</EmptyState> : (
        <div className="card !p-0 overflow-x-auto">
          <table className="rt">
            <thead><tr><th>Facility</th><th>Report</th><th>Was due</th><th>Contact</th><th>Phone</th><th></th></tr></thead>
            <tbody>
              {follow.map(({ f, p, form }) => (
                <tr key={`${f.id}${p}${form}`}>
                  <td data-label="Facility">{f.name}<span className="block text-sm text-muted">{f.province}</span></td>
                  <td data-label="Report">{form} {monthShort(p)}</td>
                  <td data-label="Was due">{formatDate(dueDate(p))}</td>
                  <td data-label="Contact">{f.contact_person ?? "-"}</td>
                  <td data-label="Phone">{f.phone ?? "-"}</td>
                  <td><button className="btn btn-ghost btn-sm" onClick={() => setEdit({ facility: f, period: p, form: form as "M1" | "M2" })}>Record date</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {edit && <RecordPanel edit={edit} onClose={() => setEdit(null)} onSaved={res.reload} />}
    </div>
  );
}

function GroupRows({ province, list, periods, cols, status, subMap, canEdit, onEdit }: {
  province: string; list: Facility[]; periods: string[]; cols: number;
  status: (f: Facility, p: string, form: string) => CellStatus; subMap: Map<string, EfhsisSubmission>;
  canEdit: boolean; onEdit: (e: Edit) => void;
}) {
  return (
    <>
      <tr><td colSpan={cols} className="!bg-[#eef3f5] font-bold">{province}</td></tr>
      {list.map((f) => (
        <tr key={f.id}>
          <td data-label="Facility"><span className="font-semibold">{f.name}</span></td>
          {periods.map((p) => (
            <td key={p} data-label={monthShort(p)}>
              <span className="flex gap-1">
                {(["M1", "M2"] as const).map((form) => (
                  <EfhsisMark key={form} form={form} status={status(f, p, form)} name={`${f.name} ${monthShort(p)}`}
                    onClick={canEdit ? () => onEdit({ facility: f, period: p, form, existing: subMap.get(`${f.id}|${p}|${form}`) }) : undefined} />
                ))}
              </span>
            </td>
          ))}
        </tr>
      ))}
    </>
  );
}
