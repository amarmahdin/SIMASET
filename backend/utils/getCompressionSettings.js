import CompressionSettings from '../models/CompressionSettingsModel.js';

// Cache untuk compression settings (refresh setiap 1 menit)
let compressionSettingsCache = null;
let cacheTimestamp = null;
const CACHE_DURATION = 60 * 1000; // 1 menit

/**
 * Get compression settings from database
 * @returns {Promise<{compress_video: boolean, compress_photo: boolean}>}
 */
export const getCompressionSettings = async () => {
  // Check cache first
  const now = Date.now();
  if (compressionSettingsCache && cacheTimestamp && (now - cacheTimestamp) < CACHE_DURATION) {
    return compressionSettingsCache;
  }

  try {
    // Get the first (and only) compression settings record
    let settings = await CompressionSettings.findOne({
      order: [['createdAt', 'DESC']]
    });

    if (!settings) {
      // Return default settings if none exist (both enabled)
      compressionSettingsCache = {
        compress_video: true,
        compress_photo: true
      };
    } else {
      compressionSettingsCache = {
        compress_video: settings.compress_video,
        compress_photo: settings.compress_photo
      };
    }

    cacheTimestamp = now;
    return compressionSettingsCache;
  } catch (error) {
    console.error('[getCompressionSettings] Error:', error);
    // Return default (both enabled) on error
    return {
      compress_video: true,
      compress_photo: true
    };
  }
};

/**
 * Clear compression settings cache (call after updating settings)
 */
export const clearCompressionSettingsCache = () => {
  compressionSettingsCache = null;
  cacheTimestamp = null;
};

