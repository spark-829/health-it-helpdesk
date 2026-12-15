/** Client Satisfaction Measurement (CSM): four service-quality items rated 1 (strongly disagree) to 5 (strongly agree). */
export const CSM_ITEMS = [
  { key: "sqd_time", text: "I spent a reasonable amount of time on my request" },
  { key: "sqd_communication", text: "The steps and instructions were easy to follow" },
  { key: "sqd_courtesy", text: "I was treated courteously" },
  { key: "sqd_outcome", text: "I got what I needed" },
] as const;

export type CsmKey = (typeof CSM_ITEMS)[number]["key"];

export interface CsmSummary {
  responses: number;
  average: number | null;
  satisfiedPct: number | null;
}

export function csmSummary(rows: Record<CsmKey, number>[]): CsmSummary {
  if (!rows.length) return { responses: 0, average: null, satisfiedPct: null };
  const scores = rows.flatMap((r) => CSM_ITEMS.map((i) => r[i.key]));
  const sum = scores.reduce((s, n) => s + n, 0);
  const satisfied = scores.filter((n) => n >= 4).length;
  return {
    responses: rows.length,
    average: Math.round((sum / scores.length) * 10) / 10,
    satisfiedPct: Math.round((satisfied / scores.length) * 100),
  };
}
