import * as React from 'react';
import {
  ArrowRightLeft,
  BookHeart,
  Building2,
  Calendar,
  CalendarCheck2,
  Clock,
  Database,
  Globe2,
  Home,
  LayoutDashboard,
  Lock,
  LogIn,
  Menu,
  Settings,
  ShieldCheck,
  Siren,
  UserRoundCheck,
  Users,
  X,
} from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { HealthAssistantWidget } from '@/features/ai/HealthAssistantWidget';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { DemoActorBar } from '@/components/shared/DemoActorBar';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { ThemeToggle } from '@/components/shared/ThemeToggle';
import { useAuth } from '@/features/auth/useAuth';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { cn } from '@/utils/cn';
import { formatTimeInZone } from '@/utils/date';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface NavGroup {
  heading: string;
  items: NavItem[];
}

export function AppLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  const { account, isAuthenticated, logout } = useAuth();
  const { t } = useI18n();
  const location = useLocation();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const demoActorId = useUIStore((s) => s.demoActorId);
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);

  const isLockedConsumer = consumerMode && !caretakerToken;
  const effectiveRole = account ? account.role : demoActorId === 'mem-3' ? 'older_adult' : 'caregiver';
  const isElderRole = effectiveRole === 'older_adult';
  const isElderRoute = location.pathname === '/my-day' || location.pathname === '/elder';
  const isAuthPortalRoute =
    location.pathname === '/' ||
    location.pathname.startsWith('/login') ||
    location.pathname.startsWith('/register') ||
    location.pathname === '/elder/login' ||
    location.pathname === '/caregiver/login' ||
    location.pathname === '/consumer' ||
    isLockedConsumer;
  const showSidebar = !isElderRoute && !isAuthPortalRoute && !isElderRole;
  const showMobileBottomNav = showSidebar;

  const navGroups: NavGroup[] = [
    {
      heading: 'Care',
      items: [
        { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
        { to: '/today', label: t.nav.today, icon: CalendarCheck2 },
        { to: '/schedule', label: t.nav.schedule, icon: Calendar },
        { to: '/handovers', label: t.nav.handovers, icon: ArrowRightLeft },
        { to: '/my-day', label: t.nav.myDay, icon: UserRoundCheck },
      ],
    },
    {
      heading: 'Safety & Family',
      items: [
        { to: '/emergencies', label: 'Emergency SOS', icon: Siren },
        { to: '/wellness', label: t.nav.wellness, icon: BookHeart },
        { to: '/family', label: t.nav.family, icon: Users },
        { to: '/history', label: t.nav.recordBook, icon: Lock },
      ],
    },
    {
      heading: 'System & Access',
      items: [
        { to: '/consumer', label: 'Consumer Portal', icon: Globe2 },
        { to: '/database', label: 'Database & Firebase', icon: Database },
        { to: '/settings', label: t.nav.settings, icon: Settings },
        { to: '/', label: t.nav.home, icon: Home },
      ],
    },
  ];

  return (
    <div className="flex min-h-screen flex-col overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-[var(--radius-md)] focus:bg-[var(--brand-primary)] focus:px-4 focus:py-2 focus:text-white"
      >
        {t.skipToContent}
      </a>

      {!isAuthPortalRoute && <DemoActorBar />}

      <header className="sticky top-0 z-40 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 backdrop-blur">
        <Container size="wide" className="flex min-h-16 items-center justify-between gap-2 py-2 sm:gap-3">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <Link
              to="/"
              className="flex shrink-0 items-center gap-2 text-lg font-extrabold tracking-tight text-[var(--brand-primary)] sm:gap-2.5 sm:text-2xl md:text-[26px]"
            >
              <CareSetuLogo size="sm" />
              <span>{t.brandName}</span>
            </Link>
            {account && (
              <Badge variant="neutral" className="hidden max-w-[240px] md:inline-flex">
                <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {account.organization_name} ·{' '}
                  {account.role === 'older_adult' ? 'Elderly Member' : 'Caregiver'}
                </span>
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2">
            {isElderRoute ? (
              <>
                {!isElderRole && (
                  <Button asChild variant="outline" size="elder">
                    <Link to="/dashboard">
                      <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
                      <span className="hidden sm:inline">{t.nav.caregiverView}</span>
                    </Link>
                  </Button>
                )}
                {isAuthenticated && (
                  <Button
                    variant="outline"
                    size="elder"
                    onClick={() => void logout()}
                  >
                    <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                    <span className="hidden sm:inline">{t.nav.signOut}</span>
                  </Button>
                )}
                <HealthAssistantWidget elderSize />
              </>
            ) : (
              <>
                <div className="hidden xl:flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-3 py-1 text-xs font-semibold text-[var(--text-secondary)]">
                  <Clock className="h-3.5 w-3.5 text-[var(--brand-primary)]" aria-hidden="true" />
                  <span>{formatTimeInZone(demoClockIso, 'Asia/Kolkata')} IST</span>
                </div>
                <div className="hidden lg:block">
                  <LanguageSwitcher />
                </div>
                <div className="hidden sm:block">
                  <ThemeToggle />
                </div>
                {isAuthenticated ? (
                  <Button
                    variant="outline"
                    size="sm"
                    className="hidden sm:inline-flex"
                    onClick={() => void logout()}
                  >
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

                {!isAuthPortalRoute && <HealthAssistantWidget />}

                {showSidebar && (
                  <button
                    type="button"
                    className="inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] text-[var(--text-primary)] lg:hidden cursor-pointer"
                    aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
                    aria-expanded={mobileOpen}
                    onClick={() => setMobileOpen((prev) => !prev)}
                  >
                    {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
                  </button>
                )}
              </>
            )}
          </div>
        </Container>

        {!isElderRoute && mobileOpen && (
          <nav
            aria-label="Mobile navigation"
            className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3 lg:hidden"
          >
            <div className="space-y-4">
              {navGroups.map((group) => (
                <div key={group.heading} className="space-y-1">
                  <p className="px-3 text-xs font-bold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.heading}
                  </p>
                  {group.items.map((item) => {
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
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-3">
                <LanguageSwitcher />
                <ThemeToggle />
              </div>
            </div>
          </nav>
        )}
      </header>

      <div className="flex flex-1">
        {showSidebar && (
          <aside
            aria-label="Workspace navigation"
            className="hidden w-56 shrink-0 border-r border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-4 lg:block"
          >
            <nav className="space-y-5">
              {navGroups.map((group) => (
                <div key={group.heading} className="space-y-0.5">
                  <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                    {group.heading}
                  </p>
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <NavLink
                        key={item.to}
                        to={item.to}
                        className={({ isActive }) =>
                          cn(
                            'flex min-h-[38px] items-center gap-2.5 rounded-[var(--radius-md)] px-3 py-1.5 text-sm font-medium transition-colors',
                            isActive
                              ? 'bg-[var(--brand-primary-soft)] font-semibold text-[var(--brand-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)] hover:text-[var(--text-primary)]',
                          )
                        }
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{item.label}</span>
                      </NavLink>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        )}

        <main
          id="main-content"
          className={cn('min-w-0 flex-1 py-6 sm:py-8', showMobileBottomNav && 'pb-24 lg:pb-8')}
        >
          {children}
        </main>
      </div>

      {showMobileBottomNav && (
        <nav
          aria-label="Phone quick navigation"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2 py-1.5 backdrop-blur lg:hidden"
        >
          <ul className="grid grid-cols-5 gap-1">
            {[
              { to: '/dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
              { to: '/today', label: t.nav.today, icon: CalendarCheck2 },
              { to: '/my-day', label: t.nav.myDay, icon: UserRoundCheck },
              { to: '/handovers', label: t.nav.handovers, icon: ArrowRightLeft },
              { to: '/family', label: t.nav.family, icon: Users },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    className={({ isActive }) =>
                      cn(
                        'flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[var(--radius-md)] px-1 text-[11px] font-semibold',
                        isActive
                          ? 'bg-[var(--brand-primary-soft)] text-[var(--brand-primary)]'
                          : 'text-[var(--text-secondary)]',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate max-w-full">{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>
      )}

      <footer
        className={cn(
          'border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] py-5 text-sm text-[var(--text-secondary)]',
          showMobileBottomNav && 'pb-24 lg:pb-5',
        )}
      >
        <Container size="wide" className="flex flex-wrap items-center justify-between gap-2">
          <p>{t.common.footerLeft}</p>
          <p>{t.common.footerRight}</p>
        </Container>
      </footer>
    </div>
  );
}
