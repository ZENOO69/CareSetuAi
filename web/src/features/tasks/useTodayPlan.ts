import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ApiError,
  acknowledgeEmergency,
  addWellnessEntry,
  cancelEmergency,
  completeTaskById,
  createTask,
  deleteTaskById,
  fetchFirebaseStatus,
  fetchToday,
  getRecordBook,
  inviteCaregiver,
  listEmergencies,
  listMembers,
  listProfiles,
  listSosAlerts,
  listWellnessEntries,
  requestTaskHandover,
  resolveEmergency,
  respondEmergency,
  respondToHandoverRequest,
  revokeMemberAccess,
  saveProfileIntake,
  silenceEmergency,
  stopEmergencySharing,
  syncFirestoreDatabase,
  testFcmDispatch,
  triggerEmergency,
  triggerSosAlert,
  updateHouseholdSetup,
  updateTaskById,
} from '@/api/client';
import { useAuth } from '@/features/auth/useAuth';
import { useUIStore } from '@/stores/uiStore';
import type {
  Change,
  CreateTaskRequest,
  EmergencyActionRequest,
  EmergencyTriggerRequest,
  FcmTestRequest,
  HouseholdSetupRequest,
  InviteCaregiverRequest,
  Offer,
  ProfileIntakeRequest,
  Reply,
  SosTriggerRequest,
  UpdateTaskRequest,
  WellnessCreateRequest,
} from '@/types/domain';

export const DEFAULT_HOUSEHOLD_ID = 'home-1';

export function useActiveHouseholdId(householdId: string = DEFAULT_HOUSEHOLD_ID): string {
  const { account } = useAuth();
  if (householdId && householdId !== DEFAULT_HOUSEHOLD_ID) {
    return householdId;
  }
  return account?.household_id?.trim() || DEFAULT_HOUSEHOLD_ID;
}

export function useCanQueryHousehold(): boolean {
  const { account } = useAuth();
  const isMockOrTestMode =
    import.meta.env.MODE === 'test' ||
    (import.meta.env.DEV && import.meta.env.VITE_USE_LIVE_API !== 'true');
  if (isMockOrTestMode) {
    return true;
  }
  return Boolean(account?.household_id);
}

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
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  const wsConnected = useUIStore((s) => s.wsConnected);
  return useQuery({
    queryKey: todayQueryKey(activeHouseholdId, actorScope),
    queryFn: () => fetchToday(activeHouseholdId),
    enabled: canQuery,
    staleTime: 1_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: wsConnected ? 15_000 : 2_000,
    refetchIntervalInBackground: false,
    retry: DEFAULT_RETRY,
  });
}

export function useMembers(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'members', actorScope],
    queryFn: () => listMembers(activeHouseholdId),
    enabled: canQuery,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    retry: DEFAULT_RETRY,
  });
}

export function useWellnessEntries(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'wellness', actorScope],
    queryFn: () => listWellnessEntries(activeHouseholdId),
    enabled: canQuery,
    retry: DEFAULT_RETRY,
  });
}

export function useRecordBook(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'history', actorScope],
    queryFn: () => getRecordBook(activeHouseholdId),
    enabled: canQuery,
    retry: DEFAULT_RETRY,
  });
}

export function useSosAlerts(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'sos', actorScope],
    queryFn: () => listSosAlerts(activeHouseholdId),
    enabled: canQuery,
    retry: DEFAULT_RETRY,
  });
}

export function useEmergencies(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'emergencies', actorScope, consumerMode, Boolean(caretakerToken)],
    queryFn: () => listEmergencies(activeHouseholdId),
    enabled: canQuery && (!consumerMode || Boolean(caretakerToken)),
    retry: DEFAULT_RETRY,
  });
}

export function useEmergencyMutations(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const queryClient = useQueryClient();
  const addToast = useUIStore((s) => s.addToast);
  const upsertEmergency = useUIStore((s) => s.upsertEmergency);

  const syncEmergency = async (item: Awaited<ReturnType<typeof triggerEmergency>>) => {
    upsertEmergency(item);
    await queryClient.invalidateQueries({ queryKey: ['household', activeHouseholdId] });
  };

  const triggerEmergencyMut = useMutation({
    mutationFn: (body: EmergencyTriggerRequest) => triggerEmergency(activeHouseholdId, body),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: item.is_simulation ? 'Simulated Emergency Active' : 'EMERGENCY ALERT SENT',
        description: `${item.elderly_person_name}: ${item.reason}`,
        variant: 'warning',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not trigger emergency',
        description: err instanceof Error ? err.message : 'Please try again or call 108/112.',
        variant: 'error',
      });
    },
  });

  const silenceEmergencyMut = useMutation({
    mutationFn: (emergencyId: string) => silenceEmergency(activeHouseholdId, emergencyId),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Alarm silenced on this device',
        description: 'Emergency remains ACTIVE until acknowledged or marked safe.',
        variant: 'info',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not silence alarm',
        description: err instanceof Error ? err.message : 'Unable to silence emergency alert.',
        variant: 'error',
      });
    },
  });

  const acknowledgeEmergencyMut = useMutation({
    mutationFn: ({ emergencyId, body }: { emergencyId: string; body?: EmergencyActionRequest }) =>
      acknowledgeEmergency(activeHouseholdId, emergencyId, body),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Emergency acknowledged',
        description: `${item.acknowledged_by_name ?? 'Caregiver'} took ownership in ${item.response_time_seconds ?? 0}s.`,
        variant: 'info',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not acknowledge alert',
        description: err instanceof Error ? err.message : 'Caregiver role required.',
        variant: 'error',
      });
    },
  });

  const resolveEmergencyMut = useMutation({
    mutationFn: ({ emergencyId, body }: { emergencyId: string; body?: EmergencyActionRequest }) =>
      resolveEmergency(activeHouseholdId, emergencyId, body),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Marked as Safe — Resolved',
        description: `${item.elderly_person_name} marked safe (${item.resolution_time_seconds ?? 0}s).`,
        variant: 'success',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not mark safe',
        description: err instanceof Error ? err.message : 'Caregiver role required.',
        variant: 'error',
      });
    },
  });

  const respondEmergencyMut = useMutation({
    mutationFn: ({ emergencyId, body }: { emergencyId: string; body?: EmergencyActionRequest }) =>
      respondEmergency(activeHouseholdId, emergencyId, body),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Help On The Way',
        description: `${item.responding_by_name ?? 'Caregiver'} is heading to ${item.elderly_person_name}.`,
        variant: 'info',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not confirm response',
        description: err instanceof Error ? err.message : 'Caregiver role required.',
        variant: 'error',
      });
    },
  });

  const cancelEmergencyMut = useMutation({
    mutationFn: ({ emergencyId, body }: { emergencyId: string; body?: EmergencyActionRequest }) =>
      cancelEmergency(activeHouseholdId, emergencyId, body),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Accidental Alert Cancelled',
        description: 'Emergency closed and GPS tracking stopped cleanly.',
        variant: 'info',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not cancel alert',
        description: err instanceof Error ? err.message : 'Unable to cancel alert.',
        variant: 'error',
      });
    },
  });

  const stopSharingMut = useMutation({
    mutationFn: (emergencyId: string) => stopEmergencySharing(activeHouseholdId, emergencyId),
    retry: false,
    onSuccess: async (item) => {
      await syncEmergency(item);
      addToast({
        title: 'Location sharing stopped',
        description: 'Live GPS tracking stopped cleanly.',
        variant: 'info',
      });
    },
    onError: (err) => {
      addToast({
        title: 'Could not stop location sharing',
        description: err instanceof Error ? err.message : 'Unable to stop sharing.',
        variant: 'error',
      });
    },
  });

  return {
    triggerEmergencyMut,
    silenceEmergencyMut,
    acknowledgeEmergencyMut,
    respondEmergencyMut,
    resolveEmergencyMut,
    cancelEmergencyMut,
    stopSharingMut,
  };
}

export function useFirebaseStatus() {
  return useQuery({
    queryKey: ['system', 'firebase-status'],
    queryFn: fetchFirebaseStatus,
    retry: false,
  });
}

export function useProfiles(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const actorScope = useActorScope();
  return useQuery({
    queryKey: ['household', activeHouseholdId, 'profiles', actorScope],
    queryFn: () => listProfiles(activeHouseholdId),
    enabled: canQuery,
    retry: DEFAULT_RETRY,
  });
}

export function useTaskMutations(householdId: string = DEFAULT_HOUSEHOLD_ID) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const queryClient = useQueryClient();
  const addToast = useUIStore((s) => s.addToast);

  const invalidateHousehold = () =>
    queryClient.invalidateQueries({ queryKey: ['household', activeHouseholdId] });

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
    mutationFn: (body: CreateTaskRequest) => createTask(activeHouseholdId, body),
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

  const updateTaskMutation = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: UpdateTaskRequest }) =>
      updateTaskById(activeHouseholdId, taskId, body),
    retry: false,
    onSuccess: async (task) => {
      await invalidateHousehold();
      addToast({
        title: 'Task updated',
        description: `"${task.title}" saved and synchronized.`,
        variant: 'success',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not update task'),
  });

  const deleteTaskMutation = useMutation({
    mutationFn: (taskId: string) => deleteTaskById(activeHouseholdId, taskId),
    retry: false,
    onSuccess: async () => {
      await invalidateHousehold();
      addToast({
        title: 'Task deleted',
        description: 'Removed from household schedule and synchronized.',
        variant: 'info',
      });
    },
    onError: (err) => handleWriteError(err, 'Could not delete task'),
  });

  const requestHandover = useMutation({
    mutationFn: ({ taskId, body }: { taskId: string; body: Offer }) =>
      requestTaskHandover(activeHouseholdId, taskId, body),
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
      respondToHandoverRequest(activeHouseholdId, handoverId, body),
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
      completeTaskById(activeHouseholdId, taskId, body),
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
    mutationFn: (body: InviteCaregiverRequest) => inviteCaregiver(activeHouseholdId, body),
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
    mutationFn: (memberId: string) => revokeMemberAccess(activeHouseholdId, memberId),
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
    mutationFn: (body: WellnessCreateRequest) => addWellnessEntry(activeHouseholdId, body),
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
    mutationFn: (body: SosTriggerRequest) => triggerSosAlert(activeHouseholdId, body),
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
    mutationFn: () => syncFirestoreDatabase(activeHouseholdId),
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
    mutationFn: (body: HouseholdSetupRequest) => updateHouseholdSetup(activeHouseholdId, body),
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
    updateTaskMutation,
    deleteTaskMutation,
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
