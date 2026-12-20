// ================================
// RUNTIME CONFIG
// Resolves API / socket / media URLs reliably even if only one env var is set.
// ================================

const PROD_BACKEND = 'https://otaku-chat.onrender.com';
const DEFAULT_GOOGLE_CLIENT_ID = '315077861333-3pqpek9jbfj09qlnc3lji3tdt41ub9ft.apps.googleusercontent.com';

const isBrowser = typeof window !== 'undefined';
const hostname = isBrowser ? window.location.hostname : '';
const isLocalHost = !hostname || ['localhost', '127.0.0.1', '0.0.0.0'].includes(hostname);

const clean = (value) => (typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '');

const looksLocal = (url) => /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(url || '');

// Pick the first usable non-local URL in production; env can override.
const pickBackend = (...candidates) => {
  for (const raw of candidates) {
    const url = clean(raw);
    if (!url) continue;
    if (!isLocalHost && looksLocal(url)) continue;
    return url.replace(/\/api$/i, '');
  }
  return isLocalHost ? 'http://localhost:5000' : PROD_BACKEND;
};

const rawApi = clean(process.env.REACT_APP_API_URL);
const usableApi = rawApi && (isLocalHost || !looksLocal(rawApi)) ? rawApi : '';

export const BACKEND_URL = pickBackend(
  process.env.REACT_APP_BACKEND_URL,
  process.env.REACT_APP_SOCKET_URL,
  usableApi
);

export const SOCKET_URL = pickBackend(
  process.env.REACT_APP_SOCKET_URL,
  process.env.REACT_APP_BACKEND_URL,
  usableApi
);

export const API_URL = usableApi
  ? (/\/api$/i.test(usableApi) ? usableApi : `${usableApi}/api`)
  : `${BACKEND_URL}/api`;

export const GOOGLE_CLIENT_ID =
  clean(process.env.REACT_APP_GOOGLE_CLIENT_ID) || DEFAULT_GOOGLE_CLIENT_ID;
