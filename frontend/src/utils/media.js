// ================================
// MEDIA URL HELPER
// Backend stores uploaded media as relative paths like "/uploads/..."
// ================================
const BACKEND_URL =
  process.env.REACT_APP_BACKEND_URL ||
  process.env.REACT_APP_SOCKET_URL ||
  'http://localhost:5000';

export const resolveMediaUrl = (url) => {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  // Already absolute (http, https, data:, blob:) or protocol-relative
  if (/^(https?:|data:|blob:)/i.test(trimmed) || trimmed.startsWith('//')) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${BACKEND_URL.replace(/\/+$/, '')}${trimmed}`;
  }
  return `${BACKEND_URL.replace(/\/+$/, '')}/${trimmed}`;
};

export default resolveMediaUrl;
