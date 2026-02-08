// Utility functions for driver status styling and display

/**
 * Get the appropriate styling classes for driver status
 * @param {string} status - The driver status
 * @returns {string} - Tailwind CSS classes
 */
export const getDriverStatusStyle = (status) => {
  const normalizedStatus = status?.toLowerCase()?.replace(/\s+/g, '_');
  
  switch (normalizedStatus) {
    case 'available':
    case 'active':
    case 'aktif':
      return 'bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]';
    
    case 'busy':
      return 'bg-[#FFF3E6] border border-[#FFD6AD] text-[#FF8000]';
    
    case 'on_trip':
      return 'bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]';
    
    case 'off_duty':
    case 'inactive':
      return 'bg-[#FFE5E6] border border-[#FD8A8A] text-[#FF5656]';
    
    default:
      return 'bg-gray-100 text-gray-800 border-gray-200';
  }
};

/**
 * Get the display text for driver status
 * @param {string} status - The driver status
 * @returns {string} - Display text
 */
export const getDriverStatusText = (status) => {
  const normalizedStatus = status?.toLowerCase()?.replace(/\s+/g, '_');
  
  switch (normalizedStatus) {
    case 'available':
    case 'active':
    case 'aktif':
      return 'Available';
    
    case 'busy':
      return 'Busy';
    
    case 'on_trip':
      return 'On Trip';
    
    case 'off_duty':
      return 'Off Duty';
    
    case 'inactive':
      return 'Inactive';
    
    default:
      return status || 'Unknown';
  }
};

/**
 * Get the simplified status for Users.jsx (Active/Inactive)
 * @param {string} status - The driver status
 * @returns {object} - { text: string, style: string }
 */
export const getSimplifiedDriverStatus = (status) => {
  const normalizedStatus = status?.toLowerCase()?.replace(/\s+/g, '_');
  
  // Active = Driver tersedia
  if (['available', 'active', 'aktif'].includes(normalizedStatus)) {
    return {
      text: 'Active',
      style: 'bg-[#E2FCF3] border border-[#8ADFC3] text-[#0EA976]'
    };
  }
  
  // Inactive = Driver sedang bertugas atau tidak tersedia
  if (['busy', 'on_trip', 'off_duty', 'inactive'].includes(normalizedStatus)) {
    return {
      text: 'Inactive',
      style: 'bg-red-100 text-red-800'
    };
  }
  
  // Default
  return {
    text: status || 'Unknown',
    style: 'bg-gray-100 text-gray-800'
  };
};

/**
 * Get status icon for driver status
 * @param {string} status - The driver status
 * @returns {string} - Icon name or emoji
 */
export const getDriverStatusIcon = (status) => {
  const normalizedStatus = status?.toLowerCase()?.replace(/\s+/g, '_');
  
  switch (normalizedStatus) {
    case 'available':
    case 'active':
    case 'aktif':
      return '🟢';
    
    case 'busy':
      return '🟡';
    
    case 'on_trip':
      return '🔵';
    
    case 'off_duty':
      return '⚫';
    
    case 'inactive':
      return '🔴';
    
    default:
      return '⚪';
  }
};
