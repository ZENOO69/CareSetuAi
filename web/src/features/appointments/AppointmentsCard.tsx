import { Calendar } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function AppointmentsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Calendar className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Appointments Calendar</span>
        </CardTitle>
        <CardDescription>
          Today&apos;s clinic visits appear automatically on Today and My Day.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-[var(--text-secondary)]">
        Full multi-day calendar views will connect in Stage 2 once the schedule endpoint is live.
      </CardContent>
    </Card>
  );
}
