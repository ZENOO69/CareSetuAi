import { delay, http, HttpResponse } from 'msw';
import type {
  Change,
  CreateTaskRequest,
  DemoActorId,
  FcmTestRequest,
  InviteCaregiverRequest,
  LoginRequest,
  Offer,
  Problem,
  ProfileIntakeRequest,
  RegisterRequest,
  Reply,
  SosTriggerRequest,
  Task,
  WellnessCreateRequest,
} from '@/types/domain';
import {
  DEMO_ACTORS,
  DEMO_HOUSEHOLD_ID,
  addDemoMember,
  addDemoSosAlert,
  addDemoTask,
  addDemoWellness,
  allocateHandoverId,
  getDemoDayPlan,
  getDemoMembers,
  getDemoNetworkDelay,
  getDemoProfiles,
  getDemoRecordBook,
  getDemoSosAlerts,
  getDemoTasks,
  getDemoWellness,
  loginDemoAccount,
  registerDemoAccount,
  revokeDemoMember,
  saveDemoProfile,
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

async function applyDelay() {
  const delayMs = getDemoNetworkDelay();
  if (delayMs > 0) await delay(delayMs);
}

export const handlers = [
  http.get('http://*/api/v1/households/:householdId/today', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    return HttpResponse.json(getDemoDayPlan(actorId), { status: 200 });
  }),

  http.post('http://*/api/v1/households/:householdId/tasks', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');

    const body = (await request.json()) as CreateTaskRequest;
    const owner = getDemoMembers().find(
      (m) => m.id === body.owner_id && m.role === 'caregiver' && m.active,
    );
    if (!owner) return problem(422, 'Select an active caregiver in this household.');

    const created = addDemoTask(
      {
        id: `task-${Date.now()}`,
        title: body.title,
        kind: body.kind,
        due_at: body.due_at,
        owner: { id: owner.id, name: owner.name },
        status: 'open',
        version: 1,
        pending_handover: null,
        completed_at: null,
      },
      actor.name,
    );
    return HttpResponse.json(created, { status: 201 });
  }),

  http.post(
    'http://*/api/v1/households/:householdId/tasks/:taskId/handovers',
    async ({ params, request }) => {
      await applyDelay();
      const actorId = resolveActorId(request);
      if (!actorId) return problem(401, 'Missing or invalid sign-in.');
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }
      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');

      const task = getDemoTasks().find((item) => item.id === params.taskId);
      if (!task) return problem(404, 'Resource unavailable in this household.');
      if (task.owner.id !== actorId) {
        return problem(403, 'Only the current responsible caregiver can request a handover.');
      }

      const body = (await request.json()) as Offer;
      if (body.expected_version !== task.version) {
        return problem(
          409,
          `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
        );
      }
      if (task.status !== 'open') return problem(409, 'A completed task cannot be transferred.');
      if (task.pending_handover !== null) {
        return problem(409, 'A handover request is already pending for this task.');
      }

      const recipientMember = getDemoMembers().find(
        (m) => m.id === body.recipient_id && m.role === 'caregiver' && m.active && m.id !== actorId,
      );
      if (!recipientMember) {
        return problem(422, 'Select another eligible caregiver in this household.');
      }

      const nextTask: Task = {
        ...task,
        version: task.version + 1,
        pending_handover: {
          id: allocateHandoverId(),
          recipient: { id: recipientMember.id, name: recipientMember.name },
          requested_at: '2027-01-10T15:10:00+05:30',
        },
      };

      return HttpResponse.json(
        updateDemoTask(nextTask, {
          taskId: nextTask.id,
          taskTitle: nextTask.title,
          summary: `${actor.name} requested handover to ${recipientMember.name} (owner remains ${actor.name})`,
          actorName: actor.name,
          at: '2027-01-10T15:10:00+05:30',
          version: nextTask.version,
        }),
        { status: 201 },
      );
    },
  ),

  http.post(
    'http://*/api/v1/households/:householdId/handovers/:handoverId/response',
    async ({ params, request }) => {
      await applyDelay();
      const actorId = resolveActorId(request);
      if (!actorId) return problem(401, 'Missing or invalid sign-in.');
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }
      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');

      const task = getDemoTasks().find((item) => item.pending_handover?.id === params.handoverId);
      if (!task || !task.pending_handover) {
        return problem(
          409,
          'This handover request is no longer pending. Reload today before trying again.',
        );
      }
      if (task.pending_handover.recipient.id !== actorId) {
        return problem(403, 'Only the named recipient may accept or decline this handover.');
      }

      const body = (await request.json()) as Reply;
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

      return HttpResponse.json(
        updateDemoTask(nextTask, {
          taskId: nextTask.id,
          taskTitle: nextTask.title,
          summary: accepted
            ? `${actor.name} accepted handover — ${nextOwner.name} is now responsible`
            : `${actor.name} declined handover — ${nextOwner.name} remains responsible`,
          actorName: actor.name,
          at: '2027-01-10T15:18:00+05:30',
          version: nextTask.version,
        }),
        { status: 200 },
      );
    },
  ),

  http.post(
    'http://*/api/v1/households/:householdId/tasks/:taskId/complete',
    async ({ params, request }) => {
      await applyDelay();
      const actorId = resolveActorId(request);
      if (!actorId) return problem(401, 'Missing or invalid sign-in.');
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }
      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');

      const task = getDemoTasks().find((item) => item.id === params.taskId);
      if (!task) return problem(404, 'Resource unavailable in this household.');
      if (task.owner.id !== actorId) {
        return problem(403, 'Only the current responsible caregiver can mark this task done.');
      }

      const body = (await request.json()) as Change;
      if (body.expected_version !== task.version) {
        return problem(
          409,
          `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
        );
      }
      if (task.status === 'done') return problem(409, 'This task is already completed.');

      const nextTask: Task = {
        ...task,
        status: 'done',
        version: task.version + 1,
        pending_handover: null,
        completed_at: '2027-01-10T16:57:00+05:30',
      };

      return HttpResponse.json(
        updateDemoTask(nextTask, {
          taskId: nextTask.id,
          taskTitle: nextTask.title,
          summary: `Marked done by ${actor.name}`,
          actorName: actor.name,
          at: '2027-01-10T16:57:00+05:30',
          version: nextTask.version,
        }),
        { status: 200 },
      );
    },
  ),

  http.get('http://*/api/v1/households/:householdId/members', async ({ params }) => {
    await applyDelay();
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    return HttpResponse.json(getDemoMembers(), { status: 200 });
  }),

  http.post('http://*/api/v1/households/:householdId/members', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');
    const body = (await request.json()) as InviteCaregiverRequest;
    return HttpResponse.json(addDemoMember(body.name, body.phone_e164 ?? null, actor.name), {
      status: 201,
    });
  }),

  http.post(
    'http://*/api/v1/households/:householdId/members/:memberId/revoke',
    async ({ params, request }) => {
      await applyDelay();
      const actorId = resolveActorId(request);
      if (!actorId) return problem(401, 'Missing or invalid sign-in.');
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }
      const actor = DEMO_ACTORS[actorId];
      if (actor.role !== 'caregiver') return problem(403, 'Action outside viewer permissions.');
      const updated = revokeDemoMember(String(params.memberId), actor.name);
      if (!updated) return problem(404, 'Resource unavailable in this household.');
      return HttpResponse.json(updated, { status: 200 });
    },
  ),

  http.get('http://*/api/v1/households/:householdId/wellness', async ({ params }) => {
    await applyDelay();
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    return HttpResponse.json(getDemoWellness(), { status: 200 });
  }),

  http.post('http://*/api/v1/households/:householdId/wellness', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    const body = (await request.json()) as WellnessCreateRequest;
    return HttpResponse.json(
      addDemoWellness({ id: actor.id, name: actor.name }, body.mood, body.note),
      { status: 201 },
    );
  }),

  http.get('http://*/api/v1/households/:householdId/history', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    if (DEMO_ACTORS[actorId].role !== 'caregiver') {
      return problem(403, 'Action outside viewer permissions.');
    }
    return HttpResponse.json(getDemoRecordBook(), { status: 200 });
  }),

  http.get('http://*/api/v1/households/:householdId/sos', async ({ params }) => {
    await applyDelay();
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    return HttpResponse.json(getDemoSosAlerts(), { status: 200 });
  }),

  http.post('http://*/api/v1/households/:householdId/sos', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    const body = (await request.json()) as SosTriggerRequest;
    return HttpResponse.json(
      addDemoSosAlert(
        { id: actor.id, name: actor.name },
        body.reason ?? 'One-tap emergency SOS alert',
        body.notify_phone,
      ),
      { status: 201 },
    );
  }),

  http.post('http://*/api/v1/auth/register', async ({ request }) => {
    await applyDelay();
    const body = (await request.json()) as RegisterRequest;
    const res = registerDemoAccount(body);
    if (!res) return problem(409, 'An account with this email already exists.');
    return HttpResponse.json(res, { status: 201 });
  }),

  http.post('http://*/api/v1/auth/login', async ({ request }) => {
    await applyDelay();
    const body = (await request.json()) as LoginRequest;
    const res = loginDemoAccount(body.email, body.password);
    if (!res) return problem(401, 'Invalid email or password.');
    return HttpResponse.json(res, { status: 200 });
  }),

  http.get('http://*/api/v1/system/firebase-status', async () => {
    await applyDelay();
    return HttpResponse.json(
      {
        project_id: 'caresetu-demo',
        admin_sdk: { connected: false, detail: 'Running in MSW browser sandbox mode.' },
        firebase_auth: { connected: false, detail: 'MSW sandbox active.' },
        firestore_db: { connected: false, detail: 'MSW sandbox active.' },
        fcm_messaging: { connected: false, detail: 'MSW sandbox active.' },
        sql_database: { connected: true, detail: 'In-memory MSW sandbox store ready.' },
      },
      { status: 200 },
    );
  }),

  http.post('http://*/api/v1/system/fcm-test', async ({ request }) => {
    await applyDelay();
    const body = (await request.json()) as FcmTestRequest;
    return HttpResponse.json(
      {
        success: true,
        message_id: 'msw-demo-fcm-probe',
        detail: `Simulated FCM check (${body.dry_run ? 'dry run' : 'send'}).`,
      },
      { status: 200 },
    );
  }),

  http.post('http://*/api/v1/system/sync-firestore', async () => {
    await applyDelay();
    return HttpResponse.json(
      {
        synced: true,
        documents_written: 6,
        detail: 'Simulated Firestore sync in MSW mode.',
      },
      { status: 200 },
    );
  }),

  http.get('http://*/api/v1/profiles', async () => {
    await applyDelay();
    return HttpResponse.json(getDemoProfiles(), { status: 200 });
  }),

  http.post('http://*/api/v1/profiles', async ({ request }) => {
    await applyDelay();
    const body = (await request.json()) as ProfileIntakeRequest;
    return HttpResponse.json(saveDemoProfile(body), { status: 201 });
  }),
];
