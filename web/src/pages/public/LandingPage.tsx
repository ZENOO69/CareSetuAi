import * as React from 'react';
import {
  ArrowRight,
  Clock,
  Globe2,
  LayoutDashboard,
  Lock,
  LogIn,
  Server,
  UserPlus,
  UserRoundCheck,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { useUIStore } from '@/stores/uiStore';
import { formatLocalDate, formatTimeInZone } from '@/utils/date';

type LandingTab = 'family' | 'elder' | 'consumer';

export function LandingPage() {
  const { t } = useI18n();
  const shouldReduceMotion = useReducedMotion();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const timeSource = useUIStore((s) => s.timeSource);
  const [activeTab, setActiveTab] = React.useState<LandingTab>('family');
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
          <Button asChild variant="outline" size="sm">
            <Link to="/consumer">
              <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Consumer Portal</span>
            </Link>
          </Button>
        </div>
      </nav>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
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

          {/* Progressive Role Navigation Tabs */}
          <div
            role="tablist"
            aria-label="Choose how you use Elder Care AI"
            className="inline-flex w-full flex-wrap gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
          >
            {(
              [
                { id: 'family', label: 'Family & Caretakers' },
                { id: 'elder', label: 'Older Adult View' },
                { id: 'consumer', label: 'Web Consumer (Public)' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex-1 cursor-pointer rounded-[var(--radius-md)] px-3 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  activeTab === tab.id
                    ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }}
              transition={{ duration: 0.18 }}
              className="space-y-5"
            >
              {activeTab === 'family' && (
                <>
                  <div className="space-y-2">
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
                      <Link to="/schedule">
                        <span>Custom Schedule</span>
                      </Link>
                    </Button>
                  </div>
                </>
              )}

              {activeTab === 'elder' && (
                <Card className="border-[var(--brand-primary)]/40 bg-[var(--brand-primary-soft)]/25">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-2xl">
                      <UserRoundCheck className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
                      <span>Gentle Large-Print View for Older Adults</span>
                    </CardTitle>
                    <CardDescription className="text-base">
                      Focused on Now, Next, who is helping, personal reminders, English/Hindi/Marathi voice assistant, and One-Tap SOS.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button asChild size="elder" className="w-full sm:w-auto">
                      <Link to="/my-day">
                        <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
                        <span>{t.nav.myDay}</span>
                        <ArrowRight className="h-5 w-5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )}

              {activeTab === 'consumer' && (
                <Card className="border-[var(--border-strong)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-xl">
                      <Lock className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                      <span>Public Consumer Portal (Isolated from Household Data)</span>
                    </CardTitle>
                    <CardDescription>
                      Public visitors see India elder helplines &amp; platform guide only. Accessing private caregiver or older adult schedules requires the Caretaker Password.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <Button asChild size="elder" variant="default" className="w-full sm:w-auto">
                      <Link to="/consumer">
                        <Globe2 className="h-5 w-5" aria-hidden="true" />
                        <span>Open Consumer Portal</span>
                        <ArrowRight className="h-5 w-5" aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>
              )}
            </motion.div>
          </AnimatePresence>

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

        {/* Focused Sign-In & Create Account Panel */}
        <div className="space-y-4 lg:col-span-6">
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
      </div>
    </Container>
  );
}
