import {
  ArrowRight,
  ArrowRightLeft,
  CalendarCheck2,
  HeartHandshake,
  Lock,
  ShieldAlert,
  UserRoundCheck,
} from 'lucide-react';
import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';

export function LandingPage() {
  return (
    <Container size="wide" className="space-y-10">
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3 }}
        className="rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)] sm:p-10"
      >
        <div className="max-w-3xl space-y-5">
          <Badge variant="primary">
            <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
            <span>CareSetu AI · Home Elder Care Coordination</span>
          </Badge>
          <h1 className="text-3xl font-bold tracking-tight text-[var(--text-primary)] sm:text-4xl lg:text-5xl">
            One clear plan for every day. One responsible caregiver for every task.
          </h1>
          <p className="text-base text-[var(--text-secondary)] sm:text-lg">
            Replace scattered paper notes and family chat threads with a calm, privacy-conscious
            household workspace. Everyone sees what needs doing, when it is due, who owns it, and
            what changed.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Button asChild size="lg">
              <Link to="/today">
                <CalendarCheck2 className="h-5 w-5" aria-hidden="true" />
                <span>Open Caregiver Today</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline">
              <Link to="/my-day">
                <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
                <span>Open Older Adult My Day</span>
              </Link>
            </Button>
            <Button asChild size="lg" variant="secondary">
              <Link to="/handovers">
                <ArrowRightLeft className="h-5 w-5" aria-hidden="true" />
                <span>Review Handovers</span>
              </Link>
            </Button>
          </div>
        </div>
      </motion.section>

      <section aria-labelledby="pillars-heading" className="space-y-4">
        <h2 id="pillars-heading" className="text-xl font-bold">
          Built for clarity and safe handovers
        </h2>
        <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader>
              <CalendarCheck2 className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
              <CardTitle className="mt-2">Single-Owner Tasks</CardTitle>
              <CardDescription>
                Overdue tasks surface first, with clear due times in your household&apos;s local
                time zone.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <ArrowRightLeft className="h-6 w-6 text-[var(--accent-warm)]" aria-hidden="true" />
              <CardTitle className="mt-2">Verified Handovers</CardTitle>
              <CardDescription>
                The original owner stays responsible until the receiving caregiver explicitly
                accepts, protected by optimistic version checks.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <UserRoundCheck className="h-6 w-6 text-[var(--status-success)]" aria-hidden="true" />
              <CardTitle className="mt-2">Calm Older-Adult View</CardTitle>
              <CardDescription>
                Scalable 18–20 px typography, 48 px controls, and a clean Now &amp; Next schedule
                free of caregiver clutter.
              </CardDescription>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <Lock className="h-6 w-6 text-[var(--status-info)]" aria-hidden="true" />
              <CardTitle className="mt-2">Privacy-First Architecture</CardTitle>
              <CardDescription>
                Firebase Auth identity, generic push alerts without leaked care notes, and no
                sensitive schedules stored in browser local storage.
              </CardDescription>
            </CardHeader>
          </Card>
        </div>
      </section>

      <section aria-labelledby="roadmap-heading">
        <Card className="bg-[var(--bg-surface-muted)]">
          <CardHeader>
            <CardTitle id="roadmap-heading" className="flex items-center gap-2">
              <ShieldAlert className="h-5 w-5 text-[var(--accent-warm)]" aria-hidden="true" />
              <span>Full Household Care &amp; Safety Suite</span>
            </CardTitle>
            <CardDescription>
              Schedule routines and appointments, track encrypted SHA-256 wellness logs, and trigger
              one-tap SOS escalation backed by the FastAPI service.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild variant="outline">
              <Link to="/schedule">Open Schedule</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/wellness">Wellness Diary &amp; Live Feed</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/family">Family Care Circle &amp; SOS</Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/history">Encrypted Record Book</Link>
            </Button>
          </CardContent>
        </Card>
      </section>
    </Container>
  );
}
