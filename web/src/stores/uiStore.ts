import { create } from 'zustand';
import type { AppLanguage } from '@/i18n/translations';
import type {
  AccountSummaryOut,
  DemoActorId,
  ThemeMode,
  ToastItem,
  ToastVariant,
} from '@/types/domain';

interface UIState {
  theme: ThemeMode;
  language: AppLanguage;
  elderLargeText: boolean;
  toasts: ToastItem[];
  /** In-memory session token & account (never persisted to localStorage) */
  sessionToken: string | null;
  sessionAccount: AccountSummaryOut | null;
  /** Development-only demo actor selection when no account session is active */
  demoActorId: DemoActorId;
  demoClockIso: string;
  setTheme: (theme: ThemeMode) => void;
  setLanguage: (language: AppLanguage) => void;
  setElderLargeText: (large: boolean) => void;
  setSession: (token: string, account: AccountSummaryOut) => void;
  clearSession: () => void;
  addToast: (toast: { title: string; description?: string; variant?: ToastVariant }) => void;
  dismissToast: (id: string) => void;
  setDemoActorId: (id: DemoActorId) => void;
  setDemoClockIso: (iso: string) => void;
}

export const DEMO_DEFAULT_CLOCK = '2027-01-10T15:00:00+05:30';

export const useUIStore = create<UIState>((set) => ({
  theme: 'light',
  language: 'en',
  elderLargeText: false,
  toasts: [],
  sessionToken: null,
  sessionAccount: null,
  demoActorId: 'mem-1',
  demoClockIso: DEMO_DEFAULT_CLOCK,
  setTheme: (theme) => set({ theme }),
  setLanguage: (language) => set({ language }),
  setElderLargeText: (elderLargeText) => set({ elderLargeText }),
  setSession: (sessionToken, sessionAccount) =>
    set({
      sessionToken,
      sessionAccount,
      language: sessionAccount.preferred_language,
    }),
  clearSession: () => set({ sessionToken: null, sessionAccount: null }),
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
}));
