import { formatDuration } from "./format";

export interface SlaPart {
  label: string;
  breached: boolean;
  /** true = met, false = missed, null = still running or no target */
  met: boolean | null;
}

export interface SlaTicket {
  first_response_due: string | null;
  resolve_due: string | null;
  first_response_at: string | null;
  solved_at: string | null;
}

function part(due: string | null, doneAt: string | null, now: Date): SlaPart {
  if (!due) return { label: "-", breached: false, met: null };
  const dueMs = new Date(due).getTime();
  if (doneAt) {
    const met = new Date(doneAt).getTime() <= dueMs;
    return { label: met ? "Met" : "Missed", breached: !met, met };
  }
  const diff = dueMs - now.getTime();
  if (diff < 0) return { label: `Overdue ${formatDuration(diff)}`, breached: true, met: null };
  return { label: `${formatDuration(diff)} left`, breached: false, met: null };
}

export function slaState(t: SlaTicket, now: Date = new Date()): { firstResponse: SlaPart; resolution: SlaPart } {
  return {
    firstResponse: part(t.first_response_due, t.first_response_at ?? t.solved_at, now),
    resolution: part(t.resolve_due, t.solved_at, now),
  };
}
