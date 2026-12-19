import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowRightLeft, CheckCircle2, Clock, AlertTriangle, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Label } from '@/components/ui/Label';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ApiError } from '@/api/client';
import { useMembers, useTaskMutations } from '@/features/tasks/useTodayPlan';
import { CAREGIVER_MEMBERS } from '@/mocks/state';
import type { Member, Task } from '@/types/domain';
import { formatTimeInZone } from '@/utils/date';

const handoverSchema = z.object({
  recipient_id: z.string().min(1, 'Please select a caregiver to offer this task to.'),
});

type HandoverFormValues = z.infer<typeof handoverSchema>;

interface TaskDetailModalProps {
  task: Task | null;
  viewer: Member;
  viewerRole: 'caregiver' | 'older_adult';
  timeZone: string;
  nowIso: string;
  householdId: string;
  onClose: () => void;
}

interface TaskDetailBodyProps {
  task: Task;
  viewer: Member;
  viewerRole: 'caregiver' | 'older_adult';
  timeZone: string;
  nowIso: string;
  householdId: string;
  onClose: () => void;
}

function TaskDetailBody({
  task,
  viewer,
  viewerRole,
  timeZone,
  nowIso,
  householdId,
  onClose,
}: TaskDetailBodyProps) {
  const { data: members } = useMembers(householdId);
  const { requestHandover, respondHandover, completeTask } = useTaskMutations(householdId);
  const [conflictDetail, setConflictDetail] = React.useState<string | null>(null);

  const activeCaregivers =
    members && members.length > 0
      ? members
          .filter((member) => member.role === 'caregiver' && member.active)
          .map((member) => ({ id: member.id, name: member.name }))
      : CAREGIVER_MEMBERS;

  const eligibleRecipients = activeCaregivers.filter((member) => member.id !== task.owner.id);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<HandoverFormValues>({
    resolver: zodResolver(handoverSchema),
    defaultValues: {
      recipient_id: eligibleRecipients[0]?.id ?? '',
    },
  });

  const isOwner = task.owner.id === viewer.id;
  const isRecipient = task.pending_handover?.recipient.id === viewer.id;
  const canRequestHandover =
    viewerRole === 'caregiver' &&
    isOwner &&
    task.status === 'open' &&
    task.pending_handover === null;
  const canComplete = viewerRole === 'caregiver' && isOwner && task.status === 'open';
  const canRespond =
    viewerRole === 'caregiver' &&
    task.status === 'open' &&
    task.pending_handover !== null &&
    isRecipient;

  const isSaving =
    requestHandover.isPending || respondHandover.isPending || completeTask.isPending;

  const runAction = async (action: () => Promise<unknown>, closeOnSuccess = false) => {
    setConflictDetail(null);
    try {
      await action();
      if (closeOnSuccess) {
        onClose();
      }
    } catch (err) {
      if (err instanceof ApiError) {
        setConflictDetail(err.detail);
      }
    }
  };

  const handleOfferSubmit = handleSubmit((values) =>
    runAction(() =>
      requestHandover.mutateAsync({
        taskId: task.id,
        body: { recipient_id: values.recipient_id, expected_version: task.version },
      }),
    ),
  );

  const handleComplete = () =>
    runAction(
      () =>
        completeTask.mutateAsync({
          taskId: task.id,
          body: { expected_version: task.version },
        }),
      true,
    );

  const handleRespond = (decision: 'accept' | 'decline') => {
    if (!task.pending_handover) return;
    const handoverId = task.pending_handover.id;
    return runAction(() =>
      respondHandover.mutateAsync({
        handoverId,
        body: { decision, expected_version: task.version },
      }),
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <StatusBadge task={task} nowIso={nowIso} />
        <Badge variant="neutral" className="capitalize">
          {task.kind}
        </Badge>
      </div>

      <dl className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>When</span>
          </dt>
          <dd className="mt-1 font-semibold text-[var(--text-primary)]">
            {formatTimeInZone(task.due_at, timeZone)}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Responsible now</span>
          </dt>
          <dd className="mt-1 font-semibold text-[var(--text-primary)]">{task.owner.name}</dd>
        </div>
        {task.completed_at && (
          <div className="sm:col-span-2">
            <dt className="font-medium text-[var(--text-secondary)]">Completed at</dt>
            <dd className="mt-1 font-semibold text-[var(--status-success)]">
              {formatTimeInZone(task.completed_at, timeZone)} by {task.owner.name}
            </dd>
          </div>
        )}
      </dl>

      {task.pending_handover && (
        <div
          role="status"
          className="rounded-[var(--radius-md)] border border-[var(--accent-warm)] bg-[var(--accent-warm-soft)] p-3.5 text-sm"
        >
          <p className="font-semibold text-[var(--text-primary)]">
            Handover offered to {task.pending_handover.recipient.name}
          </p>
          <p className="mt-1 text-[var(--text-secondary)]">
            {task.owner.name} remains responsible until {task.pending_handover.recipient.name}{' '}
            accepts.
          </p>
        </div>
      )}

      {conflictDetail && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--status-danger)] bg-[var(--status-danger-soft)] p-3.5 text-sm text-[var(--status-danger)]"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Could not save update</p>
            <p className="mt-0.5">{conflictDetail}</p>
          </div>
        </div>
      )}

      {canRespond && (
        <div className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4">
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            {task.owner.name} asked you to take over this task
          </p>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="default"
              onClick={() => void handleRespond('accept')}
              isLoading={respondHandover.isPending}
              loadingLabel="Saving..."
              disabled={isSaving}
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>Accept responsibility</span>
            </Button>
            <Button
              variant="outline"
              onClick={() => void handleRespond('decline')}
              disabled={isSaving}
            >
              <span>Decline</span>
            </Button>
          </div>
        </div>
      )}

      {canRequestHandover && (
        <form
          onSubmit={handleOfferSubmit}
          className="space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4"
        >
          <div>
            <Label htmlFor="handover-recipient">Request handover to another caregiver</Label>
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
              You stay responsible until the other caregiver accepts.
            </p>
          </div>
          <select
            id="handover-recipient"
            {...register('recipient_id')}
            className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm text-[var(--text-primary)]"
          >
            {eligibleRecipients.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
          {errors.recipient_id && (
            <p role="alert" className="text-xs font-medium text-[var(--status-danger)]">
              {errors.recipient_id.message}
            </p>
          )}
          <Button
            type="submit"
            variant="secondary"
            isLoading={requestHandover.isPending}
            loadingLabel="Sending handover request..."
            disabled={isSaving}
          >
            <ArrowRightLeft className="h-4 w-4" aria-hidden="true" />
            <span>Offer handover</span>
          </Button>
        </form>
      )}

      {canComplete && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-4">
          <p className="text-xs text-[var(--text-secondary)]">
            Finished this task? Mark it done to notify the household.
          </p>
          <Button
            variant="default"
            onClick={() => void handleComplete()}
            isLoading={completeTask.isPending}
            loadingLabel="Completing..."
            disabled={isSaving}
          >
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Mark done</span>
          </Button>
        </div>
      )}

      {viewerRole === 'caregiver' && !isOwner && task.status === 'open' && !canRespond && (
        <p className="text-sm text-[var(--text-secondary)]">
          Only <strong>{task.owner.name}</strong> (the current responsible caregiver) can offer a
          handover or mark this task done.
        </p>
      )}
    </div>
  );
}

export function TaskDetailModal({
  task,
  viewer,
  viewerRole,
  timeZone,
  nowIso,
  householdId,
  onClose,
}: TaskDetailModalProps) {
  if (!task) {
    return null;
  }

  return (
    <Modal
      open={Boolean(task)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
      title={task.title}
      description={`Task details · Version ${task.version}`}
    >
      <TaskDetailBody
        key={task.id}
        task={task}
        viewer={viewer}
        viewerRole={viewerRole}
        timeZone={timeZone}
        nowIso={nowIso}
        householdId={householdId}
        onClose={onClose}
      />
    </Modal>
  );
}
