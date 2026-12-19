import { ArrowRightLeft, CheckCircle2, Clock, AlertCircle } from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import type { Task } from '@/types/domain';
import { isTaskOverdue } from '@/utils/date';

interface StatusBadgeProps {
  task: Task;
  nowIso: string;
}

export function StatusBadge({ task, nowIso }: StatusBadgeProps) {
  if (task.status === 'done') {
    return (
      <Badge variant="success">
        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Done</span>
      </Badge>
    );
  }

  if (task.pending_handover) {
    return (
      <Badge variant="warning">
        <ArrowRightLeft className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Handover pending ({task.pending_handover.recipient.name})</span>
      </Badge>
    );
  }

  if (isTaskOverdue(task, nowIso)) {
    return (
      <Badge variant="danger">
        <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Overdue</span>
      </Badge>
    );
  }

  return (
    <Badge variant="primary">
      <Clock className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Open</span>
    </Badge>
  );
}
