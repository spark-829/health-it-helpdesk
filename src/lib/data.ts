import { useCallback, useEffect, useState } from "react";
import { supabase } from "./supabase";
import { friendlyError } from "./errors";
import type { Facility, Profile, Ticket } from "./types";

type Res = { data: unknown; error: { message: string } | null };

/** Await a Supabase query and throw its error message, so screens can show it in an alert. */
export async function must<T>(q: PromiseLike<Res>): Promise<T> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as T;
}

export async function mustCount(q: PromiseLike<Res & { count: number | null }>): Promise<number> {
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export function errMsg(e: unknown): string {
  return friendlyError(e instanceof Error ? e.message : String(e));
}

/** Run an async loader on mount and when deps change. */
export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let alive = true;
    setState((s) => ({ ...s, loading: true, error: null }));
    fn().then(
      (data) => alive && setState({ data, error: null, loading: false }),
      (e) => alive && setState({ data: null, error: errMsg(e), loading: false }),
    );
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  const reload = useCallback(() => setTick((t) => t + 1), []);
  return { ...state, reload };
}

// ---- one cached load of facilities and staff profiles per session
let refPromise: Promise<{ facilities: Facility[]; staff: Profile[] }> | null = null;

export function resetRefData() { refPromise = null; }

function loadRef() {
  if (!refPromise) {
    refPromise = Promise.all([
      must<Facility[]>(supabase.from("hd_facilities")
        .select("id, code, name, type, province, municipality, systems, emr_status, nhfr_code, readiness, readiness_updated_at, contact_person, phone")
        .order("name")),
      must<Profile[]>(supabase.from("hd_profiles")
        .select("id, full_name, title, role, facility_id, is_active").in("role", ["agent", "supervisor"]).order("full_name")),
    ]).then(([facilities, staff]) => ({ facilities, staff }));
    refPromise.catch(() => { refPromise = null; });
  }
  return refPromise;
}

export function invalidateFacilities() { refPromise = null; }

export function useRefData() {
  const r = useAsync(loadRef, []);
  const facilities = r.data?.facilities ?? [];
  const staff = r.data?.staff ?? [];
  return {
    facilities, staff,
    facMap: new Map(facilities.map((f) => [f.id, f])),
    staffMap: new Map(staff.map((s) => [s.id, s])),
    provinces: [...new Set(facilities.map((f) => f.province))].sort(),
    loading: r.loading, error: r.error, reload: r.reload,
  };
}

export const TICKET_COLS =
  "id, facility_id, requester_id, requester_name, channel, system, category, subject, description, priority, status, assignee_id, faq_id, created_at, updated_at, first_response_due, resolve_due, first_response_at, solved_at, arta_class, acknowledged_at, endorsed_unit, endorsed_at";

export const OPEN_STATUSES = ["New", "Open", "Pending"];

export type TicketRow = Ticket;
