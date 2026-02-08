import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'dart:convert';
import '../services/api.dart';
import '../services/notification_service.dart';
import '../services/message_service.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import '../services/local_notifications_service.dart';
import 'user.dart';
import 'mobil.dart';
// Import Login screen for navigation
import 'jabatan.dart'; // Added for JabatanScreen
import 'permintaan.dart';
import 'permintaan_detail.dart'; // Added for navigation
import 'profile.dart';
import 'dashboard_employee.dart'; // Added for employee redirect
import 'dashboard_driver.dart'; // Added for driver redirect
import 'dashboard_coordinator.dart'; // Added for coordinator redirect
import 'dashboard_finance.dart'; // Added for finance redirect
import 'finance_history.dart';
import 'finance_reimburse_history.dart';
import 'notifications.dart';
import 'messages.dart';
// Hapus import reimburse karena downbar dialihkan ke Jabatan
import 'coordinator_car_history.dart';
import 'setting_kop_surat.dart'; // Added for Setting Kop Surat

class Dashboard extends StatefulWidget {
  const Dashboard({super.key});

  @override
  State<Dashboard> createState() => _DashboardState();
}

class _DashboardState extends State<Dashboard> {
  bool _listenersInitialized = false;
  bool _postFrameCallbackRegistered = false;
  DateTime? _lastRejectEventAt;
  // Store callback references untuk bisa dihapus saat re-register
  final Map<String, Function(dynamic)> _socketCallbacks = {};
  int _selectedIndex = 0;
  String userName = 'User';
  String? userRole;
  int totalMobil = 0;
  int totalDipinjam = 0;
  int totalUser = 0;
  int pendingCount = 0;
  int borrowedCount = 0;
  int returnedCount = 0;
  bool _loadingUser = true;
  List<dynamic> _recentPengajuan = [];
  bool _loadingPengajuan = false;
  int _unreadNotificationCount = 0;
  bool _loadingNotifications = false;
  int _messageCount = 0;
  bool _loadingMessages = false;
  double _financeTotalAmount = 0.0;
  bool _showAllPengajuan = false; // State untuk expand/collapse list

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadUserData();
    _loadCounts();
    _loadRecentPengajuan();
    _loadNotificationCount();
    _loadMessageCount();
    _loadFinanceStats();
    // Setup socket listeners di initState agar terdaftar ulang setelah Hot Reload
    // Note: _setupSocketListeners() juga dipanggil di _loadUserData() setelah socket connected
    // Tapi kita tetap panggil di sini untuk memastikan terdaftar setelah Hot Reload
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // Hapus semua listener saat widget di-destroy
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🗑️ [Dashboard] Removing socket listeners on dispose...');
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

  // Helper function untuk menambahkan notificationId ke payload
  String _addNotificationIdToPayload(String payload, String notificationId) {
    if (notificationId.isEmpty) return payload;
    if (payload.contains('notificationId=')) return payload;
    return '$payload;notificationId=$notificationId';
  }

  void _setupSocketListeners() {
    // Hapus listener lama sebelum menambahkan yang baru (untuk menghindari duplikasi setelah Hot Reload)
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🔄 [Dashboard] Removing old socket listeners before re-registering...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    
    // Setelah Hot Reload, callback references mungkin hilang tapi flag masih true
    // Jadi kita selalu register ulang untuk memastikan callback menggunakan context yang fresh
    if (_listenersInitialized && _socketCallbacks.isEmpty) {
      debugPrint('⚠️ [Dashboard] Listeners were initialized but callbacks lost (Hot Reload?), re-registering...');
      // Reset flag agar listener terdaftar ulang
      _listenersInitialized = false;
    }
    
    // Skip jika sudah terdaftar dan callbacks masih ada (tidak perlu re-register)
    if (_listenersInitialized && _socketCallbacks.isNotEmpty) {
      debugPrint('⏭️ [Dashboard] Socket listeners already initialized with callbacks, skipping...');
      return;
    }
    
    // Set flag setelah listener lama dihapus
    _listenersInitialized = true;
    
    debugPrint('👂 [Dashboard] Setting up socket listeners...');
    
    // Listen to new notifications - auto-refresh count
    // FCM menangani heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
    // Socket.IO listener hanya untuk refresh badge count dan data update
    final newNotificationCallback = (data) async {
      debugPrint('🔔 [Dashboard] Received new-notification event: $data');
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        // Hanya refresh badge count
        String title = '';
        String body = '';
        String name = 'Karyawan';
        String displayName = name;
        String type = '';
        String status = '';
        String permintaanId = '';
        String pengajuanId = '';
        String notificationId = '';
        if (data is Map) {
          notificationId = (data['uuid'] ?? data['notification_id'] ?? data['id'] ?? '').toString();
          title = (data['title'] ?? '').toString();
          body = (data['content'] ?? '').toString();
          type = (data['type'] ?? '').toString().toLowerCase();
          status =
              (data['status'] ??
                      (data['pengajuan'] is Map
                          ? data['pengajuan']['status']
                          : null) ??
                      (data['permintaan'] is Map
                          ? data['permintaan']['status']
                          : null) ??
                      '')
                  .toString()
                  .toLowerCase();
          permintaanId =
              (data['permintaan_id'] ??
                      data['pengajuan_id'] ?? // Backend menyimpan sebagai pengajuan_id
                      data['request_id'] ??
                      (data['permintaan'] is Map
                          ? (data['permintaan']['uuid'] ??
                                data['permintaan']['id'])
                          : null) ??
                      '')
                  .toString();
          pengajuanId =
              (data['pengajuan_id'] ??
                      data['pengajuan_uuid'] ??
                      data['trip_id'] ??
                      (data['pengajuan'] is Map
                          ? (data['pengajuan']['uuid'] ??
                                data['pengajuan']['id'])
                          : null) ??
                      '')
                  .toString();
          name =
              (data['requester']?['name'] ??
                      data['employee']?['name'] ??
                      data['user']?['name'] ??
                      data['requester_name'] ??
                      data['employee_name'] ??
                      data['user_name'] ??
                      data['senderName'] ??
                      data['fullName'] ??
                      data['nama'] ??
                      data['nama_karyawan'] ??
                      (data['pengajuan'] is Map
                          ? (data['pengajuan']['requester']?['name'] ??
                                data['pengajuan']['employee']?['name'] ??
                                data['pengajuan']['user']?['name'])
                          : null) ??
                      data['name'] ??
                      'Karyawan')
                  .toString();
          displayName = name;
          if (displayName.isEmpty ||
              displayName.toLowerCase().trim() == 'karyawan') {
            try {
              if (pengajuanId.isNotEmpty) {
                final res = await dio.get('/pengajuan/$pengajuanId');
                final d = res.data is Map ? res.data : {};
                displayName =
                    (d['requester']?['name'] ??
                            d['employee']?['name'] ??
                            d['user']?['name'] ??
                            d['requester_name'] ??
                            d['employee_name'] ??
                            d['name'] ??
                            displayName)
                        .toString();
              } else if (permintaanId.isNotEmpty) {
                final res = await dio.get('/permintaan/$permintaanId');
                final d = res.data is Map ? res.data : {};
                displayName =
                    (d['requester']?['name'] ??
                            d['employee']?['name'] ??
                            d['user']?['name'] ??
                            d['requester_name'] ??
                            d['employee_name'] ??
                            d['name'] ??
                            displayName)
                        .toString();
              }
            } catch (_) {}
          }
        }
        // FCM menangani semua heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
        // Socket.IO listener hanya untuk refresh badge count dan data update
        // Tidak perlu menampilkan heads-up di sini karena FCM sudah menanganinya
        debugPrint('🔄 [Dashboard] Refreshing notification count...');
        _loadNotificationCount();
        
        // Refresh data when relevant notifications arrive
        if (type == 'new_request' || 
            type == 'request_approved' || 
            type == 'request_rejected' ||
            type == 'driver_assigned') {
          debugPrint('🔄 [Dashboard] Refreshing data after notification type: $type');
          _loadCounts();
          _loadRecentPengajuan();
        }
      }
    };
    SocketService.on('new-notification', newNotificationCallback);
    _socketCallbacks['new-notification'] = newNotificationCallback;

    // Listen to new requests - HRD/Admin menerima notifikasi baru dari Employee
    // NOTE: Heads-up untuk new_request sudah ditangani di new-notification listener
    // Listener ini hanya untuk refresh data, tidak menampilkan heads-up lagi untuk menghindari duplikasi
    final newRequestCallback = (data) async {
      debugPrint('🔔 [Dashboard] Received new-request event: $data');
      if (mounted) {
        // NOTE: Tidak menampilkan heads-up di sini karena sudah ditangani di new-notification listener
        // Ini mencegah duplikasi heads-up (satu dengan payload benar, satu lagi dengan payload berbeda)
        // Hanya refresh data
        debugPrint(
          '🔄 [Dashboard] Refreshing notification count after new-request...',
        );
        _loadNotificationCount();
        _loadCounts();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('new-request', newRequestCallback);
    _socketCallbacks['new-request'] = newRequestCallback;

    // Listen to pending count updates
    final pendingRequestUpdateCallback = (data) {
      if (mounted && data is Map && data['count'] != null) {
        setState(() {
          final c = data['count'];
          pendingCount = c is num
              ? c.toInt()
              : int.tryParse((c ?? 0).toString()) ?? 0;
        });
        // Also refresh all counts
        _loadCounts();
      }
    };
    SocketService.on('pendingRequestUpdate', pendingRequestUpdateCallback);
    _socketCallbacks['pendingRequestUpdate'] = pendingRequestUpdateCallback;

    // Listen to request updates - auto-refresh data
    // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
    final requestUpdatedCallback = (data) async {
      debugPrint('🔄 [Dashboard] Received request-updated event: $data');
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        debugPrint('🔄 [Dashboard] Refreshing counts and recent pengajuan...');
        _loadCounts();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-updated', requestUpdatedCallback);
    _socketCallbacks['request-updated'] = requestUpdatedCallback;

    // Listen to approval/rejection
    // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
    final requestApprovedCallback = (data) {
      debugPrint('✅ [Dashboard] Received request-approved event: $data');
      if (mounted) {
        // FCM sudah menangani heads-up + bunyi, tidak perlu di sini
        debugPrint(
          '🔄 [Dashboard] Refreshing counts and recent pengajuan after approval...',
        );
        _loadCounts();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-approved', requestApprovedCallback);
    _socketCallbacks['request-approved'] = requestApprovedCallback;

    final requestRejectedCallback = (data) {
      debugPrint('❌ [Dashboard] Received request-rejected event: $data');
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        _lastRejectEventAt = DateTime.now();
        debugPrint(
          '🔄 [Dashboard] Refreshing counts and recent pengajuan after rejection...',
        );
        _loadCounts();
        _loadRecentPengajuan();
      }
    };
    SocketService.on('request-rejected', requestRejectedCallback);
    _socketCallbacks['request-rejected'] = requestRejectedCallback;

    // Listen to messages for real-time updates
    final newMessageCallback = (data) {
      debugPrint('📨 [Dashboard] Received new-message event: $data');
      if (mounted) {
        // SKIP heads-up untuk new-message karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard] Skipping heads-up for new-message (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('new-message', newMessageCallback);
    _socketCallbacks['new-message'] = newMessageCallback;

    final otpNotificationCallback = (data) {
      debugPrint('🔑 [Dashboard] Received otp-notification event: $data');
      if (mounted) {
        // SKIP heads-up untuk otp-notification karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk OTP dari resendOTP dan createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard] Skipping heads-up for otp-notification (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('otp-notification', otpNotificationCallback);
    _socketCallbacks['otp-notification'] = otpNotificationCallback;

    final rejectFeedbackCallback = (data) {
      debugPrint('❌ [Dashboard] Received reject-feedback event: $data');
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        _lastRejectEventAt = DateTime.now();
        _loadMessageCount();
      }
    };
    SocketService.on('reject-feedback', rejectFeedbackCallback);
    _socketCallbacks['reject-feedback'] = rejectFeedbackCallback;

    final messageDeletedCallback = (data) {
      debugPrint('🗑️ [Dashboard] Received message-deleted event: $data');
      if (mounted) {
        _loadMessageCount();
      }
    };
    SocketService.on('message-deleted', messageDeletedCallback);
    _socketCallbacks['message-deleted'] = messageDeletedCallback;

    // Listen to notification-deleted event - update count when notification is deleted (after approve/reject)
    final notificationDeletedCallback = (data) {
      debugPrint('🗑️ [Dashboard] Received notification-deleted event: $data');
      if (mounted) {
        // Refresh notification count after deletion (setelah approve/reject)
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-deleted', notificationDeletedCallback);
    _socketCallbacks['notification-deleted'] = notificationDeletedCallback;

    // Listen to notification-updated event - update count when notification is marked as read
    final notificationUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard] Received notification-updated event: $data');
      if (mounted) {
        // Refresh notification count after mark as read
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-updated', notificationUpdatedCallback);
    _socketCallbacks['notification-updated'] = notificationUpdatedCallback;

    // Listen to message-updated event - update count when message is marked as read
    final messageUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard] Received message-updated event: $data');
      if (mounted) {
        // Refresh message count after mark as read
        _loadMessageCount();
      }
    };
    SocketService.on('message-updated', messageUpdatedCallback);
    _socketCallbacks['message-updated'] = messageUpdatedCallback;
    
    debugPrint('✅ [Dashboard] Socket listeners registered: ${_socketCallbacks.keys.toList()}');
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
    // Method _setupSocketListeners() sudah handle re-registration dengan benar
    if (SocketService.isConnected) {
      _setupSocketListeners();
    }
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

  Future<void> _reloadAll() async {
    await Future.wait([
      _loadCounts(),
      _loadRecentPengajuan(),
      _loadNotificationCount(),
      _loadMessageCount(),
      _loadFinanceStats(),
    ]);
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final userData = res.data as Map<String, dynamic>;
      final roleRaw = userData['role'] ?? userData['Role']?['name'] ?? '';
      final roleLower = roleRaw.toString().toLowerCase();
      final userIdStr = (userData['uuid'] ?? userData['id'] ?? '').toString();

      // Redirect employee ke EmployeeDashboard
      if (roleLower == 'employee' || roleLower == 'karyawan') {
        if (mounted) {
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
          );
        }
        return;
      }

      // Redirect driver ke DriverDashboard
      if (roleLower == 'driver' || roleLower == 'pengemudi') {
        if (mounted) {
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(builder: (_) => const DriverDashboard()),
          );
        }
        return;
      }

      // Redirect coordinator ke CoordinatorDashboard
      if (roleLower == 'cars coordinator' || roleLower == 'coordinator') {
        if (mounted) {
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(builder: (_) => const CoordinatorDashboard()),
          );
        }
        return;
      }

      // Redirect finance ke FinanceDashboard
      if (roleLower == 'finance') {
        if (mounted) {
          Navigator.of(context).pushReplacement(
            MaterialPageRoute(builder: (_) => const FinanceDashboard()),
          );
        }
        return;
      }

      // Admin (Superadmin, Administrator) bisa akses FinanceDashboard
      // Tapi tetap di Dashboard utama untuk fleksibilitas (bisa navigate ke finance dari menu)
      // Jika ingin auto-redirect, uncomment di bawah:
      // if (roleLower == 'superadmin' || roleLower == 'administrator') {
      //   if (mounted) {
      //     Navigator.of(context).pushReplacement(
      //       MaterialPageRoute(builder: (_) => const FinanceDashboard()),
      //     );
      //   }
      //   return;
      // }

      setState(() {
        userName = (userData['name'] ?? 'User').toString();
        userRole = roleLower;
        _loadingUser = false;
      });

      // Connect Socket.IO for HRD/Admin/Superadmin (stay on main dashboard)
      final originalRole = roleRaw.toString();
      if (originalRole.isNotEmpty && userIdStr.isNotEmpty) {
        if (!SocketService.isConnected) {
          await SocketService.connect(originalRole, userIdStr);
        } else {
          SocketService.updateRoom(originalRole, userIdStr);
        }
        // After ensuring connection, set up listeners
        // Reset flag dulu agar listeners bisa terdaftar ulang
        _listenersInitialized = false;
        _setupSocketListeners();
      }
    } catch (_) {
      if (mounted) setState(() => _loadingUser = false);
    }
  }

  Future<void> _loadCounts() async {
    try {
      final mob = await dio.get('/mobils/count');
      final usr = await dio.get('/users/count');
      final pin = await dio.get('/permintaan/count/total');
      final pend = await dio.get('/permintaan/count/pending');
      // Fetch all requests untuk hitung borrowed dan returned
      final allReq = await dio.get('/permintaan');
      if (!mounted) return;

      int borrowed = 0;
      int returned = 0;
      if (allReq.data is List) {
        final requests = allReq.data as List<dynamic>;
        borrowed = requests
            .where(
              (r) => (r['status'] ?? '').toString().toLowerCase() == 'borrowed',
            )
            .length;
        returned = requests
            .where(
              (r) => (r['status'] ?? '').toString().toLowerCase() == 'returned',
            )
            .length;
      }

      setState(() {
        totalMobil = (mob.data is Map && mob.data['count'] != null)
            ? mob.data['count']
            : (mob.data ?? 0);
        totalUser = (usr.data is Map && usr.data['count'] != null)
            ? usr.data['count']
            : (usr.data ?? 0);
        totalDipinjam = (pin.data is Map && pin.data['count'] != null)
            ? pin.data['count']
            : (pin.data ?? 0);
        pendingCount = (pend.data is Map && pend.data['count'] != null)
            ? pend.data['count']
            : (pend.data ?? 0);
        borrowedCount = borrowed;
        returnedCount = returned;
      });
    } catch (_) {
      // Biarkan default 0 jika gagal
    }
  }

  Future<void> _loadRecentPengajuan() async {
    if (_loadingPengajuan) return;
    setState(() => _loadingPengajuan = true);
    try {
      debugPrint('🔄 [Dashboard] Loading recent pengajuan...');
      // Fetch pengajuan terbaru (limit lebih banyak karena akan di-filter)
      final res = await dio.get('/permintaan?limit=20&sort=desc');
      if (!mounted) return;
      if (res.data is List) {
        // Filter: Pending, Borrowed, Approved, dan Rejected
        final filtered = (res.data as List<dynamic>).where((p) {
          final status = (p['status'] ?? '').toString().toLowerCase();
          return status == 'pending' || 
                 status == 'borrowed' || 
                 status == 'approved' || 
                 status == 'rejected';
        }).toList();
        debugPrint(
          '✅ [Dashboard] Setting ${filtered.length} recent pengajuan (filtered from ${(res.data as List).length})',
        );
        // Debug: print status of each pengajuan
        for (var p in filtered) {
          debugPrint(
            '   - Pengajuan ${p['uuid']}: status=${p['status']}, createdAt=${p['createdAt']}',
          );
        }
        setState(() {
          _recentPengajuan = filtered;
        });
      }
    } catch (e) {
      debugPrint('❌ [Dashboard] Error loading recent pengajuan: $e');
      // Ignore error
    } finally {
      if (mounted) setState(() => _loadingPengajuan = false);
    }
  }

  Future<void> _loadFinanceStats() async {
    try {
      final statsRes = await dio.get('/finance/reimburse-stats');
      if (!mounted) return;
      if (statsRes.data is Map) {
        final statsData = statsRes.data['data'] ?? statsRes.data;
        final ta = statsData['totalAmount'];
        double amt = 0.0;
        if (ta is num) {
          amt = ta.toDouble();
        } else if (ta is String) {
          amt = double.tryParse(ta) ?? 0.0;
        }
        setState(() {
          _financeTotalAmount = amt;
        });
      }
    } catch (_) {}
  }

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}';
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
        return const Color(0xFFFF5656); // Warna merah sesuai StatusChip
      case 'returned':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  /// Helper method untuk membangun card pengajuan
  Widget _buildPengajuanCard(BuildContext context, int index) {
    final theme = Theme.of(context);
    final pengajuan =
        _recentPengajuan[index] as Map<String, dynamic>;
    final mobilName =
        pengajuan['Mobil']?['name'] ??
        pengajuan['mobil']?['nama'] ??
        pengajuan['mobil']?['name'] ??
        '-';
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
        final localDt = dt.toLocal();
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
        title: Text(
          mobilName,
          style: theme.textTheme.bodyLarge,
        ),
        subtitle: Text(
          'Status: $statusLabel',
          style: TextStyle(
            color: statusColor,
            fontWeight: FontWeight.w500,
          ),
        ),
        trailing: timeStr.isNotEmpty
            ? Text(
                timeStr,
                style: theme.textTheme.labelMedium?.copyWith(
                  color: Colors.grey[600],
                ),
              )
            : null,
        onTap: () {
          final permintaanId =
              pengajuan['uuid'] ??
              pengajuan['id'] ??
              '';
          if (permintaanId.toString().isNotEmpty) {
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) =>
                    PermintaanDetailScreen(
                      permintaanId: permintaanId
                          .toString(),
                    ),
              ),
            );
          }
        },
      ),
    );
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
          // Setup listeners (akan handle re-registration jika perlu)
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
        onRefresh: _reloadAll,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.fromLTRB(18, 8, 18, 18),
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
                        Row(
                          children: [
                            const Icon(
                              Icons.payments_rounded,
                              color: Colors.white,
                              size: 25,
                            ),
                            const SizedBox(width: 7),
                            Text(
                              _fmtCurrency(_financeTotalAmount),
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
                          title: 'Total Mobil',
                          value: '$totalMobil',
                          icon: Icons.directions_car,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Total Request',
                          value: '$returnedCount',
                          icon: Icons.receipt_long_rounded,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'User',
                          value: '$totalUser',
                          icon: Icons.people,
                          color: Colors.white,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              // Quick Actions grid
              Text(
                'Aksi Cepat',
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              SizedBox(
                height: 250, // Increased to accommodate 3 rows (8 buttons + Kop Surat)
                child: GridView.count(
                  physics: const NeverScrollableScrollPhysics(),
                  crossAxisCount: 4,
                  childAspectRatio: 0.9,
                  mainAxisSpacing: 2,
                  crossAxisSpacing: 2,
                  shrinkWrap: true,
                  children: [
                    _QuickAction(
                      title: 'Jabatan',
                      icon: Icons.badge_rounded,
                      color: const Color(0xFF219150),
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const JabatanScreen(),
                          ),
                        );
                      },
                    ),
                    _QuickAction(
                      title: 'Mobil',
                      icon: Icons.directions_car_rounded,
                      color: const Color(0xFF219150),
                      onTap: () async {
                        await Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const MobilScreen(),
                          ),
                        );
                        if (mounted) _loadCounts();
                      },
                    ),
                    _QuickAction(
                      title: 'Permintaan',
                      icon: Icons.receipt_long_rounded,
                      color: const Color(0xFF219150),
                      onTap: () async {
                        // Lazy import to avoid circular import warnings
                        // ignore: use_build_context_synchronously
                        await Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const PermintaanScreen(),
                          ),
                        );
                        if (mounted) _loadCounts();
                      },
                    ),
                    _QuickAction(
                      title: 'Wallet',
                      icon: Icons.account_balance_wallet,
                      color: const Color(0xFF219150),
                      onTap: () {
                        Navigator.of(context)
                            .push(
                              MaterialPageRoute(
                                builder: (_) => const FinanceHistoryScreen(
                                  returnToFinanceDashboard: false,
                                ),
                              ),
                            )
                            .then((_) => _reloadAll());
                      },
                    ),
                    _QuickAction(
                      title: 'Reimburse',
                      icon: Icons.receipt_long,
                      color: const Color(0xFF219150),
                      onTap: () {
                        Navigator.of(context)
                            .push(
                              MaterialPageRoute(
                                builder: (_) =>
                                    const FinanceReimburseHistoryScreen(
                                      returnToFinanceDashboard: false,
                                    ),
                              ),
                            )
                            .then((_) => _reloadAll());
                      },
                    ),
                    _QuickAction(
                      title: 'Inspeksi',
                      icon: Icons.fact_check,
                      color: const Color(0xFF219150),
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const CoordinatorCarHistoryScreen(
                              forceReturnToAdmin: true,
                            ),
                          ),
                        );
                      },
                    ),
                    _QuickAction(
                      title: 'Return',
                      icon: Icons.keyboard_return,
                      color: const Color(0xFF219150),
                      onTap: () {
                        Navigator.of(context).push(
                          MaterialPageRoute(
                            builder: (_) => const CoordinatorCarHistoryScreen(
                              forceReturnToAdmin: true,
                            ),
                          ),
                        );
                      },
                    ),
                    // Setting Kop Surat - Only for Admin roles (Superadmin, HRD, Administrator)
                    if (userRole != null &&
                        (userRole!.toLowerCase().trim() == 'superadmin' ||
                            userRole!.toLowerCase().trim() == 'administrator' ||
                            userRole!.toLowerCase().trim() == 'human resource development' ||
                            userRole!.toLowerCase().trim() == 'hrd'))
                      _QuickAction(
                        title: 'Kop Surat',
                        icon: Icons.description,
                        color: const Color(0xFF219150),
                        onTap: () {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => const SettingKopSuratScreen(),
                            ),
                          );
                        },
                      ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              // Statistik Permintaan
              Text(
                'Statistik Permintaan',
                style: theme.textTheme.titleMedium?.copyWith(
                  fontWeight: FontWeight.bold,
                ),
              ),
              const SizedBox(height: 8),
              Row(
                children: [
                  Expanded(
                    child: Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      color: Colors.orange.shade50,
                      child: Padding(
                        padding: const EdgeInsets.all(12.0),
                        child: Column(
                          children: [
                            Icon(
                              Icons.pending_actions,
                              color: Colors.orange.shade700,
                              size: 28,
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '$pendingCount',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.bold,
                                color: Colors.orange.shade700,
                              ),
                            ),
                            Text(
                              'Pending',
                              style: TextStyle(
                                fontSize: 11,
                                color: Colors.orange.shade700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      color: const Color(0xFFFFE5E6),
                      child: Padding(
                        padding: const EdgeInsets.all(12.0),
                        child: Column(
                          children: [
                            Icon(
                              Icons.directions_car,
                              color: const Color(0xFFFF5656),
                              size: 28,
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '$borrowedCount',
                              style: const TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.bold,
                                color: Color(0xFFFF5656),
                              ),
                            ),
                            const Text(
                              'Borrowed',
                              style: TextStyle(
                                fontSize: 11,
                                color: Color(0xFFFF5656),
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      color: Colors.green.shade50,
                      child: Padding(
                        padding: const EdgeInsets.all(12.0),
                        child: Column(
                          children: [
                            Icon(
                              Icons.check_circle,
                              color: Colors.green.shade700,
                              size: 28,
                            ),
                            const SizedBox(height: 6),
                            Text(
                              '$returnedCount',
                              style: TextStyle(
                                fontSize: 20,
                                fontWeight: FontWeight.bold,
                                color: Colors.green.shade700,
                              ),
                            ),
                            Text(
                              'Returned',
                              style: TextStyle(
                                fontSize: 11,
                                color: Colors.green.shade700,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ],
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
                              builder: (_) => const PermintaanScreen(),
                            ),
                          )
                          .then((_) {
                            // Refresh data setelah kembali dari permintaan screen
                            _loadRecentPengajuan();
                            _loadCounts();
                          });
                    },
                    child: const Text(
                      'Lihat Semua',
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
                        // ListView untuk menampilkan pengajuan
                        // Jika showAllPengajuan = false: tampilkan max 5 dengan scroll di dalam container
                        // Jika showAllPengajuan = true: tampilkan semua tanpa height constraint, parent handle scroll
                        _showAllPengajuan
                            ? ListView.builder(
                                padding: const EdgeInsets.symmetric(vertical: 8),
                                itemCount: _recentPengajuan.length,
                                shrinkWrap: true,
                                physics: const NeverScrollableScrollPhysics(),
                                itemBuilder: (ctx, i) {
                                  return _buildPengajuanCard(ctx, i);
                                },
                              )
                            : SizedBox(
                                height: 320,
                                child: ListView.builder(
                                  padding: const EdgeInsets.symmetric(vertical: 8),
                                  itemCount: _recentPengajuan.length > 5
                                      ? 5
                                      : _recentPengajuan.length,
                                  physics: const AlwaysScrollableScrollPhysics(),
                                  itemBuilder: (ctx, i) {
                                    return _buildPengajuanCard(ctx, i);
                                  },
                                ),
                              ),
                        // Button untuk expand/collapse jika ada lebih dari 5 pengajuan
                        if (_recentPengajuan.length > 5)
                          Padding(
                            padding: const EdgeInsets.only(top: 8.0),
                            child: TextButton.icon(
                              onPressed: () {
                                setState(() {
                                  _showAllPengajuan = !_showAllPengajuan;
                                });
                              },
                              icon: Icon(
                                _showAllPengajuan
                                    ? Icons.expand_less
                                    : Icons.expand_more,
                                size: 18,
                              ),
                              label: Text(
                                _showAllPengajuan
                                    ? 'Tampilkan Lebih Sedikit'
                                    : 'Lihat Semua (${_recentPengajuan.length})',
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: const Color(0xFF219150),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
              const SizedBox(height: 8),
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
          // Navigate to different screens based on selected index
          if (i == 1) {
            // Pengguna - Navigate to UserScreen
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const UserScreen()))
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  // Refresh data setelah kembali dari pengguna screen
                  _loadRecentPengajuan();
                  _loadCounts();
                });
          } else if (i == 2) {
            // Jabatan - Navigate to JabatanScreen
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const JabatanScreen()))
                .then((_) => setState(() => _selectedIndex = 0));
          } else if (i == 3) {
            // Profil
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                .then((_) => setState(() => _selectedIndex = 0));
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(
            icon: Icon(Icons.people_alt_rounded),
            label: 'Pengguna',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.badge_rounded),
            label: 'Jabatan',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profil'),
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

class _QuickAction extends StatelessWidget {
  final String title;
  final IconData icon;
  final Color color;
  final VoidCallback? onTap;
  const _QuickAction({
    required this.title,
    required this.icon,
    required this.color,
    this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Column(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          CircleAvatar(
            radius: 21,
            backgroundColor: color.withValues(alpha: 0.11),
            child: Icon(icon, color: color, size: 25),
          ),
          const SizedBox(height: 7),
          Text(
            title,
            textAlign: TextAlign.center,
            style: const TextStyle(fontSize: 11),
          ),
        ],
      ),
    );
  }
}
