import { CheckCircle2, Clock, RefreshCw, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { DEFAULT_HOUSEHOLD_ID, useTodayPlan } from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import type { Task } from '@/types/domain';
import { formatLocalDate, formatTimeInZone, isTaskOverdue, sortTasksForToday } from '@/utils/date';

function ElderStatusLabel({ task, nowIso }: { task: Task; nowIso: string }) {
  if (task.status === 'done') {
    return (
      <Badge variant="success" className="px-3.5 py-1.5 text-sm">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        <span>Completed</span>
      </Badge>
    );
  }
  if (isTaskOverdue(task, nowIso)) {
    return (
      <Badge variant="danger" className="px-3.5 py-1.5 text-sm">
        <Clock className="h-4 w-4" aria-hidden="true" />
        <span>Due now</span>
      </Badge>
    );
  }
  return (
    <Badge variant="primary" className="px-3.5 py-1.5 text-sm">
      <Clock className="h-4 w-4" aria-hidden="true" />
      <span>Upcoming</span>
    </Badge>
  );
}

/**
 * Older-adult friendly My Day view.
 * Intentionally omits all caregiver handover/edit/admin controls,
 * uses 18-20px scalable body text, >=48px primary controls, and clear text status labels.
 */
export function MyDayView() {
  const { data, isLoading, isError, error, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const elderLargeText = useUIStore((s) => s.elderLargeText);
  const setElderLargeText = useUIStore((s) => s.setElderLargeText);

  const sortedTasks = data ? sortTasksForToday(data.items, demoClockIso) : [];
  const openTasks = sortedTasks.filter((t) => t.status === 'open');
  const nowTask = openTasks[0] ?? null;
  const nextTask = openTasks[1] ?? null;

  return (
    <Container
      size="narrow"
      className={`space-y-6 ${elderLargeText ? 'elder-view-scale-large' : 'elder-view-scale'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-base font-bold text-[var(--brand-primary)]">My Day</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
            {data ? `Hello, ${data.viewer.name === 'Meera' ? 'Meera' : 'Meera'}` : 'Your Daily Schedule'}
          </h1>
          <p className="mt-1 text-base text-[var(--text-secondary)]">
            {data ? formatLocalDate(data.local_date, data.time_zone) : 'Today'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="elder"
            onClick={() => setElderLargeText(!elderLargeText)}
            aria-pressed={elderLargeText}
          >
            <span>{elderLargeText ? 'Standard text (19px)' : 'Larger text (20px)'}</span>
          </Button>
          <Button
            variant="default"
            size="elder"
            onClick={() => void refetch()}
            isLoading={isFetching}
            loadingLabel="Updating..."
          >
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
            <span>Update schedule</span>
          </Button>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-4">
          <Skeleton className="h-40 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {isError && (
        <Card role="alert" className="border-[var(--status-danger)]">
          <CardHeader>
            <CardTitle className="text-xl text-[var(--status-danger)]">
              Could not load your schedule
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>{error instanceof Error ? error.message : 'Please check your internet connection.'}</p>
            <Button size="elder" onClick={() => void refetch()}>
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>Try again</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {data && !isLoading && (
        <>
          <section aria-labelledby="now-heading" className="space-y-3">
            <h2 id="now-heading" className="text-xl font-bold text-[var(--text-primary)]">
              Now
            </h2>
            {nowTask ? (
              <Card className="border-2 border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ElderStatusLabel task={nowTask} nowIso={demoClockIso} />
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatTimeInZone(nowTask.due_at, data.time_zone)}
                    </span>
                  </div>
                  <CardTitle className="mt-2 text-2xl font-bold">{nowTask.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <UserCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>Helping you: {nowTask.owner.name}</span>
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-6">
                  <p className="font-semibold">All of today&apos;s care tasks are complete.</p>
                </CardContent>
              </Card>
            )}
          </section>

          {nextTask && (
            <section aria-labelledby="next-heading" className="space-y-3">
              <h2 id="next-heading" className="text-xl font-bold text-[var(--text-primary)]">
                Next
              </h2>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ElderStatusLabel task={nextTask} nowIso={demoClockIso} />
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatTimeInZone(nextTask.due_at, data.time_zone)}
                    </span>
                  </div>
                  <CardTitle className="mt-2 text-xl font-bold">{nextTask.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <UserCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>Helping you: {nextTask.owner.name}</span>
                  </p>
                </CardContent>
              </Card>
            </section>
          )}

          <section aria-labelledby="day-schedule-heading" className="space-y-3">
            <h2 id="day-schedule-heading" className="text-xl font-bold text-[var(--text-primary)]">
              Today&apos;s full schedule
            </h2>
            <ul className="space-y-3">
              {sortedTasks.map((task) => (
                <li key={task.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <p className="font-bold text-[var(--text-primary)]">{task.title}</p>
                        <p className="text-[var(--text-secondary)]">
                          Time: <strong>{formatTimeInZone(task.due_at, data.time_zone)}</strong> ·
                          With: <strong>{task.owner.name}</strong>
                        </p>
                      </div>
                      <ElderStatusLabel task={task} nowIso={demoClockIso} />
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </Container>
  );
}
