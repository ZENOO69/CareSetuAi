import { zodResolver } from '@hookform/resolvers/zod';
import { ShieldCheck, UserPlus, UserX, Users } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { AdherenceChart } from '@/features/analytics/AdherenceChart';
import { HouseholdSetupCard } from '@/features/family/HouseholdSetupCard';
import { SosPanel } from '@/features/safety/SosPanel';
import {
  DEFAULT_HOUSEHOLD_ID,
  useActiveHouseholdId,
  useMembers,
  useTaskMutations,
} from '@/features/tasks/useTodayPlan';

const inviteSchema = z.object({
  name: z.string().min(2, 'Enter caregiver name.'),
  phone_e164: z.string().optional(),
});

type InviteValues = z.infer<typeof inviteSchema>;

export function FamilyHubPage() {
  const activeHouseholdId = useActiveHouseholdId();
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { inviteMember, revokeMember } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', phone_e164: '' },
  });

  const onInvite = handleSubmit(async (values) => {
    await inviteMember.mutateAsync({
      name: values.name.trim(),
      phone_e164: values.phone_e164?.trim() || null,
      role: 'caregiver',
    });
    reset({ name: '', phone_e164: '' });
  });

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">
            Household Coordination &amp; Safety
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Family Care Circle &amp; SOS
          </h1>
          <p className="mt-1 text-xs font-medium text-[var(--text-secondary)]">
            Share Household ID <code className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono text-[var(--text-primary)]">{activeHouseholdId}</code> when linking family caregiver or elderly accounts.
          </p>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage who has access to household care schedules and configure SOS escalation.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline">
            <Link to="/history">Encrypted Record Book</Link>
          </Button>
          <Button asChild>
            <Link to="/today">Open Today&apos;s Schedule</Link>
          </Button>
        </div>
      </div>

      <HouseholdSetupCard />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Household Members ({members?.length ?? 0})</span>
            </CardTitle>
            <CardDescription>
              Invite a family caregiver or revoke access immediately.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <ul className="divide-y divide-[var(--border-subtle)]">
              {(members ?? []).map((member) => (
                <li
                  key={member.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-3"
                >
                  <div>
                    <p className="font-semibold text-[var(--text-primary)]">{member.name}</p>
                    <p className="text-xs text-[var(--text-secondary)] capitalize">
                      {member.role.replace('_', ' ')}
                      {member.phone_e164 ? ` · ${member.phone_e164}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={member.active ? 'success' : 'neutral'}>
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{member.active ? 'Active' : 'Revoked'}</span>
                    </Badge>
                    {member.active && member.role === 'caregiver' && member.id !== 'mem-1' && (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={revokeMember.isPending}
                        onClick={() => void revokeMember.mutate(member.id)}
                      >
                        <UserX className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Revoke</span>
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>

            <form
              onSubmit={onInvite}
              className="space-y-3 border-t border-[var(--border-subtle)] pt-4"
            >
              <h2 className="text-sm font-semibold">Invite another family caregiver</h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="inv-name">Name</Label>
                  <Input
                    id="inv-name"
                    placeholder="e.g. Roshan"
                    hasError={Boolean(errors.name)}
                    {...register('name')}
                  />
                  {errors.name && (
                    <p role="alert" className="text-xs text-[var(--status-danger)]">
                      {errors.name.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-phone">Phone for SOS SMS</Label>
                  <Input id="inv-phone" placeholder="+9198..." {...register('phone_e164')} />
                </div>
              </div>
              <Button
                type="submit"
                variant="secondary"
                isLoading={inviteMember.isPending}
                loadingLabel="Inviting..."
              >
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Invite caregiver</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <SosPanel />
      </div>

      <AdherenceChart />
    </Container>
  );
}
