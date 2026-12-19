import { ArrowRightLeft, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { useI18n } from '@/i18n/useI18n';
import type { Task } from '@/types/domain';
import { isTaskOverdue } from '@/utils/date';

interface StatusBadgeProps {
  task: Task;
  nowIso: string;
}

export function StatusBadge({ task, nowIso }: StatusBadgeProps) {
  const { t } = useI18n();

  if (task.status === 'done') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.status.done}</span>
      </Badge>
    );
  }

  if (task.pending_handover) {
    return (
      <Badge variant="warning">
        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>
          {t.status.pendingHandover} ({task.pending_handover.recipient.name})
        </span>
      </Badge>
    );
  }

  if (isTaskOverdue(task, nowIso)) {
    return (
      <Badge variant="danger">
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t.status.overdue}</span>
      </Badge>
    );
  }

  return (
    <Badge variant="primary">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{t.status.open}</span>
    </Badge>
  );
}
