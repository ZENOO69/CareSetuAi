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
export type MemberDetail = components['schemas']['MemberDetail'];
export type InviteCaregiverRequest = components['schemas']['InviteCaregiverRequest'];
export type WellnessCreateRequest = components['schemas']['WellnessCreateRequest'];
export type WellnessEntryOut = components['schemas']['WellnessEntryOut'];
export type RecordBookResponse = components['schemas']['RecordBookResponse'];
export type RecordBookItemOut = components['schemas']['RecordBookItemOut'];
export type SosTriggerRequest = components['schemas']['SosTriggerRequest'];
export type SosAlertOut = components['schemas']['SosAlertOut'];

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
