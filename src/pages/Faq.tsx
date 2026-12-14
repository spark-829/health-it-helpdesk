import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useAuth } from "../lib/auth";
import { errMsg, must, useAsync } from "../lib/data";
import { supabase } from "../lib/supabase";
import { SYSTEMS, type Faq as FaqRow, type System } from "../lib/types";
import Alert from "../components/Alert";
import EmptyState from "../components/EmptyState";
import Field from "../components/Field";
import SidePanel from "../components/SidePanel";

const COLS = "id, question, answer, system, is_published, views, source_ticket_id, created_at, updated_at";
type Draft = { id?: number; question: string; answer: string; system: System; is_published: boolean; source_ticket_id: number | null };

function Editor({ draft, onClose, onSaved }: { draft: Draft; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState(draft);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const row = { question: d.question.trim(), answer: d.answer.trim(), system: d.system, is_published: d.is_published, source_ticket_id: d.source_ticket_id };
      if (d.id) await must(supabase.from("hd_faqs").update(row).eq("id", d.id));
      else {
        const created = await must<{ id: number }>(supabase.from("hd_faqs").insert(row).select("id").single());
        if (d.source_ticket_id) await must(supabase.from("hd_tickets").update({ faq_id: created.id }).eq("id", d.source_ticket_id));
      }
      onSaved(); onClose();
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  }
  return (
    <SidePanel title={d.id ? "Edit article" : "New article"} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3">
        <Alert message={error} />
        <Field label="Question"><input className="input" required minLength={5} maxLength={300} value={d.question} onChange={(e) => setD({ ...d, question: e.target.value })} /></Field>
        <Field label="Answer"><textarea className="input" rows={8} required minLength={5} maxLength={8000} value={d.answer} onChange={(e) => setD({ ...d, answer: e.target.value })} /></Field>
        <Field label="System"><select className="input" value={d.system} onChange={(e) => setD({ ...d, system: e.target.value as System })}>{SYSTEMS.map((s) => <option key={s}>{s}</option>)}</select></Field>
        <label className="flex items-center gap-2"><input type="checkbox" checked={d.is_published} onChange={(e) => setD({ ...d, is_published: e.target.checked })} />Published (visible to facilities)</label>
        {d.source_ticket_id && <p className="text-sm text-muted">Source: ticket #{d.source_ticket_id}</p>}
        <button className="btn w-full" disabled={busy}>{busy ? "Saving..." : "Save article"}</button>
      </form>
    </SidePanel>
  );
}

export default function Faq() {
  const { isStaff } = useAuth();
  const loc = useLocation();
  const nav = useNavigate();
  const [text, setText] = useState("");
  const [term, setTerm] = useState("");
  const [system, setSystem] = useState("");
  const [open, setOpen] = useState<number | null>(null);
  const [bump, setBump] = useState<Record<number, number>>({});
  const viewed = useRef(new Set<number>());
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    const h = setTimeout(() => setTerm(text.trim()), 300);
    return () => clearTimeout(h);
  }, [text]);

  useEffect(() => {
    const st = loc.state as { draft?: Partial<Draft> } | null;
    if (isStaff && st?.draft) {
      setDraft({ question: "", answer: "", system: "Other", is_published: true, source_ticket_id: null, ...st.draft });
      nav(loc.pathname, { replace: true, state: null });
    }
  }, [loc.state, loc.pathname, isStaff, nav]);

  const res = useAsync(async () => {
    let q = supabase.from("hd_faqs").select(COLS);
    if (term.length >= 2) q = q.textSearch("fts", term, { type: "websearch", config: "english" });
    if (system) q = q.eq("system", system);
    return must<FaqRow[]>(q.order("views", { ascending: false }).limit(100));
  }, [term, system]);
  const rows = res.data ?? [];

  function toggle(id: number) {
    const opening = open !== id;
    setOpen(opening ? id : null);
    if (opening && !viewed.current.has(id)) {
      viewed.current.add(id);
      void supabase.rpc("hd_faq_viewed", { p_id: id }).then(({ error }) => {
        if (!error) setBump((b) => ({ ...b, [id]: (b[id] ?? 0) + 1 }));
      });
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">FAQ</h1>
        {isStaff && <button className="btn" onClick={() => setDraft({ question: "", answer: "", system: "Other", is_published: true, source_ticket_id: null })}>New article</button>}
      </div>
      <input className="input !min-h-12 !text-lg" type="search" aria-label="Search the FAQ" placeholder="Search answers, for example: eFHSIS upload error"
        value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by system">
        {["", ...SYSTEMS].map((s) => (
          <button key={s} aria-pressed={system === s} onClick={() => setSystem(s)}
            className={`rounded-full border px-3 py-1 text-sm font-semibold ${system === s ? "border-primary bg-primary text-white" : "border-line bg-white text-ink"}`}>{s || "All"}</button>
        ))}
      </div>
      <Alert message={res.error} onRetry={res.reload} />
      {res.loading && !res.data ? <p>Loading...</p> : !rows.length && !res.error ? <EmptyState>No answers found. Try other words, or log a ticket.</EmptyState> : (
        <ul className="space-y-2">
          {rows.map((f) => (
            <li key={f.id} className="card !p-0">
              <h2 className="text-base">
                <button className="flex w-full items-start justify-between gap-3 p-3 text-left font-semibold" aria-expanded={open === f.id} onClick={() => toggle(f.id)}>
                  <span>{f.question}{!f.is_published && <span className="ml-2 pill bg-[#eef1f3] text-muted">Unpublished</span>}</span>
                  <span className="shrink-0 text-sm font-normal text-muted">{f.system}</span>
                </button>
              </h2>
              {open === f.id && (
                <div className="border-t border-line p-3">
                  <p className="whitespace-pre-wrap">{f.answer}</p>
                  {isStaff && (
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-muted">
                      <span>{f.views + (bump[f.id] ?? 0)} {f.views + (bump[f.id] ?? 0) === 1 ? "view" : "views"}</span>
                      {f.source_ticket_id && <Link to={`/tickets/${f.source_ticket_id}`}>Source ticket #{f.source_ticket_id}</Link>}
                      <button className="btn btn-ghost btn-sm ml-auto" onClick={() => setDraft({ id: f.id, question: f.question, answer: f.answer, system: f.system, is_published: f.is_published, source_ticket_id: f.source_ticket_id })}>Edit</button>
                      <button className="btn btn-ghost btn-sm" onClick={async () => {
                        try { await must(supabase.from("hd_faqs").update({ is_published: !f.is_published }).eq("id", f.id)); res.reload(); } catch (e) { alert(errMsg(e)); }
                      }}>{f.is_published ? "Unpublish" : "Publish"}</button>
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {draft && <Editor draft={draft} onClose={() => setDraft(null)} onSaved={res.reload} />}
    </div>
  );
}
