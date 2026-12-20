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
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-[var(--brand-primary)]">
            {t.today.eyebrow}
            {data?.household_name ? ` · ${data.household_name}` : ''}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">
            {data ? formatLocalDate(data.local_date, data.time_zone, locale) : t.today.fallbackTitle}
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            {t.today.signedInAs}{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {data ? `${data.viewer.name} (${data.role.replace('_', ' ')})` : 'Caregiver'}
            </strong>
            {data?.elder_name ? ` · Caring for ${data.elder_name}` : ''}
            {data ? ` · ${data.time_zone}` : ''}
          </p>
        </div>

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

      <LastUpdatedBar
        dataUpdatedAt={dataUpdatedAt}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        timeZone={data?.time_zone}
      />

      {isLoading && (
        <div className="space-y-3" aria-label="Loading today's care tasks">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-40 w-full" />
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
            <Card className="border-[var(--brand-primary)]/40 bg-[var(--brand-primary-soft)]/35">
              <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5 sm:p-6">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[var(--brand-primary)]">
                      {t.today.nextUp}
                    </span>
                    <StatusBadge task={nextOpenTask} nowIso={demoClockIso} />
                  </div>
                  <h2 className="text-lg font-semibold text-[var(--text-primary)]">
                    {nextOpenTask.title}
                  </h2>
                  <div className="flex flex-wrap items-center gap-4 text-sm text-[var(--text-secondary)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {t.today.duePrefix}{' '}
                        {formatTimeInZone(nextOpenTask.due_at, data.time_zone, locale)}
                      </span>
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <UserCheck className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {t.today.responsiblePrefix}: {nextOpenTask.owner.name}
                      </span>
                    </span>
                  </div>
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
              <h2 id="today-tasks-heading" className="text-base font-semibold">
                {t.today.allTasksTitle} ({sortedTasks.length})
              </h2>
              <Card>
                <CardContent className="p-0">
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {sortedTasks.map((task) => {
                      const overdue = isTaskOverdue(task, demoClockIso);
                      return (
                        <li
                          key={task.id}
                          className={`flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center sm:px-6 ${
                            overdue ? 'bg-[var(--status-danger-soft)]/35' : ''
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge task={task} nowIso={demoClockIso} />
                              <span className="text-xs capitalize text-[var(--text-muted)]">
                                {task.kind} · v{task.version}
                              </span>
                            </div>
                            <h3 className="text-base font-semibold text-[var(--text-primary)]">
                              {task.title}
                            </h3>
                            {task.description && (
                              <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>
                            )}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-secondary)]">
                              <span>
                                {t.today.whenLabel}:{' '}
                                <strong className="font-medium text-[var(--text-primary)]">
                                  {task.due_at.slice(0, 10)} · {formatTimeInZone(task.due_at, data.time_zone, locale)}
                                </strong>
                              </span>
                              <span>
                                {t.today.responsiblePrefix}:{' '}
                                <strong className="font-medium text-[var(--text-primary)]">
                                  {task.owner.name}
                                  {task.consumer && task.consumer.id !== task.owner.id
                                    ? ` → ${task.consumer.name}`
                                    : ''}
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

                          <Button
                            variant="outline"
                            className="shrink-0"
                            onClick={() => setSelectedTaskId(task.id)}
                          >
                            <span>
                              {task.status === 'open'
                                ? t.today.openAndHandover
                                : t.today.viewDetails}
                            </span>
                            <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </Button>
                        </li>
                      );
                    })}
                  </ul>
                </CardContent>
              </Card>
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
