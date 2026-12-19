const configuredBaseUrl = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/$/, '') ?? '';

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

export const API_BASE_URL = resolveApiBaseUrl();

export const GOOGLE_MAPS_API_KEY =
  (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
