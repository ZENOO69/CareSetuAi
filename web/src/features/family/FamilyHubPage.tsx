import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Copy, ShieldCheck, UserPlus, UserX, Users } from 'lucide-react';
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
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';

const inviteSchema = z.object({
  name: z.string().min(2, 'Enter member name.'),
  email: z.string().email('Enter a valid email address.').optional().or(z.literal('')),
  phone_e164: z.string().optional(),
  role: z.enum(['caregiver', 'older_adult']),
});

type InviteValues = z.infer<typeof inviteSchema>;

export function FamilyHubPage() {
  const activeHouseholdId = useActiveHouseholdId();
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { inviteMember, revokeMember } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const addToast = useUIStore((s) => s.addToast);

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors },
  } = useForm<InviteValues>({
    resolver: zodResolver(inviteSchema),
    defaultValues: { name: '', email: '', phone_e164: '', role: 'caregiver' },
  });

  const [invitedRole, setInvitedRole] = React.useState<'caregiver' | 'older_adult'>('caregiver');

  const onInvite = handleSubmit(async (values) => {
    await inviteMember.mutateAsync({
      name: values.name.trim(),
      email: values.email?.trim() || null,
      phone_e164: values.phone_e164?.trim() || null,
      role: values.role,
    });
    reset({ name: '', email: '', phone_e164: '', role: values.role });
  });

  const consumerInviteUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/register/elder?household=${encodeURIComponent(activeHouseholdId)}&org=${encodeURIComponent(plan?.household_name ?? 'Care Home')}`
      : `/register/elder?household=${encodeURIComponent(activeHouseholdId)}`;

  const copyInviteLink = async () => {
    try {
      await navigator.clipboard?.writeText(consumerInviteUrl);
      addToast({
        title: 'Consumer invite link copied',
        description: `Share with elderly member to join Household ${activeHouseholdId} directly.`,
        variant: 'success',
      });
    } catch {
      addToast({
        title: 'Household ID ready to share',
        description: activeHouseholdId,
        variant: 'info',
      });
    }
  };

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
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <p className="text-xs font-medium text-[var(--text-secondary)]">
              Share Household ID <code className="rounded bg-[var(--bg-surface-muted)] px-1.5 py-0.5 font-mono text-[var(--text-primary)]">{activeHouseholdId}</code> when linking family caregiver or elderly accounts.
            </p>
            <Button type="button" size="sm" variant="outline" onClick={() => void copyInviteLink()}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Consumer Invite Link</span>
            </Button>
          </div>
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
              <h2 className="text-sm font-semibold">Invite family caregiver or consumer</h2>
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
                  <Label htmlFor="inv-role">Member role</Label>
                  <select
                    id="inv-role"
                    value={invitedRole}
                    onChange={(e) => {
                      const next = e.target.value === 'older_adult' ? 'older_adult' : 'caregiver';
                      setInvitedRole(next);
                      setValue('role', next);
                    }}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <option value="caregiver">Family Caregiver</option>
                    <option value="older_adult">Consumer / Elderly Family Member</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="inv-email">Email (auto-links signup)</Label>
                  <Input
                    id="inv-email"
                    type="email"
                    placeholder="e.g. dadaji@family.org"
                    hasError={Boolean(errors.email)}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p role="alert" className="text-xs text-[var(--status-danger)]">
                      {errors.email.message}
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
                <span>
                  {invitedRole === 'older_adult' ? 'Invite consumer / elder' : 'Invite caregiver'}
                </span>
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
