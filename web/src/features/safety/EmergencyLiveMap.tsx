import * as React from 'react';
import {
  Compass,
  Crosshair,
  ExternalLink,
  Layers,
  Maximize2,
  Minimize2,
  Navigation,
} from 'lucide-react';
import { GOOGLE_MAPS_API_KEY } from '@/api/config';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import type { EmergencyOut } from '@/types/domain';
import { formatTimeInZone } from '@/utils/date';
import { cn } from '@/utils/cn';

interface GoogleMapsGlobal {
  maps?: {
    Map: new (el: HTMLElement, opts: Record<string, unknown>) => {
      setCenter: (pos: { lat: number; lng: number }) => void;
      setMapTypeId: (id: string) => void;
      setZoom: (z: number) => void;
    };
    Marker: new (opts: Record<string, unknown>) => {
      setPosition: (pos: { lat: number; lng: number }) => void;
    };
    Circle: new (opts: Record<string, unknown>) => {
      setCenter: (pos: { lat: number; lng: number }) => void;
      setRadius: (r: number) => void;
    };
    SymbolPath: { CIRCLE: unknown };
  };
}

let googleScriptPromise: Promise<boolean> | null = null;

function loadGoogleMapsScript(): Promise<boolean> {
  if (!GOOGLE_MAPS_API_KEY || typeof window === 'undefined') {
    return Promise.resolve(false);
  }
  const win = window as unknown as { google?: GoogleMapsGlobal };
  if (win.google?.maps) return Promise.resolve(true);
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>('script[data-eldercare-gmaps="true"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(Boolean(win.google?.maps)));
      existing.addEventListener('error', () => resolve(false));
      return;
    }
    const script = document.createElement('script');
    script.dataset.eldercareGmaps = 'true';
    script.async = true;
    script.defer = true;
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(GOOGLE_MAPS_API_KEY)}`;
    script.onload = () => resolve(Boolean(win.google?.maps));
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
  return googleScriptPromise;
}

function haversineKm(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLng = (bLng - aLng) * rad;
  const sLat = Math.sin(dLat / 2);
  const sLng = Math.sin(dLng / 2);
  const a = sLat * sLat + Math.cos(aLat * rad) * Math.cos(bLat * rad) * sLng * sLng;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function EmergencyLiveMap({ emergency }: { emergency: EmergencyOut }) {
  const mapHostRef = React.useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = React.useRef<{
    setCenter: (pos: { lat: number; lng: number }) => void;
    setMapTypeId: (id: string) => void;
    setZoom: (z: number) => void;
  } | null>(null);
  const markerRef = React.useRef<{ setPosition: (pos: { lat: number; lng: number }) => void } | null>(null);
  const circleRef = React.useRef<{
    setCenter: (pos: { lat: number; lng: number }) => void;
    setRadius: (r: number) => void;
  } | null>(null);

  const [mapsReady, setMapsReady] = React.useState(false);
  const [mapAuthFailed, setMapAuthFailed] = React.useState(false);
  const [satellite, setSatellite] = React.useState(false);
  const [fullscreen, setFullscreen] = React.useState(false);
  const [caregiverDistanceKm, setCaregiverDistanceKm] = React.useState<number | null>(null);

  const hasCoords =
    typeof emergency.latitude === 'number' && typeof emergency.longitude === 'number';
  const lat = emergency.latitude ?? null;
  const lng = emergency.longitude ?? null;

  React.useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const win = window as unknown as { gm_authFailure?: () => void };
    const previousHandler = win.gm_authFailure;
    win.gm_authFailure = () => {
      mapInstanceRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
      setMapAuthFailed(true);
      previousHandler?.();
    };
    return () => {
      win.gm_authFailure = previousHandler;
    };
  }, []);

  React.useEffect(() => {
    let active = true;
    if (!GOOGLE_MAPS_API_KEY || !hasCoords || mapAuthFailed) return undefined;
    void loadGoogleMapsScript().then((ok) => {
      if (active) setMapsReady(ok);
    });
    return () => {
      active = false;
    };
  }, [hasCoords, mapAuthFailed]);

  React.useEffect(() => {
    if (!mapsReady || mapAuthFailed || !hasCoords || lat === null || lng === null || !mapHostRef.current) return;
    const host = mapHostRef.current;
    const observer = new MutationObserver(() => {
      if (host.querySelector('.gm-err-container')) {
        mapInstanceRef.current = null;
        markerRef.current = null;
        circleRef.current = null;
        setMapAuthFailed(true);
      }
    });
    observer.observe(host, { childList: true, subtree: true });
    const win = window as unknown as { google?: GoogleMapsGlobal };
    const maps = win.google?.maps;
    if (!maps) {
      observer.disconnect();
      return;
    }

    const pos = { lat, lng };
    if (!mapInstanceRef.current) {
      mapInstanceRef.current = new maps.Map(mapHostRef.current, {
        center: pos,
        zoom: 16,
        mapTypeId: satellite ? 'hybrid' : 'roadmap',
        disableDefaultUI: false,
      });
      markerRef.current = new maps.Marker({
        position: pos,
        map: mapInstanceRef.current,
        title: `${emergency.elderly_person_name} SOS Location`,
        icon: {
          path: maps.SymbolPath.CIRCLE,
          scale: 12,
          fillColor: '#dc2626',
          fillOpacity: 0.95,
          strokeColor: '#ffffff',
          strokeWeight: 3,
        },
      });
      circleRef.current = new maps.Circle({
        map: mapInstanceRef.current,
        center: pos,
        radius: emergency.accuracy ?? 35,
        fillColor: '#ef4444',
        fillOpacity: 0.18,
        strokeColor: '#dc2626',
        strokeWeight: 1.5,
      });
    } else {
      markerRef.current?.setPosition(pos);
      circleRef.current?.setCenter(pos);
      circleRef.current?.setRadius(emergency.accuracy ?? 35);
      mapInstanceRef.current.setCenter(pos);
    }
    return () => {
      observer.disconnect();
    };
  }, [emergency.accuracy, emergency.elderly_person_name, hasCoords, lat, lng, mapAuthFailed, mapsReady, satellite]);

  React.useEffect(() => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setMapTypeId(satellite ? 'hybrid' : 'roadmap');
    }
  }, [satellite]);

  const handleRecenter = () => {
    if (lat !== null && lng !== null && mapInstanceRef.current) {
      mapInstanceRef.current.setCenter({ lat, lng });
      mapInstanceRef.current.setZoom(16);
    }
  };

  const handleCalculateDistance = () => {
    if (lat === null || lng === null || typeof navigator === 'undefined' || !navigator.geolocation) {
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCaregiverDistanceKm(haversineKm(pos.coords.latitude, pos.coords.longitude, lat, lng));
      },
      () => undefined,
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 60_000 },
    );
  };

  const searchUrl =
    lat !== null && lng !== null
      ? `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`
      : emergency.maps_url || 'https://www.google.com/maps/search/?api=1&query=Mumbai+India';
  const navUrl =
    lat !== null && lng !== null
      ? `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`
      : emergency.navigation_url || searchUrl;

  const isStaleOrOffline =
    emergency.location_status === 'STALE' ||
    emergency.location_status === 'OFFLINE' ||
    emergency.location_status === 'PERMISSION_DENIED' ||
    emergency.location_status === 'UNAVAILABLE';

  return (
    <div
      className={cn(
        'overflow-hidden rounded-[var(--radius-xl)] border border-[var(--border-strong)] bg-[var(--bg-surface)]',
        fullscreen && 'fixed inset-4 z-[98] flex flex-col bg-[var(--bg-surface)] shadow-2xl',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'h-3 w-3 rounded-full',
              emergency.location_status === 'LIVE'
                ? 'animate-ping bg-red-600'
                : isStaleOrOffline
                  ? 'bg-amber-500'
                  : 'bg-slate-400',
            )}
            aria-hidden="true"
          />
          <span className="text-sm font-bold text-[var(--text-primary)]">
            Live GPS Map
          </span>
          <Badge
            variant={
              emergency.location_status === 'LIVE'
                ? 'danger'
                : isStaleOrOffline
                  ? 'warning'
                  : 'neutral'
            }
          >
            {emergency.location_status}
          </Badge>
          {emergency.accuracy !== null && emergency.accuracy !== undefined && (
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              Accuracy: ±{Math.round(emergency.accuracy)}m
            </span>
          )}
          {caregiverDistanceKm !== null && (
            <Badge variant="info">
              Distance: {caregiverDistanceKm.toFixed(2)} km away
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasCoords && GOOGLE_MAPS_API_KEY && mapsReady && !mapAuthFailed && (
            <>
              <Button type="button" variant="outline" size="sm" onClick={handleRecenter}>
                <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Recenter</span>
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setSatellite((prev) => !prev)}
              >
                <Layers className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{satellite ? 'Roadmap' : 'Satellite'}</span>
              </Button>
            </>
          )}
          {hasCoords && (
            <Button type="button" variant="outline" size="sm" onClick={handleCalculateDistance}>
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>My Distance</span>
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setFullscreen((prev) => !prev)}
            aria-label={fullscreen ? 'Exit fullscreen map' : 'Fullscreen map'}
          >
            {fullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      <div className={cn('relative w-full bg-[var(--bg-canvas)]', fullscreen ? 'flex-1' : 'h-64')}>
        {hasCoords && GOOGLE_MAPS_API_KEY && mapsReady && !mapAuthFailed ? (
          <div ref={mapHostRef} className="h-full w-full" aria-label="Google Maps SOS location" />
        ) : hasCoords && lat !== null && lng !== null ? (
          <iframe
            title={`SOS map for ${emergency.elderly_person_name}`}
            className="h-full w-full border-0"
            loading="lazy"
            src={`https://www.openstreetmap.org/export/embed.html?bbox=${lng - 0.008}%2C${lat - 0.006}%2C${lng + 0.008}%2C${lat + 0.006}&layer=mapnik&marker=${lat}%2C${lng}`}
          />
        ) : (
          <div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm text-[var(--text-secondary)]">
            <p className="font-bold text-[var(--text-primary)]">
              Waiting for verified elder GPS coordinates ({emergency.location_status})
            </p>
            <p>
              Last known place: {emergency.address || emergency.location_label}. Emergency alert remains active without GPS delay.
            </p>
          </div>
        )}
      </div>
      {mapAuthFailed && hasCoords && (
        <p className="border-t border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] px-4 py-1.5 text-[11px] text-[var(--text-secondary)]">
          Google Maps JS API key rejected or restricted for this origin; showing OpenStreetMap live view and Google Maps deep links.
        </p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] px-4 py-3 text-xs">
        <div className="space-y-0.5">
          <p className="font-semibold text-[var(--text-primary)]">
            {emergency.address || emergency.location_label}
          </p>
          <p className="text-[var(--text-secondary)]">
            {hasCoords && lat !== null && lng !== null
              ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
              : 'Coordinates pending'}{' '}
            · Updated{' '}
            {emergency.location_timestamp
              ? `${formatTimeInZone(emergency.location_timestamp, 'Asia/Kolkata')} IST`
              : 'Pending'}
            {emergency.location_status === 'STALE' ? ' (STALE)' : ''}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <a href={searchUrl} target="_blank" rel="noopener noreferrer">
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Open in Google Maps</span>
            </a>
          </Button>
          <Button asChild variant="default" size="sm">
            <a href={navUrl} target="_blank" rel="noopener noreferrer">
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Navigate to Elder</span>
            </a>
          </Button>
        </div>
      </div>
    </div>
  );
}
