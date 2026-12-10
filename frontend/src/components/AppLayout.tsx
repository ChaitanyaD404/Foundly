import React, { useState } from 'react';
import {
  Bell,
  FilePlus2,
  FolderLock,
  GitCompare,
  LayoutDashboard,
  LogIn,
  LogOut,
  Menu,
  Route,
  X,
} from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../context/useAuth';
import { BrandLogo } from './BrandLogo';
import { NotificationPanel } from './NotificationPanel';
import { DemoBadge } from './StatusPill';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/my-reports', label: 'My Reports', icon: FolderLock },
  { to: '/report', label: 'Report Item', icon: FilePlus2 },
  { to: '/matches', label: 'Match Center', icon: GitCompare },
  { to: '/recovery', label: 'Recovery Center', icon: Route },
];

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'Operations Overview',
  '/my-reports': 'My Private Reports',
  '/report': 'Report Lost or Found Item',
  '/matches': 'Match Center',
  '/recovery': 'Recovery Center',
};

function SidebarContent({ user, privateReports, pendingMatchesCount, logout, close }: {
  user: ReturnType<typeof useAuth>['user'];
  privateReports: ReturnType<typeof useAuth>['privateReports'];
  pendingMatchesCount: number;
  logout: ReturnType<typeof useAuth>['logout'];
  close: () => void;
}) {
  return (
    <div className="flex h-full flex-col justify-between bg-surface border-r border-border">
      <div>
        <div className="px-5 py-5 border-b border-border">
          <BrandLogo to="/" showTagline size="sm" />
        </div>

        <nav aria-label="Workspace navigation" className="px-3 py-4 space-y-1">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              onClick={close}
              className={({ isActive }) =>
                `flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-forest text-ivory'
                    : 'text-muted hover:bg-ivory hover:text-ink'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 ${isActive ? 'text-lime' : 'text-muted'}`}
                    />
                    {label}
                  </span>
                  {to === '/matches' && pendingMatchesCount > 0 && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-lime text-ink'
                          : 'bg-forest-soft text-forest'
                      }`}
                    >
                      {pendingMatchesCount}
                    </span>
                  )}
                  {to === '/my-reports' && user && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        isActive
                          ? 'bg-lime text-ink'
                          : 'bg-forest-soft text-forest'
                      }`}
                    >
                      {privateReports.length}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="p-4 border-t border-border space-y-3">
        {user ? (
          <div className="rounded-xl border border-border bg-ivory p-3.5 space-y-2.5">
            <div>
              <p className="text-xs font-semibold text-ink truncate">
                {user.name}
              </p>
              <p className="text-[11px] text-muted truncate">{user.authProvider === 'guest' ? 'Guest workspace' : user.email}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                void logout();
                close();
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-border-strong bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-ivory transition-colors"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        ) : (
          <div className="rounded-xl border border-border bg-ivory p-3.5 space-y-2.5">
            <p className="text-xs font-semibold text-ink">Member Account</p>
            <p className="text-[11px] leading-relaxed text-muted">
              Sign in to save private reports. Public demo data stays separate.
            </p>
            <div className="flex items-center gap-2">
              <Link
                to="/auth?mode=login"
                onClick={close}
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-forest px-2.5 py-1.5 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
              >
                <LogIn className="h-3 w-3 text-lime" />
                Sign in
              </Link>
              <Link
                to="/auth?mode=register"
                onClick={close}
                className="flex-1 text-center rounded-lg border border-border-strong bg-surface px-2.5 py-1.5 text-xs font-medium text-ink hover:bg-ivory transition-colors"
              >
                Join
              </Link>
            </div>
          </div>
        )}
        <Link
          to="/"
          className="block text-center text-xs font-medium text-muted hover:text-ink transition-colors py-1"
        >
          ← Back to Foundly Home
        </Link>
      </div>
    </div>
  );
}

export const AppLayout: React.FC = () => {
  const { user, privateReports, realMatches, logout, unreadCount } = useAuth();
  const [notifOpen, setNotifOpen] = useState(() => new URLSearchParams(window.location.search).get('notifications') === 'open');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const location = useLocation();

  const pendingMatchesCount = user
    ? realMatches.filter((m) => m.status === 'Pending Verification').length
    : 0;
  const pageTitle = ROUTE_TITLES[location.pathname] ?? 'Foundly Workspace';



  return (
    <div className="min-h-screen bg-ivory text-ink flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        <SidebarContent user={user} privateReports={privateReports} pendingMatchesCount={pendingMatchesCount} logout={logout} close={() => setMobileNavOpen(false)} />
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-ink/25"
            onClick={() => setMobileNavOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-64 max-w-[80vw] h-full bg-surface">
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close navigation menu"
              className="absolute right-3 top-4 rounded-lg p-1.5 text-muted hover:bg-ivory"
            >
              <X className="h-4 w-4" />
            </button>
            <SidebarContent user={user} privateReports={privateReports} pendingMatchesCount={pendingMatchesCount} logout={logout} close={() => setMobileNavOpen(false)} />
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-ivory/90 backdrop-blur-sm border-b border-border px-4 sm:px-8 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden rounded-lg border border-border bg-surface p-2 text-ink hover:bg-ivory"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex items-center gap-3 min-w-0">
              <h1 className="font-display text-base sm:text-lg font-semibold text-ink truncate">
                {pageTitle}
              </h1>
              {!user && (
                <span className="hidden sm:inline-flex">
                  <DemoBadge label="Open a workspace for live data" />
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              to="/report"
              className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-forest px-3.5 py-2 text-xs font-medium text-ivory hover:bg-forest-hover transition-colors"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-lime" />
              New Report
            </Link>

            <button
              type="button"
              onClick={() => setNotifOpen(true)}
              aria-label={`Open notifications (${unreadCount} unread)`}
              className="relative inline-flex items-center justify-center rounded-lg border border-border bg-surface p-2 text-ink hover:border-border-strong transition-colors"
            >
              <Bell className="h-4 w-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-lime border border-forest px-1 text-[10px] font-bold text-ink tabular-nums">
                  {unreadCount}
                </span>
              )}
            </button>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>

      <NotificationPanel open={notifOpen} onClose={() => setNotifOpen(false)} />
    </div>
  );
};
