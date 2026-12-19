import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  completeTaskById,
  fetchToday,
  requestTaskHandover,
  respondToHandoverRequest,
} from '@/api/client';
import { useAuth } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';
import type { Change, Offer, Reply } from '@/types/domain';

export const DEFAULT_HOUSEHOLD_ID = 'home-1';

export function todayQueryKey(householdId: string, actorScope: string) {
  return ['household', householdId, 'today', actorScope] as const;
}

export function useActorScope(): string {
  const { user } = useAuth();
  const demoActorId = useUIStore((s) => s.demoActorId);
  if (user?.uid) {
    return user.uid;
  }
  return import.meta.env.DEV ? demoActorId : 'anonymous';
}

export function useTodayPlan(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();

  return useQuery({
    queryKey: todayQueryKey(householdId, actorScope),
    queryFn: () => fetchToday(householdId),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: (failureCount, error) => {
      if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) {
        return false;
      }
      return failureCount < 1;
    },
  });
}

export function useTaskMutations(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const queryClient = useQueryClient();
  const actorScope = useActorScope();
  const addToast = useUIStore((s) => s.addToast);
  const queryKey = todayQueryKey(householdId, actorScope);

  const invalidateHousehold = () =>
    queryClient.invalidateQueries({ queryKey: ['household', householdId] });

  const handleWriteError = async (error: unknown, fallbackTitle: string) => {
    if (error instanceof ApiError && (error.status === 409 || error.isTimeout)) {
      await invalidateHousehold();
      addToast({
        title: error.status === 409 ? 'Schedule updated elsewhere' : 'Sync check needed',
        description: error.detail,
        variant: 'warning',
      });
      return;
    }

    const message =
      error instanceof ApiError
        ? error.detail
        : error instanceof Error
          ? error.message
          : 'Could not save changes.';

    addToast({
      title: fallbackTitle,
      description: message,
      variant: 'error',
    });
  };

  const requestHandover = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Offer }) =>
      requestTaskHandover(householdId, taskId, body),
    retry: false,
    onSuccess: async (updatedTask) => {
      await queryClient.invalidateQueries({ queryKey });
      addToast({
        title: 'Handover requested',
        description: `${updatedTask.title} offered to ${updatedTask.pending_handover?.recipient.name ?? 'caregiver'}. You remain responsible until they accept.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not request handover'),
  });

  const respondHandover = useMutation({
    mutationFn: ({ handoverId, body }: { handoverId: string; body: Reply }) =>
      respondToHandoverRequest(householdId, handoverId, body),
    retry: false,
    onSuccess: async (updatedTask, variables) => {
      await queryClient.invalidateQueries({ queryKey });
      const accepted = variables.body.decision === 'accept';
      addToast({
        title: accepted ? 'Handover accepted' : 'Handover declined',
        description: accepted
          ? `You are now responsible for "${updatedTask.title}".`
          : `${updatedTask.owner.name} remains responsible for "${updatedTask.title}".`,
        variant: accepted ? 'success' : 'info',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not respond to handover'),
  });

  const completeTask = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Change }) =>
      completeTaskById(householdId, taskId, body),
    retry: false,
    onSuccess: async (updatedTask) => {
      await queryClient.invalidateQueries({ queryKey });
      addToast({
        title: 'Task completed',
        description: `"${updatedTask.title}" marked done by ${updatedTask.owner.name}.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not complete task'),
  });

  return {
    requestHandover,
    respondHandover,
    completeTask,
    invalidateHousehold,
  };
}
