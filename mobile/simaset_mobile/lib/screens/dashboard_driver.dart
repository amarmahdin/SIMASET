import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'dart:convert';
import '../services/api.dart';
import '../services/notification_service.dart';
import '../services/message_service.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import '../services/local_notifications_service.dart';
import 'notifications.dart';
import 'messages.dart';
import 'permintaan_detail.dart';
import 'driver_inspection.dart';
import 'reimburse.dart';
import 'driver_history.dart';
import 'driver_return.dart';
import 'profile.dart';
import 'driver_wallet_history.dart';
import 'driver_car_history.dart';
import 'driver_advance.dart';
import 'employee_wallet_expense.dart';

class DriverDashboard extends StatefulWidget {
  const DriverDashboard({super.key});

  @override
  State<DriverDashboard> createState() => _DriverDashboardState();
}

class _DriverDashboardState extends State<DriverDashboard> {
  int _selectedIndex = 0;
  String userName = 'Driver';
  String? userRole;
  String? userId;

  // Stats
  int totalTrips = 0;
  int activeTrips = 0;
  int totalReimburse = 0;
  int pendingReimburse = 0;
  String driverStatus = 'Available';

  bool _loadingUser = true;
  bool _loadingStats = false;
  List<dynamic> _recentTrips = [];
  Map<String, dynamic>? _currentTrip;
  String? _approvedInspectionStatus; // none | pending | rejected | approved

  int _unreadNotificationCount = 0;
  bool _loadingNotifications = false;
  int _messageCount = 0;
  bool _loadingMessages = false;
  double _walletBalance = 0;
  double _advanceBalance = 0;
  bool _loadingWallet = false;
  bool _loadingAdvance = false;
  bool _listenersInitialized = false;
  bool _postFrameCallbackRegistered = false;
  // Store callback references untuk bisa dihapus saat re-register
  final Map<String, Function(dynamic)> _socketCallbacks = {};

  String _formatRupiah(num value) {
    final formatter = NumberFormat.decimalPattern('id_ID');
    return 'Rp. ${formatter.format(value.round())}';
  }

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadUserData();
    _loadNotificationCount();
    _loadMessageCount();
    _loadWalletInfo();
    _loadAdvanceInfo();
    _setupSocketListeners();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Note: _loadDriverStats() is already called in _loadUserData() after userId is set
    // This didChangeDependencies is mainly for safety, but not needed since we call it in _loadUserData
    // Setup socket listeners setelah dependencies berubah (untuk Hot Reload)
    // Reset flag dulu agar listeners bisa terdaftar ulang setelah Hot Reload
    _listenersInitialized = false;
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // Hapus semua listener saat widget di-destroy
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🗑️ [Dashboard Driver] Removing socket listeners on dispose...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    // Reset flag agar listeners bisa terdaftar ulang setelah Hot Reload
    _listenersInitialized = false;
    _postFrameCallbackRegistered = false;
    super.dispose();
  }

  void _setupSocketListeners() {
    // Hapus listener lama sebelum menambahkan yang baru (untuk menghindari duplikasi setelah Hot Reload)
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🔄 [Dashboard Driver] Removing old socket listeners before re-registering...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    
    // Setelah Hot Reload, callback references mungkin hilang tapi flag masih true
    // Jadi kita selalu register ulang untuk memastikan callback menggunakan context yang fresh
    if (_listenersInitialized && _socketCallbacks.isEmpty) {
      debugPrint('⚠️ [Dashboard Driver] Listeners were initialized but callbacks lost (Hot Reload?), re-registering...');
      // Reset flag agar listener terdaftar ulang
      _listenersInitialized = false;
    }
    
    // Skip jika sudah terdaftar dan callbacks masih ada (tidak perlu re-register)
    if (_listenersInitialized && _socketCallbacks.isNotEmpty) {
      debugPrint('⏭️ [Dashboard Driver] Socket listeners already initialized with callbacks, skipping...');
      return;
    }
    
    // Set flag setelah listener lama dihapus
    _listenersInitialized = true;
    debugPrint('👂 [Dashboard Driver] Setting up socket listeners...');
    
    // Driver status updates
    final driverStatusUpdatedCallback = (data) {
      debugPrint('🔄 [Driver Dashboard] Received driver-status-updated: $data');
      if (mounted && data is Map && data['userId']?.toString() == userId) {
        setState(() {
          driverStatus =
              data['status']?.toString().replaceAll('_', ' ') ?? 'Available';
        });
        _loadDriverStats();
      }
    };
    SocketService.on('driver-status-updated', driverStatusUpdatedCallback);
    _socketCallbacks['driver-status-updated'] = driverStatusUpdatedCallback;

    // Request updates
    final requestUpdatedCallback = (data) {
      debugPrint('🔄 [Driver Dashboard] Received request-updated: $data');
      if (mounted) {
        _loadDriverStats();
        try {
          if (data is Map && (userId ?? '').isNotEmpty) {
            final did = (data['driver_id'] ?? data['driverId'] ?? '')
                .toString();
            String didAlt = '';
            if (didAlt.isEmpty && data['driver'] is Map) {
              didAlt = ((data['driver']['uuid'] ?? data['driver']['id']) ?? '')
                  .toString();
            }
            if (didAlt.isEmpty && data['permintaan'] is Map) {
              final drv = data['permintaan']['driver'];
              if (drv is Map) {
                didAlt = ((drv['uuid'] ?? drv['id']) ?? '').toString();
              } else {
                didAlt =
                    ((data['permintaan']['driver_id'] ??
                                data['permintaan']['driverId']) ??
                            '')
                        .toString();
              }
            }
            final driverMatch =
                (did.isNotEmpty && did == userId) ||
                (didAlt.isNotEmpty && didAlt == userId);
            if (driverMatch) {
              String reqId =
                  (data['permintaan_id'] ??
                          data['request_id'] ??
                          (data['permintaan'] is Map
                              ? (data['permintaan']['uuid'] ??
                                    data['permintaan']['id'])
                              : null) ??
                          (data['pengajuan'] is Map
                              ? (data['pengajuan']['request_id'] ??
                                    data['pengajuan']['permintaan_id'])
                              : null) ??
                          '')
                      .toString();
              String pengajuanId =
                  (data['pengajuan_id'] ??
                          data['pengajuan_uuid'] ??
                          (data['pengajuan'] is Map
                              ? (data['pengajuan']['uuid'] ??
                                    data['pengajuan']['id'])
                              : null) ??
                          '')
                      .toString();
              // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
            }
          }
        } catch (_) {}
      }
    };
    SocketService.on('request-updated', requestUpdatedCallback);
    _socketCallbacks['request-updated'] = requestUpdatedCallback;

    final driverAssignedCallback = (data) {
      debugPrint('🚗 [Driver Dashboard] Received driver-assigned: $data');
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        _loadDriverStats();
      }
    };
    SocketService.on('driver-assigned', driverAssignedCallback);
    _socketCallbacks['driver-assigned'] = driverAssignedCallback;

    final requestRejectedCallback = (data) {
      debugPrint('❌ [Driver Dashboard] Received request-rejected: $data');
      if (mounted) {
        _loadDriverStats();
      }
    };
    SocketService.on('request-rejected', requestRejectedCallback);
    _socketCallbacks['request-rejected'] = requestRejectedCallback;

    final returnRequestCallback = (data) {
      debugPrint('🔙 [Driver Dashboard] Received return-request: $data');
      if (mounted) {
        _loadDriverStats();
      }
    };
    SocketService.on('return-request', returnRequestCallback);
    _socketCallbacks['return-request'] = returnRequestCallback;

    final returnApprovedCallback = (data) {
      debugPrint('✅ [Driver Dashboard] Received return-approved: $data');
      if (mounted) {
        _loadDriverStats();
      }
    };
    SocketService.on('return-approved', returnApprovedCallback);
    _socketCallbacks['return-approved'] = returnApprovedCallback;

    final reimburseUpdatedCallback = (data) {
      debugPrint('💰 [Driver Dashboard] Received reimburse-updated: $data');
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        _loadDriverStats();
        _loadWalletInfo();
        _loadAdvanceInfo();
      }
    };
    SocketService.on('reimburse-updated', reimburseUpdatedCallback);
    _socketCallbacks['reimburse-updated'] = reimburseUpdatedCallback;

    // Listen to advance-updated event untuk refresh advance balance
    final advanceUpdatedCallback = (data) {
      debugPrint('💰 [Driver Dashboard] Received advance-updated: $data');
      if (mounted) {
        // Refresh advance info saat ada perubahan (approve advance atau pengurangan remaining_amount)
        _loadAdvanceInfo();
        _loadWalletInfo();
      }
    };
    SocketService.on('advance-updated', advanceUpdatedCallback);
    _socketCallbacks['advance-updated'] = advanceUpdatedCallback;

    // Listen to wallet-updated event untuk refresh wallet balance
    final walletUpdatedCallback = (data) {
      debugPrint('💰 [Driver Dashboard] Received wallet-updated: $data');
      if (mounted) {
        // Refresh wallet info saat ada perubahan (topup atau reimburse approve)
        _loadWalletInfo();
      }
    };
    SocketService.on('wallet-updated', walletUpdatedCallback);
    _socketCallbacks['wallet-updated'] = walletUpdatedCallback;

    // Notifications
    // FCM menangani heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
    // Socket.IO listener hanya untuk refresh badge count dan data update
    final newNotificationCallback = (data) {
      debugPrint('🔔 [Driver Dashboard] Received new-notification: $data');
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        String type = '';
        String title = '';
        String body = '';
        String payload = 'target=notifications';
        
        try {
          if (data is Map) {
            type = (data['type']?.toString() ?? '').toLowerCase();
            title = (data['title'] ?? '').toString();
            body = (data['content'] ?? '').toString();
            
            // Extract data for navigation
            final rawData = data['data'];
            Map<String, dynamic> notificationData = {};
            if (rawData is Map) {
              notificationData = rawData as Map<String, dynamic>;
            } else if (rawData is String) {
              try {
                final decoded = jsonDecode(rawData);
                if (decoded is Map) {
                  notificationData = Map<String, dynamic>.from(decoded);
                }
              } catch (_) {}
            }
            
            // Determine payload based on notification type
            if (type == 'inspection_rejected') {
              final tripId = (notificationData['related_id'] ??
                      notificationData['trip_id'] ??
                      notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (tripId.isNotEmpty) {
                payload = 'target=driver_inspection;tripId=$tripId';
              }
            } else if (type == 'inspection_pending') {
              final tripId = (notificationData['related_id'] ??
                      notificationData['trip_id'] ??
                      notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (tripId.isNotEmpty) {
                payload = 'target=driver_inspection;tripId=$tripId';
              }
            } else if (type.contains('reimburse')) {
              final reimburseId = (notificationData['reimburse_id'] ??
                      notificationData['reimburse_uuid'] ??
                      (type.contains('reimburse') ? notificationData['id'] : null) ??
                      '')
                  .toString();
              if (reimburseId.isNotEmpty && (type == 'reimburse_rejected' || type.contains('rejected'))) {
                payload = 'target=reimburse_resubmit;reimburseId=$reimburseId';
              } else if (reimburseId.isNotEmpty) {
                payload = 'target=reimburse_detail;id=$reimburseId';
              }
            } else if (type.contains('advance')) {
              final advanceId = (notificationData['advance_id'] ??
                      notificationData['advance_uuid'] ??
                      (type.contains('advance') ? notificationData['id'] : null) ??
                      '')
                  .toString();
              if (advanceId.isNotEmpty) {
                payload = 'target=advance_detail;id=$advanceId';
              }
            } else if (type == 'wallet_topup') {
              final topupId = (notificationData['transaction_id'] ??
                      notificationData['id'] ??
                      notificationData['topup_id'] ??
                      '')
                  .toString();
              if (topupId.isNotEmpty) {
                payload = 'target=wallet_topup_detail;id=$topupId';
              }
            } else {
              final isDriverAssignment =
                  type.contains('driver_assigned') ||
                  type.contains('driver_selected') ||
                  (type.contains('driver') && type.contains('assigned'));
              if (isDriverAssignment) {
                final reqId = (notificationData['permintaan_id'] ??
                        notificationData['request_id'] ??
                        notificationData['pengajuan_id'] ??
                        notificationData['pengajuan_uuid'] ??
                        '')
                    .toString();
                if (reqId.isNotEmpty) {
                  payload = 'target=permintaan_detail;id=$reqId';
                }
              } else {
                final pengajuanId = (notificationData['pengajuan_id'] ??
                        notificationData['pengajuan_uuid'] ??
                        '')
                    .toString();
                if (pengajuanId.isNotEmpty) {
                  payload = 'target=pengajuan_detail;id=$pengajuanId';
                }
              }
            }
            
            final isDriverAssignment =
                type.contains('driver_assigned') ||
                type.contains('driver_selected') ||
                (type.contains('driver') && type.contains('assigned'));
            // Gunakan title dan body dari backend (sama dengan yang ditampilkan di halaman notifikasi)
            // Fallback hanya jika benar-benar kosong (untuk keamanan)
            if (title.trim().isEmpty) {
              title = 'Notifikasi Baru';
            }
            if (body.trim().isEmpty) {
              body = 'Ada notifikasi baru untuk Anda';
            }
          }
        } catch (_) {
          // Jika terjadi error parsing, gunakan fallback minimal
          if (title.trim().isEmpty) {
            title = 'Notifikasi Baru';
          }
          if (body.trim().isEmpty) {
            body = 'Ada notifikasi baru untuk Anda';
          }
        }
        
        // FCM menangani semua heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
        // Socket.IO listener hanya untuk refresh badge count dan data update
        // Tidak perlu menampilkan heads-up di sini karena FCM sudah menanganinya
        
        _loadNotificationCount();
        
        // Refresh data when relevant notifications arrive
        if (type == 'wallet_topup') {
          _loadWalletInfo();
        } else if (type == 'advance_approved' || type == 'advance_rejected') {
          _loadAdvanceInfo();
          _loadWalletInfo();
        } else if (type.contains('reimburse')) {
          _loadDriverStats();
          _loadWalletInfo();
          _loadAdvanceInfo();
        } else if (type == 'driver_assigned' || 
                   type == 'request_approved' || 
                   type == 'request_rejected' ||
                   type == 'inspection_pending' ||
                   type == 'inspection_rejected') {
          debugPrint('🔄 [Driver Dashboard] Refreshing driver stats after notification type: $type');
          _loadDriverStats();
        }
      }
    };
    SocketService.on('new-notification', newNotificationCallback);
    _socketCallbacks['new-notification'] = newNotificationCallback;

    final notificationDeletedCallback = (data) {
      debugPrint('🗑️ [Driver Dashboard] Received notification-deleted: $data');
      if (mounted) {
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-deleted', notificationDeletedCallback);
    _socketCallbacks['notification-deleted'] = notificationDeletedCallback;

    // Listen to notification-updated event - update count when notification is marked as read
    final notificationUpdatedCallback = (data) {
      debugPrint('✅ [Driver Dashboard] Received notification-updated event: $data');
      if (mounted) {
        // Refresh notification count after mark as read
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-updated', notificationUpdatedCallback);
    _socketCallbacks['notification-updated'] = notificationUpdatedCallback;

    // Messages
    final newMessageCallback = (data) {
      debugPrint('📨 [Driver Dashboard] Received new-message: $data');
      if (mounted) {
        // Skip inspection_rejected - it has its own dedicated listener
        if (data is Map) {
          final t = (data['type'] ?? data['message_type'] ?? '')
              .toString()
              .toLowerCase();
          if (t == 'inspection_rejected') {
            // Skip - handled by inspection-rejected listener
            _loadMessageCount();
            return;
          }
        }
        
        // SKIP heads-up untuk new-message karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Driver] Skipping heads-up for new-message (handled by FCM)');
        _loadMessageCount();
        return;
        
        // KODE DI BAWAH INI TIDAK AKAN DIEKSEKUSI (untuk referensi saja)
        /*
        SoundService.playNotificationSound();
        String title = 'Pesan Baru';
        String body = 'Anda menerima pesan baru';
        String payload = 'target=messages';
        try {
          if (data is Map) {
            final t = (data['type'] ?? data['message_type'] ?? '')
                .toString()
                .toLowerCase();
            title = (data['title'] ?? '').toString();
            body = (data['content'] ?? '').toString();
            
            // Prepare payload based on message type
            if (t == 'otp') {
              if (title.trim().isEmpty) {
                title = 'Kode OTP Peminjaman Mobil';
              }
              if (body.trim().isEmpty) {
                body = 'Masukan Kode OTP untuk meminjam mobil';
              }
              // Navigate to OTP dialog
              final parsedData = data['data'];
              final pengajuanId = parsedData is Map
                  ? (parsedData['pengajuan_id'] ?? '').toString()
                  : (data['pengajuan_id'] ?? '').toString();
              if (pengajuanId.isNotEmpty) {
                payload = 'target=otp_dialog;pengajuanId=$pengajuanId';
              }
            } else if (t == 'reject_feedback' || t.contains('reject')) {
              if (title.trim().isEmpty) {
                title = 'Pengajuan Ditolak';
              }
              if (body.trim().isEmpty) {
                final parsedData = data['data'];
                String reason = '';
                if (parsedData is Map) {
                  reason = (parsedData['rejection_reason'] ?? 
                           parsedData['feedback'] ?? 
                           data['reason'] ?? 
                           data['alasan'] ?? 
                           data['reject_reason'] ?? 
                           '').toString();
                } else {
                  reason = ((data['reason'] ??
                              data['alasan'] ??
                              data['reject_reason'] ??
                              data['feedback']) ??
                          '')
                      .toString();
                }
                body = reason.isNotEmpty
                    ? 'Pengajuan Anda telah ditolak ($reason)'
                    : 'Pengajuan Anda telah ditolak';
              }
              // Navigate based on what was rejected
              final parsedData = data['data'];
              if (parsedData is Map) {
                final reimburseId = (parsedData['reimburse_id'] ?? '').toString();
                final advanceId = (parsedData['advance_id'] ?? '').toString();
                final pengajuanId = (parsedData['pengajuan_id'] ?? '').toString();
                
                if (reimburseId.isNotEmpty) {
                  payload = 'target=reimburse_resubmit;reimburseId=$reimburseId';
                } else if (advanceId.isNotEmpty) {
                  payload = 'target=advance_resubmit;advanceId=$advanceId';
                } else if (pengajuanId.isNotEmpty) {
                  payload = 'target=permintaan_edit;id=$pengajuanId';
                }
              }
            } else if (t == 'inter_department') {
              final messageUuid = (data['uuid'] ?? data['message_uuid'] ?? '').toString();
              if (messageUuid.isNotEmpty) {
                payload = 'target=message_detail;uuid=$messageUuid';
              }
            } else if (t == 'broadcast') {
              final parsedData = data['data'];
              final announcementId = parsedData is Map
                  ? (parsedData['announcement_id'] ?? '').toString()
                  : (data['announcement_id'] ?? '').toString();
              if (announcementId.isNotEmpty) {
                payload = 'target=announcement_detail;id=$announcementId';
              }
            } else if (t == 'payment_reminder') {
              final parsedData = data['data'];
              final paymentId = parsedData is Map
                  ? (parsedData['payment_id'] ?? '').toString()
                  : (data['payment_id'] ?? '').toString();
              if (paymentId.isNotEmpty) {
                payload = 'target=payment_detail;id=$paymentId';
              }
            }
          }
        } catch (_) {}
        if (title.trim().isEmpty) title = 'Pesan Baru';
        if (body.trim().isEmpty) body = 'Anda menerima pesan baru';
        LocalNotificationsService.showHeadsUp(
          title: title,
          body: body,
          payload: payload,
        );
        _loadMessageCount();
        */
      }
    };

    final inspectionRejectedCallback = (data) async {
      debugPrint('❌ [Driver Dashboard] Received inspection-rejected: $data');
      if (mounted) {
        // SKIP heads-up untuk inspection-rejected karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk inspection_rejected dari DriverInspection.js dan createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Driver] Skipping heads-up for inspection-rejected (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('inspection-rejected', inspectionRejectedCallback);
    _socketCallbacks['inspection-rejected'] = inspectionRejectedCallback;

    final messageDeletedCallback = (data) {
      debugPrint('🗑️ [Driver Dashboard] Received message-deleted: $data');
      if (mounted) {
        _loadMessageCount();
      }
    };
    SocketService.on('message-deleted', messageDeletedCallback);
    _socketCallbacks['message-deleted'] = messageDeletedCallback;

    // Listen to message-updated event - update count when message is marked as read
    final messageUpdatedCallback = (data) {
      debugPrint('✅ [Driver Dashboard] Received message-updated event: $data');
      if (mounted) {
        // Refresh message count after mark as read
        _loadMessageCount();
      }
    };
    SocketService.on('message-updated', messageUpdatedCallback);
    _socketCallbacks['message-updated'] = messageUpdatedCallback;
    
    debugPrint('✅ [Dashboard Driver] Socket listeners registered: ${_socketCallbacks.keys.toList()}');
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final userData = res.data as Map<String, dynamic>;
      final roleRaw = userData['role'] ?? userData['Role']?['name'] ?? '';
      final role = roleRaw.toString();
      final roleLower = role.toLowerCase();
      final id = userData['uuid']?.toString() ?? '';

      setState(() {
        userName = (userData['name'] ?? 'Driver').toString();
        userRole = roleLower;
        userId = id;
        _loadingUser = false;
      });

      // Connect socket after user data loaded
      if (role.isNotEmpty && id.isNotEmpty) {
        if (!SocketService.isConnected) {
          await SocketService.connect(role, id);
          // Setup socket listeners setelah socket terhubung
          _listenersInitialized = false;
          _setupSocketListeners();
        } else {
          SocketService.updateRoom(role, id);
          // Setup socket listeners setelah socket terhubung
          _listenersInitialized = false;
          _setupSocketListeners();
        }
        // Wait a bit for socket to connect
        await Future.delayed(const Duration(milliseconds: 300));
      }

      // Load stats after user ID is available
      if (mounted && id.isNotEmpty) {
        // Small delay to ensure state is updated
        Future.delayed(const Duration(milliseconds: 200), () async {
          if (mounted && userId == id && !_loadingStats) {
            debugPrint(
              '🔄 [Driver Dashboard] Calling _loadDriverStats from _loadUserData',
            );
            await _loadDriverStats();
          }
        });
      } else {
        // If no userId, set loading to false immediately
        if (mounted) {
          setState(() => _loadingStats = false);
        }
      }
    } catch (e) {
      debugPrint('❌ [Driver Dashboard] Error loading user data: $e');
      if (mounted) {
        setState(() {
          userName = 'Driver';
          _loadingUser = false;
          _loadingStats = false; // Reset loading stats on error
        });
      }
    }
  }

  Future<void> _loadDriverStats() async {
    if (userId == null || userId!.isEmpty) {
      debugPrint(
        '⚠️ [Driver Dashboard] userId is null or empty, skipping stats load',
      );
      if (mounted) setState(() => _loadingStats = false);
      return;
    }

    if (_loadingStats) {
      debugPrint(
        '⚠️ [Driver Dashboard] Already loading stats, skipping duplicate call',
      );
      return;
    }

    if (!mounted) return;
    setState(() => _loadingStats = true);
    try {
      debugPrint('🔄 [Driver Dashboard] Loading driver stats for: $userId');
      final res = await dio.get('/driver/stats/$userId');
      if (!mounted) return;

      if (res.statusCode == 200) {
        final data = res.data as Map<String, dynamic>;
        if (mounted) {
          setState(() {
            totalTrips = data['totalTrips'] ?? 0;
            activeTrips = data['activeTrips'] ?? 0;
            totalReimburse = (data['totalReimburse'] ?? 0).toInt();
            pendingReimburse = data['pendingReimburse'] ?? 0;
            driverStatus =
                data['status']?.toString().replaceAll('_', ' ') ?? 'Available';

            // Recent trips - filter out "returned" status
            if (data['recentTrips'] != null && data['recentTrips'] is List) {
              final allTrips = data['recentTrips'] as List<dynamic>;
              _recentTrips = allTrips.where((trip) {
                final status = (trip['status'] ?? '').toString().toLowerCase();
                return status != 'returned';
              }).toList();
            } else {
              _recentTrips = [];
            }

            // Current trip
            _currentTrip = data['currentTrip'] as Map<String, dynamic>?;

            debugPrint(
              '✅ [Driver Dashboard] Stats loaded: totalTrips=$totalTrips, activeTrips=$activeTrips, status=$driverStatus',
            );
          });
          // Resolve approved inspection status for button visibility
          await _resolveApprovedInspectionStatus();
        }
      }
    } catch (e) {
      debugPrint('❌ [Driver Dashboard] Error loading stats: $e');
      // Set default values on error to prevent infinite loading
      if (mounted) {
        setState(() {
          totalTrips = 0;
          activeTrips = 0;
          totalReimburse = 0;
          pendingReimburse = 0;
          driverStatus = 'Available';
          _recentTrips = [];
          _currentTrip = null;
        });
      }
    } finally {
      if (mounted) {
        setState(() => _loadingStats = false);
      }
    }
  }

  Future<void> _loadNotificationCount() async {
    if (_loadingNotifications) return;
    setState(() => _loadingNotifications = true);
    try {
      final result = await NotificationService.getNotificationsCount();
      if (mounted) {
        setState(() {
          _unreadNotificationCount = result['unreadCount'] ?? 0;
        });
      }
    } catch (_) {
      // Ignore
    } finally {
      if (mounted) setState(() => _loadingNotifications = false);
    }
  }

  Future<void> _loadMessageCount() async {
    if (_loadingMessages) return;
    setState(() => _loadingMessages = true);
    try {
      final counts = await MessageService.getMessagesCount();
      if (mounted) {
        setState(() {
          _messageCount = counts['unreadCount'] ?? 0;
        });
      }
    } catch (_) {
      // Ignore
    } finally {
      if (mounted) setState(() => _loadingMessages = false);
    }
  }

  Future<void> _loadWalletInfo() async {
    if (_loadingWallet) return;
    setState(() => _loadingWallet = true);
    try {
      final res = await dio.get('/wallet');
      if (!mounted) return;
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        if (mounted) {
          setState(() {
            final balance = data['balance'];
            if (balance is num) {
              _walletBalance = balance.toDouble();
            } else if (balance is String) {
              _walletBalance = double.tryParse(balance) ?? 0.0;
            } else {
              _walletBalance = 0.0;
            }
            _loadingWallet = false;
          });
        }
      }
    } catch (e) {
      debugPrint('Error loading wallet info: $e');
      if (mounted) {
        setState(() {
          _walletBalance = 0.0;
          _loadingWallet = false;
        });
      }
    }
  }

  Future<void> _loadAdvanceInfo() async {
    if (_loadingAdvance) return;
    setState(() => _loadingAdvance = true);
    try {
      final res = await dio.get('/advances');
      if (!mounted) return;
      List<dynamic> advances = [];
      if (res.data is List) {
        advances = res.data as List<dynamic>;
      } else if (res.data is Map) {
        advances = res.data['data'] ?? [];
      }

      double totalAdvance = 0.0;
      for (final advance in advances) {
        if (advance is Map) {
          final status = (advance['status'] ?? '').toString().toLowerCase();
          if (status == 'approved') {
            final remaining =
                advance['remaining_amount'] ?? advance['approved_amount'] ?? 0;
            if (remaining is num) {
              totalAdvance += remaining.toDouble();
            } else if (remaining is String) {
              totalAdvance += double.tryParse(remaining) ?? 0.0;
            }
          }
        }
      }

      if (mounted) {
        setState(() {
          _advanceBalance = totalAdvance;
          _loadingAdvance = false;
        });
      }
    } catch (e) {
      debugPrint('Error loading advance info: $e');
      if (mounted) {
        setState(() {
          _advanceBalance = 0.0;
          _loadingAdvance = false;
        });
      }
    }
  }

  String _getStatusLabel(String? status) {
    if (status == null) return 'Unknown';
    switch (status.toLowerCase()) {
      case 'pending':
        return 'Pending';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      case 'borrowed':
        return 'Borrowed';
      case 'return_pending':
        return 'Return Pending';
      case 'returned':
        return 'Returned';
      default:
        return status;
    }
  }

  Color _getStatusColor(String? status) {
    if (status == null) return Colors.grey;
    switch (status.toLowerCase()) {
      case 'pending':
        return Colors.orange;
      case 'approved':
        return Colors.blue;
      case 'rejected':
        return Colors.red;
      case 'borrowed':
        return Colors.red;
      case 'return_pending':
        return Colors.yellow.shade700;
      case 'returned':
        return Colors.green;
      default:
        return Colors.grey;
    }
  }

  Color _getDriverStatusColor(String status) {
    switch (status.toLowerCase()) {
      case 'available':
        return const Color(0xFF10B981); // Green
      case 'on trip':
      case 'on_trip':
        return const Color(0xFFEF4444); // Red
      case 'busy':
        return const Color(0xFFF59E0B); // Orange/Amber
      case 'off duty':
      case 'off_duty':
        return const Color(0xFF6B7280); // Gray
      default:
        return const Color(0xFF6B7280);
    }
  }

  Color _getDriverStatusBackgroundColor(String status) {
    switch (status.toLowerCase()) {
      case 'available':
        return const Color(0xFF10B981); // Green gradient start
      case 'on trip':
      case 'on_trip':
        return const Color(0xFFEF4444); // Red gradient start
      case 'busy':
        return const Color(0xFFF59E0B); // Orange gradient start
      case 'off duty':
      case 'off_duty':
        return const Color(0xFF6B7280); // Gray gradient start
      default:
        return const Color(0xFF6B7280);
    }
  }

  String _getDriverStatusText(String status) {
    switch (status.toLowerCase()) {
      case 'available':
        return 'Available';
      case 'on trip':
      case 'on_trip':
        return 'On Trip';
      case 'busy':
        return 'Busy';
      case 'off duty':
      case 'off_duty':
        return 'Off Duty';
      default:
        return status;
    }
  }

  IconData _getDriverStatusIcon(String status) {
    switch (status.toLowerCase()) {
      case 'available':
        return Icons.check_circle;
      case 'on trip':
      case 'on_trip':
        return Icons.directions_car;
      case 'busy':
        return Icons.do_not_disturb;
      case 'off duty':
      case 'off_duty':
        return Icons.work_off;
      default:
        return Icons.info;
    }
  }

  bool _hasApprovedTrip() {
    return _recentTrips.any(
      (trip) => (trip['status']?.toString().toLowerCase() == 'approved'),
    );
  }

  bool _hasBorrowedTrip() {
    return _recentTrips.any(
      (trip) => (trip['status']?.toString().toLowerCase() == 'borrowed'),
    );
  }

  Future<String?> _fetchInspectionStatus(String tripId) async {
    try {
      final res = await dio.get('/driver/inspection/$tripId');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final inspectionData = m['data']?['inspectionData'] ?? m['inspectionData'];
        if (inspectionData != null) {
          Map<String, dynamic> parsedData;
          if (inspectionData is String) {
            try {
              parsedData = jsonDecode(inspectionData) as Map<String, dynamic>;
            } catch (_) {
              return null;
            }
          } else if (inspectionData is Map) {
            parsedData = inspectionData as Map<String, dynamic>;
          } else {
            return null;
          }
          final status = (parsedData['inspection_status'] ?? '').toString();
          if (status.isNotEmpty) {
            return status;
          }
        }
      }
    } catch (_) {}
    return null;
  }

  Future<void> _resolveApprovedInspectionStatus() async {
    try {
      final approvedTrip = _recentTrips.firstWhere(
        (trip) => (trip['status']?.toString().toLowerCase() == 'approved'),
        orElse: () => null,
      );
      if (approvedTrip == null) {
        if (mounted) {
          setState(() {
            _approvedInspectionStatus = null;
          });
        }
        return;
      }
      final tripId = (approvedTrip['uuid'] ?? approvedTrip['id'] ?? '')
          .toString();
      if (tripId.isEmpty) return;
      final res = await dio.get('/permintaan/$tripId');
      if (!mounted) return;
      String status = 'none';
      if (res.statusCode == 200) {
        final trip = res.data as Map<String, dynamic>;
        dynamic inspection = trip['inspection_data'] ?? trip['inspectionData'];
        if (inspection != null) {
          try {
            Map<String, dynamic> parsed;
            if (inspection is String) {
              parsed = jsonDecode(inspection) as Map<String, dynamic>;
            } else if (inspection is Map) {
              parsed = inspection as Map<String, dynamic>;
            } else {
              parsed = {};
            }
            final s = (parsed['inspection_status'] ?? '')
                .toString()
                .toLowerCase();
            if (s.isNotEmpty) status = s;
          } catch (_) {
            status = 'none';
          }
        }
      }
      setState(() {
        _approvedInspectionStatus = status;
      });
    } catch (e) {
      debugPrint(
        '⚠️ [Driver Dashboard] Failed to resolve inspection status: $e',
      );
    }
  }

  bool _shouldShowInspectionButton() {
    if (!_hasApprovedTrip() || _hasBorrowedTrip()) return false;
    final status = (_approvedInspectionStatus ?? 'none');
    // Show only if no inspection yet or rejected
    return status == 'none' || status == 'rejected';
  }

  void _handleInspection() {
    final approvedTrip = _recentTrips.firstWhere(
      (trip) => trip['status']?.toString().toLowerCase() == 'approved',
      orElse: () => null,
    );

    if (approvedTrip != null) {
      Navigator.of(context)
          .push(
            MaterialPageRoute(
              builder: (_) =>
                  DriverInspectionScreen(tripId: approvedTrip['uuid']),
            ),
          )
          .then((_) => _loadDriverStats());
    }
  }

  void _handleReimburse() {
    final borrowedTrip = _recentTrips.firstWhere(
      (trip) => trip['status']?.toString().toLowerCase() == 'borrowed',
      orElse: () => null,
    );

    if (borrowedTrip != null) {
      final tripId = (borrowedTrip['uuid'] ?? borrowedTrip['id'] ?? '')
          .toString();
      if (tripId.isNotEmpty) {
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => ReimburseScreen(tripId: tripId),
              ),
            )
            .then((_) => _loadDriverStats());
      }
    }
  }

  void _handleHistory() {
    Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => const DriverHistoryScreen()));
  }

  void _handleReturn() {
    if (_currentTrip != null &&
        _currentTrip!['status']?.toString().toLowerCase() == 'borrowed') {
      Navigator.of(context)
          .push(
            MaterialPageRoute(
              builder: (_) => DriverReturnScreen(tripId: _currentTrip!['uuid']),
            ),
          )
          .then((_) => _loadDriverStats());
    }
  }

  Future<void> _refresh() async {
    await _loadDriverStats();
    await _loadNotificationCount();
    await _loadMessageCount();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    
    // Setup socket listeners setelah build (untuk Hot Reload)
    // Hanya register callback sekali untuk menghindari duplikasi
    if (!_postFrameCallbackRegistered) {
      _postFrameCallbackRegistered = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        _postFrameCallbackRegistered = false; // Reset untuk build berikutnya
        if (mounted && SocketService.isConnected) {
          // Reset flag dulu agar listeners bisa terdaftar ulang setelah Hot Reload
          _listenersInitialized = false;
          _setupSocketListeners();
        }
      });
    }

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        backgroundColor: Colors.white,
        elevation: 0,
        title: Row(
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            Text(
              'Hi, ',
              style: theme.textTheme.titleMedium?.copyWith(
                color: Colors.black87,
              ),
            ),
            _loadingUser
                ? const SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(strokeWidth: 2),
                  )
                : Text(
                    userName,
                    style: theme.textTheme.titleMedium?.copyWith(
                      color: const Color(0xFF219150),
                      fontWeight: FontWeight.bold,
                    ),
                  ),
          ],
        ),
        actions: [
          // Message icon
          Stack(
            children: [
              IconButton(
                tooltip: "Pesan",
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(),
                icon: const Icon(Icons.email, color: Colors.black54, size: 22),
                onPressed: () async {
                  final result = await Navigator.of(context).push(
                    MaterialPageRoute(builder: (_) => const MessagesScreen()),
                  );
                  if (result == true || mounted) {
                    _loadMessageCount();
                  }
                },
              ),
              if (_messageCount > 0)
                Positioned(
                  right: 8,
                  top: 8,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(
                      color: Colors.red,
                      shape: BoxShape.circle,
                    ),
                    constraints: const BoxConstraints(
                      minWidth: 16,
                      minHeight: 16,
                    ),
                    child: Text(
                      _messageCount > 99 ? '99+' : '$_messageCount',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
            ],
          ),
          // Notification icon
          Stack(
            children: [
              IconButton(
                tooltip: "Notifikasi",
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(),
                icon: const Icon(Icons.notifications, color: Colors.black54),
                onPressed: () async {
                  final result = await Navigator.of(context).push(
                    MaterialPageRoute(
                      builder: (_) => const NotificationsScreen(),
                    ),
                  );
                  if (result == true || mounted) {
                    _loadNotificationCount();
                  }
                },
              ),
              if (_unreadNotificationCount > 0)
                Positioned(
                  right: 8,
                  top: 8,
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: const BoxDecoration(
                      color: Colors.red,
                      shape: BoxShape.circle,
                    ),
                    constraints: const BoxConstraints(
                      minWidth: 16,
                      minHeight: 16,
                    ),
                    child: Text(
                      _unreadNotificationCount > 99
                          ? '99+'
                          : '$_unreadNotificationCount',
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 10,
                        fontWeight: FontWeight.bold,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refresh,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 18),
          physics: const AlwaysScrollableScrollPhysics(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Card summary atas dengan status driver
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(20),
                  gradient: const LinearGradient(
                    colors: [Color(0xFF219150), Color(0xFF165B32)],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  boxShadow: [
                    const BoxShadow(
                      color: Colors.black12,
                      blurRadius: 8,
                      offset: Offset(0, 2),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Icon(
                          Icons.directions_car,
                          color: Colors.white.withValues(alpha: 0.93),
                          size: 36,
                        ),
                        const SizedBox(width: 10),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'SIMASET',
                                style: theme.textTheme.titleMedium?.copyWith(
                                  color: Colors.white,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              Text(
                                'PT Malaka Utama',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: Colors.white.withValues(alpha: 0.84),
                                ),
                              ),
                            ],
                          ),
                        ),
                        Row(
                          children: [
                            const Icon(
                              Icons.account_balance_wallet,
                              color: Colors.white,
                              size: 25,
                            ),
                            const SizedBox(width: 7),
                            Text(
                              'Rp${NumberFormat('#,###').format(totalReimburse).replaceAll(',', '.')}',
                              style: theme.textTheme.titleSmall?.copyWith(
                                color: Colors.white,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _MiniSummary(
                          title: 'Total Perjalanan',
                          value: '$totalTrips',
                          icon: Icons.route,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Perjalanan Aktif',
                          value: '$activeTrips',
                          icon: Icons.access_time,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Pending Reimburse',
                          value: '$pendingReimburse',
                          icon: Icons.pending_actions,
                          color: Colors.white,
                        ),
                      ],
                    ),
                    const SizedBox(height: 14),
                    // Status Driver Badge
                    Center(
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 16,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: _getDriverStatusBackgroundColor(driverStatus),
                          borderRadius: BorderRadius.circular(20),
                          boxShadow: [
                            BoxShadow(
                              color: _getDriverStatusColor(
                                driverStatus,
                              ).withValues(alpha: 0.25),
                              blurRadius: 6,
                              offset: const Offset(0, 2),
                            ),
                          ],
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(5),
                              decoration: BoxDecoration(
                                color: Colors.white.withValues(alpha: 0.25),
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                _getDriverStatusIcon(driverStatus),
                                color: Colors.white,
                                size: 14,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Text(
                              _getDriverStatusText(driverStatus),
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w600,
                                fontSize: 13,
                                letterSpacing: 0.3,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              // Manajemen Dana (samakan dengan employee dashboard)
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(16),
                decoration: BoxDecoration(
                  color: Colors.white,
                  borderRadius: BorderRadius.circular(16),
                  boxShadow: [
                    BoxShadow(
                      color: Colors.black.withValues(alpha: 0.05),
                      blurRadius: 8,
                      offset: const Offset(0, 2),
                    ),
                  ],
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Row(
                            children: [
                              const Icon(
                                Icons.account_balance_wallet,
                                color: Color(0xFF219150),
                                size: 20,
                              ),
                              const SizedBox(width: 8),
                              Flexible(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  mainAxisSize: MainAxisSize.min,
                                  children: [
                                    Text(
                                      'Dana Anda',
                                      style: theme.textTheme.titleMedium
                                          ?.copyWith(
                                        fontWeight: FontWeight.bold,
                                        color: Colors.black87,
                                      ),
                                    ),
                                    Text(
                                      'Saldo kas, advance, dan status reimburse Anda',
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(
                                        color: Colors.grey[600],
                                        fontSize: 11,
                                      ),
                                      maxLines: 2,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                ),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(width: 8),
                        Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.end,
                          children: [
                            // Ajukan Advance
                            SizedBox(
                              width: 130,
                              child: InkWell(
                                onTap: () {
                                  Navigator.of(context)
                                      .push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const DriverAdvanceScreen(),
                                        ),
                                      )
                                      .then((_) {
                                        _loadAdvanceInfo();
                                        _loadWalletInfo();
                                      });
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: Colors.blue[600],
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: const [
                                      Icon(
                                        Icons.add,
                                        color: Colors.white,
                                        size: 14,
                                      ),
                                      SizedBox(width: 4),
                                      Flexible(
                                        child: Text(
                                          'Ajukan Advance',
                                          style: TextStyle(
                                            color: Colors.white,
                                            fontSize: 10,
                                            fontWeight: FontWeight.w600,
                                          ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                            const SizedBox(height: 6),
                            // Kirim Reimburse (hanya jika ada trip borrowed)
                            if (_hasBorrowedTrip()) ...[
                              SizedBox(
                                width: 130,
                                child: InkWell(
                                  onTap: _handleReimburse,
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 6,
                                    ),
                                    decoration: BoxDecoration(
                                      color: Colors.green[600],
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Row(
                                      mainAxisSize: MainAxisSize.min,
                                      mainAxisAlignment:
                                          MainAxisAlignment.center,
                                      children: const [
                                        Icon(
                                          Icons.upload,
                                          color: Colors.white,
                                          size: 14,
                                        ),
                                        SizedBox(width: 4),
                                        Flexible(
                                          child: Text(
                                            'Kirim Reimburse',
                                            style: TextStyle(
                                              color: Colors.white,
                                              fontSize: 10,
                                              fontWeight: FontWeight.w600,
                                            ),
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: 6),
                            ],
                            // Pengeluaran / penggunaan saldo
                            SizedBox(
                              width: 130,
                              child: InkWell(
                                onTap: () {
                                  Navigator.of(context)
                                      .push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const EmployeeWalletExpenseScreen(),
                                        ),
                                      )
                                      .then((_) {
                                        _loadWalletInfo();
                                        _loadAdvanceInfo();
                                      });
                                },
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  decoration: BoxDecoration(
                                    color: const Color(0xFF219150),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Row(
                                    mainAxisSize: MainAxisSize.min,
                                    mainAxisAlignment: MainAxisAlignment.center,
                                    children: const [
                                      Icon(
                                        Icons.payment,
                                        color: Colors.white,
                                        size: 14,
                                      ),
                                      SizedBox(width: 4),
                                      Flexible(
                                        child: Text(
                                          'Penggunaan Saldo',
                                          style: TextStyle(
                                            color: Colors.white,
                                            fontSize: 10,
                                            fontWeight: FontWeight.w600,
                                          ),
                                          maxLines: 1,
                                          overflow: TextOverflow.ellipsis,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: _DanaCard(
                            title: 'Kas Perusahaan',
                            value: _loadingWallet
                                ? '...'
                                : _formatRupiah(_walletBalance),
                            icon: Icons.account_balance_wallet,
                            color: Colors.blue,
                            onTap: () {
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const DriverWalletHistoryScreen(),
                                    ),
                                  )
                                  .then((_) {
                                    _loadWalletInfo();
                                  });
                            },
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _DanaCard(
                            title: 'Dana Advance',
                            value: _loadingAdvance
                                ? '...'
                                : _formatRupiah(_advanceBalance),
                            icon: Icons.money,
                            color: Colors.orange,
                            onTap: () {
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const DriverAdvanceScreen(),
                                    ),
                                  )
                                  .then((_) {
                                    _loadAdvanceInfo();
                                    _loadWalletInfo();
                                  });
                            },
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),

              // Current Trip Card
              if (_currentTrip != null) ...[
                const SizedBox(height: 18),
                Text(
                  'Perjalanan Saat Ini',
                  style: theme.textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.bold,
                  ),
                ),
                const SizedBox(height: 8),
                Card(
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: Colors.blue.shade50,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _currentTrip!['user']?['name'] ?? '-',
                                style: const TextStyle(
                                  fontWeight: FontWeight.bold,
                                  fontSize: 16,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                _currentTrip!['purpose']?.toString() ??
                                    _currentTrip!['destination']?.toString() ??
                                    '-',
                                style: TextStyle(color: Colors.grey.shade700),
                              ),
                              const SizedBox(height: 8),
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    _currentTrip!['mobil'] != null
                                        ? '${_currentTrip!['mobil']['merk']} ${_currentTrip!['mobil']['nama']} - ${_currentTrip!['mobil']['no_polisi']}'
                                        : '-',
                                    style: TextStyle(
                                      color: Colors.grey.shade700,
                                      fontSize: 12,
                                    ),
                                  ),
                                  if (_currentTrip!['borrowed_at_plan'] !=
                                          null &&
                                      _currentTrip!['returned_at_plan'] != null)
                                    Text(
                                      '${DateFormat('HH:mm').format(DateTime.parse(_currentTrip!['borrowed_at_plan']))} - ${DateFormat('HH:mm').format(DateTime.parse(_currentTrip!['returned_at_plan']))}',
                                      style: TextStyle(
                                        color: Colors.grey.shade700,
                                        fontSize: 12,
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              // Progress bar (hardcoded, bisa dihitung dari waktu)
                              Row(
                                children: [
                                  Expanded(
                                    child: LinearProgressIndicator(
                                      value: 0.65,
                                      backgroundColor: Colors.grey.shade300,
                                      valueColor: AlwaysStoppedAnimation<Color>(
                                        Colors.blue.shade600,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  const Text(
                                    '65%',
                                    style: TextStyle(fontSize: 12),
                                  ),
                                ],
                              ),
                              // Return button (hanya muncul jika status borrowed)
                              if (_currentTrip!['status']
                                      ?.toString()
                                      .toLowerCase() ==
                                  'borrowed') ...[
                                const SizedBox(height: 12),
                                SizedBox(
                                  width: double.infinity,
                                  child: ElevatedButton.icon(
                                    onPressed: _handleReturn,
                                    icon: const Icon(
                                      Icons.keyboard_return,
                                      size: 18,
                                    ),
                                    label: const Text('Return Mobil'),
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: const Color(0xFF219150),
                                      foregroundColor: Colors.white,
                                      padding: const EdgeInsets.symmetric(
                                        vertical: 12,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ],

              // Recent Trips
              const SizedBox(height: 18),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Perjalanan Terbaru',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  Row(
                    children: [
                      // Inspection button
                      if (_shouldShowInspectionButton())
                        TextButton.icon(
                          onPressed: _handleInspection,
                          icon: const Icon(Icons.camera_alt, size: 16),
                          label: const Text(
                            'Pemeriksaan',
                            style: TextStyle(fontSize: 11),
                          ),
                          style: TextButton.styleFrom(
                            backgroundColor: Colors.blue.shade50,
                            foregroundColor: Colors.blue.shade700,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                          ),
                        ),
                      if (_shouldShowInspectionButton())
                        const SizedBox(width: 4),
                      // History button
                      TextButton(
                        onPressed: _handleHistory,
                        style: TextButton.styleFrom(
                          backgroundColor: Colors.transparent,
                          foregroundColor: const Color(0xFF219150),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 4,
                          ),
                        ),
                        child: const Text(
                          'Riwayat',
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: Color(0xFF219150),
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
              const SizedBox(height: 8),
              _loadingStats
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(16.0),
                        child: CircularProgressIndicator(),
                      ),
                    )
                  : _recentTrips.isEmpty
                  ? Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(20.0),
                        child: Center(
                          child: Column(
                            children: [
                              Icon(
                                Icons.receipt_long_outlined,
                                size: 48,
                                color: Colors.grey[400],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                'Belum ada perjalanan',
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: Colors.grey[600],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : Column(
                      children: [
                        ListView.builder(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          itemCount: _recentTrips.length,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemBuilder: (ctx, i) {
                            final trip =
                                _recentTrips[i] as Map<String, dynamic>;

                            // Get nama peminjam
                            final userName =
                                trip['user']?['name'] ??
                                trip['User']?['name'] ??
                                '-';

                            // Get nama driver
                            final driverName =
                                trip['driver']?['name'] ??
                                trip['Driver']?['name'] ??
                                '';

                            // Get mobil name
                            final mobilName =
                                trip['mobil']?['nama'] ??
                                trip['mobil']?['name'] ??
                                trip['Mobil']?['name'] ??
                                trip['Mobil']?['nama'] ??
                                '-';

                            // Get nomor polisi
                            final noPolisi =
                                trip['mobil']?['no_polisi'] ??
                                trip['Mobil']?['no_polisi'] ??
                                '';

                            // Format: "toyota (B 37391 H)"
                            final mobilDisplayName = noPolisi.isNotEmpty
                                ? '$mobilName ($noPolisi)'
                                : mobilName;

                            // Get tujuan (purpose)
                            final purpose = trip['purpose']?.toString() ?? '-';

                            final status = trip['status']?.toString() ?? '';
                            final statusLabel = _getStatusLabel(status);
                            final statusColor = _getStatusColor(status);
                            final createdAt =
                                trip['borrowed_at_plan']?.toString() ??
                                trip['createdAt']?.toString() ??
                                '';
                            String timeStr = '';
                            if (createdAt.isNotEmpty) {
                              try {
                                final dt = DateTime.parse(createdAt);
                                final localDt = dt
                                    .toLocal(); // Convert to local time
                                timeStr =
                                    '${localDt.hour.toString().padLeft(2, '0')}:${localDt.minute.toString().padLeft(2, '0')}';
                              } catch (_) {
                                timeStr = '';
                              }
                            }

                            IconData statusIcon;
                            if (status.toLowerCase() == 'borrowed') {
                              statusIcon = Icons.directions_car;
                            } else if (status.toLowerCase() == 'approved') {
                              statusIcon = Icons.check_circle_outline;
                            } else if (status.toLowerCase() == 'pending' ||
                                status.toLowerCase() == 'return_pending') {
                              statusIcon = Icons.access_time;
                            } else if (status.toLowerCase() == 'rejected') {
                              statusIcon = Icons.cancel_outlined;
                            } else {
                              statusIcon = Icons.receipt_long;
                            }

                            return Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: ListTile(
                                leading: CircleAvatar(
                                  backgroundColor: statusColor.withValues(
                                    alpha: 0.15,
                                  ),
                                  child: Icon(
                                    statusIcon,
                                    color: statusColor,
                                    size: 20,
                                  ),
                                ),
                                title: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      userName,
                                      style: theme.textTheme.bodyLarge
                                          ?.copyWith(
                                            fontWeight: FontWeight.w600,
                                          ),
                                    ),
                                    if (driverName.isNotEmpty) ...[
                                      const SizedBox(height: 2),
                                      Text(
                                        'Driver: $driverName',
                                        style: theme.textTheme.bodySmall
                                            ?.copyWith(color: Colors.grey[700]),
                                      ),
                                    ],
                                    const SizedBox(height: 2),
                                    Text(
                                      mobilDisplayName,
                                      style: theme.textTheme.bodyMedium,
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      purpose,
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(color: Colors.grey[700]),
                                    ),
                                  ],
                                ),
                                subtitle: Padding(
                                  padding: const EdgeInsets.only(top: 4),
                                  child: Text(
                                    'Status: $statusLabel',
                                    style: TextStyle(
                                      color: statusColor,
                                      fontWeight: FontWeight.w500,
                                      fontSize: 12,
                                    ),
                                  ),
                                ),
                                trailing: timeStr.isNotEmpty
                                    ? Text(
                                        timeStr,
                                        style: theme.textTheme.labelMedium
                                            ?.copyWith(color: Colors.grey[600]),
                                      )
                                    : null,
                                onTap: () {
                                  Navigator.of(context)
                                      .push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              PermintaanDetailScreen(
                                                permintaanId:
                                                    trip['uuid']?.toString() ??
                                                    '',
                                              ),
                                        ),
                                      )
                                      .then((_) {
                                        _loadDriverStats();
                                      });
                                },
                              ),
                            );
                          },
                        ),
                      ],
                    ),
              const SizedBox(height: 80), // Space for bottom nav
            ],
          ),
        ),
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: _selectedIndex,
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (index) {
          setState(() => _selectedIndex = index);
          if (index == 1) {
            // Inspeksi (Riwayat Inspeksi)
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const DriverCarHistoryScreen(),
                  ),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadDriverStats();
                });
          } else if (index == 2) {
            // Wallet
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const DriverWalletHistoryScreen(),
                  ),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadDriverStats();
                });
          } else if (index == 3) {
            // Profile
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                .then((_) => setState(() => _selectedIndex = 0));
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(icon: Icon(Icons.history), label: 'Riwayat Car'),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Wallet',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}

// Mini Summary di dalam Card atas
class _MiniSummary extends StatelessWidget {
  final String title;
  final String value;
  final IconData icon;
  final Color color;
  const _MiniSummary({
    required this.title,
    required this.value,
    required this.icon,
    required this.color,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        CircleAvatar(
          radius: 18,
          backgroundColor: color.withValues(alpha: 0.17),
          child: Icon(icon, color: color, size: 20),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            fontSize: 17,
            color: color,
            fontWeight: FontWeight.bold,
          ),
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
        ),
        Text(
          title,
          style: TextStyle(fontSize: 11, color: color),
          textAlign: TextAlign.center,
          maxLines: 2,
          overflow: TextOverflow.ellipsis,
        ),
      ],
    );
  }
}

class _DanaCard extends StatelessWidget {
  final String title;
  final String value;
  final IconData icon;
  final Color color;
  final VoidCallback onTap;

  const _DanaCard({
    required this.title,
    required this.value,
    required this.icon,
    required this.color,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(12),
      child: Container(
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: color.withValues(alpha: 0.1),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: color.withValues(alpha: 0.3), width: 1),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Icon(icon, color: color, size: 18),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    title,
                    style: TextStyle(
                      fontSize: 11,
                      fontWeight: FontWeight.w600,
                      color: color,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Text(
              value,
              style: const TextStyle(
                fontSize: 14,
                fontWeight: FontWeight.bold,
                color: Colors.black87,
              ),
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
            ),
          ],
        ),
      ),
    );
  }
}
