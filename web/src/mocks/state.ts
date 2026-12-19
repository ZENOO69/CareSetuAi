import type { DayPlan, DemoActor, DemoActorId, Member, Task } from '@/types/domain';

export const DEMO_HOUSEHOLD_ID = 'home-1';
export const DEMO_LOCAL_DATE = '2027-01-10';
export const DEMO_TIME_ZONE = 'Asia/Kolkata';

export const DEMO_ACTORS: Record<DemoActorId, DemoActor> = {
  'mem-1': { id: 'mem-1', name: 'Asha', role: 'caregiver', label: 'Asha (Caregiver)' },
  'mem-2': { id: 'mem-2', name: 'Ravi', role: 'caregiver', label: 'Ravi (Caregiver)' },
  'mem-3': { id: 'mem-3', name: 'Meera', role: 'older_adult', label: 'Meera (Older Adult)' },
};

export const CAREGIVER_MEMBERS: Member[] = [
  { id: 'mem-1', name: 'Asha' },
  { id: 'mem-2', name: 'Ravi' },
];

export interface DemoHistoryEntry {
  id: string;
  taskId: string;
  taskTitle: string;
  summary: string;
  actorName: string;
  at: string;
  version: number;
}

interface DemoDbState {
  items: Task[];
  nextRequestNum: number;
  history: DemoHistoryEntry[];
  delayMs: number;
}

function createInitialTasks(): Task[] {
  return [
    {
      id: 'task-1',
      title: 'Prepare breakfast',
      kind: 'routine',
      due_at: '2027-01-10T08:30:00+05:30',
      owner: { id: 'mem-1', name: 'Asha' },
      status: 'done',
      version: 2,
      pending_handover: null,
      completed_at: '2027-01-10T08:40:00+05:30',
    },
    {
      id: 'task-2',
      title: 'Pick up groceries',
      kind: 'household',
      due_at: '2027-01-10T17:00:00+05:30',
      owner: { id: 'mem-1', name: 'Asha' },
      status: 'open',
      version: 1,
      pending_handover: null,
      completed_at: null,
    },
    {
      id: 'task-3',
      title: 'Accompany Meera to her appointment',
      kind: 'appointment',
      due_at: '2027-01-10T18:00:00+05:30',
      owner: { id: 'mem-2', name: 'Ravi' },
      status: 'open',
      version: 1,
      pending_handover: null,
      completed_at: null,
    },
  ];
}

let db: DemoDbState = {
  items: createInitialTasks(),
  nextRequestNum: 1,
  history: [
    {
      id: 'hist-1',
      taskId: 'task-1',
      taskTitle: 'Prepare breakfast',
      summary: 'Marked done by Asha',
      actorName: 'Asha',
      at: '2027-01-10T08:40:00+05:30',
      version: 2,
    },
  ],
  delayMs: 0,
};

export function resetDemoDb(): void {
  db = {
    items: createInitialTasks(),
    nextRequestNum: 1,
    history: [
      {
        id: 'hist-1',
        taskId: 'task-1',
        taskTitle: 'Prepare breakfast',
        summary: 'Marked done by Asha',
        actorName: 'Asha',
        at: '2027-01-10T08:40:00+05:30',
        version: 2,
      },
    ],
    delayMs: 0,
  };
}

export function setDemoNetworkDelay(delayMs: number): void {
  db.delayMs = delayMs;
}

export function getDemoNetworkDelay(): number {
  return db.delayMs;
}

export function getDemoHistory(): DemoHistoryEntry[] {
  return [...db.history];
}

export function getDemoDayPlan(actorId: DemoActorId): DayPlan {
  const actor = DEMO_ACTORS[actorId];
  return {
    household_id: DEMO_HOUSEHOLD_ID,
    local_date: DEMO_LOCAL_DATE,
    time_zone: DEMO_TIME_ZONE,
    viewer: { id: actor.id, name: actor.name },
    role: actor.role,
    items: structuredClone(db.items),
  };
}

export function getDemoTasks(): Task[] {
  return db.items;
}

export function updateDemoTask(updated: Task, historyEntry?: Omit<DemoHistoryEntry, 'id'>): Task {
  const index = db.items.findIndex((t) => t.id === updated.id);
  if (index >= 0) {
    db.items[index] = structuredClone(updated);
  }
  if (historyEntry) {
    db.history.unshift({
      id: `hist-${Date.now()}-${db.history.length + 1}`,
      ...historyEntry,
    });
  }
  return structuredClone(updated);
}

export function allocateHandoverId(): string {
  const id = `req-${db.nextRequestNum}`;
  db.nextRequestNum += 1;
  return id;
}

/**
 * Simulates another caregiver updating a task in the background so the current tab
 * holds a stale version and receives HTTP 409 on its next write.
 */
export function simulateExternalVersionBump(taskId: string): Task | null {
  const task = db.items.find((t) => t.id === taskId);
  if (!task || task.status === 'done') {
    return null;
  }
  const bumped: Task = {
    ...task,
    version: task.version + 1,
    pending_handover:
      task.pending_handover ?? {
        id: allocateHandoverId(),
        recipient: { id: 'mem-2', name: 'Ravi' },
        requested_at: '2027-01-10T15:10:00+05:30',
      },
  };
  return updateDemoTask(bumped, {
    taskId: bumped.id,
    taskTitle: bumped.title,
    summary: `External update simulated (now v${bumped.version})`,
    actorName: 'Background sync',
    at: '2027-01-10T15:10:00+05:30',
    version: bumped.version,
  });
}
