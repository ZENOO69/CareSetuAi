import { collection, doc, getFirestore, onSnapshot, orderBy, query } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, onMessage } from 'firebase/messaging';
import { registerPushToken } from '@/api/client';
import { getFirebaseApp, getFirebaseAuth, isFirebaseConfigured } from './config';
import type { EmergencyOut } from '@/types/domain';

function canUseRealtimeFirebase(requireSignedInUser: boolean): boolean {
  const isMockOrTestMode =
    import.meta.env.MODE === 'test' ||
    (import.meta.env.DEV && import.meta.env.VITE_USE_LIVE_API !== 'true');
  if (isMockOrTestMode || !isFirebaseConfigured) {
    return false;
  }
  if (requireSignedInUser && !getFirebaseAuth()?.currentUser) {
    return false;
  }
  return true;
}

export async function requestPushPermissionAndRegister(
  householdId: string,
  memberId?: string,
): Promise<{
  permission: NotificationPermission | 'unsupported';
  fcmToken: string | null;
  detail: string;
}> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      permission: 'unsupported',
      fcmToken: null,
      detail: 'Browser notifications are not supported in this browser.',
    };
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    return {
      permission,
      fcmToken: null,
      detail: 'Notification permission was denied by the browser.',
    };
  }

  let registration: ServiceWorkerRegistration | undefined;
  if ('serviceWorker' in navigator) {
    try {
      registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    } catch {
      registration = undefined;
    }
  }

  const vapidKey = (import.meta.env.VITE_FIREBASE_VAPID_KEY as string | undefined)?.trim();
  const app = getFirebaseApp();
  if (app && vapidKey && (await isSupported())) {
    try {
      const messaging = getMessaging(app);
      const token = await getToken(messaging, {
        vapidKey,
        serviceWorkerRegistration: registration,
      });
      if (token) {
        await registerPushToken(householdId, {
          token,
          platform: 'web-fcm',
          member_id: memberId,
        });
        return {
          permission,
          fcmToken: token,
          detail: 'FCM browser push token registered with backend.',
        };
      }
    } catch (err) {
      return {
        permission,
        fcmToken: null,
        detail: err instanceof Error ? `FCM setup issue: ${err.message}` : 'Could not acquire FCM token.',
      };
    }
  }

  return {
    permission,
    fcmToken: null,
    detail: vapidKey
      ? 'Browser notifications enabled (WebSocket live fallback active).'
      : 'Browser alerts allowed. Set VITE_FIREBASE_VAPID_KEY in web/.env.local for background FCM delivery when tabs are closed.',
  };
}

export async function subscribeForegroundPush(
  onAlert: (title: string, body: string) => void,
): Promise<() => void> {
  if (!canUseRealtimeFirebase(false)) return () => undefined;
  const app = getFirebaseApp();
  if (!app || !(await isSupported())) return () => undefined;
  try {
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      onAlert(
        payload.notification?.title ?? 'EMERGENCY ALERT — Elder Care AI',
        payload.notification?.body ?? 'Emergency update received.',
      );
    });
  } catch {
    return () => undefined;
  }
}

export function subscribeFirestoreEmergencies(
  householdId: string,
  onItems: (items: EmergencyOut[]) => void,
): () => void {
  if (!canUseRealtimeFirebase(true)) return () => undefined;
  const app = getFirebaseApp();
  if (!app) return () => undefined;

  try {
    const fs = getFirestore(app);
    const q = query(
      collection(fs, `households/${householdId}/emergencies`),
      orderBy('created_at', 'desc'),
    );
    return onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => d.data() as EmergencyOut);
        if (items.length > 0) onItems(items);
      },
      () => {
        return;
      },
    );
  } catch {
    return () => undefined;
  }
}

export function subscribeFirestoreSchedule(
  householdId: string,
  onScheduleChanged: () => void,
): () => void {
  if (!canUseRealtimeFirebase(true)) return () => undefined;
  const app = getFirebaseApp();
  if (!app) return () => undefined;

  try {
    const fs = getFirestore(app);
    let initialTasks = true;
    const unsubTasks = onSnapshot(
      collection(fs, `households/${householdId}/tasks`),
      () => {
        if (initialTasks) {
          initialTasks = false;
          return;
        }
        onScheduleChanged();
      },
      () => {
        return;
      },
    );
    let initialHousehold = true;
    const unsubHousehold = onSnapshot(
      doc(fs, `households/${householdId}`),
      () => {
        if (initialHousehold) {
          initialHousehold = false;
          return;
        }
        onScheduleChanged();
      },
      () => {
        return;
      },
    );
    return () => {
      unsubTasks();
      unsubHousehold();
    };
  } catch {
    return () => undefined;
  }
}
