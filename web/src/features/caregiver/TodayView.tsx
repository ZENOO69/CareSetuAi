import * as React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  CalendarCheck2,
  ChevronRight,
  Clock,
  RefreshCw,
  UserCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { LastUpdatedBar } from '@/components/shared/LastUpdatedBar';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { TaskDetailModal } from '@/features/tasks/TaskDetailModal';
import { DEFAULT_HOUSEHOLD_ID, useTodayPlan } from '@/features/tasks/useTodayPlan';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import type { Task } from '@/types/domain';
import { formatLocalDate, formatTimeInZone, isTaskOverdue, sortTasksForToday } from '@/utils/date';

export function TodayView() {
  const { data, isLoading, isError, error, dataUpdatedAt, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { t, locale } = useI18n();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);

  const items = data?.items;
  const sortedTasks = React.useMemo(() => {
    if (!items) return [];
    return sortTasksForToday(items, demoClockIso);
  }, [items, demoClockIso]);

  const selectedTask: Task | null = React.useMemo(
    () => items?.find((task) => task.id === selectedTaskId) ?? null,
    [items, selectedTaskId],
  );

  const incomingCount = React.useMemo(() => {
    if (!data) return 0;
    return data.items.filter((task) => task.pending_handover?.recipient.id === data.viewer.id).length;
  }, [data]);

  const nextOpenTask = sortedTasks.find((task) => task.status === 'open') ?? null;

  return (
    <Container size="default" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">{t.today.eyebrow}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
            {data ? formatLocalDate(data.local_date, data.time_zone, locale) : t.today.fallbackTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.today.signedInAs}{' '}
            <strong className="text-[var(--text-primary)]">
              {data ? `${data.viewer.name} (${data.role.replace('_', ' ')})` : 'Caregiver'}
            </strong>
            {data ? ` · ${t.today.timeZone}: ${data.time_zone}` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button asChild variant={incomingCount > 0 ? 'warm' : 'outline'}>
            <Link to="/handovers">
              <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
              <span>
                {t.today.handoversBtn}
                {incomingCount > 0 ? ` (${incomingCount})` : ''}
              </span>
            </Link>
          </Button>
        </div>
      </div>

      <LastUpdatedBar
        dataUpdatedAt={dataUpdatedAt}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        timeZone={data?.time_zone}
      />

      {isLoading && (
        <div className="space-y-3" aria-label="Loading today's care tasks">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {isError && (
        <Card role="alert" className="border-[var(--status-danger)]">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              <span>{t.today.loadError}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-[var(--text-secondary)]">
              {error instanceof Error ? error.message : 'Network or server error occurred.'}
            </p>
            <Button variant="outline" onClick={() => void refetch()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>{t.today.retry}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {data && !isLoading && (
        <>
          {nextOpenTask && (
            <Card className="border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/45">
              <CardHeader className="pb-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--brand-primary)]">
                    {t.today.nextUp}
                  </span>
                  <StatusBadge task={nextOpenTask} nowIso={demoClockIso} />
                </div>
                <CardTitle className="text-xl">{nextOpenTask.title}</CardTitle>
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <Clock className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {t.today.duePrefix}{' '}
                      {formatTimeInZone(nextOpenTask.due_at, data.time_zone, locale)}
                    </span>
                  </span>
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <UserCheck className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {t.today.responsiblePrefix}: {nextOpenTask.owner.name}
                    </span>
                  </span>
                </div>
                <Button onClick={() => setSelectedTaskId(nextOpenTask.id)}>
                  <span>{t.today.manageTask}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </CardContent>
            </Card>
          )}

          {sortedTasks.length === 0 ? (
            <Card>
              <CardContent className="py-10 text-center">
                <CalendarCheck2
                  className="mx-auto h-10 w-10 text-[var(--text-muted)]"
                  aria-hidden="true"
                />
                <h2 className="mt-3 text-lg font-semibold">{t.today.emptyTitle}</h2>
                <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.today.emptyDesc}</p>
              </CardContent>
            </Card>
          ) : (
            <section aria-labelledby="today-tasks-heading" className="space-y-3">
              <h2 id="today-tasks-heading" className="text-lg font-semibold">
                {t.today.allTasksTitle} ({sortedTasks.length})
              </h2>
              <ul className="space-y-3">
                {sortedTasks.map((task) => {
                  const overdue = isTaskOverdue(task, demoClockIso);
                  return (
                    <li key={task.id}>
                      <Card
                        className={
                          overdue
                            ? 'border-[var(--status-danger)]'
                            : task.status === 'done'
                              ? 'bg-[var(--bg-surface-muted)]/60'
                              : undefined
                        }
                      >
                        <CardContent className="flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center">
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge task={task} nowIso={demoClockIso} />
                              <Badge variant="neutral" className="capitalize">
                                {task.kind}
                              </Badge>
                              <span className="text-xs text-[var(--text-muted)]">
                                v{task.version}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-[var(--text-primary)]">
                              {task.title}
                            </h3>
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
                              <span>
                                {t.today.whenLabel}:{' '}
                                <strong className="text-[var(--text-primary)]">
                                  {formatTimeInZone(task.due_at, data.time_zone, locale)}
                                </strong>
                              </span>
                              <span>
                                {t.today.responsiblePrefix}:{' '}
                                <strong className="text-[var(--text-primary)]">
                                  {task.owner.name}
                                </strong>
                              </span>
                              {task.completed_at && (
                                <span>
                                  {t.today.completedAt}{' '}
                                  {formatTimeInZone(task.completed_at, data.time_zone, locale)}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-2">
                            <Button variant="outline" onClick={() => setSelectedTaskId(task.id)}>
                              <span>
                                {task.status === 'open'
                                  ? t.today.openAndHandover
                                  : t.today.viewDetails}
                              </span>
                              <ChevronRight className="h-4 w-4" aria-hidden="true" />
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </>
      )}

      {data && (
        <TaskDetailModal
          task={selectedTask}
          viewer={data.viewer}
          viewerRole={data.role}
          timeZone={data.time_zone}
          nowIso={demoClockIso}
          householdId={data.household_id}
          onClose={() => setSelectedTaskId(null)}
        />
      )}
    </Container>
  );
}
