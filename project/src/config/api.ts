const configuredApiBase =
  import.meta.env.VITE_BACKEND_SERVER || import.meta.env.VITE_API_BASE_URL || '';

// In development, use Vite's /api proxy instead of hard-coding localhost.
// This keeps browser requests on the frontend origin and lets the proxy reach
// the backend regardless of whether the frontend was opened via localhost or
// 127.0.0.1. In production, set one of the API base URL variables if the API
// is hosted on a separate origin.
export const API_BASE = configuredApiBase.replace(/\/+$/, '');
