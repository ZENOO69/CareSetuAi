import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { fetchMumbaiTime, getEmergencyWebSocketUrl, listEmergencies } from '@/api/client';
import { DEFAULT_HOUSEHOLD_ID, useActorScope } from '@/features/tasks/useTodayPlan';
import {
  subscribeFirestoreEmergencies,
  subscribeFirestoreSchedule,
  subscribeForegroundPush,
} from '@/services/firebase/messaging';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyOut } from '@/types/domain';

function formatIstIso(epochMs: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(new Date(epochMs));
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}T${map.hour}:${map.minute}:${map.second}+05:30`;
}

export function useIndiaClockEffect(): void {
  const setDemoClockIso = useUIStore((s) => s.setDemoClockIso);
  const setIndiaTimeSync = useUIStore((s) => s.setIndiaTimeSync);

  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;

    let offsetMs = 0;
    let cancelled = false;

    const syncServerTime = async () => {
      try {
        const res = await fetchMumbaiTime();
        if (cancelled) return;
        offsetMs = res.epoch_ms - Date.now();
        setIndiaTimeSync(offsetMs, res.source);
        setDemoClockIso(formatIstIso(Date.now() + offsetMs));
      } catch {
        return;
      }
    };

    void syncServerTime();
    const tickTimer = window.setInterval(() => {
      setDemoClockIso(formatIstIso(Date.now() + offsetMs));
    }, 1000);
    const resyncTimer = window.setInterval(() => {
      void syncServerTime();
    }, 60_000);

    return () => {
      cancelled = true;
      window.clearInterval(tickTimer);
      window.clearInterval(resyncTimer);
    };
  }, [setDemoClockIso, setIndiaTimeSync]);
}

export function useEmergencyRealtimeEffect(householdId: string = DEFAULT_HOUSEHOLD_ID): void {
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  const actorScope = useActorScope();
  const setEmergencies = useUIStore((s) => s.setEmergencies);
  const upsertEmergency = useUIStore((s) => s.upsertEmergency);
  const setWsConnected = useUIStore((s) => s.setWsConnected);
  const addToast = useUIStore((s) => s.addToast);
  const queryClient = useQueryClient();

  React.useEffect(() => {
    if (import.meta.env.MODE === 'test') return;
    if (consumerMode && !caretakerToken) {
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
        const items = await listEmergencies(householdId);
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
        const url = getEmergencyWebSocketUrl(householdId);
        socket = new WebSocket(url);

        socket.onopen = () => {
          if (cancelled) return;
          setWsConnected(true);
          pingTimer = window.setInterval(() => {
            if (socket?.readyState === WebSocket.OPEN) {
              socket.send('ping');
            }
          }, 25_000);
        };

        socket.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as {
              event?: string;
              emergencies?: EmergencyOut[];
              emergency?: EmergencyOut;
            };
            if (msg.event === 'snapshot' && Array.isArray(msg.emergencies)) {
              setEmergencies(msg.emergencies);
            } else if (msg.event === 'schedule.updated') {
              void queryClient.invalidateQueries({ queryKey: ['household', householdId] });
            } else if (msg.emergency) {
              upsertEmergency(msg.emergency);
              void queryClient.invalidateQueries({ queryKey: ['household', householdId, 'emergencies'] });
            }
          } catch {
            return;
          }
        };

        socket.onclose = () => {
          setWsConnected(false);
          if (pingTimer) window.clearInterval(pingTimer);
          if (!cancelled) {
            reconnectTimer = window.setTimeout(connectWs, 3500);
          }
        };

        socket.onerror = () => {
          setWsConnected(false);
        };
      } catch {
        setWsConnected(false);
      }
    };

    connectWs();

    const unsubFirestore = subscribeFirestoreEmergencies(householdId, (items) => {
      if (!cancelled) {
        items.forEach(upsertEmergency);
      }
    });

    const unsubSchedule = subscribeFirestoreSchedule(householdId, () => {
      if (!cancelled) {
        void queryClient.invalidateQueries({ queryKey: ['household', householdId] });
      }
    });

    let unsubPush: (() => void) | undefined;
    void subscribeForegroundPush((title, body) => {
      addToast({ title, description: body, variant: 'warning' });
    }).then((unsub) => {
      unsubPush = unsub;
    });

    return () => {
      cancelled = true;
      setWsConnected(false);
      if (pingTimer) window.clearInterval(pingTimer);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      socket?.close();
      unsubFirestore();
      unsubSchedule();
      unsubPush?.();
    };
  }, [
    actorScope,
    addToast,
    caretakerToken,
    consumerMode,
    householdId,
    queryClient,
    setEmergencies,
    setWsConnected,
    upsertEmergency,
  ]);
}
