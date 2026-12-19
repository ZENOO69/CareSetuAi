import { BookHeart, Lock } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';

export function WellnessSummaryCard() {
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="flex items-center gap-2">
            <BookHeart className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Wellness Diary &amp; Encrypted Record Book</span>
          </CardTitle>
          <Badge variant="info">Phase 2 Backend</Badge>
        </div>
        <CardDescription>
          Daily mood, meal, and vitals notes hashed with SHA-256 integrity verification on the
          server.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex items-center gap-2 text-sm text-[var(--text-secondary)]">
        <Lock className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
        <span>Care notes are stored server-side only and never persisted to browser storage.</span>
      </CardContent>
    </Card>
  );
}
