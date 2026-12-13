export interface ReadinessItem {
  key: string;
  label: string;
}

export const READINESS_ITEMS: ReadinessItem[] = [
  { key: "server", label: "Server or host PC ready" },
  { key: "workstations", label: "Workstations available for the units" },
  { key: "internet", label: "Stable internet connection" },
  { key: "ups", label: "UPS and power backup" },
  { key: "lan", label: "LAN cabling in place" },
  { key: "encoders", label: "Trained encoders" },
  { key: "migration", label: "Data migration plan" },
  { key: "it_focal", label: "IT focal person named" },
];

/** Whole percent of checklist items that are ticked. */
export function readinessScore(obj: Record<string, boolean> | null | undefined): number {
  const done = READINESS_ITEMS.filter((i) => obj?.[i.key] === true).length;
  return Math.round((done / READINESS_ITEMS.length) * 100);
}
