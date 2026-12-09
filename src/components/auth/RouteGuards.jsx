import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Loading from '../ui/Loading.jsx';

export function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking your account..." fullPage />;
  return user ? <Outlet /> : <Navigate to="/login" replace state={{ from: location }} />;
}

export function RequireAdmin() {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking administrator access..." fullPage />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return isAdmin
    ? <Outlet />
    : <main className="access-state"><h1>Access restricted</h1><p>Administrator permission is required.</p></main>;
}

export function RequireSupportStaff() {
  const { user, loading, isAdmin, isSupportStaff } = useAuth();
  const location = useLocation();
  if (loading) return <Loading label="Checking support access..." fullPage />;
  if (!user) return <Navigate to="/login" replace state={{ from: location }} />;
  return (isAdmin || isSupportStaff)
    ? <Outlet />
    : <main className="access-state"><h1>Access restricted</h1><p>Support staff permission is required.</p></main>;
}
