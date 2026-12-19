import { Pill } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function MedicationsCard() {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Pill className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Medication Routines</span>
        </CardTitle>
        <CardDescription>
          Included in Today&apos;s routine checklist with clear owner accountability.
        </CardDescription>
      </CardHeader>
      <CardContent className="text-sm text-[var(--text-secondary)]">
        Stage 2 adds recurring medication schedule templates synced via FastAPI.
      </CardContent>
    </Card>
  );
}
