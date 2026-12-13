import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { resetRefData } from "./data";
import type { Profile } from "./types";

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  loading: boolean;
  notice: string | null;
  isStaff: boolean;
  isSupervisor: boolean;
  signIn: (email: string, password: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);
const NO_ACCESS = "This account has no helpdesk access";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    async function load(s: Session | null) {
      if (!s) { if (alive) { setSession(null); setProfile(null); setLoading(false); } return; }
      const { data, error } = await supabase.from("hd_profiles")
        .select("id, full_name, title, role, facility_id, is_active").eq("id", s.user.id).maybeSingle();
      if (!alive) return;
      if (error || !data || !(data as Profile).is_active) {
        setNotice(error ? error.message : NO_ACCESS);
        await supabase.auth.signOut();
        setSession(null); setProfile(null);
      } else {
        setNotice(null);
        setSession(s); setProfile(data as Profile);
      }
      setLoading(false);
    }
    supabase.auth.getSession().then(({ data }) => load(data.session));
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      // defer: do not call supabase inside the auth callback
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => load(s), 0);
    });
    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const value = useMemo<AuthState>(() => ({
    session, profile, loading, notice,
    isStaff: profile?.role === "agent" || profile?.role === "supervisor",
    isSupervisor: profile?.role === "supervisor",
    signIn: async (email, password) => {
      setNotice(null);
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? error.message : null;
    },
    signOut: async () => { resetRefData(); await supabase.auth.signOut(); },
  }), [session, profile, loading, notice]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth outside AuthProvider");
  return v;
}
