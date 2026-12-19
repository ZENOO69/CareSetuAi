import * as React from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Bell, Database, KeyRound, Lock, Send, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/Card';
import { Container } from '@/components/ui/Container';
import { Input } from '@/components/ui/Input';
import { Label } from '@/components/ui/Label';
import { FirebaseStatusWidget } from '@/features/system/FirebaseStatusWidget';
import {
  DEFAULT_HOUSEHOLD_ID,
  useProfiles,
  useTaskMutations,
} from '@/features/tasks/useTodayPlan';
import { formatTimeInZone } from '@/utils/date';

const profileSchema = z.object({
  full_name: z.string().min(2, 'Enter full name.'),
  email: z.string().email('Enter valid email.'),
  password: z.string().optional(),
  role: z.enum(['caregiver', 'coordinator', 'older_adult']),
  organization_name: z.string().min(2, 'Enter organization or household name.'),
  phone_e164: z.string().optional(),
  emergency_contact_name: z.string().optional(),
  emergency_contact_phone: z.string().optional(),
  care_notes: z.string().min(2, 'Enter care or intake details.'),
  fcm_device_token: z.string().optional(),
  age: z.string().optional(),
  blood_group: z.string().optional(),
  allergies: z.string().optional(),
  medical_conditions: z.string().optional(),
  share_medical_in_sos: z.boolean().optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function DatabaseConsolePage() {
  const { data: profiles, isError } = useProfiles(DEFAULT_HOUSEHOLD_ID);
  const { saveProfile, probeFcm } = useTaskMutations(DEFAULT_HOUSEHOLD_ID);
  const [fcmToken, setFcmToken] = React.useState('');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      role: 'caregiver',
      organization_name: 'Prajwalit & Roshan Home',
      care_notes: 'Morning routine & medication reminders.',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    await saveProfile.mutateAsync({
      full_name: values.full_name.trim(),
      email: values.email.trim(),
      password: values.password?.trim() ? values.password.trim() : null,
      role: values.role,
      organization_name: values.organization_name.trim(),
      phone_e164: values.phone_e164?.trim() || null,
      emergency_contact_name: values.emergency_contact_name?.trim() || null,
      emergency_contact_phone: values.emergency_contact_phone?.trim() || null,
      care_notes: values.care_notes.trim(),
      fcm_device_token: values.fcm_device_token?.trim() || null,
      age: values.age?.trim() ? Number(values.age.trim()) || null : null,
      blood_group: values.blood_group?.trim() || null,
      allergies: values.allergies?.trim() || null,
      medical_conditions: values.medical_conditions?.trim() || null,
      share_medical_in_sos: Boolean(values.share_medical_in_sos),
    });
    reset({
      full_name: '',
      email: '',
      password: '',
      role: values.role,
      organization_name: values.organization_name,
      phone_e164: '',
      emergency_contact_name: '',
      emergency_contact_phone: '',
      care_notes: '',
      fcm_device_token: '',
      age: '',
      blood_group: '',
      allergies: '',
      medical_conditions: '',
      share_medical_in_sos: false,
    });
  });

  return (
    <Container size="wide" className="space-y-6">
      <div>
        <p className="text-sm font-semibold text-[var(--brand-primary)]">
          Credentials, Profiles &amp; Connectivity
        </p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">
          Database Intake &amp; Firebase Console
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Verify Firebase/Firestore/FCM connections, store hashed credentials and encrypted care
          profiles in the database, and review saved records.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FirebaseStatusWidget />

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4 text-[var(--accent-warm)]" aria-hidden="true" />
              <span>FCM Push Notification Test</span>
            </CardTitle>
            <CardDescription>
              Verify Firebase Cloud Messaging dispatch using a generic privacy-safe alert payload.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="fcm-token-input">FCM Device Token (leave blank for topic dry-run)</Label>
              <Input
                id="fcm-token-input"
                placeholder="Paste browser/device FCM registration token..."
                value={fcmToken}
                onChange={(e) => setFcmToken(e.target.value)}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="default"
                isLoading={probeFcm.isPending}
                loadingLabel="Testing FCM..."
                onClick={() =>
                  void probeFcm.mutate({
                    device_token: fcmToken.trim() || null,
                    dry_run: true,
                  })
                }
              >
                <Send className="h-4 w-4" aria-hidden="true" />
                <span>Run FCM Dry-Run Probe</span>
              </Button>
              {fcmToken.trim() && (
                <Button
                  variant="outline"
                  disabled={probeFcm.isPending}
                  onClick={() =>
                    void probeFcm.mutate({
                      device_token: fcmToken.trim(),
                      dry_run: false,
                    })
                  }
                >
                  <span>Send Live Push to Token</span>
                </Button>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserPlus className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Store Credentials &amp; Care Information</span>
            </CardTitle>
            <CardDescription>
              Saves into SQLite/PostgreSQL (care_profiles and user_accounts) and syncs to
              Firestore when enabled.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSubmit} className="space-y-3.5" noValidate>
              <div className="space-y-1">
                <Label htmlFor="prof-name">Full name</Label>
                <Input
                  id="prof-name"
                  placeholder="Roshan"
                  hasError={Boolean(errors.full_name)}
                  {...register('full_name')}
                />
                {errors.full_name && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {errors.full_name.message}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="prof-email">Email</Label>
                  <Input
                    id="prof-email"
                    type="email"
                    placeholder="member@eldercare.org"
                    hasError={Boolean(errors.email)}
                    {...register('email')}
                  />
                  {errors.email && (
                    <p role="alert" className="text-xs text-[var(--status-danger)]">
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <Label htmlFor="prof-pw">Account Password (optional)</Label>
                  <Input
                    id="prof-pw"
                    type="password"
                    placeholder="Min 8 chars (hashed)"
                    {...register('password')}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="prof-role">Role</Label>
                  <select
                    id="prof-role"
                    {...register('role')}
                    className="flex h-11 w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 text-sm"
                  >
                    <option value="caregiver">Caregiver</option>
                    <option value="coordinator">Coordinator</option>
                    <option value="older_adult">Older Adult</option>
                  </select>
                </div>

                <div className="space-y-1">
                  <Label htmlFor="prof-org">Household / Company</Label>
                  <Input id="prof-org" {...register('organization_name')} />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="prof-phone">Phone (E.164)</Label>
                  <Input id="prof-phone" placeholder="+9198..." {...register('phone_e164')} />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="prof-emg-phone">Emergency Contact Phone</Label>
                  <Input
                    id="prof-emg-phone"
                    placeholder="+9198..."
                    {...register('emergency_contact_phone')}
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-emg-name">Emergency Contact Name</Label>
                <Input
                  id="prof-emg-name"
                  placeholder="Prajwalit"
                  {...register('emergency_contact_name')}
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-fcm">FCM Device Token (optional)</Label>
                <Input id="prof-fcm" placeholder="FCM token..." {...register('fcm_device_token')} />
              </div>

              <div className="space-y-1">
                <Label htmlFor="prof-notes">Encrypted Care / Intake Notes</Label>
                <textarea
                  id="prof-notes"
                  rows={3}
                  {...register('care_notes')}
                  className="w-full rounded-[var(--radius-md)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 text-sm text-[var(--text-primary)]"
                />
                {errors.care_notes && (
                  <p role="alert" className="text-xs text-[var(--status-danger)]">
                    {errors.care_notes.message}
                  </p>
                )}
              </div>

              <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] p-3">
                <p className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  Responder Medical Summary (Consent-Approved)
                </p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Input placeholder="Age (e.g. 72)" {...register('age')} />
                  <Input placeholder="Blood Group (e.g. B+)" {...register('blood_group')} />
                </div>
                <Input placeholder="Known allergies (optional)" {...register('allergies')} />
                <Input
                  placeholder="Consent-approved medical conditions"
                  {...register('medical_conditions')}
                />
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    {...register('share_medical_in_sos')}
                    className="h-4 w-4 accent-[var(--brand-primary)]"
                  />
                  <span>Approve sharing this medical sheet on Emergency Responder screens</span>
                </label>
              </div>

              <Button
                type="submit"
                className="w-full"
                isLoading={saveProfile.isPending}
                loadingLabel="Saving to database..."
              >
                <Database className="h-4 w-4" aria-hidden="true" />
                <span>Save Information to Database</span>
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[var(--brand-primary)]" aria-hidden="true" />
              <span>Stored Database Records ({profiles?.length ?? 0})</span>
            </CardTitle>
            <CardDescription>
              Passwords are stored as salted PBKDF2-SHA256 hashes; care notes are Fernet encrypted.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {isError ? (
              <p className="text-sm text-[var(--text-secondary)]">
                Sign in on the initial Authentication tab to view stored household profiles.
              </p>
            ) : !profiles || profiles.length === 0 ? (
              <p className="text-sm text-[var(--text-secondary)]">
                No profiles stored yet. Fill out the intake form or create an account to add the
                first record.
              </p>
            ) : (
              <ul className="space-y-3">
                {profiles.map((p) => (
                  <li
                    key={p.id}
                    className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-[var(--text-primary)]">
                          {p.full_name} · <span className="text-[var(--text-secondary)]">{p.email}</span>
                        </p>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {p.organization_name} · Role: {p.role}
                          {p.phone_e164 ? ` · ${p.phone_e164}` : ''}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {p.has_credentials && (
                          <Badge variant="success">
                            <Lock className="h-3 w-3" aria-hidden="true" />
                            <span>{p.hash_algorithm ?? 'PBKDF2-SHA256'}</span>
                          </Badge>
                        )}
                        <Badge variant={p.firestore_synced ? 'info' : 'neutral'}>
                          {p.firestore_synced ? 'Firestore Synced' : 'SQL Stored'}
                        </Badge>
                      </div>
                    </div>
                    <p className="mt-2 text-[var(--text-primary)]">{p.care_notes}</p>
                    <p className="mt-1 font-mono text-[11px] text-[var(--text-muted)]">
                      SHA-256: {p.sha256_hash.slice(0, 20)}… · {formatTimeInZone(p.created_at)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </Container>
  );
}
