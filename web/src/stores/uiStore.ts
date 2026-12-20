import { create } from 'zustand';
import type { AppLanguage } from '@/i18n/translations';
import type {
  AccountSummaryOut,
  DemoActorId,
  EmergencyOut,
  ThemeMode,
  ToastItem,
  ToastVariant,
} from '@/types/domain';

export const DEMO_DEFAULT_CLOCK = '2027-01-10T15:00:00+05:30';

function currentIstIsoString(): string {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+05:30`;
}

interface UIState {
  theme: ThemeMode;
  language: AppLanguage;
  elderLargeText: boolean;
  toasts: ToastItem[];
  sessionToken: string | null;
  sessionAccount: AccountSummaryOut | null;
  consumerMode: boolean;
  caretakerToken: string | null;
  demoActorId: DemoActorId;
  demoClockIso: string;
  timeSource: 'google-ist' | 'server-ist' | 'demo-fixed';
  indiaOffsetMs: number;
  soundEnabled: boolean;
  soundBlockedReason: string | null;
  pushPermission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
  emergencies: EmergencyOut[];
  localSilencedIds: string[];
  wsConnected: boolean;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: AppLanguage) => void;
  setElderLargeText: (large: boolean) => void;
  setSession: (token: string, account: AccountSummaryOut) => void;
  clearSession: () => void;
  enterConsumerMode: () => void;
  unlockCaretakerVault: (token: string) => void;
  lockCaretakerVault: () => void;
  addToast: (toast: { title: string; description?: string; variant?: ToastVariant }) => void;
  dismissToast: (id: string) => void;
  setDemoActorId: (id: DemoActorId) => void;
  setDemoClockIso: (iso: string) => void;
  setIndiaTimeSync: (offsetMs: number, source: 'google-ist' | 'server-ist') => void;
  setSoundStatus: (enabled: boolean, blockedReason?: string | null) => void;
  setPushStatus: (permission: NotificationPermission | 'unsupported', fcmToken?: string | null) => void;
  setEmergencies: (items: EmergencyOut[]) => void;
  upsertEmergency: (item: EmergencyOut) => void;
  silenceEmergencyLocally: (emergencyId: string) => void;
  setWsConnected: (connected: boolean) => void;
}

const isUnitTestMode = import.meta.env.MODE === 'test';
const CONSUMER_LOCK_KEY = 'eldercare_consumer_lock';
const SESSION_TOKEN_KEY = 'eldercare_session_token';

function readSessionToken(): string | null {
  if (isUnitTestMode || typeof window === 'undefined') return null;
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeSessionToken(token: string | null): void {
  if (isUnitTestMode || typeof window === 'undefined') return;
  try {
    if (token) {
      window.sessionStorage.setItem(SESSION_TOKEN_KEY, token);
    } else {
      window.sessionStorage.removeItem(SESSION_TOKEN_KEY);
    }
  } catch {
    return;
  }
}

function readConsumerLockFlag(): boolean {
  if (isUnitTestMode || typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(CONSUMER_LOCK_KEY) === '1';
  } catch {
    return false;
  }
}

function writeConsumerLockFlag(locked: boolean): void {
  if (typeof window === 'undefined') return;
  try {
    if (locked) {
      window.sessionStorage.setItem(CONSUMER_LOCK_KEY, '1');
    } else {
      window.sessionStorage.removeItem(CONSUMER_LOCK_KEY);
    }
  } catch {
    return;
  }
}

export const useUIStore = create<UIState>((set) => ({
  theme: 'light',
  language: 'en',
  elderLargeText: false,
  toasts: [],
  sessionToken: readSessionToken(),
  sessionAccount: null,
  consumerMode: readConsumerLockFlag(),
  caretakerToken: null,
  demoActorId: 'mem-1',
  demoClockIso: isUnitTestMode ? DEMO_DEFAULT_CLOCK : currentIstIsoString(),
  timeSource: isUnitTestMode ? 'demo-fixed' : 'server-ist',
  indiaOffsetMs: 0,
  soundEnabled: false,
  soundBlockedReason: null,
  pushPermission:
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  fcmToken: null,
  emergencies: [],
  localSilencedIds: [],
  wsConnected: false,

  setTheme: (theme) => set({ theme }),
  setLanguage: (language) => set({ language }),
  setElderLargeText: (elderLargeText) => set({ elderLargeText }),
  setSession: (sessionToken, sessionAccount) => {
    writeSessionToken(sessionToken);
    set({
      sessionToken,
      sessionAccount,
      language: sessionAccount.preferred_language,
    });
  },
  clearSession: () => {
    writeSessionToken(null);
    set({ sessionToken: null, sessionAccount: null, caretakerToken: null, emergencies: [] });
  },
  enterConsumerMode: () => {
    writeConsumerLockFlag(true);
    set({ consumerMode: true, caretakerToken: null });
  },
  unlockCaretakerVault: (caretakerToken) => {
    writeConsumerLockFlag(false);
    set({ consumerMode: false, caretakerToken });
  },
  lockCaretakerVault: () => {
    writeConsumerLockFlag(true);
    set({ consumerMode: true, caretakerToken: null });
  },
  addToast: ({ title, description, variant = 'info' }) => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    set((state) => ({
      toasts: [...state.toasts, { id, title, description, variant }],
    }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((state) => ({
          toasts: state.toasts.filter((item) => item.id !== id),
        }));
      }, 4500);
    }
  },
  dismissToast: (id) =>
    set((state) => ({
      toasts: state.toasts.filter((item) => item.id !== id),
    })),
  setDemoActorId: (demoActorId) => set({ demoActorId }),
  setDemoClockIso: (demoClockIso) => set({ demoClockIso }),
  setIndiaTimeSync: (indiaOffsetMs, timeSource) => set({ indiaOffsetMs, timeSource }),
  setSoundStatus: (soundEnabled, soundBlockedReason = null) =>
    set({ soundEnabled, soundBlockedReason }),
  setPushStatus: (pushPermission, fcmToken) =>
    set((state) => ({
      pushPermission,
      fcmToken: fcmToken !== undefined ? fcmToken : state.fcmToken,
    })),
  setEmergencies: (emergencies) => set({ emergencies }),
  upsertEmergency: (item) =>
    set((state) => {
      const idx = state.emergencies.findIndex((e) => e.id === item.id);
      if (idx === -1) {
        return { emergencies: [item, ...state.emergencies] };
      }
      const next = [...state.emergencies];
      next[idx] = item;
      return { emergencies: next };
    }),
  silenceEmergencyLocally: (emergencyId) =>
    set((state) => ({
      localSilencedIds: state.localSilencedIds.includes(emergencyId)
        ? state.localSilencedIds
        : [...state.localSilencedIds, emergencyId],
    })),
  setWsConnected: (wsConnected) => set({ wsConnected }),
}));
