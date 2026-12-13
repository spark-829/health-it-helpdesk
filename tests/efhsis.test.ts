import { describe, expect, it } from "vitest";
import { cellStatus, complianceRate, dueDate, lastPeriods, latestDuePeriod } from "../src/lib/efhsis";

describe("efhsis", () => {
  it("due date is the 15th of the next month", () => {
    expect(dueDate("2026-11-01")).toBe("2026-12-15");
    expect(dueDate("2026-12-01")).toBe("2027-01-15");
  });
  it("classifies cells", () => {
    expect(cellStatus("2026-10-01", "2026-11-15", "2026-12-13")).toBe("on_time");
    expect(cellStatus("2026-10-01", "2026-11-16", "2026-12-13")).toBe("late");
    expect(cellStatus("2026-10-01", null, "2026-12-13")).toBe("missing");
    expect(cellStatus("2026-11-01", null, "2026-12-15")).toBe("not_due");
  });
  it("computes compliance", () => {
    expect(complianceRate(["on_time", "late", "missing", "on_time", "not_due"])).toEqual({ onTime: 2, due: 4, rate: 50 });
    expect(complianceRate(["not_due"]).rate).toBeNull();
  });
  it("lists periods", () => {
    expect(lastPeriods("2026-02-10", 3)).toEqual(["2025-12-01", "2026-01-01", "2026-02-01"]);
  });
  it("finds the latest due period", () => {
    expect(latestDuePeriod("2026-12-13")).toBe("2026-10-01");
    expect(latestDuePeriod("2026-12-16")).toBe("2026-11-01");
  });
});
