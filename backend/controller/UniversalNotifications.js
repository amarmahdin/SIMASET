import Notifications from "../models/NotificationModel.js";
import Messages from "../models/MessageModel.js";
import Users from "../models/UserModel.js";
import Pengajuan from "../models/PengajuanModel.js";
import Mobils from "../models/MobilModels.js";
import Roles from "../models/RoleModel.js";
import { Reimburse, AdvanceRequest } from "../models/associations.js";
import { Op } from "sequelize";
import * as fcmService from "../services/fcmService.js";

// Get all notifications for current user
export const getAllNotifications = async (req, res) => {
    try {
        // Valid notification types
        const validTypes = [
            'new_request', 'maintenance_alert', 'policy_update', 'urgent_alert', 
            'payment_received', 'return_request', 'return_approved', 'driver_assigned', 
            'request_approved', 'request_rejected', 'reimburse_submitted', 
            'reimburse_approved', 'reimburse_approved_with_proof', 'reimburse_rejected', 
            'inspection_pending', 'inspection_rejected', 'advance_submitted', 
            'advance_approved', 'advance_rejected', 'wallet_topup'
        ];
        
        // Log query parameters for debugging
        console.log(`[getAllNotifications] Fetching notifications for user ${req.userId}, role ${req.role}`);
        
        // Debug: Check if there are any wallet_topup notifications in database at all
        const allWalletTopup = await Notifications.findAll({
            where: { type: 'wallet_topup' },
            attributes: ['id', 'uuid', 'type', 'to_user_id', 'to_role', 'createdAt'],
            order: [['createdAt', 'DESC']],
            limit: 10
        });
        if (allWalletTopup.length > 0) {
            console.log(`[getAllNotifications] DEBUG: Found ${allWalletTopup.length} wallet_topup notifications in database:`, allWalletTopup.map(n => ({
                id: n.id,
                uuid: n.uuid,
                to_user_id: n.to_user_id,
                to_role: n.to_role,
                createdAt: n.createdAt
            })));
        } else {
            console.log(`[getAllNotifications] DEBUG: No wallet_topup notifications found in database at all`);
        }
        
        // Build where clause with explicit logging
        const whereClause = {
            [Op.and]: [
                {
                    [Op.or]: [
                        { to_user_id: req.userId },
                        { to_role: req.role }
                    ]
                },
                {
                    type: {
                        [Op.in]: validTypes
                    }
                },
                {
                    type: {
                        [Op.ne]: null
                    }
                },
                {
                    type: {
                        [Op.ne]: ''
                    }
                }
            ]
        };
        
        console.log(`[getAllNotifications] Query where clause:`, JSON.stringify(whereClause, null, 2));
        
        const notifications = await Notifications.findAll({
            where: whereClause,
            distinct: true,
            attributes: ['uuid', 'type', 'title', 'content', 'from_role', 'to_role', 'from_user_id', 'to_user_id', 'data', 'is_read', 'createdAt', 'updatedAt'],
            include: [
                {
                    model: Users,
                    as: 'fromUser',
                    attributes: ['name', 'email'],
                    foreignKey: 'from_user_id',
                    required: false
                }
            ],
            order: [['createdAt', 'DESC']],
            raw: false // Ensure we get Sequelize instances with getters
        });
        
        console.log(`[getAllNotifications] Found ${notifications.length} notifications from database`);
        
        // Log advance notifications for debugging
        const advanceNotifs = notifications.filter(n => {
            const notifData = n.toJSON ? n.toJSON() : n;
            return notifData.type && (
                notifData.type === 'advance_submitted' || 
                notifData.type === 'advance_approved' || 
                notifData.type === 'advance_rejected'
            );
        });
        if (advanceNotifs.length > 0) {
            console.log(`[getAllNotifications] Found ${advanceNotifs.length} advance notifications:`, advanceNotifs.map(n => {
                const notifData = n.toJSON ? n.toJSON() : n;
                return {
                    uuid: notifData.uuid,
                    type: notifData.type,
                    title: notifData.title,
                    to_role: notifData.to_role,
                    createdAt: notifData.createdAt
                };
            }));
        } else {
            console.log(`[getAllNotifications] No advance notifications found for user ${req.userId}, role ${req.role}`);
        }
        
        // Log wallet_topup notifications for debugging
        const walletTopupNotifs = notifications.filter(n => {
            const notifData = n.toJSON ? n.toJSON() : n;
            return notifData.type === 'wallet_topup';
        });
        if (walletTopupNotifs.length > 0) {
            console.log(`[getAllNotifications] Found ${walletTopupNotifs.length} wallet_topup notifications:`, walletTopupNotifs.map(n => {
                const notifData = n.toJSON ? n.toJSON() : n;
                return {
                    uuid: notifData.uuid,
                    to_user_id: notifData.to_user_id,
                    to_role: notifData.to_role,
                    req_userId: req.userId,
                    req_role: req.role
                };
            }));
        }
        
        // Log reimburse_submitted notifications specifically for Finance
        if (req.role === 'Finance') {
            const reimburseSubmitted = notifications.filter(n => n.type === 'reimburse_submitted');
            console.log(`[getAllNotifications] Finance: Found ${reimburseSubmitted.length} reimburse_submitted notifications`);
            if (reimburseSubmitted.length > 0) {
                reimburseSubmitted.forEach(n => {
                    const notifData = n.toJSON ? n.toJSON() : n;
                    console.log(`[getAllNotifications]   - UUID: ${notifData.uuid}, Title: ${notifData.title}, to_role: ${notifData.to_role}, to_user_id: ${notifData.to_user_id}`);
                });
            } else {
                // Debug: Check all reimburse_submitted notifications in database
                const allReimburseSubmitted = await Notifications.findAll({
                    where: {
                        type: 'reimburse_submitted'
                    },
                    attributes: ['uuid', 'type', 'title', 'to_role', 'to_user_id', 'createdAt'],
                    order: [['createdAt', 'DESC']],
                    limit: 10
                });
                console.log(`[getAllNotifications] DEBUG: All reimburse_submitted in DB:`, allReimburseSubmitted.map(n => ({
                    uuid: n.uuid,
                    to_role: n.to_role,
                    to_user_id: n.to_user_id,
                    createdAt: n.createdAt
                })));
            }
            
            // Debug: Check advance_submitted notifications for Finance
            const advanceSubmitted = notifications.filter(n => {
                const notifData = n.toJSON ? n.toJSON() : n;
                return notifData.type === 'advance_submitted';
            });
            console.log(`[getAllNotifications] Finance: Found ${advanceSubmitted.length} advance_submitted notifications`);
            if (advanceSubmitted.length === 0) {
                // Debug: Check all advance_submitted notifications in database
                const allAdvanceSubmitted = await Notifications.findAll({
                    where: {
                        type: 'advance_submitted',
                        to_role: 'Finance'
                    },
                    attributes: ['id', 'uuid', 'type', 'title', 'to_role', 'to_user_id', 'createdAt'],
                    order: [['createdAt', 'DESC']],
                    limit: 10
                });
                console.log(`[getAllNotifications] DEBUG: All advance_submitted for Finance in DB:`, allAdvanceSubmitted.map(n => ({
                    id: n.id,
                    uuid: n.uuid,
                    type: n.type,
                    title: n.title,
                    to_role: n.to_role,
                    to_user_id: n.to_user_id,
                    createdAt: n.createdAt
                })));
                
                // Also check for notifications with empty/null type that might be advance notifications
                const emptyTypeAdvance = await Notifications.findAll({
                    where: {
                        [Op.or]: [
                            { type: null },
                            { type: '' }
                        ],
                        to_role: 'Finance',
                        title: { [Op.like]: '%Advance%' }
                    },
                    attributes: ['id', 'uuid', 'type', 'title', 'content', 'to_role', 'createdAt'],
                    order: [['createdAt', 'DESC']],
                    limit: 10
                });
                if (emptyTypeAdvance.length > 0) {
                    console.log(`[getAllNotifications] ⚠️  WARNING: Found ${emptyTypeAdvance.length} advance notifications with empty/null type:`, emptyTypeAdvance.map(n => ({
                        id: n.id,
                        uuid: n.uuid,
                        type: n.type,
                        title: n.title,
                        to_role: n.to_role,
                        createdAt: n.createdAt
                    })));
                    console.log(`[getAllNotifications] 💡 Run 'node scripts/fixAdvanceNotifications.js' to fix these notifications`);
                }
            }
        }

        // Filter out return_request notifications for Driver role (they should only go to Cars Coordinator)
        // Filter out otp_ready notifications for all roles (they should only go to message icon)
        const filteredNotifications = notifications.filter(notification => {
            const notifData = notification.toJSON ? notification.toJSON() : notification;
            
            // Log for debugging Finance notifications
            if (req.role === 'Finance' && notifData.type === 'reimburse_submitted') {
                console.log(`[getAllNotifications] Filtering reimburse_submitted:`, {
                    uuid: notifData.uuid,
                    to_user_id: notifData.to_user_id,
                    to_role: notifData.to_role,
                    req_userId: req.userId,
                    req_role: req.role,
                    matches_user: notifData.to_user_id && notifData.to_user_id === req.userId,
                    matches_role: !notifData.to_user_id && notifData.to_role === req.role
                });
            }
            
            // Log for debugging wallet_topup notifications
            if (notifData.type === 'wallet_topup') {
                console.log(`[getAllNotifications] Filtering wallet_topup:`, {
                    uuid: notifData.uuid,
                    to_user_id: notifData.to_user_id,
                    to_role: notifData.to_role,
                    req_userId: req.userId,
                    req_role: req.role,
                    matches_user: notifData.to_user_id && notifData.to_user_id === req.userId,
                    matches_role: notifData.to_role && notifData.to_role === req.role,
                    has_to_user_id: !!notifData.to_user_id,
                    has_to_role: !!notifData.to_role
                });
            }
            
            // If notification has to_user_id, it must match req.userId
            if (notifData.to_user_id && notifData.to_user_id !== req.userId) {
                if (notifData.type === 'wallet_topup') {
                    console.log(`[getAllNotifications] wallet_topup filtered out: to_user_id mismatch`, {
                        notif_to_user_id: notifData.to_user_id,
                        req_userId: req.userId
                    });
                }
                return false;
            }
            
            // If notification has to_role but no to_user_id, it must match req.role
            // OR if notification has both to_user_id and to_role, check role as well (for role-based notifications)
            if (notifData.to_user_id && notifData.to_role && notifData.to_user_id === req.userId) {
                // If to_user_id matches, include it (role check is secondary)
                // This allows notifications with both to_user_id and to_role to work
            } else if (!notifData.to_user_id && notifData.to_role && notifData.to_role !== req.role) {
                if (notifData.type === 'wallet_topup') {
                    console.log(`[getAllNotifications] wallet_topup filtered out: to_role mismatch`, {
                        notif_to_role: notifData.to_role,
                        req_role: req.role
                    });
                }
                return false;
            }
            
            if (notifData.type === 'return_request' && req.role === 'Driver') {
                return false;
            }
            if (notifData.type === 'otp_ready') {
                return false;
            }
            return true;
        });
        
        // Log filtered results for wallet_topup
        const filteredWalletTopup = filteredNotifications.filter(n => {
            const notifData = n.toJSON ? n.toJSON() : n;
            return notifData.type === 'wallet_topup';
        });
        if (filteredWalletTopup.length > 0 || walletTopupNotifs.length > 0) {
            console.log(`[getAllNotifications] After filtering: ${filteredWalletTopup.length} wallet_topup notifications remain (from ${walletTopupNotifs.length} found)`);
        }
        
        // Log filtered results for Finance
        if (req.role === 'Finance') {
            const filteredReimburseSubmitted = filteredNotifications.filter(n => {
                const notifData = n.toJSON ? n.toJSON() : n;
                return notifData.type === 'reimburse_submitted';
            });
            console.log(`[getAllNotifications] Finance: After filtering, ${filteredReimburseSubmitted.length} reimburse_submitted notifications remain`);
        }

        // Ensure all notifications have required fields before sending
        const sanitizedNotifications = filteredNotifications.map(notification => {
            const notifData = notification.toJSON ? notification.toJSON() : notification;
            return {
                uuid: notifData.uuid,
                type: notifData.type,
                title: notifData.title || notifData.content || 'Notifikasi',
                content: notifData.content || notifData.title || '',
                from_role: notifData.from_role,
                to_role: notifData.to_role,
                from_user_id: notifData.from_user_id,
                to_user_id: notifData.to_user_id,
                data: notifData.data,
                is_read: notifData.is_read || false,
                createdAt: notifData.createdAt || notifData.created_at,
                updatedAt: notifData.updatedAt || notifData.updated_at,
                fromUser: notifData.fromUser
            };
            });

        const inspectionMap = new Map();
        const dedupedNotifications = [];

        const extractRelatedId = (rawData) => {
            if (!rawData) return '';
            let parsed = rawData;
            for (let i = 0; i < 3 && typeof parsed === 'string'; i++) {
                try {
                    parsed = JSON.parse(parsed);
                } catch (e) {
                    break;
                }
            }
            if (parsed && typeof parsed === 'object') {
                return parsed.related_id || parsed.tripId || parsed.trip_id || '';
            }
            return '';
        };

        const inferNotificationType = (notif) => {
            if (notif.type && notif.type !== '') {
                return notif.type;
            }

            const rawData = notif.data;
            const relatedId = extractRelatedId(rawData);
            const title = notif.title || '';
            const content = notif.content || '';

            if (relatedId && (title.includes('Pemeriksaan') || content.includes('pemeriksaan'))) {
                if (title.includes('Ditolak') || content.includes('ditolak')) {
                    return 'inspection_rejected';
                }
                return 'inspection_pending';
            }

            return notif.type || '';
        };

        sanitizedNotifications.forEach(notif => {
            const inferredType = inferNotificationType(notif);

            if (inferredType === 'inspection_pending') {
                let relatedId = extractRelatedId(notif.data);
                if (!relatedId || relatedId === 'undefined') {
                    relatedId = `${notif.title || ''}|${notif.content || ''}`;
                }

                const key = `${notif.to_user_id || notif.to_role || 'GLOBAL'}|${relatedId}`;

                const existing = inspectionMap.get(key);
                if (!existing) {
                    inspectionMap.set(key, { ...notif, type: inferredType });
                } else {
                    const existingTime = new Date(existing.createdAt || existing.updatedAt || 0).getTime();
                    const currentTime = new Date(notif.createdAt || notif.updatedAt || 0).getTime();
                    if (currentTime >= existingTime) {
                        inspectionMap.set(key, { ...notif, type: inferredType });
                    }
                }
            } else {
                dedupedNotifications.push({ ...notif, type: inferredType });
            }
        });

        inspectionMap.forEach(notif => {
            dedupedNotifications.push(notif);
        });

        dedupedNotifications.sort((a, b) => {
            const timeA = new Date(a.createdAt || a.updatedAt || 0).getTime();
            const timeB = new Date(b.createdAt || b.updatedAt || 0).getTime();
            return timeB - timeA;
        });

        res.status(200).json({ notifications: dedupedNotifications });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Get all messages for current user
export const getAllMessages = async (req, res) => {
    try {
        // Filter messages: 
        // - reject_feedback hanya untuk Employee/Driver, bukan untuk HRD/Admin/Coordinator
        // - inspection_rejected hanya untuk Driver, bukan untuk Coordinator/HRD/Admin
        const adminRoles = ['Human Resource Development', 'Administrator', 'Superadmin', 'admin'];
        const isAdmin = adminRoles.includes(req.role);
        const isCoordinator = req.role === 'Cars Coordinator' || req.role === 'cars coordinator';
        
        let whereCondition;
        if (isAdmin) {
            // For HRD/Admin: 
            // 1. Show messages where to_user_id matches (specific user messages)
            // 2. Show messages where to_role matches AND type is NOT reject_feedback AND NOT inspection_rejected
            // 3. NEVER show reject_feedback or inspection_rejected messages (even if to_role matches) unless to_user_id explicitly matches
            whereCondition = {
                [Op.and]: [
                    {
                        [Op.or]: [
                            // Messages explicitly sent to this user
                            { to_user_id: req.userId },
                            // Messages sent to this role BUT exclude reject_feedback and inspection_rejected
                            {
                                [Op.and]: [
                                    { to_role: req.role },
                                    { type: { [Op.ne]: 'reject_feedback' } },
                                    { type: { [Op.ne]: 'inspection_rejected' } }
                                ]
                            }
                        ]
                    },
                    // Additional safety: explicitly exclude reject_feedback and inspection_rejected unless to_user_id matches
                    {
                        [Op.or]: [
                            { type: { [Op.ne]: 'reject_feedback' } },
                            { 
                                [Op.and]: [
                                    { type: 'reject_feedback' },
                                    { to_user_id: req.userId } // Only show if explicitly sent to this user
                                ]
                            }
                        ]
                    },
                    {
                        [Op.or]: [
                            { type: { [Op.ne]: 'inspection_rejected' } },
                            { 
                                [Op.and]: [
                                    { type: 'inspection_rejected' },
                                    { to_user_id: req.userId } // Only show if explicitly sent to this user
                                ]
                            }
                        ]
                    }
                ]
            };
        } else if (isCoordinator) {
            // For Coordinator: 
            // 1. Show messages where to_user_id matches (specific user messages)
            // 2. Show messages where to_role matches AND type is NOT reject_feedback AND NOT inspection_rejected
            // 3. NEVER show reject_feedback or inspection_rejected messages (even if to_role matches) unless to_user_id explicitly matches
            whereCondition = {
                [Op.and]: [
                    {
                        [Op.or]: [
                            // Messages explicitly sent to this user
                            { to_user_id: req.userId },
                            // Messages sent to this role BUT exclude reject_feedback and inspection_rejected
                            {
                                [Op.and]: [
                                    { to_role: req.role },
                                    { type: { [Op.ne]: 'reject_feedback' } },
                                    { type: { [Op.ne]: 'inspection_rejected' } }
                                ]
                            }
                        ]
                    },
                    // Additional safety: explicitly exclude reject_feedback and inspection_rejected unless to_user_id matches
                    {
                        [Op.or]: [
                            { type: { [Op.ne]: 'reject_feedback' } },
                            { 
                                [Op.and]: [
                                    { type: 'reject_feedback' },
                                    { to_user_id: req.userId } // Only show if explicitly sent to this user
                                ]
                            }
                        ]
                    },
                    {
                        [Op.or]: [
                            { type: { [Op.ne]: 'inspection_rejected' } },
                            { 
                                [Op.and]: [
                                    { type: 'inspection_rejected' },
                                    { to_user_id: req.userId } // Only show if explicitly sent to this user
                                ]
                            }
                        ]
                    }
                ]
            };
        } else {
            // For Employee/Driver: 
            // - Employee: show all messages including reject_feedback, but NOT inspection_rejected
            // - Driver: show all messages including reject_feedback and inspection_rejected
            if (req.role === 'Employee' || req.role === 'employee') {
                // Employee: exclude inspection_rejected
                whereCondition = {
                    [Op.and]: [
                        {
                            [Op.or]: [
                                { to_user_id: req.userId },
                                { to_role: req.role }
                            ]
                        },
                        {
                            [Op.or]: [
                                { type: { [Op.ne]: 'inspection_rejected' } },
                                { 
                                    [Op.and]: [
                                        { type: 'inspection_rejected' },
                                        { to_user_id: req.userId } // Only show if explicitly sent to this user
                                    ]
                                }
                            ]
                        }
                    ]
                };
            } else {
                // Driver: show all messages including reject_feedback and inspection_rejected
                whereCondition = {
                    [Op.or]: [
                        { to_user_id: req.userId },
                        { to_role: req.role }
                    ]
                };
            }
        }
        
        console.log(`[getAllMessages] Fetching messages for user ${req.userId}, role ${req.role}, isAdmin: ${isAdmin}, isCoordinator: ${isCoordinator}`);
        console.log(`[getAllMessages] Where condition:`, JSON.stringify(whereCondition, null, 2));
        
        const messages = await Messages.findAll({
            where: whereCondition,
            include: [
                {
                    model: Users,
                    as: 'fromUser',
                    attributes: ['name', 'email'],
                    foreignKey: 'from_user_id'
                }
            ],
            // Sort by is_read (unread first), then by createdAt DESC (newest first)
            order: [
                ['is_read', 'ASC'], // false (unread) comes before true (read)
                ['createdAt', 'DESC']
            ]
        });

        // Additional filter: remove any reject_feedback and inspection_rejected messages that shouldn't be visible
        let filteredMessages = messages;
        if (isAdmin || isCoordinator) {
            filteredMessages = messages.filter(msg => {
                const msgData = msg.toJSON ? msg.toJSON() : msg;
                // If it's reject_feedback, only show if to_user_id matches
                if (msgData.type === 'reject_feedback') {
                    const shouldShow = msgData.to_user_id === req.userId;
                    if (!shouldShow) {
                        console.log(`[getAllMessages] Filtering out reject_feedback message ${msgData.uuid} for ${req.role} (to_user_id: ${msgData.to_user_id}, req.userId: ${req.userId})`);
                    }
                    return shouldShow;
                }
                // If it's inspection_rejected, only show if to_user_id matches (should be Driver only)
                if (msgData.type === 'inspection_rejected') {
                    const shouldShow = msgData.to_user_id === req.userId;
                    if (!shouldShow) {
                        console.log(`[getAllMessages] Filtering out inspection_rejected message ${msgData.uuid} for ${req.role} (to_user_id: ${msgData.to_user_id}, req.userId: ${req.userId})`);
                    }
                    return shouldShow;
                }
                return true;
            });
        } else if (req.role === 'Employee' || req.role === 'employee') {
            // Employee: filter out inspection_rejected unless explicitly sent to this user
            filteredMessages = messages.filter(msg => {
                const msgData = msg.toJSON ? msg.toJSON() : msg;
                if (msgData.type === 'inspection_rejected') {
                    const shouldShow = msgData.to_user_id === req.userId;
                    if (!shouldShow) {
                        console.log(`[getAllMessages] Filtering out inspection_rejected message ${msgData.uuid} for Employee (to_user_id: ${msgData.to_user_id}, req.userId: ${req.userId})`);
                    }
                    return shouldShow;
                }
                return true;
            });
        }

        console.log(`[getAllMessages] Found ${messages.length} messages, filtered to ${filteredMessages.length} for role ${req.role}`);
        
        res.status(200).json({ messages: filteredMessages });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Create new notification
export const createNotification = async (req, res) => {
    try {
        const { type, to_role, to_user_id, title, content, data } = req.body;

        const notification = await Notifications.create({
            type,
            from_role: req.role,
            from_user_id: req.userId,
            to_role,
            to_user_id,
            title,
            content,
            data: data || {}
        });

        // Send WebSocket notification (untuk real-time saat app terbuka)
        const io = req.app.get('io');
        if (io) {
            if (to_user_id) {
                // Send to specific user
                io.to(`user-${to_user_id}`).emit('new-notification', notification);
            } else if (to_role) {
                // Send to role-based room
                io.to(to_role).emit('new-notification', notification);
            }
        }

        // Send FCM notification (untuk saat app closed/background)
        // Hanya kirim jika ada to_user_id (specific user)
        if (to_user_id) {
            try {
                // Build payload untuk navigation
                // Gunakan to_role untuk menentukan navigasi (bukan req.role)
                // Pastikan payload sama dengan local notification (heads-up) di dashboard.dart
                let payload = 'target=notifications';
                const notificationType = type || notification.type || '';
                if (notification.data && typeof notification.data === 'object') {
                    const data = notification.data;
                    // Extract IDs untuk navigation berdasarkan type
                    if (data.pengajuan_id || data.permintaan_id) {
                        const id = data.pengajuan_id || data.permintaan_id;
                        // Gunakan to_role untuk menentukan navigasi
                        const targetRole = to_role || notification.to_role || '';
                        if (targetRole === 'Human Resource Development' || 
                            targetRole === 'Administrator' || 
                            targetRole === 'Superadmin') {
                            payload = `target=permintaan_edit;id=${id}`;
                        } else {
                            payload = `target=pengajuan_detail;id=${id}`;
                        }
                    } else if (notificationType === 'inspection_rejected' || notificationType === 'inspection_pending') {
                        // Handle inspection notifications
                        const tripId = data.trip_id || data.related_id || data.pengajuan_id || data.pengajuan_uuid || '';
                        if (tripId) {
                            payload = `target=driver_inspection;tripId=${tripId}`;
                        }
                    } else if (notificationType.includes('reimburse')) {
                        // Handle reimburse notifications
                        const reimburseId = data.reimburse_id || data.reimburse_uuid || (notificationType.includes('reimburse') ? data.id : null) || '';
                        if (reimburseId) {
                            const targetRole = to_role || notification.to_role || '';
                            const isEmployee = targetRole === 'Employee' || targetRole === 'employee';
                            const isDriver = targetRole === 'Driver' || targetRole === 'driver' || targetRole === 'Pengemudi';
                            // Jika rejected dan user adalah Employee/Driver, arahkan ke resubmit
                            if ((notificationType === 'reimburse_rejected' || notificationType.includes('rejected')) && (isEmployee || isDriver)) {
                                payload = `target=reimburse_resubmit;reimburseId=${reimburseId}`;
                            } else {
                                payload = `target=reimburse_detail;id=${reimburseId}`;
                            }
                        }
                    } else if (notificationType.includes('advance')) {
                        // Handle advance notifications
                        const advanceId = data.advance_id || data.advance_uuid || (notificationType.includes('advance') ? data.id : null) || '';
                        if (advanceId) {
                            const targetRole = to_role || notification.to_role || '';
                            const isEmployee = targetRole === 'Employee' || targetRole === 'employee';
                            // Jika rejected dan user adalah Employee, arahkan ke resubmit
                            if ((notificationType === 'advance_rejected' || notificationType.includes('rejected')) && isEmployee) {
                                payload = `target=advance_resubmit;advanceId=${advanceId}`;
                            } else {
                                payload = `target=advance_detail;id=${advanceId}`;
                            }
                        }
                    } else if (notificationType === 'wallet_topup') {
                        // Handle wallet topup notifications
                        const topupId = data.transaction_id || data.id || data.topup_id || '';
                        if (topupId) {
                            payload = `target=wallet_topup_detail;id=${topupId}`;
                        }
                    } else if (notificationType === 'return_request' || notificationType === 'return_approved') {
                        // Handle return notifications
                        const returnId = data.related_id || data.pengajuan_id || data.pengajuan_uuid || '';
                        if (returnId) {
                            const targetRole = to_role || notification.to_role || '';
                            const isHRD = targetRole === 'Human Resource Development' || 
                                         targetRole === 'Administrator' || 
                                         targetRole === 'Superadmin';
                            if (isHRD && notificationType === 'return_request') {
                                payload = `target=return_pending_detail;id=${returnId}`;
                            } else {
                                payload = `target=pengajuan_detail;id=${returnId}`;
                            }
                        }
                    } else if (data.reimburse_id) {
                        // Fallback untuk reimburse
                        payload = `target=reimburse_detail;id=${data.reimburse_id}`;
                    } else if (data.advance_id) {
                        // Fallback untuk advance
                        payload = `target=advance_detail;id=${data.advance_id}`;
                    } else if (data.transaction_id) {
                        // Fallback untuk wallet topup
                        payload = `target=wallet_topup_detail;id=${data.transaction_id}`;
                    } else if (data.trip_id || data.related_id) {
                        // Fallback untuk inspection
                        payload = `target=driver_inspection;tripId=${data.trip_id || data.related_id}`;
                    }
                }
                payload += `;notificationId=${notification.uuid}`;

                await fcmService.sendNotification(
                    to_user_id,
                    title || notification.title,
                    content || notification.content,
                    {
                        payload: payload,
                        type: type || notification.type,
                        to_role: to_role || notification.to_role || '', // Tambahkan to_role untuk filtering
                    }
                );
            } catch (fcmError) {
                console.error('FCM error (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
        }
        
        // Send FCM notification untuk role-based notifications (jika tidak ada to_user_id)
        // Kirim ke semua user dengan role tersebut
        if (!to_user_id && to_role) {
            try {
                // Get all users with the target role
                const targetRole = await Roles.findOne({
                    where: { name: to_role }
                });
                
                if (targetRole) {
                    const targetUsers = await Users.findAll({
                        where: { roleId: targetRole.uuid },
                        attributes: ['uuid', 'fcm_token']
                    });
                    
                    // Build payload untuk navigation berdasarkan to_role
                    // Pastikan payload sama dengan local notification (heads-up) di dashboard.dart
                    let payload = 'target=notifications';
                    const notificationType = type || notification.type || '';
                    if (notification.data && typeof notification.data === 'object') {
                        const data = notification.data;
                        if (data.pengajuan_id || data.permintaan_id) {
                            const id = data.pengajuan_id || data.permintaan_id;
                            // Untuk HRD/Admin/Superadmin, arahkan ke permintaan_edit
                            if (to_role === 'Human Resource Development' || 
                                to_role === 'Administrator' || 
                                to_role === 'Superadmin') {
                                payload = `target=permintaan_edit;id=${id}`;
                            } else {
                                payload = `target=pengajuan_detail;id=${id}`;
                            }
                        } else if (notificationType === 'inspection_rejected' || notificationType === 'inspection_pending') {
                            // Handle inspection notifications
                            const tripId = data.trip_id || data.related_id || data.pengajuan_id || data.pengajuan_uuid || '';
                            if (tripId) {
                                payload = `target=driver_inspection;tripId=${tripId}`;
                            }
                        } else if (notificationType.includes('reimburse')) {
                            // Handle reimburse notifications
                            const reimburseId = data.reimburse_id || data.reimburse_uuid || (notificationType.includes('reimburse') ? data.id : null) || '';
                            if (reimburseId) {
                                const isEmployee = to_role === 'Employee' || to_role === 'employee';
                                const isDriver = to_role === 'Driver' || to_role === 'driver' || to_role === 'Pengemudi';
                                // Jika rejected dan user adalah Employee/Driver, arahkan ke resubmit
                                if ((notificationType === 'reimburse_rejected' || notificationType.includes('rejected')) && (isEmployee || isDriver)) {
                                    payload = `target=reimburse_resubmit;reimburseId=${reimburseId}`;
                                } else {
                                    payload = `target=reimburse_detail;id=${reimburseId}`;
                                }
                            }
                        } else if (notificationType.includes('advance')) {
                            // Handle advance notifications
                            const advanceId = data.advance_id || data.advance_uuid || (notificationType.includes('advance') ? data.id : null) || '';
                            if (advanceId) {
                                const isEmployee = to_role === 'Employee' || to_role === 'employee';
                                // Jika rejected dan user adalah Employee, arahkan ke resubmit
                                if ((notificationType === 'advance_rejected' || notificationType.includes('rejected')) && isEmployee) {
                                    payload = `target=advance_resubmit;advanceId=${advanceId}`;
                                } else {
                                    payload = `target=advance_detail;id=${advanceId}`;
                                }
                            }
                        } else if (notificationType === 'wallet_topup') {
                            // Handle wallet topup notifications
                            const topupId = data.transaction_id || data.id || data.topup_id || '';
                            if (topupId) {
                                payload = `target=wallet_topup_detail;id=${topupId}`;
                            }
                        } else if (notificationType === 'return_request' || notificationType === 'return_approved') {
                            // Handle return notifications
                            const returnId = data.related_id || data.pengajuan_id || data.pengajuan_uuid || '';
                            if (returnId) {
                                const isHRD = to_role === 'Human Resource Development' || 
                                             to_role === 'Administrator' || 
                                             to_role === 'Superadmin';
                                if (isHRD && notificationType === 'return_request') {
                                    payload = `target=return_pending_detail;id=${returnId}`;
                                } else {
                                    payload = `target=pengajuan_detail;id=${returnId}`;
                                }
                            }
                        } else if (data.reimburse_id) {
                            // Fallback untuk reimburse
                            payload = `target=reimburse_detail;id=${data.reimburse_id}`;
                        } else if (data.advance_id) {
                            // Fallback untuk advance
                            payload = `target=advance_detail;id=${data.advance_id}`;
                        } else if (data.transaction_id) {
                            // Fallback untuk wallet topup
                            payload = `target=wallet_topup_detail;id=${data.transaction_id}`;
                        } else if (data.trip_id || data.related_id) {
                            // Fallback untuk inspection
                            payload = `target=driver_inspection;tripId=${data.trip_id || data.related_id}`;
                        }
                    }
                    payload += `;notificationId=${notification.uuid}`;
                    
                    // Send FCM to all users with the target role
                    const userIds = targetUsers.map(u => u.uuid).filter(Boolean);
                    if (userIds.length > 0) {
                        await fcmService.sendNotificationToMultiple(
                            userIds,
                            title || notification.title,
                            content || notification.content,
                            {
                                payload: payload,
                                type: type || notification.type,
                                to_role: to_role || notification.to_role || '', // Tambahkan to_role untuk filtering
                            }
                        );
                    }
                }
            } catch (fcmError) {
                console.error('FCM error for role-based notification (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
        }

        res.status(201).json({ notification });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Create new message
export const createMessage = async (req, res) => {
    try {
        const { type, to_role, to_user_id, title, content, data } = req.body;

        const message = await Messages.create({
            type,
            from_role: req.role,
            from_user_id: req.userId,
            to_role,
            to_user_id,
            title,
            content,
            data: data || {}
        });

        // Send WebSocket message (untuk real-time saat app terbuka)
        const io = req.app.get('io');
        if (io) {
            if (to_user_id) {
                // Send to specific user
                io.to(`user-${to_user_id}`).emit('new-message', message);
            } else if (to_role) {
                // Send to role-based room
                io.to(to_role).emit('new-message', message);
            }
        }

        // Send FCM notification (untuk saat app closed/background)
        // Hanya kirim jika ada to_user_id (specific user)
        if (to_user_id) {
            try {
                // Build payload untuk navigation
                // Pastikan payload sama dengan local notification (heads-up) di messages.dart dan dashboard
                let payload = 'target=messages';
                const messageType = type || message.type || '';
                if (message.data && typeof message.data === 'object') {
                    const data = message.data;
                    // Extract IDs untuk navigation berdasarkan type
                    if (messageType === 'otp' && data.pengajuan_id) {
                        payload = `target=otp_dialog;pengajuanId=${data.pengajuan_id}`;
                    } else if (messageType === 'reject_feedback' || messageType.includes('reject')) {
                        // Navigate based on what was rejected
                        if (data.reimburse_id) {
                            payload = `target=reimburse_resubmit;reimburseId=${data.reimburse_id}`;
                        } else if (data.advance_id) {
                            payload = `target=advance_resubmit;advanceId=${data.advance_id}`;
                        } else if (data.pengajuan_id) {
                            // Employee harus navigasi ke pengajuan_add_edit (bukan permintaan_edit yang untuk HRD)
                            payload = `target=pengajuan_add_edit;id=${data.pengajuan_id}`;
                        }
                    } else if (messageType === 'inspection_rejected') {
                        // Handle inspection rejected messages
                        const tripId = data.trip_id || data.related_id || data.pengajuan_id || data.pengajuan_uuid || '';
                        if (tripId) {
                            payload = `target=driver_inspection;tripId=${tripId}`;
                        }
                    } else if (messageType === 'inter_department') {
                        // Handle inter-department messages
                        const messageUuid = message.uuid || '';
                        if (messageUuid) {
                            payload = `target=message_detail;uuid=${messageUuid}`;
                        }
                    } else if (messageType === 'broadcast') {
                        // Handle broadcast/announcement messages
                        const announcementId = data.announcement_id || data.id || '';
                        if (announcementId) {
                            payload = `target=announcement_detail;id=${announcementId}`;
                        }
                    } else if (messageType === 'payment_reminder') {
                        // Handle payment reminder messages
                        const paymentId = data.payment_id || data.id || '';
                        if (paymentId) {
                            payload = `target=payment_detail;id=${paymentId}`;
                        }
                    }
                }
                payload += `;messageId=${message.uuid}`;

                await fcmService.sendNotification(
                    to_user_id,
                    title || message.title,
                    content || message.content,
                    {
                        payload: payload,
                        type: type || message.type,
                        to_role: to_role || message.to_role || '', // Tambahkan to_role untuk filtering
                    }
                );
            } catch (fcmError) {
                console.error('FCM error (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
        }

        res.status(201).json({ message });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Mark notification as read
export const markNotificationAsRead = async (req, res) => {
    try {
        const { id } = req.params;

        await Notifications.update(
            { is_read: true },
            {
                where: {
                    uuid: id,
                    [Op.or]: [
                        { to_user_id: req.userId },
                        { to_role: req.role }
                    ]
                }
            }
        );

        res.status(200).json({ msg: "Notification marked as read" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Mark message as read
export const markMessageAsRead = async (req, res) => {
    try {
        const { id } = req.params;

        // Check if message exists and user has access
        const message = await Messages.findOne({
            where: { uuid: id }
        });

        if (!message) {
            return res.status(404).json({ msg: "Message not found" });
        }

        // For HRD/Admin: prevent marking reject_feedback as read unless it's explicitly sent to them
        const adminRoles = ['Human Resource Development', 'Administrator', 'Superadmin', 'admin'];
        const isAdmin = adminRoles.includes(req.role);
        const msgData = message.toJSON ? message.toJSON() : message;
        
        if (isAdmin && msgData.type === 'reject_feedback' && msgData.to_user_id !== req.userId) {
            return res.status(403).json({ msg: "Access denied" });
        }

        // Check access: to_user_id matches OR (to_role matches AND not reject_feedback for admin)
        const hasAccess = msgData.to_user_id === req.userId || 
                         (msgData.to_role === req.role && (!isAdmin || msgData.type !== 'reject_feedback'));

        if (!hasAccess) {
            return res.status(403).json({ msg: "Access denied" });
        }

        await Messages.update(
            { is_read: true },
            {
                where: {
                    uuid: id
                }
            }
        );

        res.status(200).json({ msg: "Message marked as read" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Mark notification as read (no longer dismiss/delete - all notifications are kept as history)
export const dismissNotification = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the notification first
        const notification = await Notifications.findOne({
            where: {
                uuid: id,
                [Op.or]: [
                    { to_user_id: req.userId },
                    { to_role: req.role }
                ]
            }
        });

        if (!notification) {
            return res.status(404).json({ msg: "Notification not found" });
        }

        // All notifications are now kept as history - only mark as read
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    uuid: id
                }
            }
        );

        // Send WebSocket event to update notification in UI (mark as read, but don't remove)
        const io = req.app.get('io');
        if (io) {
            const eventData = {
                uuid: id,
                type: notification.type,
                is_read: true
            };
            
            // Emit to user-specific and role-based rooms for real-time badge update
            io.to(`user-${req.userId}`).emit('notification-updated', eventData);
            if (req.role) {
                io.to(req.role).emit('notification-updated', eventData);
            }
            // Also emit refresh-notifications for immediate badge counter update
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            if (req.role) {
                io.to(req.role).emit('refresh-notifications');
            }
        }

        res.status(200).json({ msg: "Notification marked as read" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Mark notification as read (no longer delete - all notifications are kept as history)
export const deleteNotification = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the notification first
        const notification = await Notifications.findOne({
            where: {
                uuid: id,
                [Op.or]: [
                    { to_user_id: req.userId },
                    { to_role: req.role }
                ]
            }
        });

        if (!notification) {
            return res.status(404).json({ msg: "Notification not found" });
        }

        // All notifications are now kept as history - only mark as read
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    uuid: id
                }
            }
        );

        // Send WebSocket event to update notification in UI (mark as read, but don't remove)
        const io = req.app.get('io');
        if (io) {
            const eventData = {
                uuid: id,
                type: notification.type,
                is_read: true
            };
            
            io.to(`user-${req.userId}`).emit('notification-updated', eventData);
            if (req.role) {
                io.to(req.role).emit('notification-updated', eventData);
            }
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            if (req.role) {
                io.to(req.role).emit('refresh-notifications');
            }
        }

        res.status(200).json({ msg: "Notification marked as read" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Dismiss inspection notifications by trip id
export const dismissInspectionNotifications = async (req, res) => {
    try {
        const { tripId } = req.params;

        if (!tripId) {
            return res.status(400).json({ msg: 'Trip ID is required' });
        }

        const notifications = await Notifications.findAll({
            where: {
                type: {
                    [Op.in]: ['inspection_pending', 'inspection_rejected']
                },
                [Op.and]: [
                    {
                        [Op.or]: [
                            { to_user_id: req.userId },
                            { to_role: req.role }
                        ]
                    },
                    {
                        data: {
                            [Op.like]: `%${tripId}%`
                        }
                    }
                ]
            }
        });

        if (!notifications || notifications.length === 0) {
            return res.status(200).json({
                msg: 'No inspection notifications found for this trip',
                deleted: 0
            });
        }

        const notificationIds = notifications.map(notif => notif.uuid);

        // Mark as read instead of deleting
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    uuid: {
                        [Op.in]: notificationIds
                    }
                }
            }
        );

        const io = req.app.get('io');
        if (io) {
            notifications.forEach(notification => {
                io.to(`user-${req.userId}`).emit('notification-updated', {
                    uuid: notification.uuid,
                    type: notification.type,
                    trip_id: tripId,
                    is_read: true
                });
            });
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            if (req.role) {
                io.to(req.role).emit('refresh-notifications');
            }
        }

        res.status(200).json({
            msg: 'Inspection notifications marked as read',
            updated: notifications.length
        });
    } catch (error) {
        console.error('dismissInspectionNotifications error:', error);
        res.status(500).json({ msg: error.message });
    }
};

// Dismiss notifications by reimburse id
export const dismissByReimburseId = async (req, res) => {
    try {
        const { id } = req.params; // reimburse id (uuid)
        console.log(`[dismissByReimburseId] Attempting to dismiss notifications for reimburse ${id}, user ${req.userId}, role ${req.role}`);
        
        // Use multiple query patterns to catch all possible JSON formats
        const notifications = await Notifications.findAll({
            where: {
                type: {
                    [Op.in]: ['reimburse_submitted', 'reimburse_rejected', 'reimburse_approved', 'reimburse_approved_with_proof']
                },
                [Op.and]: [
                    {
                        [Op.or]: [
                            { to_user_id: req.userId },
                            { to_role: req.role }
                        ]
                    },
                    {
                        [Op.or]: [
                            {
                                data: {
                                    [Op.like]: `%"reimburse_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%reimburse_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%"reimburse_id": "${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%${id}%`
                                }
                            }
                        ]
                    }
                ]
            }
        });

        console.log(`[dismissByReimburseId] Found ${notifications.length} notifications to dismiss`);
        
        let notificationsUpdated = 0;
        if (notifications.length > 0) {
            const notificationIds = notifications.map(notif => notif.uuid);
            console.log(`[dismissByReimburseId] Notification UUIDs to mark as read:`, notificationIds);
            
            // Mark as read instead of deleting
            notificationsUpdated = await Notifications.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: notificationIds
                        }
                    }
                }
            );

            console.log(`[dismissByReimburseId] Successfully marked ${notificationsUpdated} notifications as read`);

            const io = req.app.get('io');
            if (io) {
                notifications.forEach(notif => {
                    const payload = {
                        uuid: notif.uuid,
                        type: notif.type,
                        reimburse_id: id,
                        is_read: true
                    };
                    io.to(`user-${req.userId}`).emit('notification-updated', payload);
                    if (req.role) {
                        io.to(req.role).emit('notification-updated', payload);
                    }
                });
                io.to(`user-${req.userId}`).emit('refresh-notifications');
                if (req.role) {
                    io.to(req.role).emit('refresh-notifications');
                }
            }
        } else {
            console.warn(`[dismissByReimburseId] No notifications found for reimburse ${id}`);
        }

        // Mark reject_feedback messages as read for this reimburse for current user
        const messages = await Messages.findAll({
            where: {
                to_user_id: req.userId,
                type: 'reject_feedback',
                data: {
                    [Op.like]: `%${id}%`
                }
            }
        });

        let messagesUpdated = 0;
        if (messages.length > 0) {
            const messageIds = messages.map(msg => msg.uuid);
            // Mark as read instead of deleting
            messagesUpdated = await Messages.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: messageIds
                        }
                    }
                }
            );

            const io = req.app.get('io');
            if (io) {
                messages.forEach(message => {
                    io.to(`user-${req.userId}`).emit('message-updated', {
                        uuid: message.uuid,
                        type: message.type,
                        reimburse_id: id,
                        is_read: true
                    });
                });
                io.to(`user-${req.userId}`).emit('refresh-notifications');
                if (req.role) {
                    io.to(req.role).emit('refresh-notifications');
                }
            }
        }

        // Return response after all operations complete
        res.status(200).json({ 
            success: true,
            msg: 'Notifications and messages marked as read', 
            notificationsUpdated, 
            messagesUpdated 
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Dismiss notifications by advance id
export const dismissByAdvanceId = async (req, res) => {
    try {
        const { id } = req.params; // advance id (uuid)
        console.log(`[dismissByAdvanceId] Attempting to dismiss notifications for advance ${id}, user ${req.userId}, role ${req.role}`);
        
        // Use multiple query patterns to catch all possible JSON formats
        const notifications = await Notifications.findAll({
            where: {
                type: {
                    [Op.in]: ['advance_submitted', 'advance_approved', 'advance_rejected']
                },
                [Op.and]: [
                    {
                        [Op.or]: [
                            { to_user_id: req.userId },
                            { to_role: req.role }
                        ]
                    },
                    {
                        [Op.or]: [
                            {
                                data: {
                                    [Op.like]: `%"advance_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%advance_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%"advance_id": "${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%${id}%`
                                }
                            }
                        ]
                    }
                ]
            }
        });

        console.log(`[dismissByAdvanceId] Found ${notifications.length} notifications to dismiss`);
        
        let notificationsUpdated = 0;
        if (notifications.length > 0) {
            const notificationIds = notifications.map(notif => notif.uuid);
            console.log(`[dismissByAdvanceId] Notification UUIDs to mark as read:`, notificationIds);
            
            // Mark as read instead of deleting
            notificationsUpdated = await Notifications.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: notificationIds
                        }
                    }
                }
            );

            console.log(`[dismissByAdvanceId] Successfully marked ${notificationsUpdated} notifications as read`);

            const io = req.app.get('io');
            if (io) {
                notifications.forEach(notif => {
                    const payload = {
                        uuid: notif.uuid,
                        type: notif.type,
                        advance_id: id,
                        is_read: true
                    };
                    io.to(`user-${req.userId}`).emit('notification-updated', payload);
                    if (req.role) {
                        io.to(req.role).emit('notification-updated', payload);
                    }
                });
                io.to(`user-${req.userId}`).emit('refresh-notifications');
                if (req.role) {
                    io.to(req.role).emit('refresh-notifications');
                }
            }
        } else {
            console.warn(`[dismissByAdvanceId] No notifications found for advance ${id}`);
        }

        // Mark reject_feedback messages as read for this advance for current user
        const messages = await Messages.findAll({
            where: {
                to_user_id: req.userId,
                type: 'reject_feedback',
                data: {
                    [Op.like]: `%${id}%`
                }
            }
        });

        let messagesUpdated = 0;
        if (messages.length > 0) {
            const messageIds = messages.map(msg => msg.uuid);
            // Mark as read instead of deleting
            messagesUpdated = await Messages.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: messageIds
                        }
                    }
                }
            );

            console.log(`[dismissByAdvanceId] Successfully marked ${messagesUpdated} messages as read`);

            const io = req.app.get('io');
            if (io) {
                messages.forEach(message => {
                    io.to(`user-${req.userId}`).emit('message-updated', {
                        uuid: message.uuid,
                        type: message.type,
                        advance_id: id,
                        is_read: true
                    });
                });
                io.to(`user-${req.userId}`).emit('refresh-notifications');
                if (req.role) {
                    io.to(req.role).emit('refresh-notifications');
                }
            }
        }

        res.status(200).json({ 
            success: true,
            msg: 'Notifications and messages marked as read', 
            notificationsUpdated,
            messagesUpdated
        });
    } catch (error) {
        console.error('[dismissByAdvanceId] Error:', error);
        res.status(500).json({ msg: error.message });
    }
};

// Dismiss notifications by pengajuan id (for return_approved, return_request, etc.)
export const dismissByPengajuanId = async (req, res) => {
    try {
        const { id } = req.params; // pengajuan id (uuid)
        console.log(`[dismissByPengajuanId] Attempting to dismiss notifications for pengajuan ${id}, user ${req.userId}, role ${req.role}`);
        
        // Use multiple query patterns to catch all possible JSON formats
        const notifications = await Notifications.findAll({
            where: {
                type: {
                    [Op.in]: ['return_request', 'return_approved', 'new_request', 'request_approved', 'request_rejected']
                },
                [Op.and]: [
                    {
                        [Op.or]: [
                            { to_user_id: req.userId },
                            { to_role: req.role }
                        ]
                    },
                    {
                        [Op.or]: [
                            {
                                data: {
                                    [Op.like]: `%"pengajuan_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%"pengajuan_uuid":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%"related_id":"${id}"%`
                                }
                            },
                            {
                                data: {
                                    [Op.like]: `%${id}%`
                                }
                            }
                        ]
                    }
                ]
            }
        });

        console.log(`[dismissByPengajuanId] Found ${notifications.length} notifications to dismiss`);
        
        let notificationsUpdated = 0;
        if (notifications.length > 0) {
            const notificationIds = notifications.map(notif => notif.uuid);
            console.log(`[dismissByPengajuanId] Notification UUIDs to mark as read:`, notificationIds);
            
            // Mark as read instead of deleting
            notificationsUpdated = await Notifications.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: notificationIds
                        }
                    }
                }
            );

            console.log(`[dismissByPengajuanId] Successfully marked ${notificationsUpdated} notifications as read`);

            const io = req.app.get('io');
            if (io) {
                notifications.forEach(notif => {
                    const payload = {
                        uuid: notif.uuid,
                        type: notif.type,
                        pengajuan_id: id,
                        is_read: true
                    };
                    io.to(`user-${req.userId}`).emit('notification-updated', payload);
                    if (req.role) {
                        io.to(req.role).emit('notification-updated', payload);
                    }
                });
                io.to(`user-${req.userId}`).emit('refresh-notifications');
                if (req.role) {
                    io.to(req.role).emit('refresh-notifications');
                }
            }
        } else {
            console.warn(`[dismissByPengajuanId] No notifications found for pengajuan ${id}`);
        }

        res.status(200).json({ 
            success: true,
            msg: 'Notifications marked as read', 
            notificationsUpdated
        });
    } catch (error) {
        console.error('[dismissByPengajuanId] Error:', error);
        res.status(500).json({ msg: error.message });
    }
};

// Mark message as read (no longer dismiss/delete - all messages are kept as history)
export const dismissMessage = async (req, res) => {
    try {
        const { id } = req.params;

        // Find the message first
        const message = await Messages.findOne({
            where: { uuid: id }
        });

        if (!message) {
            return res.status(404).json({ msg: "Message not found" });
        }

        // For HRD/Admin: prevent dismissing reject_feedback unless it's explicitly sent to them
        const adminRoles = ['Human Resource Development', 'Administrator', 'Superadmin', 'admin'];
        const isAdmin = adminRoles.includes(req.role);
        const msgData = message.toJSON ? message.toJSON() : message;
        
        if (isAdmin && msgData.type === 'reject_feedback' && msgData.to_user_id !== req.userId) {
            return res.status(403).json({ msg: "Access denied" });
        }

        // Check access: to_user_id matches OR (to_role matches AND not reject_feedback for admin)
        const hasAccess = msgData.to_user_id === req.userId || 
                         (msgData.to_role === req.role && (!isAdmin || msgData.type !== 'reject_feedback'));

        if (!hasAccess) {
            return res.status(403).json({ msg: "Access denied" });
        }

        // All messages are now kept as history - only mark as read
        await Messages.update(
            { is_read: true },
            {
                where: {
                    uuid: id
                }
            }
        );

        // Emit real-time update
        const io = req.app.get('io');
        if (io) {
            // Emit message-updated for consistency
            io.to(`user-${req.userId}`).emit('message-updated', {
                uuid: message.uuid,
                is_read: true
            });
            if (req.role) {
                io.to(req.role).emit('message-updated', {
                    uuid: message.uuid,
                    is_read: true
                });
            }
            // Also emit refresh-notifications for immediate badge counter update
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            if (req.role) {
                io.to(req.role).emit('refresh-notifications');
            }
        }

        res.status(200).json({ msg: "Message marked as read" });
    } catch (error) {
        console.error('[dismissMessage] Error:', error);
        res.status(500).json({ msg: error.message });
    }
};

// Fix existing reject_feedback messages that have incorrect to_role (should be null for HRD/Admin)
export const fixRejectFeedbackMessages = async (req, res) => {
    try {
        const adminRoles = ['Human Resource Development', 'Administrator', 'Superadmin', 'admin'];
        
        // Find all reject_feedback messages that have to_role set to admin roles
        const incorrectMessages = await Messages.findAll({
            where: {
                type: 'reject_feedback',
                to_role: {
                    [Op.in]: adminRoles
                }
            }
        });

        console.log(`[fixRejectFeedbackMessages] Found ${incorrectMessages.length} reject_feedback messages with incorrect to_role`);

        // Update them to have to_role = null
        if (incorrectMessages.length > 0) {
            await Messages.update(
                { to_role: null },
                {
                    where: {
                        type: 'reject_feedback',
                        to_role: {
                            [Op.in]: adminRoles
                        }
                    }
                }
            );
            console.log(`[fixRejectFeedbackMessages] Fixed ${incorrectMessages.length} reject_feedback messages`);
        }

        res.status(200).json({ 
            msg: `Fixed ${incorrectMessages.length} reject_feedback messages`,
            fixed: incorrectMessages.length
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Migrate existing notifications to universal system
export const migrateExistingNotifications = async (req, res) => {
    try {
        // Migrate HRD notifications (new requests)
        const pendingRequests = await Pengajuan.findAll({
            where: { status: 'pending' },
            include: [
                { model: Users, as: 'user', attributes: ['name'] },
                { model: Mobils, as: 'mobil', attributes: ['nama', 'merk', 'tipe'] }
            ]
        });

        for (const request of pendingRequests) {
            await Notifications.create({
                type: 'new_request',
                from_role: 'Employee',
                from_user_id: request.user_id,
                to_role: 'Human Resource Development',
                title: 'Pengajuan Peminjaman Mobil Baru',
                content: `${request.user.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                data: {
                    pengajuan_id: request.uuid,
                    user: request.user,
                    mobil: request.mobil
                }
            });
        }

        // Migrate OTP messages
        const otpRequests = await Pengajuan.findAll({
            where: {
                status: 'approved',
                otp_code: { [Op.ne]: null }
            },
            include: [
                { model: Mobils, as: 'mobil', attributes: ['nama', 'merk'] }
            ]
        });

        for (const request of otpRequests) {
            await Messages.create({
                type: 'otp',
                from_role: 'Human Resource Development',
                to_user_id: request.user_id,
                title: 'Kode OTP Peminjaman Mobil',
                content: 'Masukan Kode OTP untuk meminjam mobil',
                data: {
                    otp_code: request.otp_code,
                    otp_expired_at: request.otp_expired_at,
                    pengajuan_id: request.uuid,
                    mobil: request.mobil
                }
            });
        }

        res.status(200).json({ 
            msg: "Migration completed",
            migrated_requests: pendingRequests.length,
            migrated_otp: otpRequests.length
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};
