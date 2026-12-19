import { zodResolver } from '@hookform/resolvers/zod';
import { Home, ArrowRight } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { useUIStore } from '@/stores/uiStore';

const onboardingSchema = z.object({
  householdName: z.string().min(2, 'Enter a household name.'),
  olderAdultName: z.string().min(2, 'Enter the older adult’s name.'),
  timeZone: z.string().min(2, 'Select a household time zone.'),
  role: z.enum(['caregiver', 'older_adult']),
});

type OnboardingValues = z.infer<typeof onboardingSchema>;

export function OnboardingPage() {
  const navigate = useNavigate();
  const addToast = useUIStore((s) => s.addToast);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<OnboardingValues>({
    resolver: zodResolver(onboardingSchema),
    defaultValues: {
      householdName: "Meera's Home",
      olderAdultName: 'Meera',
      timeZone: 'Asia/Kolkata',
      role: 'caregiver',
    },
  });

  const onSubmit = handleSubmit((values) => {
    addToast({
      title: 'Onboarding preferences previewed',
      description: `Prepared ${values.householdName} (${values.timeZone}). Connect FastAPI backend in Phase 2 to persist households.`,
      variant: 'info',
    });
    navigate(values.role === 'older_adult' ? '/my-day' : '/today');
  });

  return (
    <Container size="narrow" className="py-4">
      <Card>
        <CardHeader>
          <h1 className="flex items-center gap-2 text-2xl font-semibold leading-snug tracking-tight text-[var(--text-primary)]">
            <Home className="h-6 w-6 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Household Onboarding</span>
          </h1>
          <CardDescription>
            Configure one older adult and invited family caregivers per household with a shared
            local time zone.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="onb-household">Household name</Label>
              <Input
                id="onb-household"
                hasError={Boolean(errors.householdName)}
                {...register('householdName')}
              />
              {errors.householdName && (
                <p role="alert" className="text-xs text-[var(--status-danger)]">
                  {errors.householdName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-elder">Older adult&apos;s name</Label>
              <Input
                id="onb-elder"
                hasError={Boolean(errors.olderAdultName)}
                {...register('olderAdultName')}
              />
              {errors.olderAdultName && (
                <p role="alert" className="text-xs text-[var(--status-danger)]">
                  {errors.olderAdultName.message}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-tz">Household time zone</Label>
              <select
                id="onb-tz"
                {...register('timeZone')}
                className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="Asia/Kolkata">Asia/Kolkata (IST)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">America/New_York</option>
                <option value="Europe/London">Europe/London</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="onb-role">Your role</Label>
              <select
                id="onb-role"
                {...register('role')}
                className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="caregiver">Family Caregiver</option>
                <option value="older_adult">Older Adult</option>
              </select>
            </div>

            <Button type="submit" className="w-full">
              <span>Continue to workspace</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </form>
        </CardContent>
      </Card>
    </Container>
  );
}
