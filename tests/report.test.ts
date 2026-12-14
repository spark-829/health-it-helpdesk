import { describe, expect, it } from "vitest";
import { buildMonthlyReport, toCsv } from "../src/lib/report";

const facilities = [
  { id: "f1", name: "RHU A", province: "Benguet", systems: ["eFHSIS"] },
  { id: "f2", name: "Hospital B", province: "Ifugao", systems: ["iHOMIS", "eFHSIS"] },
];
const t = (id: number, over = {}) => ({
  id, facility_id: "f1", system: "eFHSIS" as const, category: "Other" as const, channel: "Phone" as const,
  subject: `Subject ${id}`, status: "Open" as const, created_at: "2026-11-05T01:00:00Z",
  first_response_due: "2026-11-05T09:00:00Z", resolve_due: "2026-11-08T01:00:00Z",
  first_response_at: null, solved_at: null, arta_class: "Simple" as const, endorsed_unit: null as string | null, ...over,
});

describe("buildMonthlyReport", () => {
  const input = {
    tickets: [
      t(1, { status: "Solved", first_response_at: "2026-11-05T02:00:00Z", solved_at: "2026-11-05T05:00:00Z" }),
      t(2, { facility_id: "f2", system: "iHOMIS", status: "Solved", first_response_at: "2026-11-06T00:00:00Z", solved_at: "2026-11-09T00:00:00Z" }),
      t(3, { endorsed_unit: "Records Section" }),
    ],
    comments: [
      { ticket_id: 1, body: "first", is_internal: false, created_at: "2026-11-05T02:00:00Z" },
      { ticket_id: 1, body: "secret", is_internal: true, created_at: "2026-11-05T03:00:00Z" },
      { ticket_id: 1, body: "final", is_internal: false, created_at: "2026-11-05T04:00:00Z" },
    ],
    visits: [
      { visit_type: "Training" as const, persons_trained: 12, facility_id: "f1" },
      { visit_type: "Training" as const, persons_trained: 8, facility_id: "f2" },
      { visit_type: "Installation" as const, persons_trained: 0, facility_id: "f2" },
    ],
    accounts: [{ status: "Issued" as const }, { status: "Submitted" as const }],
    efhsis: [
      { facility_id: "f1", period: "2026-10-01", form: "M1" as const, submitted_on: "2026-11-10" },
      { facility_id: "f1", period: "2026-10-01", form: "M2" as const, submitted_on: "2026-11-20" },
    ],
    facilities,
    csm: [
      { sqd_time: 5, sqd_communication: 5, sqd_courtesy: 5, sqd_outcome: 5 },
      { sqd_time: 3, sqd_communication: 3, sqd_courtesy: 4, sqd_outcome: 5 },
    ],
  };
  const r = buildMonthlyReport(input, "2026-11-01");

  it("totals", () => {
    expect(r.totals.received).toBe(3);
    expect(r.totals.solved).toBe(2);
    expect(r.totals.stillOpen).toBe(1);
    expect(r.totals.firstResponseMetPct).toBe(33); // t1 met; t2 late; t3 never answered
    expect(r.totals.resolutionMetPct).toBe(33);
    expect(r.totals.medianResolutionHours).toBe(49.5);
  });
  it("ARTA deadline, endorsed and CSM", () => {
    expect(r.totals.artaMetPct).toBe(67); // t1 and t2 inside 3 working days; t3 still open past its deadline
    expect(r.totals.endorsed).toBe(1);
    expect(r.csm).toEqual({ responses: 2, average: 4.4, satisfiedPct: 75 });
  });
  it("breakdowns", () => {
    expect(r.bySystem[0]).toEqual({ key: "eFHSIS", count: 2 });
    expect(r.byProvince).toEqual([{ key: "Benguet", count: 2 }, { key: "Ifugao", count: 1 }]);
    expect(r.topFacilities[0].key).toBe("RHU A");
  });
  it("visits", () => {
    expect(r.visits.personsTrained).toBe(20);
    expect(r.visits.byType[0]).toEqual({ key: "Training", count: 2, persons: 20 });
  });
  it("efhsis for the period due in the month", () => {
    expect(r.efhsis.period).toBe("2026-10-01");
    expect(r.efhsis).toMatchObject({ onTime: 1, due: 4, rate: 25 });
  });
  it("actions use the last public reply", () => {
    expect(r.actions[0].action).toBe("final");
    expect(r.actions[2].action).toBe("");
  });
  it("csv quotes values", () => {
    const csv = toCsv({ ...r, actions: [{ ...r.actions[0], subject: 'Has, "comma"' }] });
    expect(csv).toContain('"Has, ""comma"""');
    expect(csv.split("\n")[0]).toBe("Section,Item,Value");
  });
  it("csv has ARTA and CSM rows", () => {
    const csv = toCsv(r);
    expect(csv).toContain("ARTA deadline met %");
    expect(csv).toContain("Satisfied %");
  });
  it("csv neutralises formulas", () => {
    const csv = toCsv({ ...r, actions: [{ ...r.actions[0], subject: "=HYPERLINK(1)", action: "@x" }] });
    expect(csv).toContain("'=HYPERLINK(1)");
    expect(csv).toContain("'@x");
  });
});

describe("running tickets in the current month", () => {
  const base = {
    comments: [], visits: [], accounts: [], efhsis: [], facilities,
    tickets: [
      t(1, { status: "Solved", first_response_at: "2026-11-05T02:00:00Z", solved_at: "2026-11-05T05:00:00Z" }),
      t(2), // Simple, received Thu Nov 5, ARTA due Tue Nov 10
    ],
  };
  it("does not count an open ticket as missed before its deadline", () => {
    const r = buildMonthlyReport(base, "2026-11-01", new Date("2026-11-06T02:00:00Z"));
    expect(r.totals.artaMetPct).toBe(100);
  });
  it("counts it as missed once the deadline has passed", () => {
    const r = buildMonthlyReport(base, "2026-11-01", new Date("2026-11-12T02:00:00Z"));
    expect(r.totals.artaMetPct).toBe(50);
  });
});
