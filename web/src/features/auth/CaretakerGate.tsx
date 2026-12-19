import * as React from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { unlockCaretakerAccess } from '@/api/client';
import { useActiveHouseholdId } from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';

export function CaretakerGate({ children }: { children: React.ReactNode }) {
  const activeHouseholdId = useActiveHouseholdId();
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  const unlockCaretakerVault = useUIStore((s) => s.unlockCaretakerVault);
  const addToast = useUIStore((s) => s.addToast);

  const [passcode, setPasscode] = React.useState('');
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  if (!consumerMode || caretakerToken) {
    return <>{children}</>;
  }

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!passcode.trim()) {
      setErrorMsg('Enter your caretaker password to continue.');
      return;
    }
    setSubmitting(true);
    try {
      const res = await unlockCaretakerAccess(activeHouseholdId, {
        passcode: passcode.trim(),
      });
      unlockCaretakerVault(res.caretaker_token);
      setPasscode('');
      addToast({
        title: 'Caretaker access unlocked',
        description: res.detail,
        variant: 'success',
      });
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Incorrect caretaker password. Private care records remain protected.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Container size="narrow" className="py-6">
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[var(--brand-primary)]">
            <Lock className="h-5 w-5" aria-hidden="true" />
            <h1 className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Caretaker Password Required
            </h1>
          </div>
          <CardDescription>
            This browser session is currently in Public Web Consumer Mode. Household schedules, adult reminders, encrypted wellness notes, and emergency records are hidden until unlocked by an authorized caretaker.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={(e) => void handleUnlock(e)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="gate-passcode">Caretaker Passcode</Label>
              <Input
                id="gate-passcode"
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
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={submitting}>
                <KeyRound className="h-4 w-4" aria-hidden="true" />
                <span>{submitting ? 'Verifying...' : 'Unlock Caretaker Data'}</span>
              </Button>
              <Button asChild variant="outline">
                <Link to="/consumer">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                  <span>Stay on Consumer Portal</span>
                </Link>
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
