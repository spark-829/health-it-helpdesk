import { formatDate, manilaDate } from "./format";
import type { ArtaClass, Category } from "./types";

/** Fixed-date national holidays (MM-DD). Movable holidays and special days are left out in this demo. */
export const PH_FIXED_HOLIDAYS = ["01-01", "04-09", "05-01", "06-12", "11-30", "12-25", "12-30"];

const toDate = (ymd: string) => new Date(ymd + "T00:00:00Z");
const toYmd = (d: Date) => d.toISOString().slice(0, 10);

export function isWorkingDay(ymd: string): boolean {
  const dow = toDate(ymd).getUTCDay();
  if (dow === 0 || dow === 6) return false;
  return !PH_FIXED_HOLIDAYS.includes(ymd.slice(5));
}

/** The date n working days after ymd (the day of receipt is not counted). */
export function addWorkingDays(ymd: string, n: number): string {
  const d = toDate(ymd);
  let left = n;
  while (left > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isWorkingDay(toYmd(d))) left--;
  }
  return toYmd(d);
}

/** Working days between due and today (0 when not late). */
export function workingDaysLate(dueYmd: string, todayYmd: string): number {
  let n = 0;
  const d = toDate(dueYmd);
  const end = toDate(todayYmd);
  while (d < end) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (isWorkingDay(toYmd(d))) n++;
  }
  return n;
}

export interface Deadline {
  due: string;
  overdue: boolean;
  /** true = met, false = missed, null = still running */
  met: boolean | null;
  label: string;
}

export function deadline(startIso: string, days: number, doneIso: string | null, now: Date = new Date()): Deadline {
  const due = addWorkingDays(manilaDate(new Date(startIso)), days);
  if (doneIso) {
    const met = manilaDate(new Date(doneIso)) <= due;
    return { due, overdue: !met, met, label: met ? "Met" : "Missed" };
  }
  const today = manilaDate(now);
  if (today > due) {
    const late = workingDaysLate(due, today);
    return { due, overdue: true, met: null, label: `Overdue ${late} working day${late === 1 ? "" : "s"}` };
  }
  return { due, overdue: false, met: null, label: "Due " + formatDate(due) };
}

export const ARTA_DAYS: Record<ArtaClass, number> = { Simple: 3, Complex: 7, "Highly technical": 20 };

/** Mirrors the SQL hd_arta_default(). */
export function defaultArtaClass(category: Category): ArtaClass {
  if (category === "Installation") return "Highly technical";
  if (category === "Sync and upload" || category === "Hardware and network" || category === "Training request") return "Complex";
  return "Simple";
}

export function artaDeadline(t: { created_at: string; arta_class: ArtaClass; solved_at: string | null }, now?: Date): Deadline {
  return deadline(t.created_at, ARTA_DAYS[t.arta_class], t.solved_at, now);
}

export const KMITS_TARGET_DAYS = 3;

/** KMITS target: 3 working days from endorsement to issue. Null until the request is endorsed. */
export function kmitsDeadline(r: { endorsed_at: string | null; issued_at: string | null }, now?: Date): Deadline | null {
  if (!r.endorsed_at) return null;
  return deadline(r.endorsed_at, KMITS_TARGET_DAYS, r.issued_at, now);
}
