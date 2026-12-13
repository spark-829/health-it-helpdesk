import type { CellStatus } from "../lib/efhsis";

const LOOK: Record<CellStatus, { sym: string; cls: string; title: string }> = {
  on_time: { sym: "✓", cls: "bg-[#e3f4e8] text-[#1d6b3a] border-[#1d6b3a]", title: "On time" },
  late: { sym: "!", cls: "bg-[#fff1d6] text-[#7a4b00] border-[#7a4b00]", title: "Late" },
  missing: { sym: "✗", cls: "bg-[#fde8e7] text-[#b42318] border-[#b42318]", title: "Missing" },
  not_due: { sym: "·", cls: "bg-[#eef1f3] text-[#4a5a66] border-[#8a99a5]", title: "Not due yet" },
};

export const STATUS_TITLE = (s: CellStatus) => LOOK[s].title;

export default function EfhsisMark({ form, status, onClick, name }: { form: string; status: CellStatus; onClick?: () => void; name?: string }) {
  const l = LOOK[status];
  const cls = `inline-flex items-center gap-1 rounded border px-1.5 text-xs font-bold min-h-6 ${l.cls}`;
  const text = `${form} ${l.sym}`;
  const aria = `${name ? name + " " : ""}${form}: ${l.title}`;
  return onClick
    ? <button type="button" className={`${cls} cursor-pointer hover:brightness-95`} onClick={onClick} aria-label={aria} title={aria}>{text}</button>
    : <span className={cls} role="img" aria-label={aria} title={aria}>{text}</span>;
}
