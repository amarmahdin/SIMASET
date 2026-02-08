import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:flutter/foundation.dart';
import 'package:dio/dio.dart';
import 'local_notifications_service.dart';
import 'navigation_service.dart';
import 'sound_service.dart';
import 'dart:convert';
import 'api.dart' show dio, ensureApiInitialized;

// Cache untuk user info (untuk menghindari API call berulang)
class _UserInfoCache {
  static String? _cachedUserId;
  static String? _cachedUserRole;
  static DateTime? _cacheTimestamp;
  static const Duration _cacheValidity = Duration(minutes: 5);
  
  static Future<Map<String, String?>> getUserInfo() async {
    // Return cache jika masih valid
    if (_cachedUserId != null && 
        _cachedUserRole != null && 
        _cacheTimestamp != null &&
        DateTime.now().difference(_cacheTimestamp!) < _cacheValidity) {
      debugPrint('📦 [FCM] Using cached user info: userId=$_cachedUserId, role=$_cachedUserRole');
      return {
        'userId': _cachedUserId,
        'role': _cachedUserRole,
      };
    }
    
    // Fetch dari API
    try {
      ensureApiInitialized();
      final meRes = await dio.get('/me');
      
      String? userId;
      String? role;
      
      // Handle berbagai format response
      if (meRes.data is Map) {
        final data = meRes.data as Map;
        userId = data['uuid']?.toString() ?? 
                 data['id']?.toString() ?? 
                 data['userId']?.toString() ?? '';
        role = data['role']?.toString() ?? 
               (data['Role'] is Map ? (data['Role'] as Map)['name']?.toString() : null) ??
               data['role_name']?.toString() ?? '';
      } else if (meRes.data is String) {
        // Jika response adalah string, coba parse sebagai JSON
        try {
          final parsed = jsonDecode(meRes.data as String);
          if (parsed is Map) {
            userId = parsed['uuid']?.toString() ?? '';
            role = parsed['role']?.toString() ?? '';
          }
        } catch (_) {}
      }
      
      // Update cache
      _cachedUserId = userId;
      _cachedUserRole = role;
      _cacheTimestamp = DateTime.now();
      
      debugPrint('💾 [FCM] Cached user info: userId=$userId, role=$role');
      
      return {
        'userId': userId,
        'role': role,
      };
    } catch (e) {
      debugPrint('⚠️ [FCM] Error fetching user info: $e');
      // Return cached value jika ada, meskipun sudah expired
      if (_cachedUserId != null && _cachedUserRole != null) {
        debugPrint('📦 [FCM] Using expired cache as fallback');
        return {
          'userId': _cachedUserId,
          'role': _cachedUserRole,
        };
      }
      return {'userId': null, 'role': null};
    }
  }
  
  static void clearCache() {
    _cachedUserId = null;
    _cachedUserRole = null;
    _cacheTimestamp = null;
  }
  
  static void updateCache(String? userId, String? role) {
    _cachedUserId = userId;
    _cachedUserRole = role;
    _cacheTimestamp = DateTime.now();
  }
}

/// Normalize role untuk comparison - handle berbagai format role
/// Helper function yang bisa diakses dari background handler
/// Menangani semua role yang digunakan di backend: Employee, Driver, Finance, Human Resource Development, Cars Coordinator, Superadmin, Administrator
String _normalizeRole(String role) {
  if (role.isEmpty) return '';
  
  // Convert ke lowercase dan trim
  String normalized = role.toLowerCase().trim();
  
  // Handle common variations (multiple spaces, extra whitespace)
  normalized = normalized.replaceAll(RegExp(r'\s+'), ' '); // Multiple spaces to single space
  
  // Handle specific role name variations (case-insensitive matching)
  // Priority: specific matches first, then general matches
  
  // Human Resource Development variations
  if (normalized.contains('human resource') && normalized.contains('development')) {
    normalized = 'human resource development';
  } else if (normalized.contains('human resource') || normalized.contains('hrd')) {
    normalized = 'human resource development';
  }
  // Cars Coordinator variations
  else if (normalized.contains('cars coordinator') || 
           normalized.contains('coordinator mobil') ||
           normalized.contains('koordinator mobil')) {
    normalized = 'cars coordinator';
  } else if (normalized.contains('coordinator') && normalized.contains('car')) {
    normalized = 'cars coordinator';
  }
  // Driver variations
  else if (normalized.contains('pengemudi') || normalized == 'driver') {
    normalized = 'driver';
  }
  // Employee variations
  else if (normalized.contains('karyawan') || normalized == 'employee') {
    normalized = 'employee';
  }
  // Finance variations
  else if (normalized == 'finance' || normalized.contains('keuangan')) {
    normalized = 'finance';
  }
  // Superadmin variations
  else if (normalized == 'superadmin' || normalized.contains('super admin')) {
    normalized = 'superadmin';
  }
  // Administrator variations
  else if (normalized == 'administrator' || normalized == 'admin') {
    normalized = 'administrator';
  }
  // Jika tidak match, return normalized (lowercase, trimmed, single space)
  
  return normalized;
}

/// Top-level function untuk handle background messages
/// HARUS top-level function (bukan method class)
@pragma('vm:entry-point')
Future<void> firebaseMessagingBackgroundHandler(RemoteMessage message) async {
  debugPrint('📨 [FCM] Background message received: ${message.messageId}');
  String currentRoleBg = '';
  
  // Initialize services di background isolate
  try {
    // Initialize Firebase di background isolate
    await Firebase.initializeApp();
    
    // Initialize local notifications di background isolate
    await LocalNotificationsService.initialize();
    
    // Initialize API untuk check current user
    ensureApiInitialized();
    
    debugPrint('✅ [FCM] Background services initialized');
  } catch (e) {
    debugPrint('❌ [FCM] Background services initialization error: $e');
  }
  
  // Filter: Cek apakah notifikasi ditujukan untuk user yang sedang login
  String? currentUserId;
  String? currentUserRole;
  
  try {
    final meRes = await dio.get('/me');
    
    // Handle berbagai format response
    if (meRes.data is Map) {
      final data = meRes.data as Map;
      currentUserId = data['uuid']?.toString() ?? 
                      data['id']?.toString() ?? 
                      data['userId']?.toString() ?? '';
      currentUserRole = data['role']?.toString() ?? 
                        (data['Role'] is Map ? (data['Role'] as Map)['name']?.toString() : null) ??
                        data['role_name']?.toString() ?? '';
    } else if (meRes.data is String) {
      try {
        final parsed = jsonDecode(meRes.data as String);
        if (parsed is Map) {
          currentUserId = parsed['uuid']?.toString() ?? '';
          currentUserRole = parsed['role']?.toString() ?? '';
        }
      } catch (_) {}
    }
    
    currentRoleBg = currentUserRole ?? '';
    message.data['__current_role_bg'] = currentUserRole;
    
    debugPrint('🔍 [FCM Background] Current user: $currentUserId, role: $currentUserRole');
  } catch (e) {
    debugPrint('⚠️ [FCM Background] Error checking current user: $e');
    // Continue dengan null values untuk backward compatibility
  }
  
  // Cek to_user_id atau to_user_ids
  final toUserId = message.data['to_user_id'] as String? ?? '';
  final toUserIds = message.data['to_user_ids'] as String? ?? '';
  final toRole = message.data['to_role'] as String? ?? '';
  
  debugPrint('🔍 [FCM Background] Notification target - to_user_id: $toUserId, to_user_ids: $toUserIds, to_role: $toRole');
  
  // Filter: Skip jika notifikasi tidak ditujukan untuk user ini
  bool shouldShow = false;
  bool shouldFilter = false;
  
  // Jika user info tidak tersedia, skip filtering (tampilkan semua untuk backward compatibility)
  if (currentUserId == null && currentUserRole == null) {
    debugPrint('⚠️ [FCM Background] User info not available, showing notification (backward compatibility)');
    shouldShow = true;
    shouldFilter = false;
  } else {
    // Cek to_user_id (untuk single user notification)
    if (toUserId.isNotEmpty) {
      shouldFilter = true;
      if (currentUserId != null && toUserId == currentUserId) {
        shouldShow = true;
        debugPrint('✅ [FCM Background] Notification is for current user (to_user_id match)');
      } else {
        debugPrint('❌ [FCM Background] Notification is NOT for current user (to_user_id mismatch: $toUserId vs $currentUserId)');
        return;
      }
    }
    // Cek to_user_ids (untuk multiple users notification)
    else if (toUserIds.isNotEmpty) {
      shouldFilter = true;
      if (currentUserId != null) {
        final userIdsList = toUserIds.split(',').map((id) => id.trim()).toList();
        if (userIdsList.contains(currentUserId)) {
          shouldShow = true;
          debugPrint('✅ [FCM Background] Notification is for current user (to_user_ids match)');
        } else {
          debugPrint('❌ [FCM Background] Notification is NOT for current user (to_user_ids mismatch)');
          return;
        }
      } else {
        debugPrint('⚠️ [FCM Background] Current userId not available, showing notification (backward compatibility)');
        shouldShow = true;
      }
    }
    // Cek to_role (untuk role-based notification)
    else if (toRole.isNotEmpty) {
      shouldFilter = true;
      if (currentUserRole != null && currentUserRole!.isNotEmpty) {
        // Normalize role untuk comparison
        final normalizedToRole = _normalizeRole(toRole);
        final normalizedCurrentRole = _normalizeRole(currentUserRole!);
        
        debugPrint('🔍 [FCM Background] Role comparison: "$normalizedToRole" vs "$normalizedCurrentRole"');
        
        if (normalizedToRole == normalizedCurrentRole) {
          shouldShow = true;
          debugPrint('✅ [FCM Background] Notification is for current role (to_role match)');
        } else {
          debugPrint('❌ [FCM Background] Notification is NOT for current role (to_role mismatch: $normalizedToRole vs $normalizedCurrentRole)');
          return;
        }
      } else {
        debugPrint('⚠️ [FCM Background] Current user role not available, showing notification (backward compatibility)');
        shouldShow = true;
      }
    }
    // Jika tidak ada filter, tampilkan (backward compatibility)
    else {
      shouldShow = true;
      debugPrint('⚠️ [FCM Background] No target filter found, showing notification (backward compatibility)');
    }
  }
  
  if (shouldFilter && !shouldShow) {
    debugPrint('❌ [FCM Background] Notification filtered out - not for current user/role');
    return;
  }
  
  // Tampilkan notification dengan bunyi
  // CRITICAL: Prioritize notification field, tapi jika ada data field juga, hanya tampilkan sekali
  // Deduplication akan ditangani oleh LocalNotificationsService menggunakan messageId/notificationId dari payload
  String title = '';
  String body = '';
  String? payload;
  
  // CRITICAL FIX: Cek notification field PERTAMA
  // Jika ada notification field, OS akan menampilkan notifikasi secara otomatis
  // Kita hanya perlu extract payload untuk navigation, TIDAK perlu extract title/body
  final hasNotificationPayload = message.notification != null;
  if (hasNotificationPayload) {
    // OS sudah menampilkan notifikasi dari notification field
    // Kita hanya perlu extract payload untuk navigation saat user tap notifikasi
    title = message.notification?.title ?? '';
    body = message.notification?.body ?? '';
    payload = message.data['payload'] as String?;
    debugPrint('📨 [FCM Background] ✅ Notification field detected - OS will display automatically');
    debugPrint('📨 [FCM Background] Title: "$title", Body: "$body", Payload: "$payload"');
  } 
  // Prioritas 2: Gunakan data field sebagai fallback (hanya jika TIDAK ada notification field)
  else if (message.data.isNotEmpty) {
    title = message.data['title'] as String? ?? message.data['notification.title'] as String? ?? 'Notification';
    body = message.data['body'] as String? ?? message.data['content'] as String? ?? message.data['notification.body'] as String? ?? '';
    payload = message.data['payload'] as String?;
    debugPrint('📨 [FCM Background] ✅ Using data field - title: "$title", body: "$body", payload: "$payload"');
  }

  // Fallback khusus return-approved (pengembalian mobil disetujui)
  try {
    final type = (message.data['type'] ??
            message.data['notification_type'] ??
            message.data['event_type'] ??
            '')
        .toString()
        .toLowerCase();
    final titleLower = title.toLowerCase();
    final bodyLower = body.toLowerCase();
    final isReturnApproved = type.contains('return_approved') ||
        type.contains('return-approved') ||
        type.contains('return_approval') ||
        titleLower.contains('pengembalian mobil') ||
        bodyLower.contains('pengembalian mobil');
    
    final isReturnRequest = type == 'return_request' || 
        type.contains('return-request') || 
        (titleLower == 'pengembalian mobil' && !isReturnApproved);

    if (isReturnApproved) {
      if (title.isEmpty) {
        title = 'Pengembalian Mobil Disetujui';
      }
      if (body.isEmpty) {
        final who = message.data['approver_name']?.toString() ??
            message.data['approved_by_name']?.toString() ??
            '';
        body = who.isNotEmpty
            ? 'Pengembalian mobil telah disetujui oleh $who'
            : 'Pengembalian mobil Anda telah disetujui';
      }
      if (payload == null || payload!.isEmpty) {
        final role = currentRoleBg.toLowerCase().trim();
        final isDriver = role.contains('driver') || role.contains('pengemudi');
        final permintaanId = (message.data['request_id'] ??
                message.data['permintaan_id'] ??
                message.data['trip_id'] ??
                '')
            .toString();
        final pengajuanId =
            (message.data['pengajuan_id'] ?? message.data['trip_id'] ?? '')
                .toString();

        if (isDriver && permintaanId.isNotEmpty) {
          payload = 'target=return_approved;id=$permintaanId;role=driver';
        } else if (!isDriver && pengajuanId.isNotEmpty) {
          payload = 'target=return_approved;id=$pengajuanId;role=employee';
        } else if (permintaanId.isNotEmpty) {
          payload = 'target=return_approved;id=$permintaanId;role=driver';
        } else if (pengajuanId.isNotEmpty) {
          payload = 'target=return_approved;id=$pengajuanId;role=employee';
        }
      }
    } else if (isReturnRequest) {
      if (title.isEmpty) {
        title = 'Pengembalian Mobil';
      }
      if (payload == null || payload!.isEmpty) {
        final id = (message.data['related_id'] ?? 
                    message.data['id'] ?? 
                    message.data['trip_id'] ?? 
                    '').toString();
        if (id.isNotEmpty) {
          payload = 'target=return_pending_detail;id=$id';
        }
      }
    }
  } catch (_) {}
  
  // Hanya tampilkan jika ada title atau body
  if (title.isNotEmpty || body.isNotEmpty) {
    // CRITICAL FIX: Saat aplikasi di background/terminated, jika FCM memiliki notification field,
    // Android OS akan OTOMATIS menampilkan notifikasi secara native (termasuk bunyi).
    // Background handler dipanggil SETELAH OS menampilkan notifikasi.
    // Jadi kita TIDAK BOLEH memanggil showHeadsUp() atau playSound() lagi untuk menghindari duplikasi.
    if (hasNotificationPayload) {
      debugPrint('ℹ️ [FCM Background] Notification payload detected - OS already displayed notification automatically');
      debugPrint('ℹ️ [FCM Background] Skipping local heads-up AND sound to prevent duplication');
      debugPrint('✅ [FCM] Background notification handled by OS (no action needed)');
      // JANGAN play sound atau show heads-up - OS sudah menanganinya
      return;
    }

    // Jika tidak ada notification payload, tampilkan local heads-up
    // Ini hanya terjadi jika FCM hanya mengirim data field tanpa notification field
    debugPrint('📱 [FCM Background] No notification payload - showing local heads-up');
    
    // Play sound
    SoundService.playNotificationSound();
    
    // Show heads-up notification
    // Deduplication akan ditangani oleh LocalNotificationsService menggunakan messageId/notificationId dari payload
    await LocalNotificationsService.showHeadsUp(
      title: title,
      body: body,
      payload: payload,
    );
    
    debugPrint('✅ [FCM] Background notification displayed');
  } else {
    debugPrint('⚠️ [FCM Background] ❌ Message received but no title/body found!');
  }
}

class FCMService {
  static final FirebaseMessaging _messaging = FirebaseMessaging.instance;
  static String? _fcmToken;

  /// Initialize FCM
  static Future<void> initialize() async {
    try {
      // Request permission
      NotificationSettings settings = await _messaging.requestPermission(
        alert: true,
        badge: true,
        sound: true,
        provisional: false,
      );

      if (settings.authorizationStatus == AuthorizationStatus.authorized) {
        debugPrint('✅ [FCM] User granted permission');
      } else if (settings.authorizationStatus == AuthorizationStatus.provisional) {
        debugPrint('⚠️ [FCM] User granted provisional permission');
      } else {
        debugPrint('❌ [FCM] User declined or has not accepted permission');
        return;
      }

      // Get FCM token
      _fcmToken = await _messaging.getToken();
      debugPrint('🔑 [FCM] Token: $_fcmToken');

      // Listen for token refresh
      _messaging.onTokenRefresh.listen((newToken) {
        _fcmToken = newToken;
        debugPrint('🔄 [FCM] Token refreshed: $newToken');
        // Kirim token baru ke backend
        _sendTokenToBackend(newToken);
      });

      // Setup foreground message handler
      FirebaseMessaging.onMessage.listen((RemoteMessage message) {
        debugPrint('📨 [FCM] Foreground message received: ${message.messageId}');
        _handleForegroundMessage(message);
      });

      // Setup background message handler
      FirebaseMessaging.onBackgroundMessage(firebaseMessagingBackgroundHandler);

      // Handle notification tap (when app is in background/terminated)
      FirebaseMessaging.onMessageOpenedApp.listen((RemoteMessage message) {
        debugPrint('👆 [FCM] Notification tapped: ${message.messageId}');
        _handleNotificationTap(message);
      });

      // Check if app was opened from terminated state
      RemoteMessage? initialMessage = await _messaging.getInitialMessage();
      if (initialMessage != null) {
        debugPrint('🚀 [FCM] App opened from terminated state');
        _handleNotificationTap(initialMessage);
      }

    } catch (e) {
      debugPrint('❌ [FCM] Initialization error: $e');
    }
  }

  /// Handle foreground message
  /// Handler ini akan aktif di SEMUA halaman karena di-initialize di main.dart
  static void _handleForegroundMessage(RemoteMessage message) async {
    debugPrint('📨 [FCM] ========== FOREGROUND MESSAGE RECEIVED ==========');
    String currentRoleFg = '';
    debugPrint('📨 [FCM] Message ID: ${message.messageId}');
    debugPrint('📨 [FCM] Message data: ${message.data}');
    debugPrint('📨 [FCM] Message notification: ${message.notification?.title} - ${message.notification?.body}');
    debugPrint('📨 [FCM] Message sentTime: ${message.sentTime}');
    debugPrint('📨 [FCM] Message from: ${message.from}');
    
    // Filter: Cek apakah notifikasi ditujukan untuk user yang sedang login
    // Gunakan cache untuk menghindari API call berulang
    String? currentUserId;
    String? currentUserRole;
    
    try {
      final userInfo = await _UserInfoCache.getUserInfo();
      currentUserId = userInfo['userId'];
      currentUserRole = userInfo['role'];
      currentRoleFg = currentUserRole ?? '';
      
      debugPrint('🔍 [FCM] Current user: $currentUserId, role: $currentUserRole');
    } catch (e) {
      debugPrint('⚠️ [FCM] Error getting user info from cache: $e');
      // Continue dengan null values, akan di-handle di filtering logic
    }
    
    // Cek to_user_id atau to_user_ids
    final toUserId = message.data['to_user_id'] as String? ?? '';
    final toUserIds = message.data['to_user_ids'] as String? ?? '';
    final toRole = message.data['to_role'] as String? ?? '';
    
    debugPrint('🔍 [FCM] Notification target - to_user_id: $toUserId, to_user_ids: $toUserIds, to_role: $toRole');
    
    // Filter: Skip jika notifikasi tidak ditujukan untuk user ini
    bool shouldShow = false;
    bool shouldFilter = false; // Flag untuk menentukan apakah perlu filter atau tidak
    
    // Jika user info tidak tersedia, skip filtering (tampilkan semua untuk backward compatibility)
    if (currentUserId == null && currentUserRole == null) {
      debugPrint('⚠️ [FCM] User info not available, showing notification (backward compatibility)');
      shouldShow = true;
      shouldFilter = false;
    } else {
      // Cek to_user_id (untuk single user notification)
      if (toUserId.isNotEmpty) {
        shouldFilter = true;
        if (currentUserId != null && toUserId == currentUserId) {
          shouldShow = true;
          debugPrint('✅ [FCM] Notification is for current user (to_user_id match)');
        } else {
          debugPrint('❌ [FCM] Notification is NOT for current user (to_user_id mismatch: $toUserId vs $currentUserId)');
          return;
        }
      }
      // Cek to_user_ids (untuk multiple users notification)
      else if (toUserIds.isNotEmpty) {
        shouldFilter = true;
        if (currentUserId != null) {
          final userIdsList = toUserIds.split(',').map((id) => id.trim()).toList();
          if (userIdsList.contains(currentUserId)) {
            shouldShow = true;
            debugPrint('✅ [FCM] Notification is for current user (to_user_ids match)');
          } else {
            debugPrint('❌ [FCM] Notification is NOT for current user (to_user_ids mismatch)');
            return;
          }
        } else {
          debugPrint('⚠️ [FCM] Current userId not available, showing notification (backward compatibility)');
          shouldShow = true;
        }
      }
      // Cek to_role (untuk role-based notification)
      else if (toRole.isNotEmpty) {
        shouldFilter = true;
        if (currentUserRole != null && currentUserRole!.isNotEmpty) {
          // Normalize role untuk comparison - handle berbagai format
          final normalizedToRole = _normalizeRole(toRole);
          final normalizedCurrentRole = _normalizeRole(currentUserRole!);
          
          debugPrint('🔍 [FCM] Role comparison: "$normalizedToRole" vs "$normalizedCurrentRole"');
          
          if (normalizedToRole == normalizedCurrentRole) {
            shouldShow = true;
            debugPrint('✅ [FCM] Notification is for current role (to_role match)');
          } else {
            debugPrint('❌ [FCM] Notification is NOT for current role (to_role mismatch: $normalizedToRole vs $normalizedCurrentRole)');
            return;
          }
        } else {
          debugPrint('⚠️ [FCM] Current user role not available, showing notification (backward compatibility)');
          shouldShow = true;
        }
      }
      // Jika tidak ada filter, tampilkan (backward compatibility)
      else {
        shouldShow = true;
        debugPrint('⚠️ [FCM] No target filter found, showing notification (backward compatibility)');
      }
    }
    
    if (shouldFilter && !shouldShow) {
      debugPrint('❌ [FCM] Notification filtered out - not for current user/role');
      return;
    }
    
    String title = '';
    String body = '';
    String? payload;
    
    final hasNotificationPayload = message.notification != null;
    // Prioritas 1: Gunakan notification field jika ada (standard FCM)
    if (hasNotificationPayload) {
      title = message.notification?.title ?? '';
      body = message.notification?.body ?? '';
      payload = message.data['payload'] as String?;
      debugPrint('📨 [FCM] ✅ Using notification field - title: "$title", body: "$body", payload: "$payload"');
    } 
    // Prioritas 2: Gunakan data field sebagai fallback
    else if (message.data.isNotEmpty) {
      title = message.data['title'] as String? ?? message.data['notification.title'] as String? ?? 'Notification';
      body = message.data['body'] as String? ?? message.data['content'] as String? ?? message.data['notification.body'] as String? ?? '';
      payload = message.data['payload'] as String?;
      debugPrint('📨 [FCM] ✅ Using data field - title: "$title", body: "$body", payload: "$payload"');
    }

    // Fallback khusus return-approved (pengembalian mobil disetujui)
    try {
      final type = (message.data['type'] ??
              message.data['notification_type'] ??
              message.data['event_type'] ??
              '')
          .toString()
          .toLowerCase();
      final titleLower = title.toLowerCase();
      final bodyLower = body.toLowerCase();
    final isReturnApproved = type.contains('return_approved') ||
        type.contains('return-approved') ||
        type.contains('return_approval') ||
        titleLower.contains('pengembalian mobil') ||
        bodyLower.contains('pengembalian mobil');
    
    final isReturnRequest = type == 'return_request' || 
        type.contains('return-request') || 
        (titleLower == 'pengembalian mobil' && !isReturnApproved);

    if (isReturnApproved) {
      if (title.isEmpty) {
        title = 'Pengembalian Mobil Disetujui';
      }
      if (body.isEmpty) {
        final who = message.data['approver_name']?.toString() ??
            message.data['approved_by_name']?.toString() ??
            '';
        body = who.isNotEmpty
            ? 'Pengembalian mobil telah disetujui oleh $who'
            : 'Pengembalian mobil Anda telah disetujui';
      }
      if (payload == null || payload!.isEmpty) {
        final role = currentRoleFg.toLowerCase().trim();
        final isDriver = role.contains('driver') || role.contains('pengemudi');
        final permintaanId = (message.data['request_id'] ??
                message.data['permintaan_id'] ??
                message.data['trip_id'] ??
                '')
            .toString();
        final pengajuanId =
            (message.data['pengajuan_id'] ?? message.data['trip_id'] ?? '')
                .toString();

        if (isDriver && permintaanId.isNotEmpty) {
          payload = 'target=return_approved;id=$permintaanId;role=driver';
        } else if (!isDriver && pengajuanId.isNotEmpty) {
          payload = 'target=return_approved;id=$pengajuanId;role=employee';
        } else if (permintaanId.isNotEmpty) {
          // fallback ke return_approved jika id tersedia
          payload = 'target=return_approved;id=$permintaanId;role=driver';
        } else if (pengajuanId.isNotEmpty) {
          payload = 'target=return_approved;id=$pengajuanId;role=employee';
        }
      }
    } else if (isReturnRequest) {
      if (title.isEmpty) {
        title = 'Pengembalian Mobil';
      }
      if (payload == null || payload!.isEmpty) {
        final id = (message.data['related_id'] ?? 
                    message.data['id'] ?? 
                    message.data['trip_id'] ?? 
                    '').toString();
        if (id.isNotEmpty) {
          payload = 'target=return_pending_detail;id=$id';
        }
      }
    }
    } catch (_) {}
    
    // Hanya tampilkan jika ada title atau body
    if (title.isNotEmpty || body.isNotEmpty) {
      // PERBAIKAN: Di foreground, OS tidak menampilkan notifikasi secara otomatis
      // Jadi kita perlu menampilkan local heads-up
      // Deduplication akan ditangani oleh LocalNotificationsService menggunakan notificationId dari payload
      // Ini mencegah duplikasi meskipun FCM message memiliki notification field
      debugPrint('📱 [FCM] Showing local heads-up notification (foreground): "$title"');
      
      debugPrint('🔔 [FCM] Playing notification sound...');
      // Play sound
      SoundService.playNotificationSound();

      // Show heads-up notification
      // Ini akan muncul di SEMUA halaman karena FCM listener global
      // Deduplication akan ditangani oleh LocalNotificationsService menggunakan messageId/notificationId
      // CRITICAL: Deduplication menggunakan notificationId dari payload untuk mencegah duplikasi
      // meskipun FCM message memiliki notification field
      LocalNotificationsService.showHeadsUp(
        title: title,
        body: body,
        payload: payload,
      );
      
      debugPrint('✅ [FCM] Foreground notification displayed successfully: "$title"');
    } else {
      debugPrint('⚠️ [FCM] ❌ Foreground message received but no title/body found!');
      debugPrint('⚠️ [FCM] Message data keys: ${message.data.keys.toList()}');
      debugPrint('⚠️ [FCM] Message notification: ${message.notification}');
    }
      debugPrint('📨 [FCM] ================================================');
  }

  /// Handle notification tap
  static void _handleNotificationTap(RemoteMessage message) {
    final payload = message.data['payload'] as String?;
    debugPrint('👆 [FCM] Notification tapped, payload: $payload');
    if (payload != null && payload.isNotEmpty) {
      debugPrint('👆 [FCM] Handling payload: $payload');
      NavigationService.handleNotificationPayload(payload);
    } else {
      debugPrint('⚠️ [FCM] No payload found in notification');
    }
  }

  /// Get current FCM token
  static String? get token => _fcmToken;

  /// Send FCM token to backend
  static Future<void> _sendTokenToBackend(String token) async {
    try {
      ensureApiInitialized();
      debugPrint('📤 [FCM] Sending token to /users/fcm-token endpoint...');
      final response = await dio.post(
        '/users/fcm-token',
        data: {'fcm_token': token},
      );
      if (response.statusCode == 200) {
        debugPrint('✅ [FCM] Token successfully saved to backend');
        debugPrint('✅ [FCM] Token (first 30 chars): ${token.substring(0, 30)}...');
      } else {
        debugPrint('⚠️ [FCM] Backend returned status: ${response.statusCode}');
      }
    } catch (e) {
      debugPrint('❌ [FCM] Failed to send token to backend: $e');
      if (e is DioException) {
        debugPrint('❌ [FCM] Dio error: ${e.response?.statusCode} - ${e.response?.data}');
      }
    }
  }

  /// Send FCM token to backend (public method)
  static Future<void> sendTokenToBackend(String? userId) async {
    debugPrint('📤 [FCM] Preparing to send token to backend for user: $userId');
    if (_fcmToken == null) {
      debugPrint('⏳ [FCM] Token not ready, waiting...');
      // Wait a bit for token to be ready
      await Future.delayed(const Duration(seconds: 2));
      _fcmToken = await _messaging.getToken();
      debugPrint('🔑 [FCM] Token retrieved: ${_fcmToken?.substring(0, 20)}...');
    }
    if (_fcmToken != null) {
      debugPrint('📤 [FCM] Sending token to backend...');
      await _sendTokenToBackend(_fcmToken!);
    } else {
      debugPrint('❌ [FCM] Token is still null, cannot send to backend');
    }
  }

  /// Delete FCM token (on logout)
  static Future<void> deleteToken() async {
    try {
      // Hapus token dari device
      await _messaging.deleteToken();
      _fcmToken = null;
      debugPrint('🗑️ [FCM] Token deleted from device');
      
      // Clear user info cache
      _UserInfoCache.clearCache();
      debugPrint('🗑️ [FCM] User info cache cleared');
      
      // Hapus token dari database backend
      try {
        ensureApiInitialized();
        final response = await dio.delete('/users/fcm-token');
        if (response.statusCode == 200) {
          debugPrint('✅ [FCM] Token removed from backend');
        }
      } catch (e) {
        debugPrint('⚠️ [FCM] Failed to remove token from backend: $e');
        // Continue even if backend call fails
      }
    } catch (e) {
      debugPrint('❌ [FCM] Failed to delete token: $e');
    }
  }
  
  /// Update user info cache (call setelah login berhasil)
  static void updateUserInfoCache(String? userId, String? role) {
    _UserInfoCache.updateCache(userId, role);
    debugPrint('💾 [FCM] User info cache updated: userId=$userId, role=$role');
  }
  
  /// Clear user info cache (call saat logout)
  static void clearUserInfoCache() {
    _UserInfoCache.clearCache();
    debugPrint('🗑️ [FCM] User info cache cleared');
  }
}

