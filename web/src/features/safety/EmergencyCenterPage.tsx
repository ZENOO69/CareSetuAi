import * as React from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Activity,
  Bell,
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  PhoneCall,
  Radio,
  ShieldAlert,
  ShieldOff,
  Siren,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { getEmergencyByTracking } from '@/api/client';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  DEFAULT_HOUSEHOLD_ID,
  useActiveHouseholdId,
  useEmergencies,
  useEmergencyMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { playTestEmergencySound, unlockEmergencyAudio } from '@/features/safety/useEmergencyAudio';
import { requestPushPermissionAndRegister } from '@/services/firebase/messaging';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyOut, EmergencyStatus, EmergencyType } from '@/types/domain';
import { formatTimeInZone } from '@/utils/date';
import { EmergencyAuthoritiesPanel } from './EmergencyAuthoritiesPanel';
import { EmergencyLiveMap } from './EmergencyLiveMap';

const SIMULATION_SCENARIOS: Array<{
  type: EmergencyType;
  label: string;
  reason: string;
  description: string;
}> = [
  {
    type: 'fall_detected',
    label: 'Simulate Fall Detected',
    reason: 'Fall detected and unconfirmed for 15 seconds (Simulation)',
    description: 'Triggers loud siren + voice announcement + GPS simulation without real SMS.',
  },
  {
    type: 'manual_sos',
    label: 'Simulate Manual SOS',
    reason: 'Older adult pressed red SOS panic button (Simulation)',
    description: 'Full-screen emergency alert, live map & 4-stage escalation preview.',
  },
  {
    type: 'medical_emergency',
    label: 'Simulate Medical Emergency',
    reason: 'Critical heart-rate / chest distress alert (Simulation)',
    description: 'Multilingual voice announcement & responder medical card demo.',
  },
  {
    type: 'no_response',
    label: 'Simulate No Response',
    reason: 'Missed routine check-in & no response from room sensor (Simulation)',
    description: 'Verifies live overlay restoration across pages & refresh.',
  },
];

function statusBadgeVariant(status: EmergencyStatus): 'danger' | 'warning' | 'info' | 'success' | 'neutral' {
  switch (status) {
    case 'ACTIVE':
      return 'danger';
    case 'ACKNOWLEDGED':
      return 'warning';
    case 'HELP_ON_THE_WAY':
      return 'info';
    case 'RESOLVED':
      return 'success';
    case 'CANCELLED':
    default:
      return 'neutral';
  }
}

export function EmergencyCenterPage() {
  const activeHouseholdId = useActiveHouseholdId();
  const [searchParams] = useSearchParams();
  const trackedIncidentId = searchParams.get('incident') ?? undefined;
  const trackingToken = searchParams.get('track') ?? undefined;

  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: emergencies } = useEmergencies(DEFAULT_HOUSEHOLD_ID);
  const storeEmergencies = useUIStore((s) => s.emergencies);

  const trackedQuery = useQuery({
    queryKey: ['tracked-emergency', trackedIncidentId, trackingToken],
    queryFn: () => getEmergencyByTracking(trackedIncidentId!, trackingToken),
    enabled: Boolean(trackedIncidentId),
    refetchInterval: 5000,
    retry: false,
  });

  const {
    triggerEmergencyMut,
    acknowledgeEmergencyMut,
    respondEmergencyMut,
    resolveEmergencyMut,
    cancelEmergencyMut,
    stopSharingMut,
  } = useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);

  const language = useUIStore((s) => s.language);
  const soundEnabled = useUIStore((s) => s.soundEnabled);
  const soundBlockedReason = useUIStore((s) => s.soundBlockedReason);
  const pushPermission = useUIStore((s) => s.pushPermission);
  const fcmToken = useUIStore((s) => s.fcmToken);
  const wsConnected = useUIStore((s) => s.wsConnected);
  const setPushStatus = useUIStore((s) => s.setPushStatus);
  const addToast = useUIStore((s) => s.addToast);

  const [locationLabel, setLocationLabel] = React.useState('Mumbai Residence, Maharashtra');
  const [coords, setCoords] = React.useState<{ lat: number; lng: number; accuracy?: number } | null>(null);
  const [customReason, setCustomReason] = React.useState('');
  const [pushNote, setPushNote] = React.useState<string | null>(null);
  const [gpsConsent, setGpsConsent] = React.useState(true);

  const handleEnableSound = async () => {
    const res = await unlockEmergencyAudio();
    addToast({
      title: res.ok ? 'Emergency Sound Activated' : 'Sound Activation Blocked',
      description: res.detail,
      variant: res.ok ? 'success' : 'warning',
    });
  };

  const handleTestSound = async () => {
    const res = await playTestEmergencySound(language);
    addToast({
      title: res.ok ? 'Test Siren & Voice Playing' : 'Sound Blocked',
      description: res.detail,
      variant: res.ok ? 'info' : 'warning',
    });
  };

  const handleEnablePush = async () => {
    const res = await requestPushPermissionAndRegister(activeHouseholdId, plan?.viewer.id);
    setPushStatus(res.permission, res.fcmToken);
    setPushNote(res.detail);
    addToast({
      title: res.permission === 'granted' ? 'Push Notifications Ready' : 'Notification Permission Info',
      description: res.detail,
      variant: res.permission === 'granted' ? 'success' : 'warning',
    });
  };

  const handleCaptureGps = () => {
    if (!gpsConsent) {
      addToast({
        title: 'Location consent required',
        description: 'Confirm location sharing consent below before capturing GPS.',
        variant: 'warning',
      });
      return;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      addToast({
        title: 'Geolocation unavailable',
        description: 'Using household address fallback for emergency link.',
        variant: 'info',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        });
        setLocationLabel(
          `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
        );
        addToast({
          title: 'Live location captured',
          description: `Accuracy ±${Math.round(pos.coords.accuracy || 0)}m ready for responders.`,
          variant: 'success',
        });
      },
      () => {
        addToast({
          title: 'Location permission denied',
          description: 'Emergency alert will still fire immediately with address fallback.',
          variant: 'warning',
        });
      },
      { enableHighAccuracy: true, timeout: 10_000, maximumAge: 0 },
    );
  };

  const historyList: EmergencyOut[] = emergencies && emergencies.length > 0 ? emergencies : storeEmergencies;
  const activeIncident =
    trackedQuery.data ??
    historyList.find(
      (item) =>
        item.status === 'ACTIVE' ||
        item.status === 'ACKNOWLEDGED' ||
        item.status === 'HELP_ON_THE_WAY',
    ) ??
    historyList[0];

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <p className="text-sm font-bold text-[var(--status-danger)]">
            Real-Time GPS · Google Maps · Multi-Channel Escalation
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            EMERGENCY CONTROL CENTER
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Live GPS tracking, interactive responder map, India 112 &amp; nearby services, alarm activation, and incident timeline for{' '}
            {plan?.elder_name ?? 'your household'}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={wsConnected ? 'success' : 'warning'}>
            <Radio className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{wsConnected ? 'Real-Time Sync Connected' : 'HTTP Polling Fallback'}</span>
          </Badge>
          <Badge variant={soundEnabled ? 'success' : 'danger'}>
            {soundEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            <span>{soundEnabled ? 'Emergency Sound Enabled' : 'Sound Not Activated'}</span>
          </Badge>
        </div>
      </div>

      {(!soundEnabled || soundBlockedReason) && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-lg)] border-2 border-[var(--status-warning)] bg-[var(--accent-warm-soft)] p-4"
        >
          <div className="space-y-1">
            <p className="font-bold text-[var(--text-primary)]">
              Browser Autoplay Notice: Enable Emergency Sound to allow automatic loud siren playback
            </p>
            <p className="text-sm text-[var(--text-secondary)]">
              {soundBlockedReason ||
                'Browsers require one interaction before playing loud sirens automatically. Silent mode / OS DND limits still apply.'}
            </p>
          </div>
          <Button variant="default" size="lg" onClick={() => void handleEnableSound()}>
            <Volume2 className="h-5 w-5" aria-hidden="true" />
            <span>Enable Emergency Sound</span>
          </Button>
        </div>
      )}

      {trackedQuery.isError && (
        <Card className="border-amber-300 bg-amber-50/70 dark:bg-amber-950/30">
          <CardContent className="py-4 text-sm font-medium text-[var(--text-primary)]">
            Tracking link notice: {trackedQuery.error instanceof Error ? trackedQuery.error.message : 'Tracking link expired or unauthorized.'}
          </CardContent>
        </Card>
      )}

      {activeIncident && (
        <div className="space-y-4">
          <Card className="border-2 border-[var(--border-strong)]">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={statusBadgeVariant(activeIncident.status)}>
                      {activeIncident.status}
                    </Badge>
                    <Badge
                      variant={
                        activeIncident.location_status === 'LIVE'
                          ? 'danger'
                          : activeIncident.location_status === 'STOPPED'
                            ? 'neutral'
                            : 'warning'
                      }
                    >
                      GPS: {activeIncident.location_status}
                    </Badge>
                    <Badge variant="info">
                      Escalation Stage {activeIncident.escalation_stage}/4
                    </Badge>
                    {activeIncident.location_sharing_active && (
                      <Badge variant="danger">Location Sharing ON</Badge>
                    )}
                  </div>
                  <CardTitle className="pt-1 text-xl">
                    {activeIncident.elderly_person_name} — {activeIncident.reason}
                  </CardTitle>
                  <CardDescription>
                    Triggered by {activeIncident.triggered_by_name} · {formatTimeInZone(activeIncident.created_at, 'Asia/Kolkata')} IST
                    {activeIncident.responding_by_name
                      ? ` · Help On The Way: ${activeIncident.responding_by_name}`
                      : activeIncident.acknowledged_by_name
                        ? ` · Acknowledged by ${activeIncident.acknowledged_by_name}`
                        : ''}
                  </CardDescription>
                </div>

                <div className="flex flex-wrap gap-2">
                  {activeIncident.status === 'ACTIVE' && (
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={acknowledgeEmergencyMut.isPending}
                      onClick={() => acknowledgeEmergencyMut.mutate({ emergencyId: activeIncident.id })}
                    >
                      Acknowledge
                    </Button>
                  )}
                  {(activeIncident.status === 'ACTIVE' || activeIncident.status === 'ACKNOWLEDGED') && (
                    <Button
                      variant="default"
                      size="sm"
                      disabled={respondEmergencyMut.isPending}
                      onClick={() => respondEmergencyMut.mutate({ emergencyId: activeIncident.id })}
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                      <span>I Am Responding</span>
                    </Button>
                  )}
                  {activeIncident.location_sharing_active && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={stopSharingMut.isPending}
                      onClick={() => stopSharingMut.mutate(activeIncident.id)}
                    >
                      <ShieldOff className="h-4 w-4" aria-hidden="true" />
                      <span>Stop Sharing Location</span>
                    </Button>
                  )}
                  {(activeIncident.status === 'ACTIVE' ||
                    activeIncident.status === 'ACKNOWLEDGED' ||
                    activeIncident.status === 'HELP_ON_THE_WAY') && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={cancelEmergencyMut.isPending}
                        onClick={() =>
                          cancelEmergencyMut.mutate({
                            emergencyId: activeIncident.id,
                            body: { note: 'Cancelled from control center' },
                          })
                        }
                      >
                        <XCircle className="h-4 w-4" aria-hidden="true" />
                        <span>Cancel Alert</span>
                      </Button>
                      <Button
                        variant="default"
                        size="sm"
                        disabled={resolveEmergencyMut.isPending}
                        onClick={() => resolveEmergencyMut.mutate({ emergencyId: activeIncident.id })}
                      >
                        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                        <span>Mark Resolved</span>
                      </Button>
                    </>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <EmergencyLiveMap emergency={activeIncident} />

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-xs">
                  <p className="font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    Notification Delivery
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {Object.entries(activeIncident.notification_status ?? {}).map(([chan, st]) => (
                      <li key={chan} className="flex items-center justify-between gap-2">
                        <span className="capitalize">{chan.replace('_', ' ')}</span>
                        <Badge variant="neutral">{st}</Badge>
                      </li>
                    ))}
                    {Object.keys(activeIncident.notification_status ?? {}).length === 0 && (
                      <li>Real-time WebSocket dispatched</li>
                    )}
                  </ul>
                </div>

                <div className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3 text-xs sm:col-span-3">
                  <p className="flex items-center gap-1.5 font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                    <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Escalation &amp; Activity Timeline (0s / 30s / 60s / 120s)</span>
                  </p>
                  <ul className="mt-1.5 space-y-1 text-[var(--text-primary)]">
                    {activeIncident.escalation_log.slice(-5).map((entry, idx) => (
                      <li key={`${idx}-${entry.slice(0, 14)}`}>{entry}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>

          <EmergencyAuthoritiesPanel emergency={activeIncident} />
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Sound, Push &amp; Location Consent</span>
            </CardTitle>
            <CardDescription>
              Location is shared ONLY during active emergencies with authorized household caregivers and expires automatically on resolution.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              <Button variant="default" className="min-h-[46px]" onClick={() => void handleEnableSound()}>
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Enable Emergency Sound</span>
              </Button>
              <Button variant="outline" className="min-h-[46px]" onClick={() => void handleTestSound()}>
                <Siren className="h-4 w-4" aria-hidden="true" />
                <span>Test Emergency Sound</span>
              </Button>
            </div>

            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-semibold">Background Push Alerts (FCM)</span>
                <Badge variant={pushPermission === 'granted' ? 'success' : 'neutral'}>
                  {pushPermission}
                </Badge>
              </div>
              <Button variant="secondary" size="sm" onClick={() => void handleEnablePush()}>
                <Bell className="h-4 w-4" aria-hidden="true" />
                <span>Enable Push Notifications</span>
              </Button>
              {pushNote && <p className="text-xs text-[var(--text-secondary)]">{pushNote}</p>}
              {fcmToken && (
                <p className="truncate font-mono text-[11px] text-[var(--text-muted)]">
                  FCM token registered: {fcmToken.slice(0, 18)}...
                </p>
              )}
            </div>

            <div className="space-y-2.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3">
              <label className="flex cursor-pointer items-start gap-2 text-xs font-medium text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={gpsConsent}
                  onChange={(e) => setGpsConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[var(--brand-primary)]"
                />
                <span>
                  I consent to share live browser GPS coordinates during emergencies with authorized family caregivers until resolved or stopped.
                </span>
              </label>

              <div className="space-y-1">
                <Label htmlFor="emg-location-label">Location Label / Address Fallback</Label>
                <Input
                  id="emg-location-label"
                  value={locationLabel}
                  onChange={(e) => setLocationLabel(e.target.value)}
                />
              </div>
              <Button type="button" variant="outline" size="sm" onClick={handleCaptureGps}>
                <MapPin className="h-4 w-4" aria-hidden="true" />
                <span>Capture Live Browser GPS</span>
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <span>Simulate Emergency &amp; Live SOS Dispatch</span>
            </CardTitle>
            <CardDescription>
              Test the complete alert lifecycle safely in simulation mode (no real SMS/calls) or trigger a real household SOS.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              {SIMULATION_SCENARIOS.map((scenario) => (
                <div
                  key={scenario.type}
                  className="flex flex-col justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3.5"
                >
                  <div>
                    <p className="font-bold text-[var(--text-primary)]">{scenario.label}</p>
                    <p className="mt-1 text-xs text-[var(--text-secondary)]">{scenario.description}</p>
                  </div>
                  <Button
                    variant="destructive"
                    size="sm"
                    className="mt-3 min-h-[42px]"
                    disabled={triggerEmergencyMut.isPending}
                    onClick={() => {
                      void unlockEmergencyAudio();
                      triggerEmergencyMut.mutate({
                        emergency_type: scenario.type,
                        severity: 'critical',
                        reason: scenario.reason,
                        is_simulation: true,
                        location_consent: gpsConsent,
                        location_label: locationLabel,
                        latitude: coords?.lat,
                        longitude: coords?.lng,
                        accuracy: coords?.accuracy,
                      });
                    }}
                  >
                    <Siren className="h-4 w-4" aria-hidden="true" />
                    <span>{scenario.label}</span>
                  </Button>
                </div>
              ))}
            </div>

            <div className="border-t border-[var(--border-subtle)] pt-4">
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-[var(--status-danger)]">
                Live Emergency Trigger (0s → 30s → 60s → 120s Escalation)
              </p>
              <div className="flex flex-wrap gap-2">
                <Input
                  aria-label="Emergency reason"
                  placeholder="Optional reason (e.g. Caregiver triggered critical check)"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  className="min-w-[220px] flex-1"
                />
                <Button
                  variant="destructive"
                  size="lg"
                  disabled={triggerEmergencyMut.isPending}
                  onClick={() => {
                    void unlockEmergencyAudio();
                    triggerEmergencyMut.mutate({
                      emergency_type: 'caregiver_manual',
                      severity: 'critical',
                      reason: customReason.trim() || 'Caregiver initiated urgent SOS dispatch',
                      is_simulation: false,
                      location_consent: gpsConsent,
                      location_label: locationLabel,
                      latitude: coords?.lat,
                      longitude: coords?.lng,
                      accuracy: coords?.accuracy,
                    });
                  }}
                >
                  <PhoneCall className="h-4 w-4" aria-hidden="true" />
                  <span>Trigger Live SOS</span>
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Emergency History Log ({historyList.length})</span>
          </CardTitle>
          <CardDescription>
            Every SOS alert is logged with timestamps, GPS links, notification audit status, and SHA-256 tamper-evident integrity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {historyList.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
              No emergencies logged yet. Use any Simulation button above to preview the full GPS &amp; escalation lifecycle.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {historyList.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-4"
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={statusBadgeVariant(item.status)}>
                        {item.status}
                      </Badge>
                      <Badge variant="neutral" className="capitalize">
                        {item.emergency_type.replace('_', ' ')}
                      </Badge>
                      {item.is_simulation && <Badge variant="info">Simulation</Badge>}
                      <span className="font-mono text-xs text-[var(--text-muted)]">{item.id}</span>
                    </div>
                    <p className="font-semibold text-[var(--text-primary)]">
                      {item.elderly_person_name} — {item.reason}
                    </p>
                    <p className="text-xs text-[var(--text-secondary)]">
                      Time: {item.created_at.slice(0, 10)}{' '}
                      {formatTimeInZone(item.created_at, 'Asia/Kolkata')} IST · GPS:{' '}
                      {item.location_status} ({item.address || item.location_label})
                      {item.acknowledged_by_name
                        ? ` · Ack by ${item.acknowledged_by_name} (${item.response_time_seconds ?? 0}s)`
                        : ''}
                      {item.responding_by_name ? ` · Responding: ${item.responding_by_name}` : ''}
                      {item.resolved_by_name
                        ? ` · Resolved by ${item.resolved_by_name} (${item.resolution_time_seconds ?? 0}s)`
                        : ''}
                      {item.cancelled_by_name ? ` · Cancelled by ${item.cancelled_by_name}` : ''}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {item.maps_url && (
                      <Button asChild variant="outline" size="sm">
                        <a href={item.maps_url} target="_blank" rel="noopener noreferrer">
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Map</span>
                        </a>
                      </Button>
                    )}
                    {item.status === 'ACTIVE' && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => acknowledgeEmergencyMut.mutate({ emergencyId: item.id })}
                      >
                        Acknowledge
                      </Button>
                    )}
                    {(item.status === 'ACTIVE' || item.status === 'ACKNOWLEDGED') && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => respondEmergencyMut.mutate({ emergencyId: item.id })}
                      >
                        I Am Responding
                      </Button>
                    )}
                    {item.status !== 'RESOLVED' && item.status !== 'CANCELLED' && (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => resolveEmergencyMut.mutate({ emergencyId: item.id })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mark Safe</span>
                      </Button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </Container>
  );
}
