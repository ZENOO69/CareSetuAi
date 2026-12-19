import * as React from 'react';
import {
  AlertTriangle,
  ArrowRightLeft,
  BookHeart,
  Calendar,
  CalendarCheck2,
  CheckCircle2,
  ChevronRight,
  Clock,
  Database,
  Lock,
  PhoneCall,
  RefreshCw,
  ShieldCheck,
  UserCheck,
  UserRoundCheck,
  Users,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { LastUpdatedBar } from '@/components/shared/LastUpdatedBar';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { useAuth } from '@/features/auth/useAuth';
import { TaskDetailModal } from '@/features/tasks/TaskDetailModal';
import {
  DEFAULT_HOUSEHOLD_ID,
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

  const quickModules = [
    { to: '/today', label: t.nav.today, icon: CalendarCheck2 },
    { to: '/schedule', label: t.nav.schedule, icon: Calendar },
    { to: '/handovers', label: t.nav.handovers, icon: ArrowRightLeft },
    { to: '/my-day', label: t.nav.myDay, icon: UserRoundCheck },
    { to: '/wellness', label: t.nav.wellness, icon: BookHeart },
    { to: '/family', label: t.nav.family, icon: Users },
    { to: '/history', label: t.nav.recordBook, icon: Lock },
    { to: '/database', label: 'Database & Firebase', icon: Database },
  ];

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="primary">
              <span>{t.brandName}</span>
            </Badge>
            {account && (
              <Badge variant="success">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{account.organization_name}</span>
              </Badge>
            )}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)] sm:text-3xl">
            {t.nav.dashboard} ·{' '}
            {data ? formatLocalDate(data.local_date, data.time_zone, locale) : t.today.fallbackTitle}
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            {t.today.signedInAs}{' '}
            <strong className="text-[var(--text-primary)]">
              {account
                ? `${account.full_name} (${account.role.replace('_', ' ')})`
                : data
                  ? `${data.viewer.name} (${data.role.replace('_', ' ')})`
                  : 'Caregiver'}
            </strong>
            {data ? ` · ${t.today.timeZone}: ${data.time_zone}` : ''}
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
                reason: 'Urgent SOS alert from CareSetu AI Dashboard',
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
              {error instanceof Error ? error.message : 'Unable to reach CareSetu server.'}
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
              <CardContent className="space-y-1 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Open Tasks
                </p>
                <p className="text-2xl font-bold text-[var(--text-primary)]">{openTasks.length}</p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {nextOpenTask
                    ? `Next at ${formatTimeInZone(nextOpenTask.due_at, data.time_zone, locale)}`
                    : 'All tasks covered'}
                </p>
              </CardContent>
            </Card>

            <Card className={overdueTasks.length > 0 ? 'border-[var(--status-danger)]' : undefined}>
              <CardContent className="space-y-1 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Due / Overdue
                </p>
                <p
                  className={`text-2xl font-bold ${
                    overdueTasks.length > 0
                      ? 'text-[var(--status-danger)]'
                      : 'text-[var(--status-success)]'
                  }`}
                >
                  {overdueTasks.length}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">
                  {overdueTasks.length > 0 ? 'Needs immediate check-in' : 'Schedule on track'}
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="space-y-1 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Completed Today
                </p>
                <p className="text-2xl font-bold text-[var(--status-success)]">
                  {completedTasks.length}/{sortedTasks.length}
                </p>
                <p className="text-xs text-[var(--text-secondary)]">Verified care completion</p>
              </CardContent>
            </Card>

            <Card
              className={
                incomingHandovers.length > 0 ? 'border-[var(--accent-warm)]' : undefined
              }
            >
              <CardContent className="space-y-1 p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Handovers Pending
                </p>
                <p className="text-2xl font-bold text-[var(--text-primary)]">
                  {incomingHandovers.length}
                </p>
                <Link
                  to="/handovers"
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-primary)] underline-offset-4 hover:underline"
                >
                  <span>Review handovers</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </CardContent>
            </Card>
          </section>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-8">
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
                    <Button
                      size="lg"
                      className="min-h-[48px] w-full sm:w-auto"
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
                  <h2 id="dashboard-schedule-heading" className="text-lg font-semibold">
                    {t.today.allTasksTitle} ({sortedTasks.length})
                  </h2>
                  <Link
                    to="/schedule"
                    className="text-sm font-semibold text-[var(--brand-primary)] underline-offset-4 hover:underline"
                  >
                    + {t.nav.schedule}
                  </Link>
                </div>

                {sortedTasks.length === 0 ? (
                  <Card>
                    <CardContent className="py-8 text-center">
                      <CheckCircle2
                        className="mx-auto h-9 w-9 text-[var(--status-success)]"
                        aria-hidden="true"
                      />
                      <p className="mt-2 font-semibold">{t.today.emptyTitle}</p>
                      <p className="text-sm text-[var(--text-secondary)]">{t.today.emptyDesc}</p>
                    </CardContent>
                  </Card>
                ) : (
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
                            <CardContent className="flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
                              <div className="space-y-1">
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
                                <p className="text-sm text-[var(--text-secondary)]">
                                  {t.today.whenLabel}:{' '}
                                  <strong>
                                    {formatTimeInZone(task.due_at, data.time_zone, locale)}
                                  </strong>{' '}
                                  · {t.today.responsiblePrefix}: <strong>{task.owner.name}</strong>
                                </p>
                              </div>

                              <Button
                                variant="outline"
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
                            </CardContent>
                          </Card>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </div>

            <div className="space-y-5 lg:col-span-4">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-base">Workspace Shortcuts</CardTitle>
                  <CardDescription>
                    Designed for desktop browsers and handheld phones
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-2">
                  {quickModules.map((mod) => {
                    const Icon = mod.icon;
                    return (
                      <Button
                        key={mod.to}
                        asChild
                        variant="outline"
                        className="h-auto min-h-[48px] justify-start px-3 py-2.5 text-left text-xs font-semibold"
                      >
                        <Link to={mod.to}>
                          <Icon className="h-4 w-4 shrink-0 text-[var(--brand-primary)]" aria-hidden="true" />
                          <span className="truncate">{mod.label}</span>
                        </Link>
                      </Button>
                    );
                  })}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <BookHeart className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>Latest Wellness Diary</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {latestWellness ? (
                    <>
                      <div className="flex items-center justify-between gap-2">
                        <Badge variant="info" className="capitalize">
                          {latestWellness.mood}
                        </Badge>
                        <span className="text-xs text-[var(--text-muted)]">
                          {latestWellness.author.name}
                        </span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{latestWellness.note}</p>
                    </>
                  ) : (
                    <p className="text-[var(--text-secondary)]">No diary notes logged yet.</p>
                  )}
                  <Button asChild size="sm" variant="outline" className="mt-1 w-full">
                    <Link to="/wellness">Open Wellness Diary</Link>
                  </Button>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <PhoneCall className="h-4 w-4 text-[var(--status-danger)]" aria-hidden="true" />
                    <span>Recent SOS &amp; Safety</span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-2 text-sm">
                  {latestSos ? (
                    <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                      <p className="font-semibold text-[var(--text-primary)]">{latestSos.reason}</p>
                      <p className="text-xs text-[var(--text-secondary)]">
                        {latestSos.delivery_status} · {latestSos.recipients_summary}
                      </p>
                    </div>
                  ) : (
                    <p className="text-[var(--text-secondary)]">
                      No emergency SOS dispatches triggered today.
                    </p>
                  )}
                  <Button asChild size="sm" variant="outline" className="w-full">
                    <Link to="/family">Manage Family &amp; SOS</Link>
                  </Button>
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
