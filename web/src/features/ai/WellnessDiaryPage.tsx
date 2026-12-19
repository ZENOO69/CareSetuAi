import { zodResolver } from '@hookform/resolvers/zod';
import { BookHeart, Lock, Radio } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Label } from '@/components/ui/Label';
import {
  DEFAULT_HOUSEHOLD_ID,
  useTaskMutations,
  useTodayPlan,
  useWellnessEntries,
} from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import { formatTimeInZone, sortTasksForToday } from '@/utils/date';

const wellnessSchema = z.object({
  mood: z.enum(['calm', 'happy', 'tired', 'anxious', 'unwell']),
  note: z.string().min(2, 'Write a short wellness observation.'),
});

type WellnessValues = z.infer<typeof wellnessSchema>;

export function WellnessDiaryPage() {
  const { data: entries } = useWellnessEntries(DEFAULT_HOUSEHOLD_ID);
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { addWellness } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const demoClockIso = useUIStore((s) => s.demoClockIso);

  const upcomingTasks = plan
    ? sortTasksForToday(plan.items, demoClockIso).filter((t) => t.status === 'open')
    : [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<WellnessValues>({
    resolver: zodResolver(wellnessSchema),
    defaultValues: { mood: 'calm', note: '' },
  });

  const onSubmit = handleSubmit(async (values) => {
    await addWellness.mutateAsync(values);
    reset({ mood: 'calm', note: '' });
  });

  return (
    <Container size="wide" className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-primary)]">
          Encrypted Care Notes &amp; Live Reader
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Wellness Diary &amp; Live Feed
        </h1>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookHeart className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Log Wellness Note</span>
            </CardTitle>
            <CardDescription className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Encrypted at rest and SHA-256 hashed in the household record book.</span>
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="well-mood">Mood / Status</Label>
                <select
                  id="well-mood"
                  {...register('mood')}
                  className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                >
                  <option value="calm">Calm</option>
                  <option value="happy">Happy</option>
                  <option value="tired">Tired</option>
                  <option value="anxious">Anxious</option>
                  <option value="unwell">Unwell</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="well-note">Observation (meals, vitals, energy)</Label>
                <textarea
                  id="well-note"
                  rows={3}
                  placeholder="e.g. Drank warm water, BP 120/78, ready for evening walk."
                  {...register('note')}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)]"
                />
                {errors.note && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {errors.note.message}
                  </p>
                )}
              </div>

              <Button type="submit" isLoading={addWellness.isPending} loadingLabel="Encrypting...">
                Save diary entry
              </Button>
            </form>

            <div className="space-y-3 border-t border-[var(--border-subtle)] pt-4">
              <h2 className="text-sm font-semibold">Recent Diary Entries ({entries?.length ?? 0})</h2>
              <ul className="space-y-2.5">
                {(entries ?? []).map((entry) => (
                  <li
                    key={entry.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="primary" className="capitalize">
                        {entry.mood}
                      </Badge>
                      <span className="text-xs text-[var(--text-muted)]">
                        {entry.author.name} · {formatTimeInZone(entry.recorded_at, plan?.time_zone)}
                      </span>
                    </div>
                    <p className="mt-2 text-[var(--text-primary)]">{entry.note}</p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                      SHA-256: {entry.sha256_hash.slice(0, 16)}…
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Radio className="h-5 w-5 text-[var(--accent-warm)]" aria-hidden="true" />
              <span>Live Upcoming Events Feed</span>
            </CardTitle>
            <CardDescription>
              Real-time reader of upcoming care tasks and pending handovers for loved ones.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {upcomingTasks.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No upcoming open events remaining for today.
              </p>
            ) : (
              <ul className="space-y-3">
                {upcomingTasks.map((task) => (
                  <li
                    key={task.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3.5 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[var(--text-primary)]">{task.title}</span>
                      <Badge variant="info">{formatTimeInZone(task.due_at, plan?.time_zone)}</Badge>
                    </div>
                    <p className="mt-1 text-[var(--text-secondary)]">
                      Responsible: <strong>{task.owner.name}</strong>
                      {task.pending_handover
                        ? ` · Handover offered to ${task.pending_handover.recipient.name}`
                        : ''}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
