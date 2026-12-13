import { slaState, type SlaTicket } from "../lib/sla";

export default function SlaText({ t, status }: { t: SlaTicket; status: string }) {
  const s = slaState(t);
  const done = status === "Solved" || status === "Closed";
  const waitingReply = !done && !t.first_response_at;
  const p = done || !waitingReply ? s.resolution : s.firstResponse;
  const prefix = waitingReply ? "Reply: " : "";
  return <span className={p.breached ? "font-semibold text-danger" : "text-ink"}>{prefix}{p.label}</span>;
}
