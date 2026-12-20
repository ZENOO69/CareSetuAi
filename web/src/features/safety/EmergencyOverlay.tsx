import * as React from 'react';
import {
  CheckCircle2,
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
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/features/auth/useAuth';
import { useActiveHouseholdId, useEmergencyMutations } from '@/features/tasks/useTodayPlan';
import { useUIStore } from '@/stores/uiStore';
import { formatTimeInZone } from '@/utils/date';
import {
  stopEmergencySirenAndSpeech,
  unlockEmergencyAudio,
  useEmergencyAudioLoop,
} from './useEmergencyAudio';
import { useLiveGpsTracker } from './useLiveGpsTracker';

function formatElapsed(createdAtIso: string, nowMs: number): string {
  const start = Date.parse(createdAtIso);
  if (Number.isNaN(start)) return '00:00';
  const diffSec = Math.max(0, Math.floor((nowMs - start) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function EmergencyOverlay({ householdId = 'home-1' }: { householdId?: string }) {
  const activeHouseholdId = useActiveHouseholdId(householdId);
  const { account } = useAuth();
  const demoActorId = useUIStore((s) => s.demoActorId);
  const consumerMode = useUIStore((s) => s.consumerMode);
  const caretakerToken = useUIStore((s) => s.caretakerToken);
  const emergencies = useUIStore((s) => s.emergencies);
  const soundEnabled = useUIStore((s) => s.soundEnabled);
  const soundBlockedReason = useUIStore((s) => s.soundBlockedReason);
  const localSilencedIds = useUIStore((s) => s.localSilencedIds);
  const silenceEmergencyLocally = useUIStore((s) => s.silenceEmergencyLocally);

  const effectiveRole = account ? account.role : demoActorId === 'mem-3' ? 'older_adult' : 'caregiver';
  const currentActorId = account?.member_id ?? demoActorId;
  const isElderRole = effectiveRole === 'older_adult';

  const {
    silenceEmergencyMut,
    acknowledgeEmergencyMut,
    respondEmergencyMut,
    resolveEmergencyMut,
    cancelEmergencyMut,
    stopSharingMut,
  } = useEmergencyMutations(activeHouseholdId);

  const isLockedConsumer = consumerMode && !caretakerToken;
  const unresolved = isLockedConsumer
    ? undefined
    : emergencies.find(
        (item) =>
          item.status === 'ACTIVE' ||
          item.status === 'ACKNOWLEDGED' ||
          item.status === 'HELP_ON_THE_WAY',
      );

  const activeForAudio =
    unresolved && unresolved.status === 'ACTIVE' ? unresolved : undefined;

  useEmergencyAudioLoop(activeForAudio);

  const isSourceDevice = Boolean(
    unresolved &&
      (unresolved.elderly_person_id === currentActorId ||
        unresolved.triggered_by_id === currentActorId),
  );
  const gpsState = useLiveGpsTracker({
    emergency: unresolved,
    householdId: activeHouseholdId,
    isSourceDevice,
    consentGranted: Boolean(unresolved?.location_sharing_active),
  });

  const [nowMs, setNowMs] = React.useState(() => Date.now());
  React.useEffect(() => {
    if (!unresolved || import.meta.env.MODE === 'test') return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [unresolved]);

  if (!unresolved) return null;

  const isActive = unresolved.status === 'ACTIVE';
  const isLocallySilenced =
    Boolean(unresolved.silenced_at) || localSilencedIds.includes(unresolved.id);
  const initials = unresolved.elderly_person_name
    .split(/\s+/)
    .map((p) => p[0] ?? '')
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="emergency-overlay-title"
      className="fixed inset-0 z-[95] overflow-y-auto bg-[#3b060a]/95 p-3 text-white backdrop-blur-sm sm:p-6"
    >
      <div
        className="mx-auto flex min-h-full max-w-4xl flex-col justify-between rounded-[var(--radius-xl)] border-4 border-red-400 bg-gradient-to-b from-[#690b12] to-[#3f070c] p-5 shadow-2xl sm:p-8 motion-safe:animate-[pulse_2.2s_ease-in-out_infinite]"
        style={{ animationIterationCount: isActive ? 'infinite' : '0' }}
      >
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-red-600 text-white shadow-lg ring-4 ring-red-300/60">
                <Siren className="h-8 w-8" aria-hidden="true" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="danger" className="bg-white text-red-900">
                    {unresolved.is_simulation ? 'SIMULATION DEMO' : 'LIVE SOS ALERT'}
                  </Badge>
                  <Badge variant="warning" className="bg-amber-300 text-slate-950">
                    Status: {unresolved.status} · Escalation Stage {unresolved.escalation_stage}/4
                  </Badge>
                  <Badge variant="info" className="bg-sky-200 text-slate-950">
                    <Radio className="mr-1 h-3 w-3" aria-hidden="true" />
                    GPS: {isSourceDevice ? gpsState.trackingStatus || unresolved.location_status : unresolved.location_status}
                  </Badge>
                </div>
                <h1
                  id="emergency-overlay-title"
                  className="mt-1 text-2xl font-black tracking-wide text-white sm:text-4xl"
                >
                  EMERGENCY ALERT
                </h1>
              </div>
            </div>

            <div className="rounded-[var(--radius-lg)] border border-red-300/40 bg-black/35 px-4 py-2 text-right">
              <p className="text-xs font-semibold uppercase tracking-wider text-red-200">
                Elapsed Time
              </p>
              <p className="font-mono text-2xl font-bold text-white sm:text-3xl">
                {formatElapsed(unresolved.created_at, nowMs)}
              </p>
            </div>
          </div>

          {(!soundEnabled || soundBlockedReason) && isActive && !isLocallySilenced && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-md)] border border-amber-300 bg-amber-950/80 px-4 py-3 text-amber-100">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <VolumeX className="h-5 w-5 text-amber-300" aria-hidden="true" />
                <span>
                  {soundBlockedReason ||
                    'Browser audio playback requires activation for the loud siren.'}
                </span>
              </div>
              <Button
                variant="default"
                size="sm"
                className="bg-amber-400 text-slate-950 hover:bg-amber-300"
                onClick={() => void unlockEmergencyAudio()}
              >
                <Volume2 className="h-4 w-4" aria-hidden="true" />
                <span>Activate Sound Now</span>
              </Button>
            </div>
          )}

          <div className="grid gap-4 rounded-[var(--radius-lg)] border border-red-300/35 bg-black/30 p-4 sm:grid-cols-[auto_1fr] sm:p-5">
            {unresolved.elderly_photo_url ? (
              <img
                src={unresolved.elderly_photo_url}
                alt={unresolved.elderly_person_name}
                className="h-24 w-24 rounded-full border-2 border-white object-cover"
              />
            ) : (
              <div
                aria-hidden="true"
                className="flex h-24 w-24 items-center justify-center rounded-full border-2 border-red-200 bg-red-800 text-3xl font-extrabold text-white"
              >
                {initials || 'SOS'}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-red-200">
                  Older Adult
                </p>
                <p className="text-2xl font-bold text-white">{unresolved.elderly_person_name}</p>
                <p className="mt-1 text-sm text-red-100">
                  Triggered by {unresolved.triggered_by_name}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-red-200">
                  Reason & Timestamp (IST)
                </p>
                <p className="text-lg font-bold text-amber-200">{unresolved.reason}</p>
                <p className="mt-1 text-sm text-red-100">
                  {formatTimeInZone(unresolved.created_at, 'Asia/Kolkata')} ·{' '}
                  {unresolved.created_at.slice(0, 10)}
                </p>
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-red-200">
                  Last Known Location ({unresolved.location_status})
                </p>
                <p className="text-sm font-semibold text-white">
                  {unresolved.address || unresolved.location_label}
                </p>
                {typeof unresolved.latitude === 'number' && typeof unresolved.longitude === 'number' && (
                  <p className="mt-0.5 font-mono text-xs text-red-100">
                    {unresolved.latitude.toFixed(5)}, {unresolved.longitude.toFixed(5)}
                    {unresolved.accuracy ? ` (±${Math.round(unresolved.accuracy)}m)` : ''}
                    {unresolved.location_timestamp
                      ? ` · ${formatTimeInZone(unresolved.location_timestamp, 'Asia/Kolkata')} IST`
                      : ''}
                  </p>
                )}
              </div>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-red-200">
                  Emergency Contact
                </p>
                <p className="text-sm font-semibold text-white">
                  {unresolved.emergency_contact_phone || 'Not configured (call 108 / 112)'}
                </p>
              </div>
            </div>
          </div>

          {unresolved.escalation_log.length > 0 && (
            <div className="rounded-[var(--radius-md)] border border-red-300/25 bg-black/25 p-3 text-xs text-red-100">
              <p className="mb-1 font-bold uppercase tracking-wider text-red-200">
                Escalation Timeline
              </p>
              <ul className="space-y-1">
                {unresolved.escalation_log.slice(-4).map((line, idx) => (
                  <li key={`${idx}-${line.slice(0, 16)}`}>{line}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-6 grid gap-3 border-t border-red-300/30 pt-5 sm:grid-cols-2 lg:grid-cols-3">
          <Button
            asChild
            variant="default"
            size="elder"
            className="min-h-[54px] bg-white font-extrabold text-red-900 hover:bg-red-50"
          >
            <a href="tel:112">
              <PhoneCall className="h-5 w-5" aria-hidden="true" />
              <span>CALL 112 SERVICES</span>
            </a>
          </Button>

          {unresolved.emergency_contact_phone && (
            <Button
              asChild
              variant="outline"
              size="elder"
              className="min-h-[54px] border-white bg-transparent text-white hover:bg-white/15"
            >
              <a href={`tel:${unresolved.emergency_contact_phone}`}>
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                <span>{isElderRole ? 'CALL FAMILY CONTACT' : 'CALL ELDER / CONTACT'}</span>
              </a>
            </Button>
          )}

          <Button
            asChild
            variant="outline"
            size="elder"
            className="min-h-[54px] border-white bg-transparent text-white hover:bg-white/15"
          >
            <a
              href={unresolved.maps_url || 'https://www.google.com/maps/search/?api=1&query=Mumbai,India'}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MapPin className="h-5 w-5" aria-hidden="true" />
              <span>VIEW LIVE LOCATION</span>
            </a>
          </Button>

          {unresolved.navigation_url && (
            <Button
              asChild
              variant="outline"
              size="elder"
              className="min-h-[54px] border-sky-200 bg-sky-900/40 text-white hover:bg-sky-800/60"
            >
              <a href={unresolved.navigation_url} target="_blank" rel="noopener noreferrer">
                <Navigation className="h-5 w-5" aria-hidden="true" />
                <span>START NAVIGATION</span>
              </a>
            </Button>
          )}

          <Button
            variant="secondary"
            size="elder"
            className="min-h-[54px] bg-amber-300 font-bold text-slate-950 hover:bg-amber-200"
            disabled={isLocallySilenced || silenceEmergencyMut.isPending}
            onClick={() => {
              stopEmergencySirenAndSpeech();
              silenceEmergencyLocally(unresolved.id);
              silenceEmergencyMut.mutate(unresolved.id);
            }}
          >
            <VolumeX className="h-5 w-5" aria-hidden="true" />
            <span>{isLocallySilenced ? 'ALARM SILENCED' : 'SILENCE ALARM'}</span>
          </Button>

          {!isElderRole ? (
            <>
              <Button
                variant="default"
                size="elder"
                className="min-h-[54px] bg-sky-600 font-bold text-white hover:bg-sky-500"
                disabled={!isActive || acknowledgeEmergencyMut.isPending}
                onClick={() => acknowledgeEmergencyMut.mutate({ emergencyId: unresolved.id })}
              >
                <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                <span>
                  {unresolved.status === 'ACKNOWLEDGED'
                    ? `ACKNOWLEDGED (${unresolved.acknowledged_by_name ?? 'Caregiver'})`
                    : 'ACKNOWLEDGE ALERT'}
                </span>
              </Button>

              <Button
                variant="default"
                size="elder"
                className="min-h-[54px] bg-blue-600 font-bold text-white hover:bg-blue-500"
                disabled={unresolved.status === 'HELP_ON_THE_WAY' || respondEmergencyMut.isPending}
                onClick={() => respondEmergencyMut.mutate({ emergencyId: unresolved.id })}
              >
                <Navigation className="h-5 w-5" aria-hidden="true" />
                <span>
                  {unresolved.status === 'HELP_ON_THE_WAY'
                    ? `ON THE WAY (${unresolved.responding_by_name ?? 'Caregiver'})`
                    : 'I AM RESPONDING'}
                </span>
              </Button>
            </>
          ) : (
            <div className="flex min-h-[54px] items-center justify-center gap-2 rounded-[var(--radius-md)] border border-sky-300/40 bg-sky-950/60 px-4 text-center text-sm font-semibold text-sky-100">
              <ShieldAlert className="h-5 w-5 shrink-0 text-sky-300" aria-hidden="true" />
              <span>
                {unresolved.status === 'HELP_ON_THE_WAY'
                  ? `Help on the way: ${unresolved.responding_by_name ?? 'Caregiver'}`
                  : unresolved.status === 'ACKNOWLEDGED'
                    ? `Caregiver responding: ${unresolved.acknowledged_by_name ?? 'Caregiver'}`
                    : 'Caregivers alerted · Waiting for response'}
              </span>
            </div>
          )}

          {unresolved.location_sharing_active && (
            <Button
              variant="outline"
              size="elder"
              className="min-h-[54px] border-amber-200 bg-black/30 font-semibold text-amber-100 hover:bg-black/50"
              disabled={stopSharingMut.isPending}
              onClick={() => {
                gpsState.stopNow();
                stopSharingMut.mutate(unresolved.id);
              }}
            >
              <ShieldOff className="h-5 w-5" aria-hidden="true" />
              <span>STOP SHARING GPS</span>
            </Button>
          )}

          <Button
            variant="outline"
            size="elder"
            className="min-h-[54px] border-red-200 bg-black/30 font-semibold text-white hover:bg-black/50"
            disabled={cancelEmergencyMut.isPending}
            onClick={() => {
              gpsState.stopNow();
              stopEmergencySirenAndSpeech();
              cancelEmergencyMut.mutate({ emergencyId: unresolved.id, body: { note: 'Accidental SOS cancelled' } });
            }}
          >
            <XCircle className="h-5 w-5" aria-hidden="true" />
            <span>CANCEL ACCIDENTAL ALERT</span>
          </Button>

          <Button
            variant="default"
            size="elder"
            className="min-h-[54px] bg-emerald-600 font-extrabold text-white hover:bg-emerald-500 sm:col-span-2 lg:col-span-3"
            disabled={resolveEmergencyMut.isPending}
            onClick={() => {
              gpsState.stopNow();
              stopEmergencySirenAndSpeech();
              resolveEmergencyMut.mutate({ emergencyId: unresolved.id });
            }}
          >
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            <span>MARK AS SAFE · RESOLVE</span>
          </Button>
        </div>

        <p className="mt-3 text-center text-xs text-red-200">
          Silencing the alarm mutes device sound only and keeps the emergency ACTIVE across connected caregivers until Marked as Safe.
        </p>
      </div>
    </div>
  );
}
