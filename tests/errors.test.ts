import { describe, expect, it } from "vitest";
import { friendlyError } from "../src/lib/errors";

describe("friendlyError", () => {
  it("explains network failures", () => {
    expect(friendlyError("TypeError: Failed to fetch")).toMatch(/internet connection/);
    expect(friendlyError("The operation was aborted due to timeout")).toMatch(/internet connection/);
  });
  it("hides raw database syntax errors", () => {
    expect(friendlyError('invalid input syntax for type bigint: "NaN"')).toBe("That record was not found.");
  });
  it("explains access and session errors", () => {
    expect(friendlyError("new row violates row-level security policy for table \"hd_tickets\"")).toMatch(/do not have access/);
    expect(friendlyError("JWT expired")).toMatch(/sign in again/);
  });
  it("explains duplicate records", () => {
    expect(friendlyError('duplicate key value violates unique constraint "hd_csm_responses_ticket_id_key"')).toBe("This was already recorded.");
    expect(friendlyError('duplicate key value violates unique constraint "hd_facilities_nhfr_code_key"')).toMatch(/already used by another facility/);
  });
  it("keeps guard trigger messages as they are", () => {
    expect(friendlyError("An approved report cannot be changed")).toBe("An approved report cannot be changed");
  });
});
