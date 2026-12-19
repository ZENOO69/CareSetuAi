import {
  ArrowRight,
  CalendarCheck2,
  Database,
  LayoutDashboard,
  Lock,
  LogIn,
  UserPlus,
  UserRoundCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';
import { FirebaseStatusWidget } from '@/features/system/FirebaseStatusWidget';
import { useI18n } from '@/i18n/useI18n';

export function LandingPage() {
  const { t } = useI18n();

  return (
    <Container size="wide" className="space-y-6">
      {/* Compact step/paging bar visible on desktop and phone */}
      <nav
        aria-label="CareSetu AI flow"
        className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-3"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold sm:text-sm">
          <Badge variant="primary">1 · {t.brandName}</Badge>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            →
          </span>
          <Link
            to="/login"
            className="rounded-full bg-[var(--bg-surface-muted)] px-3 py-1 text-[var(--text-primary)] hover:bg-[var(--brand-primary-soft)]"
          >
            2 · Login / Register Paging
          </Link>
          <span className="text-[var(--text-muted)]" aria-hidden="true">
            →
          </span>
          <Link
            to="/dashboard"
            className="rounded-full bg-[var(--bg-surface-muted)] px-3 py-1 text-[var(--text-primary)] hover:bg-[var(--brand-primary-soft)]"
          >
            3 · Care Dashboard
          </Link>
        </div>

        <LanguageSwitcher />
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        {/* Login Paging Card appears first on mobile phones for instant access, right column on desktop */}
        <div className="order-1 space-y-5 lg:order-2 lg:col-span-6">
          <AuthPortalCard initialTab="login" />

          <div className="grid grid-cols-2 gap-3">
            <Button asChild variant="outline" size="lg" className="min-h-[48px]">
              <Link to="/login">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Login Page</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-[48px]">
              <Link to="/register">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Register Page</span>
              </Link>
            </Button>
          </div>
        </div>

        <div className="order-2 space-y-6 lg:order-1 lg:col-span-6">
          <div className="flex items-center gap-3">
            <CareSetuLogo size="md" />
            <div>
              <Badge variant="primary">
                <span>{t.brandName}</span>
              </Badge>
              <p className="mt-1 text-xs font-semibold text-[var(--text-secondary)]">
                {t.landing.eyebrow}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl">
              {t.landing.title}
            </h1>
            <p className="text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
              {t.landing.subtitle}
            </p>
          </div>

          <Card className="border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/45">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg">{t.landing.elderFirstTitle}</CardTitle>
              <CardDescription className="text-sm text-[var(--text-primary)]">
                {t.landing.elderFirstDesc}
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <Button asChild size="elder" className="w-full sm:w-auto">
                <Link to="/dashboard">
                  <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
                  <span>Open Care Dashboard</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="elder" variant="outline" className="w-full sm:w-auto">
                <Link to="/my-day">
                  <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
                  <span>{t.landing.openElderBtn}</span>
                </Link>
              </Button>
            </CardContent>
          </Card>

          <FirebaseStatusWidget />

          <Card className="bg-[var(--bg-surface-muted)]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Care Operations &amp; Database Intake</span>
              </CardTitle>
              <CardDescription>
                Desktop and mobile tools for family coordination, health tracking, and SHA-256
                logs.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
              <Button asChild size="sm" variant="outline">
                <Link to="/today">
                  <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.nav.today}</span>
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/database">Database &amp; Firebase</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/schedule">{t.nav.schedule}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/handovers">{t.nav.handovers}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/wellness">{t.nav.wellness}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/family">{t.nav.family}</Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/history">
                  <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{t.nav.recordBook}</span>
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </Container>
  );
}
