import { describe, expect, it } from "vitest";
import {
  addWorkingDays, artaDeadline, deadline, defaultArtaClass, isWorkingDay, kmitsDeadline, workingDaysLate,
} from "../src/lib/deadlines";
import { CATEGORIES } from "../src/lib/types";

describe("working days", () => {
  it("weekends and holidays are not working days", () => {
    expect(isWorkingDay("2026-12-12")).toBe(false); // Saturday
    expect(isWorkingDay("2026-12-13")).toBe(false); // Sunday
    expect(isWorkingDay("2026-12-25")).toBe(false); // Christmas
    expect(isWorkingDay("2026-12-14")).toBe(true); // Monday
  });
  it("adds working days without counting the day of receipt", () => {
    expect(addWorkingDays("2026-12-11", 3)).toBe("2026-12-16"); // Friday
    expect(addWorkingDays("2026-12-12", 3)).toBe("2026-12-16"); // Saturday
    expect(addWorkingDays("2026-12-23", 3)).toBe("2026-12-29"); // skips Dec 25
    expect(addWorkingDays("2026-12-28", 3)).toBe("2027-01-04"); // skips Dec 30 and Jan 1
  });
  it("counts working days late", () => {
    expect(workingDaysLate("2026-12-16", "2026-12-16")).toBe(0);
    expect(workingDaysLate("2026-12-11", "2026-12-15")).toBe(2);
    expect(workingDaysLate("2026-12-09", "2026-12-14")).toBe(3);
  });
});

describe("deadline", () => {
  const start = "2026-12-14T02:00:00Z"; // Monday 10:00 Manila, due Thursday Dec 17
  it("shows the due date while running", () => {
    const d = deadline(start, 3, null, new Date("2026-12-15T02:00:00Z"));
    expect(d).toMatchObject({ due: "2026-12-17", overdue: false, met: null });
    expect(d.label).toMatch(/^Due /);
  });
  it("shows overdue working days", () => {
    const d = deadline(start, 3, null, new Date("2026-12-21T02:00:00Z"));
    expect(d).toMatchObject({ overdue: true, met: null, label: "Overdue 2 working days" });
    expect(deadline(start, 3, null, new Date("2026-12-18T02:00:00Z")).label).toBe("Overdue 1 working day");
  });
  it("met and missed", () => {
    expect(deadline(start, 3, "2026-12-17T10:00:00Z", new Date())).toMatchObject({ met: true, label: "Met" });
    expect(deadline(start, 3, "2026-12-18T02:00:00Z", new Date())).toMatchObject({ met: false, overdue: true, label: "Missed" });
  });
  it("uses the Manila date, not the UTC date", () => {
    // 2026-12-17T17:00Z is already Dec 18 in Manila: late
    expect(deadline(start, 3, "2026-12-17T17:00:00Z").met).toBe(false);
    // 2026-12-17T15:00Z is still Dec 17 in Manila: on time
    expect(deadline(start, 3, "2026-12-17T15:00:00Z").met).toBe(true);
  });
});

describe("ARTA and KMITS", () => {
  it("default class follows the category", () => {
    const got = Object.fromEntries(CATEGORIES.map((c) => [c, defaultArtaClass(c)]));
    expect(got).toEqual({
      "Login and account": "Simple", "Data entry": "Simple", "Sync and upload": "Complex", Installation: "Highly technical",
      "Report generation": "Simple", "Hardware and network": "Complex", "Training request": "Complex", Other: "Simple",
    });
  });
  it("ARTA deadline by class", () => {
    const t = { created_at: "2026-12-14T02:00:00Z", arta_class: "Complex" as const, solved_at: null };
    expect(artaDeadline(t, new Date("2026-12-15T00:00:00Z")).due).toBe("2026-12-23");
  });
  it("KMITS target needs an endorsement", () => {
    expect(kmitsDeadline({ endorsed_at: null, issued_at: null })).toBeNull();
    const r = { endorsed_at: "2026-12-14T02:00:00Z", issued_at: null };
    expect(kmitsDeadline(r, new Date("2026-12-21T02:00:00Z"))?.label).toBe("Overdue 2 working days");
    expect(kmitsDeadline({ ...r, issued_at: "2026-12-16T02:00:00Z" })?.met).toBe(true);
  });
});
