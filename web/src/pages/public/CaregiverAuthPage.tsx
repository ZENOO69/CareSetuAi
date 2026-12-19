import { ArrowLeft, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Container } from '@/components/ui/Container';
import { AuthPortalCard } from '@/features/auth/AuthPortalCard';

export function CaregiverAuthPage({
  initialTab = 'login',
}: {
  initialTab?: 'login' | 'register';
}) {
  return (
    <Container size="narrow" className="space-y-5 py-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <Badge variant="primary">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Family Caregiver / Caretaker Access</span>
          </Badge>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
            Family Caregiver Login
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sign in to coordinate routines, schedule appointments, manage handovers, and respond to SOS alerts.
          </p>
        </div>

        <Button asChild variant="outline" size="sm">
          <Link to="/login">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Choose Role</span>
          </Link>
        </Button>
      </div>

      <AuthPortalCard portalRole="caregiver" initialTab={initialTab} onPageRouteSync />
    </Container>
  );
}
