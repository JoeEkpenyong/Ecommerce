import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { supabase } from "../config/supabase.js";
const AuthContext = createContext(null);
export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const checkRole = async (nextUser) => {
      if (!nextUser) { if (active) setIsAdmin(false); return; }
      const { data } = await supabase.from("profiles").select("role").eq("id", nextUser.id).maybeSingle();
      if (active) setIsAdmin(data?.role === "admin" || nextUser.app_metadata?.role === "admin");
    };
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      const nextUser = data.session?.user || null;
      setUser(nextUser);
      await checkRole(nextUser);
      if (active) setLoading(false);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      const nextUser = session?.user || null;
      setUser(nextUser);
      setLoading(true);
      Promise.resolve().then(() => checkRole(nextUser)).finally(() => { if (active) setLoading(false); });
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);
  const value = useMemo(() => ({
    user, loading, isAdmin,
    signOut: async () => { if (supabase) await supabase.auth.signOut(); setUser(null); setIsAdmin(false); },
  }), [user, loading, isAdmin]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be inside AuthProvider");
  return value;
}