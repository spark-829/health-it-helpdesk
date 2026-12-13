import { addMonths } from "./format";

export type CellStatus = "on_time" | "late" | "missing" | "not_due";

/** Due date: the 15th of the month after the reported period. Period is YYYY-MM-01. */
export function dueDate(period: string): string {
  return addMonths(period, 1).slice(0, 8) + "15";
}

/** submittedOn and today are YYYY-MM-DD strings. */
export function cellStatus(period: string, submittedOn: string | null, today: string): CellStatus {
  const due = dueDate(period);
  if (submittedOn) return submittedOn <= due ? "on_time" : "late";
  return today > due ? "missing" : "not_due";
}

export interface Compliance {
  onTime: number;
  due: number;
  /** whole percent, or null when nothing is due yet */
  rate: number | null;
}

export function complianceRate(cells: CellStatus[]): Compliance {
  let onTime = 0;
  let due = 0;
  for (const c of cells) {
    if (c === "not_due") continue;
    due++;
    if (c === "on_time") onTime++;
  }
  return { onTime, due, rate: due === 0 ? null : Math.round((onTime / due) * 100) };
}

/** The last n periods ending with the month of `today` (oldest first). */
export function lastPeriods(today: string, n: number): string[] {
  const cur = today.slice(0, 7) + "-01";
  return Array.from({ length: n }, (_, i) => addMonths(cur, i - (n - 1)));
}

/** Most recent period whose due date has already passed. */
export function latestDuePeriod(today: string): string {
  const cur = today.slice(0, 7) + "-01";
  let p = addMonths(cur, -1);
  if (today <= dueDate(p)) p = addMonths(p, -1);
  return p;
}
