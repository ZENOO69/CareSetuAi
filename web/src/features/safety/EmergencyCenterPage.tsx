import * as React from 'react';
import {
  Activity,
  Bell,
  CheckCircle2,
  MapPin,
  PhoneCall,
  Radio,
  ShieldAlert,
  Siren,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import {
  DEFAULT_HOUSEHOLD_ID,
  useEmergencies,
  useEmergencyMutations,
  useTodayPlan,
} from '@/features/tasks/useTodayPlan';
import { playTestEmergencySound, unlockEmergencyAudio } from '@/features/safety/useEmergencyAudio';
import { requestPushPermissionAndRegister } from '@/services/firebase/messaging';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyType } from '@/types/domain';
import { formatTimeInZone } from '@/utils/date';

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
    description: 'Triggers loud siren + voice announcement without real SMS.',
  },
  {
    type: 'manual_sos',
    label: 'Simulate Manual SOS',
    reason: 'Older adult pressed red SOS panic button (Simulation)',
    description: 'Full-screen emergency alert & escalation stage preview.',
  },
  {
    type: 'medical_emergency',
    label: 'Simulate Medical Emergency',
    reason: 'Critical heart-rate / chest distress alert (Simulation)',
    description: 'Multilingual voice announcement & location card demo.',
  },
  {
    type: 'no_response',
    label: 'Simulate No Response',
    reason: 'Missed routine check-in & no response from room sensor (Simulation)',
    description: 'Verifies live overlay restoration across pages & refresh.',
  },
];

export function EmergencyCenterPage() {
  const { data: plan } = useTodayPlan(DEFAULT_HOUSEHOLD_ID);
  const { data: emergencies } = useEmergencies(DEFAULT_HOUSEHOLD_ID);
  const { triggerEmergencyMut, acknowledgeEmergencyMut, resolveEmergencyMut } =
    useEmergencyMutations(DEFAULT_HOUSEHOLD_ID);

  const language = useUIStore((s) => s.language);
  const soundEnabled = useUIStore((s) => s.soundEnabled);
  const soundBlockedReason = useUIStore((s) => s.soundBlockedReason);
  const pushPermission = useUIStore((s) => s.pushPermission);
  const fcmToken = useUIStore((s) => s.fcmToken);
  const wsConnected = useUIStore((s) => s.wsConnected);
  const setPushStatus = useUIStore((s) => s.setPushStatus);
  const addToast = useUIStore((s) => s.addToast);

  const [locationLabel, setLocationLabel] = React.useState('Mumbai Residence, Maharashtra');
  const [coords, setCoords] = React.useState<{ lat: number; lng: number } | null>(null);
  const [customReason, setCustomReason] = React.useState('');
  const [pushNote, setPushNote] = React.useState<string | null>(null);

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
    const res = await requestPushPermissionAndRegister(DEFAULT_HOUSEHOLD_ID, plan?.viewer.id);
    setPushStatus(res.permission, res.fcmToken);
    setPushNote(res.detail);
    addToast({
      title: res.permission === 'granted' ? 'Push Notifications Ready' : 'Notification Permission Info',
      description: res.detail,
      variant: res.permission === 'granted' ? 'success' : 'warning',
    });
  };

  const handleCaptureGps = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      addToast({
        title: 'Geolocation unavailable',
        description: 'Using household address fallback for Maps link.',
        variant: 'info',
      });
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setLocationLabel(
          `GPS (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
        );
        addToast({
          title: 'Live location captured',
          description: 'Google Maps emergency pin updated.',
          variant: 'success',
        });
      },
      () => {
        addToast({
          title: 'Location permission denied',
          description: 'Enter a manual address landmark for emergency responders.',
          variant: 'warning',
        });
      },
    );
  };

  const historyList = emergencies ?? [];

  return (
    <Container size="wide" className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <p className="text-sm font-bold text-[var(--status-danger)]">
            Real-Time SOS · Escalation · Audit History
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight sm:text-3xl">
            Emergency Alert Center
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manage siren audio unlock, push notifications, GPS pin, emergency simulations, and incident response times for {plan?.elder_name ?? 'your household'}.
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

      {/* Sound & Push Readiness Banner */}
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
                'Browsers require one click after login before playing high-volume Web Audio sirens and voice alerts automatically.'}
            </p>
          </div>
          <Button variant="default" size="lg" onClick={() => void handleEnableSound()}>
            <Volume2 className="h-5 w-5" aria-hidden="true" />
            <span>Enable Emergency Sound</span>
          </Button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Audio, Push & Location Controls */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Bell className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Sound &amp; Push Controls</span>
            </CardTitle>
            <CardDescription>
              Unlock alarm audio, test the multilingual voice siren, and register Firebase Cloud Messaging notifications.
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
                <span className="text-sm font-semibold">Background Push Alerts</span>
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

            <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-3">
              <div className="space-y-1">
                <Label htmlFor="emg-location-label">Location Label / Home Address</Label>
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

        {/* Simulate Emergency & Live Triggers */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
              <span>Simulate Emergency &amp; Live SOS Triggers</span>
            </CardTitle>
            <CardDescription>
              Run complete end-to-end demonstrations safely (zero real SMS/calls in simulation mode), or dispatch a real caregiver emergency alert.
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
                        reason: scenario.reason,
                        is_simulation: true,
                        location_label: locationLabel,
                        latitude: coords?.lat,
                        longitude: coords?.lng,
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
                Live Emergency Trigger (Enables 0s -&gt; 30s -&gt; 60s Escalation)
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
                      reason: customReason.trim() || 'Caregiver initiated urgent SOS dispatch',
                      is_simulation: false,
                      location_label: locationLabel,
                      latitude: coords?.lat,
                      longitude: coords?.lng,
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

      {/* Emergency Audit History */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
            <span>Emergency History Log ({historyList.length})</span>
          </CardTitle>
          <CardDescription>
            Every SOS alert is stored with response time, resolution time, location link, and SHA-256 record integrity.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {historyList.length === 0 ? (
            <p className="py-6 text-center text-sm text-[var(--text-secondary)]">
              No emergencies logged yet. Use any Simulation button above to preview the full alert lifecycle.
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
                      <Badge
                        variant={
                          item.status === 'ACTIVE'
                            ? 'danger'
                            : item.status === 'ACKNOWLEDGED'
                              ? 'warning'
                              : 'success'
                        }
                      >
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
                      {formatTimeInZone(item.created_at, 'Asia/Kolkata')} IST · Location:{' '}
                      {item.location_label}
                      {item.acknowledged_by_name
                        ? ` · Ack by ${item.acknowledged_by_name} (${item.response_time_seconds ?? 0}s)`
                        : ''}
                      {item.resolved_by_name
                        ? ` · Resolved by ${item.resolved_by_name} (${item.resolution_time_seconds ?? 0}s)`
                        : ''}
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
                    {item.status !== 'RESOLVED' && (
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
