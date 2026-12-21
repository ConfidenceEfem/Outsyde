import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { useAuth } from './auth';
import { secondaryButton } from './ui';

export function RequireAdmin({ children }: { children: ReactNode }) {
  const { status, user, signOut } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <p role="status" className="p-10 text-center text-muted">
        Checking your session…
      </p>
    );
  }
  if (status === 'signedOut') {
    return <Navigate to="/admin/login" replace state={{ from: location.pathname }} />;
  }
  if (user?.role !== 'admin') {
    return (
      <div className="mx-auto max-w-md p-10 text-center">
        <h1 className="font-display text-2xl">No access</h1>
        <p className="mt-2 text-sm text-muted">This account is not allowed to manage events.</p>
        <button type="button" onClick={() => void signOut()} className={secondaryButton + ' mt-6'}>
          Sign out
        </button>
      </div>
    );
  }
  return <>{children}</>;
}