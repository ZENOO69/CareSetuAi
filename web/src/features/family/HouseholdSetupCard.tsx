import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Lock, MapPin, Sparkles } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  DEFAULT_HOUSEHOLD_ID,
  useMembers,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';

const setupSchema = z.object({
  household_name: z.string().min(2, 'Enter a household or care home name.'),
  elder_name: z.string().min(2, 'Enter your older adult name or relation (e.g. Dadaji).'),
  primary_caregiver_name: z.string().min(2, 'Enter primary caregiver name.'),
  secondary_caregiver_name: z.string().optional(),
  address_label: z.string().optional(),
  caretaker_passcode: z
    .string()
    .optional()
    .refine((v) => !v || v.trim().length >= 4, 'Caretaker passcode must be at least 4 characters.'),
  clear_sample_tasks: z.boolean(),
});

type SetupFormValues = z.infer<typeof setupSchema>;

export function HouseholdSetupCard({ compact = false }: { compact?: boolean }) {
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { updateSetup } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);

  const caregivers = (members ?? []).filter((m) => m.role === 'caregiver' && m.active);
  const defaultPrimary = caregivers[0]?.name ?? 'Prajwalit';
  const defaultSecondary = caregivers[1]?.name ?? 'Roshan';

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SetupFormValues>({
    resolver: zodResolver(setupSchema),
    defaultValues: {
      household_name: plan?.household_name ?? 'Prajwalit & Roshan Home',
      elder_name: plan?.elder_name ?? 'Family Elder',
      primary_caregiver_name: defaultPrimary,
      secondary_caregiver_name: defaultSecondary,
      address_label: '',
      caretaker_passcode: '',
      clear_sample_tasks: false,
    },
  });

  React.useEffect(() => {
    if (!plan) return;
    reset({
      household_name: plan.household_name,
      elder_name: plan.elder_name,
      primary_caregiver_name: defaultPrimary,
      secondary_caregiver_name: defaultSecondary,
      address_label: '',
      caretaker_passcode: '',
      clear_sample_tasks: false,
    });
  }, [plan, defaultPrimary, defaultSecondary, reset]);

  const onSubmit = handleSubmit(async (values) => {
    await updateSetup.mutateAsync({
      household_name: values.household_name.trim(),
      elder_name: values.elder_name.trim(),
      primary_caregiver_name: values.primary_caregiver_name.trim(),
      secondary_caregiver_name: values.secondary_caregiver_name?.trim() || null,
      address_label: values.address_label?.trim() || undefined,
      caretaker_passcode: values.caretaker_passcode?.trim() || undefined,
      clear_sample_tasks: values.clear_sample_tasks,
    });
  });

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <Sparkles className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Personalize Care Home &amp; Security</span>
        </CardTitle>
        <CardDescription>
          Enter your older adult&apos;s name (e.g. Dadaji), caregivers, home address, and Caretaker Password.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={onSubmit} className="space-y-3" noValidate>
          <div className={compact ? 'space-y-3' : 'grid grid-cols-1 gap-3 sm:grid-cols-2'}>
            <div className="space-y-1">
              <Label htmlFor={`setup-elder-${compact ? 'c' : 'f'}`}>
                Elder name / greeting (e.g. Dadaji)
              </Label>
              <Input
                id={`setup-elder-${compact ? 'c' : 'f'}`}
                placeholder="Dadaji"
                hasError={Boolean(errors.elder_name)}
                {...register('elder_name')}
              />
              {errors.elder_name && (
                <p role="alert" className="text-xs text-[var(--status-danger)]">
                  {errors.elder_name.message}
                </p>
              )}
            </div>

            <div className="space-y-1">
              <Label htmlFor={`setup-home-${compact ? 'c' : 'f'}`}>Household name</Label>
              <Input
                id={`setup-home-${compact ? 'c' : 'f'}`}
                placeholder="Dadaji Care Home"
                hasError={Boolean(errors.household_name)}
                {...register('household_name')}
              />
              {errors.household_name && (
                <p role="alert" className="text-xs text-[var(--status-danger)]">
                  {errors.household_name.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`setup-c1-${compact ? 'c' : 'f'}`}>Caregiver 1</Label>
              <Input
                id={`setup-c1-${compact ? 'c' : 'f'}`}
                placeholder="Prajwalit"
                hasError={Boolean(errors.primary_caregiver_name)}
                {...register('primary_caregiver_name')}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`setup-c2-${compact ? 'c' : 'f'}`}>Caregiver 2</Label>
              <Input
                id={`setup-c2-${compact ? 'c' : 'f'}`}
                placeholder="Roshan"
                {...register('secondary_caregiver_name')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor={`setup-addr-${compact ? 'c' : 'f'}`} className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Emergency Address</span>
              </Label>
              <Input
                id={`setup-addr-${compact ? 'c' : 'f'}`}
                placeholder="Flat 402, Dadar, Mumbai"
                {...register('address_label')}
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor={`setup-pw-${compact ? 'c' : 'f'}`} className="inline-flex items-center gap-1">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Caretaker Unlock Password</span>
              </Label>
              <Input
                id={`setup-pw-${compact ? 'c' : 'f'}`}
                type="password"
                placeholder="Optional (default: care2026)"
                hasError={Boolean(errors.caretaker_passcode)}
                {...register('caretaker_passcode')}
              />
              {errors.caretaker_passcode && (
                <p role="alert" className="text-xs text-[var(--status-danger)]">
                  {errors.caretaker_passcode.message}
                </p>
              )}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 text-xs text-[var(--text-secondary)]">
            <input
              type="checkbox"
              {...register('clear_sample_tasks')}
              className="h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>Clear starter sample tasks so I can add only my own schedule</span>
          </label>

          <Button
            type="submit"
            size="md"
            className="min-h-[44px] w-full"
            isLoading={updateSetup.isPending}
            loadingLabel="Updating household..."
          >
            <span>Apply Setup Across App</span>
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
