// Progress tracking utility for video compression
// Stores progress in memory with unique keys

const progressStore = new Map();

/**
 * Set progress for a specific task
 * @param {string} taskId - Unique task identifier
 * @param {number} percent - Progress percentage (0-100)
 * @param {string} message - Optional status message
 */
export const setProgress = (taskId, percent, message = '') => {
  const progress = {
    percent: Math.min(100, Math.max(0, percent)),
    message: message || `Processing... ${Math.floor(percent)}%`,
    timestamp: Date.now()
  };
  
  progressStore.set(taskId, progress);
  
  // Auto-cleanup after 10 minutes
  setTimeout(() => {
    progressStore.delete(taskId);
  }, 600000);
  
  return progress;
};

/**
 * Get progress for a specific task
 * @param {string} taskId - Unique task identifier
 * @returns {object|null} Progress object or null if not found
 */
export const getProgress = (taskId) => {
  return progressStore.get(taskId) || null;
};

/**
 * Delete progress for a specific task
 * @param {string} taskId - Unique task identifier
 */
export const deleteProgress = (taskId) => {
  progressStore.delete(taskId);
};

/**
 * Generate a unique task ID
 * @param {string} userId - User ID
 * @param {string} type - Task type (inspection, return)
 * @param {number} index - Video index (optional)
 * @returns {string} Unique task ID
 */
export const generateTaskId = (userId, type, index = null) => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(7);
  const indexPart = index !== null ? `_${index}` : '';
  return `${type}_${userId}_${timestamp}_${random}${indexPart}`;
};

/**
 * Clean up old progress entries (older than 10 minutes)
 */
export const cleanupOldProgress = () => {
  const now = Date.now();
  const maxAge = 600000; // 10 minutes
  
  for (const [taskId, progress] of progressStore.entries()) {
    if (now - progress.timestamp > maxAge) {
      progressStore.delete(taskId);
    }
  }
};

// Cleanup every 5 minutes
setInterval(cleanupOldProgress, 300000);

