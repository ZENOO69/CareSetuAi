import { delay, http, HttpResponse } from 'msw';
import type { Change, DemoActorId, Offer, Problem, Reply, Task } from '@/types/domain';
import {
  CAREGIVER_MEMBERS,
  DEMO_ACTORS,
  DEMO_HOUSEHOLD_ID,
  allocateHandoverId,
  getDemoDayPlan,
  getDemoNetworkDelay,
  getDemoTasks,
  updateDemoTask,
} from './state';

function problem(status: number, detail: string) {
  const body: Problem = { detail };
  return HttpResponse.json(body, { status });
}

function resolveActorId(request: Request): DemoActorId | null {
  const raw = request.headers.get('X-Demo-Actor');
  if (raw === 'mem-1' || raw === 'mem-2' || raw === 'mem-3') {
    return raw;
  }
  return 'mem-1';
}

export const handlers = [
  http.get('http://*/api/v1/households/:householdId/today', async ({ params, request }) => {
    const delayMs = getDemoNetworkDelay();
    if (delayMs > 0) {
      await delay(delayMs);
    }

    const actorId = resolveActorId(request);
    if (!actorId) {
      return problem(401, 'Missing or invalid sign-in.');
    }

    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }

    return HttpResponse.json(getDemoDayPlan(actorId), { status: 200 });
  }),

  http.post(
    'http://*/api/v1/households/:householdId/tasks/:taskId/handovers',
    async ({ params, request }) => {
      const delayMs = getDemoNetworkDelay();
      if (delayMs > 0) {
        await delay(delayMs);
      }

      const actorId = resolveActorId(request);
      if (!actorId) {
        return problem(401, 'Missing or invalid sign-in.');
      }
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }

      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') {
        return problem(403, 'Action outside viewer permissions.');
      }

      const task = getDemoTasks().find((item) => item.id === params.taskId);
      if (!task) {
        return problem(404, 'Resource unavailable in this household.');
      }

      if (task.owner.id !== actorId) {
        return problem(403, 'Only the current responsible caregiver can request a handover.');
      }

      let body: Offer;
      try {
        body = (await request.json()) as Offer;
      } catch {
        return problem(422, 'Invalid handover request payload.');
      }

      if (body.expected_version !== task.version) {
        return problem(
          409,
          `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
        );
      }

      if (task.status !== 'open') {
        return problem(409, 'A completed task cannot be transferred.');
      }

      if (task.pending_handover !== null) {
        return problem(409, 'A handover request is already pending for this task.');
      }

      const recipient = CAREGIVER_MEMBERS.find(
        (member) => member.id === body.recipient_id && member.id !== actorId,
      );
      if (!recipient) {
        return problem(422, 'Select another eligible caregiver in this household.');
      }

      const nextTask: Task = {
        ...task,
        version: task.version + 1,
        pending_handover: {
          id: allocateHandoverId(),
          recipient,
          requested_at: '2027-01-10T15:10:00+05:30',
        },
      };

      const saved = updateDemoTask(nextTask, {
        taskId: nextTask.id,
        taskTitle: nextTask.title,
        summary: `${actor.name} requested handover to ${recipient.name} (owner remains ${actor.name})`,
        actorName: actor.name,
        at: '2027-01-10T15:10:00+05:30',
        version: nextTask.version,
      });

      return HttpResponse.json(saved, { status: 201 });
    },
  ),

  http.post(
    'http://*/api/v1/households/:householdId/handovers/:handoverId/response',
    async ({ params, request }) => {
      const delayMs = getDemoNetworkDelay();
      if (delayMs > 0) {
        await delay(delayMs);
      }

      const actorId = resolveActorId(request);
      if (!actorId) {
        return problem(401, 'Missing or invalid sign-in.');
      }
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }

      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') {
        return problem(403, 'Action outside viewer permissions.');
      }

      const task = getDemoTasks().find(
        (item) => item.pending_handover?.id === params.handoverId,
      );
      if (!task || !task.pending_handover) {
        return problem(
          409,
          'This handover request is no longer pending. Reload today before trying again.',
        );
      }

      if (task.pending_handover.recipient.id !== actorId) {
        return problem(403, 'Only the named recipient may accept or decline this handover.');
      }

      let body: Reply;
      try {
        body = (await request.json()) as Reply;
      } catch {
        return problem(422, 'Invalid handover response payload.');
      }

      if (body.expected_version !== task.version) {
        return problem(
          409,
          `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
        );
      }

      const accepted = body.decision === 'accept';
      const nextOwner = accepted ? task.pending_handover.recipient : task.owner;

      const nextTask: Task = {
        ...task,
        owner: nextOwner,
        version: task.version + 1,
        pending_handover: null,
      };

      const saved = updateDemoTask(nextTask, {
        taskId: nextTask.id,
        taskTitle: nextTask.title,
        summary: accepted
          ? `${actor.name} accepted handover — ${nextOwner.name} is now responsible`
          : `${actor.name} declined handover — ${nextOwner.name} remains responsible`,
        actorName: actor.name,
        at: '2027-01-10T15:18:00+05:30',
        version: nextTask.version,
      });

      return HttpResponse.json(saved, { status: 200 });
    },
  ),

  http.post(
    'http://*/api/v1/households/:householdId/tasks/:taskId/complete',
    async ({ params, request }) => {
      const delayMs = getDemoNetworkDelay();
      if (delayMs > 0) {
        await delay(delayMs);
      }

      const actorId = resolveActorId(request);
      if (!actorId) {
        return problem(401, 'Missing or invalid sign-in.');
      }
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }

      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') {
        return problem(403, 'Action outside viewer permissions.');
      }

      const task = getDemoTasks().find((item) => item.id === params.taskId);
      if (!task) {
        return problem(404, 'Resource unavailable in this household.');
      }

      if (task.owner.id !== actorId) {
        return problem(403, 'Only the current responsible caregiver can mark this task done.');
      }

      let body: Change;
      try {
        body = (await request.json()) as Change;
      } catch {
        return problem(422, 'Invalid task completion payload.');
      }

      if (body.expected_version !== task.version) {
        return problem(
          409,
          `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
        );
      }

      if (task.status === 'done') {
        return problem(409, 'This task is already completed.');
      }

      const nextTask: Task = {
        ...task,
        status: 'done',
        version: task.version + 1,
        pending_handover: null,
        completed_at: '2027-01-10T16:57:00+05:30',
      };

      const saved = updateDemoTask(nextTask, {
        taskId: nextTask.id,
        taskTitle: nextTask.title,
        summary: `Marked done by ${actor.name}`,
        actorName: actor.name,
        at: '2027-01-10T16:57:00+05:30',
        version: nextTask.version,
      });

      return HttpResponse.json(saved, { status: 200 });
    },
  ),
];
