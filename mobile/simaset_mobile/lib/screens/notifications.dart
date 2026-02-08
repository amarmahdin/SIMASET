import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:intl/intl.dart';
import 'dart:convert';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import 'permintaan_edit.dart';
import 'pengajuan_detail.dart';
import 'permintaan_detail.dart';
import 'finance_reimburse_detail.dart';
import 'finance_advance_detail.dart';
import 'finance_wallet_topup_detail.dart';
import 'finance_wallet_expenses.dart';
import 'employee_reimburse.dart';
import 'employee_advance.dart';
import 'reimburse.dart';
import 'driver_inspection.dart';
import 'driver_inspection_detail.dart';
import 'coordinator_return_detail.dart';
import 'driver_return_detail.dart';

class NotificationsScreen extends StatefulWidget {
  final bool historyOnly;
  const NotificationsScreen({super.key, this.historyOnly = false});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  bool _loading = true;
  bool _refreshing = false;
  List<dynamic> _notifications = [];
  String? _error;
  String _historyFilter = 'all';
  List<dynamic> _sorted(List<dynamic> items) {
    final list = [...items];
    list.sort((a, b) {
      final ad = a['createdAt']?.toString() ?? '';
      final bd = b['createdAt']?.toString() ?? '';
      DateTime? aDt;
      DateTime? bDt;
      try {
        aDt = DateTime.parse(ad);
      } catch (_) {}
      try {
        bDt = DateTime.parse(bd);
      } catch (_) {}
      if (aDt == null && bDt == null) return 0;
      if (aDt == null) return 1;
      if (bDt == null) return -1;
      return bDt.compareTo(aDt);
    });
    return list;
  }

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadNotifications();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // NOTE: Jangan hapus listener di dispose() karena socket adalah singleton
    // yang digunakan oleh banyak screen. Callback sudah cek `mounted` sebelum
    // melakukan sesuatu, jadi tidak akan ada masalah.
    // Listener akan tetap aktif dan bekerja untuk semua screen yang membutuhkan.
    super.dispose();
  }

  void _setupSocketListeners() {
    // Listen to new notifications - auto-add to list and refresh
    // SEMUA notifikasi baru harus bunyi (untuk semua jabatan)
    SocketService.on('new-notification', (data) {
      debugPrint(
        '🔔 [NotificationsScreen] Received new-notification event: $data',
      );
      if (mounted) {
        // Play notification sound untuk SEMUA jabatan yang menerima notifikasi
        SoundService.playNotificationSound();
        // Always refresh full list untuk memastikan data terbaru
        debugPrint('🔄 [NotificationsScreen] Refreshing notification list...');
        _loadNotifications();
      }
    });

    // Listen to new requests notification
    // HRD/Admin menerima notifikasi pengajuan baru dari Employee
    SocketService.on('new-request', (data) {
      debugPrint('🔔 [NotificationsScreen] Received new-request event: $data');
      if (mounted) {
        // Play notification sound karena HRD/Admin menerima notifikasi
        SoundService.playNotificationSound();
        // Refresh notification list untuk memastikan notifikasi muncul
        debugPrint(
          '🔄 [NotificationsScreen] Refreshing notification list after new-request...',
        );
        _loadNotifications();
      }
    });

    // Listen to approval notifications
    // Employee menerima notifikasi bahwa pengajuan mereka di-approve
    SocketService.on('request-approved', (data) {
      if (mounted) {
        // Play notification sound saat Employee menerima notifikasi approve
        SoundService.playNotificationSound();
        // Refresh notification list untuk memastikan notifikasi muncul
        _loadNotifications();
      }
    });

    // Listen to rejection notifications
    SocketService.on('request-rejected', (data) {
      if (mounted) {
        // Play notification sound saat Employee menerima notifikasi reject
        SoundService.playNotificationSound();
        // Refresh notification list untuk memastikan notifikasi muncul
        _loadNotifications();
      }
    });

    // Listen to request updates - mungkin ada notifikasi baru yang muncul
    SocketService.on('request-updated', (data) {
      if (mounted) {
        // Check if this is a status change that should trigger notification
        if (data is Map && data['status'] != null) {
          final status = data['status'].toString().toLowerCase();
          // Refresh list untuk status changes yang penting
          if (status == 'approved' ||
              status == 'rejected' ||
              status == 'borrowed' ||
              status == 'returned') {
            _loadNotifications();
          }
        }
      }
    });

    // Listen to notification-deleted event - refresh list when notification is deleted
    SocketService.on('notification-deleted', (data) {
      debugPrint(
        '🗑️ [NotificationsScreen] Received notification-deleted event: $data',
      );
      if (mounted) {
        // Refresh notification list when a notification is deleted
        _loadNotifications();
      }
    });
  }

  Future<void> _loadNotifications() async {
    if (_refreshing) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      debugPrint('📡 [NotificationsScreen] Fetching notifications from API...');
      final res = await dio.get('/notifications/all');
      if (!mounted) return;

      int notificationCount = 0;
      if (res.data is Map && res.data['notifications'] is List) {
        final notifications = res.data['notifications'] as List<dynamic>;
        notificationCount = notifications.length;
        setState(() {
          _notifications = notifications;
        });
        debugPrint(
          '✅ [NotificationsScreen] Loaded $notificationCount notifications from API',
        );
        await _markAllNotificationsAsRead();
      } else if (res.data is List) {
        final notifications = res.data as List<dynamic>;
        notificationCount = notifications.length;
        setState(() {
          _notifications = notifications;
        });
        debugPrint(
          '✅ [NotificationsScreen] Loaded $notificationCount notifications from API',
        );
        await _markAllNotificationsAsRead();
      } else {
        setState(() {
          _notifications = [];
        });
        debugPrint(
          '⚠️ [NotificationsScreen] No notifications found in response',
        );
      }
    } catch (e) {
      debugPrint('❌ [NotificationsScreen] Error loading notifications: $e');
      if (!mounted) return;
      setState(() {
        _error = e is DioException
            ? (e.response?.data?['msg'] ?? 'Gagal memuat notifikasi')
            : 'Gagal memuat notifikasi';
        _notifications = [];
      });
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    await _loadNotifications();
    if (mounted) {
      setState(() => _refreshing = false);
    }
  }

  Future<void> _markAsRead(String notificationId) async {
    try {
      await dio.patch('/notifications/$notificationId/read');
    } catch (_) {
      // Ignore errors
    }
  }

  Future<void> _markAllNotificationsAsRead() async {
    try {
      for (final raw in _notifications) {
        final n = raw as Map<String, dynamic>;
        final isRead = n['is_read'] == true;
        final id = n['uuid']?.toString() ?? '';
        if (!isRead && id.isNotEmpty) {
          await _markAsRead(id);
        }
      }
    } catch (e) {
      debugPrint('❌ Failed to mark all notifications as read: $e');
    }
  }

  Future<void> _handleNotificationTap(Map<String, dynamic> notification) async {
    // Mark as read or dismiss based on notification type
    final type = notification['type']?.toString() ?? '';
    final rawData = notification['data'];
    Map<String, dynamic> data = {};
    if (rawData is Map) {
      data = rawData as Map<String, dynamic>;
    } else if (rawData is String) {
      try {
        final decoded = jsonDecode(rawData);
        if (decoded is Map) {
          data = Map<String, dynamic>.from(decoded);
        }
      } catch (_) {}
    }

    final t = type.toLowerCase();
    final isDriverAssignment =
        (t.contains('driver') &&
            (t.contains('assigned') || t.contains('selected'))) ||
        t == 'driver_assigned' ||
        t == 'driver-assigned';

    if (isDriverAssignment) {
      final reqId =
          (data['permintaan_id'] ??
                  data['request_id'] ??
                  (data['permintaan'] is Map
                      ? (data['permintaan']['uuid'] ?? data['permintaan']['id'])
                      : null) ??
                  notification['permintaan_id'] ??
                  notification['request_id'] ??
                  '')
              .toString();
      if (reqId.isNotEmpty) {
        if (!mounted) return;
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => PermintaanDetailScreen(permintaanId: reqId),
              ),
            )
            .then((_) => _refresh());
        return;
      }
    }

    // Navigate based on notification type and data
    // 1) Pengajuan-related navigation
    if (type == 'inspection_rejected') {
      final tripId =
          (data['related_id'] ??
                  data['trip_id'] ??
                  data['pengajuan_id'] ??
                  data['pengajuan_uuid'] ??
                  '')
              .toString();
      if (tripId.isNotEmpty) {
        if (!mounted) return;
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => DriverInspectionScreen(tripId: tripId),
              ),
            )
            .then((_) => _refresh());
        return;
      }
    }
    if (type == 'inspection_pending') {
      final tripId =
          (data['related_id'] ??
                  data['trip_id'] ??
                  data['pengajuan_id'] ??
                  data['pengajuan_uuid'] ??
                  '')
              .toString();
      if (tripId.isNotEmpty) {
        final proceed = await _confirmProceedIfStale(
          notification['createdAt']?.toString(),
        );
        if (!proceed || !mounted) return;
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => DriverInspectionDetailScreen(tripId: tripId),
              ),
            )
            .then((_) => _refresh());
        return;
      }
    }

    if (type == 'return_request') {
      final reqId = (data['related_id'] ?? data['id'] ?? '').toString();
      if (reqId.isNotEmpty) {
        if (!mounted) return;
        
        // Cek role untuk menentukan detail mana yang akan dibuka
        try {
          final me = await dio.get('/me');
          final userData = me.data as Map<String, dynamic>;
          final role = (userData['role'] ?? userData['Role']?['name'] ?? '').toString().toLowerCase();
          final isDvr = role.contains('driver') || role.contains('pengemudi');
          
          if (isDvr) {
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => DriverReturnDetailScreen(tripId: reqId),
                  ),
                )
                .then((_) => _refresh());
          } else {
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => CoordinatorReturnDetailScreen(permintaanId: reqId),
                  ),
                )
                .then((_) => _refresh());
          }
        } catch (_) {
          // Fallback ke CoordinatorReturnDetailScreen (yang sekarang menangani role-based UI juga)
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => CoordinatorReturnDetailScreen(permintaanId: reqId),
                ),
              )
              .then((_) => _refresh());
        }
        return;
      }
    }

    if ((data['pengajuan_id'] != null || data['pengajuan_uuid'] != null)) {
      final proceed = await _confirmProceedIfStale(
        notification['createdAt']?.toString(),
      );
      if (!proceed) return;
      final pengajuanId =
          (data['pengajuan_id'] ??
                  data['pengajuan_uuid'] ??
                  data['trip_id'] ??
                  data['id'] ??
                  notification['pengajuan_id'] ??
                  notification['pengajuan_uuid'] ??
                  '')
              .toString();

      // Get user role to determine navigation
      String? userRole;
      try {
        final me = await dio.get('/me');
        if (me.data is Map) {
          userRole = me.data['role']?.toString();
        }
      } catch (_) {
        // Ignore error
      }

      final isDriver =
          (userRole ?? '').toLowerCase() == 'driver' ||
          (userRole ?? '').toLowerCase() == 'pengemudi';
      if (isDriver) {
        final permintaanId =
            (data['permintaan_id'] ??
                    data['request_id'] ??
                    (data['permintaan'] is Map
                        ? (data['permintaan']['uuid'] ??
                              data['permintaan']['id'])
                        : null) ??
                    notification['permintaan_id'] ??
                    notification['request_id'] ??
                    '')
                .toString();
        if (permintaanId.isNotEmpty) {
          if (!mounted) return;
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) =>
                      PermintaanDetailScreen(permintaanId: permintaanId),
                ),
              )
              .then((_) => _refresh());
          return;
        }
        try {
          final res = await dio.get('/pengajuan/$pengajuanId');
          String pid = '';
          if (res.data is Map) {
            final m = res.data as Map<String, dynamic>;
            pid =
                (m['request_id'] ??
                        m['permintaan_id'] ??
                        m['uuid'] ??
                        m['id'] ??
                        '')
                    .toString();
          }
          if (pid.isNotEmpty && mounted) {
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => PermintaanDetailScreen(permintaanId: pid),
                  ),
                )
                .then((_) => _refresh());
            return;
          }
        } catch (_) {}
      }

      // Navigate based on type and role
      if (!mounted) return;

      if (type == 'inspection_rejected') {
        final tripId =
            (data['related_id'] ??
                    data['trip_id'] ??
                    data['pengajuan_id'] ??
                    data['pengajuan_uuid'] ??
                    '')
                .toString();
        if (tripId.isNotEmpty) {
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => DriverInspectionScreen(tripId: tripId),
                ),
              )
              .then((_) => _refresh());
          return;
        }
      }

      if (type == 'new_request') {
        // For HRD/Admin: go to permintaan edit (bukan detail)
        // For Employee: go to pengajuan detail
        if (userRole == 'Human Resource Development' ||
            userRole == 'Superadmin' ||
            userRole == 'Administrator') {
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) =>
                      PermintaanEditScreen(permintaanId: pengajuanId),
                ),
              )
              .then((_) => _refresh());
        } else {
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) =>
                      PengajuanDetailScreen(pengajuanId: pengajuanId),
                ),
              )
              .then((_) => _refresh());
        }
      } else if (type == 'request_approved' || type == 'request_rejected') {
        // For Employee: go to pengajuan detail
        if (!mounted) return;
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => PengajuanDetailScreen(pengajuanId: pengajuanId),
              ),
            )
            .then((_) => _refresh());
      } else if (type == 'return_approved') {
        if (!mounted) return;
        if (isDriver) {
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => DriverReturnDetailScreen(tripId: pengajuanId),
                ),
              )
              .then((_) => _refresh());
        } else {
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => PengajuanDetailScreen(pengajuanId: pengajuanId),
                ),
              )
              .then((_) => _refresh());
        }
      } else {
        // Default: try pengajuan detail first
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) => PengajuanDetailScreen(pengajuanId: pengajuanId),
              ),
            )
            .then((_) => _refresh());
      }
      return;
    }

    // 2) Finance-related navigation: reimburse, advance, wallet
    // Check if this is a rejected reimburse/advance for Employee role
    // If so, open the resubmit screen instead of detail screen
    String? userRole;
    try {
      final me = await dio.get('/me');
      if (me.data is Map) {
        userRole = me.data['role']?.toString();
      }
    } catch (_) {
      // Ignore error
    }

    // Reimburse detail or resubmit
    // IMPORTANT: Check reimburse FIRST before wallet topup
    // Also check data['id'] as fallback if type contains 'reimburse'
    final reimburseId =
        (data['reimburse_id'] ??
                data['reimburse_uuid'] ??
                (data['reimburse'] is Map
                    ? (data['reimburse']['uuid'] ?? data['reimburse']['id'])
                    : null) ??
                // Fallback: if type contains 'reimburse', data['id'] might be reimburse ID
                (type.contains('reimburse') ? data['id'] : null))
            ?.toString();
    if (reimburseId != null && reimburseId.isNotEmpty) {
      final proceed = await _confirmProceedIfStale(
        notification['createdAt']?.toString(),
      );
      if (!proceed) return;
      if (!mounted) return;

      // If rejected and user is Employee or Driver, open resubmit screen
      if (type == 'reimburse_rejected' || type.contains('rejected')) {
        final isEmployee = userRole == 'Employee' || userRole == 'employee';
        final isDriver = userRole == 'Driver' || userRole == 'driver';

        if (isEmployee || isDriver) {
          // Fetch reimburse detail to get tripId and other data
          try {
            final reimburseRes = await dio.get(
              '/finance/reimburse/$reimburseId',
            );
            if (reimburseRes.data is Map) {
              final reimburseData =
                  reimburseRes.data['data'] ?? reimburseRes.data;
              final tripId =
                  (reimburseData['trip_id'] ??
                          reimburseData['tripId'] ??
                          (reimburseData['trip'] is Map
                              ? (reimburseData['trip']['uuid'] ??
                                    reimburseData['trip']['id'])
                              : null))
                      ?.toString();

              if (tripId != null && tripId.isNotEmpty && mounted) {
                // Navigate based on role
                if (isEmployee) {
                  Navigator.of(context)
                      .push(
                        MaterialPageRoute(
                          builder: (_) => EmployeeReimburseScreen(
                            tripId: tripId,
                            initialData: {
                              ...reimburseData,
                              'reimburse_id': reimburseId,
                            },
                          ),
                        ),
                      )
                      .then((_) => _refresh());
                } else if (isDriver) {
                  Navigator.of(context)
                      .push(
                        MaterialPageRoute(
                          builder: (_) => ReimburseScreen(
                            tripId: tripId,
                            initialData: {
                              ...reimburseData,
                              'reimburse_id': reimburseId,
                            },
                          ),
                        ),
                      )
                      .then((_) => _refresh());
                }
                return;
              }
            }
          } catch (e) {
            debugPrint('Error fetching reimburse detail for resubmit: $e');
          }
        }
      }

      // Default: navigate to detail screen
      if (!mounted) return;
      Navigator.of(context)
          .push(
            MaterialPageRoute(
              builder: (_) =>
                  FinanceReimburseDetailScreen(reimburseId: reimburseId),
            ),
          )
          .then((_) => _refresh());
      return;
    }

    // If type contains 'reimburse' but reimburseId is null,
    // this might be a reimburse notification with different data structure
    // Don't proceed to wallet topup in this case
    if (type.contains('reimburse')) {
      debugPrint(
        'Reimburse notification detected but reimburseId not found, skipping wallet/advance checks',
      );
      return;
    }

    // Advance detail or resubmit
    final advanceId =
        (data['advance_id'] ??
                data['advance_uuid'] ??
                (data['advance'] is Map
                    ? (data['advance']['uuid'] ?? data['advance']['id'])
                    : null) ??
                data['reference_id'] // commonly used for wallet-linked advances
                )
            ?.toString();
    if (advanceId != null && advanceId.isNotEmpty) {
      if (!mounted) return;

      // If rejected and user is Employee, open resubmit screen
      if ((type == 'advance_rejected' || type.contains('rejected')) &&
          (userRole == 'Employee' || userRole == 'employee')) {
        // Fetch advance detail to get data for resubmit
        try {
          final advanceRes = await dio.get('/finance/advance/$advanceId');
          if (advanceRes.data is Map) {
            final advanceData = advanceRes.data['data'] ?? advanceRes.data;

            if (mounted) {
              Navigator.of(context)
                  .push(
                    MaterialPageRoute(
                      builder: (_) => EmployeeAdvanceScreen(
                        initialData: {
                          ...advanceData,
                          'advance_id': advanceId,
                          'advance_uuid': advanceId,
                        },
                      ),
                    ),
                  )
                  .then((_) => _refresh());
              return;
            }
          }
        } catch (e) {
          debugPrint('Error fetching advance detail for resubmit: $e');
        }
      }

      // Default: navigate to detail screen
      if (!mounted) return;
      Navigator.of(context)
          .push(
            MaterialPageRoute(
              builder: (_) => FinanceAdvanceDetailScreen(advanceId: advanceId),
            ),
          )
          .then((_) => _refresh());
      return;
    }

    // Wallet topup detail
    // IMPORTANT: Only navigate to wallet topup if:
    // 1. Type explicitly contains 'topup' or 'wallet_topup'
    // 2. Type does NOT contain 'reimburse'
    // 3. There's no reimburse_id in data
    // 4. Use transaction_id or wallet_transaction_id (NOT data['id'] as it might be reimburse_id)
    if (type.contains('reimburse')) {
      // This is a reimburse notification, skip wallet topup check
      debugPrint('Skipping wallet topup - this is a reimburse notification');
    } else if ((type.contains('topup') || type.contains('wallet_topup'))) {
      // Only use transaction-specific fields, NOT data['id'] to avoid confusion with reimburse_id
      final topupId =
          (data['transaction_id'] ??
                  data['wallet_transaction_id'] ??
                  (data['transaction'] is Map
                      ? data['transaction']['id']
                      : null))
              ?.toString();
      // Additional safety check: make sure there's no reimburse_id in data
      final hasReimburseId =
          data['reimburse_id'] != null ||
          data['reimburse_uuid'] != null ||
          (data['reimburse'] is Map);
      if (topupId != null && topupId.isNotEmpty && !hasReimburseId) {
        if (!mounted) return;
        Navigator.of(context)
            .push(
              MaterialPageRoute(
                builder: (_) =>
                    FinanceWalletTopupDetailScreen(transactionId: topupId),
              ),
            )
            .then((_) => _refresh());
        return;
      } else if (hasReimburseId) {
        debugPrint(
          'Skipping wallet topup - notification contains reimburse_id',
        );
      }
    }

    // Wallet expense detail
    final expenseUuid =
        (data['expense_uuid'] ??
                (data['expense'] is Map ? data['expense']['uuid'] : null) ??
                data['reference_id'])
            ?.toString();
    if ((type.contains('expense') || type.contains('wallet_spend')) &&
        expenseUuid != null &&
        expenseUuid.isNotEmpty) {
      if (!mounted) return;
      Navigator.of(context)
          .push(
            MaterialPageRoute(
              builder: (_) =>
                  FinanceWalletExpenseDetailScreen(expenseUuid: expenseUuid),
            ),
          )
          .then((_) => _refresh());
      return;
    }
  }

  IconData _getNotificationIcon(String? type) {
    switch (type) {
      case 'new_request':
        return Icons.add_circle_outline;
      case 'request_approved':
        return Icons.check_circle_outline;
      case 'request_rejected':
        return Icons.cancel_outlined;
      case 'return_request':
        return Icons.undo;
      case 'return_approved':
        return Icons.check_circle;
      case 'inspection_pending':
        return Icons.pending_actions;
      case 'inspection_rejected':
        return Icons.cancel_outlined;
      default:
        return Icons.notifications_outlined;
    }
  }

  String _formatDateTime(String? dateTime) {
    if (dateTime == null || dateTime.isEmpty) return '';
    try {
      final dt = DateTime.parse(dateTime);
      final now = DateTime.now();
      final diff = now.difference(dt);

      if (diff.inDays > 7) {
        return DateFormat('dd MMM yyyy, HH:mm').format(dt);
      } else if (diff.inDays > 0) {
        return '${diff.inDays} hari yang lalu';
      } else if (diff.inHours > 0) {
        return '${diff.inHours} jam yang lalu';
      } else if (diff.inMinutes > 0) {
        return '${diff.inMinutes} menit yang lalu';
      } else {
        return 'Baru saja';
      }
    } catch (_) {
      return dateTime;
    }
  }

  bool _isStale(
    String? createdAt, {
    Duration threshold = const Duration(days: 3),
  }) {
    if (createdAt == null || createdAt.isEmpty) return false;
    try {
      final dt = DateTime.parse(createdAt);
      final age = DateTime.now().difference(dt);
      return age > threshold;
    } catch (_) {
      return false;
    }
  }

  Future<bool> _confirmProceedIfStale(String? createdAt) async {
    final isStale = _isStale(createdAt);
    if (!isStale) return true;
    if (!mounted) return false;
    final proceed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Notifikasi Lama'),
        content: const Text(
          'Notifikasi ini sudah lama, data mungkin tidak relevan. Tetap buka halaman yang dituju?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Tetap Buka'),
          ),
        ],
      ),
    );
    return proceed == true;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: Text(widget.historyOnly ? 'Riwayat Notifikasi' : 'Notifikasi'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading && _notifications.isEmpty
          ? const Center(child: CircularProgressIndicator())
          : _error != null && _notifications.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(Icons.error_outline, size: 64, color: Colors.grey[400]),
                  const SizedBox(height: 16),
                  Text(_error!, style: TextStyle(color: Colors.grey[600])),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: _loadNotifications,
                    child: const Text('Coba Lagi'),
                  ),
                ],
              ),
            )
          : _notifications.isEmpty
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Icon(
                    Icons.notifications_none,
                    size: 64,
                    color: Colors.grey[400],
                  ),
                  const SizedBox(height: 16),
                  Text(
                    'Tidak ada notifikasi',
                    style: TextStyle(color: Colors.grey[600]),
                  ),
                ],
              ),
            )
          : Column(
              children: [
                if (!widget.historyOnly)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      vertical: 8,
                      horizontal: 8,
                    ),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const Text(
                          '10 Notifikasi Terbaru',
                          style: TextStyle(
                            fontWeight: FontWeight.w700,
                            fontSize: 16,
                          ),
                        ),
                        TextButton(
                          onPressed: () {
                            Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => const NotificationsScreen(
                                  historyOnly: true,
                                ),
                              ),
                            );
                          },
                          child: const Text('Lihat Riwayat'),
                        ),
                      ],
                    ),
                  ),
                Expanded(
                  child: RefreshIndicator(
                    onRefresh: _refresh,
                    child: ListView(
                      padding: const EdgeInsets.all(8),
                      children: [
                        if (widget.historyOnly)
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              vertical: 4,
                              horizontal: 8,
                            ),
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                DropdownButton<String>(
                                  value: _historyFilter,
                                  items: const [
                                    DropdownMenuItem(
                                      value: 'all',
                                      child: Text('Semua Status'),
                                    ),
                                    DropdownMenuItem(
                                      value: 'unread',
                                      child: Text('Belum Dibaca'),
                                    ),
                                    DropdownMenuItem(
                                      value: 'read',
                                      child: Text('Sudah Dibaca'),
                                    ),
                                  ],
                                  onChanged: (val) {
                                    if (val != null) {
                                      setState(() => _historyFilter = val);
                                    }
                                  },
                                ),
                              ],
                            ),
                          ),
                        ...(widget.historyOnly
                                ? _sorted(_notifications).skip(10)
                                : _sorted(_notifications).take(10))
                            .where((n) {
                              if (!widget.historyOnly) return true;
                              final notif = n as Map<String, dynamic>;
                              final isRead = notif['is_read'] == true;
                              switch (_historyFilter) {
                                case 'unread':
                                  return !isRead;
                                case 'read':
                                  return isRead;
                                default:
                                  return true;
                              }
                            })
                            .map((n) {
                              final notif = n as Map<String, dynamic>;
                              final isRead = notif['is_read'] == true;
                              final type = notif['type']?.toString() ?? '';
                              final title =
                                  notif['title']?.toString() ?? 'Notifikasi';
                              final content =
                                  notif['content']?.toString() ?? '';
                              final createdAt =
                                  notif['createdAt']?.toString() ?? '';
                              return Card(
                                margin: const EdgeInsets.symmetric(
                                  vertical: 4,
                                  horizontal: 8,
                                ),
                                color: isRead ? Colors.white : Colors.green[50],
                                elevation: 0,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                  side: BorderSide(
                                    color: Colors.grey[300]!,
                                    width: 1,
                                  ),
                                ),
                                child: ListTile(
                                  leading: CircleAvatar(
                                    backgroundColor: Colors.grey[100],
                                    child: Icon(
                                      _getNotificationIcon(type),
                                      color: Colors.grey[700],
                                      size: 24,
                                    ),
                                  ),
                                  title: Text(
                                    title,
                                    style: TextStyle(
                                      fontWeight: isRead
                                          ? FontWeight.normal
                                          : FontWeight.bold,
                                      fontSize: 15,
                                    ),
                                  ),
                                  subtitle: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      const SizedBox(height: 4),
                                      Text(
                                        content,
                                        style: TextStyle(
                                          fontSize: 13,
                                          color: Colors.grey[700],
                                        ),
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        _formatDateTime(createdAt),
                                        style: TextStyle(
                                          fontSize: 11,
                                          color: Colors.grey[500],
                                        ),
                                      ),
                                    ],
                                  ),
                                  trailing: isRead
                                      ? null
                                      : Container(
                                          width: 8,
                                          height: 8,
                                          decoration: BoxDecoration(
                                            color: Colors.grey[700],
                                            shape: BoxShape.circle,
                                          ),
                                        ),
                                  onTap: () => _handleNotificationTap(notif),
                                ),
                              );
                            }),
                      ],
                    ),
                  ),
                ),
              ],
            ),
    );
  }
}
