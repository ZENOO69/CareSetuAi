import * as React from 'react';
import {
  ArrowRightLeft,
  BookHeart,
  Calendar,
  CalendarCheck2,
  HeartHandshake,
  Home,
  LayoutGrid,
  Lock,
  LogIn,
  Menu,
  Settings,
  ShieldCheck,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { DemoActorBar } from '@/components/shared/DemoActorBar';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/features/auth/useAuth';
import { cn } from '@/utils/cn';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const CAREGIVER_NAV: NavItem[] = [
  { to: '/', label: 'Home', icon: Home },
  { to: '/today', label: 'Today', icon: CalendarCheck2 },
  { to: '/schedule', label: 'Schedule', icon: Calendar },
  { to: '/handovers', label: 'Handovers', icon: ArrowRightLeft },
  { to: '/wellness', label: 'Wellness', icon: BookHeart },
  { to: '/my-day', label: 'My Day', icon: UserRoundCheck },
  { to: '/family', label: 'Family', icon: Users },
  { to: '/history', label: 'Record Book', icon: Lock },
  { to: '/showcase', label: 'UI Kit', icon: LayoutGrid },
  { to: '/settings', label: 'Settings', icon: Settings },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { user, logout } = useAuth();
  const location = useLocation();

  const isElderRoute = location.pathname === '/my-day' || location.pathname === '/elder';

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[var(--radius-md)] focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-white"
      >
        Skip to main content
      </a>

      <DemoActorBar />

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <Container size="wide" className="flex min-h-16 items-center justify-between gap-4 py-2">
          <Link
            to="/"
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-[var(--brand-primary)]"
          >
            <HeartHandshake className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>CareSetu AI</span>
          </Link>

          {!isElderRoute && (
            <nav aria-label="Main navigation" className="hidden items-center gap-0.5 xl:flex">
              {CAREGIVER_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'inline-flex items-center gap-1.5 rounded-[var(--radius-md)] px-3 py-2 text-sm font-semibold transition-colors',
                        isActive
                          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </nav>
          )}

          <div className="flex items-center gap-2">
            {isElderRoute && (
              <Button asChild variant="outline" size="elder">
                <Link to="/today">
                  <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                  <span>Caregiver View</span>
                </Link>
              </Button>
            )}

            <div className="hidden sm:block">
              <ThemeToggle />
            </div>

            {!isElderRoute &&
              (user ? (
                <Button variant="outline" size="sm" onClick={() => void logout()}>
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Sign out</span>
                </Button>
              ) : (
                <Button asChild variant="default" size="sm" className="hidden sm:inline-flex">
                  <Link to="/login">
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    <span>Sign in</span>
                  </Link>
                </Button>
              ))}

            {!isElderRoute && (
              <button
                type="button"
                className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-primary)] xl:hidden cursor-pointer"
                aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileOpen}
                onClick={() => setMobileOpen((prev) => !prev)}
              >
                {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
              </button>
            )}
          </div>
        </Container>

        {!isElderRoute && mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 xl:hidden"
          >
            <div className="flex flex-col gap-1">
              {CAREGIVER_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[44px] items-center gap-2 rounded-[var(--radius-md)] px-3 py-2 text-sm font-semibold',
                        isActive
                          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]',
                      )
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <ThemeToggle />
                {!user && (
                  <Button asChild variant="default" size="sm" onClick={() => setMobileOpen(false)}>
                    <Link to="/login">
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>Sign in</span>
                    </Link>
                  </Button>
                )}
              </div>
            </div>
          </nav>
        )}
      </header>

      <main id="main-content" className="flex-1 py-6 sm:py-8">
        {children}
      </main>

      <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-5 text-sm text-[var(--text-secondary)]">
        <Container size="wide" className="flex flex-wrap items-center justify-between gap-2">
          <p>CareSetu AI · Privacy-conscious home elder care coordination</p>
          <p>Phase 1 Web Foundation · WCAG 2.2 AA focused</p>
        </Container>
      </footer>
    </div>
  );
}
