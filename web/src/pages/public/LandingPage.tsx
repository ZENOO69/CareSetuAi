import * as React from 'react';
import {
  ArrowRight,
  Clock,
  LayoutDashboard,
  LogIn,
  Server,
  ShieldCheck,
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
import { useAuth } from '@/features/auth/useAuth';
import { FirebaseStatusWidget } from '@/features/system/FirebaseStatusWidget';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import { formatLocalDate, formatTimeInZone } from '@/utils/date';

export function LandingPage() {
  const { t } = useI18n();
  const { account, isAuthenticated } = useAuth();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const timeSource = useUIStore((s) => s.timeSource);
  const [showSystemStatus, setShowSystemStatus] = React.useState(false);

  return (
    <Container size="wide" className="space-y-8 py-2 sm:py-4">
      <nav
        aria-label="Elder Care AI flow"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <Badge variant="primary">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>
              Mumbai IST · {formatTimeInZone(demoClockIso, 'Asia/Kolkata')} ·{' '}
              {formatLocalDate(demoClockIso.slice(0, 10), 'Asia/Kolkata')}
              {timeSource === 'google-ist' ? ' (Google Synced)' : ''}
            </span>
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <div className="lg:hidden">
            <LanguageSwitcher />
          </div>
          {isAuthenticated && account && (
            <Button asChild size="sm">
              <Link to={account.role === 'older_adult' ? '/my-day' : '/dashboard'}>
                <LayoutDashboard className="h-4 w-4" aria-hidden="true" />
                <span>Open My Workspace</span>
              </Link>
            </Button>
          )}
        </div>
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-5">
          <div className="flex items-center gap-4">
            <CareSetuLogo size="lg" />
            <div>
              <h1 className="text-4xl font-extrabold tracking-tight text-[var(--brand-primary)] sm:text-5xl">
                {t.brandName}
              </h1>
              <p className="mt-1 text-sm font-medium text-[var(--text-secondary)]">
                {t.landing.eyebrow}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {t.landing.title}
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              {t.landing.subtitle}
            </p>
          </div>

          <div className="pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setShowSystemStatus((prev) => !prev)}
            >
              <Server className="h-4 w-4" aria-hidden="true" />
              <span>
                {showSystemStatus ? 'Hide Firebase & Database Status' : 'Check Firebase & Database Status'}
              </span>
            </Button>
            {showSystemStatus && (
              <div className="mt-3">
                <FirebaseStatusWidget />
              </div>
            )}
          </div>
        </div>

        {/* Dedicated Dual-Role Portal Entry — Elderly Member vs Family Caregiver */}
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-7">
          <Card className="flex flex-col justify-between border-2 border-[var(--brand-primary)]/45 bg-[var(--brand-primary-soft)]/20">
            <CardHeader>
              <Badge variant="info" className="w-fit">
                <UserRoundCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Elderly Family Member</span>
              </Badge>
              <CardTitle className="mt-2 text-xl">Elderly Member Login</CardTitle>
              <CardDescription>
                Read-only view for daily routines, medicines, appointments, caregiver updates, AI Health guidance, and One-Tap SOS.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Button asChild size="elder" className="w-full">
                <Link to="/login/elder">
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                  <span>Login as Elderly Member</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="md" className="min-h-[44px] w-full">
                <Link to="/register/elder">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Register Elderly Account</span>
                </Link>
              </Button>
            </CardContent>
          </Card>

          <Card className="flex flex-col justify-between border-2 border-[var(--border-strong)]">
            <CardHeader>
              <Badge variant="primary" className="w-fit">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Family Caregiver / Caretaker</span>
              </Badge>
              <CardTitle className="mt-2 text-xl">Family Caregiver Login</CardTitle>
              <CardDescription>
                Authorized dashboard to manage routines, appointments, task handovers, family members, and live SOS escalation.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5">
              <Button asChild size="elder" className="w-full">
                <Link to="/login/caregiver">
                  <LogIn className="h-5 w-5" aria-hidden="true" />
                  <span>Login as Caregiver</span>
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild variant="outline" size="md" className="min-h-[44px] w-full">
                <Link to="/register/caregiver">
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  <span>Register Caregiver Account</span>
                </Link>
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </Container>
  );
}
