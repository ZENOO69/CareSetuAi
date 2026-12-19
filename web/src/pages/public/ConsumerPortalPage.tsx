import * as React from 'react';
import {
  Clock,
  Globe2,
  HeartHandshake,
  KeyRound,
  Lock,
  PhoneCall,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { unlockCaretakerAccess } from '@/api/client';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { DEFAULT_HOUSEHOLD_ID } from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import { formatLocalDate, formatTimeInZone } from '@/utils/date';

/**
 * Isolated public Consumer Portal (/consumer).
 * Strictly hides all private Caretaker and Older Adult schedules, medical notes,
 * member names, and emergency records until unlocked with the server-verified
 * Caretaker Password.
 */
export function ConsumerPortalPage() {
  const navigate = useNavigate();
  const shouldReduceMotion = useReducedMotion();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const timeSource = useUIStore((s) => s.timeSource);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  const enterConsumerMode = useUIStore((s) => s.enterConsumerMode);
  const unlockCaretakerVault = useUIStore((s) => s.unlockCaretakerVault);
  const addToast = useUIStore((s) => s.addToast);

  const [passcode, setPasscode] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!caretakerToken) {
      enterConsumerMode();
    }
  }, [caretakerToken, enterConsumerMode]);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Enter your caretaker password to open private care records.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await unlockCaretakerAccess(DEFAULT_HOUSEHOLD_ID, {
        passcode: passcode.trim(),
      });
      unlockCaretakerVault(res.caretaker_token);
      setPasscode('');
      addToast({
        title: 'Caretaker Workspace Unlocked',
        description: res.detail,
        variant: 'success',
      });
      navigate('/dashboard');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Incorrect caretaker password. Private household records stay hidden.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container size="wide" className="space-y-8 py-4">
      <motion.div
        initial={shouldReduceMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28 }}
        className="flex flex-wrap items-center justify-between gap-4 rounded-[var(--radius-xl)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-sm)]"
      >
        <div className="flex items-center gap-4">
          <CareSetuLogo size="md" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="primary">
                <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Public Consumer Portal</span>
              </Badge>
              <Badge variant="neutral">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Caretaker &amp; Adult Data Protected</span>
              </Badge>
            </div>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-[var(--text-primary)] sm:text-3xl">
              Elder Care AI — Public Health &amp; Service Directory
            </h1>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Welcome to our public portal. Private family schedules, adult reminders, encrypted wellness logs, and SOS telemetry are inaccessible here without verified caretaker authorization.
            </p>
          </div>
        </div>

        <div className="rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-3 text-right">
          <p className="flex items-center justify-end gap-1.5 text-xs font-semibold text-[var(--brand-primary)]">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mumbai, India (IST) · {timeSource === 'google-ist' ? 'Google Synced' : 'Live'}</span>
          </p>
          <p className="mt-0.5 text-base font-bold text-[var(--text-primary)]">
            {formatTimeInZone(demoClockIso, 'Asia/Kolkata')}
          </p>
          <p className="text-xs text-[var(--text-secondary)]">
            {formatLocalDate(demoClockIso.slice(0, 10), 'Asia/Kolkata')}
          </p>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <HeartHandshake className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Public Elder Wellness Helplines (India)</span>
              </CardTitle>
              <CardDescription>
                Available to all website visitors without accessing private household records.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--status-danger)]">
                  National Emergency &amp; Ambulance
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">108 / 112</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  24x7 medical &amp; emergency response across India.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <a href="tel:108">
                    <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Call 108</span>
                  </a>
                </Button>
              </div>

              <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-primary)]">
                  Elderline Senior Citizen Helpline
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[var(--text-primary)]">14567</p>
                <p className="mt-1 text-xs text-[var(--text-secondary)]">
                  Ministry of Social Justice elder guidance &amp; support.
                </p>
                <Button asChild variant="outline" size="sm" className="mt-3">
                  <a href="tel:14567">
                    <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Call 14567</span>
                  </a>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>What Privacy-First Isolation Guarantees</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm text-[var(--text-secondary)] sm:grid-cols-2">
              <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                <p className="font-semibold text-[var(--text-primary)]">Zero Data Leakage</p>
                <p className="mt-1 text-xs">
                  Household caregiver tasks, older adult reminders, encrypted wellness notes, and family contacts stay locked server-side.
                </p>
              </div>
              <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                <p className="font-semibold text-[var(--text-primary)]">Single-Person Caretaker Key</p>
                <p className="mt-1 text-xs">
                  Only the authorized caretaker holding the household passcode can unlock `/dashboard`, `/schedule`, or emergency controls.
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="border-2 border-[var(--brand-primary)]/40 lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Authorized Caretaker Vault</span>
            </CardTitle>
            <CardDescription>
              Are you the designated family caretaker? Enter the Caretaker Password to open private household schedules, adult reminders, wellness records, and live SOS alerts.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {caretakerToken ? (
              <div className="space-y-3 rounded-[var(--radius-md)] border border-emerald-500/40 bg-emerald-500/10 p-4">
                <p className="flex items-center gap-2 text-sm font-bold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                  <span>Caretaker session is currently unlocked</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <Button asChild size="md">
                    <Link to="/dashboard">Open Care Dashboard</Link>
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="md"
                    onClick={() => enterConsumerMode()}
                  >
                    Re-Lock Consumer View
                  </Button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="consumer-unlock-passcode">Caretaker Access Password</Label>
                  <Input
                    id="consumer-unlock-passcode"
                    type="password"
                    placeholder="Enter caretaker password (demo: care2026)"
                    value={passcode}
                    onChange={(e) => setPasscode(e.target.value)}
                    hasError={Boolean(errorMsg)}
                    required
                  />
                  {errorMsg && (
                    <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
                      {errorMsg}
                    </p>
                  )}
                </div>
                <Button type="submit" size="lg" className="w-full" disabled={submitting}>
                  <KeyRound className="h-4 w-4" aria-hidden="true" />
                  <span>{submitting ? 'Verifying...' : 'Unlock Caretaker & Adult Data'}</span>
                </Button>
                <p className="text-xs text-[var(--text-muted)]">
                  Password verification runs on the FastAPI backend (`POST /api/v1/households/home-1/caretaker-unlock`).
                </p>
              </form>
            )}
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
