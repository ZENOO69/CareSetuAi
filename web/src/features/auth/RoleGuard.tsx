import * as React from 'react';
import { Lock, ShieldAlert, UserRoundCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { useAuth } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';
import type { AccountSummaryOut } from '@/types/domain';

type AllowedRole = AccountSummaryOut['role'];

export function RoleGuard({
  allowedRoles,
  children,
}: {
  allowedRoles: AllowedRole[];
  children: React.ReactNode;
}) {
  const { account, isLoading } = useAuth();
  const demoActorId = useUIStore((s) => s.demoActorId);

  if (isLoading) {
    return null;
  }

  const effectiveRole: AllowedRole = account
    ? account.role
    : demoActorId === 'mem-3'
      ? 'older_adult'
      : 'caregiver';

  if (!allowedRoles.includes(effectiveRole)) {
    return (
      <Container size="narrow" className="py-8">
        <Card role="alert" className="border-2 border-[var(--status-danger)]">
          <CardHeader>
            <div className="flex items-center gap-2.5 text-[var(--status-danger)]">
              <ShieldAlert className="h-6 w-6" aria-hidden="true" />
              <h1 className="text-xl font-bold tracking-tight">
                Caregiver Access Required (403)
              </h1>
            </div>
            <CardDescription className="text-base">
              You are signed in as an <strong>Elderly Family Member</strong> (read-only view).
              Caregiver management, schedule editing, and household audit pages are restricted to authorized Family Caregivers.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-3">
            <Button asChild size="elder">
              <Link to="/my-day">
                <UserRoundCheck className="h-5 w-5" aria-hidden="true" />
                <span>Go to My Day View</span>
              </Link>
            </Button>
            <Button asChild variant="outline" size="elder">
              <Link to="/login/caregiver">
                <Lock className="h-4 w-4" aria-hidden="true" />
                <span>Sign in as Caregiver</span>
              </Link>
            </Button>
          </CardContent>
        </Card>
      </Container>
    );
  }

  return <>{children}</>;
}
