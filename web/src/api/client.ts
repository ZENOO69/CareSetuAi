import createClient from 'openapi-fetch';
import type { paths } from '@/api/schema';
import type { Change, DayPlan, Offer, Reply, Task } from '@/types/domain';
import { getFirebaseIdToken } from '@/services/firebase/auth';
import { useUIStore } from '@/stores/uiStore';

const REQUEST_TIMEOUT_MS = 10_000;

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

const baseUrl =
  import.meta.env.MODE === 'test'
    ? 'http://localhost'
    : import.meta.env.DEV && !import.meta.env.VITE_USE_LIVE_API
      ? ''
      : (import.meta.env.VITE_API_BASE_URL ?? '');

export const apiClient = createClient<paths>({
  baseUrl,
  fetch: (request) => globalThis.fetch(request),
});

apiClient.use({
  async onRequest({ request }) {
    const token = await getFirebaseIdToken();
    if (token) {
      request.headers.set('Authorization', `Bearer ${token}`);
    }
    if (import.meta.env.DEV) {
      const actorId = useUIStore.getState().demoActorId;
      request.headers.set('X-Demo-Actor', actorId);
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

async function withTimeoutSignal<T>(
  runner: (signal?: AbortSignal) => Promise<{ data?: T; error?: unknown; response: Response }>,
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
      if (canAttachSignal) {
        controller.abort('timeout');
      }
      reject(
        new ApiError({
          status: 408,
          detail: 'The request timed out. Refreshing from the server to reconcile current state.',
          isTimeout: true,
        }),
      );
    }, REQUEST_TIMEOUT_MS);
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
    if (err instanceof ApiError) {
      throw err;
    }
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new ApiError({
        status: 408,
        detail: 'The request timed out. Refreshing from the server to reconcile current state.',
        isTimeout: true,
      });
    }
    throw new ApiError({
      status: 0,
      detail: 'Unable to reach CareSetu server. Check your connection and try again.',
      isNetworkError: true,
    });
  } finally {
    if (timer !== undefined) {
      window.clearTimeout(timer);
    }
  }
}

export function fetchToday(householdId: string): Promise<DayPlan> {
  return withTimeoutSignal((signal) =>
    apiClient.GET('/api/v1/households/{household_id}/today', {
      params: { path: { household_id: householdId } },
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
