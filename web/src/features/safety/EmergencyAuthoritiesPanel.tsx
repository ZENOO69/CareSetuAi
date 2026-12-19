import {
  Ambulance,
  Copy,
  HeartPulse,
  Hospital,
  PhoneCall,
  Share2,
  Shield,
} from 'lucide-react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { useUIStore } from '@/stores/uiStore';
import type { EmergencyOut } from '@/types/domain';

export function EmergencyAuthoritiesPanel({ emergency }: { emergency: EmergencyOut }) {
  const addToast = useUIStore((s) => s.addToast);
  const hasCoords =
    typeof emergency.latitude === 'number' && typeof emergency.longitude === 'number';
  const queryAnchor = hasCoords
    ? `${emergency.latitude!.toFixed(5)},${emergency.longitude!.toFixed(5)}`
    : encodeURIComponent(emergency.address || emergency.location_label || 'Mumbai, India');

  const hospitalUrl = `https://www.google.com/maps/search/hospital+near+${queryAnchor}`;
  const policeUrl = `https://www.google.com/maps/search/police+station+near+${queryAnchor}`;
  const ambulanceUrl = `https://www.google.com/maps/search/ambulance+service+near+${queryAnchor}`;

  const coordsText = hasCoords
    ? `${emergency.latitude!.toFixed(6)}, ${emergency.longitude!.toFixed(6)}`
    : emergency.location_label;

  const handleCopyCoords = async () => {
    try {
      await navigator.clipboard.writeText(coordsText);
      addToast({
        title: 'Location copied',
        description: coordsText,
        variant: 'success',
      });
    } catch {
      addToast({
        title: 'Copy unavailable',
        description: coordsText,
        variant: 'info',
      });
    }
  };

  const handleShareLocation = async () => {
    const shareText = `Emergency SOS for ${emergency.elderly_person_name}: ${emergency.maps_url || coordsText}`;
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Elder Care AI Emergency — ${emergency.elderly_person_name}`,
          text: shareText,
          url: emergency.maps_url || undefined,
        });
        return;
      } catch {
        return;
      }
    }
    await handleCopyCoords();
  };

  const medical = emergency.responder_medical;

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card className="border-red-200 dark:border-red-900">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-[var(--status-danger)]">
            <PhoneCall className="h-5 w-5" aria-hidden="true" />
            <span>India Emergency Services &amp; Nearby Help</span>
          </CardTitle>
          <CardDescription>
            Direct calling and nearby responder search (no automated dispatch claimed unless an authorized partner API confirms).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-2.5 sm:grid-cols-2">
            <Button asChild variant="destructive" size="lg" className="min-h-[48px] font-bold">
              <a href="tel:112">
                <PhoneCall className="h-5 w-5" aria-hidden="true" />
                <span>Call 112 (Emergency India)</span>
              </a>
            </Button>
            {emergency.emergency_contact_phone && (
              <Button asChild variant="outline" size="lg" className="min-h-[48px] font-bold">
                <a href={`tel:${emergency.emergency_contact_phone}`}>
                  <PhoneCall className="h-5 w-5" aria-hidden="true" />
                  <span>Call Contact</span>
                </a>
              </Button>
            )}
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <Button asChild variant="outline" size="sm">
              <a href={hospitalUrl} target="_blank" rel="noopener noreferrer">
                <Hospital className="h-4 w-4" aria-hidden="true" />
                <span>Nearest Hospital</span>
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={policeUrl} target="_blank" rel="noopener noreferrer">
                <Shield className="h-4 w-4" aria-hidden="true" />
                <span>Police Station</span>
              </a>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={ambulanceUrl} target="_blank" rel="noopener noreferrer">
                <Ambulance className="h-4 w-4" aria-hidden="true" />
                <span>Ambulance Search</span>
              </a>
            </Button>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleCopyCoords()}>
              <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Copy Coordinates</span>
            </Button>
            <Button type="button" variant="secondary" size="sm" onClick={() => void handleShareLocation()}>
              <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Share Location</span>
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-2">
              <HeartPulse className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Responder Medical Info Sheet</span>
            </CardTitle>
            <Badge variant={medical?.consent_approved ? 'success' : 'neutral'}>
              {medical?.consent_approved ? 'Consent Approved' : 'Privacy Protected'}
            </Badge>
          </div>
          <CardDescription>
            Shared with emergency responders only when explicitly consent-approved by the household caregiver.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <p>
            <strong>Name:</strong> {medical?.elder_name ?? emergency.elderly_person_name}
            {medical?.age ? ` · Age ${medical.age}` : ''}
          </p>
          <p>
            <strong>Emergency Contact:</strong>{' '}
            {medical?.emergency_contact ?? emergency.emergency_contact_phone ?? 'Not configured'}
          </p>
          <p>
            <strong>Current Location:</strong> {emergency.address || emergency.location_label}
          </p>
          {medical?.consent_approved ? (
            <div className="space-y-1 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
              <p>
                <strong>Blood Group:</strong> {medical.blood_group || 'Not listed'}
              </p>
              <p>
                <strong>Known Allergies:</strong> {medical.allergies || 'None listed'}
              </p>
              <p>
                <strong>Approved Conditions:</strong> {medical.medical_conditions || 'None listed'}
              </p>
            </div>
          ) : (
            <p className="text-xs text-[var(--text-secondary)]">
              Medical fields stay private unless consent-approved in Database &amp; Firebase profile intake.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
