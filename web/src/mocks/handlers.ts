import { delay, http, HttpResponse } from 'msw';
import type {
  AssistantChatRequest,
  AssistantChatResponse,
  CaretakerUnlockRequest,
  Change,
  CreateTaskRequest,
  DemoActorId,
  DeviceTokenRegisterRequest,
  EmergencyActionRequest,
  EmergencyLocationUpdateRequest,
  EmergencyTriggerRequest,
  FcmTestRequest,
  HouseholdSetupRequest,
  InviteCaregiverRequest,
  LoginRequest,
  Offer,
  Problem,
  ProfileIntakeRequest,
  RegisterRequest,
  Reply,
  SimpleChatRequest,
  SimpleChatResponse,
  SosTriggerRequest,
  Task,
  UpdateTaskRequest,
  WellnessCreateRequest,
} from '@/types/domain';
import {
  DEMO_ACTORS,
  DEMO_HOUSEHOLD_ID,
  acknowledgeDemoEmergency,
  addDemoMember,
  addDemoSosAlert,
  addDemoTask,
  addDemoWellness,
  allocateHandoverId,
  cancelDemoEmergency,
  deleteDemoTask,
  getDemoAccountByToken,
  getDemoDayPlan,
  getDemoEmergencies,
  getDemoMembers,
  getDemoNetworkDelay,
  getDemoProfiles,
  getDemoRecordBook,
  getDemoSosAlerts,
  getDemoTasks,
  getDemoWellness,
  loginDemoAccount,
  registerDemoAccount,
  respondDemoEmergency,
  resolveDemoEmergency,
  revokeDemoMember,
  saveDemoProfile,
  silenceDemoEmergency,
  stopSharingDemoEmergency,
  triggerDemoEmergency,
  updateDemoEmergencyLocation,
  updateDemoHouseholdSetup,
  updateDemoTask,
} from './state';

function problem(status: number, detail: string) {
  const body: Problem = { detail };
  return HttpResponse.json(body, { status });
}

function resolveActorId(request: Request): DemoActorId | null {
  const authHeader = request.headers.get('Authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const token = authHeader.slice(7).trim();
    const acct = getDemoAccountByToken(token);
    if (acct) {
      return acct.role === 'older_adult' ? 'mem-3' : 'mem-1';
    }
  }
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
    if (
      request.headers.get('X-Consumer-Mode') === 'locked' &&
      !request.headers.get('X-Caretaker-Token')?.startsWith('ct.demo.')
    ) {
      return problem(403, 'Consumer mode is active. Enter the Caretaker Password to unlock household data.');
    }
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
    if (actor.role !== 'caregiver') {
      return problem(403, 'Elderly family member accounts have read-only schedule access; caregivers manage tasks.');
    }
    const body = (await request.json()) as CreateTaskRequest;

    const owner = getDemoMembers().find(
      (m) => m.id === body.owner_id && (m.role === 'caregiver' || m.role === 'older_adult') && m.active,
    );
    if (!owner) return problem(422, 'Select an active caregiver or family elder in this household.');

    const consumerMember = body.consumer_id
      ? getDemoMembers().find((m) => m.id === body.consumer_id && m.active)
      : owner.role === 'older_adult'
        ? owner
        : getDemoMembers().find((m) => m.role === 'older_adult' && m.active);

    const created = addDemoTask(
      {
        id: `task-${Date.now()}`,
        title: body.title,
        description: body.description ?? null,
        kind: body.kind,
        priority: body.priority ?? 'medium',
        due_at: body.due_at,
        owner: { id: owner.id, name: owner.name },
        created_by: { id: actor.id, name: actor.name },
        consumer: consumerMember ? { id: consumerMember.id, name: consumerMember.name } : null,
        status: 'open',
        version: 1,
        pending_handover: null,
        completed_at: null,
      },
      actor.name,
    );
    return HttpResponse.json(created, { status: 201 });
  }),

  http.patch('http://*/api/v1/households/:householdId/tasks/:taskId', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') {
      return problem(403, 'Elderly family member accounts have read-only schedule access; caregivers edit tasks.');
    }
    const task = getDemoTasks().find((item) => item.id === params.taskId);
    if (!task) return problem(404, 'Resource unavailable in this household.');
    const body = (await request.json()) as UpdateTaskRequest;
    if (body.expected_version !== task.version) {
      return problem(
        409,
        `This task changed to version ${task.version} (currently assigned to ${task.owner.name}). Reload today before trying again.`,
      );
    }
    const members = getDemoMembers();
    const nextOwner = body.owner_id ? members.find((m) => m.id === body.owner_id && m.active) : null;
    const nextConsumer = body.consumer_id
      ? members.find((m) => m.id === body.consumer_id && m.active)
      : null;
    const nextStatus = body.status ?? task.status;
    const nextTask: Task = {
      ...task,
      title: body.title?.trim() || task.title,
      description: body.description !== undefined ? body.description || null : task.description ?? null,
      kind: body.kind ?? task.kind,
      priority: body.priority ?? task.priority ?? 'medium',
      due_at: body.due_at ?? task.due_at,
      owner: nextOwner ? { id: nextOwner.id, name: nextOwner.name } : task.owner,
      consumer: nextConsumer ? { id: nextConsumer.id, name: nextConsumer.name } : task.consumer ?? null,
      status: nextStatus,
      version: task.version + 1,
      completed_at: nextStatus === 'done' ? '2027-01-10T16:58:00+05:30' : null,
    };
    return HttpResponse.json(
      updateDemoTask(nextTask, {
        taskId: nextTask.id,
        taskTitle: nextTask.title,
        summary: `Updated '${nextTask.title}' (v${nextTask.version})`,
        actorName: actor.name,
        at: '2027-01-10T16:58:00+05:30',
        version: nextTask.version,
      }),
      { status: 200 },
    );
  }),

  http.delete('http://*/api/v1/households/:householdId/tasks/:taskId', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') {
      return problem(403, 'Elderly family member accounts have read-only schedule access; caregivers delete tasks.');
    }
    const removed = deleteDemoTask(String(params.taskId), actor.name);
    if (!removed) return problem(404, 'Resource unavailable in this household.');
    return HttpResponse.json(
      { deleted: true, id: removed.id, household_id: DEMO_HOUSEHOLD_ID, version: removed.version },
      { status: 200 },
    );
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
      const task = getDemoTasks().find((item) => item.id === params.taskId);
      if (!task) return problem(404, 'Resource unavailable in this household.');
      const isAssignedConsumer =
        actor.role === 'older_adult' && (task.owner.id === actorId || task.consumer?.id === actorId);
      const isResponsibleCaregiver = actor.role === 'caregiver' && task.owner.id === actorId;
      if (!isAssignedConsumer && !isResponsibleCaregiver) {
        return problem(403, 'Only the assigned person or responsible caregiver can mark this task done.');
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
    return HttpResponse.json(
      addDemoMember(
        body.name,
        body.phone_e164 ?? null,
        actor.name,
        body.role ?? 'caregiver',
        body.email ?? null,
      ),
      { status: 201 },
    );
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
    const res = loginDemoAccount(body.email, body.password, body.expected_portal);
    if ('errorStatus' in res) return problem(res.errorStatus ?? 401, res.detail ?? 'Authentication failed.');
    return HttpResponse.json(res.data, { status: 200 });
  }),

  http.get('http://*/api/v1/auth/me', async ({ request }) => {
    await applyDelay();
    const authHeader = request.headers.get('Authorization');
    const token = authHeader?.toLowerCase().startsWith('bearer ') ? authHeader.slice(7).trim() : null;
    const acct = getDemoAccountByToken(token);
    if (!acct) return problem(401, 'Missing or invalid sign-in.');
    return HttpResponse.json(acct, { status: 200 });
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

  http.post(
    'http://*/api/v1/households/:householdId/assistant/chat',
    async ({ params, request }) => {
      await applyDelay();
      const actorId = resolveActorId(request);
      if (!actorId) return problem(401, 'Missing or invalid sign-in.');
      if (params.householdId !== DEMO_HOUSEHOLD_ID) {
        return problem(404, 'Resource unavailable in this household.');
      }

      const body = (await request.json()) as AssistantChatRequest;
      const language = body.language ?? 'en';
      const lowered = body.message.toLowerCase();
      const dayPlan = getDemoDayPlan(actorId ?? 'mem-1');
      const elderName = dayPlan.elder_name;
      const householdName = dayPlan.household_name;
      const openTasks = getDemoTasks().filter((task) => task.status === 'open');
      const referencedTasks = openTasks
        .slice(0, 3)
        .map((task) => `${task.title} (${task.owner.name})`);
      const latestWellness = getDemoWellness()[0];

      const isUrgent =
        /chest pain|chest discomfort|can't breathe|cannot breathe|breathing|unconscious|faint|collapse|stroke|bleeding|severe fall|सीने में दर्द|सांस|बेहोश|छातीत|श्वास|बेशुद्ध/.test(
          lowered,
        );

      const disclaimers = {
        en: 'General wellness & care coordination guidance — not a medical diagnosis. In an emergency, use One-Tap SOS or call 108/112.',
        hi: 'यह केवल सामान्य स्वास्थ्य और देखभाल मार्गदर्शन है — चिकित्सकीय निदान नहीं। आपात स्थिति में One-Tap SOS उपयोग करें या 108/112 पर कॉल करें।',
        mr: 'ही केवळ सामान्य आरोग्य व काळजी माहिती आहे — वैद्यकीय निदान नाही. आणीबाणीत One-Tap SOS वापरा किंवा 108/112 वर कॉल करा.',
      } as const;

      const promptsByLang = {
        en: [
          `What tasks or medicines are open for ${elderName}?`,
          `How is ${elderName}'s recent wellness diary?`,
          'Share hydration and fall-safety tips',
        ],
        hi: [
          `${elderName} की कौन सी दवाइयाँ या कार्य बाकी हैं?`,
          `${elderName} की हाल की स्वास्थ्य डायरी कैसी है?`,
          'पानी पीने और सुरक्षित चलने के सुझाव दें',
        ],
        mr: [
          `${elderName} यांची कोणती औषधे किंवा कामे बाकी आहेत?`,
          `${elderName} यांची अलीकडील आरोग्य डायरी कशी आहे?`,
          'पाणी पिणे आणि सुरक्षित चालण्याचे सल्ले द्या',
        ],
      } as const;

      let reply: string;
      if (isUrgent) {
        reply =
          language === 'hi'
            ? 'ये लक्षण गंभीर हो सकते हैं। कृपया नीचे दिए गए One-Tap SOS बटन से तुरंत परिवार और आपात सेवा (108/112) को सूचित करें।'
            : language === 'mr'
              ? 'ही लक्षणे तातडीची असू शकतात. कृपया खालील One-Tap SOS बटणाने तात्काळ कुटुंब व आपत्कालीन सेवेला (108/112) कळवा.'
              : 'These symptoms may require urgent medical attention. Please trigger One-Tap SOS right below or call emergency services (108 / 112) immediately.';
      } else if (/wellness|diary|mood|स्वास्थ्य|आरोग्य/.test(lowered) && latestWellness) {
        reply =
          language === 'hi'
            ? `${elderName} की नवीनतम स्वास्थ्य डायरी प्रविष्टि: [${latestWellness.mood}] ${latestWellness.note}।`
            : language === 'mr'
              ? `${elderName} यांची ताजी आरोग्य डायरी नोंद: [${latestWellness.mood}] ${latestWellness.note}.`
              : `Latest wellness diary update for ${elderName}: [${latestWellness.mood}] ${latestWellness.note}.`;
      } else {
        const tasksText = referencedTasks.join('; ') || 'No open items remaining today.';
        reply =
          language === 'hi'
            ? `${elderName} (${householdName}) के आज के बाकी कार्य: ${tasksText}।`
            : language === 'mr'
              ? `${elderName} (${householdName}) यांची आजची प्रलंबित कामे: ${tasksText}.`
              : `Care plan for ${elderName} (${householdName}): ${tasksText}. Ask me about daily routines, hydration, wellness notes, or urgent symptoms anytime.`;
      }

      const payload: AssistantChatResponse = {
        reply,
        triage_level: isUrgent ? 'urgent' : 'routine',
        suggest_sos: isUrgent,
        referenced_tasks: referencedTasks,
        suggested_prompts: [...promptsByLang[language]],
        disclaimer: disclaimers[language],
        provider: 'care-engine',
      };
      return HttpResponse.json(payload, { status: 200 });
    },
  ),

  http.post('http://*/api/chat', async ({ request }) => {
    await applyDelay();
    const body = (await request.json()) as SimpleChatRequest;
    const plan = getDemoDayPlan('mem-1');
    const elderName = plan.elder_name ?? 'Family Elder';
    const language = body.language ?? 'en';
    const lowered = body.message.toLowerCase();
    const isUrgent = /chest pain|breathe|unconscious|emergency|सीने|सांस|छातीत/.test(lowered);
    const payload: SimpleChatResponse = {
      success: true,
      reply: isUrgent
        ? 'These symptoms may require urgent medical attention. Please trigger One-Tap SOS right below or call emergency services (108 / 112) immediately.'
        : language === 'hi'
          ? `${elderName} के लिए नियमित जलपान और देखभाल दिनचर्या सक्रिय है।`
          : language === 'mr'
            ? `${elderName} साठी दैनंदिन काळजी वेळापत्रक आणि आरोग्य मार्गदर्शन सक्रिय आहे.`
            : `Care plan for ${elderName} (${plan.household_name}): ${plan.items.map((t) => t.title).join('; ')}.`,
      triage_level: isUrgent ? 'urgent' : 'routine',
      suggest_sos: isUrgent,
      referenced_tasks: plan.items.filter((i) => i.status === 'open').map((i) => i.title),
      suggested_prompts: [
        `What tasks or medicines are open for ${elderName}?`,
        `How is ${elderName}'s recent wellness diary?`,
      ],
      disclaimer:
        'General wellness & care coordination guidance — not a medical diagnosis. In an emergency, call 108/112.',
      provider: 'nvidia',
      model_used: 'qwen/qwen4-35b-a3b',
    };
    return HttpResponse.json(payload, { status: 200 });
  }),

  http.put('http://*/api/v1/households/:householdId/setup', async ({ params, request }) => {
    await applyDelay();
    const actorId = resolveActorId(request);
    if (!actorId) return problem(401, 'Missing or invalid sign-in.');
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const body = (await request.json()) as HouseholdSetupRequest;
    return HttpResponse.json(updateDemoHouseholdSetup(body), { status: 200 });
  }),

  http.get('http://*/api/v1/system/time', async () => {
    const now = new Date();
    return HttpResponse.json(
      {
        iso_timestamp: '2027-01-10T15:00:00+05:30',
        local_date: '2027-01-10',
        formatted_date: 'Sun, 10 Jan 2027',
        formatted_time: '03:00:00 PM',
        day_of_week: 'Sunday',
        time_zone: 'Asia/Kolkata',
        source: 'server-ist',
        epoch_ms: now.getTime(),
      },
      { status: 200 },
    );
  }),

  http.post('http://*/api/v1/households/:householdId/caretaker-unlock', async ({ params, request }) => {
    await applyDelay();
    if (params.householdId !== DEMO_HOUSEHOLD_ID) {
      return problem(404, 'Resource unavailable in this household.');
    }
    const body = (await request.json()) as CaretakerUnlockRequest;
    if (body.passcode.trim() !== 'care2026') {
      return problem(401, 'Incorrect caretaker password. Access to caretaker & elder data remains locked.');
    }
    return HttpResponse.json(
      {
        unlocked: true,
        caretaker_token: 'ct.demo.unlocked',
        expires_in_seconds: 14400,
        detail: 'Caretaker access unlocked for this session.',
      },
      { status: 200 },
    );
  }),

  http.post('http://*/api/v1/households/:householdId/push-tokens', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const body = (await request.json()) as DeviceTokenRegisterRequest;
    return HttpResponse.json(
      {
        id: 'fcm-demo-1',
        household_id: params.householdId,
        member_id: body.member_id ?? actorId,
        role: DEMO_ACTORS[actorId].role,
        platform: body.platform ?? 'web',
        token_preview: body.token.slice(0, 12),
        created_at: new Date().toISOString(),
      },
      { status: 201 },
    );
  }),

  http.get('http://*/api/v1/households/:householdId/emergencies', async () => {
    await applyDelay();
    return HttpResponse.json(getDemoEmergencies(), { status: 200 });
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies', async ({ request }) => {
    await applyDelay();
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    const body = (await request.json()) as EmergencyTriggerRequest;
    return HttpResponse.json(triggerDemoEmergency({ id: actor.id, name: actor.name }, body), { status: 201 });
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/silence', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    const out = silenceDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId));
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/acknowledge', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') return problem(403, 'Only a caregiver may acknowledge an emergency.');
    const body = (await request.json()) as EmergencyActionRequest;
    const out = acknowledgeDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId), body);
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/resolve', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    if (!actor || (actor.role !== 'caregiver' && actor.role !== 'older_adult')) {
      return problem(403, 'Only a verified household member may mark safe.');
    }
    const body = (await request.json()) as EmergencyActionRequest;
    const out = resolveDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId), body);
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/respond', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    if (actor.role !== 'caregiver') return problem(403, 'Only a caregiver may mark help on the way.');
    const body = (await request.json()) as EmergencyActionRequest;
    const out = respondDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId), body);
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/cancel', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    const body = (await request.json()) as EmergencyActionRequest;
    const out = cancelDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId), body);
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/stop-sharing', async ({ params, request }) => {
    const actorId = resolveActorId(request) ?? 'mem-1';
    const actor = DEMO_ACTORS[actorId];
    const out = stopSharingDemoEmergency({ id: actor.id, name: actor.name }, String(params.emergencyId));
    return out ? HttpResponse.json(out, { status: 200 }) : problem(404, 'Emergency not found');
  }),

  http.post('http://*/api/v1/households/:householdId/emergencies/:emergencyId/location', async ({ params, request }) => {
    const body = (await request.json()) as EmergencyLocationUpdateRequest;
    const out = updateDemoEmergencyLocation(String(params.emergencyId), body);
    return out ? HttpResponse.json(out, { status: 200 }) : problem(409, 'Location sharing disabled or emergency not found');
  }),

  http.get('http://*/api/emergency/:emergencyId', async ({ params }) => {
    const item = getDemoEmergencies().find((e) => e.id === String(params.emergencyId));
    return item ? HttpResponse.json(item, { status: 200 }) : problem(404, 'Emergency not found');
  }),
];
