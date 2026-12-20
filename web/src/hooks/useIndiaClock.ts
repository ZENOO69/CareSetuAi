import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchMumbaiTime, getEmergencyWebSocketUrl, listEmergencies } from '@/api/client';
import {
  DEFAULT_HOUSEHOLD_ID,
  useActiveHouseholdId,
  useActorScope,
  useCanQueryHousehold,
} from '@/features/tasks/useTodayPlan';
import {
  subscribeFirestoreEmergencies,
  subscribeFirestoreSchedule,
  subscribeForegroundPush,
} from '@/services/firebase/messaging';
import { useUIStore } from '@/stores/uiStore';
import { useAuth } from '@/features/auth/useAuth';
import type { EmergencyOut } from '@/types/domain';

const IST_ISO_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

function formatIstIso(epochMs: number): string {
  const parts = IST_ISO_FORMATTER.formatToParts(new Date(epochMs));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+05:30`;
}

function closeSocketSafely(ws: WebSocket | null): void {
  if (!ws) return;
  if (ws.readyState === WebSocket.OPEN) {
    ws.onclose = null;
    ws.onerror = null;
    ws.onmessage = null;
    ws.close(1000, 'cleanup');
    return;
  }
  if (ws.readyState === WebSocket.CONNECTING) {
    ws.onmessage = null;
    ws.onerror = null;
    ws.onclose = null;
    ws.onopen = () => {
      try {
        ws.close(1000, 'cancelled');
      } catch {
        return;
      }
    };
  }
}

export function useIndiaClockEffect(): void {
  const setDemoClockIso = useUIStore((s) => s.setDemoClockIso);
  const setIndiaTimeSync = useUIStore((s) => s.setIndiaTimeSync);

  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;

    let offsetMs = 0;
    let cancelled = false;
    let minuteTimer: number | undefined;
    let resyncTimer: number | undefined;
    let lastMinuteKey = '';

    const publishClock = () => {
      if (cancelled) return;
      const nowIst = formatIstIso(Date.now() + offsetMs);
      const minuteKey = nowIst.slice(0, 16);
      if (minuteKey === lastMinuteKey) return;
      lastMinuteKey = minuteKey;
      React.startTransition(() => {
        if (!cancelled) {
          setDemoClockIso(nowIst);
        }
      });
    };

    const scheduleNextMinuteTick = () => {
      if (cancelled) return;
      if (minuteTimer) window.clearTimeout(minuteTimer);
      const syncedNow = Date.now() + offsetMs;
      const msToNextMinute = 60_000 - (syncedNow % 60_000) + 60;
      minuteTimer = window.setTimeout(() => {
        if (cancelled) return;
        publishClock();
        scheduleNextMinuteTick();
      }, msToNextMinute);
    };

    const syncServerTime = async () => {
      try {
        const res = await fetchMumbaiTime();
        if (cancelled) return;
        offsetMs = res.epoch_ms - Date.now();
        React.startTransition(() => {
          if (cancelled) return;
          setIndiaTimeSync(offsetMs, res.source);
          const syncedIso = formatIstIso(Date.now() + offsetMs);
          lastMinuteKey = syncedIso.slice(0, 16);
          setDemoClockIso(syncedIso);
        });
        scheduleNextMinuteTick();
      } catch {
        return;
      }
    };

    const scheduleResync = () => {
      if (cancelled) return;
      resyncTimer = window.setTimeout(async () => {
        await syncServerTime();
        scheduleResync();
      }, 60_000);
    };

    publishClock();
    scheduleNextMinuteTick();
    void syncServerTime();
    scheduleResync();

    return () => {
      cancelled = true;
      if (minuteTimer) window.clearTimeout(minuteTimer);
      if (resyncTimer) window.clearTimeout(resyncTimer);
    };
  }, [setDemoClockIso, setIndiaTimeSync]);
}

export function useEmergencyRealtimeEffect(householdId: string = DEFAULT_HOUSEHOLD_ID): void {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const canQuery = useCanQueryHousehold();
  const { user } = useAuth();
  const firebaseUid = user?.uid ?? null;
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  const sessionToken = useUIStore((s) => s.sessionToken);
  const actorScope = useActorScope();
  const setEmergencies = useUIStore((s) => s.setEmergencies);
  const upsertEmergency = useUIStore((s) => s.upsertEmergency);
  const setWsConnected = useUIStore((s) => s.setWsConnected);
  const addToast = useUIStore((s) => s.addToast);
  const queryClient = useQueryClient();

  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    if (!canQuery || (consumerMode && !caretakerToken)) {
      setEmergencies([]);
      setWsConnected(false);
      return;
    }

    let cancelled = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let pingTimer: number | undefined;

    const hydrate = async () => {
      try {
        const items = await listEmergencies(activeHouseholdId);
        if (!cancelled) {
          setEmergencies(items);
        }
      } catch {
        return;
      }
    };
    void hydrate();

    const connectWs = () => {
      if (cancelled) return;
      try {
        const url = getEmergencyWebSocketUrl(activeHouseholdId);
        const currentSocket = new WebSocket(url);
        socket = currentSocket;

        currentSocket.onopen = () => {
          if (cancelled || socket !== currentSocket) {
            currentSocket.close(1000, 'cancelled');
            return;
          }
          setWsConnected(true);
          if (pingTimer) window.clearInterval(pingTimer);
          pingTimer = window.setInterval(() => {
            if (socket === currentSocket && currentSocket.readyState === WebSocket.OPEN) {
              currentSocket.send('ping');
            }
          }, 25_000);
        };

        currentSocket.onmessage = (event) => {
          if (cancelled || socket !== currentSocket) return;
          try {
            const msg = JSON.parse(event.data) as {
              event?: string;
              emergencies?: EmergencyOut[];
              emergency?: EmergencyOut;
            };
            if (msg.event === 'snapshot' && Array.isArray(msg.emergencies)) {
              setEmergencies(msg.emergencies);
            } else if (msg.event === 'schedule.updated') {
              void queryClient.invalidateQueries({
                queryKey: ['household', activeHouseholdId],
                refetchType: 'active',
              });
            } else if (msg.emergency) {
              upsertEmergency(msg.emergency);
              void queryClient.invalidateQueries({ queryKey: ['household', activeHouseholdId, 'emergencies'] });
            }
          } catch {
            return;
          }
        };

        currentSocket.onclose = () => {
          if (pingTimer) window.clearInterval(pingTimer);
          if (socket !== currentSocket) return;
          setWsConnected(false);
          if (!cancelled) {
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };

        currentSocket.onerror = () => {
          if (socket === currentSocket && !cancelled) {
            setWsConnected(false);
          }
        };
      } catch {
        setWsConnected(false);
      }
    };

    const connectTimer = window.setTimeout(connectWs, 60);

    const unsubFirestore = subscribeFirestoreEmergencies(activeHouseholdId, (items) => {
      if (!cancelled) {
        items.forEach(upsertEmergency);
      }
    });

    const unsubSchedule = subscribeFirestoreSchedule(activeHouseholdId, () => {
      if (!cancelled) {
        void queryClient.invalidateQueries({
          queryKey: ['household', activeHouseholdId],
          refetchType: 'active',
        });
      }
    });

    const handleOnlineReconnect = () => {
      if (!cancelled) {
        void queryClient.invalidateQueries({
          queryKey: ['household', activeHouseholdId],
          refetchType: 'active',
        });
        void hydrate();
        if (!socket || socket.readyState === WebSocket.CLOSED) {
          connectWs();
        }
      }
    };
    window.addEventListener('online', handleOnlineReconnect);

    let unsubPush: (() => void) | undefined;
    void subscribeForegroundPush((title, body) => {
      addToast({ title, description: body, variant: 'warning' });
    }).then((unsub) => {
      if (cancelled) {
        unsub?.();
      } else {
        unsubPush = unsub;
      }
    });

    return () => {
      cancelled = true;
      window.removeEventListener('online', handleOnlineReconnect);
      setWsConnected(false);
      if (connectTimer) window.clearTimeout(connectTimer);
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      const activeSocket = socket;
      socket = null;
      closeSocketSafely(activeSocket);
      unsubFirestore();
      unsubSchedule();
      unsubPush?.();
    };
  }, [
    activeHouseholdId,
    actorScope,
    addToast,
    canQuery,
    caretakerToken,
    consumerMode,
    firebaseUid,
    queryClient,
    sessionToken,
    setEmergencies,
    setWsConnected,
    upsertEmergency,
  ]);
}
