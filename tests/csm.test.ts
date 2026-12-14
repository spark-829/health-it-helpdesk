import { describe, expect, it } from "vitest";
import { csmSummary } from "../src/lib/csm";

const row = (a: number, b: number, c: number, d: number) => ({ sqd_time: a, sqd_communication: b, sqd_courtesy: c, sqd_outcome: d });

describe("csmSummary", () => {
  it("returns nulls without responses", () => {
    expect(csmSummary([])).toEqual({ responses: 0, average: null, satisfiedPct: null });
  });
  it("averages to one decimal and counts 4 and 5 as satisfied", () => {
    expect(csmSummary([row(5, 5, 5, 5), row(3, 3, 4, 5)])).toEqual({ responses: 2, average: 4.4, satisfiedPct: 75 });
  });
});
