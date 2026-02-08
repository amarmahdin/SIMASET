import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/notification_service.dart';
import '../services/message_service.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import '../services/local_notifications_service.dart';
import 'package:intl/intl.dart';
import 'dart:convert';
import 'pengajuan.dart';
import 'pengajuan_detail.dart';
import 'pengajuan_add.dart';
import 'profile.dart';
import 'notifications.dart';
import 'messages.dart';
import 'employee_reimburse_history.dart';
import 'employee_wallet_history.dart';
import 'employee_reimburse.dart';
import 'employee_advance.dart';
import 'employee_history.dart';
import 'employee_wallet_expense.dart';

class EmployeeDashboard extends StatefulWidget {
  const EmployeeDashboard({super.key});

  @override
  State<EmployeeDashboard> createState() => _EmployeeDashboardState();
}

class _EmployeeDashboardState extends State<EmployeeDashboard> {
  int _selectedIndex = 0;
  String userName = 'Employee';

  int totalPengajuan = 0;
  int pendingCount = 0;
  int approvedCount = 0;
  int borrowedCount = 0;

  // Wallet & Advance Stats
  double _walletBalance = 0;
  double _advanceBalance = 0;
  double _reimburseTotalAmount = 0;
  int _reimbursePendingCount = 0;
  bool _loadingWallet = false;
  bool _loadingAdvance = false;
  bool _loadingReimburseStats = false;

  bool _loadingUser = true;
  String? _role;
  List<dynamic> _recentPengajuan = [];
  bool _loadingPengajuan = false;
  int _unreadNotificationCount = 0;
  bool _loadingNotifications = false;
  int _messageCount = 0;
  bool _loadingMessages = false;
  bool _listenersInitialized = false;
  DateTime? _lastRejectEventAt;
  // Store callback references untuk bisa dihapus saat re-register
  final Map<String, Function(dynamic)> _socketCallbacks = {};

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadUserData();
    _loadStats();
    _loadRecentPengajuan();
    _loadNotificationCount();
    _loadMessageCount();
    _loadWalletInfo();
    _loadAdvanceInfo();
    _loadReimburseStats();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // Hapus semua listener saat widget di-destroy
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🗑️ [Dashboard Employee] Removing socket listeners on dispose...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    // Reset flag agar listeners bisa terdaftar ulang setelah Hot Reload
    _listenersInitialized = false;
    super.dispose();
  }

  void _setupSocketListeners() {
    // Hapus listener lama sebelum menambahkan yang baru (untuk menghindari duplikasi setelah Hot Reload)
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🔄 [Dashboard Employee] Removing old socket listeners before re-registering...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    
    // Setelah Hot Reload, callback references mungkin hilang tapi flag masih true
    // Jadi kita selalu register ulang untuk memastikan callback menggunakan context yang fresh
    if (_listenersInitialized && _socketCallbacks.isEmpty) {
      debugPrint('⚠️ [Dashboard Employee] Listeners were initialized but callbacks lost (Hot Reload?), re-registering...');
      // Reset flag agar listener terdaftar ulang
      _listenersInitialized = false;
    }
    
    // Skip jika sudah terdaftar dan callbacks masih ada (tidak perlu re-register)
    if (_listenersInitialized && _socketCallbacks.isNotEmpty) {
      debugPrint('⏭️ [Dashboard Employee] Socket listeners already initialized with callbacks, skipping...');
      return;
    }
    
    // Set flag setelah listener lama dihapus
    _listenersInitialized = true;
    debugPrint('👂 [Dashboard Employee] Setting up socket listeners...');
    
    // Listen to new notifications - auto-refresh count
    // FCM menangani heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
    // Socket.IO listener hanya untuk refresh badge count dan data update
    final newNotificationCallback = (data) {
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
            
            // Get user role
            String? userRole = _role;
            if (userRole == null) {
              try {
                final me = dio.get('/me');
                me.then((response) {
                  if (response.data is Map) {
                    userRole = response.data['role']?.toString();
                  }
                });
              } catch (_) {}
            }
            final isHRD = userRole == 'Human Resource Development' ||
                userRole == 'Administrator' ||
                userRole == 'Superadmin';
            
            // Determine payload based on notification type
            if (type == 'new_request') {
              final pengajuanId = (notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      data['pengajuan_id'] ??
                      data['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (pengajuanId.isNotEmpty) {
                if (isHRD) {
                  payload = 'target=permintaan_edit;id=$pengajuanId';
        } else {
                  payload = 'target=pengajuan_detail;id=$pengajuanId';
                }
              }
            } else if (type == 'request_approved' || type == 'request_rejected') {
              final pengajuanId = (notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      data['pengajuan_id'] ??
                      data['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (pengajuanId.isNotEmpty) {
                payload = 'target=pengajuan_detail;id=$pengajuanId';
              }
            } else if (type == 'inspection_rejected') {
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
                final isEmployee = userRole == 'Employee' || userRole == 'employee';
                final isDriver = userRole == 'Driver' || userRole == 'driver';
                if (isEmployee || isDriver) {
                  payload = 'target=reimburse_resubmit;reimburseId=$reimburseId';
                } else {
                  payload = 'target=reimburse_detail;id=$reimburseId';
                }
              } else if (reimburseId.isNotEmpty) {
                payload = 'target=reimburse_detail;id=$reimburseId';
              }
            } else if (type.contains('advance')) {
              final advanceId = (notificationData['advance_id'] ??
                      notificationData['advance_uuid'] ??
                      (type.contains('advance') ? notificationData['id'] : null) ??
                      '')
                  .toString();
              if (advanceId.isNotEmpty && (type == 'advance_rejected' || type.contains('rejected'))) {
                final isEmployee = userRole == 'Employee' || userRole == 'employee';
                if (isEmployee) {
                  payload = 'target=advance_resubmit;advanceId=$advanceId';
            } else {
                  payload = 'target=advance_detail;id=$advanceId';
                }
              } else if (advanceId.isNotEmpty) {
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
            } else if (type == 'return_request' || type == 'return_approved') {
              final returnId = (notificationData['related_id'] ??
                      notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (returnId.isNotEmpty) {
                if (isHRD && type == 'return_request') {
                  payload = 'target=return_pending_detail;id=$returnId';
                } else {
                  payload = 'target=pengajuan_detail;id=$returnId';
            }
          }
            }
          }
        } catch (_) {}
        
        // FCM menangani semua heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
        // Socket.IO listener hanya untuk refresh badge count dan data update
        // Tidak perlu menampilkan heads-up di sini karena FCM sudah menanganinya
        if (type.contains('rejected')) {
          _lastRejectEventAt = DateTime.now();
        }
        _loadNotificationCount();
        
        // Refresh data when relevant notifications arrive
        if (type == 'new_request' || 
            type == 'request_approved' || 
            type == 'request_rejected' ||
            type == 'driver_assigned') {
          debugPrint('🔄 [Dashboard Employee] Refreshing data after notification type: $type');
          _loadStats();
          _loadRecentPengajuan();
        }
      }
    };
    SocketService.on('new-notification', newNotificationCallback);
    _socketCallbacks['new-notification'] = newNotificationCallback;

    // Listen to approval/rejection events
    // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
    final requestApprovedCallback = (data) {
      debugPrint(
        '✅ [Dashboard Employee] Received request-approved event: $data',
      );
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        debugPrint(
          '🔄 [Dashboard Employee] Refreshing stats and recent pengajuan after approval...',
        );
        _loadStats();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-approved', requestApprovedCallback);
    _socketCallbacks['request-approved'] = requestApprovedCallback;

    final requestRejectedCallback = (data) {
      debugPrint(
        '❌ [Dashboard Employee] Received request-rejected event: $data',
      );
      if (mounted) {
        _lastRejectEventAt = DateTime.now();
        debugPrint(
          '🔄 [Dashboard Employee] Refreshing stats and recent pengajuan after rejection...',
        );
        _loadStats();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-rejected', requestRejectedCallback);
    _socketCallbacks['request-rejected'] = requestRejectedCallback;

    // Listen to request updates - auto-refresh data
    // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
    final requestUpdatedCallback = (data) {
      debugPrint(
        '🔄 [Dashboard Employee] Received request-updated event: $data',
      );
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        debugPrint(
          '🔄 [Dashboard Employee] Refreshing stats and recent pengajuan...',
        );
        _loadStats();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-updated', requestUpdatedCallback);
    _socketCallbacks['request-updated'] = requestUpdatedCallback;

    // Listen to messages for real-time updates
    final newMessageCallback = (data) {
      if (mounted) {
        final now = DateTime.now();
        final recentReject =
            _lastRejectEventAt != null &&
            now.difference(_lastRejectEventAt!).inMilliseconds < 2000;
        
        try {
        if (data is Map) {
          final t = (data['type'] ?? data['message_type'] ?? '')
              .toString()
              .toLowerCase();
          
          // SKIP heads-up untuk reject_feedback karena FCM sudah menanganinya dengan payload yang benar
          // Backend mengirim FCM untuk reject_feedback dari rejectPermintaan, rejectReimburse, rejectAdvanceRequest
          // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
          if (t == 'reject_feedback' || (t.contains('reject') && t.contains('feedback'))) {
            debugPrint('⏭️ [Dashboard Employee] Skipping heads-up for reject_feedback in new-message (handled by FCM)');
            _loadMessageCount();
            return;
          }
          
          // SKIP heads-up untuk otp karena FCM sudah menanganinya
          if (t == 'otp') {
            debugPrint('⏭️ [Dashboard Employee] Skipping heads-up for otp in new-message (handled by FCM)');
            _loadMessageCount();
            return;
          }
          
          String title = (data['title'] ?? '').toString();
          String body = (data['content'] ?? '').toString();
          String payload = 'target=messages';
            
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
        // Coalescing berbasis pengajuan_id untuk kepala pesan
        String requestId = '';
        if (data is Map) {
          requestId =
              (data['pengajuan_id'] ??
                      data['pengajuan_uuid'] ??
                      (data['pengajuan'] is Map
                          ? (data['pengajuan']['uuid'] ??
                                data['pengajuan']['id'])
                          : null) ??
                      (data['permintaan_id'] ??
                          (data['permintaan'] is Map
                              ? (data['permintaan']['uuid'] ??
                                    data['permintaan']['id'])
                              : null)) ??
                      '')
                  .toString();
        }
        // SKIP heads-up untuk new-message karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Employee] Skipping heads-up for new-message (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('new-message', newMessageCallback);
    _socketCallbacks['new-message'] = newMessageCallback;

    final otpNotificationCallback = (data) {
      if (mounted) {
        // SKIP heads-up untuk otp-notification karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk OTP dari resendOTP dan createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Employee] Skipping heads-up for otp-notification (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('otp-notification', otpNotificationCallback);
    _socketCallbacks['otp-notification'] = otpNotificationCallback;

    final rejectFeedbackCallback = (data) {
      if (mounted) {
        // SKIP heads-up untuk reject-feedback karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk reject_feedback dari rejectPermintaan, rejectReimburse, rejectAdvanceRequest
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Employee] Skipping heads-up for reject-feedback (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('reject-feedback', rejectFeedbackCallback);
    _socketCallbacks['reject-feedback'] = rejectFeedbackCallback;

    final messageDeletedCallback = (data) {
      if (mounted) {
        _loadMessageCount();
      }
    };
    SocketService.on('message-deleted', messageDeletedCallback);
    _socketCallbacks['message-deleted'] = messageDeletedCallback;

    // Listen to notification-deleted event - update count when notification is deleted (after approve/reject)
    final notificationDeletedCallback = (data) {
      debugPrint(
        '🗑️ [Dashboard Employee] Received notification-deleted event: $data',
      );
      if (mounted) {
        // Refresh notification count after deletion (setelah approve/reject)
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-deleted', notificationDeletedCallback);
    _socketCallbacks['notification-deleted'] = notificationDeletedCallback;

    // Listen to notification-updated event - update count when notification is marked as read
    final notificationUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard Employee] Received notification-updated event: $data');
      if (mounted) {
        // Refresh notification count after mark as read
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-updated', notificationUpdatedCallback);
    _socketCallbacks['notification-updated'] = notificationUpdatedCallback;

    // Listen to message-updated event - update count when message is marked as read
    final messageUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard Employee] Received message-updated event: $data');
      if (mounted) {
        // Refresh message count after mark as read
        _loadMessageCount();
      }
    };
    SocketService.on('message-updated', messageUpdatedCallback);
    _socketCallbacks['message-updated'] = messageUpdatedCallback;

    // Listen to reimburse updates
    // FCM menangani semua heads-up + bunyi untuk reimburse (approved, rejected, submitted)
    // Socket.IO listener hanya untuk refresh data lokal, tidak perlu menampilkan heads-up lagi
    final reimburseUpdatedCallback = (data) {
      if (mounted) {
        // FCM sudah menangani semua notifikasi reimburse, tidak perlu showHeadsUp() di sini
        // Event ini hanya untuk refresh data lokal (stats, wallet, advance)
        debugPrint('🔄 [Dashboard Employee] Reimburse updated - refreshing data (FCM handles notifications)');
        _loadReimburseStats();
        _loadWalletInfo();
        _loadAdvanceInfo();
      }
    };
    SocketService.on('reimburse-updated', reimburseUpdatedCallback);
    _socketCallbacks['reimburse-updated'] = reimburseUpdatedCallback;

    // Listen to wallet-updated event untuk refresh wallet balance
    final walletUpdatedCallback = (data) {
      debugPrint('💰 [Dashboard Employee] Received wallet-updated: $data');
      if (mounted) {
        // Refresh wallet info saat ada perubahan (topup atau reimburse approve)
        _loadWalletInfo();
      }
    };
    SocketService.on('wallet-updated', walletUpdatedCallback);
    _socketCallbacks['wallet-updated'] = walletUpdatedCallback;
    
    debugPrint('✅ [Dashboard Employee] Socket listeners registered: ${_socketCallbacks.keys.toList()}');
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

      // Calculate total active advance (approved with remaining > 0)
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

  Future<void> _loadReimburseStats() async {
    if (_loadingReimburseStats) return;
    setState(() => _loadingReimburseStats = true);
    try {
      final res = await dio.get('/employee/reimburse-stats');
      if (!mounted) return;
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        if (mounted) {
          setState(() {
            final totalAmount = data['totalAmount'];
            final pendingCount = data['pendingReimburse'];

            if (totalAmount is num) {
              _reimburseTotalAmount = totalAmount.toDouble();
            } else if (totalAmount is String) {
              _reimburseTotalAmount = double.tryParse(totalAmount) ?? 0.0;
            } else {
              _reimburseTotalAmount = 0.0;
            }

            if (pendingCount is num) {
              _reimbursePendingCount = pendingCount.toInt();
            } else if (pendingCount is String) {
              _reimbursePendingCount = int.tryParse(pendingCount) ?? 0;
            } else {
              _reimbursePendingCount = 0;
            }

            _loadingReimburseStats = false;
          });
        }
      }
    } catch (e) {
      debugPrint('Error loading reimburse stats: $e');
      if (mounted) {
        setState(() {
          _reimburseTotalAmount = 0.0;
          _reimbursePendingCount = 0;
          _loadingReimburseStats = false;
        });
      }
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
    } catch (e) {
      debugPrint('Error loading message count: $e');
    } finally {
      if (mounted) {
        setState(() => _loadingMessages = false);
      }
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    // Refresh notification count when screen is focused
    _loadNotificationCount();
    // Setup socket listeners setelah dependencies berubah (untuk Hot Reload)
    // Reset flag dulu agar listeners bisa terdaftar ulang setelah Hot Reload
    _listenersInitialized = false;
    _setupSocketListeners();
  }

  Future<void> _loadNotificationCount() async {
    if (_loadingNotifications) return;
    setState(() => _loadingNotifications = true);
    try {
      final result = await NotificationService.getNotificationsCount();
      if (!mounted) return;
      setState(() {
        _unreadNotificationCount = result['unreadCount'] ?? 0;
      });
    } catch (_) {
      // Ignore errors
    } finally {
      if (mounted) {
        setState(() => _loadingNotifications = false);
      }
    }
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final userData = res.data as Map<String, dynamic>;
      final roleRaw = userData['role'] ?? userData['Role']?['name'] ?? '';
      // Keep original role format (capitalized) for socket room joining
      final role = roleRaw.toString();
      final userIdStr = userData['uuid']?.toString() ?? '';

      if (mounted) {
        setState(() {
          userName = (userData['name'] ?? 'Employee').toString();
          _role = role;
          _loadingUser = false;
        });
      }

      // Ensure socket is connected and joined to correct room
      // Use original role format (capitalized) to match backend room names
      if (role.isNotEmpty && userIdStr.isNotEmpty) {
        // Connect socket if not already connected
        if (!SocketService.isConnected) {
          await SocketService.connect(role, userIdStr);
          // Setup socket listeners setelah socket terhubung
          _listenersInitialized = false;
          _setupSocketListeners();
        } else {
          // Update room to ensure we're in the correct room
          SocketService.updateRoom(role, userIdStr);
          // Setup socket listeners setelah socket terhubung
          _listenersInitialized = false;
          _setupSocketListeners();
        }
      }
    } catch (_) {
      if (mounted) {
        setState(() {
          userName = 'Employee';
          _loadingUser = false;
        });
      }
    }
  }

  Future<void> _refreshAll() async {
    await Future.wait([
      _loadUserData(),
      _loadStats(),
      _loadRecentPengajuan(),
      _loadNotificationCount(),
      _loadMessageCount(),
      _loadWalletInfo(),
      _loadAdvanceInfo(),
      _loadReimburseStats(),
    ]);
  }

  // Handle notification navigation - get latest unread and navigate
  Future<void> _handleNotificationNavigation() async {
    // Follow finance dashboard logic: directly open NotificationsScreen
    // Navigation logic is handled in NotificationsScreen._handleNotificationTap
    final result = await Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => const NotificationsScreen()));
    if (result == true || mounted) {
      _loadNotificationCount();
    }
  }

  // Handle message navigation - get latest unread and navigate
  Future<void> _handleMessageNavigation() async {
    // Follow finance dashboard logic: directly open MessagesScreen
    // Navigation logic is handled in MessagesScreen._handleMessageTap
    final result = await Navigator.of(
      context,
    ).push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
    if (result == true || mounted) {
      _loadMessageCount();
    }
  }

  Future<void> _loadStats() async {
    try {
      final res = await dio.get('/pengajuan');
      if (!mounted) return;

      if (res.data is List) {
        final pengajuan = res.data as List<dynamic>;
        if (mounted) {
          setState(() {
            totalPengajuan = pengajuan
                .where(
                  (p) =>
                      (p['status'] ?? '').toString().toLowerCase() ==
                      'returned',
                )
                .length;
            pendingCount = pengajuan
                .where(
                  (p) =>
                      (p['status'] ?? '').toString().toLowerCase() == 'pending',
                )
                .length;
            approvedCount = pengajuan
                .where(
                  (p) =>
                      (p['status'] ?? '').toString().toLowerCase() ==
                      'approved',
                )
                .length;
            borrowedCount = pengajuan
                .where(
                  (p) =>
                      (p['status'] ?? '').toString().toLowerCase() ==
                      'borrowed',
                )
                .length;
          });
        }
      } else {
        // no-op
      }
    } catch (_) {
      // no-op
    }
  }

  String _formatRupiah(double value) {
    final formatter = NumberFormat.decimalPattern('id_ID');
    return 'Rp. ${formatter.format(value.round())}';
  }

  Future<void> _loadRecentPengajuan() async {
    if (_loadingPengajuan) return;
    setState(() => _loadingPengajuan = true);
    try {
      debugPrint('🔄 [Dashboard Employee] Loading recent pengajuan...');
      final res = await dio.get('/pengajuan');
      if (!mounted) return;
      if (res.data is List) {
        final allPengajuan = res.data as List<dynamic>;
        debugPrint(
          '📦 [Dashboard Employee] Fetched ${allPengajuan.length} pengajuan',
        );
        // Filter: hanya pending, approved, borrowed, rejected (exclude returned)
        final filtered = allPengajuan.where((p) {
          final status = (p['status'] ?? '').toString().toLowerCase();
          return status == 'pending' ||
              status == 'approved' ||
              status == 'borrowed' ||
              status == 'rejected';
        }).toList();

        // Sort by createdAt descending (newest first) and take only 5
        final sorted = List.from(filtered);
        sorted.sort((a, b) {
          final aDate = a['createdAt']?.toString() ?? '';
          final bDate = b['createdAt']?.toString() ?? '';
          if (aDate.isEmpty && bDate.isEmpty) return 0;
          if (aDate.isEmpty) return 1;
          if (bDate.isEmpty) return -1;
          try {
            final aDt = DateTime.parse(aDate);
            final bDt = DateTime.parse(bDate);
            return bDt.compareTo(aDt); // Descending (newest first)
          } catch (_) {
            return 0;
          }
        });
        final recent = sorted.take(5).toList();
        debugPrint(
          '✅ [Dashboard Employee] Setting ${recent.length} recent pengajuan',
        );
        // Debug: print status of each pengajuan
        for (var p in recent) {
          debugPrint(
            '   - Pengajuan ${p['uuid']}: status=${p['status']}, createdAt=${p['createdAt']}',
          );
        }
        setState(() {
          _recentPengajuan = recent; // Only take 5 latest
        });
      }
    } catch (e) {
      debugPrint('❌ [Dashboard Employee] Error loading recent pengajuan: $e');
      // Ignore error
    } finally {
      if (mounted) setState(() => _loadingPengajuan = false);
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
      case 'returned':
        return 'Returned';
      case 'return_pending':
        return 'Return Pending';
      default:
        return status;
    }
  }

  Color _getStatusColor(String? status) {
    if (status == null) return Colors.grey;
    switch (status.toLowerCase()) {
      case 'pending':
      case 'return_pending':
        return Colors.orange;
      case 'approved':
        return Colors.blue;
      case 'borrowed':
        return const Color(0xFFFF5656);
      case 'returned':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    
    // Setup socket listeners setelah build (untuk Hot Reload)
    // Hanya register callback sekali untuk menghindari duplikasi
    if (!_listenersInitialized) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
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
            clipBehavior: Clip.none,
            children: [
              IconButton(
                tooltip: "Pesan",
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                icon: const Icon(Icons.email, color: Colors.black54),
                onPressed: () {
                  debugPrint('📧 Message icon tapped');
                  _handleMessageNavigation();
                },
              ),
              if (_messageCount > 0)
                Positioned(
                  right: 8,
                  top: 8,
                  child: IgnorePointer(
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
                ),
            ],
          ),
          // Notification icon
          Stack(
            clipBehavior: Clip.none,
            children: [
              IconButton(
                tooltip: "Notifikasi",
                padding: EdgeInsets.zero,
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                icon: const Icon(Icons.notifications, color: Colors.black54),
                onPressed: () {
                  debugPrint('🔔 Notification icon tapped');
                  _handleNotificationNavigation();
                },
              ),
              if (_unreadNotificationCount > 0)
                Positioned(
                  right: 8,
                  top: 8,
                  child: IgnorePointer(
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
                ),
            ],
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _refreshAll,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 18),
          physics: const AlwaysScrollableScrollPhysics(),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Card summary atas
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
                    BoxShadow(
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
                      ],
                    ),
                    const SizedBox(height: 12),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _MiniSummary(
                          title: 'Total Pengajuan',
                          value: '$totalPengajuan',
                          icon: Icons.receipt_long_rounded,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Pending',
                          value: '$pendingCount',
                          icon: Icons.access_time,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Borrowed',
                          value: '$borrowedCount',
                          icon: Icons.directions_car,
                          color: Colors.white,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              // Manajemen Dana Card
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
                              Icon(
                                Icons.account_balance_wallet,
                                color: const Color(0xFF219150),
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
                            // Button Ajukan Advance
                            SizedBox(
                              width: 130,
                              child: InkWell(
                                onTap: () {
                                  Navigator.of(context)
                                      .push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              const EmployeeAdvanceScreen(),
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
                                    children: [
                                      Icon(
                                        Icons.add,
                                        color: Colors.white,
                                        size: 14,
                                      ),
                                      const SizedBox(width: 4),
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
                            // Button Kirim Reimburse (hanya muncul jika ada trip status borrowed)
                            (() {
                              final hasBorrowedTrip = _recentPengajuan.any((p) {
                                final status = (p['status'] ?? '')
                                    .toString()
                                    .toLowerCase();
                                return status == 'borrowed';
                              });
                              if (!hasBorrowedTrip) {
                                return const SizedBox.shrink();
                              }
                              final borrowedTrip = _recentPengajuan.firstWhere((
                                p,
                              ) {
                                final status = (p['status'] ?? '')
                                    .toString()
                                    .toLowerCase();
                                return status == 'borrowed';
                              });
                              final tripId =
                                  (borrowedTrip['uuid'] ??
                                          borrowedTrip['id'] ??
                                          '')
                                      .toString();
                              return SizedBox(
                                width: 130,
                                child: InkWell(
                                  onTap: () {
                                    if (tripId.isNotEmpty) {
                                      Navigator.of(context)
                                          .push(
                                            MaterialPageRoute(
                                              builder: (_) =>
                                                  EmployeeReimburseScreen(
                                                    tripId: tripId,
                                                  ),
                                            ),
                                          )
                                          .then((_) {
                                            _loadReimburseStats();
                                            _loadWalletInfo();
                                            _loadAdvanceInfo();
                                          });
                                    }
                                  },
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
                                      children: [
                                        Icon(
                                          Icons.upload,
                                          color: Colors.white,
                                          size: 14,
                                        ),
                                        const SizedBox(width: 4),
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
                              );
                            }()),
                            const SizedBox(height: 6),
                            // Button Penggunaan Saldo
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
                                    children: [
                                      Icon(
                                        Icons.payment,
                                        color: Colors.white,
                                        size: 14,
                                      ),
                                      const SizedBox(width: 4),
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
                              // Navigate to wallet history
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const EmployeeWalletHistoryScreen(),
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
                              // Navigate to advance request screen
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const EmployeeAdvanceScreen(),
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
                    const SizedBox(height: 8),
                    Row(
                      children: [
                        Expanded(
                          child: _DanaCard(
                            title: 'Trip Reimburse',
                            value: _loadingReimburseStats
                                ? '...'
                                : 'Rp${_reimburseTotalAmount.toStringAsFixed(0).replaceAllMapped(RegExp(r'(\d{1,3})(?=(\d{3})+(?!\d))'), (Match m) => '${m[1]}.')}',
                            icon: Icons.receipt_long,
                            color: Colors.green,
                            onTap: () {
                              // Navigate to reimburse history
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const EmployeeReimburseHistoryScreen(),
                                    ),
                                  )
                                  .then((_) {
                                    _loadReimburseStats();
                                  });
                            },
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: _DanaCard(
                            title: 'Reimburse Pending',
                            value: _loadingReimburseStats
                                ? '...'
                                : '$_reimbursePendingCount',
                            icon: Icons.access_time,
                            color: Colors.yellow[700]!,
                            onTap: () {
                              // Navigate to reimburse history
                              Navigator.of(context)
                                  .push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          const EmployeeReimburseHistoryScreen(),
                                    ),
                                  )
                                  .then((_) {
                                    _loadReimburseStats();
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
              // Pengajuan Terkini
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Pengajuan Terkini',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      Navigator.of(context)
                          .push(
                            MaterialPageRoute(
                              builder: (_) => const PengajuanScreen(),
                            ),
                          )
                          .then((_) {
                            _loadRecentPengajuan();
                            _loadStats();
                          });
                    },
                    child: const Text(
                      'Riwayat',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: Color(0xFF219150),
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              _loadingPengajuan
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(16.0),
                        child: CircularProgressIndicator(),
                      ),
                    )
                  : _recentPengajuan.isEmpty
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
                                'Belum ada pengajuan',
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
                          itemCount: _recentPengajuan.length,
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemBuilder: (ctx, i) {
                            final pengajuan =
                                _recentPengajuan[i] as Map<String, dynamic>;

                            // Get mobil name
                            final mobilName =
                                pengajuan['Mobil']?['name'] ??
                                pengajuan['mobil']?['nama'] ??
                                pengajuan['mobil']?['name'] ??
                                pengajuan['Mobil']?['nama'] ??
                                '-';

                            // Get nomor polisi
                            final noPolisi =
                                pengajuan['Mobil']?['no_polisi'] ??
                                pengajuan['mobil']?['no_polisi'] ??
                                '';

                            // Format: "avanza (B 2718 H)"
                            final mobilDisplayName = noPolisi.isNotEmpty
                                ? '$mobilName ($noPolisi)'
                                : mobilName;

                            // Get tujuan (purpose)
                            final purpose =
                                pengajuan['purpose']?.toString() ?? '-';

                            final status =
                                pengajuan['status']?.toString() ?? '';
                            final statusLabel = _getStatusLabel(status);
                            final statusColor = _getStatusColor(status);
                            final createdAt =
                                pengajuan['createdAt']?.toString() ?? '';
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
                            } else if (status.toLowerCase() == 'returned') {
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
                                title: Text(
                                  mobilDisplayName,
                                  style: theme.textTheme.bodyLarge,
                                ),
                                subtitle: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      purpose,
                                      style: theme.textTheme.bodySmall
                                          ?.copyWith(color: Colors.grey[700]),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      'Status: $statusLabel',
                                      style: TextStyle(
                                        color: statusColor,
                                        fontWeight: FontWeight.w500,
                                        fontSize: 12,
                                      ),
                                    ),
                                  ],
                                ),
                                trailing: timeStr.isNotEmpty
                                    ? Text(
                                        timeStr,
                                        style: theme.textTheme.labelMedium
                                            ?.copyWith(color: Colors.grey[600]),
                                      )
                                    : null,
                                onTap: () {
                                  final pengajuanId =
                                      pengajuan['uuid'] ??
                                      pengajuan['id'] ??
                                      '';
                                  if (pengajuanId.toString().isNotEmpty) {
                                    Navigator.of(context)
                                        .push(
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                PengajuanDetailScreen(
                                                  pengajuanId: pengajuanId
                                                      .toString(),
                                                ),
                                          ),
                                        )
                                        .then((_) {
                                          // Refresh data setelah kembali dari detail
                                          _loadRecentPengajuan();
                                          _loadStats();
                                        });
                                  }
                                },
                              ),
                            );
                          },
                        ),
                      ],
                    ),
            ],
          ),
        ),
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: _selectedIndex,
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (i) {
          setState(() => _selectedIndex = i);
          if (i == 1) {
            // Navigate to Pengajuan add form
            Navigator.of(context)
                .push(
                  MaterialPageRoute(builder: (_) => const PengajuanAddScreen()),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadRecentPengajuan();
                  _loadStats();
                });
          } else if (i == 2) {
            // Navigate to History screen with TabBar (Wallet, Advance, Reimburse)
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const EmployeeHistoryScreen(),
                  ),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadReimburseStats();
                  _loadWalletInfo();
                  _loadAdvanceInfo();
                });
          } else if (i == 3) {
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                .then((_) => setState(() => _selectedIndex = 0));
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(
            icon: Icon(Icons.receipt_long),
            label: 'Pengajuan',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Wallet',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profil'),
        ],
      ),
    );
  }
}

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
          style: const TextStyle(
            fontSize: 17,
            color: Colors.white,
            fontWeight: FontWeight.bold,
          ),
        ),
        Text(title, style: const TextStyle(fontSize: 11, color: Colors.white)),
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
              style: TextStyle(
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
