import express from "express";
import { verifyUser } from "../middleware/AuthUser.js";
import {
    getAllNotifications,
    getAllMessages,
    createNotification,
    createMessage,
    markNotificationAsRead,
    markMessageAsRead,
    dismissNotification,
    deleteNotification,
    dismissMessage,
    dismissByReimburseId,
    dismissByAdvanceId,
    dismissByPengajuanId,
    dismissInspectionNotifications,
    migrateExistingNotifications,
    fixRejectFeedbackMessages
} from "../controller/UniversalNotifications.js";

const router = express.Router();

// Get all notifications for current user
router.get('/notifications/all', verifyUser, getAllNotifications);

// Get all messages for current user
router.get('/messages/all', verifyUser, getAllMessages);

// Create new notification
router.post('/notifications', verifyUser, createNotification);

// Create new message
router.post('/messages', verifyUser, createMessage);

// Mark notification as read
router.patch('/notifications/:id/read', verifyUser, markNotificationAsRead);

// Mark message as read
router.patch('/messages/:id/read', verifyUser, markMessageAsRead);

// Dismiss notification
router.patch('/notifications/:id/dismiss', verifyUser, dismissNotification);

// Delete notification (for wallet_topup after detail page loads)
router.delete('/notifications/:id/delete', verifyUser, deleteNotification);

// Dismiss notifications by inspection trip id
router.patch('/notifications/dismiss-by-inspection/:tripId', verifyUser, dismissInspectionNotifications);

// Dismiss notifications by reimburse id (helper for Finance/Driver actions)
router.patch('/notifications/dismiss-by-reimburse/:id', verifyUser, dismissByReimburseId);

// Dismiss notifications by advance id (helper for Finance/Employee actions)
router.patch('/notifications/dismiss-by-advance/:id', verifyUser, dismissByAdvanceId);

// Dismiss notifications by pengajuan id (helper for return_approved, return_request, etc.)
router.patch('/notifications/dismiss-by-pengajuan/:id', verifyUser, dismissByPengajuanId);

// Dismiss message
router.patch('/messages/:id/dismiss', verifyUser, dismissMessage);

// Migration endpoint (for one-time use)
router.post('/migrate-notifications', verifyUser, migrateExistingNotifications);

// Fix reject_feedback messages with incorrect to_role (for one-time use)
router.post('/fix-reject-feedback-messages', verifyUser, fixRejectFeedbackMessages);

// Manual refresh notifications endpoint
router.post('/notifications/refresh', verifyUser, async (req, res) => {
    try {
        const { role, userId } = req;
        
        // Send refresh signal via WebSocket if available
        const io = global.io;
        if (io) {
            io.to(`user-${userId}`).emit('refresh-notifications');
            io.to(role).emit('refresh-notifications');
        }
        
        res.json({ 
            success: true, 
            message: 'Notifications refreshed successfully'
        });
    } catch (error) {
        console.error('Error refreshing notifications:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Failed to refresh notifications' 
        });
    }
});

export default router;
