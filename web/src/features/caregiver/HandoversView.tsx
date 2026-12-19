import * as React from 'react';
import { ArrowRightLeft, CheckCircle2, Inbox, Send, XCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Skeleton } from '@/components/ui/Skeleton';
import { LastUpdatedBar } from '@/components/shared/LastUpdatedBar';
import { StatusBadge } from '@/components/shared/StatusBadge';
import {
  DEFAULT_HOUSEHOLD_ID,
  useRecordBook,
  useTaskMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { useI18n } from '@/i18n/useI18n';
import { getDemoHistory } from '@/mocks/state';
import { useUIStore } from '@/stores/uiStore';
import { formatTimeInZone } from '@/utils/date';

export function HandoversView() {
  const { data, isLoading, dataUpdatedAt, isFetching, refetch } =
    useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: recordBook } = useRecordBook(DEFAULT_HOUSEHOLD_ID);
  const { respondHandover } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const { t, locale } = useI18n();
  const demoClockIso = useUIStore((s) => s.demoClockIso);

  const incoming = React.useMemo(() => {
    if (!data) return [];
    return data.items.filter((task) => task.pending_handover?.recipient.id === data.viewer.id);
  }, [data]);

  const outgoing = React.useMemo(() => {
    if (!data) return [];
    return data.items.filter(
      (task) => task.owner.id === data.viewer.id && task.pending_handover !== null,
    );
  }, [data]);

  const isLiveApi = import.meta.env.VITE_USE_LIVE_API === 'true';
  const liveEntries = recordBook?.entries ?? [];
  const demoHistory = !isLiveApi && import.meta.env.DEV ? getDemoHistory() : [];

  return (
    <Container size="default" className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm font-semibold text-[var(--brand-primary)]">{t.handovers.eyebrow}</p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{t.handovers.title}</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">{t.handovers.subtitle}</p>
        </div>

        <Button asChild variant="outline">
          <Link to="/today">{t.handovers.backToToday}</Link>
        </Button>
      </div>

      <LastUpdatedBar
        dataUpdatedAt={dataUpdatedAt}
        isFetching={isFetching}
        onRefresh={() => void refetch()}
        timeZone={data?.time_zone}
      />

      {isLoading && (
        <div className="space-y-3">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-32 w-full" />
        </div>
      )}

      {data && !isLoading && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <section aria-labelledby="incoming-handovers-heading" className="space-y-3">
            <h2
              id="incoming-handovers-heading"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <Inbox className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>
                {t.handovers.incomingTitle} {data.viewer.name} ({incoming.length})
              </span>
            </h2>

            {incoming.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  {t.handovers.noIncoming}
                </CardContent>
              </Card>
            ) : (
              incoming.map((task) => {
                const req = task.pending_handover!;
                return (
                  <Card key={task.id} className="border-[var(--accent-warm)]">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <StatusBadge task={task} nowIso={demoClockIso} />
                        <span className="text-xs text-[var(--text-muted)]">v{task.version}</span>
                      </div>
                      <CardTitle>{task.title}</CardTitle>
                      <CardDescription>
                        {t.handovers.fromPrefix} <strong>{task.owner.name}</strong> ·{' '}
                        {t.today.duePrefix} {formatTimeInZone(task.due_at, data.time_zone, locale)}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-wrap gap-3">
                      <Button
                        variant="default"
                        isLoading={respondHandover.isPending}
                        loadingLabel={t.handovers.saving}
                        onClick={() =>
                          void respondHandover.mutate({
                            handoverId: req.id,
                            body: { decision: 'accept', expected_version: task.version },
                          })
                        }
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>{t.handovers.accept}</span>
                      </Button>
                      <Button
                        variant="outline"
                        disabled={respondHandover.isPending}
                        onClick={() =>
                          void respondHandover.mutate({
                            handoverId: req.id,
                            body: { decision: 'decline', expected_version: task.version },
                          })
                        }
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>{t.handovers.decline}</span>
                      </Button>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </section>

          <section aria-labelledby="outgoing-handovers-heading" className="space-y-3">
            <h2
              id="outgoing-handovers-heading"
              className="flex items-center gap-2 text-lg font-semibold"
            >
              <Send className="h-5 w-5 text-[var(--accent-warm)]" aria-hidden="true" />
              <span>
                {t.handovers.outgoingTitle} {data.viewer.name} ({outgoing.length})
              </span>
            </h2>

            {outgoing.length === 0 ? (
              <Card>
                <CardContent className="py-8 text-center text-sm text-[var(--text-secondary)]">
                  {t.handovers.noOutgoing}
                </CardContent>
              </Card>
            ) : (
              outgoing.map((task) => (
                <Card key={task.id}>
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between gap-2">
                      <StatusBadge task={task} nowIso={demoClockIso} />
                      <span className="text-xs text-[var(--text-muted)]">v{task.version}</span>
                    </div>
                    <CardTitle>{task.title}</CardTitle>
                    <CardDescription>
                      {t.handovers.waitingForPrefix}{' '}
                      <strong>{task.pending_handover?.recipient.name}</strong> ·{' '}
                      {t.today.duePrefix} {formatTimeInZone(task.due_at, data.time_zone, locale)}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="text-sm text-[var(--text-secondary)]">
                    {t.handovers.ownerStaysNote}
                  </CardContent>
                </Card>
              ))
            )}
          </section>
        </div>
      )}

      {(liveEntries.length > 0 || demoHistory.length > 0) && (
        <section aria-labelledby="demo-audit-trail" className="space-y-3">
          <h2 id="demo-audit-trail" className="flex items-center gap-2 text-lg font-semibold">
            <ArrowRightLeft className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>{t.handovers.recentLogTitle}</span>
          </h2>
          <Card>
            <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
              {liveEntries.length > 0
                ? liveEntries.slice(0, 6).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{entry.summary}</p>
                        <p className="text-xs text-[var(--text-secondary)]">{entry.event_type}</p>
                      </div>
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        #{entry.seq} · {entry.actor_name} ·{' '}
                        {formatTimeInZone(entry.created_at, data?.time_zone, locale)}
                      </span>
                    </div>
                  ))
                : demoHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                    >
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">{entry.taskTitle}</p>
                        <p className="text-[var(--text-secondary)]">{entry.summary}</p>
                      </div>
                      <span className="text-xs font-medium text-[var(--text-muted)]">
                        v{entry.version} · {formatTimeInZone(entry.at, data?.time_zone, locale)}
                      </span>
                    </div>
                  ))}
            </CardContent>
          </Card>
        </section>
      )}
    </Container>
  );
}
