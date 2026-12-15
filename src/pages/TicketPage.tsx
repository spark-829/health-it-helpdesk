import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useAuth } from "../lib/auth";
import { describeTicketChanges } from "../lib/history";
import { errMsg, must, TICKET_COLS, useAsync, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { ARTA_CLASSES, CATEGORIES, PRIORITIES, SYSTEMS, type AuditRow, type CsmResponse, type Faq, type Ticket, type TicketComment } from "../lib/types";
import { artaDeadline } from "../lib/deadlines";
import { CSM_ITEMS } from "../lib/csm";
import { formatDate, formatDateTime } from "../lib/format";
import { slaState } from "../lib/sla";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import Field from "../components/Field";
import Fold from "../components/Fold";
import PriorityTag from "../components/PriorityTag";
import StatusPill from "../components/StatusPill";

const SUBMIT_STATUSES = ["Open", "Pending", "Solved"];
const CSM_COLS = "ticket_id, sqd_time, sqd_communication, sqd_courtesy, sqd_outcome, comment, created_at";
const NO_CSM = null as CsmResponse | null;

export default function TicketPage() {
  const { id } = useParams();
  const { profile, isStaff } = useAuth();
  const ref = useRefData();
  const nav = useNavigate();
  const tid = /^\d{1,12}$/.test(id ?? "") ? Number(id) : NaN;

  const res = useAsync(async () => {
    if (Number.isNaN(tid)) return { ticket: null, comments: [], lastVisit: null as string | null, people: new Map<string, string>(), csm: NO_CSM };
    const ticket = await must<Ticket | null>(supabase.from("hd_tickets").select(TICKET_COLS).eq("id", tid).maybeSingle());
    if (!ticket) return { ticket: null, comments: [], lastVisit: null as string | null, people: new Map<string, string>(), csm: NO_CSM };
    const [comments, visit, csm] = await Promise.all([
      must<TicketComment[]>(supabase.from("hd_ticket_comments").select("id, ticket_id, author_id, body, is_internal, created_at")
        .eq("ticket_id", tid).order("created_at", { ascending: true }).limit(500)),
      isStaff
        ? must<{ visit_date: string }[]>(supabase.from("hd_visits").select("visit_date").eq("facility_id", ticket.facility_id)
          .order("visit_date", { ascending: false }).limit(1))
        : Promise.resolve([]),
      must<CsmResponse | null>(supabase.from("hd_csm_responses").select(CSM_COLS).eq("ticket_id", tid).maybeSingle()),
    ]);
    // names of facility users who wrote on the ticket (staff can read their profiles; facility users only see their own)
    const others = [...new Set(comments.map((c) => c.author_id))];
    const people = new Map<string, string>(isStaff && others.length
      ? (await must<{ id: string; full_name: string }[]>(supabase.from("hd_profiles").select("id, full_name").in("id", others))).map((p) => [p.id, p.full_name])
      : []);
    return { ticket, comments, lastVisit: visit[0]?.visit_date ?? null, people, csm };
  }, [tid, isStaff]);

  const [tab, setTab] = useState<"public" | "internal">("public");
  const [body, setBody] = useState("");
  const [submitChoice, setSubmitChoice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Pick<Ticket, "status" | "priority" | "assignee_id" | "system" | "category" | "arta_class">>>({});
  const [unit, setUnit] = useState("");
  const [csmAnswers, setCsmAnswers] = useState<Record<string, number>>({});
  const [csmComment, setCsmComment] = useState("");
  const [faqs, setFaqs] = useState<Pick<Faq, "id" | "question" | "answer">[] | null>(null);
  const [history, setHistory] = useState<AuditRow[] | null>(null);

  const t = res.data?.ticket;
  const comments = res.data?.comments ?? [];
  if (res.loading && !res.data) return <p>Loading...</p>;
  if (res.error) return <Alert message={res.error} />;
  if (!t) return <EmptyState>Ticket #{id} was not found, or you do not have access to it.</EmptyState>;

  const fac = ref.facMap.get(t.facility_id);
  const closed = t.status === "Closed";
  const submitStatus = submitChoice ?? (t.status === "New" ? "Open" : t.status);
  const submitOptions = SUBMIT_STATUSES.includes(submitStatus) ? SUBMIT_STATUSES : [submitStatus, ...SUBMIT_STATUSES];
  const cur = { ...t, ...edit };
  const sla = slaState(t);
  const arta = artaDeadline({ ...t, arta_class: cur.arta_class });
  const artaClass = arta.overdue ? "font-semibold text-danger" : "";
  const csm = res.data?.csm ?? null;
  const canRate = !isStaff && t.requester_id === profile?.id && (t.status === "Solved" || t.status === "Closed");
  const csmComplete = CSM_ITEMS.every((i) => csmAnswers[i.key]);
  const unacknowledged = !t.acknowledged_at;
  const authorName = (c: TicketComment) =>
    c.author_id === profile?.id ? "You" : ref.staffMap.get(c.author_id)?.full_name ?? res.data?.people.get(c.author_id)
      ?? (c.author_id === t.requester_id ? t.requester_name : `${fac?.name ?? "Facility"} user`);

  async function run(fn: () => Promise<void>) {
    setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError(errMsg(e)); } finally { setBusy(false); }
  }

  const postComment = (statusAfter?: string) => run(async () => {
    const text = body.trim();
    if (!text) throw new Error("Write a message first.");
    await must(supabase.from("hd_ticket_comments").insert({ ticket_id: tid, body: text, is_internal: isStaff && tab === "internal" }));
    if (statusAfter && statusAfter !== t.status) {
      // a public staff reply may already have moved New to Open; set the requested status explicitly
      await must(supabase.from("hd_tickets").update({ status: statusAfter }).eq("id", tid));
    }
    setBody(""); setEdit({}); setSubmitChoice(null);
    res.reload();
  });

  const save = () => run(async () => {
    if (!Object.keys(edit).length) return;
    if (edit.status === "Closed" && !window.confirm("Closed tickets cannot be changed. Close this ticket?")) return;
    await must(supabase.from("hd_tickets").update(edit).eq("id", tid));
    setEdit({}); res.reload();
  });

  const takeIt = () => run(async () => {
    await must(supabase.from("hd_tickets").update({ assignee_id: profile!.id }).eq("id", tid));
    setEdit({}); res.reload();
  });

  const acknowledge = () => run(async () => {
    await must(supabase.from("hd_tickets").update({ acknowledged_at: new Date().toISOString() }).eq("id", tid));
    res.reload();
  });

  const endorse = () => run(async () => {
    const name = unit.trim();
    if (!window.confirm(`Endorse this ticket to ${name} and close it?`)) return;
    await must(supabase.rpc("hd_ticket_endorse", { p_id: tid, p_unit: name }));
    setUnit(""); setEdit({}); res.reload();
  });

  const submitCsm = () => run(async () => {
    await must(supabase.from("hd_csm_responses").insert({
      ticket_id: tid, sqd_time: csmAnswers.sqd_time, sqd_communication: csmAnswers.sqd_communication,
      sqd_courtesy: csmAnswers.sqd_courtesy, sqd_outcome: csmAnswers.sqd_outcome, comment: csmComment.trim() || null,
    }));
    res.reload();
  });

  async function loadFaqs() {
    if (faqs) return;
    try {
      setFaqs(await must(supabase.from("hd_faqs").select("id, question, answer").eq("is_published", true).order("views", { ascending: false }).limit(100)));
    } catch (e) { setError(errMsg(e)); }
  }

  async function loadHistory(open: boolean) {
    if (!open || history) return;
    try {
      setHistory(await must<AuditRow[]>(supabase.from("hd_audit_log").select("id, table_name, row_id, action, actor, changes, at")
        .eq("table_name", "hd_tickets").eq("row_id", String(tid)).order("at", { ascending: false }).limit(50)));
    } catch (e) { setError(errMsg(e)); }
  }

  const historyNames = { staff: (sid: string) => ref.staffMap.get(sid)?.full_name, facility: (fid: string) => ref.facMap.get(fid)?.name };

  function saveAsFaq() {
    const lastReply = [...comments].reverse().find((c) => !c.is_internal && ref.staffMap.has(c.author_id));
    nav("/faq", { state: { draft: { question: t!.subject, answer: lastReply?.body ?? "", system: t!.system, source_ticket_id: t!.id } } });
  }

  const dirty = Object.keys(edit).length > 0;
  const statusOptions = t.status === "Solved" ? ["New", "Open", "Pending", "Solved", "Closed"] : ["New", "Open", "Pending", "Solved"];

  return (
    <div className="grid gap-4 min-[900px]:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-3">
        <section className="card">
          <p className="text-sm text-muted">Ticket #{t.id}</p>
          <h1 className="text-xl font-bold">{t.subject}</h1>
          <p className="text-sm text-muted">
            {t.requester_name} at {isStaff && fac ? <Link to={`/facilities/${fac.id}`}>{fac.name}</Link> : fac?.name ?? "your facility"}
            {" "}via {t.channel}, created {formatDateTime(t.created_at)}
            {t.acknowledged_at && ` · Acknowledged ${formatDateTime(t.acknowledged_at)}`}
          </p>
          {unacknowledged && isStaff && !closed && <button className="btn btn-ghost mt-1 !py-1 text-sm" disabled={busy} onClick={acknowledge}>Acknowledge</button>}
          {unacknowledged && !isStaff && <p className="mt-1 text-sm text-muted">Waiting for acknowledgement</p>}
          {t.endorsed_unit && (
            <p className="mt-2 rounded bg-[#efe8fb] p-2">Endorsed to {t.endorsed_unit} on {formatDate(t.endorsed_at)}. That unit will contact you directly.</p>
          )}
          <p className="mt-2 whitespace-pre-wrap">{t.description}</p>
        </section>

        <section className="space-y-2" aria-label="Conversation">
          {comments.length === 0 && <EmptyState>No replies yet.</EmptyState>}
          {comments.map((c) => (
            <article key={c.id} className={`rounded-md border p-3 ${c.is_internal ? "border-[#e6c970] bg-[#fff8dc]" : "border-line bg-white"}`}>
              <p className="text-sm text-muted">
                <b className="text-ink">{authorName(c)}</b> {formatDateTime(c.created_at)}
                {c.is_internal && <b className="ml-2 text-warn">Internal note</b>}
              </p>
              <p className="whitespace-pre-wrap">{c.body}</p>
            </article>
          ))}
        </section>

        <section className="card space-y-2">
          <Alert message={error} />
          {closed ? <p className="text-muted">This ticket is closed. Open a follow-up ticket instead.</p> : (
            <>
              {isStaff && (
                <div className="tabs" role="tablist" aria-label="Reply type">
                  <button role="tab" aria-selected={tab === "public"} className="tab" onClick={() => setTab("public")}>Public reply</button>
                  <button role="tab" aria-selected={tab === "internal"} className="tab" onClick={() => setTab("internal")}>Internal note</button>
                </div>
              )}
              <Field label={isStaff ? (tab === "internal" ? "Internal note (not visible to the facility)" : "Public reply") : "Your reply"}>
                <textarea className={`input ${tab === "internal" && isStaff ? "!bg-[#fff8dc]" : ""}`} rows={4} maxLength={8000} value={body} onChange={(e) => setBody(e.target.value)} />
              </Field>
              {isStaff ? (
                <div className="flex flex-wrap items-end gap-2">
                  <select className="input !w-auto" aria-label="Insert FAQ answer" value="" onFocus={loadFaqs}
                    onChange={(e) => { const f = faqs?.find((x) => String(x.id) === e.target.value); if (f) setBody((b) => (b ? b + "\n\n" : "") + f.answer); }}>
                    <option value="">Insert FAQ answer</option>
                    {(faqs ?? []).map((f) => <option key={f.id} value={f.id}>{f.question.slice(0, 70)}</option>)}
                  </select>
                  <span className="ml-auto flex gap-1">
                    <select className="input !w-auto" aria-label="Status after submit" value={submitStatus} onChange={(e) => setSubmitChoice(e.target.value)}>
                      {submitOptions.map((s) => <option key={s}>{s}</option>)}
                    </select>
                    <button className="btn" disabled={busy || !body.trim()} onClick={() => postComment(submitStatus)}>Submit as {submitStatus}</button>
                  </span>
                </div>
              ) : (
                <button className="btn" disabled={busy || !body.trim()} onClick={() => postComment()}>Send reply</button>
              )}
              {!isStaff && t.status === "Solved" && <p className="text-sm text-muted">Replying reopens this ticket.</p>}
            </>
          )}
        </section>

        {canRate && (csm ? (
          <section className="card"><p>Thank you. You rated this service on {formatDate(csm.created_at)}.</p></section>
        ) : (
          <section className="card space-y-2">
            <h2 className="text-lg">Rate our service (Client Satisfaction Measurement)</h2>
            <p className="text-sm text-muted">1 = Strongly disagree, 5 = Strongly agree</p>
            {CSM_ITEMS.map((i) => (
              <fieldset key={i.key} className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <legend className="font-semibold">{i.text}</legend>
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="flex items-center gap-1">
                    <input type="radio" name={i.key} value={n} checked={csmAnswers[i.key] === n} onChange={() => setCsmAnswers({ ...csmAnswers, [i.key]: n })} />{n}
                  </label>
                ))}
              </fieldset>
            ))}
            <Field label="Comment (optional)"><textarea className="input" rows={2} maxLength={1000} value={csmComment} onChange={(e) => setCsmComment(e.target.value)} /></Field>
            <button className="btn" disabled={busy || !csmComplete} onClick={submitCsm}>Submit</button>
          </section>
        ))}
      </div>

      <aside className="space-y-3">
        <section className="card space-y-2">
          <h2 className="text-lg">Details</h2>
          {isStaff && !closed ? (
            <>
              <Field label="Status"><select className="input" value={cur.status} onChange={(e) => setEdit({ ...edit, status: e.target.value as Ticket["status"] })}>
                {statusOptions.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Priority"><select className="input" value={cur.priority} onChange={(e) => setEdit({ ...edit, priority: e.target.value as Ticket["priority"] })}>
                {PRIORITIES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="Assignee">
                <select className="input" value={cur.assignee_id ?? ""} onChange={(e) => setEdit({ ...edit, assignee_id: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {ref.staff.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
                {t.assignee_id !== profile?.id && <button type="button" className="mt-1 text-sm text-primary underline" onClick={takeIt} disabled={busy}>Take it</button>}
              </Field>
              <Field label="System"><select className="input" value={cur.system} onChange={(e) => setEdit({ ...edit, system: e.target.value as Ticket["system"] })}>
                {SYSTEMS.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <Field label="ARTA class"><select className="input" value={cur.arta_class} onChange={(e) => setEdit({ ...edit, arta_class: e.target.value as Ticket["arta_class"] })}>
                {ARTA_CLASSES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <p className={`text-sm ${artaClass || "text-muted"}`}>Deadline (RA 11032): {arta.label}</p>
              <Field label="Category"><select className="input" value={cur.category} onChange={(e) => setEdit({ ...edit, category: e.target.value as Ticket["category"] })}>
                {CATEGORIES.map((s) => <option key={s}>{s}</option>)}</select></Field>
              <button className="btn w-full" disabled={busy || !dirty} onClick={save}>Save changes</button>
            </>
          ) : (
            <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
              <dt className="text-muted">Status</dt><dd><StatusPill status={t.status} /></dd>
              <dt className="text-muted">Priority</dt><dd><PriorityTag priority={t.priority} /></dd>
              <dt className="text-muted">Assignee</dt><dd>{t.assignee_id ? ref.staffMap.get(t.assignee_id)?.full_name ?? "Staff" : "Unassigned"}</dd>
              <dt className="text-muted">System</dt><dd>{t.system}</dd>
              <dt className="text-muted">Category</dt><dd>{t.category}</dd>
              <dt className="text-muted">ARTA class</dt><dd>{t.arta_class}</dd>
              <dt className="text-muted">Deadline (RA 11032)</dt><dd className={artaClass}>{arta.label}</dd>
            </dl>
          )}
        </section>

        {isStaff && (
          <>
            <section className="card">
              <h2 className="mb-1 text-lg">Internal targets (demo)</h2>
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                <dt className="text-muted">First response due</dt><dd>{formatDateTime(t.first_response_due)}</dd>
                <dt className="text-muted">First response</dt>
                <dd className={sla.firstResponse.breached ? "font-semibold text-danger" : ""}>{t.first_response_at ? formatDateTime(t.first_response_at) + " (" + sla.firstResponse.label + ")" : sla.firstResponse.label}</dd>
                <dt className="text-muted">Resolution due</dt><dd>{formatDateTime(t.resolve_due)}</dd>
                <dt className="text-muted">Resolution</dt>
                <dd className={sla.resolution.breached ? "font-semibold text-danger" : ""}>{t.solved_at ? formatDateTime(t.solved_at) + " (" + sla.resolution.label + ")" : sla.resolution.label}</dd>
              </dl>
              <p className="mt-1 text-sm">{csm ? `CSM: avg ${((csm.sqd_time + csm.sqd_communication + csm.sqd_courtesy + csm.sqd_outcome) / 4).toFixed(1)}/5` : "CSM: not rated"}</p>
            </section>
            {fac && (
              <section className="card">
                <h2 className="mb-1 text-lg">Facility</h2>
                <p className="font-semibold"><Link to={`/facilities/${fac.id}`}>{fac.name}</Link></p>
                <p className="text-sm text-muted">{fac.type}, {fac.municipality}, {fac.province}</p>
                <p className="text-sm">Systems: {fac.systems.join(", ") || "none"}</p>
                <p className="text-sm">EMR status: {fac.emr_status}</p>
                <p className="text-sm">Contact: {fac.contact_person ?? "-"} {fac.phone ?? ""}</p>
                <p className="text-sm">Last visit: {formatDate(res.data?.lastVisit)}</p>
              </section>
            )}
            {!closed && (
              <section className="card">
                <Fold title="Endorse to another unit">
                  <div className="space-y-2">
                    <Field label="Unit name"><input className="input" minLength={2} maxLength={120} value={unit} onChange={(e) => setUnit(e.target.value)} /></Field>
                    <p className="text-sm text-muted">Closes the ticket and tells the requester where it went.</p>
                    <button className="btn w-full" disabled={busy || unit.trim().length < 2} onClick={endorse}>Endorse and close</button>
                  </div>
                </Fold>
              </section>
            )}
            <section className="card space-y-2">
              <button className="btn btn-ghost w-full" onClick={saveAsFaq}>Save as FAQ</button>
              <Fold title="History" onToggle={loadHistory}>
                {!history ? <p className="text-sm">Loading...</p> : history.length === 0 ? <p className="text-sm text-muted">No changes recorded.</p> : (
                  <ul className="space-y-1 text-sm">
                    {history.map((h) => (
                      <li key={h.id}>
                        <span className="text-muted">{formatDateTime(h.at)}</span>{" "}
                        {h.action === "insert" ? "Created" : describeTicketChanges(h.changes, historyNames).join("; ") || "SLA times updated"}
                        {h.actor && <span className="text-muted"> by {ref.staffMap.get(h.actor)?.full_name ?? res.data?.people.get(h.actor) ?? "facility user"}</span>}
                      </li>
                    ))}
                  </ul>
                )}
              </Fold>
            </section>
          </>
        )}
      </aside>
    </div>
  );
}
