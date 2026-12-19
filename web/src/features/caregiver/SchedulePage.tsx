import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarPlus, Calendar as CalendarIcon, Clock, UserCheck } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  DEFAULT_HOUSEHOLD_ID,
  useMembers,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import { formatLocalDate, formatTimeInZone, sortTasksForToday } from '@/utils/date';

const createTaskSchema = z.object({
  title: z.string().min(2, 'Enter a clear task title.'),
  kind: z.enum(['routine', 'household', 'appointment']),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Select a valid time.'),
  owner_id: z.string().min(1, 'Select one responsible caregiver.'),
});

type CreateTaskValues = z.infer<typeof createTaskSchema>;

export function SchedulePage() {
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { createTaskMutation } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const demoClockIso = useUIStore((s) => s.demoClockIso);

  const caregivers = (members ?? []).filter((m) => m.role === 'caregiver' && m.active);
  const tasks = plan ? sortTasksForToday(plan.items, demoClockIso) : [];

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateTaskValues>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      kind: 'routine',
      time: '19:30',
      owner_id: 'mem-1',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    const localDate = plan?.local_date ?? '2027-01-10';
    await createTaskMutation.mutateAsync({
      title: values.title.trim(),
      kind: values.kind,
      due_at: `${localDate}T${values.time}:00+05:30`,
      owner_id: values.owner_id,
    });
    reset({ title: '', kind: values.kind, time: values.time, owner_id: values.owner_id });
  });

  return (
    <Container size="wide" className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-primary)]">Calendar &amp; Routines</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Schedule</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Add routines, appointments, or household tasks and assign exactly one responsible
          caregiver.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Schedule a task</span>
            </CardTitle>
            <CardDescription>
              Date: {plan ? formatLocalDate(plan.local_date, plan.time_zone) : 'Today'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sched-title">Task title</Label>
                <Input
                  id="sched-title"
                  placeholder="e.g. Evening blood pressure check"
                  hasError={Boolean(errors.title)}
                  {...register('title')}
                />
                {errors.title && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {errors.title.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-kind">Category</Label>
                  <select
                    id="sched-kind"
                    {...register('kind')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <option value="routine">Routine</option>
                    <option value="household">Household</option>
                    <option value="appointment">Appointment</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sched-time">Due time</Label>
                  <Input id="sched-time" type="time" {...register('time')} />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="sched-owner">Responsible caregiver</Label>
                <select
                  id="sched-owner"
                  {...register('owner_id')}
                  className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                >
                  {(caregivers.length > 0
                    ? caregivers
                    : [
                        { id: 'mem-1', name: 'Prajwalit' },
                        { id: 'mem-2', name: 'Roshan' },
                      ]
                  ).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <Button
                type="submit"
                className="w-full"
                isLoading={createTaskMutation.isPending}
                loadingLabel="Scheduling..."
              >
                <CalendarPlus className="h-4 w-4" aria-hidden="true" />
                <span>Add to schedule</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Household Calendar Timeline ({tasks.length})</span>
            </CardTitle>
            <CardDescription>
              Live chronological schedule in {plan?.time_zone ?? 'Asia/Kolkata'}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="divide-y divide-[var(--border-subtle)]">
              {tasks.map((task) => (
                <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge task={task} nowIso={demoClockIso} />
                      <Badge variant="neutral" className="capitalize">
                        {task.kind}
                      </Badge>
                    </div>
                    <p className="font-semibold text-[var(--text-primary)]">{task.title}</p>
                    <p className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-secondary)]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                        {formatTimeInZone(task.due_at, plan?.time_zone)}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        {task.owner.name}
                      </span>
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
