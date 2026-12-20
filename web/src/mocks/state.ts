import type {
  AccountSummaryOut,
  DayPlan,
  DemoActor,
  DemoActorId,
  EmergencyActionRequest,
  EmergencyLocationUpdateRequest,
  EmergencyOut,
  EmergencyTriggerRequest,
  HouseholdSetupOut,
  HouseholdSetupRequest,
  Member,
  MemberDetail,
  ProfileIntakeRequest,
  ProfileRecordOut,
  RecordBookItemOut,
  RegisterRequest,
  SosAlertOut,
  Task,
  WellnessEntryOut,
} from '@/types/domain';

export const DEMO_HOUSEHOLD_ID = 'home-1';
export const DEMO_LOCAL_DATE = '2027-01-10';
export const DEMO_TIME_ZONE = 'Asia/Kolkata';

export const DEMO_ACTORS: Record<DemoActorId, DemoActor> = {
  'mem-1': { id: 'mem-1', name: 'Prajwalit', role: 'caregiver', label: 'Prajwalit (Caregiver)' },
  'mem-2': { id: 'mem-2', name: 'Roshan', role: 'caregiver', label: 'Roshan (Caregiver)' },
  'mem-3': { id: 'mem-3', name: 'Family Elder', role: 'older_adult', label: 'Family Elder (Older Adult)' },
};

export const CAREGIVER_MEMBERS: Member[] = [
  { id: 'mem-1', name: 'Prajwalit' },
  { id: 'mem-2', name: 'Roshan' },
];

export interface DemoHistoryEntry {
  id: string;
  taskId: string;
  taskTitle: string;
  summary: string;
  actorName: string;
  at: string;
  version: number;
}

interface DemoAccountRecord {
  password: string;
  account: AccountSummaryOut;
}

interface DemoDbState {
  householdName: string;
  items: Task[];
  members: MemberDetail[];
  wellness: WellnessEntryOut[];
  recordBook: RecordBookItemOut[];
  sosAlerts: SosAlertOut[];
  emergencies: EmergencyOut[];
  accounts: DemoAccountRecord[];
  profiles: ProfileRecordOut[];
  nextRequestNum: number;
  history: DemoHistoryEntry[];
  delayMs: number;
}

function pseudoSha256(seed: string): string {
  let acc = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    acc ^= seed.charCodeAt(i);
    acc = Math.imul(acc, 16777619);
  }
  return (Math.abs(acc).toString(16).padStart(8, '0')).repeat(8).slice(0, 64);
}

function createInitialState(): DemoDbState {
  const genesisHash = pseudoSha256('GENESIS|task.completed|mem-1');
  return {
    householdName: 'Prajwalit & Roshan Home',
    items: [
      {
        id: 'task-1',
        title: 'Prepare breakfast',
        kind: 'routine',
        priority: 'medium',
        due_at: '2027-01-10T08:30:00+05:30',
        owner: { id: 'mem-1', name: 'Prajwalit' },
        status: 'done',
        version: 2,
        pending_handover: null,
        completed_at: '2027-01-10T08:40:00+05:30',
      },
      {
        id: 'task-2',
        title: 'Pick up groceries',
        kind: 'household',
        priority: 'medium',
        due_at: '2027-01-10T17:00:00+05:30',
        owner: { id: 'mem-1', name: 'Prajwalit' },
        status: 'open',
        version: 1,
        pending_handover: null,
        completed_at: null,
      },
      {
        id: 'task-3',
        title: 'Evening clinic check-up',
        kind: 'appointment',
        priority: 'high',
        due_at: '2027-01-10T18:00:00+05:30',
        owner: { id: 'mem-2', name: 'Roshan' },
        status: 'open',
        version: 1,
        pending_handover: null,
        completed_at: null,
      },
    ],
    members: [
      { id: 'mem-1', name: 'Prajwalit', role: 'caregiver', phone_e164: '+919800000001', active: true },
      { id: 'mem-2', name: 'Roshan', role: 'caregiver', phone_e164: '+919800000002', active: true },
      { id: 'mem-3', name: 'Family Elder', role: 'older_adult', phone_e164: '+919800000003', active: true },
    ],
    wellness: [
      {
        id: 'well-1',
        author: { id: 'mem-1', name: 'Prajwalit' },
        mood: 'calm',
        note: 'Morning tea and blood pressure check completed calmly.',
        sha256_hash: pseudoSha256('well-1'),
        recorded_at: '2027-01-10T09:00:00+05:30',
      },
    ],
    recordBook: [
      {
        id: 'rec-1',
        seq: 1,
        event_type: 'task.completed',
        actor_name: 'Prajwalit',
        summary: "'Prepare breakfast' marked done by Prajwalit",
        prev_hash: 'GENESIS',
        entry_hash: genesisHash,
        created_at: '2027-01-10T08:40:00+05:30',
      },
    ],
    sosAlerts: [],
    emergencies: [],
    accounts: [],
    profiles: [],
    nextRequestNum: 1,
    history: [
      {
        id: 'hist-1',
        taskId: 'task-1',
        taskTitle: 'Prepare breakfast',
        summary: 'Marked done by Prajwalit',
        actorName: 'Prajwalit',
        at: '2027-01-10T08:40:00+05:30',
        version: 2,
      },
    ],
    delayMs: 0,
  };
}

let db: DemoDbState = createInitialState();

export function resetDemoDb(): void {
  db = createInitialState();
}

export function setDemoNetworkDelay(delayMs: number): void {
  db.delayMs = delayMs;
}

export function getDemoNetworkDelay(): number {
  return db.delayMs;
}

export function getDemoHistory(): DemoHistoryEntry[] {
  return [...db.history];
}

export function appendDemoRecordBook(event_type: string, actor_name: string, summary: string, created_at: string): void {
  const prev = db.recordBook[0];
  const seq = prev ? prev.seq + 1 : 1;
  const prev_hash = prev ? prev.entry_hash : 'GENESIS';
  const entry_hash = pseudoSha256(`${prev_hash}|${event_type}|${summary}|${seq}`);
  db.recordBook.unshift({
    id: `rec-${seq}`,
    seq,
    event_type,
    actor_name,
    summary,
    prev_hash,
    entry_hash,
    created_at,
  });
}

export function getDemoDayPlan(actorId: DemoActorId): DayPlan {
  const liveMember = db.members.find((m) => m.id === actorId);
  const fallbackActor = DEMO_ACTORS[actorId];
  const elder = db.members.find((m) => m.role === 'older_adult' && m.active);
  return {
    household_id: DEMO_HOUSEHOLD_ID,
    household_name: db.householdName,
    elder_name: elder?.name ?? 'Family Elder',
    local_date: DEMO_LOCAL_DATE,
    time_zone: DEMO_TIME_ZONE,
    viewer: {
      id: liveMember?.id ?? fallbackActor.id,
      name: liveMember?.name ?? fallbackActor.name,
    },
    role: liveMember?.role ?? fallbackActor.role,
    items: structuredClone(db.items),
  };
}

export function getDemoTasks(): Task[] {
  return db.items;
}

export function addDemoTask(task: Task, actorName: string): Task {
  db.items.push(structuredClone(task));
  appendDemoRecordBook('task.created', actorName, `Scheduled '${task.title}' assigned to ${task.owner.name}`, task.due_at);
  return structuredClone(task);
}

export function updateDemoTask(updated: Task, historyEntry?: Omit<DemoHistoryEntry, 'id'>): Task {
  const index = db.items.findIndex((t) => t.id === updated.id);
  if (index >= 0) {
    db.items[index] = structuredClone(updated);
  }
  if (historyEntry) {
    db.history.unshift({
      id: `hist-${Date.now()}-${db.history.length + 1}`,
      ...historyEntry,
    });
    appendDemoRecordBook('task.updated', historyEntry.actorName, historyEntry.summary, historyEntry.at);
  }
  return structuredClone(updated);
}

export function deleteDemoTask(taskId: string, actorName: string): Task | null {
  const index = db.items.findIndex((t) => t.id === taskId);
  if (index < 0) return null;
  const [removed] = db.items.splice(index, 1);
  if (!removed) return null;
  appendDemoRecordBook('task.deleted', actorName, `Deleted '${removed.title}' (v${removed.version})`, '2027-01-10T15:20:00+05:30');
  return structuredClone(removed);
}

export function getDemoMembers(): MemberDetail[] {
  return structuredClone(db.members);
}

export function addDemoMember(
  name: string,
  phone_e164: string | null,
  actorName: string,
  role: 'caregiver' | 'older_adult' = 'caregiver',
  email: string | null = null,
): MemberDetail {
  const member: MemberDetail = {
    id: `mem-${db.members.length + 1}`,
    name,
    email,
    role,
    phone_e164,
    active: true,
  };
  db.members.push(member);
  appendDemoRecordBook('family.invited', actorName, `${actorName} invited ${role} ${name}`, '2027-01-10T15:15:00+05:30');
  return structuredClone(member);
}

export function revokeDemoMember(memberId: string, actorName: string): MemberDetail | null {
  const member = db.members.find((m) => m.id === memberId);
  if (!member) return null;
  member.active = false;
  appendDemoRecordBook('family.revoked', actorName, `${actorName} revoked access for ${member.name}`, '2027-01-10T15:16:00+05:30');
  return structuredClone(member);
}

export function getDemoWellness(): WellnessEntryOut[] {
  return structuredClone(db.wellness);
}

export function addDemoWellness(author: Member, mood: string, note: string): WellnessEntryOut {
  const entry: WellnessEntryOut = {
    id: `well-${db.wellness.length + 1}`,
    author,
    mood,
    note,
    sha256_hash: pseudoSha256(`${author.id}|${mood}|${note}`),
    recorded_at: '2027-01-10T15:20:00+05:30',
  };
  db.wellness.unshift(entry);
  appendDemoRecordBook('wellness.logged', author.name, `${author.name} logged a '${mood}' wellness diary note`, entry.recorded_at);
  return structuredClone(entry);
}

export function getDemoRecordBook() {
  return {
    household_id: DEMO_HOUSEHOLD_ID,
    chain_valid: true,
    entries: structuredClone(db.recordBook),
  };
}

export function getDemoSosAlerts(): SosAlertOut[] {
  return structuredClone(db.sosAlerts);
}

export function addDemoSosAlert(actor: Member, reason: string, notifyPhone?: string | null): SosAlertOut {
  const phones = db.members.filter((m) => m.active && m.phone_e164).map((m) => m.phone_e164!);
  if (notifyPhone?.trim()) phones.push(notifyPhone.trim());
  const alert: SosAlertOut = {
    id: `sos-${db.sosAlerts.length + 1}`,
    triggered_by: actor,
    reason,
    delivery_status: 'demo_simulated_sms_preview',
    recipients_summary: Array.from(new Set(phones)).join(', '),
    sha256_hash: pseudoSha256(`${actor.id}|${reason}|${db.sosAlerts.length}`),
    created_at: '2027-01-10T15:25:00+05:30',
  };
  db.sosAlerts.unshift(alert);
  appendDemoRecordBook('sos.triggered', actor.name, `SOS triggered by ${actor.name}: ${reason}`, alert.created_at);
  return structuredClone(alert);
}

export function getDemoEmergencies(): EmergencyOut[] {
  return structuredClone(db.emergencies);
}

export function triggerDemoEmergency(actor: Member, body: EmergencyTriggerRequest): EmergencyOut {
  const elder = db.members.find((m) => m.role === 'older_adult' && m.active);
  const caregiver = db.members.find((m) => m.role === 'caregiver' && m.active);
  const loc = body.address?.trim() || body.location_label?.trim() || 'Mumbai Residence, Maharashtra';
  const id = `emg-${Date.now().toString(36)}`;
  const lat = body.latitude ?? 19.076;
  const lng = body.longitude ?? 72.8777;
  const item: EmergencyOut = {
    id,
    household_id: DEMO_HOUSEHOLD_ID,
    elderly_person_id: elder?.id ?? actor.id,
    elderly_person_name: elder?.name ?? 'Family Elder',
    elderly_photo_url: body.elderly_photo_url ?? null,
    triggered_by_id: actor.id,
    triggered_by_name: actor.name,
    emergency_type: body.emergency_type ?? 'manual_sos',
    severity: body.severity ?? 'critical',
    is_simulation: Boolean(body.is_simulation),
    reason: body.reason ?? 'Emergency SOS triggered',
    location_label: loc,
    latitude: lat,
    longitude: lng,
    accuracy: body.accuracy ?? 18,
    speed: body.speed ?? null,
    heading: body.heading ?? null,
    address: body.address ?? null,
    location_status: body.location_status ?? (body.latitude != null ? 'LIVE' : 'FETCHING'),
    location_timestamp: body.location_timestamp ?? new Date().toISOString(),
    location_sharing_active: body.location_consent ?? true,
    maps_url: `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`,
    navigation_url: `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`,
    tracking_url: `/emergencies?incident=${id}&track=demo-track`,
    emergency_contact_phone: body.notify_phone ?? caregiver?.phone_e164 ?? elder?.phone_e164 ?? '+919800000001',
    status: 'ACTIVE',
    assigned_caregivers: [caregiver?.name ?? 'Prajwalit'],
    notification_status: { websocket: 'dispatched', fcm: 'demo', twilio_sms: 'simulation' },
    escalation_stage: 1,
    escalation_log: [
      `Stage 1 (0s): ${body.is_simulation ? '[SIMULATION] ' : ''}Alert active for ${caregiver?.name ?? 'caregiver'}.`,
    ],
    silenced_at: null,
    acknowledged_by_id: null,
    acknowledged_by_name: null,
    acknowledged_at: null,
    response_time_seconds: null,
    responding_by_id: null,
    responding_by_name: null,
    responding_at: null,
    resolved_by_name: null,
    resolved_at: null,
    resolution_time_seconds: null,
    cancelled_by_name: null,
    cancelled_at: null,
    expires_at: new Date(Date.now() + 4 * 3600 * 1000).toISOString(),
    updated_at: new Date().toISOString(),
    responder_medical: {
      elder_name: elder?.name ?? 'Family Elder',
      age: 74,
      blood_group: 'B+',
      allergies: 'None listed',
      medical_conditions: 'Hypertension check',
      emergency_contact: caregiver?.phone_e164 ?? '+919800000001',
      consent_approved: true,
    },
    sha256_hash: pseudoSha256(`${actor.id}|${body.reason}|${db.emergencies.length}`),
    created_at: new Date().toISOString(),
  };
  db.emergencies.unshift(item);
  appendDemoRecordBook('emergency.triggered', actor.name, `Emergency (${item.emergency_type}) for ${item.elderly_person_name}`, item.created_at);
  return structuredClone(item);
}

export function updateDemoEmergencyLocation(
  emergencyId: string,
  body: EmergencyLocationUpdateRequest,
): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item || !item.location_sharing_active) return null;
  const lat = body.latitude ?? item.latitude;
  const lng = body.longitude ?? item.longitude;
  const updated: EmergencyOut = {
    ...item,
    latitude: lat ?? null,
    longitude: lng ?? null,
    accuracy: body.accuracy ?? item.accuracy ?? null,
    speed: body.speed ?? item.speed ?? null,
    heading: body.heading ?? item.heading ?? null,
    address: body.address ?? item.address ?? null,
    location_label: body.address ?? (lat != null && lng != null ? `GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})` : item.location_label),
    location_status: body.location_status ?? item.location_status,
    location_timestamp: body.location_timestamp ?? new Date().toISOString(),
    maps_url:
      lat != null && lng != null
        ? `https://www.google.com/maps/search/?api=1&query=${lat.toFixed(6)},${lng.toFixed(6)}`
        : item.maps_url,
    navigation_url:
      lat != null && lng != null
        ? `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`
        : item.navigation_url,
    updated_at: new Date().toISOString(),
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function respondDemoEmergency(actor: Member, emergencyId: string, body?: EmergencyActionRequest): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    status: 'HELP_ON_THE_WAY',
    acknowledged_by_id: item.acknowledged_by_id ?? actor.id,
    acknowledged_by_name: item.acknowledged_by_name ?? actor.name,
    acknowledged_at: item.acknowledged_at ?? new Date().toISOString(),
    response_time_seconds: item.response_time_seconds ?? 5,
    responding_by_id: actor.id,
    responding_by_name: actor.name,
    responding_at: new Date().toISOString(),
    escalation_log: [
      ...item.escalation_log,
      `Help On The Way by ${actor.name}${body?.note ? ` (${body.note})` : ''}.`,
    ],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function cancelDemoEmergency(actor: Member, emergencyId: string, body?: EmergencyActionRequest): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    status: 'CANCELLED',
    location_sharing_active: false,
    location_status: 'STOPPED',
    cancelled_by_name: actor.name,
    cancelled_at: new Date().toISOString(),
    tracking_url: null,
    escalation_log: [
      ...item.escalation_log,
      `Accidental alert CANCELLED by ${actor.name}${body?.note ? ` (${body.note})` : ''}.`,
    ],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function stopSharingDemoEmergency(actor: Member, emergencyId: string): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    location_sharing_active: false,
    location_status: 'STOPPED',
    tracking_url: null,
    escalation_log: [
      ...item.escalation_log,
      `Live GPS sharing stopped by ${actor.name}.`,
    ],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function silenceDemoEmergency(actor: Member, emergencyId: string): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    silenced_at: new Date().toISOString(),
    escalation_log: [...item.escalation_log, `Silenced on device by ${actor.name} (status remains ${item.status}).`],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function acknowledgeDemoEmergency(actor: Member, emergencyId: string, body?: EmergencyActionRequest): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    status: 'ACKNOWLEDGED',
    acknowledged_by_id: actor.id,
    acknowledged_by_name: actor.name,
    acknowledged_at: new Date().toISOString(),
    response_time_seconds: 6,
    escalation_log: [
      ...item.escalation_log,
      `Acknowledged by ${actor.name}${body?.note ? ` (${body.note})` : ''}.`,
    ],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function resolveDemoEmergency(actor: Member, emergencyId: string, body?: EmergencyActionRequest): EmergencyOut | null {
  const idx = db.emergencies.findIndex((e) => e.id === emergencyId);
  const item = idx !== -1 ? db.emergencies[idx] : undefined;
  if (!item) return null;
  const updated: EmergencyOut = {
    ...item,
    status: 'RESOLVED',
    acknowledged_by_id: item.acknowledged_by_id ?? actor.id,
    acknowledged_by_name: item.acknowledged_by_name ?? actor.name,
    acknowledged_at: item.acknowledged_at ?? new Date().toISOString(),
    response_time_seconds: item.response_time_seconds ?? 12,
    resolved_by_name: actor.name,
    resolved_at: new Date().toISOString(),
    resolution_time_seconds: 12,
    escalation_log: [
      ...item.escalation_log,
      `Marked AS SAFE by ${actor.name}${body?.note ? ` (${body.note})` : ''}.`,
    ],
  };
  db.emergencies[idx] = updated;
  return structuredClone(updated);
}

export function registerDemoAccount(body: RegisterRequest) {
  const email = body.email.trim().toLowerCase();
  const exists = db.accounts.find((a) => a.account.email === email);
  if (exists) return null;

  if (body.organization_name?.trim()) {
    db.householdName = body.organization_name.trim();
  }
  const requestedElder =
    body.role === 'older_adult'
      ? body.full_name.trim()
      : body.elder_name?.trim() || null;
  if (requestedElder) {
    const elder = db.members.find((m) => m.role === 'older_adult' && m.active);
    if (elder) elder.name = requestedElder;
  }

  const account: AccountSummaryOut = {
    id: `acc-${db.accounts.length + 1}`,
    email,
    full_name: body.full_name.trim(),
    role: body.role ?? 'caregiver',
    organization_name: body.organization_name ?? db.householdName,
    household_id: DEMO_HOUSEHOLD_ID,
    member_id: body.role === 'older_adult' ? 'mem-3' : 'mem-1',
    phone_e164: body.phone_e164 ?? null,
    preferred_language: body.preferred_language ?? 'en',
    hash_algorithm: 'pbkdf2_hmac_sha256',
    firestore_synced: false,
    created_at: '2027-01-10T15:30:00+05:30',
  };
  db.accounts.push({ password: body.password, account });
  db.profiles.unshift({
    id: `prof-${db.profiles.length + 1}`,
    full_name: account.full_name,
    email: account.email,
    role: account.role,
    organization_name: account.organization_name,
    household_id: account.household_id,
    phone_e164: account.phone_e164,
    emergency_contact_name: null,
    emergency_contact_phone: null,
    care_notes: 'Account created during registration.',
    has_credentials: true,
    hash_algorithm: 'pbkdf2_hmac_sha256',
    sha256_hash: pseudoSha256(email),
    fcm_registered: Boolean(body.fcm_device_token),
    firestore_synced: false,
    firestore_doc_path: null,
    age: null,
    blood_group: null,
    allergies: null,
    medical_conditions: null,
    share_medical_in_sos: false,
    created_at: account.created_at,
  });
  return { access_token: `cs.demo.${account.id}`, token_type: 'bearer', account };
}

export function loginDemoAccount(
  emailRaw: string,
  password: string,
  expectedPortal?: 'older_adult' | 'caregiver' | null,
) {
  const email = emailRaw.trim().toLowerCase();
  const match = db.accounts.find((a) => a.account.email === email && a.password === password);
  if (!match) return { errorStatus: 401 as const, detail: 'Invalid email or password.' };
  const isElder = match.account.role === 'older_adult';
  if (expectedPortal === 'older_adult' && !isElder) {
    return {
      errorStatus: 403 as const,
      detail: 'This account is registered as a Family Caregiver. Please use the Family Caregiver Login portal.',
    };
  }
  if (expectedPortal === 'caregiver' && isElder) {
    return {
      errorStatus: 403 as const,
      detail: 'This account is registered as an Elderly Family Member. Please use the Elderly Member Login portal.',
    };
  }
  return {
    data: { access_token: `cs.demo.${match.account.id}`, token_type: 'bearer', account: match.account },
  };
}

export function getDemoAccountByToken(token: string | null): AccountSummaryOut | null {
  if (!token || !token.startsWith('cs.demo.')) return null;
  const id = token.slice('cs.demo.'.length);
  return db.accounts.find((a) => a.account.id === id)?.account ?? null;
}

export function getDemoProfiles(): ProfileRecordOut[] {
  return structuredClone(db.profiles);
}

export function saveDemoProfile(body: ProfileIntakeRequest): ProfileRecordOut {
  if (body.organization_name?.trim()) {
    db.householdName = body.organization_name.trim();
  }
  if (body.role === 'older_adult') {
    const elder = db.members.find((m) => m.role === 'older_adult' && m.active);
    if (elder) elder.name = body.full_name.trim();
  }
  const record: ProfileRecordOut = {
    id: `prof-${db.profiles.length + 1}`,
    full_name: body.full_name.trim(),
    email: body.email.trim().toLowerCase(),
    role: body.role ?? 'caregiver',
    organization_name: body.organization_name ?? db.householdName,
    household_id: DEMO_HOUSEHOLD_ID,
    phone_e164: body.phone_e164 ?? null,
    emergency_contact_name: body.emergency_contact_name ?? null,
    emergency_contact_phone: body.emergency_contact_phone ?? null,
    care_notes: body.care_notes ?? 'Standard daily coordination',
    has_credentials: Boolean(body.password),
    hash_algorithm: body.password ? 'pbkdf2_hmac_sha256' : null,
    sha256_hash: pseudoSha256(`${body.email}|${body.full_name}`),
    fcm_registered: Boolean(body.fcm_device_token),
    firestore_synced: false,
    firestore_doc_path: null,
    age: body.age ?? null,
    blood_group: body.blood_group ?? null,
    allergies: body.allergies ?? null,
    medical_conditions: body.medical_conditions ?? null,
    share_medical_in_sos: Boolean(body.share_medical_in_sos),
    created_at: '2027-01-10T15:35:00+05:30',
  };
  db.profiles.unshift(record);
  return structuredClone(record);
}

export function allocateHandoverId(): string {
  const id = `req-${db.nextRequestNum}`;
  db.nextRequestNum += 1;
  return id;
}

export function simulateExternalVersionBump(taskId: string): Task | null {
  const task = db.items.find((t) => t.id === taskId);
  if (!task || task.status === 'done') return null;
  const bumped: Task = {
    ...task,
    version: task.version + 1,
    pending_handover:
      task.pending_handover ?? {
        id: allocateHandoverId(),
        recipient: { id: 'mem-2', name: 'Roshan' },
        requested_at: '2027-01-10T15:10:00+05:30',
      },
  };
  return updateDemoTask(bumped, {
    taskId: bumped.id,
    taskTitle: bumped.title,
    summary: `External update simulated (now v${bumped.version})`,
    actorName: 'Background sync',
    at: '2027-01-10T15:10:00+05:30',
    version: bumped.version,
  });
}

export function updateDemoHouseholdSetup(body: HouseholdSetupRequest): HouseholdSetupOut {
  db.householdName = body.household_name.trim();
  const elder = db.members.find((m) => m.role === 'older_adult' && m.active);
  if (elder) {
    elder.name = body.elder_name.trim();
    if (body.elder_phone !== undefined) {
      elder.phone_e164 = body.elder_phone?.trim() || null;
    }
  }

  const caregivers = db.members.filter((m) => m.role === 'caregiver' && m.active);
  const primary = caregivers[0];
  const secondary = caregivers[1];
  if (body.primary_caregiver_name?.trim() && primary) {
    primary.name = body.primary_caregiver_name.trim();
  }
  if (body.secondary_caregiver_name?.trim() && secondary) {
    secondary.name = body.secondary_caregiver_name.trim();
  }

  db.items = db.items.map((t) => {
    const updatedOwner = db.members.find((m) => m.id === t.owner.id);
    return updatedOwner ? { ...t, owner: { id: updatedOwner.id, name: updatedOwner.name } } : t;
  });

  let clearedTasks = 0;
  if (body.clear_sample_tasks) {
    const before = db.items.length;
    db.items = db.items.filter((t) => !['task-1', 'task-2', 'task-3'].includes(t.id));
    clearedTasks = before - db.items.length;
  }

  appendDemoRecordBook(
    'household.setup_updated',
    primary?.name ?? 'Caregiver',
    `Updated household '${db.householdName}' for ${elder?.name ?? body.elder_name}`,
    '2027-01-10T15:40:00+05:30',
  );

  return {
    household_id: DEMO_HOUSEHOLD_ID,
    household_name: db.householdName,
    elder_name: elder?.name ?? body.elder_name.trim(),
    primary_caregiver_name: primary?.name ?? 'Prajwalit',
    secondary_caregiver_name: secondary?.name ?? '',
    cleared_tasks: clearedTasks,
    firestore_synced: false,
  };
}
