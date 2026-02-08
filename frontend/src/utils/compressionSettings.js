import { apiUrl } from "./apiBase";

// Cache untuk compression settings (refresh setiap 5 menit)
let compressionSettingsCache = null;
let cacheTimestamp = null;
const CACHE_DURATION = 5 * 60 * 1000; // 5 menit

/**
 * Get compression settings from backend
 * @returns {Promise<{compress_video: boolean, compress_photo: boolean}>}
 */
export const getCompressionSettings = async () => {
  // Check cache first
  const now = Date.now();
  if (compressionSettingsCache && cacheTimestamp && (now - cacheTimestamp) < CACHE_DURATION) {
    return compressionSettingsCache;
  }

  try {
    // Use apiUrl helper for consistency
    const response = await fetch(apiUrl("/compression-settings"), {
      credentials: "include",
    });

    if (!response.ok) {
      // If error, return default (both enabled)
      console.warn("Failed to fetch compression settings, using defaults");
      return { compress_video: true, compress_photo: true };
    }

    const result = await response.json();
    if (result.success && result.data) {
      compressionSettingsCache = {
        compress_video: result.data.compress_video ?? true,
        compress_photo: result.data.compress_photo ?? true,
      };
      cacheTimestamp = now;
      return compressionSettingsCache;
    }

    // Default if no data
    return { compress_video: true, compress_photo: true };
  } catch (error) {
    console.error("Error fetching compression settings:", error);
    // Return default (both enabled) on error
    return { compress_video: true, compress_photo: true };
  }
};

/**
 * Clear compression settings cache (call after updating settings)
 */
export const clearCompressionSettingsCache = () => {
  compressionSettingsCache = null;
  cacheTimestamp = null;
};

