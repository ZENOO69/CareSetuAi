import * as React from 'react';
import { CalendarPlus, CheckCircle2, Clock, PhoneCall, RefreshCw, UserCheck } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';
import { CareSetuLogo } from '@/components/shared/CareSetuLogo';
import { LanguageSwitcher } from '@/components/shared/LanguageSwitcher';
import {
  DEFAULT_HOUSEHOLD_ID,
  useEmergencyMutations,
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

/**
 * Older-adult friendly My Day view.
 * Keeps caregiver handover/edit controls out, provides 19-20px scalable text,
 * >=48px controls, English/Hindi/Marathi switcher, and a 2-step SOS family help button.
 */
export function MyDayView() {
  const { data, isLoading, isError, error, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { createTaskMutation, triggerSos } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { triggerEmergencyMut } = useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);
  const { t, locale, language } = useI18n();
  const demoClockIso = useUIStore((s) => s.demoClockIso);
  const elderLargeText = useUIStore((s) => s.elderLargeText);
  const setElderLargeText = useUIStore((s) => s.setElderLargeText);
  const [sosModalOpen, setSosModalOpen] = React.useState(false);
  const [addReminderOpen, setAddReminderOpen] = React.useState(false);
  const [reminderTitle, setReminderTitle] = React.useState('');
  const [reminderDate, setReminderDate] = React.useState('');
  const [reminderTime, setReminderTime] = React.useState('18:30');
  const effectiveReminderDate = reminderDate || data?.local_date || demoClockIso.slice(0, 10);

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
  const openTasks = sortedTasks.filter((task) => task.status === 'open');
  const nowTask = openTasks[0] ?? null;
  const nextTask = openTasks[1] ?? null;

  const handleConfirmSos = async () => {
    void unlockEmergencyAudio();
    await Promise.allSettled([
      triggerEmergencyMut.mutateAsync({
        emergency_type: 'manual_sos',
        reason: `${elderName} pressed Urgent Family Help (SOS) from My Day`,
        is_simulation: false,
      }),
      triggerSos.mutateAsync({ reason: 'Older adult requested urgent family help (My Day)' }),
    ]);
    setSosModalOpen(false);
  };

  const handleCreateSelfReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderTitle.trim()) return;
    await createTaskMutation.mutateAsync({
      title: reminderTitle.trim(),
      kind: 'routine',
      due_at: `${effectiveReminderDate}T${reminderTime}:00+05:30`,
      owner_id: data?.viewer.id ?? 'mem-3',
    });
    setReminderTitle('');
    setAddReminderOpen(false);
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
              <p className="text-base font-bold text-[var(--brand-primary)]">
                {t.elder.eyebrow}
                {data?.household_name ? ` · ${data.household_name}` : ''}
              </p>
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
          <Button variant="secondary" size="elder" onClick={() => setAddReminderOpen(true)}>
            <CalendarPlus className="h-5 w-5" aria-hidden="true" />
            <span>Add Personal Reminder</span>
          </Button>
        </div>
      </div>

      <Modal
        open={addReminderOpen}
        onOpenChange={(open) => setAddReminderOpen(open)}
        title="Add My Personal Reminder"
        description="Schedule your own upcoming reminder without changing caregiver-assigned tasks."
      >
        <form onSubmit={(e) => void handleCreateSelfReminder(e)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="elder-rem-title">What would you like to remember?</Label>
            <Input
              id="elder-rem-title"
              placeholder="e.g. Evening prayer or glass of warm water"
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              className="min-h-[48px] text-base"
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="elder-rem-date">Date</Label>
              <Input
                id="elder-rem-date"
                type="date"
                min={data?.local_date ?? demoClockIso.slice(0, 10)}
                value={effectiveReminderDate}
                onChange={(e) => setReminderDate(e.target.value)}
                className="min-h-[48px]"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="elder-rem-time">Time (IST)</Label>
              <Input
                id="elder-rem-time"
                type="time"
                value={reminderTime}
                onChange={(e) => setReminderTime(e.target.value)}
                className="min-h-[48px]"
                required
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" size="elder" onClick={() => setAddReminderOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" size="elder" isLoading={createTaskMutation.isPending}>
              Save Reminder
            </Button>
          </div>
        </form>
      </Modal>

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
                <CardContent>
                  <p className="flex items-center gap-2 font-semibold text-[var(--text-primary)]">
                    <UserCheck className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
                    <span>
                      {t.elder.helpingYou}: {nowTask.owner.name}
                    </span>
                  </p>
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

          <section aria-labelledby="day-schedule-heading" className="space-y-3">
            <h2 id="day-schedule-heading" className="text-xl font-bold text-[var(--text-primary)]">
              {t.elder.fullSchedule}
            </h2>
            <ul className="space-y-3">
              {sortedTasks.map((task) => (
                <li key={task.id}>
                  <Card>
                    <CardContent className="flex flex-wrap items-center justify-between gap-4 p-5">
                      <div className="space-y-1">
                        <p className="font-bold text-[var(--text-primary)]">{task.title}</p>
                        <p className="text-[var(--text-secondary)]">
                          {t.elder.timeLabel}:{' '}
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
        </>
      )}

      <Modal
        open={sosModalOpen}
        onOpenChange={setSosModalOpen}
        title={t.elder.helpDialogTitle}
        description={t.elder.helpDialogDesc}
      >
        <div className="flex flex-wrap gap-3 pt-2">
          <Button
            variant="destructive"
            size="elder"
            isLoading={triggerSos.isPending}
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
      </Modal>
    </Container>
  );
}
