import * as React from 'react';
import { Calendar, CheckCircle2, Clock, PhoneCall, RefreshCw, ShieldCheck, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import {
  DEFAULT_HOUSEHOLD_ID,
  useEmergencyMutations,
  useMembers,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { unlockEmergencyAudio } from '@/features/safety/useEmergencyAudio';
import { useI18n } from '@/i18n/useI18n';
import { useUIStore } from '@/stores/uiStore';
import type { Task } from '@/types/domain';
import { formatLocalDate, formatTimeInZone, isTaskOverdue, sortTasksForToday } from '@/utils/date';

function ElderStatusLabel({ task, nowIso }: { task: Task; nowIso: string }) {
  const { t } = useI18n();

  if (task.status === 'done') {
    return (
      <Badge variant="success" className="px-3.5 py-1.5 text-sm">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        <span>{t.elder.statusCompleted}</span>
      </Badge>
    );
  }
  if (isTaskOverdue(task, nowIso)) {
    return (
      <Badge variant="danger" className="px-3.5 py-1.5 text-sm">
        <Clock className="h-4 w-4" aria-hidden="true" />
        <span>{t.elder.statusDueNow}</span>
      </Badge>
    );
  }
  return (
    <Badge variant="primary" className="px-3.5 py-1.5 text-sm">
      <Clock className="h-4 w-4" aria-hidden="true" />
      <span>{t.elder.statusUpcoming}</span>
    </Badge>
  );
}

export function MyDayView() {
  const { data, isLoading, isError, error, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: members } = useMembers(DEFAULT_HOUSEHOLD_ID);
  const { triggerSos, completeTask } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { triggerEmergencyMut } = useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);
  const { t, locale, language } = useI18n();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const elderLargeText = useUIStore((s) => s.elderLargeText);
  const setElderLargeText = useUIStore((s) => s.setElderLargeText);
  const [sosModalOpen, setSosModalOpen] = React.useState(false);
  const [locationConsent, setLocationConsent] = React.useState(true);

  const elderName = data?.elder_name ?? 'Family Elder';
  const dynamicGreeting =
    language === 'en'
      ? `Hello, ${elderName}`
      : elderName === 'Family Elder'
        ? t.elder.greeting
        : language === 'hi'
          ? `नमस्ते, ${elderName}`
          : `नमस्कार, ${elderName}`;

  const sortedTasks = data ? sortTasksForToday(data.items, demoClockIso) : [];
  const todayLocalDate = data?.local_date ?? demoClockIso.slice(0, 10);
  const todayTasks = sortedTasks.filter((task) => task.due_at.slice(0, 10) <= todayLocalDate);
  const upcomingTasks = sortedTasks.filter((task) => task.due_at.slice(0, 10) > todayLocalDate);
  const openTasks = todayTasks.filter((task) => task.status === 'open');
  const completedTasks = sortedTasks.filter((task) => task.status === 'done');
  const upcomingAppointments = sortedTasks.filter(
    (task) => task.kind === 'appointment' && task.status === 'open',
  );
  const activeCaregivers = (members ?? []).filter((m) => m.role === 'caregiver' && m.active);
  const nowTask = openTasks[0] ?? null;
  const nextTask = openTasks[1] ?? null;

  const canConsumerComplete = (task: Task) =>
    Boolean(
      data &&
        task.status === 'open' &&
        (task.owner.id === data.viewer.id || task.consumer?.id === data.viewer.id),
    );

  const handleConfirmSos = async () => {
    void unlockEmergencyAudio();
    await Promise.allSettled([
      triggerEmergencyMut.mutateAsync({
        emergency_type: 'manual_sos',
        severity: 'critical',
        reason: `${elderName} pressed Urgent Family Help (SOS) from My Day`,
        is_simulation: false,
        location_consent: locationConsent,
        location_status: locationConsent ? 'FETCHING' : 'STOPPED',
      }),
      triggerSos.mutateAsync({ reason: 'Older adult requested urgent family help (My Day)' }),
    ]);
    setSosModalOpen(false);
  };

  return (
    <Container
      size="narrow"
      className={`space-y-6 ${elderLargeText ? 'elder-view-scale-large' : 'elder-view-scale'}`}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <CareSetuLogo size="md" />
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-base font-bold text-[var(--brand-primary)]">
                  {t.elder.eyebrow}
                  {data?.household_name ? ` · ${data.household_name}` : ''}
                </p>
                <Badge variant="neutral" className="text-xs">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Read-only · Synced Live</span>
                </Badge>
              </div>
              <h1 className="mt-0.5 text-3xl font-bold tracking-tight text-[var(--text-primary)]">
                {dynamicGreeting}
              </h1>
              <p className="mt-0.5 text-base text-[var(--text-secondary)]">
                {data ? formatLocalDate(data.local_date, data.time_zone, locale) : ''}
              </p>
            </div>
          </div>

          <LanguageSwitcher elderSize />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="elder"
            onClick={() => setElderLargeText(!elderLargeText)}
            aria-pressed={elderLargeText}
          >
            <span>{elderLargeText ? t.elder.standardText : t.elder.largerText}</span>
          </Button>
          <Button
            variant="default"
            size="elder"
            onClick={() => void refetch()}
            isLoading={isFetching}
            loadingLabel={t.elder.updating}
          >
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
            <span>{t.elder.updateSchedule}</span>
          </Button>
          <Button variant="destructive" size="elder" onClick={() => setSosModalOpen(true)}>
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>{t.elder.needHelpBtn}</span>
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
              {t.elder.loadErrorTitle}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p>{error instanceof Error ? error.message : ''}</p>
            <Button size="elder" onClick={() => void refetch()}>
              <RefreshCw className="h-5 w-5" aria-hidden="true" />
              <span>{t.elder.tryAgain}</span>
            </Button>
          </CardContent>
        </Card>
      )}

      {data && !isLoading && (
        <>
          <section
            aria-label="Consumer task statistics"
            className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          >
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Pending Today
                </p>
                <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {openTasks.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Completed
                </p>
                <p className="mt-1 text-2xl font-bold text-[var(--status-success)]">
                  {completedTasks.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Upcoming / Tomorrow
                </p>
                <p className="mt-1 text-2xl font-bold text-[var(--brand-primary)]">
                  {upcomingTasks.length}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--text-muted)]">
                  Total Tasks
                </p>
                <p className="mt-1 text-2xl font-bold text-[var(--text-primary)]">
                  {sortedTasks.length}
                </p>
              </CardContent>
            </Card>
          </section>

          <section aria-labelledby="now-heading" className="space-y-3">
            <h2 id="now-heading" className="text-xl font-bold text-[var(--text-primary)]">
              {t.elder.now}
            </h2>
            {nowTask ? (
              <Card className="border-2 border-[var(--brand-primary)] bg-[var(--brand-primary-soft)]/50">
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ElderStatusLabel task={nowTask} nowIso={demoClockIso} />
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatTimeInZone(nowTask.due_at, data.time_zone, locale)}
                    </span>
                  </div>
                  <CardTitle className="mt-2 text-2xl font-bold">{nowTask.title}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {nowTask.description && (
                    <p className="text-base text-[var(--text-secondary)]">{nowTask.description}</p>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                      <UserCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                      <span>
                        {t.elder.helpingYou}: {nowTask.owner.name}
                      </span>
                    </p>
                    {canConsumerComplete(nowTask) && (
                      <Button
                        size="elder"
                        variant="default"
                        isLoading={completeTask.isPending}
                        onClick={() =>
                          void completeTask.mutateAsync({
                            taskId: nowTask.id,
                            body: { expected_version: nowTask.version },
                          })
                        }
                      >
                        <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                        <span>Mark Completed</span>
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-6">
                  <p className="font-semibold">{t.elder.allDone}</p>
                </CardContent>
              </Card>
            )}
          </section>

          {nextTask && (
            <section aria-labelledby="next-heading" className="space-y-3">
              <h2 id="next-heading" className="text-xl font-bold text-[var(--text-primary)]">
                {t.elder.next}
              </h2>
              <Card>
                <CardHeader className="pb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <ElderStatusLabel task={nextTask} nowIso={demoClockIso} />
                    <span className="font-semibold text-[var(--text-primary)]">
                      {formatTimeInZone(nextTask.due_at, data.time_zone, locale)}
                    </span>
                  </div>
                  <CardTitle className="mt-2 text-xl font-bold">{nextTask.title}</CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <UserCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>
                      {t.elder.helpingYou}: {nextTask.owner.name}
                    </span>
                  </p>
                </CardContent>
              </Card>
            </section>
          )}

          {upcomingAppointments.length > 0 && (
            <section aria-labelledby="elder-appointments-heading" className="space-y-3">
              <h2
                id="elder-appointments-heading"
                className="flex items-center gap-2 text-xl font-bold text-[var(--text-primary)]"
              >
                <Calendar className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Upcoming Appointments</span>
              </h2>
              <ul className="space-y-3">
                {upcomingAppointments.map((appt) => (
                  <li key={appt.id}>
                    <Card className="border-[var(--brand-primary)]/40">
                      <CardContent className="flex flex-wrap items-center justify-between gap-3 p-5">
                        <div>
                          <p className="font-bold text-[var(--text-primary)]">{appt.title}</p>
                          <p className="text-base text-[var(--text-secondary)]">
                            {appt.due_at.slice(0, 10)} ·{' '}
                            {formatTimeInZone(appt.due_at, data.time_zone, locale)} · With{' '}
                            <strong>{appt.owner.name}</strong>
                          </p>
                        </div>
                        <ElderStatusLabel task={appt} nowIso={demoClockIso} />
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="day-schedule-heading" className="space-y-3">
            <h2 id="day-schedule-heading" className="text-xl font-bold text-[var(--text-primary)]">
              {t.elder.fullSchedule} ({todayTasks.length})
            </h2>
            {todayTasks.length === 0 ? (
              <Card>
                <CardContent className="py-5 text-sm text-[var(--text-secondary)]">
                  No tasks scheduled for today. Check upcoming schedule below or tap Update schedule.
                </CardContent>
              </Card>
            ) : (
              <ul className="space-y-3">
                {todayTasks.map((task) => (
                  <li key={task.id}>
                    <Card>
                      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-bold text-[var(--text-primary)]">{task.title}</p>
                            {task.priority && task.priority !== 'medium' && (
                              <Badge
                                variant={task.priority === 'urgent' ? 'danger' : 'warning'}
                                className="capitalize"
                              >
                                {task.priority}
                              </Badge>
                            )}
                          </div>
                          {task.description && (
                            <p className="text-sm text-[var(--text-secondary)]">{task.description}</p>
                          )}
                          <p className="text-[var(--text-secondary)]">
                            {t.elder.timeLabel}:{' '}
                            <strong>{formatTimeInZone(task.due_at, data.time_zone, locale)}</strong> ·{' '}
                            {t.elder.withLabel}: <strong>{task.owner.name}</strong>
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <ElderStatusLabel task={task} nowIso={demoClockIso} />
                          {canConsumerComplete(task) && (
                            <Button
                              size="elder"
                              variant="outline"
                              disabled={completeTask.isPending}
                              onClick={() =>
                                void completeTask.mutateAsync({
                                  taskId: task.id,
                                  body: { expected_version: task.version },
                                })
                              }
                            >
                              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                              <span>Mark Completed</span>
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {upcomingTasks.length > 0 && (
            <section aria-labelledby="upcoming-schedule-heading" className="space-y-3">
              <h2
                id="upcoming-schedule-heading"
                className="flex items-center gap-2 text-xl font-bold text-[var(--text-primary)]"
              >
                <Calendar className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                <span>Tomorrow &amp; Upcoming Schedule ({upcomingTasks.length})</span>
              </h2>
              <ul className="space-y-3">
                {upcomingTasks.map((task) => (
                  <li key={task.id}>
                    <Card className="border-[var(--brand-primary)]/30">
                      <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div className="space-y-1">
                          <p className="font-bold text-[var(--text-primary)]">{task.title}</p>
                          {task.description && (
                            <p className="text-sm text-[var(--text-secondary)]">{task.description}</p>
                          )}
                          <p className="text-[var(--text-secondary)]">
                            {formatLocalDate(task.due_at.slice(0, 10), data.time_zone, locale)} ·{' '}
                            <strong>{formatTimeInZone(task.due_at, data.time_zone, locale)}</strong> ·{' '}
                            {t.elder.withLabel}: <strong>{task.owner.name}</strong>
                          </p>
                        </div>
                        <ElderStatusLabel task={task} nowIso={demoClockIso} />
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {activeCaregivers.length > 0 && (
            <section aria-labelledby="elder-caregivers-heading" className="space-y-3">
              <h2
                id="elder-caregivers-heading"
                className="text-xl font-bold text-[var(--text-primary)]"
              >
                Your Family Caregivers
              </h2>
              <Card>
                <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                  {activeCaregivers.map((cg) => (
                    <div
                      key={cg.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-4 sm:px-6"
                    >
                      <span className="font-semibold text-[var(--text-primary)]">{cg.name}</span>
                      {cg.phone_e164 && (
                        <Button asChild variant="outline" size="elder">
                          <a href={`tel:${cg.phone_e164}`}>
                            <PhoneCall className="h-4 w-4" aria-hidden="true" />
                            <span>{cg.phone_e164}</span>
                          </a>
                        </Button>
                      )}
                    </div>
                  ))}
                </CardContent>
              </Card>
            </section>
          )}
        </>
      )}

      <Modal
        open={sosModalOpen}
        onOpenChange={setSosModalOpen}
        title={t.elder.helpDialogTitle}
        description={t.elder.helpDialogDesc}
      >
        <div className="space-y-4 pt-2">
          <label className="flex cursor-pointer items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-sm text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={locationConsent}
              onChange={(e) => setLocationConsent(e.target.checked)}
              className="mt-1 h-4 w-4 accent-[var(--brand-primary)]"
            />
            <span>
              Share live GPS location with my family caregivers during this emergency (expires automatically when marked safe).
            </span>
          </label>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="destructive"
              size="elder"
              isLoading={triggerSos.isPending || triggerEmergencyMut.isPending}
              loadingLabel={t.elder.updating}
              onClick={() => void handleConfirmSos()}
            >
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
              <span>{t.elder.confirmHelpBtn}</span>
            </Button>
            <Button variant="outline" size="elder" onClick={() => setSosModalOpen(false)}>
              <span>{t.elder.cancelBtn}</span>
            </Button>
          </div>
        </div>
      </Modal>
    </Container>
  );
}
