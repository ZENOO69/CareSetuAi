import { ShieldAlert, PhoneCall } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function SafetyOverviewCard() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-5 w-5 text-[var(--status-danger)]" aria-hidden="true" />
            <span>SOS &amp; Missed-Schedule Escalation</span>
          </CardTitle>
          <Badge variant="warning">Phase 2 Backend</Badge>
        </div>
        <CardDescription>
          One-tap SOS trigger and automated escalation when critical routines surpass their window.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-2 text-sm text-[var(--text-secondary)]">
        <p>
          Real SMS and voice-call dispatch requires server-side FastAPI integration with a verified
          telephony provider so credentials remain protected.
        </p>
        <p className="inline-flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
          <PhoneCall className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Planned: Family emergency contacts + local health responders</span>
        </p>
      </CardContent>
    </Card>
  );
}
