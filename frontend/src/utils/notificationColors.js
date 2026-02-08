/**
 * Get background color class for notifications based on type and read status
 * @param {string} type - Notification type
 * @param {boolean} is_read - Whether notification is read
 * @returns {string} Tailwind CSS classes for background color
 */
export const getNotificationBgColor = (type, is_read = false) => {
  // If already read, return white background
  if (is_read) {
    return "bg-white";
  }

  // Unread notifications - color based on type
  switch (type) {
    // Pengajuan baru (biru)
    case "advance_submitted":
    case "new_request":
    case "reimburse_submitted":
    case "return_request":
      return "bg-blue-50 border-l-blue-500";

    // Rejected/Ditolak (merah)
    case "advance_rejected":
    case "reimburse_rejected":
    case "request_rejected":
    case "inspection_rejected":
      return "bg-red-50 border-l-red-500";

    // Approved/Disetujui (hijau)
    case "advance_approved":
    case "reimburse_approved":
    case "reimburse_approved_with_proof":
    case "return_approved":
    case "request_approved":
      return "bg-green-50 border-l-green-500";

    // Pending/Menunggu (kuning)
    case "inspection_pending":
      return "bg-yellow-50 border-l-yellow-500";

    // Top up/Wallet (cyan)
    case "wallet_topup":
      return "bg-cyan-50 border-l-cyan-500";

    // OTP/Info (indigo)
    case "otp":
      return "bg-indigo-50 border-l-indigo-500";

    // Default (abu-abu)
    default:
      return "bg-gray-50 border-l-gray-400";
  }
};

/**
 * Get background color class for messages based on type and read status
 * @param {string} type - Message type
 * @param {boolean} is_read - Whether message is read
 * @returns {string} Tailwind CSS classes for background color
 */
export const getMessageBgColor = (type, is_read = false) => {
  // If already read, return white background
  if (is_read) {
    return "bg-white";
  }

  // Unread messages - color based on type
  switch (type) {
    // Rejected/Ditolak (merah)
    case "reject_feedback":
    case "inspection_rejected":
      return "bg-red-50 border-l-red-500";

    // OTP (indigo)
    case "otp":
      return "bg-indigo-50 border-l-indigo-500";

    // Inter-department/Broadcast (biru)
    case "inter_department":
    case "broadcast":
      return "bg-blue-50 border-l-blue-500";

    // Payment reminder (kuning)
    case "payment_reminder":
      return "bg-yellow-50 border-l-yellow-500";

    // Default (abu-abu)
    default:
      return "bg-gray-50 border-l-gray-400";
  }
};

