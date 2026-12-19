import {
  ArrowRight,
  CalendarCheck2,
  Database,
  Lock,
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
    <Container size="wide" className="space-y-8">
      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <CareSetuLogo size="md" />
              <Badge variant="primary">
                <span>{t.landing.eyebrow}</span>
              </Badge>
            </div>
            <LanguageSwitcher />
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
              <Button asChild size="elder">
                <Link to="/my-day">
                  <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
                  <span>{t.landing.openElderBtn}</span>
                  <ArrowRight className="h-5 w-5" aria-hidden="true" />
                </Link>
              </Button>
              <Button asChild size="elder" variant="outline">
                <Link to="/today">
                  <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                  <span>{t.landing.openTodayBtn}</span>
                </Link>
              </Button>
            </CardContent>
          </Card>

          <FirebaseStatusWidget />
        </div>

        <div className="space-y-5 lg:col-span-6">
          <AuthPortalCard initialTab="login" />

          <Card className="bg-[var(--bg-surface-muted)]">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-base">
                <Database className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Care Operations &amp; Database Intake</span>
              </CardTitle>
              <CardDescription>
                Open company coordination tools, encrypted record book, or store profile intake
                records directly.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap gap-2">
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
