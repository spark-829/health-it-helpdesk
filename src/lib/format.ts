const TZ = "Asia/Manila";

const dateFmt = new Intl.DateTimeFormat("en-PH", { timeZone: TZ, year: "numeric", month: "short", day: "numeric" });
const dateTimeFmt = new Intl.DateTimeFormat("en-PH", {
  timeZone: TZ, year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
});
const ymdFmt = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" });
const monthFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", year: "numeric", month: "long" });
const monthShortFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short", year: "numeric" });
const dayMonthFmt = new Intl.DateTimeFormat("en-PH", { timeZone: "UTC", month: "short", day: "numeric" });

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "-";
  // plain dates (YYYY-MM-DD) are shown as is, in Manila terms
  const d = /^\d{4}-\d{2}-\d{2}$/.test(iso) ? new Date(iso + "T00:00:00+08:00") : new Date(iso);
  return dateFmt.format(d);
}

export function formatDateTime(iso: string | null | undefined): string {
  return iso ? dateTimeFmt.format(new Date(iso)) : "-";
}

/** Today (or a given instant) as YYYY-MM-DD in Asia/Manila. */
export function manilaDate(d: Date = new Date()): string {
  return ymdFmt.format(d);
}

/** First day of the month (YYYY-MM-01) for a date string or instant, in Asia/Manila. */
export function monthStartOf(d: Date | string = new Date()): string {
  const ymd = typeof d === "string" ? d : manilaDate(d);
  return ymd.slice(0, 7) + "-01";
}

export function addMonths(period: string, n: number): string {
  const y = Number(period.slice(0, 4));
  const m = Number(period.slice(5, 7)) - 1 + n;
  const yy = y + Math.floor(m / 12);
  const mm = ((m % 12) + 12) % 12;
  return `${yy}-${String(mm + 1).padStart(2, "0")}-01`;
}

/** Start of month in Manila as an ISO instant, for range filters. */
export function monthStartIso(period: string): string {
  return `${period.slice(0, 7)}-01T00:00:00+08:00`;
}

export function monthLabel(period: string): string {
  return monthFmt.format(new Date(period.slice(0, 7) + "-01T00:00:00Z"));
}

/** "Dec 15" for a YYYY-MM-DD date. */
export function dayMonth(ymd: string): string {
  return dayMonthFmt.format(new Date(ymd + "T00:00:00Z"));
}

export function monthShort(period: string): string {
  return monthShortFmt.format(new Date(period.slice(0, 7) + "-01T00:00:00Z"));
}

export function relativeTime(iso: string | null | undefined, now: Date = new Date()): string {
  if (!iso) return "-";
  const diff = now.getTime() - new Date(iso).getTime();
  const abs = Math.abs(diff);
  const min = Math.round(abs / 60000);
  let text: string;
  if (min < 1) return "just now";
  if (min < 60) text = `${min}m`;
  else if (min < 60 * 24) text = `${Math.round(min / 60)}h`;
  else if (min < 60 * 24 * 30) text = `${Math.round(min / 1440)}d`;
  else text = formatDate(iso);
  if (text.endsWith("m") || text.endsWith("h") || text.endsWith("d")) {
    return diff >= 0 ? `${text} ago` : `in ${text}`;
  }
  return text;
}

/** Short duration such as 45m, 6h, 3d. */
export function formatDuration(ms: number): string {
  const min = Math.round(Math.abs(ms) / 60000);
  if (min < 60) return `${Math.max(min, 1)}m`;
  const h = Math.round(min / 60);
  if (h < 48) return `${h}h`;
  return `${Math.round(h / 24)}d`;
}
