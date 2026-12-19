import type { Task } from '@/types/domain';

export const DEFAULT_HOUSEHOLD_TZ = 'Asia/Kolkata';

const timeFormatters = new Map<string, Intl.DateTimeFormat>();
const dateFormatters = new Map<string, Intl.DateTimeFormat>();

function getTimeFormatter(locale: string, timeZone: string): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}`;
  let formatter = timeFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone,
    });
    timeFormatters.set(key, formatter);
  }
  return formatter;
}

function getDateFormatter(locale: string, timeZone: string): Intl.DateTimeFormat {
  const key = `${locale}|${timeZone}`;
  let formatter = dateFormatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, {
      weekday: 'long',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone,
    });
    dateFormatters.set(key, formatter);
  }
  return formatter;
}

export function formatTimeInZone(
  isoString: string,
  timeZone: string = DEFAULT_HOUSEHOLD_TZ,
  locale: string = 'en-IN',
): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return isoString;
  }
  return getTimeFormatter(locale, timeZone).format(date);
}

export function formatLocalDate(
  isoDate: string,
  timeZone: string = DEFAULT_HOUSEHOLD_TZ,
  locale: string = 'en-IN',
): string {
  const date = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(date.getTime())) {
    return isoDate;
  }
  return getDateFormatter(locale, timeZone).format(date);
}

export function isTaskOverdue(task: Task, nowIso: string): boolean {
  if (task.status === 'done') {
    return false;
  }
  const dueMs = new Date(task.due_at).getTime();
  const nowMs = new Date(nowIso).getTime();
  return !Number.isNaN(dueMs) && !Number.isNaN(nowMs) && dueMs < nowMs;
}

export function sortTasksForToday(tasks: readonly Task[], nowIso: string): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.status !== b.status) {
      return a.status === 'open' ? -1 : 1;
    }
    const aOverdue = isTaskOverdue(a, nowIso);
    const bOverdue = isTaskOverdue(b, nowIso);
    if (aOverdue !== bOverdue) {
      return aOverdue ? -1 : 1;
    }
    return new Date(a.due_at).getTime() - new Date(b.due_at).getTime();
  });
}
