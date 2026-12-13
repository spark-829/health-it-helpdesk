import { useMemo, useState } from "react";
import type { Facility } from "../lib/types";

/** Searchable select: a text filter above a native select, so it stays keyboard and screen reader friendly. */
export default function FacilitySelect({ facilities, value, onChange, required, label = "Facility", allowEmpty }: {
  facilities: Facility[]; value: string; onChange: (id: string) => void; required?: boolean; label?: string; allowEmpty?: string;
}) {
  const [text, setText] = useState("");
  const list = useMemo(() => {
    const q = text.trim().toLowerCase();
    const l = q ? facilities.filter((f) => `${f.name} ${f.municipality} ${f.type}`.toLowerCase().includes(q)) : facilities;
    const sel = facilities.find((f) => f.id === value);
    return sel && !l.includes(sel) ? [sel, ...l] : l;
  }, [facilities, text, value]);
  return (
    <div>
      <span className="label">{label}</span>
      <input className="input mb-1" type="search" placeholder="Type to search facilities" aria-label={`Search ${label.toLowerCase()}`}
        value={text} onChange={(e) => setText(e.target.value)} />
      <select className="input" value={value} required={required} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        <option value="">{allowEmpty ?? "Choose a facility"}</option>
        {list.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.type}, {f.municipality})</option>)}
      </select>
    </div>
  );
}
