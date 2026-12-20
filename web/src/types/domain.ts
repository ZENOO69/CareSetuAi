import type { components } from '@/api/schema';

export type DayPlan = components['schemas']['DayPlan'];
export type Task = components['schemas']['Task'];
export type Handover = components['schemas']['Handover'];
export type Member = components['schemas']['Member'];
export type Offer = components['schemas']['Offer'];
export type Reply = components['schemas']['Reply'];
export type Change = components['schemas']['Change'];
export type Problem = components['schemas']['Problem'];

export type CreateTaskRequest = components['schemas']['CreateTaskRequest'];
export type UpdateTaskRequest = components['schemas']['UpdateTaskRequest'];
export type DeleteTaskOut = components['schemas']['DeleteTaskOut'];
export type TaskPriority = NonNullable<Task['priority']>;
export type MemberDetail = components['schemas']['MemberDetail'];
export type InviteCaregiverRequest = components['schemas']['InviteCaregiverRequest'];
export type WellnessCreateRequest = components['schemas']['WellnessCreateRequest'];
export type WellnessEntryOut = components['schemas']['WellnessEntryOut'];
export type RecordBookResponse = components['schemas']['RecordBookResponse'];
export type RecordBookItemOut = components['schemas']['RecordBookItemOut'];
export type SosTriggerRequest = components['schemas']['SosTriggerRequest'];
export type SosAlertOut = components['schemas']['SosAlertOut'];

export type RegisterRequest = components['schemas']['RegisterRequest'];
export type LoginRequest = components['schemas']['LoginRequest'];
export type FirebaseSessionRequest = components['schemas']['FirebaseSessionRequest'];
export type AccountSummaryOut = components['schemas']['AccountSummaryOut'];
export type AuthResponse = components['schemas']['AuthResponse'];
export type ProfileIntakeRequest = components['schemas']['ProfileIntakeRequest'];
export type ProfileRecordOut = components['schemas']['ProfileRecordOut'];
export type ServiceCheck = components['schemas']['ServiceCheck'];
export type FirebaseStatusOut = components['schemas']['FirebaseStatusOut'];
export type FcmTestRequest = components['schemas']['FcmTestRequest'];
export type FcmTestOut = components['schemas']['FcmTestOut'];
export type FirestoreSyncOut = components['schemas']['FirestoreSyncOut'];
export type AssistantChatRequest = components['schemas']['AssistantChatRequest'];
export type AssistantChatResponse = components['schemas']['AssistantChatResponse'];
export type SimpleChatRequest = components['schemas']['SimpleChatRequest'];
export type SimpleChatResponse = components['schemas']['SimpleChatResponse'];
export type HouseholdSetupRequest = components['schemas']['HouseholdSetupRequest'];
export type HouseholdSetupOut = components['schemas']['HouseholdSetupOut'];

export type MumbaiTimeOut = components['schemas']['MumbaiTimeOut'];
export type CaretakerUnlockRequest = components['schemas']['CaretakerUnlockRequest'];
export type CaretakerUnlockOut = components['schemas']['CaretakerUnlockOut'];
export type DeviceTokenRegisterRequest = components['schemas']['DeviceTokenRegisterRequest'];
export type DeviceTokenOut = components['schemas']['DeviceTokenOut'];
export type EmergencyTriggerRequest = components['schemas']['EmergencyTriggerRequest'];
export type EmergencyLocationUpdateRequest = components['schemas']['EmergencyLocationUpdateRequest'];
export type EmergencyActionRequest = components['schemas']['EmergencyActionRequest'];
export type EmergencyOut = components['schemas']['EmergencyOut'];
export type ResponderMedicalSummary = components['schemas']['ResponderMedicalSummary'];
export type EmergencyType = EmergencyOut['emergency_type'];
export type EmergencyStatus = EmergencyOut['status'];
export type LocationStatus = EmergencyOut['location_status'];
export type EmergencySeverity = EmergencyOut['severity'];

export type HouseholdRole = DayPlan['role'];
export type TaskKind = Task['kind'];
export type TaskStatus = Task['status'];

export type DemoActorId = 'mem-1' | 'mem-2' | 'mem-3';

export interface DemoActor {
  id: DemoActorId;
  name: string;
  role: HouseholdRole;
  label: string;
}

export type ThemeMode = 'light' | 'dark' | 'system';

export type ToastVariant = 'info' | 'success' | 'warning' | 'error';

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}
