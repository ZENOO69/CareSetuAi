import createClient from 'openapi-fetch';
import type { paths } from '@/api/schema';
import type {
  AccountSummaryOut,
  AssistantChatRequest,
  AssistantChatResponse,
  AuthResponse,
  CaretakerUnlockOut,
  CaretakerUnlockRequest,
  Change,
  CreateTaskRequest,
  DayPlan,
  DeleteTaskOut,
  DeviceTokenOut,
  DeviceTokenRegisterRequest,
  EmergencyActionRequest,
  EmergencyLocationUpdateRequest,
  EmergencyOut,
  EmergencyTriggerRequest,
  FcmTestOut,
  FcmTestRequest,
  FirebaseSessionRequest,
  FirebaseStatusOut,
  FirestoreSyncOut,
  HouseholdSetupOut,
  HouseholdSetupRequest,
  InviteCaregiverRequest,
  LoginRequest,
  MemberDetail,
  MumbaiTimeOut,
  Offer,
  ProfileIntakeRequest,
  ProfileRecordOut,
  RecordBookResponse,
  RegisterRequest,
  Reply,
  SimpleChatRequest,
  SimpleChatResponse,
  SosAlertOut,
  SosTriggerRequest,
  Task,
  UpdateTaskRequest,
  WellnessCreateRequest,
  WellnessEntryOut,
} from '@/types/domain';
import { API_BASE_URL } from '@/api/config';
import { getFirebaseIdToken } from '@/services/firebase/auth';
import { useUIStore } from '@/stores/uiStore';

const REQUEST_TIMEOUT_MS = 28_000;
const CHAT_TIMEOUT_MS = 45_000;
const RETRYABLE_COLD_START_STATUSES = new Set([0, 408, 502, 503, 504]);

interface RequestOptions {
  timeoutMs?: number;
  retryOnColdStart?: boolean;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly detail: string;
  public readonly isTimeout: boolean;
  public readonly isNetworkError: boolean;

  constructor(options: {
    status: number;
    detail: string;
    isTimeout?: boolean;
    isNetworkError?: boolean;
  }) {
    super(options.detail);
    this.name = 'ApiError';
    this.status = options.status;
    this.detail = options.detail;
    this.isTimeout = options.isTimeout ?? false;
    this.isNetworkError = options.isNetworkError ?? false;
  }
}

const baseUrl = API_BASE_URL;

export const apiClient = createClient<paths>({
  baseUrl,
  fetch: (request) => globalThis.fetch(request),
});

apiClient.use({
  async onRequest({ request }) {
    const state = useUIStore.getState();
    const bearer = state.sessionToken ?? (await getFirebaseIdToken());
    if (bearer) {
      request.headers.set('Authorization', `Bearer ${bearer}`);
    } else if (import.meta.env.DEV) {
      request.headers.set('X-Demo-Actor', state.demoActorId);
    }
    if (state.consumerMode) {
      request.headers.set('X-Consumer-Mode', 'locked');
    }
    if (state.caretakerToken) {
      request.headers.set('X-Caretaker-Token', state.caretakerToken);
    }
    return request;
  },
});

function extractDetail(errorBody: unknown, fallback: string): string {
  if (
    errorBody &&
    typeof errorBody === 'object' &&
    'detail' in errorBody &&
    typeof (errorBody as { detail: unknown }).detail === 'string'
  ) {
    return (errorBody as { detail: string }).detail;
  }
  return fallback;
}

async function runWithTimeout<T>(
  runner: (signal?: AbortSignal) => Promise<{ data?: T; error?: unknown; response: Response }>,
  timeoutMs: number,
): Promise<T> {
  const controller = new AbortController();
  let canAttachSignal = true;
  try {
    new Request('http://localhost', { signal: controller.signal });
  } catch {
    canAttachSignal = false;
  }

  let timer: ReturnType<typeof window.setTimeout> | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = window.setTimeout(() => {
      if (canAttachSignal) controller.abort('timeout');
      reject(
        new ApiError({
          status: 408,
          detail: 'Elder Care AI server is waking up from cold start. Please retry in a few seconds.',
          isTimeout: true,
        }),
      );
    }, timeoutMs);
  });

  try {
    const { data, error, response } = await Promise.race([
      runner(canAttachSignal ? controller.signal : undefined),
      timeoutPromise,
    ]);
    if (!response.ok || data === undefined) {
      throw new ApiError({
        status: response.status,
        detail: extractDetail(error, `Request failed with status ${response.status}.`),
      });
    }
    return data;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError({
        status: 408,
        detail: 'The request timed out while waiting for the server. Reconciling latest state.',
        isTimeout: true,
      });
    }
    throw new ApiError({
      status: 0,
      detail: 'Unable to reach Elder Care AI server. Check your connection and try again.',
      isNetworkError: true,
    });
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

async function withTimeoutSignal<T>(
  runner: (signal?: AbortSignal) => Promise<{ data?: T; error?: unknown; response: Response }>,
  optionsOrTimeout: number | RequestOptions = REQUEST_TIMEOUT_MS,
): Promise<T> {
  const options: RequestOptions =
    typeof optionsOrTimeout === 'number' ? { timeoutMs: optionsOrTimeout } : optionsOrTimeout;
  const timeoutMs = options.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const retryOnColdStart = options.retryOnColdStart ?? false;
  const maxAttempts = retryOnColdStart ? 2 : 1;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await runWithTimeout(runner, timeoutMs);
    } catch (err) {
      const canRetry =
        attempt < maxAttempts &&
        retryOnColdStart &&
        err instanceof ApiError &&
        RETRYABLE_COLD_START_STATUSES.has(err.status);
      if (!canRetry) throw err;
      const retryDelayMs = import.meta.env.MODE === 'test' ? 0 : 1200;
      if (retryDelayMs > 0) {
        await new Promise((resolve) => window.setTimeout(resolve, retryDelayMs));
      }
    }
  }
  throw new ApiError({
    status: 0,
    detail: 'Unable to reach Elder Care AI server after retry.',
    isNetworkError: true,
  });
}

export function registerAccount(body: RegisterRequest): Promise<AuthResponse> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/auth/register', { body, signal }),
  );
}

export function loginAccount(body: LoginRequest): Promise<AuthResponse> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/auth/login', { body, signal }),
  );
}

export function fetchCurrentAccount(): Promise<AccountSummaryOut> {
  return withTimeoutSignal(
    (signal) => apiClient.GET('/api/v1/auth/me', { signal }),
    { retryOnColdStart: true },
  );
}

export function authenticateFirebaseSession(
  body: FirebaseSessionRequest,
): Promise<AuthResponse> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/auth/firebase-session', { body, signal }),
  );
}

export function fetchFirebaseStatus(): Promise<FirebaseStatusOut> {
  return withTimeoutSignal(
    (signal) => apiClient.GET('/api/v1/system/firebase-status', { signal }),
    { retryOnColdStart: true },
  );
}

export function testFcmDispatch(body: FcmTestRequest): Promise<FcmTestOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/system/fcm-test', { body, signal }),
  );
}

export function syncFirestoreDatabase(householdId = 'home-1'): Promise<FirestoreSyncOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/system/sync-firestore', {
      params: { query: { household_id: householdId } },
      signal,
    }),
  );
}

export function listProfiles(householdId = 'home-1'): Promise<ProfileRecordOut[]> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/profiles', {
        params: { query: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function saveProfileIntake(body: ProfileIntakeRequest): Promise<ProfileRecordOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/profiles', { body, signal }),
  );
}

export function fetchToday(householdId: string): Promise<DayPlan> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/today', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function createTask(householdId: string, body: CreateTaskRequest): Promise<Task> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/tasks', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function updateTaskById(
  householdId: string,
  taskId: string,
  body: UpdateTaskRequest,
): Promise<Task> {
  return withTimeoutSignal((signal) =>
    apiClient.PATCH('/api/v1/households/{household_id}/tasks/{task_id}', {
      params: { path: { household_id: householdId, task_id: taskId } },
      body,
      signal,
    }),
  );
}

export function deleteTaskById(householdId: string, taskId: string): Promise<DeleteTaskOut> {
  return withTimeoutSignal((signal) =>
    apiClient.DELETE('/api/v1/households/{household_id}/tasks/{task_id}', {
      params: { path: { household_id: householdId, task_id: taskId } },
      signal,
    }),
  );
}

export function requestTaskHandover(
  householdId: string,
  taskId: string,
  body: Offer,
): Promise<Task> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/tasks/{task_id}/handovers', {
      params: { path: { household_id: householdId, task_id: taskId } },
      body,
      signal,
    }),
  );
}

export function respondToHandoverRequest(
  householdId: string,
  handoverId: string,
  body: Reply,
): Promise<Task> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/handovers/{handover_id}/response', {
      params: { path: { household_id: householdId, handover_id: handoverId } },
      body,
      signal,
    }),
  );
}

export function completeTaskById(
  householdId: string,
  taskId: string,
  body: Change,
): Promise<Task> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/tasks/{task_id}/complete', {
      params: { path: { household_id: householdId, task_id: taskId } },
      body,
      signal,
    }),
  );
}

export function listMembers(householdId: string): Promise<MemberDetail[]> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/members', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function inviteCaregiver(
  householdId: string,
  body: InviteCaregiverRequest,
): Promise<MemberDetail> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/members', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function revokeMemberAccess(householdId: string, memberId: string): Promise<MemberDetail> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/members/{member_id}/revoke', {
      params: { path: { household_id: householdId, member_id: memberId } },
      signal,
    }),
  );
}

export function listWellnessEntries(householdId: string): Promise<WellnessEntryOut[]> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/wellness', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function addWellnessEntry(
  householdId: string,
  body: WellnessCreateRequest,
): Promise<WellnessEntryOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/wellness', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function getRecordBook(householdId: string): Promise<RecordBookResponse> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/history', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function listSosAlerts(householdId: string): Promise<SosAlertOut[]> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/sos', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function triggerSosAlert(
  householdId: string,
  body: SosTriggerRequest,
): Promise<SosAlertOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/sos', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function chatHealthAssistant(
  householdId: string,
  body: AssistantChatRequest,
): Promise<AssistantChatResponse> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.POST('/api/v1/households/{household_id}/assistant/chat', {
        params: { path: { household_id: householdId } },
        body,
        signal,
      }),
    CHAT_TIMEOUT_MS,
  );
}

export function updateHouseholdSetup(
  householdId: string,
  body: HouseholdSetupRequest,
): Promise<HouseholdSetupOut> {
  return withTimeoutSignal((signal) =>
    apiClient.PUT('/api/v1/households/{household_id}/setup', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function fetchMumbaiTime(): Promise<MumbaiTimeOut> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/system/time', {
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function unlockCaretakerAccess(
  householdId: string,
  body: CaretakerUnlockRequest,
): Promise<CaretakerUnlockOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/caretaker-unlock', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function registerPushToken(
  householdId: string,
  body: DeviceTokenRegisterRequest,
): Promise<DeviceTokenOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/push-tokens', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function listEmergencies(householdId: string): Promise<EmergencyOut[]> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/v1/households/{household_id}/emergencies', {
        params: { path: { household_id: householdId } },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export function triggerEmergency(
  householdId: string,
  body: EmergencyTriggerRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies', {
      params: { path: { household_id: householdId } },
      body,
      signal,
    }),
  );
}

export function silenceEmergency(householdId: string, emergencyId: string): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/silence', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      signal,
    }),
  );
}

export function acknowledgeEmergency(
  householdId: string,
  emergencyId: string,
  body?: EmergencyActionRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/acknowledge', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      body: body ?? {},
      signal,
    }),
  );
}

export function resolveEmergency(
  householdId: string,
  emergencyId: string,
  body?: EmergencyActionRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/resolve', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      body: body ?? {},
      signal,
    }),
  );
}

export function respondEmergency(
  householdId: string,
  emergencyId: string,
  body?: EmergencyActionRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/respond', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      body: body ?? {},
      signal,
    }),
  );
}

export function cancelEmergency(
  householdId: string,
  emergencyId: string,
  body?: EmergencyActionRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/cancel', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      body: body ?? {},
      signal,
    }),
  );
}

export function stopEmergencySharing(
  householdId: string,
  emergencyId: string,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/stop-sharing', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      signal,
    }),
  );
}

export function updateEmergencyLocation(
  householdId: string,
  emergencyId: string,
  body: EmergencyLocationUpdateRequest,
): Promise<EmergencyOut> {
  return withTimeoutSignal((signal) =>
    apiClient.POST('/api/v1/households/{household_id}/emergencies/{emergency_id}/location', {
      params: { path: { household_id: householdId, emergency_id: emergencyId } },
      body,
      signal,
    }),
  );
}

export function getEmergencyByTracking(
  emergencyId: string,
  trackingToken?: string,
): Promise<EmergencyOut> {
  return withTimeoutSignal(
    (signal) =>
      apiClient.GET('/api/emergency/{emergency_id}', {
        params: {
          path: { emergency_id: emergencyId },
          query: trackingToken ? { track: trackingToken } : undefined,
        },
        signal,
      }),
    { retryOnColdStart: true },
  );
}

export async function postSimpleChat(body: SimpleChatRequest): Promise<SimpleChatResponse> {
  return withTimeoutSignal(
    (signal) => apiClient.POST('/api/chat', { body, signal }),
    CHAT_TIMEOUT_MS,
  );
}

export function getEmergencyWebSocketUrl(householdId: string): string {
  const state = useUIStore.getState();
  const origin =
    baseUrl && baseUrl.startsWith('http')
      ? baseUrl
      : typeof window !== 'undefined'
        ? window.location.origin
        : '';
  const wsBase = origin.replace(/^http/i, 'ws').replace(/\/$/, '');
  const params = new URLSearchParams();
  if (state.sessionToken) {
    params.set('token', state.sessionToken);
  } else if (import.meta.env.DEV) {
    params.set('demo_actor', state.demoActorId);
  }
  if (state.consumerMode) {
    params.set('consumer_mode', 'locked');
  }
  if (state.caretakerToken) {
    params.set('caretaker_token', state.caretakerToken);
  }
  return `${wsBase}/api/v1/ws/households/${encodeURIComponent(householdId)}/emergencies?${params.toString()}`;
}
