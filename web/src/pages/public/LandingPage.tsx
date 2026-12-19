import {
  ArrowRight,
  LayoutDashboard,
  LogIn,
  UserPlus,
  UserRoundCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';
import { FirebaseStatusWidget } from '@/features/system/FirebaseStatusWidget';
import { useI18n } from '@/i18n/useI18n';

export function LandingPage() {
  const { t } = useI18n();

  return (
    <Container size="wide" className="space-y-8 py-2 sm:py-4">
      <nav
        aria-label="Elder Care AI flow"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4"
      >
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--brand-primary)]">1. {t.brandName}</span>
          <span aria-hidden="true">/</span>
          <Link to="/login" className="hover:text-[var(--text-primary)]">
            2. Sign In &amp; Account Paging
          </Link>
          <span aria-hidden="true">/</span>
          <Link to="/dashboard" className="hover:text-[var(--text-primary)]">
            3. Care Dashboard
          </Link>
        </div>

        <div className="lg:hidden">
          <LanguageSwitcher />
        </div>
      </nav>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        {/* Login Paging first on mobile phones, right column on desktop */}
        <div className="order-1 space-y-4 lg:order-2 lg:col-span-6">
          <AuthPortalCard initialTab="login" />

          <div className="grid grid-cols-2 gap-3">
            <Button asChild variant="outline" size="lg" className="min-h-[48px]">
              <Link to="/login">
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign In Page</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="lg" className="min-h-[48px]">
              <Link to="/register">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Create Account Page</span>
              </Link>
            </Button>
          </div>
        </div>

        <div className="order-2 space-y-6 lg:order-1 lg:col-span-6">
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

          <div className="space-y-3">
            <h2 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              {t.landing.title}
            </h2>
            <p className="max-w-xl text-base leading-relaxed text-[var(--text-secondary)]">
              {t.landing.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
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
                <span>{t.nav.myDay}</span>
              </Link>
            </Button>
          </div>

          <FirebaseStatusWidget />
        </div>
      </div>
    </Container>
  );
}
