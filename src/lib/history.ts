/** Ticket History lines from hd_audit_log changes: plain labels, names instead of ids, SLA internals hidden. */
const LABELS: Record<string, string> = {
  status: "Status", priority: "Priority", assignee_id: "Assignee", system: "System", category: "Category",
  subject: "Subject", channel: "Channel", requester_name: "Requester", facility_id: "Facility",
  arta_class: "ARTA class", endorsed_unit: "Endorsed to",
};

export function describeTicketChanges(
  changes: Record<string, [unknown, unknown]> | null,
  names: { staff: (id: string) => string | undefined; facility: (id: string) => string | undefined },
): string[] {
  if (!changes) return [];
  const show = (key: string, v: unknown): string => {
    if (v === null || v === undefined || v === "") return key === "assignee_id" ? "Unassigned" : "none";
    if (key === "assignee_id") return names.staff(String(v)) ?? "another staff member";
    if (key === "facility_id") return names.facility(String(v)) ?? "another facility";
    return String(v);
  };
  const out: string[] = [];
  for (const [key, [from, to]] of Object.entries(changes)) {
    if (key === "description") out.push("Description edited");
    else if (key === "first_response_at" && from === null && to !== null) out.push("First response sent");
    else if (key === "acknowledged_at" && from === null && to !== null) out.push("Acknowledged");
    else if (key === "faq_id" && to !== null) out.push("Linked to an FAQ answer");
    else if (LABELS[key]) out.push(`${LABELS[key]}: ${show(key, from)} to ${show(key, to)}`);
    // due dates, solved_at and other internals are left out on purpose
  }
  return out;
}
