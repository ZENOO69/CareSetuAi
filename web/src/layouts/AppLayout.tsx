import * as React from 'react';
import {
  ArrowRightLeft,
  BookHeart,
  Calendar,
  CalendarCheck2,
  HeartHandshake,
  Home,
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
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/features/auth/useAuth';
import { useI18n } from '@/i18n/useI18n';
import { cn } from '@/utils/cn';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { user, logout } = useAuth();
  const { t } = useI18n();
  const location = useLocation();

  const isElderRoute = location.pathname === '/my-day' || location.pathname === '/elder';

  const navItems: NavItem[] = [
    { to: '/', label: t.nav.home, icon: Home },
    { to: '/my-day', label: t.nav.myDay, icon: UserRoundCheck },
    { to: '/today', label: t.nav.today, icon: CalendarCheck2 },
    { to: '/schedule', label: t.nav.schedule, icon: Calendar },
    { to: '/handovers', label: t.nav.handovers, icon: ArrowRightLeft },
    { to: '/wellness', label: t.nav.wellness, icon: BookHeart },
    { to: '/family', label: t.nav.family, icon: Users },
    { to: '/history', label: t.nav.recordBook, icon: Lock },
    { to: '/settings', label: t.nav.settings, icon: Settings },
  ];

  return (
    <div className="flex min-h-screen flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[var(--radius-md)] focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-white"
      >
        {t.skipToContent}
      </a>

      <DemoActorBar />

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <Container size="wide" className="flex min-h-16 items-center justify-between gap-3 py-2">
          <Link
            to="/"
            className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-[var(--brand-primary)]"
          >
            <HeartHandshake className="h-6 w-6 shrink-0" aria-hidden="true" />
            <span>{t.brandName}</span>
          </Link>

          {!isElderRoute && (
            <nav aria-label="Main navigation" className="hidden items-center gap-0.5 xl:flex">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'inline-flex items-center gap-1.5 rounded-[var(--radius-md)] px-2.5 py-2 text-sm font-semibold transition-colors',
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
            {isElderRoute ? (
              <Button asChild variant="outline" size="elder">
                <Link to="/today">
                  <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                  <span>{t.nav.caregiverView}</span>
                </Link>
              </Button>
            ) : (
              <>
                <div className="hidden md:block">
                  <LanguageSwitcher />
                </div>
                <div className="hidden sm:block">
                  <ThemeToggle />
                </div>
                {user ? (
                  <Button variant="outline" size="sm" onClick={() => void logout()}>
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>{t.nav.signOut}</span>
                  </Button>
                ) : (
                  <Button asChild variant="default" size="sm" className="hidden sm:inline-flex">
                    <Link to="/login">
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>{t.nav.signIn}</span>
                    </Link>
                  </Button>
                )}

                <button
                  type="button"
                  className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-primary)] xl:hidden cursor-pointer"
                  aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                  aria-expanded={mobileOpen}
                  onClick={() => setMobileOpen((prev) => !prev)}
                >
                  {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                </button>
              </>
            )}
          </div>
        </Container>

        {!isElderRoute && mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 xl:hidden"
          >
            <div className="flex flex-col gap-1">
              {navItems.map((item) => {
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
                <LanguageSwitcher />
                <ThemeToggle />
                {!user && (
                  <Button asChild variant="default" size="sm" onClick={() => setMobileOpen(false)}>
                    <Link to="/login">
                      <LogIn className="h-4 w-4" aria-hidden="true" />
                      <span>{t.nav.signIn}</span>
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
          <p>{t.common.footerLeft}</p>
          <p>{t.common.footerRight}</p>
        </Container>
      </footer>
    </div>
  );
}
