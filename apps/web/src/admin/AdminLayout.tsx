import { Link, NavLink, Outlet } from 'react-router';
import { useAuth } from './auth';
import { secondaryButton } from './ui';

const linkClass = ({ isActive }: { isActive: boolean }) =>
  'rounded-full px-4 py-2 text-sm font-semibold ' + (isActive ? 'bg-danfo text-ink' : 'text-chalk hover:bg-raised');

export function AdminLayout() {
  const { user, signOut } = useAuth();
  return (
    <div>
      <header className="border-b border-t-[3px] border-b-line border-t-danfo bg-night">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 py-3">
          <Link to="/" className="font-display text-2xl leading-none text-chalk">
            Out<span className="text-danfo">Syde</span>
          </Link>
          <nav aria-label="Admin" className="flex flex-wrap gap-1">
            <NavLink to="/admin" end className={linkClass}>
              Events
            </NavLink>
            <NavLink to="/admin/events/new" className={linkClass}>
              Add event
            </NavLink>
            <NavLink to="/admin/import" className={linkClass}>
              Import
            </NavLink>
            <NavLink to="/admin/password" className={linkClass}>
              Password
            </NavLink>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            <span className="hidden text-sm text-muted sm:inline">{user?.email}</span>
            <button type="button" onClick={() => void signOut()} className={secondaryButton}>
              Sign out
            </button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 pb-16 pt-8">
        <Outlet />
      </main>
    </div>
  );
}