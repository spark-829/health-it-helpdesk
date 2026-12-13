import { describe, expect, it } from "vitest";
import { READINESS_ITEMS, readinessScore } from "../src/lib/readiness";

describe("readiness", () => {
  it("has 8 items", () => expect(READINESS_ITEMS).toHaveLength(8));
  it("scores", () => {
    expect(readinessScore({})).toBe(0);
    expect(readinessScore(null)).toBe(0);
    expect(readinessScore({ server: true, ups: true, lan: false })).toBe(25);
    expect(readinessScore(Object.fromEntries(READINESS_ITEMS.map((i) => [i.key, true])))).toBe(100);
  });
});
