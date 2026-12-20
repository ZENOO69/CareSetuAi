import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  CalendarPlus,
  Calendar as CalendarIcon,
  Clock,
  Pencil,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserRound,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { TaskDetailModal } from '@/features/tasks/TaskDetailModal';
import {
  DEFAULT_HOUSEHOLD_ID,
  useMembers,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import type { Task } from '@/types/domain';
import { formatLocalDate, formatTimeInZone, sortTasksForToday } from '@/utils/date';

const createTaskSchema = z.object({
  title: z.string().min(2, 'Enter a clear task title.'),
  description: z.string().max(1000).optional(),
  kind: z.enum(['routine', 'household', 'appointment']),
  priority: z.enum(['low', 'medium', 'high', 'urgent']),
  scheduledDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Select a calendar date.'),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Select a valid time.'),
  owner_id: z.string().min(1, 'Select one responsible person.'),
  consumer_id: z.string().optional(),
});

type CreateTaskValues = z.infer<typeof createTaskSchema>;

export function SchedulePage() {
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { createTaskMutation, deleteTaskMutation } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const [audienceFilter, setAudienceFilter] = React.useState<'all' | 'caregiver' | 'older_adult'>('all');
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);

  const todayIstDate = plan?.local_date ?? demoClockIso.slice(0, 10);
  const activeMembers = React.useMemo(
    () => (members ?? []).filter((m) => m.active),
    [members],
  );
  const caregivers = activeMembers.filter((m) => m.role === 'caregiver');
  const elders = activeMembers.filter((m) => m.role === 'older_adult');
  const elderIds = React.useMemo(() => new Set(elders.map((e) => e.id)), [elders]);

  const tasks = React.useMemo(() => {
    const base = plan ? sortTasksForToday(plan.items, demoClockIso) : [];
    if (audienceFilter === 'caregiver') {
      return base.filter((t) => !elderIds.has(t.owner.id));
    }
    if (audienceFilter === 'older_adult') {
      return base.filter(
        (t) => elderIds.has(t.owner.id) || (t.consumer ? elderIds.has(t.consumer.id) : false),
      );
    }
    return base;
  }, [plan, demoClockIso, audienceFilter, elderIds]);

  const selectedTask: Task | null = React.useMemo(
    () => plan?.items.find((t) => t.id === selectedTaskId) ?? null,
    [plan?.items, selectedTaskId],
  );

  const upcomingCount = tasks.filter((t) => t.due_at.slice(0, 10) > todayIstDate).length;

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    getValues,
    formState: { errors },
  } = useForm<CreateTaskValues>({
    resolver: zodResolver(createTaskSchema),
    defaultValues: {
      title: '',
      description: '',
      kind: 'routine',
      priority: 'medium',
      scheduledDate: todayIstDate,
      time: '19:30',
      owner_id: plan?.viewer.id ?? activeMembers[0]?.id ?? 'mem-1',
      consumer_id: elders[0]?.id ?? '',
    },
  });

  React.useEffect(() => {
    if (plan?.local_date) {
      setValue('scheduledDate', plan.local_date);
    }
  }, [plan?.local_date, setValue]);

  React.useEffect(() => {
    const currentOwner = getValues('owner_id');
    if (activeMembers.length > 0 && !activeMembers.some((m) => m.id === currentOwner)) {
      const preferred = plan?.viewer.id ?? activeMembers[0]?.id;
      if (preferred) {
        setValue('owner_id', preferred);
      }
    }
    const currentConsumer = getValues('consumer_id');
    if (elders.length > 0 && !elders.some((e) => e.id === currentConsumer)) {
      setValue('consumer_id', elders[0]?.id ?? '');
    }
  }, [activeMembers, elders, getValues, plan?.viewer.id, setValue]);

  const onSubmit = handleSubmit(async (values) => {
    const resolvedConsumer =
      values.consumer_id?.trim() || (elderIds.has(values.owner_id) ? values.owner_id : elders[0]?.id) || null;
    await createTaskMutation.mutateAsync({
      title: values.title.trim(),
      description: values.description?.trim() || null,
      kind: values.kind,
      priority: values.priority,
      due_at: `${values.scheduledDate}T${values.time}:00+05:30`,
      owner_id: values.owner_id,
      consumer_id: resolvedConsumer,
    });
    reset({
      title: '',
      description: '',
      kind: values.kind,
      priority: values.priority,
      scheduledDate: values.scheduledDate,
      time: values.time,
      owner_id: values.owner_id,
      consumer_id: values.consumer_id,
    });
  });

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">
            Mumbai IST Calendar &amp; Routines
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">Schedule</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manually create events or care tasks for today or future dates, clearly separated by Caregiver vs Older Adult ownership.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1">
          {(
            [
              { id: 'all', label: 'All Schedules' },
              { id: 'caregiver', label: 'Caregiver Duties' },
              { id: 'older_adult', label: `${plan?.elder_name ?? 'Adult'} Personal` },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setAudienceFilter(tab.id)}
              className={`cursor-pointer rounded-[var(--radius-sm)] px-3 py-1.5 text-xs font-semibold transition-colors ${
                audienceFilter === tab.id
                  ? 'bg-[var(--brand-primary)] text-white'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarPlus className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Schedule Upcoming Task or Event</span>
            </CardTitle>
            <CardDescription>
              Today (Mumbai IST): {formatLocalDate(todayIstDate, plan?.time_zone ?? 'Asia/Kolkata')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="sched-title">Task or event title</Label>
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

              <div className="space-y-1.5">
                <Label htmlFor="sched-description">Description / Care Notes</Label>
                <Input
                  id="sched-description"
                  placeholder="Optional instructions (e.g. Take with warm water after walk)"
                  {...register('description')}
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="sched-date">Event date</Label>
                  <Input
                    id="sched-date"
                    type="date"
                    min={todayIstDate}
                    hasError={Boolean(errors.scheduledDate)}
                    {...register('scheduledDate')}
                  />
                  {errors.scheduledDate && (
                    <p role="alert" className="text-xs text-[var(--status-danger)]">
                      {errors.scheduledDate.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sched-time">Due time (IST)</Label>
                  <Input id="sched-time" type="time" {...register('time')} />
                </div>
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
                  <Label htmlFor="sched-priority">Priority</Label>
                  <select
                    id="sched-priority"
                    {...register('priority')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                    <option value="urgent">Urgent</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="sched-owner">Assign to</Label>
                  <select
                    id="sched-owner"
                    {...register('owner_id')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <optgroup label="Caregivers">
                      {(caregivers.length > 0
                        ? caregivers
                        : [
                            { id: 'mem-1', name: 'Prajwalit' },
                            { id: 'mem-2', name: 'Roshan' },
                          ]
                      ).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (Caregiver)
                        </option>
                      ))}
                    </optgroup>
                    {elders.length > 0 && (
                      <optgroup label="Older Adult Personal Reminder">
                        {elders.map((e) => (
                          <option key={e.id} value={e.id}>
                            {e.name} (Adult Personal)
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                </div>
              </div>

              {elders.length > 0 && (
                <div className="space-y-1.5">
                  <Label htmlFor="sched-consumer">Linked Consumer / Elderly Member</Label>
                  <select
                    id="sched-consumer"
                    {...register('consumer_id')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    {elders.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.name} (Synced to Consumer Dashboard)
                      </option>
                    ))}
                  </select>
                </div>
              )}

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
            <CardTitle className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-2">
                <CalendarIcon className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Household Calendar Timeline ({tasks.length})</span>
              </span>
              {upcomingCount > 0 && (
                <Badge variant="primary">{upcomingCount} upcoming</Badge>
              )}
            </CardTitle>
            <CardDescription>
              Real-time India (IST) chronological timeline across Today &amp; Upcoming dates. Public web consumers cannot view this data.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {tasks.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
                No tasks in this view yet. Add a custom task or upcoming appointment on the left.
              </p>
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {tasks.map((task) => {
                  const isAdultPersonal = elderIds.has(task.owner.id);
                  const datePart = task.due_at.slice(0, 10);
                  const isFutureDate = datePart > todayIstDate;
                  const priorityVariant =
                    task.priority === 'urgent'
                      ? 'danger'
                      : task.priority === 'high'
                        ? 'warning'
                        : 'neutral';
                  return (
                    <li key={task.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <StatusBadge task={task} nowIso={demoClockIso} />
                          <Badge variant="neutral" className="capitalize">
                            {task.kind}
                          </Badge>
                          <Badge variant={priorityVariant} className="capitalize">
                            {task.priority ?? 'medium'}
                          </Badge>
                          <Badge variant={isAdultPersonal ? 'info' : 'primary'}>
                            {isAdultPersonal ? (
                              <UserRound className="h-3 w-3" aria-hidden="true" />
                            ) : (
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                            )}
                            <span>{isAdultPersonal ? 'Adult Personal' : 'Caregiver Task'}</span>
                          </Badge>
                          {isFutureDate && <Badge variant="warning">Upcoming · {datePart}</Badge>}
                        </div>
                        <p className="font-semibold text-[var(--text-primary)]">{task.title}</p>
                        {task.description && (
                          <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>
                        )}
                        <p className="flex flex-wrap items-center gap-3 text-sm text-[var(--text-secondary)]">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                            {formatLocalDate(datePart, plan?.time_zone ?? 'Asia/Kolkata')} ·{' '}
                            {formatTimeInZone(task.due_at, plan?.time_zone)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <UserCheck className="h-3.5 w-3.5" aria-hidden="true" />
                            {task.owner.name}
                            {task.consumer && task.consumer.id !== task.owner.id
                              ? ` → ${task.consumer.name}`
                              : ''}
                          </span>
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          aria-label={`Edit or manage ${task.title}`}
                          onClick={() => setSelectedTaskId(task.id)}
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          aria-label={`Delete ${task.title}`}
                          disabled={deleteTaskMutation.isPending}
                          onClick={() => void deleteTaskMutation.mutate(task.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-[var(--status-danger)]" aria-hidden="true" />
                        </Button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {plan && (
        <TaskDetailModal
          task={selectedTask}
          viewer={plan.viewer}
          viewerRole={plan.role}
          timeZone={plan.time_zone}
          nowIso={demoClockIso}
          householdId={plan.household_id}
          onClose={() => setSelectedTaskId(null)}
        />
      )}
    </Container>
  );
}
