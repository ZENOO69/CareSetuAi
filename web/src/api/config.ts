function normalizeApiBaseUrl(raw?: string): string {
  const cleaned = (raw ?? '').trim().replace(/\/+$/, '');
  if (!cleaned) return '';
  if (/^https?:\/\//i.test(cleaned)) return cleaned;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(cleaned)) {
    return `http://${cleaned}`;
  }
  return `https://${cleaned}`;
}

const configuredBaseUrl = normalizeApiBaseUrl(
  import.meta.env.VITE_API_BASE_URL as string | undefined,
);

export function resolveApiBaseUrl(): string {
  if (import.meta.env.MODE === 'test') {
    return 'http://localhost';
  }
  if (import.meta.env.DEV && import.meta.env.VITE_USE_LIVE_API !== 'true') {
    return '';
  }
  if (configuredBaseUrl) {
    return configuredBaseUrl;
  }
  if (import.meta.env.DEV) {
    return 'http://127.0.0.1:8000';
  }
  return '';
}

const isMockOrTestRuntime =
  import.meta.env.MODE === 'test' ||
  (import.meta.env.DEV && import.meta.env.VITE_USE_LIVE_API !== 'true');

export const API_BASE_URL = resolveApiBaseUrl();

export const GOOGLE_MAPS_API_KEY = isMockOrTestRuntime
  ? ''
  : ((import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '');
