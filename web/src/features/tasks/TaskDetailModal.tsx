import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  AlertTriangle,
  ArrowRightLeft,
  CheckCircle2,
  Clock,
  Pencil,
  Trash2,
  User,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { Modal } from '@/components/ui/Modal';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { ApiError } from '@/api/client';
import { useMembers, useTaskMutations } from '@/features/tasks/useTodayPlan';
import { CAREGIVER_MEMBERS } from '@/mocks/state';
import type { Member, Task, TaskPriority } from '@/types/domain';
import { formatTimeInZone } from '@/utils/date';

const handoverSchema = z.object({
  recipient_id: z.string().min(1, 'Please select a caregiver to offer this task to.'),
});

type HandoverFormValues = z.infer<typeof handoverSchema>;

function extractIstDateAndTime(isoString: string, timeZone: string): { date: string; time: string } {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return { date: isoString.slice(0, 10), time: isoString.slice(11, 16) || '09:00' };
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  const hour = map.hour === '24' ? '00' : map.hour;
  return {
    date: `${map.year}-${map.month}-${map.day}`,
    time: `${hour}:${map.minute}`,
  };
}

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
  const {
    requestHandover,
    respondHandover,
    completeTask,
    updateTaskMutation,
    deleteTaskMutation,
  } = useTaskMutations(householdId);
  const [conflictDetail, setConflictDetail] = React.useState<string | null>(null);
  const [editing, setEditing] = React.useState(false);

  const initialIst = React.useMemo(
    () => extractIstDateAndTime(task.due_at, timeZone),
    [task.due_at, timeZone],
  );
  const [editTitle, setEditTitle] = React.useState(task.title);
  const [editDesc, setEditDesc] = React.useState(task.description ?? '');
  const [editDate, setEditDate] = React.useState(initialIst.date);
  const [editTime, setEditTime] = React.useState(initialIst.time);
  const [editKind, setEditKind] = React.useState<Task['kind']>(task.kind);
  const [editPriority, setEditPriority] = React.useState<TaskPriority>(task.priority ?? 'medium');
  const [editOwnerId, setEditOwnerId] = React.useState(task.owner.id);
  const [editConsumerId, setEditConsumerId] = React.useState(task.consumer?.id ?? '');

  const activeCaregivers =
    members && members.length > 0
      ? members
          .filter((member) => member.role === 'caregiver' && member.active)
          .map((member) => ({ id: member.id, name: member.name }))
      : CAREGIVER_MEMBERS;

  const activeElders =
    members?.filter((member) => member.role === 'older_adult' && member.active) ?? [];
  const allAssignable =
    members && members.length > 0
      ? members.filter((member) => member.active)
      : activeCaregivers;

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
  const isAssignedConsumer = viewerRole === 'older_adult' && (isOwner || task.consumer?.id === viewer.id);
  const isRecipient = task.pending_handover?.recipient.id === viewer.id;
  const canRequestHandover =
    viewerRole === 'caregiver' &&
    isOwner &&
    task.status === 'open' &&
    task.pending_handover === null;
  const canComplete =
    task.status === 'open' && ((viewerRole === 'caregiver' && isOwner) || isAssignedConsumer);
  const canRespond =
    viewerRole === 'caregiver' &&
    task.status === 'open' &&
    task.pending_handover !== null &&
    isRecipient;

  const isSaving =
    requestHandover.isPending ||
    respondHandover.isPending ||
    completeTask.isPending ||
    updateTaskMutation.isPending ||
    deleteTaskMutation.isPending;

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

  const handleOpenEdit = () => {
    setEditTitle(task.title);
    setEditDesc(task.description ?? '');
    setEditDate(initialIst.date);
    setEditTime(initialIst.time);
    setEditKind(task.kind);
    setEditPriority(task.priority ?? 'medium');
    setEditOwnerId(task.owner.id);
    setEditConsumerId(task.consumer?.id ?? '');
    setEditing(true);
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editTitle.trim()) {
      setConflictDetail('Task title must not be empty.');
      return;
    }
    void runAction(async () => {
      await updateTaskMutation.mutateAsync({
        taskId: task.id,
        body: {
          expected_version: task.version,
          title: editTitle.trim(),
          description: editDesc.trim(),
          kind: editKind,
          priority: editPriority,
          due_at: `${editDate}T${editTime}:00+05:30`,
          owner_id: editOwnerId,
          consumer_id: editConsumerId,
        },
      });
      setEditing(false);
    });
  };

  const handleDeleteTask = () =>
    runAction(() => deleteTaskMutation.mutateAsync(task.id), true);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge task={task} nowIso={nowIso} />
          <Badge variant="neutral" className="capitalize">
            {task.kind}
          </Badge>
          <Badge
            variant={
              task.priority === 'urgent'
                ? 'danger'
                : task.priority === 'high'
                  ? 'warning'
                  : 'neutral'
            }
            className="capitalize"
          >
            {task.priority ?? 'medium'} priority
          </Badge>
        </div>

        {viewerRole === 'caregiver' && (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={isSaving}
              onClick={() => (editing ? setEditing(false) : handleOpenEdit())}
            >
              <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{editing ? 'Cancel Edit' : 'Edit / Reschedule'}</span>
            </Button>
            <Button
              type="button"
              size="sm"
              variant="destructive"
              disabled={isSaving}
              isLoading={deleteTaskMutation.isPending}
              loadingLabel="Deleting..."
              onClick={() => void handleDeleteTask()}
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Delete task</span>
            </Button>
          </div>
        )}
      </div>

      {task.description && !editing && (
        <p className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-sm text-[var(--text-secondary)]">
          {task.description}
        </p>
      )}

      {editing && viewerRole === 'caregiver' && (
        <form
          onSubmit={handleSaveEdit}
          className="space-y-3 rounded-[var(--radius-md)] border border-[var(--brand-primary)]/40 bg-[var(--bg-surface-muted)] p-4"
        >
          <p className="text-sm font-semibold text-[var(--text-primary)]">
            Edit &amp; Reschedule Task
          </p>
          <div className="space-y-1">
            <Label htmlFor="edit-task-title">Title</Label>
            <Input
              id="edit-task-title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="edit-task-desc">Description</Label>
            <Input
              id="edit-task-desc"
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="edit-task-date">Date</Label>
              <Input
                id="edit-task-date"
                type="date"
                value={editDate}
                onChange={(e) => setEditDate(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-task-time">Time (IST)</Label>
              <Input
                id="edit-task-time"
                type="time"
                value={editTime}
                onChange={(e) => setEditTime(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="edit-task-kind">Category</Label>
              <select
                id="edit-task-kind"
                value={editKind}
                onChange={(e) => setEditKind(e.target.value as Task['kind'])}
                className="flex h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="routine">Routine</option>
                <option value="household">Household</option>
                <option value="appointment">Appointment</option>
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="edit-task-priority">Priority</Label>
              <select
                id="edit-task-priority"
                value={editPriority}
                onChange={(e) => setEditPriority(e.target.value as TaskPriority)}
                className="flex h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label htmlFor="edit-task-owner">Assigned to</Label>
              <select
                id="edit-task-owner"
                value={editOwnerId}
                onChange={(e) => setEditOwnerId(e.target.value)}
                className="flex h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
              >
                {allAssignable.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            </div>
            {activeElders.length > 0 && (
              <div className="space-y-1">
                <Label htmlFor="edit-task-consumer">Consumer</Label>
                <select
                  id="edit-task-consumer"
                  value={editConsumerId}
                  onChange={(e) => setEditConsumerId(e.target.value)}
                  className="flex h-10 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                >
                  {activeElders.map((el) => (
                    <option key={el.id} value={el.id}>
                      {el.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
          <Button
            type="submit"
            isLoading={updateTaskMutation.isPending}
            loadingLabel="Saving changes..."
            disabled={isSaving}
          >
            <span>Save Changes</span>
          </Button>
        </form>
      )}

      <dl className="grid grid-cols-1 gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-4 text-sm sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <Clock className="h-4 w-4" aria-hidden="true" />
            <span>When</span>
          </dt>
          <dd className="mt-1 font-semibold text-[var(--text-primary)]">
            {initialIst.date} · {formatTimeInZone(task.due_at, timeZone)}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-1.5 font-medium text-[var(--text-secondary)]">
            <User className="h-4 w-4" aria-hidden="true" />
            <span>Responsible now</span>
          </dt>
          <dd className="mt-1 font-semibold text-[var(--text-primary)]">{task.owner.name}</dd>
        </div>
        {task.consumer && (
          <div>
            <dt className="font-medium text-[var(--text-secondary)]">For consumer</dt>
            <dd className="mt-1 font-semibold text-[var(--text-primary)]">{task.consumer.name}</dd>
          </div>
        )}
        {task.created_by && (
          <div>
            <dt className="font-medium text-[var(--text-secondary)]">Created by</dt>
            <dd className="mt-1 font-semibold text-[var(--text-primary)]">{task.created_by.name}</dd>
          </div>
        )}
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
