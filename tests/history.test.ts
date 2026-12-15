import { describe, expect, it } from "vitest";
import { describeTicketChanges } from "../src/lib/history";

const names = { staff: (id: string) => (id === "u1" ? "Rafael Dumalo" : undefined), facility: () => "RHU La Trinidad" };

describe("describeTicketChanges", () => {
  it("labels fields and shows names instead of ids", () => {
    expect(describeTicketChanges({ status: ["New", "Open"], assignee_id: [null, "u1"] }, names))
      .toEqual(["Status: New to Open", "Assignee: Unassigned to Rafael Dumalo"]);
  });
  it("hides SLA internals and timestamps", () => {
    expect(describeTicketChanges({ resolve_due: ["2026-12-01T00:00:00Z", "2026-12-02T00:00:00Z"], solved_at: [null, "2026-12-02T00:00:00Z"] }, names)).toEqual([]);
  });
  it("summarises first response and description edits", () => {
    expect(describeTicketChanges({ first_response_at: [null, "2026-12-02T00:00:00Z"], description: ["a", "b"] }, names))
      .toEqual(["First response sent", "Description edited"]);
  });
  it("shows acknowledgement and ARTA class changes", () => {
    expect(describeTicketChanges({ acknowledged_at: [null, "2026-12-02T00:00:00Z"] }, names)).toEqual(["Acknowledged"]);
    expect(describeTicketChanges({ arta_class: ["Simple", "Complex"] }, names)).toEqual(["ARTA class: Simple to Complex"]);
  });
  it("handles a missing change set", () => {
    expect(describeTicketChanges(null, names)).toEqual([]);
  });
});
