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
  const [adminPermissions, setAdminPermissions] = useState([]);
  const [loading, setLoading] = useState(Boolean(supabase));
  const roleRequest = useRef(0);

  const loadRole = useCallback(async (currentUser) => {
    const requestId = ++roleRequest.current;

    if (!currentUser || !supabase) {
      setIsAdmin(false);
      setAdminPermissions([]);
      return;
    }

    // The profile role is read from the database; browser metadata cannot grant admin access.
    const { data, error } = await supabase
      .from('profiles')
      .select('role,admin_permissions_configured')
      .eq('id', currentUser.id)
      .maybeSingle();

    if (requestId !== roleRequest.current) return;
    const administrator = !error && data?.role === 'admin';
    setIsAdmin(administrator);
    if (!administrator) {
      setAdminPermissions([]);
      return;
    }
    if (!data.admin_permissions_configured) {
      setAdminPermissions(['*']);
      return;
    }
    const { data: grants, error: grantsError } = await supabase
      .from('admin_permission_grants')
      .select('permission_key')
      .eq('user_id', currentUser.id);
    if (requestId !== roleRequest.current) return;
    setAdminPermissions(grantsError ? [] : (grants || []).map((grant) => grant.permission_key));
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
          setAdminPermissions([]);
          setLoading(false);
        }
      });

    // Keep the callback synchronous; Supabase recommends doing follow-up work after it returns.
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setUser(nextSession?.user ?? null);
      setIsAdmin(false);
      setAdminPermissions([]);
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
    setAdminPermissions([]);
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
    adminPermissions,
    loading,
    isAuthenticated: Boolean(session?.user),
    signOut,
    refreshSession,
  }), [session, user, isAdmin, adminPermissions, loading, signOut, refreshSession]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
