import {
  ArrowRight,
  ArrowRightLeft,
  CalendarCheck2,
  HeartHandshake,
  Lock,
  UserRoundCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import { useI18n } from '@/i18n/useI18n';

export function LandingPage() {
  const { t } = useI18n();

  return (
    <Container size="wide" className="space-y-8">
      <section className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] sm:p-10">
        <div className="max-w-3xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Badge variant="primary">
              <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{t.landing.eyebrow}</span>
            </Badge>
            <LanguageSwitcher />
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            {t.landing.title}
          </h1>
          <p className="text-lg leading-relaxed text-[var(--text-secondary)]">
            {t.landing.subtitle}
          </p>

          <div className="flex flex-wrap gap-3 pt-2">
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
            <Button asChild size="elder" variant="secondary">
              <Link to="/handovers">
                <ArrowRightLeft className="h-5 w-5" aria-hidden="true" />
                <span>{t.landing.openHandoversBtn}</span>
              </Link>
            </Button>
          </div>
        </div>
      </section>

      <Card className="border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50">
        <CardHeader>
          <CardTitle className="text-xl">{t.landing.elderFirstTitle}</CardTitle>
          <CardDescription className="text-base text-[var(--text-primary)]">
            {t.landing.elderFirstDesc}
          </CardDescription>
        </CardHeader>
      </Card>

      <section aria-labelledby="pillars-heading" className="space-y-4">
        <h2 id="pillars-heading" className="text-xl font-bold">
          {t.landing.pillarsHeading}
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CalendarCheck2 className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
              <CardTitle className="mt-2">{t.landing.pillar1Title}</CardTitle>
              <CardDescription>{t.landing.pillar1Desc}</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <ArrowRightLeft className="h-6 w-6 text-[var(--accent-warm)]" aria-hidden="true" />
              <CardTitle className="mt-2">{t.landing.pillar2Title}</CardTitle>
              <CardDescription>{t.landing.pillar2Desc}</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <UserRoundCheck className="h-6 w-6 text-[var(--status-success)]" aria-hidden="true" />
              <CardTitle className="mt-2">{t.landing.pillar3Title}</CardTitle>
              <CardDescription>{t.landing.pillar3Desc}</CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Lock className="h-6 w-6 text-[var(--status-info)]" aria-hidden="true" />
              <CardTitle className="mt-2">{t.landing.pillar4Title}</CardTitle>
              <CardDescription>{t.landing.pillar4Desc}</CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section aria-labelledby="tools-heading">
        <Card className="bg-[var(--bg-surface-muted)]">
          <CardHeader>
            <CardTitle id="tools-heading">{t.landing.toolsHeading}</CardTitle>
            <CardDescription>{t.landing.toolsDesc}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/schedule">{t.nav.schedule}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/wellness">{t.nav.wellness}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/family">{t.nav.family}</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/history">{t.nav.recordBook}</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </Container>
  );
}
