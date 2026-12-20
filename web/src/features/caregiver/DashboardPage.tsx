import * as React from 'react';
import {
  AlertTriangle,
  BookHeart,
  CalendarPlus,
  ChevronRight,
  Clock,
  PhoneCall,
  RefreshCw,
  Siren,
  Sparkles,
  UserCheck,
  UserRoundCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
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
import { playTestEmergencySound, unlockEmergencyAudio } from '@/features/safety/useEmergencyAudio';
import { TaskDetailModal } from '@/features/tasks/TaskDetailModal';
import {
  DEFAULT_HOUSEHOLD_ID,
  useEmergencyMutations,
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

type DashboardTab = 'overview' | 'safety' | 'personalize';

export function DashboardPage() {
  const { data, isLoading, isError, error, dataUpdatedAt, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: wellnessEntries } = useWellnessEntries(DEFAULT_HOUSEHOLD_ID);
  const { data: sosAlerts } = useSosAlerts(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { triggerSos } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { triggerEmergencyMut } = useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);
  const { account } = useAuth();
  const { t, locale, language } = useI18n();
  const shouldReduceMotion = useReducedMotion();

  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const soundEnabled = useUIStore((s) => s.soundEnabled);
  const soundBlockedReason = useUIStore((s) => s.soundBlockedReason);
  const addToast = useUIStore((s) => s.addToast);

  const [selectedTaskId, setSelectedTaskId] = React.useState<string | null>(null);
  const [activeTab, setActiveTab] = React.useState<DashboardTab>('overview');

  const items = data?.items;
  const sortedTasks = React.useMemo(() => {
    if (!items) return [];
    return sortTasksForToday(items, demoClockIso);
  }, [items, demoClockIso]);

  const selectedTask: Task | null = React.useMemo(
    () => items?.find((task) => task.id === selectedTaskId) ?? null,
    [items, selectedTaskId],
  );

  const todayIstDate = data?.local_date ?? demoClockIso.slice(0, 10);
  const openTasks = sortedTasks.filter((task) => task.status === 'open');
  const todayOpenTasks = openTasks.filter((task) => task.due_at.slice(0, 10) <= todayIstDate);
  const upcomingOpenTasks = openTasks.filter((task) => task.due_at.slice(0, 10) > todayIstDate);
  const completedTasks = sortedTasks.filter((task) => task.status === 'done');
  const overdueTasks = todayOpenTasks.filter((task) => isTaskOverdue(task, demoClockIso));
  const incomingHandovers = data
    ? data.items.filter((task) => task.pending_handover?.recipient.id === data.viewer.id)
    : [];
  const nextOpenTask = todayOpenTasks[0] ?? openTasks[0] ?? null;
  const latestWellness = wellnessEntries?.[0] ?? null;
  const latestSos = sosAlerts?.[0] ?? null;

  const handleOneTapSos = async () => {
    void unlockEmergencyAudio();
    await Promise.allSettled([
      triggerEmergencyMut.mutateAsync({
        emergency_type: 'caregiver_manual',
        severity: 'critical',
        reason: 'Urgent SOS alert from Elder Care AI Dashboard',
        is_simulation: false,
        location_consent: true,
      }),
      triggerSos.mutateAsync({
        reason: 'Urgent SOS alert from Elder Care AI Dashboard',
      }),
    ]);
  };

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
            · {formatTimeInZone(demoClockIso, 'Asia/Kolkata')} IST ·{' '}
            <strong className="font-semibold text-[var(--text-primary)]">
              {account?.full_name ?? data?.viewer.name ?? 'Caregiver'}
            </strong>
            {data?.elder_name ? ` · Caring for ${data.elder_name}` : ''}
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button
            variant={soundEnabled ? 'outline' : 'secondary'}
            size="lg"
            className="min-h-[48px]"
            onClick={async () => {
              const res = await unlockEmergencyAudio();
              addToast({
                title: res.ok ? 'Emergency Sound Enabled' : 'Audio Activation Needed',
                description: res.detail,
                variant: res.ok ? 'success' : 'warning',
              });
            }}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <VolumeX className="h-4 w-4 text-amber-600" aria-hidden="true" />
            )}
            <span>{soundEnabled ? 'Sound Ready' : 'Enable Emergency Sound'}</span>
          </Button>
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
            isLoading={triggerSos.isPending || triggerEmergencyMut.isPending}
            loadingLabel="Sending SOS..."
            onClick={() => void handleOneTapSos()}
          >
            <PhoneCall className="h-4 w-4" aria-hidden="true" />
            <span>One-Tap SOS</span>
          </Button>
        </div>
      </div>

      {soundBlockedReason && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-[var(--status-warning)] bg-[var(--accent-warm-soft)] px-4 py-3 text-sm"
        >
          <span>{soundBlockedReason}</span>
          <Button size="sm" onClick={() => void unlockEmergencyAudio()}>
            Activate Sound
          </Button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Dashboard focus sections"
          className="inline-flex flex-wrap gap-1.5 rounded-[var(--radius-lg)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
        >
          {(
            [
              { id: 'overview', label: 'Daily Care & Next Up', icon: CalendarPlus },
              { id: 'safety', label: 'Emergency & Wellness', icon: Siren },
              { id: 'personalize', label: 'Setup & Security', icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-md)] px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
                  activeTab === tab.id
                    ? 'bg-[var(--brand-primary)] text-white shadow-sm'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-muted)]'
                }`}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <LastUpdatedBar
          dataUpdatedAt={dataUpdatedAt}
          isFetching={isFetching}
          onRefresh={() => void refetch()}
          timeZone={data?.time_zone}
        />
      </div>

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
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={shouldReduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-6"
          >
            {activeTab === 'overview' && (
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
                        {upcomingOpenTasks.length > 0
                          ? `${todayOpenTasks.length} today · ${upcomingOpenTasks.length} upcoming`
                          : nextOpenTask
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
                      <p className="text-xs text-[var(--text-secondary)]">Logged</p>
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
                      + Schedule upcoming task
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
                                    {task.priority && task.priority !== 'medium' && (
                                      <Badge
                                        variant={task.priority === 'urgent' ? 'danger' : 'warning'}
                                        className="capitalize"
                                      >
                                        {task.priority}
                                      </Badge>
                                    )}
                                    <span className="text-xs capitalize text-[var(--text-muted)]">
                                      {task.kind} · {task.due_at.slice(0, 10)} · v{task.version}
                                    </span>
                                  </div>
                                  <p className="font-semibold text-[var(--text-primary)]">{task.title}</p>
                                  {task.description && (
                                    <p className="text-xs text-[var(--text-secondary)]">{task.description}</p>
                                  )}
                                  <p className="text-sm text-[var(--text-secondary)]">
                                    {formatTimeInZone(task.due_at, data.time_zone, locale)} ·{' '}
                                    <span>{task.owner.name}</span>
                                    {task.consumer && task.consumer.id !== task.owner.id
                                      ? ` · For ${task.consumer.name}`
                                      : ''}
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
              </>
            )}

            {activeTab === 'safety' && (
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Siren className="h-5 w-5 text-[var(--status-danger)]" aria-hidden="true" />
                      <span>Real-Time Emergency &amp; Audio Status</span>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4 text-sm">
                    <div className="flex flex-wrap gap-2">
                      <Button variant="default" size="md" onClick={() => void unlockEmergencyAudio()}>
                        <Volume2 className="h-4 w-4" aria-hidden="true" />
                        <span>Enable Emergency Sound</span>
                      </Button>
                      <Button variant="outline" size="md" onClick={() => void playTestEmergencySound(language)}>
                        <Siren className="h-4 w-4" aria-hidden="true" />
                        <span>Test Emergency Sound</span>
                      </Button>
                    </div>
                    {latestSos ? (
                      <div className="rounded-[var(--radius-md)] bg-[var(--bg-surface-muted)] p-3">
                        <p className="font-medium text-[var(--text-primary)]">{latestSos.reason}</p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {latestSos.delivery_status} · {latestSos.recipients_summary}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[var(--text-secondary)]">
                        Ready for{' '}
                        {(members ?? [])
                          .filter((m) => m.active && m.role === 'caregiver')
                          .map((m) => m.name)
                          .join(' & ') || 'active caregivers'}
                        .
                      </p>
                    )}
                    <Button asChild variant="destructive" size="md">
                      <Link to="/emergencies">
                        <span>Open Emergency Center &amp; Simulations</span>
                        <ChevronRight className="h-4 w-4" aria-hidden="true" />
                      </Link>
                    </Button>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <BookHeart className="h-4 w-4 text-[var(--brand-primary)]" aria-hidden="true" />
                      <span>Latest Wellness Diary</span>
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
                    <div className="flex flex-wrap gap-4 pt-2 text-xs font-semibold">
                      <Link to="/wellness" className="text-[var(--brand-primary)] hover:underline">
                        Open Wellness Diary
                      </Link>
                      <Link to="/family" className="text-[var(--brand-primary)] hover:underline">
                        Family Circle
                      </Link>
                      <Link to="/history" className="text-[var(--brand-primary)] hover:underline">
                        SHA-256 Record Book
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              </div>
            )}

            {activeTab === 'personalize' && (
              <div className="max-w-3xl">
                <HouseholdSetupCard />
              </div>
            )}
          </motion.div>
        </AnimatePresence>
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
