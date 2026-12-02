export const API_BASE =
  import.meta.env.VITE_BACKEND_SERVER ||
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5000' : '');
