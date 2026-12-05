import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { supabase } from '../config/supabase.js';
import { logoutCustomer, refreshCustomerSession } from '../services/authService.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null);
  const [user, setUser] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(Boolean(supabase));
  const roleRequest = useRef(0);

  const loadRole = useCallback(async (currentUser) => {
    const requestId = ++roleRequest.current;

    if (!currentUser || !supabase) {
      setIsAdmin(false);
      return;
    }

    // The profile role is read from the database; browser metadata cannot grant admin access.
    const { data, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (requestId !== roleRequest.current) return;
    setIsAdmin(!error && data?.role === 'admin');
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return undefined;
    }

    let active = true;

    const applySession = async (nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setLoading(true);
      await loadRole(nextSession?.user ?? null);
      if (active) setLoading(false);
    };

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (error) throw error;
        return applySession(data.session);
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setUser(null);
          setIsAdmin(false);
          setLoading(false);
        }
      });

    // Keep the callback synchronous; Supabase recommends doing follow-up work after it returns.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setIsAdmin(false);
      setLoading(true);
      Promise.resolve().then(() => loadRole(nextSession?.user ?? null)).finally(() => {
        if (active) setLoading(false);
      });
    });

    return () => {
      active = false;
      roleRequest.current += 1;
      authListener.subscription.unsubscribe();
    };
  }, [loadRole]);

  const signOut = useCallback(async () => {
    const { error } = await logoutCustomer();
    if (error) throw error;
    setSession(null);
    setUser(null);
    setIsAdmin(false);
  }, []);

  const refreshSession = useCallback(async () => {
    const { data, error } = await refreshCustomerSession();
    if (error) throw error;
    setSession(data.session);
    setUser(data.session?.user ?? null);
    await loadRole(data.session?.user ?? null);
    return data.session;
  }, [loadRole]);

  const value = useMemo(() => ({
    session,
    user,
    isAdmin,
    loading,
    isAuthenticated: Boolean(session?.user),
    signOut,
    refreshSession,
  }), [session, user, isAdmin, loading, signOut, refreshSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
