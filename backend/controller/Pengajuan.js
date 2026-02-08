import Pengajuan from "../models/PengajuanModel.js";
import Users from "../models/UserModel.js";
import Mobils from "../models/MobilModels.js";
import Roles from "../models/RoleModel.js";
import Notifications from "../models/NotificationModel.js";
import Messages from "../models/MessageModel.js";
import { Op } from "sequelize";
import { generateOTP, generateOTPExpiry, formatOTPExpiry } from "../utils/otpGenerator.js";
import path from "path";
import fs from "fs";
import { generateTaskId } from "../utils/progressTracker.js";
import * as fcmService from "../services/fcmService.js";
import * as emailService from "../services/emailService.js";

// Helper function to format date to Indonesian format: "20 Oktober 2025"
const formatDateIndonesian = (dateString) => {
    if (!dateString) return '';
    const date = new Date(dateString);
    const months = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    const day = date.getDate();
    const month = months[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
};

export const getPermintaan = async (req, res) => {
    try {
        
        // Build where condition based on query parameters
        let whereCondition = {};
        if (req.query.status) {
            whereCondition.status = req.query.status;
        }
        
        // Handle limit and sort query parameters
        const limit = req.query.limit ? parseInt(req.query.limit) : null;
        const sort = req.query.sort || 'desc'; // 'asc' or 'desc'
        const orderDirection = sort.toLowerCase() === 'asc' ? 'ASC' : 'DESC';
        
        // Build options object
        const findOptions = {
            where: whereCondition,
            include: [
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'tipe', 'no_polisi', 'tahun', 'warna', 'kapasitas_kursi', 'status', 'masa_berlaku_asuransi', 'masa_berlaku_stnk', 'deskripsi', 'url', 'barang']
                },
                {
                    model: Users,
                    as: 'user',
                    attributes: ['uuid', 'name', 'nip', 'email']
                },
                {
                    model: Users,
                    as: 'driver',
                    attributes: ['uuid', 'name', 'nip'],
                    required: false
                },
                {
                    model: Users,
                    as: 'approver',
                    attributes: ['uuid', 'name', 'nip'],
                    required: false
                }
            ],
            order: [['createdAt', orderDirection]]
        };
        
        // Add limit if specified
        if (limit && limit > 0) {
            findOptions.limit = limit;
        }
        
        let response;
        if (req.role === "admin" || req.role === "Superadmin" || req.role === "Human Resource Development" || req.role === "Administrator" || req.role === "Cars Coordinator") {
            response = await Pengajuan.findAll(findOptions);
        } else {
            // For non-admin users, add user_id filter
            findOptions.where = {
                ...whereCondition,
                user_id: req.userId
            };
            response = await Pengajuan.findAll(findOptions);
        }
        response.forEach(item => {
            item.passengers = item.passengers ? JSON.parse(item.passengers) : [];
        });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const getPermintaanById = async (req, res) => {
    try {
        const { id } = req.params;
        console.log('🔍 [getPermintaanById] ====== START ======');
        console.log('🔍 [getPermintaanById] Request received:', {
            uuid: id,
            userId: req.userId,
            role: req.role,
            url: req.url,
            originalUrl: req.originalUrl,
            path: req.path,
            method: req.method
        });

        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: id
            },
            include: [
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'tipe', 'no_polisi', 'tahun', 'warna', 'kapasitas_kursi', 'status', 'masa_berlaku_asuransi', 'masa_berlaku_stnk', 'deskripsi', 'url', 'barang']
                },
                {
                    model: Users,
                    as: 'user',
                    attributes: ['uuid', 'name', 'nip', 'email']
                },
                {
                    model: Users,
                    as: 'driver',
                    attributes: ['uuid', 'name', 'nip', 'email'],
                    required: false
                },
                {
                    model: Users,
                    as: 'approver',
                    attributes: ['uuid', 'name', 'nip', 'email'],
                    required: false
                }
            ]
        });

        if (!permintaan) {
            console.log('❌ [getPermintaanById] Permintaan tidak ditemukan:', id);
            return res.status(404).json({ msg: "Permintaan tidak ditemukan" });
        }

        let response = permintaan.toJSON ? permintaan.toJSON() : permintaan;
        if (response.passengers && typeof response.passengers === 'string') {
            try {
                response.passengers = JSON.parse(response.passengers);
            } catch (e) {
                console.warn('⚠️ [getPermintaanById] Error parsing passengers:', e);
                response.passengers = [];
            }
        } else if (!response.passengers) {
            response.passengers = [];
        }

        // Check permissions: Admin roles can access all, Employee can access their own requests, Driver can access requests where they are assigned as driver
        const isAdmin = req.role === "admin" || req.role === "Superadmin" || req.role === "Human Resource Development" || req.role === "Administrator" || req.role === "Cars Coordinator";
        const isOwner = permintaan.user_id === req.userId;
        const isDriver = req.role === "Driver" && permintaan.driver_id === req.userId;
        
        // Debug logging
        console.log('🔐 PERMINTAAN PERMISSION CHECK:', {
            userId: req.userId,
            role: req.role,
            permintaanUserId: permintaan.user_id,
            permintaanDriverId: permintaan.driver_id,
            isAdmin,
            isOwner,
            isDriver
        });
        
        if (!isAdmin && !isOwner && !isDriver) {
            console.log('❌ [getPermintaanById] Permission denied:', {
                userId: req.userId,
                role: req.role,
                permintaanUserId: permintaan.user_id,
                permintaanDriverId: permintaan.driver_id,
                isAdmin,
                isOwner,
                isDriver
            });
            return res.status(403).json({ 
                msg: "Anda tidak memiliki izin untuk melihat detail pengajuan ini",
                debug: {
                    role: req.role,
                    isAdmin,
                    isOwner,
                    isDriver
                }
            });
        }
        
        console.log('✅ [getPermintaanById] Success:', {
            uuid: id,
            status: response.status
        });

        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const createPermintaan = async (req, res) => {
    const {
        borrowed_at_plan,
        returned_at_plan,
        destination,
        purpose,
        passengers
    } = req.body;


    try {
        // Validasi waktu
        if (!borrowed_at_plan || !returned_at_plan) {
            return res.status(400).json({ msg: "Waktu pinjam dan kembali harus diisi" });
            }

        if (new Date(returned_at_plan) <= new Date(borrowed_at_plan)) {
            return res.status(400).json({ msg: "Waktu kembali harus setelah waktu pinjam" });
        }

        // Validasi destinasi
        if (!destination || !destination.trim()) {
            return res.status(400).json({ msg: "Destinasi harus diisi" });
        }

        // Validasi keperluan
        if (!purpose || !purpose.trim()) {
            return res.status(400).json({ msg: "Keperluan harus diisi" });
        }

        // Validasi penumpang
        if (!passengers || !Array.isArray(passengers) || passengers.length === 0) {
            return res.status(400).json({ msg: "Minimal satu penumpang harus diisi" });
        }

        // Mobil dan driver akan dipilih oleh Admin/HRD saat approve
        // Jadi tidak perlu validasi mobil dan driver di sini
        const newPermintaan = await Pengajuan.create({
            car_id: null, // Akan diisi saat approve oleh Admin
            driver_id: null, // Akan diisi saat approve oleh Admin
            user_id: req.userId,
            borrowed_at_plan: borrowed_at_plan,
            returned_at_plan: returned_at_plan,
            destination: destination,
            purpose: purpose,
            passengers: JSON.stringify(passengers),
            status: 'pending'
        });

        // Send WebSocket notification to HRD/Admin/Superadmin
        const io = req.app.get('io');
        if (io) {
            // Get user info for notification
            const user = await Users.findByPk(req.userId);
            
            // Mobil belum dipilih saat create, akan dipilih oleh HRD saat approve
            // Create notification in database for HRD
            const notificationData = {
                type: 'new_request',
                from_role: 'Employee',
                from_user_id: req.userId,
                to_role: 'Human Resource Development',
                title: 'Pengajuan Peminjaman Mobil Baru',
                content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                data: {
                    pengajuan_id: newPermintaan.uuid,
                    user: {
                        uuid: user?.uuid,
                        name: user?.name,
                        nip: user?.nip
                    },
                    destination: destination,
                    borrowed_at_plan: borrowed_at_plan,
                    returned_at_plan: returned_at_plan
                }
            };
            
            const savedNotification = await Notifications.create(notificationData);
            
            // Send FCM notification untuk HRD (untuk saat app closed/background)
            try {
                const hrdRole = await Roles.findOne({
                    where: { name: 'Human Resource Development' }
                });
                if (hrdRole) {
                    const hrdUsers = await Users.findAll({
                        where: { 
                            roleId: hrdRole.uuid,
                            fcm_token: { [Op.ne]: null }
                        },
                        attributes: ['uuid', 'fcm_token']
                    });
                    
                    // Build payload untuk navigation ke permintaan_edit
                    // Pastikan payload sama dengan local notification (heads-up) di dashboard.dart
                    const payload = `target=permintaan_edit;id=${newPermintaan.uuid};notificationId=${savedNotification.uuid}`;
                    console.log(`📱 [FCM] Sending FCM to HRD users with payload: ${payload}`);
                    console.log(`📱 [FCM] Pengajuan UUID: ${newPermintaan.uuid}, Notification UUID: ${savedNotification.uuid}`);
                    
                    const userIds = hrdUsers.map(u => u.uuid).filter(Boolean);
                    if (userIds.length > 0) {
                        console.log(`📱 [FCM] Sending to ${userIds.length} HRD users:`, userIds);
                        await fcmService.sendNotificationToMultiple(
                            userIds,
                            notificationData.title,
                            notificationData.content,
                            {
                                payload: payload,
                type: 'new_request',
                                to_role: 'Human Resource Development', // Tambahkan to_role untuk filtering
                            }
                        );
                    } else {
                        console.log('⚠️ [FCM] No HRD users with FCM token found');
                    }
                }
            } catch (fcmError) {
                console.error('FCM error for HRD notification (non-blocking):', fcmError.message);
            }

            // Send email notification to employee
            try {
                if (user && user.email) {
                    await emailService.sendPengajuanSubmittedEmail(
                        user.email,
                        user.name || 'Pengguna',
                        {
                            purpose: purpose || 'Tidak ada keperluan',
                            destination: destination || 'Tidak ada tujuan',
                            carInfo: 'Belum dipilih',
                            borrowDate: borrowed_at_plan ? formatDateIndonesian(borrowed_at_plan) : 'Tidak ada tanggal',
                            returnDate: returned_at_plan ? formatDateIndonesian(returned_at_plan) : 'Tidak ada tanggal'
                        }
                    );
                }
            } catch (emailError) {
                console.error('[createPermintaan] Error sending email:', emailError);
            }
            
            // Send notification to HRD only
            const notificationPayload = {
                uuid: savedNotification.uuid,
                type: 'new_request',
                title: 'Pengajuan Peminjaman Mobil Baru',
                content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                data: {
                    pengajuan_id: newPermintaan.uuid,
                    user: {
                        uuid: user?.uuid,
                        name: user?.name,
                        nip: user?.nip
                    },
                    destination: destination,
                    borrowed_at_plan: borrowed_at_plan,
                    returned_at_plan: returned_at_plan
                }
            };
            
            // Emit new-request event for backward compatibility (HRD only)
            io.to('Human Resource Development').emit('new-request', notificationPayload);
            
            // Emit new-notification event for universal notification system (real-time) - HRD only
            io.to('Human Resource Development').emit('new-notification', {
                uuid: savedNotification.uuid,
                type: 'new_request',
                title: 'Pengajuan Peminjaman Mobil Baru',
                content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                data: notificationPayload.data,
                createdAt: savedNotification.createdAt
            });
            
            // Emit refresh-notifications to ensure real-time updates (HRD only)
            io.to('Human Resource Development').emit('refresh-notifications');
            
            // Also emit to individual HRD users for better reliability
            const hrdRole = await Roles.findOne({
                where: { name: 'Human Resource Development' }
            });
            let hrdUsers = [];
            if (hrdRole) {
                hrdUsers = await Users.findAll({
                    where: { roleId: hrdRole.uuid }
                });
            }
            hrdUsers.forEach(hrdUser => {
                io.to(`user-${hrdUser.uuid}`).emit('new-notification', {
                    uuid: savedNotification.uuid,
                    type: 'new_request',
                    title: 'Pengajuan Peminjaman Mobil Baru',
                    content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                    data: notificationPayload.data,
                    createdAt: savedNotification.createdAt
                });
                io.to(`user-${hrdUser.uuid}`).emit('refresh-notifications');
            });
            
            // Get updated pending count and emit to all HRD role variants for real-time count update
            const pendingCount = await Pengajuan.count({
                where: {
                    status: 'pending'
                }
            });
            
            // Get all active rooms
            const activeRooms = Array.from(io.sockets.adapter.rooms.keys());
            
            // Emit to all HRD role variants for real-time count update (HRD only)
            const hrdRooms = ['Human Resource Development', 'human resource development'];
            hrdRooms.forEach(room => {
                const roomSize = io.sockets.adapter.rooms.get(room)?.size || 0;
                if (roomSize > 0) {
                    io.to(room).emit('pendingRequestUpdate', { count: pendingCount });
                } else {
                }
            });
        }

        res.status(201).json({ msg: "Permintaan berhasil dibuat" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const updatePermintaan = async (req, res) => {
    try {
        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: req.params.id
            }
        });

        if (!permintaan) return res.status(404).json({ msg: "Permintaan tidak ditemukan" });

        if (req.role !== "admin" && req.role !== "Superadmin" && req.role !== "Human Resource Development" && req.role !== "Administrator" && req.role !== "Cars Coordinator" && permintaan.user_id !== req.userId) {
            return res.status(403).json({ msg: "Akses terlarang" });
        }

        // Check if it's a full update (from frontend) or partial update (from admin)
        // Employee tidak lagi mengirim mobilId, jadi cek berdasarkan field lain seperti borrowed_at_plan
        const isFullUpdate = req.body.borrowed_at_plan !== undefined && req.body.returned_at_plan !== undefined;

        if (isFullUpdate) {
            // Full update from frontend (Employee edit)
            // Employee tidak lagi mengirim mobilId dan driverId, hanya bisa edit waktu, destinasi, keperluan, dan penumpang
            const {
                borrowed_at_plan,
                returned_at_plan,
                destination,
                purpose,
                passengers
            } = req.body;

            // Validasi waktu
            if (new Date(returned_at_plan) <= new Date(borrowed_at_plan)) {
                return res.status(400).json({ msg: "Waktu kembali harus setelah waktu pinjam" });
                }

            // Validasi destinasi
            if (!destination || !destination.trim()) {
                return res.status(400).json({ msg: "Destinasi harus diisi" });
            }

            // Validasi keperluan
            if (!purpose || !purpose.trim()) {
                return res.status(400).json({ msg: "Keperluan harus diisi" });
                }

            // Validasi penumpang
            if (!passengers || !Array.isArray(passengers) || passengers.length === 0) {
                return res.status(400).json({ msg: "Minimal satu penumpang harus diisi" });
            }

            // Check if status is rejected and should be changed to pending
            const shouldChangeToPending = permintaan.status === 'rejected';
            
            // Employee tidak bisa mengubah mobil dan driver, hanya HRD yang bisa
            // Mobil dan driver tetap menggunakan yang sudah ada (jika ada) atau null
            const updateData = {
                // car_id dan driver_id tidak diubah oleh employee, tetap menggunakan yang sudah ada
                borrowed_at_plan: borrowed_at_plan,
                returned_at_plan: returned_at_plan,
                destination: destination,
                purpose: purpose,
                passengers: JSON.stringify(passengers)
            };
            
            // If status was rejected, change it back to pending
            if (shouldChangeToPending) {
                updateData.status = 'pending';
                updateData.approved_by = null;
                updateData.approved_at = null;
            }

            await Pengajuan.update(updateData, {
                where: {
                    uuid: req.params.id
                }
            });

            // Note: Driver status will be changed to inactive when car is actually borrowed (in verifyOTP)

            // Send WebSocket notification to HRD if status changed from rejected to pending
            if (shouldChangeToPending) {
                // Mark reject feedback messages as read (don't delete, only remove badge)
                const updatedRejectMessages = await Messages.findAll({
                    where: {
                        to_user_id: req.userId,
                        type: 'reject_feedback',
                        data: {
                            [Op.like]: `%"pengajuan_id":"${permintaan.uuid}"%`
                        }
                    }
                });
                
                await Messages.update(
                    { is_read: true },
                    {
                        where: {
                            to_user_id: req.userId,
                            type: 'reject_feedback',
                            data: {
                                [Op.like]: `%"pengajuan_id":"${permintaan.uuid}"%`
                            }
                        }
                    }
                );

                const io = req.app.get('io');
                
                // Emit WebSocket event to notify frontend that reject feedback messages are updated (badge removed)
                if (io && updatedRejectMessages.length > 0) {
                    updatedRejectMessages.forEach(message => {
                        io.to(`user-${req.userId}`).emit('message-updated', { 
                            uuid: message.uuid,
                            is_read: true,
                            pengajuan_id: permintaan.uuid,
                            type: 'reject_feedback'
                        });
                    });
                    // Emit refresh-messages to ensure real-time updates
                    io.to(`user-${req.userId}`).emit('refresh-messages');
                }
                if (io) {
                    // Get user info for notification
                    const user = await Users.findByPk(req.userId);
                    
                    // Mobil belum dipilih saat edit oleh employee, akan dipilih oleh HRD saat approve
                    // Create notification in database for HRD
                    const hrdNotificationData = {
                        type: 'new_request',
                        from_role: 'Employee',
                        from_user_id: req.userId,
                        to_role: 'Human Resource Development',
                        title: 'Pengajuan Peminjaman Mobil Baru',
                        content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                        data: {
                            pengajuan_id: permintaan.uuid,
                            user: {
                                uuid: user?.uuid,
                                name: user?.name,
                                nip: user?.nip
                            },
                            destination: destination || permintaan.destination,
                            borrowed_at_plan: borrowed_at_plan || permintaan.borrowed_at_plan,
                            returned_at_plan: returned_at_plan || permintaan.returned_at_plan
                        }
                    };
                    
                    const savedHrdNotification = await Notifications.create(hrdNotificationData);
                    
                    // Send FCM notification untuk HRD (untuk saat app closed/background) - RESUBMIT
                    try {
                        const hrdRole = await Roles.findOne({
                            where: { name: 'Human Resource Development' }
                        });
                        if (hrdRole) {
                            const hrdUsers = await Users.findAll({
                                where: { 
                                    roleId: hrdRole.uuid,
                                    fcm_token: { [Op.ne]: null }
                                },
                                attributes: ['uuid', 'fcm_token']
                            });
                            
                            // Build payload untuk navigation ke permintaan_edit
                            const payload = `target=permintaan_edit;id=${permintaan.uuid};notificationId=${savedHrdNotification.uuid}`;
                            console.log(`📱 [FCM] Sending FCM to HRD users for RESUBMIT with payload: ${payload}`);
                            console.log(`📱 [FCM] Pengajuan UUID: ${permintaan.uuid}, Notification UUID: ${savedHrdNotification.uuid}`);
                            
                            const userIds = hrdUsers.map(u => u.uuid).filter(Boolean);
                            if (userIds.length > 0) {
                                console.log(`📱 [FCM] Sending to ${userIds.length} HRD users for RESUBMIT:`, userIds);
                                await fcmService.sendNotificationToMultiple(
                                    userIds,
                                    hrdNotificationData.title,
                                    hrdNotificationData.content,
                                    {
                                        payload: payload,
                        type: 'new_request',
                                        to_role: 'Human Resource Development', // Tambahkan to_role untuk filtering
                                    }
                                );
                            } else {
                                console.log('⚠️ [FCM] No HRD users with FCM token found for RESUBMIT');
                            }
                        }
                    } catch (fcmError) {
                        console.error('FCM error for HRD RESUBMIT notification (non-blocking):', fcmError.message);
                    }
                    
                    // Emit new-request event for backward compatibility (HRD only)
                    io.to('Human Resource Development').emit('new-request', {
                        uuid: savedHrdNotification.uuid,
                        type: 'new_request',
                        title: 'Pengajuan Peminjaman Mobil Baru',
                        content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                        data: {
                            pengajuan_id: permintaan.uuid,
                            user: {
                                uuid: user?.uuid,
                                name: user?.name,
                                nip: user?.nip
                            },
                            destination: destination || permintaan.destination,
                            borrowed_at_plan: borrowed_at_plan || permintaan.borrowed_at_plan,
                            returned_at_plan: returned_at_plan || permintaan.returned_at_plan
                        }
                    });
                    
                    // Emit new-notification event for universal notification system (real-time) - HRD only
                    io.to('Human Resource Development').emit('new-notification', {
                        uuid: savedHrdNotification.uuid,
                        type: 'new_request',
                        title: 'Pengajuan Peminjaman Mobil Baru',
                        content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                        data: {
                            pengajuan_id: permintaan.uuid,
                            user: {
                                uuid: user?.uuid,
                                name: user?.name,
                                nip: user?.nip
                            },
                            destination: destination || permintaan.destination,
                            borrowed_at_plan: borrowed_at_plan || permintaan.borrowed_at_plan,
                            returned_at_plan: returned_at_plan || permintaan.returned_at_plan
                        },
                        createdAt: savedHrdNotification.createdAt
                    });
                    
                    // Emit refresh-notifications to ensure real-time updates (HRD only)
                    io.to('Human Resource Development').emit('refresh-notifications');
                    
                    // Also emit to individual HRD users for better reliability
                    const hrdRole = await Roles.findOne({
                        where: { name: 'Human Resource Development' }
                    });
                    let hrdUsers = [];
                    if (hrdRole) {
                        hrdUsers = await Users.findAll({
                            where: { roleId: hrdRole.uuid }
                        });
                    }
                    hrdUsers.forEach(hrdUser => {
                        io.to(`user-${hrdUser.uuid}`).emit('new-notification', {
                            uuid: savedHrdNotification.uuid,
                            type: 'new_request',
                            title: 'Pengajuan Peminjaman Mobil Baru',
                            content: `${user?.name} Telah Mengirim Pengajuan Peminjaman Mobil`,
                            data: {
                                pengajuan_id: permintaan.uuid,
                                user: {
                                    uuid: user?.uuid,
                                    name: user?.name,
                                    nip: user?.nip
                                },
                                destination: destination || permintaan.destination,
                                borrowed_at_plan: borrowed_at_plan || permintaan.borrowed_at_plan,
                                returned_at_plan: returned_at_plan || permintaan.returned_at_plan
                            },
                            createdAt: savedHrdNotification.createdAt
                        });
                        io.to(`user-${hrdUser.uuid}`).emit('refresh-notifications');
                    });
                    
                    // Update and emit pending count to HRD only so Sidebar badge updates in real-time
                    const pendingCount = await Pengajuan.count({ where: { status: 'pending' } });
                    const activeRooms = Array.from(io.sockets.adapter.rooms.keys());
                    const hrdRooms = ['Human Resource Development', 'human resource development'];
                    hrdRooms.forEach(room => {
                        const roomSize = io.sockets.adapter.rooms.get(room)?.size || 0;
                        if (roomSize > 0) {
                            io.to(room).emit('pendingRequestUpdate', { count: pendingCount });
                            }
                    });
                    
                    // Emit request-updated event for real-time status update
                    io.to(`user-${req.userId}`).emit('request-updated', { 
                        pengajuan_id: permintaan.uuid,
                        status: 'pending',
                        timestamp: new Date().toISOString()
                    });
                    
                }
            }

            res.status(200).json({ 
                msg: shouldChangeToPending 
                    ? "Permintaan berhasil diupdate dan dikembalikan ke status pending" 
                    : "Permintaan berhasil diupdate" 
            });
        } else {
            // Partial update from admin
            const {
                car_id,
                driver_id,
                borrowed_at_plan,
                returned_at_plan,
                purpose,
                status
            } = req.body;

            // Only allow status updates for admin/superadmin
            const updateData = {};
            if (car_id) updateData.car_id = car_id;
            if (driver_id !== undefined) updateData.driver_id = driver_id;
            if (borrowed_at_plan) updateData.borrowed_at_plan = borrowed_at_plan;
            if (returned_at_plan) updateData.returned_at_plan = returned_at_plan;
            if (purpose) updateData.purpose = purpose;

            if (status && (req.role === "Administrator" || req.role === "Superadmin")) {
                updateData.status = status;
                if (status === 'approved') {
                    updateData.approved_by = req.userId;
                    updateData.approved_at = new Date();
                }
            }

            await Pengajuan.update(updateData, {
                where: {
                    uuid: req.params.id
                }
            });

        // Get updated permintaan data for notifications
        const updatedPermintaan = await Pengajuan.findByPk(req.params.id, {
            include: [
                { model: Users, as: 'user', attributes: ['uuid', 'name', 'email'] },
                { model: Users, as: 'driver', attributes: ['uuid', 'name', 'email'] },
                { model: Mobils, as: 'mobil', attributes: ['uuid', 'name', 'license_plate'] }
            ]
        });

        // Send notification to driver if driver_id was updated
        if (driver_id && updatedPermintaan.driver_id) {
            const driverNotificationData = {
                type: 'driver_assigned',
                from_role: req.role,
                from_user_id: req.userId,
                to_user_id: updatedPermintaan.driver_id, // Only send to specific driver, not all drivers
                title: 'Anda Ditugaskan Sebagai Pengemudi',
                content: `Anda telah ditugaskan sebagai pengemudi untuk permintaan ${updatedPermintaan.mobil?.nama || 'Mobil'} (${updatedPermintaan.mobil?.no_polisi || 'N/A'})`,
                data: {
                    pengajuan_id: req.params.id,
                    user: updatedPermintaan.user,
                    mobil: updatedPermintaan.mobil,
                    borrowed_at_plan: updatedPermintaan.borrowed_at_plan,
                    returned_at_plan: updatedPermintaan.returned_at_plan,
                    purpose: updatedPermintaan.purpose
                }
            };
            
            const savedDriverNotification = await Notifications.create(driverNotificationData);
            
            // Send FCM notification untuk driver (untuk saat app closed/background)
            try {
                const pengajuanId = req.params.id || driverNotificationData.data?.pengajuan_id;
                if (pengajuanId && updatedPermintaan.driver_id) {
                    // Build payload untuk navigation ke pengajuan_detail
                    const payload = `target=pengajuan_detail;id=${pengajuanId};notificationId=${savedDriverNotification.uuid}`;
                    console.log(`📱 [FCM] Sending driver_assigned FCM to driver ${updatedPermintaan.driver_id} with payload: ${payload}`);
                    
                    await fcmService.sendNotification(
                        updatedPermintaan.driver_id,
                        driverNotificationData.title,
                        driverNotificationData.content,
                        {
                            payload: payload,
                            type: 'driver_assigned',
                            to_role: 'Driver', // Tambahkan to_role untuk filtering
                        }
                    );
                }
            } catch (fcmError) {
                console.error('FCM error for driver_assigned notification (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
            
            // Send WebSocket notification to driver
            const io = req.app.get('io');
            if (io) {
                io.to(`user-${updatedPermintaan.driver_id}`).emit('driver-assigned', {
                    uuid: savedDriverNotification.uuid,
                    type: 'driver_assigned',
                    title: 'Anda Ditugaskan Sebagai Pengemudi',
                    content: `Anda telah ditugaskan sebagai pengemudi untuk permintaan ${updatedPermintaan.mobil?.nama || 'Mobil'} (${updatedPermintaan.mobil?.no_polisi || 'N/A'})`,
                    data: driverNotificationData.data
                });
            }

            // Send email notification to driver (inspection required) - hanya jika status sudah approved
            if (updatedPermintaan.status === 'approved') {
                try {
                    const driverUser = await Users.findOne({
                        where: { uuid: updatedPermintaan.driver_id },
                        attributes: ['email', 'name']
                    });
                    if (driverUser && driverUser.email) {
                        const carInfo = updatedPermintaan.mobil ? `${updatedPermintaan.mobil.merk || updatedPermintaan.mobil.nama || ''} - ${updatedPermintaan.mobil.no_polisi || ''}`.trim() : 'Tidak ada mobil';
                        const formattedBorrowedDate = updatedPermintaan.borrowed_at_plan ? formatDateIndonesian(updatedPermintaan.borrowed_at_plan) : 'Tidak ada tanggal';
                        const formattedReturnedDate = updatedPermintaan.returned_at_plan ? formatDateIndonesian(updatedPermintaan.returned_at_plan) : 'Tidak ada tanggal';
                        const tripInfo = `Perjalanan ke ${updatedPermintaan.destination || 'Tidak ada tujuan'} - ${formattedBorrowedDate} sampai ${formattedReturnedDate}`;
                        await emailService.sendInspectionRequiredEmail(
                            driverUser.email,
                            driverUser.name || 'Pengemudi',
                            {
                                carInfo: carInfo,
                                tripInfo: tripInfo
                            }
                        );
                        console.log(`📧 [Email] Inspection required email sent to driver: ${driverUser.email}`);
                    }
                } catch (emailError) {
                    console.error('[updatePermintaan] Error sending inspection required email to driver:', emailError);
                    // Don't fail the request if email fails
                }
            }
        }

        // Delete all pending request notifications for this pengajuan
        await Notifications.destroy({
            where: {
                type: 'new_request',
                data: {
                    [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                }
            }
        });

        // Emit WebSocket event to notify specific users that request is updated
        const io = req.app.get('io');
        if (io) {
            // Emit to specific user who made the update
            io.to(`user-${req.userId}`).emit('request-updated', { 
                pengajuan_id: req.params.id,
                status: updatedPermintaan.status,
                timestamp: new Date().toISOString()
            });
            
            // Emit to employee who made the request
            if (updatedPermintaan.user_id && updatedPermintaan.user_id !== req.userId) {
                io.to(`user-${updatedPermintaan.user_id}`).emit('request-updated', { 
                    pengajuan_id: req.params.id,
                    status: updatedPermintaan.status,
                    timestamp: new Date().toISOString()
                });
            }
            
            // Emit to driver if assigned
            if (updatedPermintaan.driver_id) {
                io.to(`user-${updatedPermintaan.driver_id}`).emit('request-updated', { 
                    pengajuan_id: req.params.id,
                    status: updatedPermintaan.status,
                    timestamp: new Date().toISOString()
                });
            }
            
            // Emit notification dismissed event to specific users only
            io.to(`user-${req.userId}`).emit('notification-dismissed', { pengajuan_id: req.params.id });
            if (updatedPermintaan.user_id && updatedPermintaan.user_id !== req.userId) {
                io.to(`user-${updatedPermintaan.user_id}`).emit('notification-dismissed', { pengajuan_id: req.params.id });
            }
        }

            res.status(200).json({ msg: "Permintaan berhasil diupdate" });
        }
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const deletePermintaan = async (req, res) => {
    try {
        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: req.params.id
            }
        });

        if (!permintaan) {
            return res.status(404).json({ msg: "Permintaan tidak ditemukan" });
        }

        if (req.role !== "admin" && req.role !== "Superadmin" && req.role !== "Human Resource Development" && req.role !== "Administrator" && req.role !== "Cars Coordinator" && permintaan.user_id !== req.userId) {
            return res.status(403).json({ msg: "Akses terlarang" });
        }

        if (permintaan.status === 'borrowed') {
            return res.status(400).json({ msg: "Tidak dapat menghapus permintaan yang sedang dipinjam. Status: " + permintaan.status });
        }

        // Note: Driver status is only changed when car is actually borrowed or returned

        await Pengajuan.destroy({
            where: {
                uuid: req.params.id
            }
        });

        // Emit WebSocket event to notify all users that request is deleted
        const io = req.app.get('io');
        if (io) {
            io.to('Human Resource Development').emit('request-deleted', { pengajuan_id: req.params.id });
            io.to('Administrator').emit('request-deleted', { pengajuan_id: req.params.id });
            io.to('Superadmin').emit('request-deleted', { pengajuan_id: req.params.id });
            io.to(`user-${permintaan.user_id}`).emit('request-deleted', { pengajuan_id: req.params.id });
        }

        res.status(200).json({ msg: "Permintaan berhasil dihapus" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const approvePermintaan = async (req, res) => {
    try {
        if (req.role !== "admin" && req.role !== "Superadmin" && req.role !== "Human Resource Development" && req.role !== "Administrator" && req.role !== "Cars Coordinator") {
            return res.status(403).json({ msg: "Akses terlarang" });
        }

        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: req.params.id,
                status: 'pending'
            }
        });

        if (!permintaan) return res.status(404).json({ msg: "Permintaan tidak ditemukan atau sudah diproses" });

        // Wajibkan mobil dan driver dipilih saat approve
        const mobilId = req.body.mobilId;
        const driverId = req.body.driverId;
        
        if (!mobilId) {
            return res.status(400).json({ msg: "Mobil harus dipilih terlebih dahulu" });
        }
        
        if (!driverId) {
            return res.status(400).json({ msg: "Pengemudi harus dipilih terlebih dahulu" });
        }

        // Validasi driver exists dan memiliki role Driver
        const driver = await Users.findOne({
            where: {
                uuid: driverId
            },
            include: [{
                model: Roles,
                as: 'Role'
            }]
        });

        if (!driver) {
            return res.status(400).json({ msg: "Driver tidak ditemukan" });
        }

        if (driver.Role?.name !== 'Driver') {
            return res.status(400).json({ msg: "User yang dipilih bukan driver" });
        }

        // Validasi mobil exists dan available
        const car = await Mobils.findOne({
            where: {
                uuid: mobilId,
                status: 'Available'
            }
        });

        if (!car) {
            return res.status(400).json({ msg: "Mobil tidak tersedia atau tidak ditemukan" });
        }

        // Validasi konflik jadwal (cek apakah mobil sudah dipesan di tanggal yang sama)
        const conflictingRequest = await Pengajuan.findOne({
            where: {
                car_id: mobilId,
                status: {
                    [Op.in]: ['pending', 'approved', 'borrowed']
                },
                uuid: {
                    [Op.ne]: req.params.id // Exclude current request
                },
                [Op.or]: [
                    {
                        borrowed_at_plan: {
                            [Op.between]: [permintaan.borrowed_at_plan, permintaan.returned_at_plan]
                        }
                    },
                    {
                        returned_at_plan: {
                            [Op.between]: [permintaan.borrowed_at_plan, permintaan.returned_at_plan]
                        }
                    },
                    {
                        [Op.and]: [
                            { borrowed_at_plan: { [Op.lte]: permintaan.borrowed_at_plan } },
                            { returned_at_plan: { [Op.gte]: permintaan.returned_at_plan } }
                        ]
                    }
                ]
            }
        });

        if (conflictingRequest) {
            return res.status(400).json({ msg: "Mobil sudah dipesan untuk tanggal tersebut" });
        }

        // Generate OTP and expiry
        const otpCode = generateOTP();
        const otpExpiry = generateOTPExpiry();

        await Pengajuan.update({
            status: 'approved', // Status berubah ke approved setelah HRD approve
            approved_by: req.userId,
            approved_at: new Date(),
            otp_code: otpCode,
            otp_expired_at: otpExpiry,
            car_id: mobilId, // Set mobil saat approve
            driver_id: driverId // Set driver saat approve
        }, {
            where: {
                uuid: req.params.id
            }
        });

        // Note: Driver status will be changed to inactive when car is actually borrowed (in verifyOTP)

        // Get user and mobil info for notification
        const user = await Users.findByPk(permintaan.user_id);
        const mobil = await Mobils.findByPk(mobilId); // Use mobilId from request body

        // Note: OTP message will be created and sent to employee AFTER driver completes inspection
        // This is to ensure employee only gets OTP when driver is ready to start the trip

        // Format tanggal untuk notifikasi driver
        const formattedBorrowedDate = formatDateIndonesian(permintaan.borrowed_at_plan);
        const formattedReturnedDate = formatDateIndonesian(permintaan.returned_at_plan);

        // Create notification for driver when request is approved
        const driverNotificationData = {
            type: 'request_approved',
            from_role: req.role,
            from_user_id: req.userId,
            to_user_id: driverId, // Only send to specific driver, not all drivers
            to_role: 'Driver',
            title: 'Anda Ditugaskan Sebagai Pengemudi',
            content: `Permintaan mobil ${mobil?.nama || 'Mobil'} (${mobil?.no_polisi || 'N/A'}) telah disetujui. Anda ditugaskan sebagai pengemudi. Tujuan: ${permintaan.destination || '-'}. Jadwal: ${formattedBorrowedDate} - ${formattedReturnedDate}`,
            data: JSON.stringify({
                pengajuan_id: permintaan.uuid,
                user: {
                    uuid: user?.uuid,
                    name: user?.name,
                    email: user?.email
                },
                mobil: {
                    uuid: mobil?.uuid,
                    nama: mobil?.nama,
                    merk: mobil?.merk,
                    no_polisi: mobil?.no_polisi
                },
                destination: permintaan.destination,
                borrowed_at_plan: permintaan.borrowed_at_plan,
                returned_at_plan: permintaan.returned_at_plan,
                formatted_borrowed_date: formattedBorrowedDate,
                formatted_returned_date: formattedReturnedDate,
                purpose: permintaan.purpose,
                otp_code: otpCode,
                otp_expired_at: otpExpiry
            }),
            is_read: false
        };
        
        const savedDriverNotification = await Notifications.create(driverNotificationData);
        
        // Send FCM notification untuk driver (untuk saat app closed/background)
        try {
            if (driverId && permintaan.uuid) {
                // Build payload untuk navigation ke pengajuan_detail
                const payload = `target=pengajuan_detail;id=${permintaan.uuid};notificationId=${savedDriverNotification.uuid}`;
                console.log(`📱 [FCM] Sending request_approved FCM to driver ${driverId} with payload: ${payload}`);
                
                await fcmService.sendNotification(
                    driverId,
                    driverNotificationData.title,
                    driverNotificationData.content,
                    {
                        payload: payload,
                        type: 'request_approved',
                        to_role: 'Driver', // Tambahkan to_role untuk filtering
                    }
                );
            }
        } catch (fcmError) {
            console.error('FCM error for request_approved notification (non-blocking):', fcmError.message);
            // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
        }
        
        // Send WebSocket notification to driver - real-time
        const io = req.app.get('io');
        if (io) {
            // Parse notification data from database
            let notificationData = savedDriverNotification.data;
            if (typeof notificationData === 'string') {
                try {
                    notificationData = JSON.parse(notificationData);
                } catch (e) {
                    notificationData = {};
                }
            }
            
            // Send as new-notification event (standard event for NotifBell) - real-time
            // Parse data as object for frontend
            let parsedData = {};
            try {
                parsedData = JSON.parse(savedDriverNotification.data);
            } catch (e) {
                parsedData = {};
            }
            
            io.to(`user-${driverId}`).emit('new-notification', {
                uuid: savedDriverNotification.uuid,
                type: savedDriverNotification.type,
                title: savedDriverNotification.title,
                content: savedDriverNotification.content,
                from_role: savedDriverNotification.from_role,
                to_role: savedDriverNotification.to_role,
                from_user_id: savedDriverNotification.from_user_id,
                to_user_id: savedDriverNotification.to_user_id,
                data: parsedData, // Send as object for frontend
                is_read: savedDriverNotification.is_read,
                createdAt: savedDriverNotification.createdAt
            });
            
            // Also send request-approved event for backward compatibility
            io.to(`user-${driverId}`).emit('request-approved', {
                uuid: savedDriverNotification.uuid,
                type: 'request_approved',
                title: savedDriverNotification.title,
                content: savedDriverNotification.content,
                data: parsedData
            });
        }

        // Tandai notifikasi sebagai sudah dibaca setelah approval
        const updatedNotifications = await Notifications.findAll({
            where: {
                type: 'new_request',
                data: {
                    [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                }
            }
        });
        
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    type: 'new_request',
                    data: {
                        [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                    }
                }
            }
        );
        

        // Emit WebSocket event to notify frontend that notifications are updated - real-time
        if (io && updatedNotifications.length > 0) {
            // Get HRD/Admin/Superadmin users for user-specific emit
            const hrdUsers = await Users.findAll({
                include: [{
                    model: Roles,
                    as: 'Role',
                    where: {
                        [Op.or]: [
                            { name: 'Human Resource Development' },
                            { name: 'Administrator' },
                            { name: 'Superadmin' }
                        ]
                    }
                }],
                attributes: ['uuid']
            });
            
            updatedNotifications.forEach(notification => {
                // Emit to role rooms
                io.to('Human Resource Development').emit('notification-updated', { uuid: notification.uuid, is_read: true });
                io.to('Administrator').emit('notification-updated', { uuid: notification.uuid, is_read: true });
                io.to('Superadmin').emit('notification-updated', { uuid: notification.uuid, is_read: true });
                io.to('administrator').emit('notification-updated', { uuid: notification.uuid, is_read: true });
                io.to('superadmin').emit('notification-updated', { uuid: notification.uuid, is_read: true });
                
                // Also emit to user-specific rooms for better reliability
                hrdUsers.forEach(hrdUser => {
                    io.to(`user-${hrdUser.uuid}`).emit('notification-updated', { uuid: notification.uuid, is_read: true });
                });
            });
            
            // Emit refresh-notifications to ensure real-time updates
            io.to('Human Resource Development').emit('refresh-notifications');
            io.to('Administrator').emit('refresh-notifications');
            io.to('Superadmin').emit('refresh-notifications');
        }

        // Emit WebSocket event to notify all users that request is updated
        if (io) {
            // Emit to all roles for real-time updates
            const roles = [
                'Human Resource Development', 'Administrator', 'Superadmin', 
                'administrator', 'superadmin', 'Employee', 'Driver', 
                'Cars Coordinator', 'cars coordinator', 'employee', 'driver',
                'human resource development'
            ];
            
            roles.forEach(role => {
                io.to(role).emit('request-updated', { 
                    pengajuan_id: req.params.id,
                    status: 'approved',
                    timestamp: new Date().toISOString()
                });
            });
            
            // Emit to specific users
            io.to(`user-${permintaan.user_id}`).emit('request-updated', { 
                pengajuan_id: req.params.id,
                status: 'approved',
                timestamp: new Date().toISOString()
            });
            
            if (permintaan.driver_id) {
                io.to(`user-${permintaan.driver_id}`).emit('request-updated', { 
                    pengajuan_id: req.params.id,
                    status: 'approved',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Update pending count
            const pendingCount = await Pengajuan.count({
                where: {
                    status: 'pending'
                }
            });
            
            // Emit pending count to HRD roles
            const hrdRoles = ['Human Resource Development', 'Administrator', 'Superadmin', 'administrator', 'superadmin', 'human resource development'];
            hrdRoles.forEach(role => {
                io.to(role).emit('pendingRequestUpdate', { count: pendingCount });
            });
        }

        // Send email notification to employee (pengajuan approved)
        try {
            if (user && user.email) {
                const carInfo = mobil ? `${mobil.merk || mobil.nama || ''} - ${mobil.no_polisi || ''}`.trim() : 'Tidak ada mobil';
                const driverName = driver?.name || 'Belum ditentukan';
                await emailService.sendPengajuanApprovedEmail(
                    user.email,
                    user.name || 'Pengguna',
                    {
                        purpose: permintaan.purpose || 'Tidak ada keperluan',
                        destination: permintaan.destination || 'Tidak ada tujuan',
                        carInfo: carInfo,
                        driverName: driverName,
                        borrowDate: permintaan.borrowed_at_plan ? formatDateIndonesian(permintaan.borrowed_at_plan) : 'Tidak ada tanggal',
                        returnDate: permintaan.returned_at_plan ? formatDateIndonesian(permintaan.returned_at_plan) : 'Tidak ada tanggal'
                    }
                );
            }
        } catch (emailError) {
            console.error('[approvePermintaan] Error sending email:', emailError);
        }

        // Send email notification to driver (inspection required)
        try {
            if (driver && driver.email) {
                const carInfo = mobil ? `${mobil.merk || mobil.nama || ''} - ${mobil.no_polisi || ''}`.trim() : 'Tidak ada mobil';
                const tripInfo = `Perjalanan ke ${permintaan.destination || 'Tidak ada tujuan'} - ${formattedBorrowedDate} sampai ${formattedReturnedDate}`;
                await emailService.sendInspectionRequiredEmail(
                    driver.email,
                    driver.name || 'Pengemudi',
                    {
                        carInfo: carInfo,
                        tripInfo: tripInfo
                    }
                );
                console.log(`📧 [Email] Inspection required email sent to driver: ${driver.email}`);
            }
        } catch (emailError) {
            console.error('[approvePermintaan] Error sending inspection required email to driver:', emailError);
            // Don't fail the request if email fails
        }

        res.status(200).json({ 
            msg: "Permintaan berhasil disetujui dan OTP terkirim",
            otp_code: otpCode,
            otp_expired_at: formatOTPExpiry(otpExpiry)
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const rejectPermintaan = async (req, res) => {
    try {
        // Validasi role
        if (req.role !== "admin" && req.role !== "Superadmin" && req.role !== "Human Resource Development" && req.role !== "Administrator" && req.role !== "Cars Coordinator") {
            return res.status(403).json({ msg: "Akses terlarang" });
        }

        // Validasi feedback
        const { feedback } = req.body;
        if (!feedback || feedback.trim() === '') {
            return res.status(400).json({ msg: "Feedback harus diisi" });
        }

        // Cari permintaan
        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: req.params.id,
                status: 'pending'
            },
            include: [
                {
                    model: Users,
                    as: 'user',
                    attributes: ['name', 'email']
                },
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'no_polisi']
                }
            ]
        });

        if (!permintaan) {
            return res.status(404).json({ msg: "Permintaan tidak ditemukan atau sudah diproses" });
        }

        // Update status menjadi rejected
        await Pengajuan.update({
            status: 'rejected',
            approved_by: req.userId,
            approved_at: new Date()
        }, {
            where: {
                uuid: req.params.id
            }
        });

        // Buat message untuk employee (HANYA untuk employee, bukan HRD/Admin)
        // Pastikan to_role tidak di-set atau null agar tidak muncul di HRD
        const messageData = {
            type: 'reject_feedback',
            from_role: req.role,
            from_user_id: req.userId,
            to_user_id: permintaan.user_id,
            to_role: null, // Explicitly set to null to prevent HRD from seeing it
            title: 'Permintaan Ditolak',
            content: 'Permintaan peminjaman mobil Anda telah ditolak',
            data: {
                pengajuan_id: permintaan.uuid,
                feedback: feedback,
                mobil: {
                    uuid: permintaan.mobil?.uuid,
                    nama: permintaan.mobil?.nama,
                    merk: permintaan.mobil?.merk,
                    no_polisi: permintaan.mobil?.no_polisi
                }
            }
        };
        
        const savedMessage = await Messages.create(messageData);

        // Send FCM notification untuk reject_feedback message (untuk saat app closed/background)
        // Employee harus navigasi ke pengajuan_add_edit (bukan permintaan_edit yang untuk HRD)
        if (permintaan.user_id) {
            try {
                const payload = `target=pengajuan_add_edit;id=${permintaan.uuid};messageId=${savedMessage.uuid}`;
                await fcmService.sendNotification(
                    permintaan.user_id,
                    messageData.title,
                    messageData.content,
                    {
                        payload: payload,
                        type: 'reject_feedback',
                        to_role: 'Employee', // Tambahkan to_role untuk filtering
                    }
                );
            } catch (fcmError) {
                console.error('FCM error (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
        }

        // Send email notification to employee
        try {
            if (permintaan.user && permintaan.user.email) {
                await emailService.sendPengajuanRejectedEmail(
                    permintaan.user.email,
                    permintaan.user.name || 'Pengguna',
                    {
                        purpose: permintaan.purpose || 'Tidak ada keperluan',
                        destination: permintaan.destination || 'Tidak ada tujuan',
                        rejectionReason: feedback || 'Tidak ada alasan yang diberikan'
                    }
                );
            }
        } catch (emailError) {
            console.error('[rejectPermintaan] Error sending email:', emailError);
        }

        // Tandai semua notifikasi terkait pengajuan ini sebagai sudah dibaca (new_request, request_approved, dll)
        const updatedNotifications = await Notifications.findAll({
            where: {
                [Op.or]: [
                    {
                type: 'new_request',
                data: {
                    [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                }
                    },
                    {
                        type: 'request_approved',
                        data: {
                            [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                        }
                    }
                ]
            }
        });
        
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    [Op.or]: [
                        {
                    type: 'new_request',
                    data: {
                        [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                    }
                        },
                        {
                            type: 'request_approved',
                            data: {
                                [Op.like]: `%"pengajuan_id":"${req.params.id}"%`
                            }
                        }
                    ]
                }
            }
        );

        // WebSocket notification
        const io = req.app.get('io');
        if (io) {
            try {
                // Send message to employee (for message icon only - no bell notification)
                // Employee akan menerima feedback reject melalui message, bukan notification
                io.to(`user-${permintaan.user_id}`).emit('new-message', {
                    uuid: savedMessage.uuid,
                    type: 'reject_feedback',
                    from_role: req.role,
                    from_user_id: req.userId,
                    to_user_id: permintaan.user_id,
                    title: 'Permintaan Ditolak',
                    content: 'Permintaan peminjaman mobil Anda telah ditolak',
                    data: {
                        pengajuan_id: permintaan.uuid,
                        feedback: feedback,
                        mobil: {
                            uuid: permintaan.mobil?.uuid,
                            nama: permintaan.mobil?.nama,
                            merk: permintaan.mobil?.merk,
                            no_polisi: permintaan.mobil?.no_polisi
                        }
                    },
                    createdAt: savedMessage.createdAt
                });
                
                // Emit notification-updated event to HRD users for real-time UI update
                if (updatedNotifications.length > 0) {
                    // Get HRD users once
                    const hrdUsers = await Users.findAll({
                        include: [{
                            model: Roles,
                            as: 'Role',
                            where: { name: 'Human Resource Development' }
                        }],
                        attributes: ['uuid']
                    });
                    
                    updatedNotifications.forEach(notification => {
                        // Send to HRD users
                        for (const hrd of hrdUsers) {
                            io.to(`user-${hrd.uuid}`).emit('notification-updated', { 
                                uuid: notification.uuid,
                                type: notification.type,
                                is_read: true,
                                pengajuan_id: req.params.id 
                            });
                        }
                        
                        // Also send to Admin and Superadmin roles (both uppercase and lowercase)
                        io.to('Administrator').emit('notification-updated', { 
                            uuid: notification.uuid,
                            type: notification.type,
                            is_read: true,
                            pengajuan_id: req.params.id 
                        });
                        io.to('administrator').emit('notification-updated', { 
                            uuid: notification.uuid,
                            type: notification.type,
                            is_read: true,
                            pengajuan_id: req.params.id 
                        });
                        io.to('Superadmin').emit('notification-updated', { 
                            uuid: notification.uuid,
                            type: notification.type,
                            is_read: true,
                            pengajuan_id: req.params.id 
                        });
                        io.to('superadmin').emit('notification-updated', { 
                            uuid: notification.uuid,
                            type: notification.type,
                            is_read: true,
                            pengajuan_id: req.params.id 
                        });
                    });
                    
                    // Emit refresh-notifications to ensure real-time updates
                    io.to('Human Resource Development').emit('refresh-notifications');
                    io.to('Administrator').emit('refresh-notifications');
                    io.to('Superadmin').emit('refresh-notifications');
                }
                
                // Emit request-rejected event for real-time status update to specific users only
                io.to(`user-${permintaan.user_id}`).emit('request-rejected', { 
                    pengajuan_id: req.params.id,
                    status: 'rejected',
                    timestamp: new Date().toISOString()
                });
                
                // Send to HRD users for real-time updates
                const hrdUsers = await Users.findAll({
                    include: [{
                        model: Roles,
                        as: 'Role',
                        where: { name: 'Human Resource Development' }
                    }],
                    attributes: ['uuid']
                });
                
                for (const hrd of hrdUsers) {
                    io.to(`user-${hrd.uuid}`).emit('request-rejected', { 
                        pengajuan_id: req.params.id,
                        status: 'rejected',
                        timestamp: new Date().toISOString()
                    });
                }

                // Update and emit pending count to HRD/Admin/Superadmin so Sidebar badge updates in real-time
                const pendingCount = await Pengajuan.count({ where: { status: 'pending' } });
                const activeRooms = Array.from(io.sockets.adapter.rooms.keys());
                const hrdRooms = ['Human Resource Development', 'Administrator', 'Superadmin', 'administrator', 'superadmin', 'human resource development'];
                hrdRooms.forEach(room => {
                    const roomSize = io.sockets.adapter.rooms.get(room)?.size || 0;
                    if (roomSize > 0) {
                        io.to(room).emit('pendingRequestUpdate', { count: pendingCount });
                    } else {
                    }
                });
            } catch (wsError) {
            }
        }

        res.status(200).json({ msg: "Permintaan berhasil ditolak dengan feedback" });
    } catch (error) {
        res.status(500).json({ 
            msg: "Terjadi kesalahan saat menolak permintaan",
            error: error.message 
        });
    }
};

export const getPendingCount = async (req, res) => {
    try {
        const userRole = req.role;
        
        let whereCondition = { status: 'pending' };
        
        // For Cars Coordinator, also count return_pending
        if (userRole === 'Cars Coordinator') {
            whereCondition = {
                [Op.or]: [
                    { status: 'pending' },
                    { status: 'return_pending' }
                ]
            };
        }
        
        const pendingCount = await Pengajuan.count({
            where: whereCondition
        });

        res.status(200).json({ count: pendingCount });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const getTotalCount = async (req, res) => {
    try {
        const totalCount = await Pengajuan.count();

        res.status(200).json({ count: totalCount });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const getOTPNotifications = async (req, res) => {
    try {
        const notifications = await Pengajuan.findAll({
            where: {
                user_id: req.userId,
                status: 'approved', // Hanya tampilkan yang masih approved (belum di-input OTP)
                otp_code: {
                    [Op.ne]: null
                }
            },
            include: [
                {
                    model: Mobils,
                    as: 'mobil'
                }
            ],
            order: [['approved_at', 'DESC']]
        });

        res.status(200).json({ notifications });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};


// Get notifications for HRD when employees submit requests
export const getHRDNotifications = async (req, res) => {
    try {
        // Check if user has permission to view HRD notifications
        const allowedRoles = ["Human Resource Development", "Administrator", "Superadmin", "admin"];
        
        if (!allowedRoles.includes(req.role)) {
            return res.status(403).json({ msg: "Akses terlarang" });
        }

        const notifications = await Pengajuan.findAll({
            where: {
                status: 'pending'
            },
            include: [
                {
                    model: Users,
                    as: 'user',
                    attributes: ['name', 'nip']
                },
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['nama', 'merk', 'tipe']
                }
            ],
            order: [['createdAt', 'DESC']]
        });

        res.status(200).json({ notifications });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const verifyOTP = async (req, res) => {
    try {
        const { otp_code } = req.body;
        const { id } = req.params;

        if (!otp_code || otp_code.length !== 6) {
            return res.status(400).json({ msg: "OTP harus 6 digit" });
        }

        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: id,
                user_id: req.userId,
                status: 'approved',
                otp_code: otp_code
                }
        });

        if (!permintaan) {
            return res.status(400).json({ msg: "OTP tidak valid atau sudah expired" });
        }

        // Check if OTP is expired
        const now = new Date();
        const otpExpiry = new Date(permintaan.otp_expired_at);
        
        if (now > otpExpiry) {
            return res.status(400).json({ msg: "OTP sudah expired" });
        }

        // Get io instance early
        const io = req.app.get('io');

        // Find and mark OTP messages as read (don't delete, only remove badge)
        const updatedOTPMessages = await Messages.findAll({
            where: {
                to_user_id: req.userId,
                type: 'otp',
                data: {
                    [Op.like]: `%"pengajuan_id":"${id}"%`
                }
            }
        });
        
        // Mark OTP messages as read instead of deleting
        await Messages.update(
            { is_read: true },
            {
                where: {
                    to_user_id: req.userId,
                    type: 'otp',
                    data: {
                        [Op.like]: `%"pengajuan_id":"${id}"%`
                    }
                }
            }
        );

        // Emit WebSocket event to notify frontend that messages are updated (badge removed)
        if (io && updatedOTPMessages.length > 0) {
            updatedOTPMessages.forEach(message => {
                // Emit with both uuid and pengajuan_id for proper filtering
                io.to(`user-${req.userId}`).emit('message-updated', { 
                    uuid: message.uuid,
                    pengajuan_id: id,
                    type: 'otp',
                    is_read: true
                });
                // Also emit to role-based room
                if (req.role) {
                    io.to(req.role).emit('message-updated', { 
                        uuid: message.uuid,
                        pengajuan_id: id,
                        type: 'otp',
                        is_read: true
                    });
                }
            });
            // Emit refresh-messages to ensure UI updates immediately
            io.to(`user-${req.userId}`).emit('refresh-messages');
            if (req.role) {
                io.to(req.role).emit('refresh-messages');
            }
        }

        // Update status to borrowed and set borrowed_at timestamp
        await Pengajuan.update({
            status: 'borrowed',
            borrowed_at: new Date()
        }, {
            where: {
                uuid: id
            }
        });

        // Update car status to In Use
        await Mobils.update(
            { status: 'In Use' },
            { where: { uuid: permintaan.car_id } }
        );

        // Update driver status to inactive when car is borrowed
        if (permintaan.driver_id) {
            await Users.update(
                { status: 'inactive' },
                { where: { uuid: permintaan.driver_id } }
            );
        }

        // Send WebSocket event to update driver status
        if (io && permintaan.driver_id) {
            io.to(`user-${permintaan.driver_id}`).emit('driver-status-updated', {
                userId: permintaan.driver_id,
                status: 'on_trip',
                timestamp: new Date().toISOString()
            });
        }

        // Emit WebSocket event to notify all users that request is updated
        if (io) {
            // Emit to all roles for real-time updates
            const roles = [
                'Human Resource Development', 'Administrator', 'Superadmin', 
                'administrator', 'superadmin', 'Employee', 'Driver', 
                'Cars Coordinator', 'cars coordinator', 'employee', 'driver',
                'human resource development'
            ];
            
            roles.forEach(role => {
                io.to(role).emit('request-updated', { 
                    pengajuan_id: id,
                    status: 'borrowed',
                    timestamp: new Date().toISOString()
                });
            });
            
            // Emit to specific users
            io.to(`user-${req.userId}`).emit('request-updated', { 
                pengajuan_id: id,
                status: 'borrowed',
                timestamp: new Date().toISOString()
            });
            
            if (permintaan.driver_id) {
                io.to(`user-${permintaan.driver_id}`).emit('request-updated', { 
                    pengajuan_id: id,
                    status: 'borrowed',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Emit refresh-notifications to ensure message list is updated
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            if (req.role) {
                io.to(req.role).emit('refresh-notifications');
            }
        }

        res.status(200).json({ 
            msg: "OTP berhasil diverifikasi. Status berubah menjadi Borrowed.",
            permintaan: {
                ...permintaan.dataValues,
                status: 'borrowed',
                borrowed_at: new Date()
            }
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const resendOTP = async (req, res) => {
    try {
        const permintaan = await Pengajuan.findOne({
            where: {
                uuid: req.params.id,
                status: 'approved'
            }
        });

        if (!permintaan) {
            return res.status(404).json({ msg: "Permintaan tidak ditemukan atau status tidak valid" });
        }

        // Generate new OTP and expiry
        const otpCode = generateOTP();
        const otpExpiry = generateOTPExpiry();

        await Pengajuan.update({
            otp_code: otpCode,
            otp_expired_at: otpExpiry
        }, {
            where: {
                uuid: req.params.id
            }
        });

        // Get user and mobil info for notification
        const user = await Users.findByPk(permintaan.user_id);
        const mobil = await Mobils.findByPk(permintaan.car_id);

        // Find and mark old OTP messages as read (don't delete, only remove badge)
        const oldOTPMessages = await Messages.findAll({
            where: {
                type: 'otp',
                to_user_id: permintaan.user_id,
                data: {
                    [Op.like]: `%"pengajuan_id":"${permintaan.uuid}"%`
                }
            }
        });

        // Mark old OTP messages as read instead of deleting
        if (oldOTPMessages.length > 0) {
            await Messages.update(
                { is_read: true },
                {
                    where: {
                        type: 'otp',
                        to_user_id: permintaan.user_id,
                        data: {
                            [Op.like]: `%"pengajuan_id":"${permintaan.uuid}"%`
                        }
                    }
                }
            );
        }

        // Create new OTP message in database
        const otpMessage = await Messages.create({
            type: 'otp',
            from_role: 'Human Resource Development',
            from_user_id: req.userId,
            to_user_id: permintaan.user_id,
            title: 'Kode OTP Peminjaman Mobil',
            content: 'Masukan Kode OTP untuk meminjam mobil',
            data: JSON.stringify({
                pengajuan_id: permintaan.uuid,
                otp_code: otpCode,
                otp_expired_at: otpExpiry,
                mobil: {
                    uuid: mobil?.uuid,
                    nama: mobil?.nama,
                    merk: mobil?.merk,
                    tipe: mobil?.tipe,
                    no_polisi: mobil?.no_polisi
                }
            })
        });

        // Emit WebSocket event for real-time notification
        const io = req.app.get('io');
        if (io) {
            // Emit message-updated event to mark old OTP messages as read (badge removed)
            if (oldOTPMessages.length > 0) {
                oldOTPMessages.forEach(oldMessage => {
                    io.to(`user-${permintaan.user_id}`).emit('message-updated', {
                        uuid: oldMessage.uuid,
                        pengajuan_id: permintaan.uuid,
                        type: 'otp',
                        is_read: true
                    });
                });
                // Emit refresh-messages to ensure UI updates
                io.to(`user-${permintaan.user_id}`).emit('refresh-messages');
            }
            
            // Emit new OTP message with proper format
            io.to(`user-${permintaan.user_id}`).emit('new-message', {
                uuid: otpMessage.uuid,
                type: otpMessage.type,
                title: otpMessage.title,
                content: otpMessage.content,
                from_role: otpMessage.from_role,
                from_user_id: otpMessage.from_user_id,
                to_user_id: otpMessage.to_user_id,
                data: otpMessage.data,
                createdAt: otpMessage.createdAt
            });
            
            // Emit OTP updated event to all relevant roles
            io.to('Human Resource Development').emit('otp-updated', { 
                pengajuan_id: permintaan.uuid,
                otp_code: otpCode,
                otp_expired_at: otpExpiry
            });
            io.to('Administrator').emit('otp-updated', { 
                pengajuan_id: permintaan.uuid,
                otp_code: otpCode,
                otp_expired_at: otpExpiry
            });
            io.to('Superadmin').emit('otp-updated', { 
                pengajuan_id: permintaan.uuid,
                otp_code: otpCode,
                otp_expired_at: otpExpiry
            });
        }

        // Send FCM notification untuk OTP message (untuk saat app closed/background)
        // Pastikan payload sama dengan local notification (heads-up) di messages.dart
        if (permintaan.user_id) {
            try {
                // Build payload untuk navigation ke OTP dialog
                const payload = `target=otp_dialog;pengajuanId=${permintaan.uuid};messageId=${otpMessage.uuid}`;
                console.log(`📱 [FCM] Sending OTP FCM with payload: ${payload}`);
                
                await fcmService.sendNotification(
                    permintaan.user_id,
                    otpMessage.title,
                    otpMessage.content,
                    {
                        payload: payload,
                        type: 'otp',
                        to_role: 'Employee', // Tambahkan to_role untuk filtering
                    }
                );
            } catch (fcmError) {
                console.error('FCM error for OTP message (non-blocking):', fcmError.message);
                // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
            }
        }

        res.status(200).json({ 
            msg: "OTP berhasil dikirim ulang",
            otp_code: otpCode,
            otp_expired_at: otpExpiry
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const returnRequest = async (req, res) => {
    try {
        const { id } = req.params;
        const { reason, returnNotes, checklistItems, barangQuantities, barangNotes, barangDataWithHistory } = req.body;
        const userId = req.userId;
        const userRole = req.role;
        const io = req.app.get('io');

        if (!reason) {
            return res.status(400).json({ msg: "Alasan pengembalian harus diisi" });
        }

        // Get files from multer
        const photos = req.files?.return_photos ? req.files.return_photos.map(file => file.path) : [];
        
        // Compress videos if available
        let videos = [];
        if (req.files?.return_videos && req.files.return_videos.length > 0) {
          const { compressVideo } = await import('../utils/videoCompression.js');
          
          console.log(`🔍 [Return Request] Found ${req.files.return_videos.length} video file(s)`);
          
          // Always try to compress, even if FFmpeg check fails (sometimes check is unreliable)
          console.log('🎬 [Video Compression] Starting compression for return videos...');
          const compressionPromises = req.files.return_videos.map(async (videoFile, index) => {
            try {
              const originalPath = videoFile.path;
              if (!fs.existsSync(originalPath)) {
                console.error(`❌ [Return Video ${index + 1}] Original file not found: ${originalPath}`);
                return originalPath;
              }
              
              const originalSize = fs.statSync(originalPath).size;
              console.log(`📹 [Return Video ${index + 1}] Original: ${(originalSize / 1024 / 1024).toFixed(2)}MB - ${originalPath}`);
              
              // Check compression settings first
              const { getCompressionSettings } = await import('../utils/getCompressionSettings.js');
              const settings = await getCompressionSettings();
              
              // If compression is disabled, use original file
              if (!settings.compress_video) {
                console.log(`ℹ️ [Return Video ${index + 1}] Compression disabled, using original file`);
                return originalPath;
              }
              
              // Skip compression if file is already small enough (< 25MB)
              if (originalSize <= 25 * 1024 * 1024) {
                console.log(`ℹ️ [Return Video ${index + 1}] File is already small enough, skipping compression`);
                return originalPath;
              }
              
              // Create unique output path with timestamp to avoid conflicts
              const timestamp = Date.now();
              const baseName = path.basename(originalPath, path.extname(originalPath));
              const outputPath = path.join(path.dirname(originalPath), `${baseName}_compressed_${timestamp}.mp4`);
              console.log(`📹 [Return Video ${index + 1}] Output path: ${outputPath}`);
              
              // Generate task ID for progress tracking
              const taskId = generateTaskId(userId, 'return', index);
              
              // Progress callback to emit via WebSocket
              const onProgress = (percent, message) => {
                if (io) {
                  io.to(`user-${userId}`).emit('video-compression-progress', {
                    taskId,
                    percent: Math.floor(percent),
                    message,
                    videoIndex: index + 1,
                    totalVideos: req.files.return_videos.length
                  });
                }
              };
              
              // Try to compress with 5 minute timeout (faster than 10 minutes)
              try {
                const result = await compressVideo(originalPath, outputPath, { 
                  timeout: 300000, // 5 minutes
                  onProgress,
                  taskId
                });
                
                if (result.success && fs.existsSync(outputPath)) {
                  const compressedSize = fs.statSync(outputPath).size;
                  
                  // Validate compressed file is not corrupt
                  if (compressedSize < 1024) {
                    console.error(`❌ [Return Video ${index + 1}] Compressed file is too small (${compressedSize} bytes), likely corrupt`);
                    // Delete corrupt file
                    try {
                      if (fs.existsSync(outputPath)) {
                        fs.unlinkSync(outputPath);
                        console.log(`🗑️ [Return Video ${index + 1}] Deleted corrupt compressed file`);
                      }
                    } catch (err) {
                      console.warn(`⚠️ [Return Video ${index + 1}] Could not delete corrupt file: ${err.message}`);
                    }
                    console.warn(`⚠️ [Return Video ${index + 1}] Using original file due to corrupt compression`);
                    return originalPath;
                  }
                  
                  console.log(`✅ [Return Video ${index + 1}] Compression successful!`);
                  console.log(`📊 [Return Video ${index + 1}] Original: ${(result.originalSize / 1024 / 1024).toFixed(2)}MB`);
                  console.log(`📊 [Return Video ${index + 1}] Compressed: ${(result.compressedSize / 1024 / 1024).toFixed(2)}MB`);
                  console.log(`📊 [Return Video ${index + 1}] Ratio: ${result.compressionRatio}%`);
                  
                  // Delete original file AFTER compression is successful and validated
                  try {
                    if (fs.existsSync(originalPath) && originalPath !== outputPath) {
                      fs.unlinkSync(originalPath);
                      console.log(`🗑️ [Return Video ${index + 1}] Deleted original: ${originalPath}`);
                    }
                  } catch (err) {
                    console.warn(`⚠️ [Return Video ${index + 1}] Could not delete original: ${err.message}`);
                  }
                  
                  return outputPath;
                } else {
                  console.warn(`⚠️ [Return Video ${index + 1}] Compression result indicates failure or output file not found`);
                  // Clean up failed output file if it exists
                  try {
                    if (fs.existsSync(outputPath)) {
                      fs.unlinkSync(outputPath);
                      console.log(`🗑️ [Return Video ${index + 1}] Cleaned up failed compression output`);
                    }
                  } catch (err) {
                    // Ignore cleanup errors
                  }
                  console.warn(`⚠️ [Return Video ${index + 1}] Using original file: ${originalPath}`);
                  return originalPath;
                }
              } catch (compressionError) {
                console.error(`❌ [Return Video ${index + 1}] Compression error:`, compressionError.message);
                console.error(`❌ [Return Video ${index + 1}] Error stack:`, compressionError.stack);
                // Clean up failed output file if it exists
                try {
                  if (fs.existsSync(outputPath)) {
                    fs.unlinkSync(outputPath);
                    console.log(`🗑️ [Return Video ${index + 1}] Cleaned up failed compression output`);
                  }
                } catch (err) {
                  // Ignore cleanup errors
                }
                console.warn(`⚠️ [Return Video ${index + 1}] Using original file due to compression error`);
                return originalPath;
              }
            } catch (error) {
              console.error(`❌ [Return Video ${index + 1}] Unexpected error:`, error.message);
              console.error(`❌ [Return Video ${index + 1}] Error stack:`, error.stack);
              // Fallback: use original file
              return videoFile.path;
            }
          });
          
          videos = await Promise.all(compressionPromises);
          console.log(`✅ [Return Request] Final video count: ${videos.length}`);
          videos.forEach((videoPath, index) => {
            if (fs.existsSync(videoPath)) {
              const size = fs.statSync(videoPath).size;
              console.log(`📹 [Return Video ${index + 1} Final] Path: ${videoPath}, Size: ${(size / 1024 / 1024).toFixed(2)}MB`);
            } else {
              console.warn(`⚠️ [Return Video ${index + 1} Final] File not found: ${videoPath}`);
            }
          });
        }

        // Validate: minimal 1 foto dan 1 video
        if (photos.length === 0) {
            return res.status(400).json({ msg: "Minimal 1 foto kondisi mobil harus diupload" });
        }
        if (videos.length === 0) {
            return res.status(400).json({ msg: "Minimal 1 video kondisi mobil harus diupload" });
        }

        const pengajuan = await Pengajuan.findByPk(id, {
            include: [
                {
                    model: Users,
                    as: 'user',
                    attributes: ['uuid', 'name', 'email'],
                    include: [{
                        model: Roles,
                        as: 'Role',
                        attributes: ['name']
                    }]
                },
                {
                    model: Users,
                    as: 'driver',
                    attributes: ['uuid', 'name', 'email'],
                    include: [{
                        model: Roles,
                        as: 'Role',
                        attributes: ['name']
                    }]
                },
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'no_polisi', 'tipe']
                }
            ]
        });

        if (!pengajuan) {
            return res.status(404).json({ msg: "Pengajuan tidak ditemukan" });
        }

        if (pengajuan.status !== 'borrowed') {
            return res.status(400).json({ msg: "Hanya pengajuan dengan status borrowed yang bisa dikembalikan" });
        }

        const isEmployee = pengajuan.user_id === userId;
        const isDriver = pengajuan.driver_id === userId;

        if (!isEmployee && !isDriver) {
            return res.status(403).json({ msg: "Anda tidak memiliki izin untuk mengembalikan pengajuan ini" });
        }

        const currentTime = new Date();
        const returnTime = new Date(pengajuan.returned_at_plan);
        const isLate = currentTime > returnTime;

        // Parse checklist items and barang data if provided
        let parsedChecklist = {};
        let parsedBarangQuantities = {};
        let parsedBarangNotes = {};
        let parsedBarangDataWithHistory = [];

        if (checklistItems) {
            try {
                parsedChecklist = typeof checklistItems === 'string' ? JSON.parse(checklistItems) : checklistItems;
            } catch (e) {
                parsedChecklist = {};
            }
        }

        if (barangQuantities) {
            try {
                parsedBarangQuantities = typeof barangQuantities === 'string' ? JSON.parse(barangQuantities) : barangQuantities;
            } catch (e) {
                parsedBarangQuantities = {};
            }
        }

        if (barangNotes) {
            try {
                parsedBarangNotes = typeof barangNotes === 'string' ? JSON.parse(barangNotes) : barangNotes;
            } catch (e) {
                parsedBarangNotes = {};
            }
        }

        if (barangDataWithHistory) {
            try {
                parsedBarangDataWithHistory = typeof barangDataWithHistory === 'string' ? JSON.parse(barangDataWithHistory) : barangDataWithHistory;
            } catch (e) {
                parsedBarangDataWithHistory = [];
            }
        }

        // Create return_data JSON
        const returnDataJson = {
            photos,
            videos,
            reason,
            returnNotes: returnNotes || '',
            returned_at: currentTime.toISOString(),
            returned_by: userId,
            returned_by_role: isEmployee ? 'Employee' : 'Driver',
            checklist_items: parsedChecklist,
            barangQuantities: parsedBarangQuantities,
            barangNotes: parsedBarangNotes,
            barangDataWithHistory: parsedBarangDataWithHistory,
            return_status: 'pending',
            reviewed_by: null,
            reviewed_at: null,
            rejection_reason: null
        };

        // Update pengajuan with return_data (JSON) and keep return_photo for backward compatibility
        const returnData = {
            return_reason: reason,
            return_photo: photos.length > 0 ? photos[0] : null, // Keep for backward compatibility
            return_data: JSON.stringify(returnDataJson),
            return_requested_at: currentTime,
            return_requested_by: userId,
            is_late_return: isLate,
            status: 'return_pending'
        };

        await pengajuan.update(returnData);
        

        const requester = isEmployee ? pengajuan.user : pengajuan.driver;
        const requesterName = requester.name;
        const requesterRole = requester.Role?.name || (isEmployee ? 'Employee' : 'Driver');
        const mobilInfo = `${pengajuan.mobil.merk} - ${pengajuan.mobil.no_polisi}`;
        const mobilModel = pengajuan.mobil.tipe || pengajuan.mobil.nama || '';
        const mobilPlat = pengajuan.mobil.no_polisi || '';

        // Format notifikasi sesuai permintaan
        const notificationMessage = isLate 
            ? `${requesterRole}: ${requesterName} telah mengembalikan mobil ${mobilInfo} dengan keterlambatan\n\nAlasan: ${reason}\n\n${mobilModel} (${mobilPlat})`
            : `${requesterRole}: ${requesterName} telah mengembalikan mobil ${mobilInfo}\n\nAlasan: ${reason}\n\n${mobilModel} (${mobilPlat})`;

        // Note: Tidak perlu menghapus notifikasi lama saat membuat return request baru
        // Biarkan coordinator melihat semua return request yang pending

        // Find Cars Coordinator role
        const coordinatorRole = await Roles.findOne({
            where: { name: 'Cars Coordinator' }
        });

        if (coordinatorRole) {
            
            // Find all users with Cars Coordinator role
            const coordinators = await Users.findAll({
                where: {
                    roleId: coordinatorRole.uuid
                },
                attributes: ['uuid', 'name', 'email']
            });


            // Create notification in database for Cars Coordinator
            if (coordinators.length > 0) {
                const notifications = [];
                for (const coordinator of coordinators) {
                    const notification = await Notifications.create({
                        to_user_id: coordinator.uuid,
                        to_role: 'Cars Coordinator',
                        title: 'Pengembalian Mobil',
                        content: notificationMessage,
                        type: 'return_request',
                        data: JSON.stringify({ 
                            related_id: id,
                            user: {
                                uuid: pengajuan.user?.uuid,
                                name: pengajuan.user?.name,
                                nip: pengajuan.user?.nip
                            },
                            mobil: {
                                uuid: pengajuan.mobil?.uuid,
                                nama: pengajuan.mobil?.nama,
                                merk: pengajuan.mobil?.merk,
                                no_polisi: pengajuan.mobil?.no_polisi
                            }
                        }),
                        is_read: false
                    });
                    notifications.push(notification);

                    // Send FCM notification untuk coordinator (untuk saat app closed/background)
                    try {
                        if (coordinator.uuid && id) {
                            // Build payload untuk navigation ke return_pending_detail untuk coordinator
                            const payload = `target=return_pending_detail;id=${id};notificationId=${notification.uuid}`;
                            console.log(`📱 [FCM] Sending return_request FCM to coordinator ${coordinator.uuid} with payload: ${payload}`);
                            
                            await fcmService.sendNotification(
                                coordinator.uuid,
                                notification.title,
                                notification.content,
                                {
                                    payload: payload,
                                    type: 'return_request',
                                    to_role: 'Cars Coordinator', // Tambahkan to_role untuk filtering
                                }
                            );
                        }
                    } catch (fcmError) {
                        console.error('FCM error for return_request notification (non-blocking):', fcmError.message);
                        // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
                    }

                    if (io) {
                        io.to(`user-${coordinator.uuid}`).emit('new-notification', {
                            uuid: notification.uuid,
                            title: notification.title,
                            content: notification.content,
                            type: notification.type,
                            data: notification.data,
                            is_read: notification.is_read,
                            createdAt: notification.createdAt,
                            to_user_id: notification.to_user_id,
                            to_role: notification.to_role
                        });
                    }
                }

                if (io) {
                    notifications.forEach(notification => {
                        io.to('Cars Coordinator').emit('new-notification', {
                            uuid: notification.uuid,
                            title: notification.title,
                            content: notification.content,
                            type: notification.type,
                            data: notification.data,
                            is_read: notification.is_read,
                            createdAt: notification.createdAt,
                            to_user_id: notification.to_user_id,
                            to_role: notification.to_role
                        });
                    });
                }
            }
        } else {
        }

        // Update pending count for Cars Coordinators and emit real-time updates
        if (io && coordinatorRole) {
            const pendingCount = await Pengajuan.count({
                where: { status: 'return_pending' }
            });
            
            const allCoordinators = await Users.findAll({
                where: {
                    roleId: coordinatorRole.uuid
                },
                attributes: ['uuid', 'name']
            });
            
            for (const coordinator of allCoordinators) {
                io.to(`user-${coordinator.uuid}`).emit('pendingRequestUpdate', { count: pendingCount });
            }
            
            // Note: No need to send return-request event to the requester (employee/driver)
            // They already know they made the return request
            
            // Note: Tidak perlu mengirim event return-request karena sudah ada event new-notification
            // Event new-notification sudah cukup untuk notifikasi real-time
            
            // Send real-time status update to employee (yang mengajukan peminjaman)
            if (pengajuan.user_id) {
                io.to(`user-${pengajuan.user_id}`).emit('request-updated', { 
                    pengajuan_id: id,
                    status: 'return_pending',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Send real-time status update to driver (yang melakukan return)
            if (pengajuan.driver_id) {
                io.to(`user-${pengajuan.driver_id}`).emit('request-updated', { 
                    pengajuan_id: id,
                    status: 'return_pending',
                    timestamp: new Date().toISOString()
                });
            }
            
            // Send real-time status update to HRD
            io.to('Human Resource Development').emit('request-updated', { 
                pengajuan_id: id,
                status: 'return_pending',
                timestamp: new Date().toISOString()
            });
        }

        res.status(200).json({ 
            msg: "Permintaan pengembalian berhasil dikirim ke Koordinator Mobil",
            is_late: isLate
        });

    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

export const approveReturn = async (req, res) => {
    try {
        const { id } = req.params;
        const userId = req.userId;
        
        // Get io instance once at the beginning
        const io = req.app.get('io');

        if (!id) {
            return res.status(400).json({ msg: "ID pengajuan tidak ditemukan" });
        }

        const pengajuan = await Pengajuan.findByPk(id, {
            include: [
                {
                    model: Users,
                    as: 'user',
                    attributes: ['uuid', 'name', 'email']
                },
                {
                    model: Users,
                    as: 'driver',
                    attributes: ['uuid', 'name', 'email']
                },
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'no_polisi']
                }
            ]
        });

        if (!pengajuan) {
            return res.status(404).json({ msg: "Pengajuan tidak ditemukan" });
        }

        if (pengajuan.status !== 'return_pending') {
            return res.status(400).json({ msg: "Hanya pengajuan dengan status return_pending yang bisa disetujui" });
        }

        // Update return_data status if exists
        let returnData = null;
        if (pengajuan.return_data) {
            try {
                returnData = JSON.parse(pengajuan.return_data);
                returnData.return_status = 'approved';
                returnData.reviewed_by = userId;
                returnData.reviewed_at = new Date().toISOString();
            } catch (e) {
                // If parsing fails, continue without updating return_data
            }
        }

        const updateData = {
            status: 'returned',
            returned_at: new Date(),
            approved_by: userId
        };

        if (returnData) {
            updateData.return_data = JSON.stringify(returnData);
        }

        await pengajuan.update(updateData);
        
        if (pengajuan.mobil && pengajuan.mobil.barang) {
            try {
                let mobilBarangFromDB = [];
                if (typeof pengajuan.mobil.barang === 'string') {
                    mobilBarangFromDB = JSON.parse(pengajuan.mobil.barang);
                } else if (Array.isArray(pengajuan.mobil.barang)) {
                    mobilBarangFromDB = pengajuan.mobil.barang;
                }
                
                if (Array.isArray(mobilBarangFromDB) && mobilBarangFromDB.length > 0) {
                    const updatedBarangData = mobilBarangFromDB.map((item, index) => {
                        const itemNama = typeof item === 'string' ? item : (item?.nama || "");
                        const itemJumlah = typeof item === 'string' ? "" : (item?.jumlah || "");
                        let finalJumlah = itemJumlah;
                        
                        if (returnData && Array.isArray(returnData.barangDataWithHistory) && returnData.barangDataWithHistory.length > index) {
                            const rItem = returnData.barangDataWithHistory[index];
                            if (rItem && rItem.nama === itemNama) {
                                if (rItem.isChecked) {
                                    finalJumlah = rItem.originalJumlah || itemJumlah;
                                } else {
                                    finalJumlah = rItem.editedJumlah !== undefined ? rItem.editedJumlah : itemJumlah;
                                }
                            }
                        } else if (returnData && returnData.checklist_items && returnData.barangQuantities) {
                            const isChecked = returnData.checklist_items[index] || false;
                            const editedQuantity = returnData.barangQuantities[index];
                            if (isChecked) {
                                finalJumlah = itemJumlah;
                            } else if (editedQuantity !== undefined && editedQuantity !== null && editedQuantity !== '') {
                                finalJumlah = editedQuantity;
                            }
                        }
                        
                        return {
                            nama: itemNama,
                            jumlah: finalJumlah || ""
                        };
                    });
                    
                    const targetMobilUuid = pengajuan.mobil?.uuid || pengajuan.car_id;
                    if (targetMobilUuid) {
                        await Mobils.update(
                            { barang: updatedBarangData },
                            { where: { uuid: targetMobilUuid } }
                        );
                    }
                }
            } catch (error) {
            }
        }

        // Update car status to Available
        await Mobils.update(
            { status: 'Available' },
            { where: { uuid: pengajuan.car_id } }
        );

        // Update driver status back to active when car is returned
        if (pengajuan.driver_id) {
            await Users.update(
                { status: 'active' },
                { where: { uuid: pengajuan.driver_id } }
            );

            // Send WebSocket event to update driver status
            if (io) {
                io.to(`user-${pengajuan.driver_id}`).emit('driver-status-updated', {
                    userId: pengajuan.driver_id,
                    status: 'available',
                    timestamp: new Date().toISOString()
                });
            }
        }

        const requesterName = pengajuan.user.name;
        const mobilInfo = `${pengajuan.mobil.merk} - ${pengajuan.mobil.no_polisi}`;

        // Create notification for employee (yang mengajukan peminjaman)
        const employeeNotification = await Notifications.create({
            type: 'return_approved',
            from_role: req.role,
            from_user_id: req.userId,
            to_user_id: pengajuan.user_id,
            title: 'Pengembalian Mobil Disetujui',
            content: `Pengembalian mobil ${mobilInfo} yang Anda pinjam telah disetujui oleh Koordinator Mobil. Perjalanan Anda telah selesai.`,
            data: JSON.stringify({
                pengajuan_id: id,
                pengajuan_uuid: id, // Add this for navigation
                mobil: {
                    uuid: pengajuan.mobil?.uuid,
                    nama: pengajuan.mobil?.nama,
                    merk: pengajuan.mobil?.merk,
                    no_polisi: pengajuan.mobil?.no_polisi
                }
            }),
            is_read: false
        });

        // Send WebSocket notification to Employee (using saved notification from database)
        if (io) {
            // Parse notification data for WebSocket payload
            let notificationData = {};
            try {
                notificationData = typeof employeeNotification.data === 'string' 
                    ? JSON.parse(employeeNotification.data) 
                    : employeeNotification.data;
            } catch (e) {
                console.warn('Error parsing employee notification data:', e);
                notificationData = {};
            }
            
            const notificationPayload = {
                uuid: employeeNotification.uuid,
                type: 'return_approved',
                title: employeeNotification.title,
                content: employeeNotification.content,
                from_role: employeeNotification.from_role,
                to_role: 'Employee',
                from_user_id: employeeNotification.from_user_id,
                to_user_id: pengajuan.user_id,
                data: notificationData,
                createdAt: employeeNotification.createdAt,
                is_read: employeeNotification.is_read || false
            };
            
            // Emit new-notification event to specific user
            console.log(`📢 [approveReturn] Emitting new-notification to user-${pengajuan.user_id} for return_approved`);
            io.to(`user-${pengajuan.user_id}`).emit('new-notification', notificationPayload);
            
            // Also emit to role-based room for Employee (try both capitalized and lowercase)
            console.log(`📢 [approveReturn] Emitting new-notification to Employee room for return_approved`);
            io.to('Employee').emit('new-notification', notificationPayload);
            io.to('employee').emit('new-notification', notificationPayload);
            
            // Emit return-approved event for backward compatibility
            io.to(`user-${pengajuan.user_id}`).emit('return-approved', {
                pengajuan_id: id,
                status: 'returned',
                timestamp: new Date().toISOString()
            });
            io.to('Employee').emit('return-approved', {
                pengajuan_id: id,
                status: 'returned',
                timestamp: new Date().toISOString()
            });
            io.to('employee').emit('return-approved', {
                pengajuan_id: id,
                status: 'returned',
                timestamp: new Date().toISOString()
            });
            
            // Emit refresh-notifications to ensure real-time updates
            io.to(`user-${pengajuan.user_id}`).emit('refresh-notifications');
            io.to('Employee').emit('refresh-notifications');
            io.to('employee').emit('refresh-notifications');
            
            // Send real-time status update to employee
            io.to(`user-${pengajuan.user_id}`).emit('request-updated', { 
                pengajuan_id: id,
                status: 'returned',
                timestamp: new Date().toISOString()
            });
        }

        // Send email notification to employee
        try {
            const employeeUser = await Users.findOne({
                where: { uuid: pengajuan.user_id },
                attributes: ['email', 'name']
            });
            if (employeeUser && employeeUser.email) {
                const carInfo = mobilInfo || 'Tidak ada informasi';
                const approverUser = await Users.findOne({
                    where: { uuid: req.userId },
                    attributes: ['name']
                });
                await emailService.sendReturnApprovedEmail(
                    employeeUser.email,
                    employeeUser.name || 'Pengguna',
                    {
                        carInfo: carInfo,
                        returnDate: new Date().toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric'
                        }),
                        approverName: approverUser?.name || 'Koordinator Mobil'
                    }
                );
            }
        } catch (emailError) {
            console.error('[approveReturn] Error sending email to employee:', emailError);
        }

        // Delete old return_request notifications for Cars Coordinators
        
        // First, find all return_request notifications for this pengajuan
        const notificationsToDelete = await Notifications.findAll({
            where: {
                type: 'return_request',
                [Op.or]: [
                    {
                        data: {
                            [Op.like]: `%"related_id":"${id}"%`
                        }
                    },
                    {
                        data: {
                            [Op.like]: `%"pengajuan_id":"${id}"%`
                        }
                    }
                ]
            }
        });
        
        notificationsToDelete.forEach(n => {
            const parsedData = typeof n.data === 'string' ? JSON.parse(n.data) : n.data;
        });
        
        // Mark as read by UUID to ensure exact match (don't delete, only remove badge)
        let updatedByUuid = 0;
        if (notificationsToDelete.length > 0) {
            updatedByUuid = await Notifications.update(
                { is_read: true },
                {
                    where: {
                        uuid: {
                            [Op.in]: notificationsToDelete.map(n => n.uuid)
                        }
                    }
                }
            );
        }
        
        
        // Send WebSocket events to update notifications in UI (mark as read, but don't remove)
        if (io && notificationsToDelete.length > 0) {
            notificationsToDelete.forEach(notification => {
                const updatePayload = {
                    uuid: notification.uuid,
                    type: 'return_request',
                    pengajuan_id: id,
                    is_read: true
                };
                
                // Send to the specific user who had the notification
                if (notification.to_user_id) {
                    io.to(`user-${notification.to_user_id}`).emit('notification-updated', updatePayload);
                    io.to(`user-${notification.to_user_id}`).emit('refresh-notifications');
                }
                
                // Also send to role-based users (Cars Coordinator)
                if (notification.to_role === 'Cars Coordinator') {
                    io.to('Cars Coordinator').emit('notification-updated', updatePayload);
                    io.to('Cars Coordinator').emit('refresh-notifications');
                }
            });
        }
        
        // Also try pattern-based update as backup (don't delete, only mark as read)
        const updatedByPattern1 = await Notifications.update(
            { is_read: true },
            {
                where: {
                    type: 'return_request',
                    data: {
                        [Op.like]: `%"related_id":"${id}"%`
                    }
                }
            }
        );
        
        const deletedByPattern2 = await Notifications.destroy({
            where: {
                type: 'return_request',
                data: {
                    [Op.like]: `%"pengajuan_id":"${id}"%`
                }
            }
        });
        
        
        // Try direct deletion by specific UUIDs found in the log
        const specificUuids = ['46b01150-6a0f-4456-b38c-56d4a75f68c3', '65b83423-0055-4053-97a1-e1baf90b64ae']; // From the logs
        const deletedSpecific = await Notifications.destroy({
            where: {
                uuid: {
                    [Op.in]: specificUuids
                }
            }
        });
        
        
        // SIMPLE: Mark all return_request notifications as read for this user/role (don't delete, only remove badge)
        const simpleUpdated = await Notifications.update(
            { is_read: true },
            {
                where: {
                    type: 'return_request',
                    [Op.or]: [
                        { to_user_id: req.userId },
                        { to_role: 'Cars Coordinator' }
                    ]
                }
            }
        );
        
        // Emit WebSocket events for updated notifications
        if (io) {
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            io.to('Cars Coordinator').emit('refresh-notifications');
        }
        
        
        // FIXED: Mark old return_approved messages as read (don't delete, only remove badge)
        const updatedMessages = await Messages.update(
            { is_read: true },
            {
                where: {
                    type: 'return_approved',
                    [Op.or]: [
                        { to_user_id: pengajuan.driver_id },
                        { to_user_id: pengajuan.user_id }
                    ]
                }
            }
        );
        
        // Emit WebSocket events for updated messages
        if (io) {
            if (pengajuan.driver_id) {
                io.to(`user-${pengajuan.driver_id}`).emit('refresh-messages');
            }
            if (pengajuan.user_id) {
                io.to(`user-${pengajuan.user_id}`).emit('refresh-messages');
            }
        }
        
        
        // Final verification
        const finalRemaining = await Notifications.findAll({
            where: {
                type: 'return_request',
                [Op.or]: [
                    {
                        data: {
                            [Op.like]: `%"related_id":"${id}"%`
                        }
                    },
                    {
                        data: {
                            [Op.like]: `%"pengajuan_id":"${id}"%`
                        }
                    }
                ]
            }
        });
        
        if (finalRemaining.length > 0) {
            finalRemaining.forEach(n => {
                const parsedData = typeof n.data === 'string' ? JSON.parse(n.data) : n.data;
            });
        } else {
        }

        // Note: Employee notification already sent above (line 1958-1983)
        // No need to send duplicate notification

        // Force refresh notifications for all Cars Coordinators
        const coordinatorRole = await Roles.findOne({
            where: { name: 'Cars Coordinator' }
        });
        
        const coordinatorUsers = await Users.findAll({
            where: {
                roleId: coordinatorRole?.uuid
            },
            attributes: ['uuid', 'name']
        });
        
        // Send refresh signal to each coordinator
        coordinatorUsers.forEach(user => {
            io.to(`user-${user.uuid}`).emit('refresh-notifications');
        });

        // Notify Cars Coordinators to remove old return_request notification
        
        // Check room sizes before sending
        const carsCoordRoomSize = io.sockets.adapter.rooms.get('Cars Coordinator')?.size || 0;
        const carsCoordLowerRoomSize = io.sockets.adapter.rooms.get('cars coordinator')?.size || 0;
        
        // Send remove notification event to Cars Coordinators - use pengajuan_id-based
        if (io) {
            
            // Send to role-based rooms
            io.to('Cars Coordinator').emit('notification-deleted', { 
                pengajuan_id: id,
                type: 'return_request'
            });
            io.to('cars coordinator').emit('notification-deleted', { 
                pengajuan_id: id,
                type: 'return_request'
            });
            
            // Send to specific coordinator users
            coordinatorUsers.forEach(user => {
                io.to(`user-${user.uuid}`).emit('notification-deleted', { 
                    pengajuan_id: id,
                    type: 'return_request'
                });
            });
            
        }
        
        
        // Mark old return_approved notifications as read (don't delete, only remove badge)
        await Notifications.update(
            { is_read: true },
            {
                where: {
                    type: 'return_approved',
                    data: {
                        [Op.like]: `%"related_id":"${id}"%`
                    }
                }
            }
        );

        // Create notification for driver (yang melakukan return)
        if (pengajuan.driver_id) {
            const driverNotification = await Notifications.create({
                type: 'return_approved',
                from_role: req.role,
                from_user_id: req.userId,
                to_user_id: pengajuan.driver_id,
                is_read: false, // Explicitly set as unread for new notification
                title: 'Pengembalian Mobil Disetujui',
                content: `Pengembalian mobil ${mobilInfo} yang Anda kembalikan telah disetujui oleh Koordinator Mobil. Status Anda telah diubah menjadi Available.`,
                data: JSON.stringify({
                    pengajuan_id: id,
                    pengajuan_uuid: id,
                    mobil: {
                        uuid: pengajuan.mobil?.uuid,
                        nama: pengajuan.mobil?.nama,
                        merk: pengajuan.mobil?.merk,
                        no_polisi: pengajuan.mobil?.no_polisi
                    }
                })
            });

            // Send WebSocket notification to Driver (using saved notification from database)
            if (io) {
                // Parse notification data for WebSocket payload
                let notificationData = {};
                try {
                    notificationData = typeof driverNotification.data === 'string' 
                        ? JSON.parse(driverNotification.data) 
                        : driverNotification.data;
                } catch (e) {
                    console.warn('Error parsing driver notification data:', e);
                    notificationData = {};
                }
                
                const notificationPayload = {
                    uuid: driverNotification.uuid,
                    type: 'return_approved',
                    title: driverNotification.title,
                    content: driverNotification.content,
                    from_role: driverNotification.from_role,
                    to_role: 'Driver',
                    from_user_id: driverNotification.from_user_id,
                    to_user_id: pengajuan.driver_id,
                    data: notificationData,
                    createdAt: driverNotification.createdAt,
                    is_read: driverNotification.is_read || false
                };
                
                // Emit new-notification event to specific user
                console.log(`📢 [approveReturn] Emitting new-notification to user-${pengajuan.driver_id} for return_approved (driver)`);
                io.to(`user-${pengajuan.driver_id}`).emit('new-notification', notificationPayload);
                
                // Also emit to role-based room for Driver (try both capitalized and lowercase)
                console.log(`📢 [approveReturn] Emitting new-notification to Driver room for return_approved`);
                io.to('Driver').emit('new-notification', notificationPayload);
                io.to('driver').emit('new-notification', notificationPayload);
                
                // Emit return-approved event for backward compatibility
                io.to(`user-${pengajuan.driver_id}`).emit('return-approved', {
                    pengajuan_id: id,
                    status: 'returned',
                    timestamp: new Date().toISOString()
                });
                io.to('Driver').emit('return-approved', {
                    pengajuan_id: id,
                    status: 'returned',
                    timestamp: new Date().toISOString()
                });
                io.to('driver').emit('return-approved', {
                    pengajuan_id: id,
                    status: 'returned',
                    timestamp: new Date().toISOString()
                });
                
                // Emit refresh-notifications to ensure real-time updates
                io.to(`user-${pengajuan.driver_id}`).emit('refresh-notifications');
                io.to('Driver').emit('refresh-notifications');
                io.to('driver').emit('refresh-notifications');
                
                // Send real-time status update to driver
                io.to(`user-${pengajuan.driver_id}`).emit('request-updated', { 
                    pengajuan_id: id,
                    status: 'returned',
                    timestamp: new Date().toISOString()
                });
            }

            // Send email notification to driver
            try {
                const driverUser = await Users.findOne({
                    where: { uuid: pengajuan.driver_id },
                    attributes: ['email', 'name']
                });
                if (driverUser && driverUser.email) {
                    const carInfo = mobilInfo || 'Tidak ada informasi';
                    const approverUser = await Users.findOne({
                        where: { uuid: req.userId },
                        attributes: ['name']
                    });
                    await emailService.sendReturnApprovedEmail(
                        driverUser.email,
                        driverUser.name || 'Pengguna',
                        {
                            carInfo: carInfo,
                            returnDate: new Date().toLocaleDateString('id-ID', {
                                day: 'numeric',
                                month: 'long',
                                year: 'numeric'
                            }),
                            approverName: approverUser?.name || 'Koordinator Mobil'
                        }
                    );
                }
            } catch (emailError) {
                console.error('[approveReturn] Error sending email to driver:', emailError);
            }
        }

        // Send real-time status update to HRD
        if (io) {
            io.to('Human Resource Development').emit('request-updated', { 
                pengajuan_id: id,
                status: 'returned',
                timestamp: new Date().toISOString()
            });
        }

        res.status(200).json({ 
            msg: "Pengembalian berhasil disetujui",
            notification_sent: true,
            employee_notified: true
        });

    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Simple endpoint to mark notifications as read (no longer delete - all notifications are kept as history)
export const simpleDeleteNotifications = async (req, res) => {
    try {
        
        // Mark all return_request notifications as read for Cars Coordinator (don't delete, only remove badge)
        const updated = await Notifications.update(
            { is_read: true },
            {
                where: {
                    type: 'return_request',
                    [Op.or]: [
                        { to_user_id: req.userId },
                        { to_role: 'Cars Coordinator' }
                    ]
                }
            }
        );
        
        // Emit WebSocket events
        const io = req.app.get('io');
        if (io) {
            io.to(`user-${req.userId}`).emit('refresh-notifications');
            io.to('Cars Coordinator').emit('refresh-notifications');
        }
        
        res.status(200).json({ 
            msg: "Notifications marked as read",
            updated: updated
        });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Cleanup function to manually delete stuck notifications
export const cleanupNotifications = async (req, res) => {
    try {
        
        // Find all return_request notifications
        const allReturnRequestNotifications = await Notifications.findAll({
            where: {
                type: 'return_request'
            }
        });
        
        
        // Check which ones are for completed returns
        const completedReturns = await Pengajuan.findAll({
            where: {
                status: 'returned'
            },
            attributes: ['uuid']
        });
        
        const completedReturnIds = completedReturns.map(p => p.uuid);
        
        // Find notifications that should be deleted
        const notificationsToCleanup = allReturnRequestNotifications.filter(notif => {
            try {
                const data = typeof notif.data === 'string' ? JSON.parse(notif.data) : notif.data;
                const relatedId = data.related_id;
                return completedReturnIds.includes(relatedId);
            } catch (e) {
                return false;
            }
        });
        
        
        if (notificationsToCleanup.length > 0) {
            const deletedCount = await Notifications.destroy({
                where: {
                    uuid: {
                        [Op.in]: notificationsToCleanup.map(n => n.uuid)
                    }
                }
            });
            
        }
        
        res.status(200).json({ 
            msg: "Cleanup completed",
            found: allReturnRequestNotifications.length,
            cleaned: notificationsToCleanup.length
        });
        
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// Verify pengajuan by UUID (public endpoint, no auth required)
export const verifyPengajuan = async (req, res) => {
    try {
        const { id } = req.params;
        
        // Find pengajuan by UUID
        const pengajuan = await Pengajuan.findOne({
            where: { uuid: id },
            include: [
                {
                    model: Mobils,
                    as: 'mobil',
                    attributes: ['uuid', 'nama', 'merk', 'tipe', 'no_polisi', 'tahun', 'warna']
                },
                {
                    model: Users,
                    as: 'user',
                    attributes: ['uuid', 'name', 'nip', 'email']
                },
                {
                    model: Users,
                    as: 'driver',
                    attributes: ['uuid', 'name', 'nip'],
                    required: false
                }
            ]
        });

        if (!pengajuan) {
            return res.status(404).json({
                success: false,
                msg: 'Pengajuan tidak ditemukan'
            });
        }

        // Parse passengers if exists
        if (pengajuan.passengers) {
            pengajuan.passengers = typeof pengajuan.passengers === 'string' 
                ? JSON.parse(pengajuan.passengers) 
                : pengajuan.passengers;
        }

        res.status(200).json({
            success: true,
            data: {
                uuid: pengajuan.uuid,
                status: pengajuan.status,
                destination: pengajuan.destination,
                purpose: pengajuan.purpose,
                borrowed_at_plan: pengajuan.borrowed_at_plan,
                returned_at_plan: pengajuan.returned_at_plan,
                borrowed_at: pengajuan.borrowed_at,
                returned_at: pengajuan.returned_at,
                created_at: pengajuan.createdAt,
                mobil: pengajuan.mobil,
                user: pengajuan.user,
                driver: pengajuan.driver,
                passengers: pengajuan.passengers || []
            }
        });
    } catch (error) {
        console.error('[verifyPengajuan] Error:', error);
        res.status(500).json({
            success: false,
            msg: error.message || 'Terjadi kesalahan saat memverifikasi pengajuan'
        });
    }
};
