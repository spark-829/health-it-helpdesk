import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { useAuth } from "../lib/auth";
import { errMsg, must, useRefData } from "../lib/data";
import { supabase } from "../lib/supabase";
import { defaultArtaClass, ARTA_DAYS } from "../lib/deadlines";
import { ARTA_CLASSES, CATEGORIES, CHANNELS, PRIORITIES, SYSTEMS, type Category, type Faq } from "../lib/types";
import Alert from "../components/Alert";
import Field from "../components/Field";
import FacilitySelect from "../components/FacilitySelect";

type Suggestion = Pick<Faq, "id" | "question" | "answer" | "system">;

export default function NewTicket() {
  const { profile, isStaff } = useAuth();
  const nav = useNavigate();
  const { facilities, error: refError } = useRefData();
  const [f, setF] = useState({
    facility_id: "", requester_name: "", channel: "Phone", system: "iClinicSys", category: "Login and account",
    priority: "Normal", arta_class: "", subject: "", description: "",
  });
  const set = (k: keyof typeof f, v: string) => setF((s) => ({ ...s, [k]: v }));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sugg, setSugg] = useState<Suggestion[]>([]);
  const [suggError, setSuggError] = useState<string | null>(null);
  const [openId, setOpenId] = useState<number | null>(null);
  const artaDefault = defaultArtaClass(f.category as Category);

  useEffect(() => {
    const q = f.subject.trim();
    if (q.length < 3) { setSugg([]); return; }
    const h = setTimeout(async () => {
      try {
        setSuggError(null);
        setSugg(await must<Suggestion[]>(supabase.rpc("hd_faq_suggest", { p_q: q })));
      } catch (e) { setSuggError(errMsg(e)); }
    }, 300);
    return () => clearTimeout(h);
  }, [f.subject]);

  function openSuggestion(id: number) {
    const opening = openId !== id;
    setOpenId(opening ? id : null);
    if (opening) void supabase.rpc("hd_faq_viewed", { p_id: id });
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const base = { system: f.system, category: f.category, subject: f.subject.trim(), description: f.description.trim() };
      const row = isStaff
        ? { ...base, facility_id: f.facility_id, requester_name: f.requester_name.trim(), channel: f.channel, priority: f.priority, ...(f.arta_class ? { arta_class: f.arta_class } : {}) }
        : { ...base, facility_id: profile!.facility_id, requester_name: profile!.full_name, channel: "Portal" };
      const created = await must<{ id: number }>(supabase.from("hd_tickets").insert(row).select("id").single());
      nav(`/tickets/${created.id}`);
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-3">
      <h1 className="text-2xl font-bold">{isStaff ? "Log a call" : "Submit a request"}</h1>
      <form onSubmit={submit} className="card space-y-3">
        <Alert message={error ?? refError} />
        {isStaff && (
          <div className="grid gap-3 md:grid-cols-2">
            <FacilitySelect facilities={facilities} value={f.facility_id} onChange={(v) => set("facility_id", v)} required />
            <div className="space-y-3">
              <Field label="Caller name"><input className="input" required minLength={2} maxLength={120} value={f.requester_name} onChange={(e) => set("requester_name", e.target.value)} /></Field>
              <Field label="Channel"><select className="input" value={f.channel} onChange={(e) => set("channel", e.target.value)}>{CHANNELS.map((c) => <option key={c}>{c}</option>)}</select></Field>
            </div>
          </div>
        )}
        <div className={`grid gap-3 ${isStaff ? "md:grid-cols-2 lg:grid-cols-4" : "md:grid-cols-2"}`}>
          <Field label="System"><select className="input" value={f.system} onChange={(e) => set("system", e.target.value)}>{SYSTEMS.map((c) => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Category"><select className="input" value={f.category} onChange={(e) => set("category", e.target.value)}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></Field>
          {isStaff && <Field label="Priority"><select className="input" value={f.priority} onChange={(e) => set("priority", e.target.value)}>{PRIORITIES.map((c) => <option key={c}>{c}</option>)}</select></Field>}
          {isStaff && <Field label="ARTA class"><select className="input" value={f.arta_class} onChange={(e) => set("arta_class", e.target.value)}>
            <option value="">Default for category: {artaDefault}</option>{ARTA_CLASSES.map((c) => <option key={c}>{c}</option>)}</select></Field>}
        </div>
        <Field label="Subject"><input className="input" required minLength={5} maxLength={200} value={f.subject} onChange={(e) => set("subject", e.target.value)} /></Field>
        {(sugg.length > 0 || suggError) && (
          <section className="rounded-md border border-[#9bc8d4] bg-[#e0f1f5] p-3" aria-live="polite">
            <h2 className="mb-1 text-base">Suggested answers</h2>
            <Alert message={suggError} />
            <ul className="space-y-1">
              {sugg.map((s) => (
                <li key={s.id}>
                  <button type="button" className="text-left font-semibold text-primary underline" aria-expanded={openId === s.id} onClick={() => openSuggestion(s.id)}>{s.question}</button>
                  {openId === s.id && <p className="mt-1 whitespace-pre-wrap rounded bg-white p-2 text-sm">{s.answer}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}
        <Field label="Description"><textarea className="input" required minLength={5} maxLength={8000} rows={5} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
        {!isStaff && <p className="text-sm text-muted">Citizen's Charter (RA 11032): we act on this within {ARTA_DAYS[artaDefault]} working days.</p>}
        <div className="flex gap-2">
          <button className="btn" disabled={busy || (isStaff && !f.facility_id)}>{busy ? "Saving..." : isStaff ? "Log ticket" : "Submit request"}</button>
          <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>Cancel</button>
        </div>
      </form>
    </div>
  );
}
