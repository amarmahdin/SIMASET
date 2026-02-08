// Determine API base URL
// If VITE_API_BASE is set, use it (for development)
// Otherwise, use empty string (relative path) for production (same domain)
const base = typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_API_BASE
  ? import.meta.env.VITE_API_BASE
  : ''; // Empty string = relative path, will use same domain (production)

export const API_BASE = base;
export const apiUrl = (path) => {
  // Ensure path starts with /
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  
  // If API_BASE is set (development), use it
  if (API_BASE) {
    return `${API_BASE}${cleanPath}`;
  }
  
  // Production mode: Add /api prefix (Nginx rewrite /api -> /)
  // Except for paths that already start with /api, /uploads, or /socket.io
  if (cleanPath.startsWith('/api/') || cleanPath === '/api') {
    return cleanPath;
  }
  if (cleanPath.startsWith('/uploads') || cleanPath.startsWith('/socket.io')) {
    return cleanPath;
  }
  
  // Add /api prefix for all other paths in production
  return `/api${cleanPath}`;
};
