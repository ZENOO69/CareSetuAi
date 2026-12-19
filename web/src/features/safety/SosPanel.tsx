import * as React from 'react';
import { PhoneCall, ShieldAlert, Timer } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  DEFAULT_HOUSEHOLD_ID,
  useSosAlerts,
  useTaskMutations,
} from '@/features/tasks/useTodayPlan';
import { formatTimeInZone } from '@/utils/date';

export function SosPanel() {
  const { data: alerts } = useSosAlerts(DEFAULT_HOUSEHOLD_ID);
  const { triggerSos } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const [phone, setPhone] = React.useState('');
  const [countdownSec, setCountdownSec] = React.useState<number | null>(null);

  const sendSos = triggerSos.mutateAsync;

  React.useEffect(() => {
    if (countdownSec === null) return undefined;
    const timer = window.setTimeout(() => {
      if (countdownSec <= 1) {
        setCountdownSec(null);
        void sendSos({
          reason: 'Schedule escalation timer expired without check-in',
          notify_phone: phone || null,
        });
      } else {
        setCountdownSec((s) => (s !== null ? s - 1 : null));
      }
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [countdownSec, phone, sendSos]);

  return (
    <Card className="border-[var(--status-danger)]">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            <span>One-Tap SOS &amp; Schedule Escalation</span>
          </CardTitle>
          <Badge variant="danger">Emergency Ready</Badge>
        </div>
        <CardDescription>
          Sends immediate alert to active family phone numbers and configured health responders via
          FastAPI (Twilio SMS when configured server-side).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="sos-phone">Optional extra alert phone (E.164)</Label>
          <Input
            id="sos-phone"
            type="tel"
            placeholder="+919876543210"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap gap-3">
          <Button
            variant="destructive"
            size="lg"
            isLoading={triggerSos.isPending}
            loadingLabel="Sending SOS..."
            onClick={() =>
              void triggerSos.mutate({
                reason: 'One-tap SOS alert from CareSetu web',
                notify_phone: phone || null,
              })
            }
          >
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>Send One-Tap SOS</span>
          </Button>

          {countdownSec === null ? (
            <Button variant="outline" size="lg" onClick={() => setCountdownSec(10)}>
              <Timer className="h-4 w-4" aria-hidden="true" />
              <span>Test 10s overdue countdown</span>
            </Button>
          ) : (
            <Button variant="secondary" size="lg" onClick={() => setCountdownSec(null)}>
              <span>Cancel countdown ({countdownSec}s)</span>
            </Button>
          )}
        </div>

        {alerts && alerts.length > 0 && (
          <ul className="space-y-2 border-t border-[var(--border-subtle)] pt-3 text-sm">
            {alerts.slice(0, 3).map((alert) => (
              <li
                key={alert.id}
                className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3"
              >
                <p className="font-semibold text-[var(--text-primary)]">{alert.reason}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  By {alert.triggered_by.name} · {alert.delivery_status} · Targets:{' '}
                  {alert.recipients_summary} · {formatTimeInZone(alert.created_at)}
                </p>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
