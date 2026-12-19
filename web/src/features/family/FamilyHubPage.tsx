import { ShieldCheck, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { WellnessSummaryCard } from '@/features/ai/WellnessSummaryCard';
import { AdherenceChart } from '@/features/analytics/AdherenceChart';
import { AppointmentsCard } from '@/features/appointments/AppointmentsCard';
import { MedicationsCard } from '@/features/medications/MedicationsCard';
import { NotificationBannerCard } from '@/features/notifications/NotificationBannerCard';
import { SafetyOverviewCard } from '@/features/safety/SafetyOverviewCard';

const DEMO_HOUSEHOLD_MEMBERS = [
  { id: 'mem-1', name: 'Asha', role: 'Caregiver', access: 'Active' },
  { id: 'mem-2', name: 'Ravi', role: 'Caregiver', access: 'Active' },
  { id: 'mem-3', name: 'Meera', role: 'Older Adult', access: 'Active' },
];

export function FamilyHubPage() {
  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">
            Household Coordination
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            Family Care Circle &amp; Insights
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            One household workspace shared between the older adult and authorized family
            caregivers.
          </p>
        </div>

        <Button asChild>
          <Link to="/today">Open Today&apos;s Schedule</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Household Members (home-1)</span>
          </CardTitle>
          <CardDescription>
            Stage 2 will add server-verified invitations and instant access revocation via FastAPI.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {DEMO_HOUSEHOLD_MEMBERS.map((member) => (
              <li key={member.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                <div>
                  <p className="font-semibold text-[var(--text-primary)]">{member.name}</p>
                  <p className="text-sm text-[var(--text-secondary)]">{member.role}</p>
                </div>
                <Badge variant="success">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{member.access}</span>
                </Badge>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <AdherenceChart />
        <div className="space-y-5">
          <SafetyOverviewCard />
          <WellnessSummaryCard />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <MedicationsCard />
        <AppointmentsCard />
        <NotificationBannerCard />
      </div>
    </Container>
  );
}
