import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  addWellnessEntry,
  completeTaskById,
  createTask,
  fetchFirebaseStatus,
  fetchToday,
  getRecordBook,
  inviteCaregiver,
  listMembers,
  listProfiles,
  listSosAlerts,
  listWellnessEntries,
  requestTaskHandover,
  respondToHandoverRequest,
  revokeMemberAccess,
  saveProfileIntake,
  syncFirestoreDatabase,
  testFcmDispatch,
  triggerSosAlert,
  updateHouseholdSetup,
} from '@/api/client';
import { useAuth } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';
import type {
  Change,
  CreateTaskRequest,
  FcmTestRequest,
  HouseholdSetupRequest,
  InviteCaregiverRequest,
  Offer,
  ProfileIntakeRequest,
  Reply,
  SosTriggerRequest,
  WellnessCreateRequest,
} from '@/types/domain';

export const DEFAULT_HOUSEHOLD_ID = 'home-1';

export function todayQueryKey(householdId: string, actorScope: string) {
  return ['household', householdId, 'today', actorScope] as const;
}

export function useActorScope(): string {
  const { user, account } = useAuth();
  const demoActorId = useUIStore((s) => s.demoActorId);
  if (account?.id) return account.id;
  if (user?.uid) return user.uid;
  return import.meta.env.DEV ? demoActorId : 'anonymous';
}

const DEFAULT_RETRY = (failureCount: number, error: unknown) => {
  if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) {
    return false;
  }
  return failureCount < 1;
};

export function useTodayPlan(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: todayQueryKey(householdId, actorScope),
    queryFn: () => fetchToday(householdId),
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
    retry: DEFAULT_RETRY,
  });
}

export function useMembers(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', householdId, 'members', actorScope],
    queryFn: () => listMembers(householdId),
    retry: DEFAULT_RETRY,
  });
}

export function useWellnessEntries(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', householdId, 'wellness', actorScope],
    queryFn: () => listWellnessEntries(householdId),
    retry: DEFAULT_RETRY,
  });
}

export function useRecordBook(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', householdId, 'history', actorScope],
    queryFn: () => getRecordBook(householdId),
    retry: DEFAULT_RETRY,
  });
}

export function useSosAlerts(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', householdId, 'sos', actorScope],
    queryFn: () => listSosAlerts(householdId),
    retry: DEFAULT_RETRY,
  });
}

export function useFirebaseStatus() {
  return useQuery({
    queryKey: ['system', 'firebase-status'],
    queryFn: fetchFirebaseStatus,
    retry: false,
  });
}

export function useProfiles(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', householdId, 'profiles', actorScope],
    queryFn: () => listProfiles(householdId),
    retry: DEFAULT_RETRY,
  });
}

export function useTaskMutations(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const queryClient = useQueryClient();
  const addToast = useUIStore((s) => s.addToast);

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

    addToast({ title: fallbackTitle, description: message, variant: 'error' });
  };

  const createTaskMutation = useMutation({
    mutationFn: (body: CreateTaskRequest) => createTask(householdId, body),
    retry: false,
    onSuccess: async (task) => {
      await invalidateHousehold();
      addToast({
        title: 'Task scheduled',
        description: `"${task.title}" assigned to ${task.owner.name}.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not schedule task'),
  });

  const requestHandover = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Offer }) =>
      requestTaskHandover(householdId, taskId, body),
    retry: false,
    onSuccess: async (updatedTask) => {
      await invalidateHousehold();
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
      await invalidateHousehold();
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
      await invalidateHousehold();
      addToast({
        title: 'Task completed',
        description: `"${updatedTask.title}" marked done by ${updatedTask.owner.name}.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not complete task'),
  });

  const inviteMember = useMutation({
    mutationFn: (body: InviteCaregiverRequest) => inviteCaregiver(householdId, body),
    retry: false,
    onSuccess: async (member) => {
      await invalidateHousehold();
      addToast({
        title: 'Caregiver invited',
        description: `${member.name} added to your household care circle.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not invite caregiver'),
  });

  const revokeMember = useMutation({
    mutationFn: (memberId: string) => revokeMemberAccess(householdId, memberId),
    retry: false,
    onSuccess: async (member) => {
      await invalidateHousehold();
      addToast({
        title: 'Access revoked',
        description: `${member.name} can no longer view household care records.`,
        variant: 'info',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not revoke access'),
  });

  const addWellness = useMutation({
    mutationFn: (body: WellnessCreateRequest) => addWellnessEntry(householdId, body),
    retry: false,
    onSuccess: async () => {
      await invalidateHousehold();
      addToast({
        title: 'Wellness diary updated',
        description: 'Note encrypted and hashed in the household record book.',
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not save wellness entry'),
  });

  const triggerSos = useMutation({
    mutationFn: (body: SosTriggerRequest) => triggerSosAlert(householdId, body),
    retry: false,
    onSuccess: async (alert) => {
      await invalidateHousehold();
      addToast({
        title: 'SOS alert logged',
        description: `Status: ${alert.delivery_status}`,
        variant: 'warning',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not send SOS alert'),
  });

  const saveProfile = useMutation({
    mutationFn: (body: ProfileIntakeRequest) => saveProfileIntake(body),
    retry: false,
    onSuccess: async (profile) => {
      await invalidateHousehold();
      addToast({
        title: 'Profile & credentials saved',
        description: profile.firestore_synced
          ? 'Saved to SQL database and synced to Firestore.'
          : 'Saved securely to database with encrypted notes.',
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not save profile'),
  });

  const probeFcm = useMutation({
    mutationFn: (body: FcmTestRequest) => testFcmDispatch(body),
    retry: false,
    onSuccess: (res) => {
      addToast({
        title: res.success ? 'FCM check succeeded' : 'FCM check returned an error',
        description: res.detail,
        variant: res.success ? 'success' : 'warning',
      });
    },
    onError: (err) => handleWriteError(err, 'FCM check failed'),
  });

  const syncFirestore = useMutation({
    mutationFn: () => syncFirestoreDatabase(householdId),
    retry: false,
    onSuccess: async (res) => {
      await queryClient.invalidateQueries({ queryKey: ['system', 'firebase-status'] });
      await invalidateHousehold();
      addToast({
        title: res.synced ? 'Firestore synchronized' : 'Firestore sync skipped',
        description: res.detail,
        variant: res.synced ? 'success' : 'warning',
      });
    },
    onError: (err) => handleWriteError(err, 'Firestore sync failed'),
  });

  const updateSetup = useMutation({
    mutationFn: (body: HouseholdSetupRequest) => updateHouseholdSetup(householdId, body),
    retry: false,
    onSuccess: async (res) => {
      await invalidateHousehold();
      addToast({
        title: `Personalized for ${res.elder_name}`,
        description: `${res.household_name} updated across all care screens.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not save household setup'),
  });

  return {
    createTaskMutation,
    requestHandover,
    respondHandover,
    completeTask,
    inviteMember,
    revokeMember,
    addWellness,
    triggerSos,
    saveProfile,
    probeFcm,
    syncFirestore,
    updateSetup,
    invalidateHousehold,
  };
}
