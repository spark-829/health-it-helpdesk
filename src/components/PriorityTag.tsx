import type { Priority } from "../lib/types";

export default function PriorityTag({ priority }: { priority: Priority }) {
  const cls = priority === "Urgent" ? "text-danger font-bold" : priority === "High" ? "text-[#a14400] font-semibold" : "text-muted";
  return <span className={cls}>{priority}</span>;
}
