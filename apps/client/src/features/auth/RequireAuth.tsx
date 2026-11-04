import { Navigate, Outlet } from 'react-router-dom';
import { useAppSelector } from '../../store';

export function RequireAuth() {
  const status = useAppSelector((state) => state.auth.status);

  if (status === 'checking') {
    return <p className="p-8 text-sm text-muted">Loading…</p>;
  }
  return status === 'authenticated' ? <Outlet /> : <Navigate to="/login" replace />;
}
