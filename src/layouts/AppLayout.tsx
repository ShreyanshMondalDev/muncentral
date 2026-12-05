import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import {
  Globe2, LayoutDashboard, Building2, LogOut, Menu, X, Bell,
} from 'lucide-react';
import { useState } from 'react';
import { Spinner } from '@/components/ui';

export default function AppLayout() {
  const { session, profile, loading, signOut } = useAuth();
  const navigate = useNavigate();
  const [drawerOpen, setDrawerOpen] = useState(false);

  if (loading) return <Spinner label="Loading…" />;
  if (!session) {
    navigate('/sign-in');
    return null;
  }

  const nav = [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/organisations', label: 'Organisations', icon: Building2 },
  ];

  return (
    <div className="min-h-screen bg-navy-50">
      <header className="sticky top-0 z-30 border-b border-navy-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <NavLink to="/dashboard" className="flex items-center gap-2 text-navy-900">
              <Globe2 className="h-6 w-6" aria-hidden />
              <span className="font-serif text-lg font-bold">MUN Central</span>
            </NavLink>
            <nav className="hidden items-center gap-1 sm:flex" aria-label="Main">
              {nav.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-navy-100 text-navy-900'
                        : 'text-navy-500 hover:bg-navy-50 hover:text-navy-800'
                    }`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-2">
            <button
              className="btn-ghost btn-sm"
              onClick={async () => {
                await signOut();
                navigate('/sign-in');
              }}
            >
              <LogOut className="h-4 w-4" aria-hidden />
              <span className="hidden sm:inline">Sign out</span>
            </button>
            <button
              className="btn-ghost btn-sm sm:hidden"
              aria-label="Open menu"
              onClick={() => setDrawerOpen((o) => !o)}
            >
              {drawerOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
        {drawerOpen && (
          <nav className="border-t border-navy-100 bg-white px-4 py-2 sm:hidden" aria-label="Mobile">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                onClick={() => setDrawerOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium ${
                    isActive ? 'bg-navy-100 text-navy-900' : 'text-navy-600'
                  }`
                }
              >
                <item.icon className="h-4 w-4" aria-hidden />
                {item.label}
              </NavLink>
            ))}
          </nav>
        )}
      </header>
      <main className="mx-auto max-w-7xl px-4 py-8">
        <Outlet />
      </main>
      <footer className="border-t border-navy-100 py-6 text-center text-xs text-navy-400">
        MUN Central — free conference management for Model UN
      </footer>
    </div>
  );
}
