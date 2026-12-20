import * as React from 'react';
import { GOOGLE_MAPS_API_KEY } from '@/api/config';
import { ApiError, updateEmergencyLocation } from '@/api/client';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyLocationUpdateRequest, EmergencyOut, LocationStatus } from '@/types/domain';

const GEO_OPTIONS: PositionOptions = {
  enableHighAccuracy: true,
  timeout: 10_000,
  maximumAge: 0,
};

const UPDATE_INTERVAL_MS = 5000;
const STALE_THRESHOLD_MS = 25_000;

function haversineMeters(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(aLat * rad) * Math.cos(bLat * rad) * sinDLng * sinDLng;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

async function reverseGeocodeIfConfigured(lat: number, lng: number): Promise<string | undefined> {
  if (!GOOGLE_MAPS_API_KEY) return undefined;
  try {
    const resp = await fetch(
      `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`,
    );
    if (!resp.ok) return undefined;
    const data = (await resp.json()) as {
      results?: Array<{ formatted_address?: string }>;
    };
    return data.results?.[0]?.formatted_address;
  } catch {
    return undefined;
  }
}

export interface LiveGpsTrackerState {
  trackingStatus: LocationStatus;
  lastSentAt: number | null;
  lowAccuracy: boolean;
  offlinePendingCount: number;
  errorDetail: string | null;
  stopNow: () => void;
}

export function useLiveGpsTracker(params: {
  emergency: EmergencyOut | undefined;
  householdId: string;
  isSourceDevice: boolean;
  consentGranted: boolean;
}): LiveGpsTrackerState {
  const { emergency, householdId, isSourceDevice, consentGranted } = params;
  const upsertEmergency = useUIStore((s) => s.upsertEmergency);

  const [trackingStatus, setTrackingStatus] = React.useState<LocationStatus>('FETCHING');
  const [lastSentAt, setLastSentAt] = React.useState<number | null>(null);
  const [lowAccuracy, setLowAccuracy] = React.useState(false);
  const [offlinePendingCount, setOfflinePendingCount] = React.useState(0);
  const [errorDetail, setErrorDetail] = React.useState<string | null>(null);

  const watchIdRef = React.useRef<number | null>(null);
  const lastUploadMsRef = React.useRef(0);
  const lastSentCoordsRef = React.useRef<{ lat: number; lng: number; address?: string } | null>(null);
  const pendingPayloadRef = React.useRef<EmergencyLocationUpdateRequest | null>(null);

  const clearGpsWatch = React.useCallback(() => {
    if (
      watchIdRef.current !== null &&
      typeof navigator !== 'undefined' &&
      navigator.geolocation &&
      typeof navigator.geolocation.clearWatch === 'function'
    ) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
  }, []);

  const emergencyId = emergency?.id;
  const isEmergencyActive =
    Boolean(emergency) &&
    (emergency?.status === 'ACTIVE' ||
      emergency?.status === 'ACKNOWLEDGED' ||
      emergency?.status === 'HELP_ON_THE_WAY') &&
    Boolean(emergency?.location_sharing_active);

  const pushPayload = React.useCallback(
    async (targetEmergencyId: string, payload: EmergencyLocationUpdateRequest) => {
      if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        pendingPayloadRef.current = payload;
        setOfflinePendingCount(1);
        setTrackingStatus('OFFLINE');
        return;
      }

      try {
        const updated = await updateEmergencyLocation(householdId, targetEmergencyId, payload);
        upsertEmergency(updated);
        lastUploadMsRef.current = Date.now();
        setLastSentAt(Date.now());
        pendingPayloadRef.current = null;
        setOfflinePendingCount(0);
        setErrorDetail(null);
        setTrackingStatus(updated.location_status);
      } catch (err) {
        if (err instanceof ApiError && (err.status === 409 || err.status === 410 || err.status === 403)) {
          if (err.status === 410) {
            clearGpsWatch();
            setTrackingStatus('STOPPED');
          }
          return;
        }
        pendingPayloadRef.current = payload;
        setOfflinePendingCount(1);
        setTrackingStatus('OFFLINE');
        setErrorDetail('Network temporarily unavailable — queued latest GPS coordinate for retry.');
      }
    },
    [clearGpsWatch, householdId, upsertEmergency],
  );

  React.useEffect(() => {
    if (!emergencyId || !isEmergencyActive || !isSourceDevice || !consentGranted) {
      clearGpsWatch();
      return undefined;
    }

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      return undefined;
    }

    let stopped = false;

    const handleCoords = async (pos: GeolocationPosition) => {
      if (stopped) return;
      const now = Date.now();
      if (now - lastUploadMsRef.current < UPDATE_INTERVAL_MS && lastUploadMsRef.current !== 0) {
        return;
      }

      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const acc = Number.isFinite(pos.coords.accuracy) ? pos.coords.accuracy : undefined;
      setLowAccuracy(Boolean(acc && acc > 120));

      let resolvedAddress = lastSentCoordsRef.current?.address;
      const movedFar =
        !lastSentCoordsRef.current ||
        haversineMeters(lastSentCoordsRef.current.lat, lastSentCoordsRef.current.lng, lat, lng) > 55;
      if (movedFar && GOOGLE_MAPS_API_KEY) {
        const fetchedAddress = await reverseGeocodeIfConfigured(lat, lng);
        if (fetchedAddress) {
          resolvedAddress = fetchedAddress;
        }
      }
      lastSentCoordsRef.current = { lat, lng, address: resolvedAddress };

      const payload: EmergencyLocationUpdateRequest = {
        latitude: lat,
        longitude: lng,
        accuracy: acc ?? null,
        speed:
          pos.coords.speed !== null && Number.isFinite(pos.coords.speed) && pos.coords.speed >= 0
            ? pos.coords.speed
            : null,
        heading:
          pos.coords.heading !== null &&
          Number.isFinite(pos.coords.heading) &&
          pos.coords.heading >= 0
            ? pos.coords.heading
            : null,
        address: resolvedAddress ?? null,
        location_status: 'LIVE',
        location_timestamp: new Date(pos.timestamp || now).toISOString(),
      };
      await pushPayload(emergencyId, payload);
    };

    const handleGeoError = async (geoErr: GeolocationPositionError) => {
      if (stopped) return;
      if (
        geoErr.code !== geoErr.PERMISSION_DENIED &&
        lastSentCoordsRef.current &&
        Date.now() - lastUploadMsRef.current < STALE_THRESHOLD_MS
      ) {
        return;
      }
      const status: LocationStatus =
        geoErr.code === geoErr.PERMISSION_DENIED
          ? 'PERMISSION_DENIED'
          : lastSentCoordsRef.current
            ? 'STALE'
            : 'UNAVAILABLE';
      setTrackingStatus(status);
      setErrorDetail(geoErr.message || 'Location unavailable.');
      await pushPayload(emergencyId, {
        location_status: status,
        location_timestamp: new Date().toISOString(),
      });
    };

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        void handleCoords(pos);
      },
      (err) => {
        void handleGeoError(err);
      },
      GEO_OPTIONS,
    );

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        void handleCoords(pos);
      },
      (err) => {
        void handleGeoError(err);
      },
      GEO_OPTIONS,
    );

    const onOnline = () => {
      if (!stopped && pendingPayloadRef.current) {
        void pushPayload(emergencyId, pendingPayloadRef.current);
      }
    };
    const onOffline = () => {
      if (!stopped) setTrackingStatus('OFFLINE');
    };
    const onVisibilityChange = () => {
      if (!stopped && document.visibilityState === 'visible') {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            void handleCoords(pos);
          },
          () => undefined,
          GEO_OPTIONS,
        );
      }
    };

    const staleTimer = window.setInterval(() => {
      if (stopped || !lastUploadMsRef.current) return;
      if (Date.now() - lastUploadMsRef.current > STALE_THRESHOLD_MS) {
        setTrackingStatus((prev) => (prev === 'LIVE' ? 'STALE' : prev));
      }
    }, 10_000);

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      stopped = true;
      clearGpsWatch();
      window.clearInterval(staleTimer);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearGpsWatch, consentGranted, emergencyId, isEmergencyActive, isSourceDevice, pushPayload]);

  const geoUnavailable = typeof navigator === 'undefined' || !navigator.geolocation;
  const effectiveTrackingStatus: LocationStatus =
    emergency && !emergency.location_sharing_active
      ? 'STOPPED'
      : geoUnavailable
        ? 'UNAVAILABLE'
        : trackingStatus;

  return {
    trackingStatus: effectiveTrackingStatus,
    lastSentAt,
    lowAccuracy,
    offlinePendingCount,
    errorDetail: geoUnavailable ? 'Geolocation API is unavailable on this browser.' : errorDetail,
    stopNow: clearGpsWatch,
  };
}
