import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { Op, Sequelize } from 'sequelize';
import Pengajuan from '../models/PengajuanModel.js';
import Mobils from '../models/MobilModels.js';
import UserModel from '../models/UserModel.js';
import RoleModel from '../models/RoleModel.js';
import Notifications from '../models/NotificationModel.js';
import Messages from '../models/MessageModel.js';
import { compressVideo, checkFFmpegAvailable } from '../utils/videoCompression.js';
import { generateTaskId } from '../utils/progressTracker.js';
import * as fcmService from '../services/fcmService.js';
import * as emailService from '../services/emailService.js';

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = 'uploads/inspections';
    if (!fs.existsSync(uploadDir)) {
      fs.mkdirSync(uploadDir, { recursive: true });
    }
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    
    // Get extension from originalname, or determine from mimetype
    let extension = path.extname(file.originalname).toLowerCase();
    
    // If no extension found, determine from mimetype
    if (!extension || extension === '') {
      if (file.mimetype.startsWith('image/')) {
        // Determine image extension from mimetype
        if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/jpg') {
          extension = '.jpg';
        } else if (file.mimetype === 'image/png') {
          extension = '.png';
        } else if (file.mimetype === 'image/gif') {
          extension = '.gif';
        } else if (file.mimetype === 'image/webp') {
          extension = '.webp';
        } else {
          // Default to jpg for images
          extension = '.jpg';
        }
      } else if (file.mimetype.startsWith('video/')) {
        // Determine video extension from mimetype
        if (file.mimetype === 'video/mp4') {
          extension = '.mp4';
        } else if (file.mimetype === 'video/quicktime') {
          extension = '.mov';
        } else if (file.mimetype === 'video/x-msvideo') {
          extension = '.avi';
        } else {
          // Default to mp4 for videos
          extension = '.mp4';
        }
      } else {
        // Default extension if unknown
        extension = '';
      }
    }
    
    cb(null, file.fieldname + '-' + uniqueSuffix + extension);
  }
});

const upload = multer({ 
  storage: storage,
  limits: {
    fileSize: 500 * 1024 * 1024 // 500MB limit (untuk video, akan dikompresi menjadi max 25MB jika kompresi diaktifkan)
  },
  fileFilter: (req, file, cb) => {
    if (file.fieldname === 'photos') {
      if (file.mimetype.startsWith('image/')) {
        cb(null, true);
      } else {
        cb(new Error('Only image files are allowed for photos'), false);
      }
    } else if (file.fieldname === 'videos') {
      if (file.mimetype.startsWith('video/')) {
        cb(null, true);
      } else {
        cb(new Error('Only video files are allowed for videos'), false);
      }
    } else {
      cb(new Error('Invalid field name'), false);
    }
  }
});

export const uploadInspectionFiles = upload.fields([
  { name: 'photos', maxCount: 10 },
  { name: 'videos', maxCount: 5 }
]);

export const submitInspection = async (req, res) => {
  try {
    const io = req.app.get('io');
    
    const { tripId, checkedItems, mobilBarang, inspectionNotes, driverId, barangQuantities, barangNotes, barangDataWithHistory } = req.body;
    
    if (!tripId || !driverId) {
      return res.status(400).json({
        success: false,
        message: 'Trip ID dan Driver ID diperlukan'
      });
    }

    // Find the trip
    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: UserModel, as: 'user' },
        { model: Mobils, as: 'mobil' },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id' }
      ]
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Perjalanan tidak ditemukan'
      });
    }

    // Check if driver is authorized for this trip
    if (trip.driver_id !== driverId) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki izin untuk memeriksa perjalanan ini'
      });
    }

    // Check if trip is in approved status
    if (trip.status !== 'approved') {
      return res.status(400).json({
        success: false,
        message: 'Perjalanan harus dalam status approved untuk dapat diperiksa'
      });
    }

    // Clean up old inspection files if they exist (to prevent duplicates)
    if (trip.inspection_data) {
      try {
        const oldInspectionData = JSON.parse(trip.inspection_data);
        if (oldInspectionData.photos && Array.isArray(oldInspectionData.photos)) {
          oldInspectionData.photos.forEach((photoPath) => {
            try {
              if (fs.existsSync(photoPath)) {
                fs.unlinkSync(photoPath);
                console.log(`🗑️ [Inspection] Deleted old photo: ${photoPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Inspection] Could not delete old photo ${photoPath}: ${err.message}`);
            }
          });
        }
        if (oldInspectionData.videos && Array.isArray(oldInspectionData.videos)) {
          oldInspectionData.videos.forEach((videoPath) => {
            try {
              if (fs.existsSync(videoPath)) {
                fs.unlinkSync(videoPath);
                console.log(`🗑️ [Inspection] Deleted old video: ${videoPath}`);
              }
            } catch (err) {
              console.warn(`⚠️ [Inspection] Could not delete old video ${videoPath}: ${err.message}`);
            }
          });
        }
      } catch (err) {
        console.warn('⚠️ [Inspection] Could not parse old inspection data for cleanup:', err.message);
      }
    }

    // Prepare file paths - ensure no duplicates
    const photos = req.files?.photos ? req.files.photos.map(file => file.path) : [];
    
    // Compress videos if available
    let videos = [];
    if (req.files?.videos && req.files.videos.length > 0) {
      console.log(`🔍 [Inspection] Found ${req.files.videos.length} video file(s)`);
      
      // Always try to compress, even if FFmpeg check fails (sometimes check is unreliable)
      console.log('🎬 [Video Compression] Starting compression for inspection videos...');
      const driverId = req.body.driverId || req.userId;
      const compressionPromises = req.files.videos.map(async (videoFile, index) => {
        try {
          const originalPath = videoFile.path;
          if (!fs.existsSync(originalPath)) {
            console.error(`❌ [Inspection Video ${index + 1}] Original file not found: ${originalPath}`);
            return originalPath;
          }
          
          const originalSize = fs.statSync(originalPath).size;
          console.log(`📹 [Inspection Video ${index + 1}] Original: ${(originalSize / 1024 / 1024).toFixed(2)}MB - ${originalPath}`);
          
          // Check compression settings first
          const { getCompressionSettings } = await import('../utils/getCompressionSettings.js');
          const settings = await getCompressionSettings();
          
          // If compression is disabled, use original file
          if (!settings.compress_video) {
            console.log(`ℹ️ [Inspection Video ${index + 1}] Compression disabled, using original file`);
            return originalPath;
          }
          
          // Skip compression if file is already small enough (< 25MB)
          if (originalSize <= 25 * 1024 * 1024) {
            console.log(`ℹ️ [Inspection Video ${index + 1}] File is already small enough, skipping compression`);
            return originalPath;
          }
          
          // Create unique output path with timestamp to avoid conflicts
          const timestamp = Date.now();
          const baseName = path.basename(originalPath, path.extname(originalPath));
          const outputPath = path.join(path.dirname(originalPath), `${baseName}_compressed_${timestamp}.mp4`);
          console.log(`📹 [Inspection Video ${index + 1}] Output path: ${outputPath}`);
          
          // Generate task ID for progress tracking
          const taskId = generateTaskId(driverId, 'inspection', index);
          
          // Progress callback to emit via WebSocket
          const onProgress = (percent, message) => {
            if (io) {
              io.to(`user-${driverId}`).emit('video-compression-progress', {
                taskId,
                percent: Math.floor(percent),
                message,
                videoIndex: index + 1,
                totalVideos: req.files.videos.length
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
                console.error(`❌ [Inspection Video ${index + 1}] Compressed file is too small (${compressedSize} bytes), likely corrupt`);
                // Delete corrupt file
                try {
                  if (fs.existsSync(outputPath)) {
                    fs.unlinkSync(outputPath);
                    console.log(`🗑️ [Inspection Video ${index + 1}] Deleted corrupt compressed file`);
                  }
                } catch (err) {
                  console.warn(`⚠️ [Inspection Video ${index + 1}] Could not delete corrupt file: ${err.message}`);
                }
                console.warn(`⚠️ [Inspection Video ${index + 1}] Using original file due to corrupt compression`);
                return originalPath;
              }
              
              console.log(`✅ [Inspection Video ${index + 1}] Compression successful!`);
              console.log(`📊 [Inspection Video ${index + 1}] Original: ${(result.originalSize / 1024 / 1024).toFixed(2)}MB`);
              console.log(`📊 [Inspection Video ${index + 1}] Compressed: ${(result.compressedSize / 1024 / 1024).toFixed(2)}MB`);
              console.log(`📊 [Inspection Video ${index + 1}] Ratio: ${result.compressionRatio}%`);
              
              // Delete original file AFTER compression is successful and validated
              try {
                if (fs.existsSync(originalPath) && originalPath !== outputPath) {
                  fs.unlinkSync(originalPath);
                  console.log(`🗑️ [Inspection Video ${index + 1}] Deleted original: ${originalPath}`);
                }
              } catch (err) {
                console.warn(`⚠️ [Inspection Video ${index + 1}] Could not delete original: ${err.message}`);
              }
              
              return outputPath;
            } else {
              console.warn(`⚠️ [Inspection Video ${index + 1}] Compression result indicates failure or output file not found`);
              // Clean up failed output file if it exists
              try {
                if (fs.existsSync(outputPath)) {
                  fs.unlinkSync(outputPath);
                  console.log(`🗑️ [Inspection Video ${index + 1}] Cleaned up failed compression output`);
                }
              } catch (err) {
                // Ignore cleanup errors
              }
              console.warn(`⚠️ [Inspection Video ${index + 1}] Using original file: ${originalPath}`);
              return originalPath;
            }
          } catch (compressionError) {
            console.error(`❌ [Inspection Video ${index + 1}] Compression error:`, compressionError.message);
            console.error(`❌ [Inspection Video ${index + 1}] Error stack:`, compressionError.stack);
            // Clean up failed output file if it exists
            try {
              if (fs.existsSync(outputPath)) {
                fs.unlinkSync(outputPath);
                console.log(`🗑️ [Inspection Video ${index + 1}] Cleaned up failed compression output`);
              }
            } catch (err) {
              // Ignore cleanup errors
            }
            console.warn(`⚠️ [Inspection Video ${index + 1}] Using original file due to compression error`);
            return originalPath;
          }
        } catch (error) {
          console.error(`❌ [Inspection Video ${index + 1}] Unexpected error:`, error.message);
          console.error(`❌ [Inspection Video ${index + 1}] Error stack:`, error.stack);
          // Fallback: use original file
          return videoFile.path;
        }
      });
      
      videos = await Promise.all(compressionPromises);
      console.log(`✅ [Inspection] Final video count: ${videos.length}`);
      videos.forEach((videoPath, index) => {
        if (fs.existsSync(videoPath)) {
          const size = fs.statSync(videoPath).size;
          console.log(`📹 [Inspection Video ${index + 1} Final] Path: ${videoPath}, Size: ${(size / 1024 / 1024).toFixed(2)}MB`);
        } else {
          console.warn(`⚠️ [Inspection Video ${index + 1} Final] File not found: ${videoPath}`);
        }
      });
    }

    // Parse barang data
    let parsedMobilBarang = [];
    let parsedCheckedItems = {};
    let parsedBarangQuantities = {};
    let parsedBarangNotes = {};
    let parsedBarangDataWithHistory = [];

    try {
      parsedMobilBarang = typeof mobilBarang === 'string' ? JSON.parse(mobilBarang) : mobilBarang;
      parsedCheckedItems = typeof checkedItems === 'string' ? JSON.parse(checkedItems) : checkedItems;
      if (barangQuantities) {
        parsedBarangQuantities = typeof barangQuantities === 'string' ? JSON.parse(barangQuantities) : barangQuantities;
      }
      if (barangNotes) {
        parsedBarangNotes = typeof barangNotes === 'string' ? JSON.parse(barangNotes) : barangNotes;
      }
      if (barangDataWithHistory) {
        parsedBarangDataWithHistory = typeof barangDataWithHistory === 'string' ? JSON.parse(barangDataWithHistory) : barangDataWithHistory;
      }
    } catch (e) {
      console.error('Error parsing barang data:', e);
    }

    // Update trip with inspection data and set inspection_status to pending
    await trip.update({
      inspection_data: JSON.stringify({
        photos,
        videos,
        checkedItems: parsedCheckedItems,
        mobilBarang: parsedMobilBarang,
        barangQuantities: parsedBarangQuantities,
        barangNotes: parsedBarangNotes,
        barangDataWithHistory: parsedBarangDataWithHistory,
        inspectionNotes,
        inspectedAt: new Date(),
        inspectedBy: driverId,
        inspection_status: 'pending',
        reviewed_by: null,
        reviewed_at: null,
        rejection_reason: null
      })
    });

    

    // Note: Driver status will be updated to busy AFTER coordinator approves inspection
    // OTP message will be sent AFTER coordinator approves inspection

    // Find Cars Coordinator role for inspection review
    const coordinatorRole = await RoleModel.findOne({
      where: { name: 'Cars Coordinator' }
    });

    // Declare coordinators outside the if block so it can be used later
    let coordinators = [];

    // Create notification for Cars Coordinator to review inspection
    if (coordinatorRole) {
      coordinators = await UserModel.findAll({
        where: { roleId: coordinatorRole.uuid },
        attributes: ['uuid', 'name', 'email']
      });

      if (coordinators.length > 0) {
        const mobilInfo = `${trip.mobil?.merk || ''} - ${trip.mobil?.no_polisi || ''}`;
        const inspectorName = trip.driver?.name || trip.user?.name || 'Pengemudi';

        let removedNotifications = [];
        try {
          const coordinatorIds = coordinators.map(user => user.uuid);

          const potentialNotifications = await Notifications.findAll({
            where: {
              [Op.and]: [
                {
                  [Op.or]: [
                    { to_role: 'Cars Coordinator' },
                    { to_user_id: { [Op.in]: coordinatorIds } }
                  ]
                },
                {
                  [Op.or]: [
                    { type: 'inspection_pending' },
                    { type: null },
                    { type: '' },
                    { title: { [Op.like]: '%Pemeriksaan Mobil Perlu Direview%' } },
                    { content: { [Op.like]: '%Pemeriksaan Mobil Perlu Direview%' } }
                  ]
                }
              ]
            }
          });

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

          removedNotifications = potentialNotifications.filter(notification => {
            const relatedId = extractRelatedId(notification.data);
            return relatedId === tripId;
          });

          if (removedNotifications.length > 0) {
            const removeIds = removedNotifications.map(notification => notification.uuid);
            await Notifications.destroy({
              where: {
                uuid: {
                  [Op.in]: removeIds
                }
              }
            });
          }
        } catch (cleanupError) {
          console.warn('Failed to cleanup existing inspection_pending notifications:', cleanupError);
        }

        if (io && removedNotifications.length > 0) {
          removedNotifications.forEach(notification => {
            io.to(`user-${notification.to_user_id}`).emit('notification-deleted', {
              uuid: notification.uuid
            });
          });
        }

        for (const coordinator of coordinators) {
          const inspectionNotification = await Notifications.create({
            to_user_id: coordinator.uuid,
            to_role: 'Cars Coordinator',
            title: 'Pemeriksaan Mobil Perlu Direview',
            content: `Driver ${inspectorName} telah menyelesaikan pemeriksaan mobil ${mobilInfo}. Silakan review sebelum perjalanan dimulai.`,
            type: 'inspection_pending',
            data: JSON.stringify({
              related_id: tripId,
              driver: {
                uuid: trip.driver?.uuid,
                name: trip.driver?.name
              },
              mobil: {
                uuid: trip.mobil?.uuid,
                nama: trip.mobil?.nama,
                merk: trip.mobil?.merk,
                no_polisi: trip.mobil?.no_polisi
              }
            }),
            is_read: false
          });

          // Send FCM notification untuk coordinator (untuk saat app closed/background)
          try {
            if (coordinator.uuid && tripId) {
              // Build payload untuk navigation ke inspection_detail (untuk coordinator review)
              // Coordinator harus ke DriverInspectionDetailScreen, bukan DriverInspectionScreen
              const payload = `target=inspection_detail;tripId=${tripId};notificationId=${inspectionNotification.uuid}`;
              console.log(`📱 [FCM] Sending inspection_pending FCM to coordinator ${coordinator.uuid} with payload: ${payload}`);
              
              await fcmService.sendNotification(
                coordinator.uuid,
                inspectionNotification.title,
                inspectionNotification.content,
                {
                  payload: payload,
                  type: 'inspection_pending',
                  to_role: 'Cars Coordinator', // Tambahkan to_role untuk filtering
                }
              );
            }
          } catch (fcmError) {
            console.error('FCM error for inspection_pending notification (non-blocking):', fcmError.message);
            // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
          }

          if (io) {
            io.to(`user-${coordinator.uuid}`).emit('new-notification', {
              uuid: inspectionNotification.uuid,
              type: inspectionNotification.type,
              title: inspectionNotification.title,
              content: inspectionNotification.content,
              from_role: inspectionNotification.from_role,
              to_role: inspectionNotification.to_role,
              from_user_id: inspectionNotification.from_user_id,
              to_user_id: inspectionNotification.to_user_id,
              data: inspectionNotification.data,
              is_read: inspectionNotification.is_read,
              createdAt: inspectionNotification.createdAt
            });
          }
        }
      }
    }

    // Create notification for HRD
    const hrdUsers = await UserModel.findAll({
      include: [{
        model: RoleModel,
        as: 'Role',
        where: { name: 'Human Resource Development' }
      }]
    });

    // Emit WebSocket events for real-time updates
    if (io) {
      // Notify driver that inspection is pending review
      io.to(`user-${driverId}`).emit('trip-status-updated', {
        tripId: trip.uuid,
        status: 'approved',
        message: 'Pemeriksaan berhasil dikirim, menunggu review dari Cars Coordinator'
      });
      
      // Emit refresh-notifications to driver for real-time notification updates
      io.to(`user-${driverId}`).emit('refresh-notifications');
      io.to('Driver').emit('refresh-notifications');

      // Notify HRD users
      hrdUsers.forEach(hrd => {
        io.to(`user-${hrd.uuid}`).emit('trip-status-updated', {
          tripId: trip.uuid,
          status: 'approved',
          message: `Employee ${trip.user?.name} telah menyelesaikan pemeriksaan mobil, menunggu review`
        });
      });
      
      // Emit refresh-notifications to coordinators for real-time notification updates
      // Use the coordinators that were already fetched above
      if (coordinatorRole && coordinators && coordinators.length > 0) {
        coordinators.forEach(coord => {
          io.to(`user-${coord.uuid}`).emit('refresh-notifications');
        });
        io.to('Cars Coordinator').emit('refresh-notifications');
      }

      // Note: OTP message will be sent AFTER coordinator approves inspection
    }


    res.json({
      success: true,
      message: 'Pemeriksaan berhasil dikirim, menunggu review dari Cars Coordinator',
      data: {
        tripId: trip.uuid,
        status: 'approved',
        inspection_status: 'pending',
        inspectionData: {
          photos: photos.length,
          videos: videos.length,
          checkedItems: JSON.parse(checkedItems),
          inspectionNotes
        }
      }
    });

  } catch (error) {
    console.error('❌ [Inspection] Error in submitInspection:', error);
    console.error('❌ [Inspection] Error stack:', error.stack);
    
    // Provide more specific error messages
    let errorMessage = 'Terjadi kesalahan saat mengirim pemeriksaan';
    
    if (error.message) {
      if (error.message.includes('timeout') || error.message.includes('ETIMEDOUT')) {
        errorMessage = 'Waktu upload habis. File terlalu besar atau koneksi lambat. Silakan coba lagi.';
      } else if (error.message.includes('ENOENT') || error.message.includes('not found')) {
        errorMessage = 'File tidak ditemukan. Silakan upload ulang file.';
      } else if (error.message.includes('corrupt') || error.message.includes('invalid')) {
        errorMessage = 'File corrupt atau tidak valid. Silakan upload ulang file.';
      } else {
        errorMessage = `Terjadi kesalahan: ${error.message}`;
      }
    }
    
    res.status(500).json({
      success: false,
      message: errorMessage,
      error: error.message
    });
  }
};

export const getInspectionData = async (req, res) => {
  try {
    const { tripId } = req.params;
    const userId = req.userId;
    const userRole = req.role;
    
    // Debug logging
    console.log('🔍 getInspectionData called:', {
      tripId,
      userId,
      userRole,
      url: req.url,
      method: req.method
    });
    
    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: UserModel, as: 'user' },
        { model: Mobils, as: 'mobil' },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id' }
      ]
    });

    if (!trip) {
      console.log('❌ Trip not found:', tripId);
      return res.status(404).json({
        success: false,
        message: 'Perjalanan tidak ditemukan'
      });
    }

    // Check permissions: Admin roles, Driver assigned to trip, or Employee who made request can access
    const isAdmin = userRole === "admin" || userRole === "Superadmin" || userRole === "Human Resource Development" || userRole === "Administrator" || userRole === "Cars Coordinator";
    const isDriver = userRole === "Driver" && trip.driver_id === userId;
    const isOwner = trip.user_id === userId;
    
    // Debug logging for permission check
    console.log('🔐 Inspection Permission Check:', {
      userId,
      userRole,
      tripUserId: trip.user_id,
      tripDriverId: trip.driver_id,
      isAdmin,
      isDriver,
      isOwner,
      hasAccess: isAdmin || isDriver || isOwner
    });
    
    if (!isAdmin && !isDriver && !isOwner) {
      console.log('❌ Access denied for inspection:', {
        userId,
        userRole,
        tripId
      });
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki izin untuk melihat detail inspeksi ini"
      });
    }
    
    console.log('✅ Access granted for inspection:', {
      userId,
      userRole,
      tripId
    });

    let inspectionData = null;
    if (trip.inspection_data) {
      try {
        inspectionData = JSON.parse(trip.inspection_data);
      } catch (error) {
      }
    }

    res.json({
      success: true,
      data: {
        trip: {
          uuid: trip.uuid,
          status: trip.status,
          user: trip.user,
          driver: trip.driver,
          mobil: trip.mobil,
          purpose: trip.purpose,
          destination: trip.destination,
          borrowed_at_plan: trip.borrowed_at_plan,
          returned_at_plan: trip.returned_at_plan
        },
        inspectionData
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil data pemeriksaan',
      error: error.message
    });
  }
};

// Get pending inspections for coordinator
export const getPendingInspections = async (req, res) => {
  try {
    const trips = await Pengajuan.findAll({
      where: {
        status: 'approved'
      },
      include: [
        { model: UserModel, as: 'user', attributes: ['uuid', 'name', 'email', 'nip'] },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id', attributes: ['uuid', 'name', 'email'] },
        { model: Mobils, as: 'mobil', attributes: ['uuid', 'nama', 'merk', 'no_polisi'] }
      ],
      order: [['updatedAt', 'DESC']]
    });

    // Filter trips with pending inspection
    const pendingInspections = trips.filter(trip => {
      if (!trip.inspection_data) return false;
      try {
        const inspectionData = JSON.parse(trip.inspection_data);
        return inspectionData.inspection_status === 'pending';
      } catch (e) {
        return false;
      }
    });

    const formattedInspections = pendingInspections.map(trip => {
      let inspectionData = null;
      if (trip.inspection_data) {
        try {
          inspectionData = JSON.parse(trip.inspection_data);
        } catch (e) {
        }
      }

      return {
        uuid: trip.uuid,
        user: trip.user,
        driver: trip.driver,
        mobil: trip.mobil,
        purpose: trip.purpose,
        borrowed_at_plan: trip.borrowed_at_plan,
        returned_at_plan: trip.returned_at_plan,
        inspectionData
      };
    });

    res.json({
      success: true,
      data: formattedInspections
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil data pemeriksaan pending',
      error: error.message
    });
  }
};

// Approve inspection by coordinator
export const approveInspection = async (req, res) => {
  try {
    const { tripId } = req.params;
    const userId = req.userId;
    const io = req.app.get('io');

    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: UserModel, as: 'user' },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id' },
        { model: Mobils, as: 'mobil' }
      ]
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Perjalanan tidak ditemukan'
      });
    }

    if (!trip.inspection_data) {
      return res.status(400).json({
        success: false,
        message: 'Perjalanan ini belum memiliki data pemeriksaan'
      });
    }

    let inspectionData;
    try {
      inspectionData = JSON.parse(trip.inspection_data);
    } catch (e) {
      return res.status(400).json({
        success: false,
        message: 'Data pemeriksaan tidak valid'
      });
    }

    if (inspectionData.inspection_status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Pemeriksaan sudah dalam status ${inspectionData.inspection_status}`
      });
    }

    // Update inspection status to approved
    inspectionData.inspection_status = 'approved';
    inspectionData.reviewed_by = userId;
    inspectionData.reviewed_at = new Date().toISOString();

    await trip.update({
      inspection_data: JSON.stringify(inspectionData)
    });

    if (trip.mobil && trip.mobil.barang) {
      try {
        let mobilBarangFromDB = [];
        if (typeof trip.mobil.barang === 'string') {
          mobilBarangFromDB = JSON.parse(trip.mobil.barang);
        } else if (Array.isArray(trip.mobil.barang)) {
          mobilBarangFromDB = trip.mobil.barang;
        }
        if (Array.isArray(mobilBarangFromDB) && mobilBarangFromDB.length > 0) {
          const updatedBarangData = mobilBarangFromDB.map((item, index) => {
            const itemNama = typeof item === 'string' ? item : (item?.nama || "");
            const itemJumlah = typeof item === 'string' ? "" : (item?.jumlah || "");
            let finalJumlah = itemJumlah;
            const parsedBarangDataWithHistory = inspectionData.barangDataWithHistory;
            const parsedCheckedItems = inspectionData.checkedItems;
            const parsedBarangQuantities = inspectionData.barangQuantities;
            if (parsedBarangDataWithHistory && Array.isArray(parsedBarangDataWithHistory) && parsedBarangDataWithHistory.length > index) {
              const inspectionItem = parsedBarangDataWithHistory[index];
              if (inspectionItem && inspectionItem.nama === itemNama) {
                if (inspectionItem.isChecked) {
                  finalJumlah = inspectionItem.originalJumlah || itemJumlah;
                } else {
                  finalJumlah = inspectionItem.editedJumlah !== undefined ? inspectionItem.editedJumlah : itemJumlah;
                }
              }
            } else if (parsedCheckedItems && parsedBarangQuantities) {
              const isChecked = parsedCheckedItems[index] || false;
              const editedQuantity = parsedBarangQuantities[index];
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
          await Mobils.update(
            { barang: updatedBarangData },
            { where: { uuid: trip.mobil.uuid } }
          );
        }
      } catch (error) {
        console.error('Error updating mobil barang after approval:', error);
      }
    }

    // Update driver status to busy
    await UserModel.update(
      { status: 'busy' },
      { where: { uuid: trip.driver_id } }
    );

    // Create OTP message for employee AFTER coordinator approves inspection
    const otpMessage = await Messages.create({
      type: 'otp',
      from_role: 'Driver',
      from_user_id: trip.driver_id,
      to_user_id: trip.user_id,
      title: 'Kode OTP Peminjaman Mobil',
      content: 'Masukan Kode OTP untuk meminjam mobil',
      data: {
        otp_code: trip.otp_code,
        otp_expired_at: trip.otp_expired_at,
        pengajuan_id: trip.uuid,
        mobil: {
          uuid: trip.mobil?.uuid,
          nama: trip.mobil?.nama,
          merk: trip.mobil?.merk,
          no_polisi: trip.mobil?.no_polisi
        }
      }
    });

    // Delete inspection_pending notification
    await Notifications.destroy({
      where: {
        type: 'inspection_pending',
        data: {
          [Op.like]: `%"related_id":"${tripId}"%`
        }
      }
    });

    // Send notifications
    if (io) {
      // Send OTP message to employee
      io.to(`user-${trip.user_id}`).emit('new-message', otpMessage);

      // Notify employee
      io.to(`user-${trip.user_id}`).emit('trip-status-updated', {
        tripId: trip.uuid,
        status: 'approved',
        message: 'Pemeriksaan mobil telah disetujui, silakan masukkan OTP untuk memulai perjalanan'
      });

      // Notify driver
      io.to(`user-${trip.driver_id}`).emit('trip-status-updated', {
        tripId: trip.uuid,
        status: 'approved',
        message: 'Pemeriksaan Anda telah disetujui, menunggu employee memasukkan OTP'
      });

      // Update driver status
      io.to(`user-${trip.driver_id}`).emit('driver-status-updated', {
        userId: trip.driver_id,
        status: 'on_trip',
        timestamp: new Date().toISOString()
      });
    }

    // Send FCM notification untuk OTP message (untuk saat app closed/background)
    // Pastikan payload sama dengan local notification (heads-up) di messages.dart
    if (trip.user_id) {
      try {
        // Build payload untuk navigation ke OTP dialog
        const payload = `target=otp_dialog;pengajuanId=${trip.uuid};messageId=${otpMessage.uuid}`;
        console.log(`📱 [FCM] Sending OTP FCM to employee ${trip.user_id} with payload: ${payload}`);
        
        await fcmService.sendNotification(
          trip.user_id,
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

    res.json({
      success: true,
      message: 'Pemeriksaan berhasil disetujui, OTP telah dikirim ke employee',
      data: {
        tripId: trip.uuid,
        inspection_status: 'approved'
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat menyetujui pemeriksaan',
      error: error.message
    });
  }
};

// Reject inspection by coordinator
export const rejectInspection = async (req, res) => {
  try {
    const { tripId } = req.params;
    const { rejectionReason } = req.body;
    const userId = req.userId;
    const io = req.app.get('io');

    if (!rejectionReason) {
      return res.status(400).json({
        success: false,
        message: 'Alasan penolakan harus diisi'
      });
    }

    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: UserModel, as: 'user' },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id' },
        { model: Mobils, as: 'mobil' }
      ]
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Perjalanan tidak ditemukan'
      });
    }

    if (!trip.inspection_data) {
      return res.status(400).json({
        success: false,
        message: 'Perjalanan ini belum memiliki data pemeriksaan'
      });
    }

    let inspectionData;
    try {
      inspectionData = JSON.parse(trip.inspection_data);
    } catch (e) {
      return res.status(400).json({
        success: false,
        message: 'Data pemeriksaan tidak valid'
      });
    }

    if (inspectionData.inspection_status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: `Pemeriksaan sudah dalam status ${inspectionData.inspection_status}`
      });
    }

    // Update inspection status to rejected
    inspectionData.inspection_status = 'rejected';
    inspectionData.reviewed_by = userId;
    inspectionData.reviewed_at = new Date().toISOString();
    inspectionData.rejection_reason = rejectionReason;

    await trip.update({
      inspection_data: JSON.stringify(inspectionData)
    });

    // Delete inspection_pending notification
    await Notifications.destroy({
      where: {
        type: 'inspection_pending',
        data: {
          [Op.like]: `%"related_id":"${tripId}"%`
        }
      }
    });

    // Create message for driver (not notification)
    const messageData = {
      type: 'inspection_rejected',
      from_role: req.role || 'Cars Coordinator',
      from_user_id: userId,
      to_user_id: trip.driver_id,
      to_role: 'Driver',
      title: 'Pemeriksaan Mobil Ditolak',
      content: rejectionReason 
        ? `Pemeriksaan mobil ${trip.mobil?.merk} - ${trip.mobil?.no_polisi} ditolak. Alasan: ${rejectionReason}`
        : `Pemeriksaan mobil ${trip.mobil?.merk} - ${trip.mobil?.no_polisi} ditolak.`,
      data: {
        related_id: tripId,
        trip_id: tripId,
        rejection_reason: rejectionReason,
        feedback: rejectionReason, // Use feedback for consistency with reject_feedback style
        mobil: {
          uuid: trip.mobil?.uuid,
          nama: trip.mobil?.nama,
          merk: trip.mobil?.merk,
          no_polisi: trip.mobil?.no_polisi
        },
        driver: {
          uuid: trip.driver?.uuid,
          name: trip.driver?.name
        },
        purpose: trip.purpose
      },
      is_read: false
    };

    const savedMessage = await Messages.create(messageData);

    // Send message to driver via WebSocket
    if (io) {
      const messagePayload = {
        uuid: savedMessage.uuid,
        type: savedMessage.type,
        title: savedMessage.title,
        content: savedMessage.content,
        from_role: savedMessage.from_role,
        to_role: savedMessage.to_role,
        from_user_id: savedMessage.from_user_id,
        to_user_id: savedMessage.to_user_id,
        data: savedMessage.data, // Already parsed by model getter
        is_read: savedMessage.is_read,
        createdAt: savedMessage.createdAt || savedMessage.created_at
      };

      // Emit as new-message event (same as reject_feedback)
      io.to(`user-${trip.driver_id}`).emit('new-message', messagePayload);
      
      // Also emit inspection-rejected event for compatibility
      io.to(`user-${trip.driver_id}`).emit('inspection-rejected', messagePayload);

      io.to(`user-${trip.driver_id}`).emit('trip-status-updated', {
        tripId: trip.uuid,
        status: 'approved',
        message: 'Pemeriksaan ditolak, silakan perbaiki dan kirim ulang'
      });
    }

    // Send FCM notification (untuk saat app closed/background)
    if (trip.driver_id) {
      try {
        const payload = `target=driver_inspection;tripId=${tripId};messageId=${savedMessage.uuid}`;
        console.log(`📱 [FCM] Sending inspection_rejected FCM to driver ${trip.driver_id} with payload: ${payload}`);
        await fcmService.sendNotification(
          trip.driver_id,
          savedMessage.title,
          savedMessage.content,
          {
            payload: payload,
            type: 'inspection_rejected',
            to_role: 'Driver', // Tambahkan to_role untuk filtering
          }
        );
      } catch (fcmError) {
        console.error('FCM error (non-blocking):', fcmError.message);
        // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
      }
    }

    // Send email notification to driver
    try {
      const driverUser = await UserModel.findOne({
        where: { uuid: trip.driver_id },
        attributes: ['email', 'name']
      });
      if (driverUser && driverUser.email) {
        const carInfo = trip.mobil ? `${trip.mobil.merk || trip.mobil.nama || ''} - ${trip.mobil.no_polisi || ''}`.trim() : 'Tidak ada informasi';
        await emailService.sendInspectionRejectedEmail(
          driverUser.email,
          driverUser.name || 'Pengguna',
          {
            carInfo: carInfo,
            rejectionReason: rejectionReason || 'Tidak ada alasan yang diberikan'
          }
        );
      }
    } catch (emailError) {
      console.error('[rejectInspection] Error sending email:', emailError);
    }

    res.json({
      success: true,
      message: 'Pemeriksaan ditolak, driver akan diberi notifikasi',
      data: {
        tripId: trip.uuid,
        inspection_status: 'rejected'
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat menolak pemeriksaan',
      error: error.message
    });
  }
};

export const getDriverInspectionsHistory = async (req, res) => {
  try {
    const role = req.role;
    const userId = req.userId;
    const adminRoles = ['Superadmin', 'Human Resource Development', 'Administrator', 'Cars Coordinator'];

    let targetDriverId = userId;
    if (adminRoles.includes(role) && (req.query.driverId || req.params?.driverId)) {
      targetDriverId = req.query.driverId || req.params.driverId;
    }

    if (!targetDriverId) {
      return res.status(400).json({
        success: false,
        message: 'Driver ID diperlukan'
      });
    }

    if (role !== 'Driver' && !adminRoles.includes(role)) {
      return res.status(403).json({
        success: false,
        message: 'Anda tidak memiliki izin untuk melihat riwayat inspeksi ini'
      });
    }

    const inspections = await Pengajuan.findAll({
      where: {
        driver_id: targetDriverId,
        inspection_data: { [Op.ne]: null }
      },
      include: [
        { model: UserModel, as: 'user', attributes: ['uuid', 'name', 'email', 'nip'] },
        { model: Mobils, as: 'mobil', attributes: ['uuid', 'nama', 'merk', 'no_polisi', 'tipe'] }
      ],
      order: [['updatedAt', 'DESC']]
    });

    const formatted = inspections.map(trip => {
      let inspectionData = null;
      if (trip.inspection_data) {
        try {
          inspectionData = JSON.parse(trip.inspection_data);
        } catch (e) {
          inspectionData = null;
        }
      }

      return {
        uuid: trip.uuid,
        user: trip.user,
        mobil: trip.mobil,
        purpose: trip.purpose,
        borrowed_at_plan: trip.borrowed_at_plan,
        returned_at_plan: trip.returned_at_plan,
        status: trip.status,
        inspectionData,
        createdAt: trip.createdAt,
        updatedAt: trip.updatedAt
      };
    });

    res.json({
      success: true,
      data: formatted
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil riwayat inspeksi driver',
      error: error.message
    });
  }
};

// Get all inspections (approved, rejected, pending) for coordinator
export const getAllInspections = async (req, res) => {
  try {
    const trips = await Pengajuan.findAll({
      where: {
        inspection_data: { [Op.ne]: null }
      },
      include: [
        { model: UserModel, as: 'user', attributes: ['uuid', 'name', 'email', 'nip'] },
        { model: UserModel, as: 'driver', foreignKey: 'driver_id', attributes: ['uuid', 'name', 'email'] },
        { model: Mobils, as: 'mobil', attributes: ['uuid', 'nama', 'merk', 'no_polisi', 'tipe'] }
      ],
      order: [['updatedAt', 'DESC']]
    });

    const formattedInspections = trips.map(trip => {
      let inspectionData = null;
      if (trip.inspection_data) {
        try {
          inspectionData = JSON.parse(trip.inspection_data);
        } catch (e) {
          // Skip if JSON parse fails
        }
      }

      return {
        uuid: trip.uuid,
        user: trip.user,
        driver: trip.driver,
        mobil: trip.mobil,
        purpose: trip.purpose,
        borrowed_at_plan: trip.borrowed_at_plan,
        returned_at_plan: trip.returned_at_plan,
        status: trip.status,
        inspectionData,
        createdAt: trip.createdAt,
        updatedAt: trip.updatedAt
      };
    });

    res.json({
      success: true,
      data: formattedInspections
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil data pemeriksaan',
      error: error.message
    });
  }
};
