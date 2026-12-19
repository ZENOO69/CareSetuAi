import * as React from 'react';
import {
  AlertTriangle,
  BookHeart,
  ChevronRight,
  Clock,
  PhoneCall,
  RefreshCw,
  UserCheck,
  UserRoundCheck,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { LastUpdatedBar } from '@/components/shared/LastUpdatedBar';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useAuth } from '@/features/auth/useAuth';
import { HouseholdSetupCard } from '@/features/family/HouseholdSetupCard';
import { TaskDetailModal } from '@/features/tasks/TaskDetailModal';
import {
  DEFAULT_HOUSEHOLD_ID,
  useMembers,
  useSosAlerts,
  useTaskMutations,
  useTodayPlan,
  useWellnessEntries,
} from '@/features/tasks/useTodayPlan';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import type { Task } from '@/types/domain';
import { formatLocalDate, formatTimeInZone, isTaskOverdue, sortTasksForToday } from '@/utils/date';

export function DashboardPage() {
  const { data, isLoading, isError, error, dataUpdatedAt, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: wellnessEntries } = useWellnessEntries(DEFAULT_HOUSEHOLD_ID);
  const { data: sosAlerts } = useSosAlerts(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { triggerSos } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { account } = useAuth();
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

  const openTasks = sortedTasks.filter((task) => task.status === 'open');
  const completedTasks = sortedTasks.filter((task) => task.status === 'done');
  const overdueTasks = sortedTasks.filter((task) => isTaskOverdue(task, demoClockIso));
  const incomingHandovers = data
    ? data.items.filter((task) => task.pending_handover?.recipient.id === data.viewer.id)
    : [];
  const nextOpenTask = openTasks[0] ?? null;
  const latestWellness = wellnessEntries?.[0] ?? null;
  const latestSos = sosAlerts?.[0] ?? null;

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[var(--border-subtle)] pb-5">
        <div className="space-y-1">
          <p className="text-base font-extrabold tracking-tight text-[var(--brand-primary)] sm:text-lg">
            {t.brandName} · {data?.household_name ?? account?.organization_name ?? 'Care Home'}
          </p>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {t.nav.dashboard}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {data ? formatLocalDate(data.local_date, data.time_zone, locale) : t.today.fallbackTitle}{' '}
            ·{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {account?.full_name ?? data?.viewer.name ?? 'Caregiver'}
            </strong>
            {data?.elder_name ? ` · Caring for ${data.elder_name}` : ''}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button asChild variant="outline" size="lg" className="min-h-[48px] flex-1 sm:flex-none">
            <Link to="/my-day">
              <UserRoundCheck className="h-4 w-4" aria-hidden="true" />
              <span>{t.nav.myDay}</span>
            </Link>
          </Button>
          <Button
            variant="destructive"
            size="lg"
            className="min-h-[48px] flex-1 sm:flex-none"
            isLoading={triggerSos.isPending}
            loadingLabel="Sending SOS..."
            onClick={() =>
              void triggerSos.mutateAsync({
                reason: 'Urgent SOS alert from Elder Care AI Dashboard',
              })
            }
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>One-Tap SOS</span>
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
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-label="Loading care dashboard">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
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
              {error instanceof Error ? error.message : 'Unable to reach Elder Care AI server.'}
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
          <section
            aria-label="Care dashboard summary metrics"
            className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4"
          >
            <Card>
              <CardContent className="space-y-1 p-4 sm:p-5">
                <p className="text-xs font-medium text-[var(--text-muted)]">Open</p>
                <p className="text-2xl font-semibold tracking-tight">{openTasks.length}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {nextOpenTask
                    ? `Next ${formatTimeInZone(nextOpenTask.due_at, data.time_zone, locale)}`
                    : 'All tasks covered'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4 sm:p-5">
                <p className="text-xs font-medium text-[var(--text-muted)]">Due / Overdue</p>
                <p
                  className={`text-2xl font-semibold tracking-tight ${
                    overdueTasks.length > 0
                      ? 'text-[var(--status-danger)]'
                      : 'text-[var(--status-success)]'
                  }`}
                >
                  {overdueTasks.length}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {overdueTasks.length > 0 ? 'Needs attention' : 'On schedule'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4 sm:p-5">
                <p className="text-xs font-medium text-[var(--text-muted)]">Completed</p>
                <p className="text-2xl font-semibold tracking-tight text-[var(--status-success)]">
                  {completedTasks.length}/{sortedTasks.length}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">Logged today</p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4 sm:p-5">
                <p className="text-xs font-medium text-[var(--text-muted)]">Handovers</p>
                <p className="text-2xl font-semibold tracking-tight">{incomingHandovers.length}</p>
                <Link
                  to="/handovers"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                >
                  <span>Review</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
              {nextOpenTask && (
                <Card className="border-[var(--brand-primary)]/40 bg-[var(--brand-primary-soft)]/35">
                  <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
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
                          <span>{formatTimeInZone(nextOpenTask.due_at, data.time_zone, locale)}</span>
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <UserCheck className="h-4 w-4" aria-hidden="true" />
                          <span>{nextOpenTask.owner.name}</span>
                        </span>
                      </div>
                    </div>

                    <Button
                      size="lg"
                      className="min-h-[48px] w-full shrink-0 sm:w-auto"
                      onClick={() => setSelectedTaskId(nextOpenTask.id)}
                    >
                      <span>{t.today.manageTask}</span>
                      <ChevronRight className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </CardContent>
                </Card>
              )}

              <section aria-labelledby="dashboard-schedule-heading" className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h2 id="dashboard-schedule-heading" className="text-base font-semibold">
                    {t.today.allTasksTitle} ({sortedTasks.length})
                  </h2>
                  <Link
                    to="/schedule"
                    className="text-sm font-medium text-[var(--brand-primary)] hover:underline"
                  >
                    + Add schedule item
                  </Link>
                </div>

                <Card>
                  <CardContent className="p-0">
                    <ul className="divide-y divide-[var(--border-subtle)]">
                      {sortedTasks.map((task) => {
                        const overdue = isTaskOverdue(task, demoClockIso);
                        return (
                          <li
                            key={task.id}
                            className={`flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:px-6 ${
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
                              <p className="font-semibold text-[var(--text-primary)]">
                                {task.title}
                              </p>
                              <p className="text-sm text-[var(--text-secondary)]">
                                {formatTimeInZone(task.due_at, data.time_zone, locale)} ·{' '}
                                <span>{task.owner.name}</span>
                              </p>
                            </div>

                            <Button
                              variant="outline"
                              size="sm"
                              className="min-h-[44px] w-full shrink-0 sm:w-auto"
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
            </div>

            <div className="space-y-5 lg:col-span-4">
              <HouseholdSetupCard compact />

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookHeart className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>Wellness Diary</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {latestWellness ? (
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="info" className="capitalize">
                          {latestWellness.mood}
                        </Badge>
                        <span className="text-xs text-[var(--text-muted)]">
                          {latestWellness.author.name}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{latestWellness.note}</p>
                    </div>
                  ) : (
                    <p className="text-[var(--text-secondary)]">No diary notes logged yet.</p>
                  )}
                  <Link
                    to="/wellness"
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] hover:underline"
                  >
                    <span>Open diary &amp; live feed</span>
                    <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <PhoneCall className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                    <span>Safety &amp; Family</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  {latestSos ? (
                    <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                      <p className="font-medium text-[var(--text-primary)]">{latestSos.reason}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {latestSos.delivery_status} · {latestSos.recipients_summary}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[var(--text-secondary)]">
                      No SOS alerts triggered today. Emergency dispatch ready for{' '}
                      {(members ?? [])
                        .filter((m) => m.active && m.role === 'caregiver')
                        .map((m) => m.name)
                        .join(' & ') || 'active caregivers'}
                      .
                    </p>
                  )}
                  <div className="flex flex-wrap gap-3 text-xs font-semibold">
                    <Link to="/family" className="text-[var(--brand-primary)] hover:underline">
                      Family Circle
                    </Link>
                    <Link to="/history" className="text-[var(--brand-primary)] hover:underline">
                      Record Book
                    </Link>
                    <Link to="/database" className="text-[var(--brand-primary)] hover:underline">
                      Database Console
                    </Link>
                  </div>
                </CardContent>
              </Card>
            </div>
          </div>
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
