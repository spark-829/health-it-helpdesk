import { describe, expect, it } from "vitest";
import { slaState } from "../src/lib/sla";

const now = new Date("2026-12-10T10:00:00Z");
const base = { first_response_due: null, resolve_due: null, first_response_at: null, solved_at: null };

describe("slaState", () => {
  it("shows time left", () => {
    const s = slaState({ ...base, first_response_due: "2026-12-10T12:00:00Z" }, now);
    expect(s.firstResponse).toEqual({ label: "2h left", breached: false, met: null });
  });
  it("shows overdue", () => {
    const s = slaState({ ...base, resolve_due: "2026-12-10T08:00:00Z" }, now);
    expect(s.resolution.label).toBe("Overdue 2h");
    expect(s.resolution.breached).toBe(true);
  });
  it("met and missed when done", () => {
    const s = slaState({
      first_response_due: "2026-12-10T09:00:00Z", first_response_at: "2026-12-10T08:00:00Z",
      resolve_due: "2026-12-10T09:00:00Z", solved_at: "2026-12-10T09:30:00Z",
    }, now);
    expect(s.firstResponse.label).toBe("Met");
    expect(s.resolution.label).toBe("Missed");
    expect(s.resolution.met).toBe(false);
  });
  it("treats solved_at as first response when none recorded", () => {
    const s = slaState({ ...base, first_response_due: "2026-12-10T08:00:00Z", solved_at: "2026-12-10T07:00:00Z" }, now);
    expect(s.firstResponse.label).toBe("Met");
    const m = slaState({ ...base, first_response_due: "2026-12-10T06:00:00Z", solved_at: "2026-12-10T07:00:00Z" }, now);
    expect(m.firstResponse.label).toBe("Missed");
  });
  it("handles no target", () => {
    expect(slaState(base, now).firstResponse.label).toBe("-");
  });
});
