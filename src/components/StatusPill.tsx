import type { TicketStatus } from "../lib/types";

const STYLES: Record<string, [string, string]> = {
  New: ["#b42318", "#fde8e7"],
  Open: ["#0e6378", "#e0f1f5"],
  Pending: ["#7a4b00", "#fff1d6"],
  Solved: ["#1d6b3a", "#e3f4e8"],
  Closed: ["#4a5a66", "#eef1f3"],
  Draft: ["#4a5a66", "#eef1f3"],
  "For approval": ["#7a4b00", "#fff1d6"],
  Approved: ["#1d6b3a", "#e3f4e8"],
  Submitted: ["#0e6378", "#e0f1f5"],
  Validated: ["#7a4b00", "#fff1d6"],
  "Endorsed to KMITS": ["#5b3a9a", "#efe8fb"],
  Issued: ["#1d6b3a", "#e3f4e8"],
  Returned: ["#b42318", "#fde8e7"],
};

export default function StatusPill({ status }: { status: TicketStatus | string }) {
  const [color, bg] = STYLES[status] ?? ["#4a5a66", "#eef1f3"];
  return <span className="pill" style={{ color, background: bg }}>{status}</span>;
}
