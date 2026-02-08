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
import 'profile.dart';
import 'finance_reimburse_detail.dart';
import 'finance_reimburse_history.dart';
import 'finance_advance_detail.dart';
import 'finance_wallet_topup.dart';
import 'finance_history.dart';

class FinanceDashboard extends StatefulWidget {
  const FinanceDashboard({super.key});

  @override
  State<FinanceDashboard> createState() => _FinanceDashboardState();
}

class _FinanceDashboardState extends State<FinanceDashboard> {
  int _selectedIndex = 0;
  String userName = 'Finance';
  String? userRole;
  String? userId;

  // Stats
  int totalReimburse = 0;
  int pendingReimburse = 0;
  int approvedReimburse = 0;
  double totalAmount = 0;
  int totalWalletCount = 0;

  bool _loadingUser = true;
  bool _loadingStats = false;
  List<dynamic> _recentReimburses = [];
  bool _loadingReimburses = false;

  int _unreadNotificationCount = 0;
  bool _loadingNotifications = false;
  int _messageCount = 0;
  bool _loadingMessages = false;

  List<dynamic> _advances = [];
  bool _loadingAdvances = false;
  bool _listenersInitialized = false;
  bool _postFrameCallbackRegistered = false;
  // Store callback references untuk bisa dihapus saat re-register
  final Map<String, Function(dynamic)> _socketCallbacks = {};

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadUserData();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // Hapus semua listener saat widget di-destroy
    if (_socketCallbacks.isNotEmpty) {
      debugPrint('🗑️ [Dashboard Finance] Removing socket listeners on dispose...');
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
      debugPrint('🔄 [Dashboard Finance] Removing old socket listeners before re-registering...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    
    // Setelah Hot Reload, callback references mungkin hilang tapi flag masih true
    // Jadi kita selalu register ulang untuk memastikan callback menggunakan context yang fresh
    if (_listenersInitialized && _socketCallbacks.isEmpty) {
      debugPrint('⚠️ [Dashboard Finance] Listeners were initialized but callbacks lost (Hot Reload?), re-registering...');
      // Reset flag agar listener terdaftar ulang
      _listenersInitialized = false;
    }
    
    // Skip jika sudah terdaftar dan callbacks masih ada (tidak perlu re-register)
    if (_listenersInitialized && _socketCallbacks.isNotEmpty) {
      debugPrint('⏭️ [Dashboard Finance] Socket listeners already initialized with callbacks, skipping...');
      return;
    }
    
    // Set flag setelah listener lama dihapus
    _listenersInitialized = true;
    debugPrint('👂 [Dashboard Finance] Setting up socket listeners...');
    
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
            
            // Determine payload based on notification type for Finance
            if (type == 'reimburse_submitted' || type.contains('reimburse')) {
              final reimburseId = (notificationData['reimburse_id'] ??
                      notificationData['reimburse_uuid'] ??
                      (type.contains('reimburse') ? notificationData['id'] : null) ??
                      '')
                  .toString();
              if (reimburseId.isNotEmpty) {
                payload = 'target=reimburse_detail;id=$reimburseId';
              }
            } else if (type == 'advance_submitted' || type.contains('advance')) {
              final advanceId = (notificationData['advance_id'] ??
                      notificationData['advance_uuid'] ??
                      (type.contains('advance') ? notificationData['id'] : null) ??
                      '')
                  .toString();
              if (advanceId.isNotEmpty) {
                payload = 'target=advance_detail;id=$advanceId';
              }
            } else if (type.contains('wallet_topup')) {
              final topupId = (notificationData['transaction_id'] ??
                      notificationData['id'] ??
                      notificationData['topup_id'] ??
                      '')
                  .toString();
              if (topupId.isNotEmpty) {
                payload = 'target=wallet_topup_detail;id=$topupId';
              }
            }
          }
        } catch (_) {}
        
        // FCM menangani semua heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
        // Socket.IO listener hanya untuk refresh badge count dan data update
        // Tidak perlu menampilkan heads-up di sini karena FCM sudah menanganinya
        _loadNotificationCount();
        
        // Refresh finance data when relevant notifications arrive
        if (type == 'reimburse_submitted' ||
            type == 'advance_submitted' ||
            type == 'advance_approved' ||
            type == 'advance_rejected' ||
            type.contains('wallet_topup') ||
            type.contains('wallet_spend') ||
            type.contains('reimburse') ||
            type.contains('advance')) {
          debugPrint('🔄 [Finance Dashboard] Refreshing finance data after notification type: $type');
          _loadFinanceData();
        }
      }
    };
    SocketService.on('new-notification', newNotificationCallback);
    _socketCallbacks['new-notification'] = newNotificationCallback;

    final reimburseUpdatedCallback = (data) {
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        debugPrint(
          '🔄 [Finance Dashboard] Reimburse updated, refreshing data...',
        );
        _loadFinanceData();
        _loadNotificationCount();
      }
    };
    SocketService.on('reimburse-updated', reimburseUpdatedCallback);
    _socketCallbacks['reimburse-updated'] = reimburseUpdatedCallback;

    final newReimburseCallback = (data) {
      if (mounted) {
        debugPrint(
          '🔄 [Finance Dashboard] New reimburse received, refreshing data...',
        );
        _loadFinanceData();
        _loadNotificationCount();
      }
    };
    SocketService.on('new-reimburse', newReimburseCallback);
    _socketCallbacks['new-reimburse'] = newReimburseCallback;

    final reimburseSubmittedCallback = (data) {
      if (mounted) {
        debugPrint(
          '🔄 [Finance Dashboard] Reimburse submitted, refreshing data...',
        );
        _loadFinanceData();
        _loadNotificationCount();
      }
    };
    SocketService.on('reimburse-submitted', reimburseSubmittedCallback);
    _socketCallbacks['reimburse-submitted'] = reimburseSubmittedCallback;

    final advanceUpdatedCallback = (data) {
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        debugPrint('🔄 [Finance Dashboard] Advance updated, refreshing data...');
        _loadFinanceData();
        _loadNotificationCount();
      }
    };
    SocketService.on('advance-updated', advanceUpdatedCallback);
    _socketCallbacks['advance-updated'] = advanceUpdatedCallback;

    final notificationDeletedCallback = (data) {
      if (mounted) {
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-deleted', notificationDeletedCallback);
    _socketCallbacks['notification-deleted'] = notificationDeletedCallback;

    // Listen to notification-updated event - update count when notification is marked as read
    final notificationUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard Finance] Received notification-updated event: $data');
      if (mounted) {
        // Refresh notification count after mark as read
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-updated', notificationUpdatedCallback);
    _socketCallbacks['notification-updated'] = notificationUpdatedCallback;

    // Listen to message-updated event - update count when message is marked as read
    final messageUpdatedCallback = (data) {
      debugPrint('✅ [Dashboard Finance] Received message-updated event: $data');
      if (mounted) {
        // Refresh message count after mark as read
        _loadMessageCount();
      }
    };
    SocketService.on('message-updated', messageUpdatedCallback);
    _socketCallbacks['message-updated'] = messageUpdatedCallback;

    final newMessageCallback = (data) {
      if (mounted) {
        // SKIP heads-up untuk new-message karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Finance] Skipping heads-up for new-message (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('new-message', newMessageCallback);
    _socketCallbacks['new-message'] = newMessageCallback;

    // Ensure badge updates when server emits refresh-notifications
    final refreshNotificationsCallback = (data) {
      if (mounted) {
        _loadNotificationCount();
      }
    };
    SocketService.on('refresh-notifications', refreshNotificationsCallback);
    _socketCallbacks['refresh-notifications'] = refreshNotificationsCallback;
    
    final messageDeletedCallback = (data) {
      if (mounted) {
        _loadMessageCount();
      }
    };
    SocketService.on('message-deleted', messageDeletedCallback);
    _socketCallbacks['message-deleted'] = messageDeletedCallback;
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _loadNotificationCount();
    _loadMessageCount();
    // Setup socket listeners setelah dependencies berubah (untuk Hot Reload)
    // Reset flag dulu agar listeners bisa terdaftar ulang
    _listenersInitialized = false;
    _setupSocketListeners();
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final userData = res.data as Map<String, dynamic>;
      final roleRaw = userData['role'] ?? userData['Role']?['name'] ?? '';
      // Keep original role format (capitalized) for socket room joining
      final role = roleRaw.toString();
      final roleLower = role.toLowerCase();

      final userIdStr = userData['uuid']?.toString() ?? '';

      setState(() {
        userName = (userData['name'] ?? 'Finance').toString();
        userRole = roleLower;
        userId = userIdStr;
        _loadingUser = false;
      });

      // Ensure socket is connected and joined to correct room
      // Use original role format (capitalized) to match backend room names
      if (role.isNotEmpty && userIdStr.isNotEmpty) {
        // Connect socket if not already connected
        if (!SocketService.isConnected) {
          await SocketService.connect(role, userIdStr);
        } else {
          // Update room to ensure we're in the correct room
          SocketService.updateRoom(role, userIdStr);
        }
        // After ensuring connection, set up listeners
        // Reset flag dulu agar listeners bisa terdaftar ulang
        _listenersInitialized = false;
        _setupSocketListeners();
      }

      _loadFinanceData();
      _loadNotificationCount();
      _loadMessageCount();
    } catch (_) {
      if (mounted) {
        setState(() {
          _loadingUser = false;
        });
      }
    }
  }

  Future<void> _loadFinanceData() async {
    if (_loadingStats || _loadingReimburses || _loadingAdvances) return;

    setState(() {
      _loadingStats = true;
      _loadingReimburses = true;
      _loadingAdvances = true;
    });

    try {
      // Fetch stats
      final statsRes = await dio.get('/finance/reimburse-stats');
      if (!mounted) return;

      if (statsRes.data is Map) {
        final statsData = statsRes.data['data'] ?? statsRes.data;
        if (mounted) {
          setState(() {
            final tr = statsData['totalReimburse'];
            final pr = statsData['pendingReimburse'];
            final ar = statsData['approvedReimburse'];
            final ta = statsData['totalAmount'];

            totalReimburse = tr is num
                ? tr.toInt()
                : int.tryParse((tr ?? 0).toString()) ?? 0;
            pendingReimburse = pr is num
                ? pr.toInt()
                : int.tryParse((pr ?? 0).toString()) ?? 0;
            approvedReimburse = ar is num
                ? ar.toInt()
                : int.tryParse((ar ?? 0).toString()) ?? 0;

            if (ta is num) {
              totalAmount = ta.toDouble();
            } else if (ta is String) {
              totalAmount = double.tryParse(ta) ?? 0.0;
            } else {
              totalAmount = 0.0;
            }

            _loadingStats = false;
          });
        }
      }

      // Fetch reimburses (pending/rejected only)
      final reimburseRes = await dio.get('/finance/reimburses');
      if (!mounted) return;

      if (reimburseRes.data is Map) {
        final reimbursesData =
            reimburseRes.data['reimburses'] ??
            reimburseRes.data['data']?['reimburses'] ??
            [];
        final allReimburses = reimbursesData as List<dynamic>;

        // Filter out approved reimburses
        final filteredReimburses = allReimburses.where((r) {
          final status = (r['status'] ?? '').toString().toLowerCase();
          return status != 'approved';
        }).toList();

        if (mounted) {
          setState(() {
            _recentReimburses = filteredReimburses;
            _loadingReimburses = false;
          });
        }
      }

      final advanceRes = await dio.get('/finance/advances');
      if (!mounted) return;
      List<dynamic> advancesData = [];
      if (advanceRes.data is Map) {
        advancesData = advanceRes.data['data'] ?? [];
      } else if (advanceRes.data is List) {
        advancesData = advanceRes.data as List<dynamic>;
      }
      final filteredAdvances = advancesData.where((a) {
        final s = (a['status'] ?? '').toString().toLowerCase();
        return s == 'pending' || s == 'rejected';
      }).toList();
      if (mounted) {
        setState(() {
          _advances = filteredAdvances;
          _loadingAdvances = false;
        });
      }

      // Fetch wallet transactions and compute Total Wallet (Top Up + Advance)
      final walletRes = await dio.get('/finance/wallet/transactions');
      List<dynamic> walletItems = [];
      if (walletRes.data is Map) {
        walletItems = walletRes.data['data'] ?? [];
      } else if (walletRes.data is List) {
        walletItems = walletRes.data as List<dynamic>;
      }
      int walletCount = 0;
      for (final item in walletItems) {
        if (item is Map) {
          final type = (item['transaction_type'] ?? '').toString();
          if (type == 'topup' || type == 'advance_release') {
            walletCount += 1;
          }
        }
      }
      if (mounted) {
        setState(() {
          totalWalletCount = walletCount;
        });
      }
    } catch (e) {
      debugPrint('❌ [Finance Dashboard] Error loading finance data: $e');
      if (mounted) {
        setState(() {
          _loadingStats = false;
          _loadingReimburses = false;
          _loadingAdvances = false;
          _recentReimburses = [];
          _advances = [];
        });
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
          _loadingNotifications = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingNotifications = false);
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
          _loadingMessages = false;
        });
      }
    } catch (_) {
      if (mounted) {
        setState(() => _loadingMessages = false);
      }
    }
  }

  String _getStatusLabel(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return 'Pending';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      default:
        return status ?? '-';
    }
  }

  Color _getStatusColor(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return Colors.orange;
      case 'approved':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  IconData _getStatusIcon(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return Icons.access_time;
      case 'approved':
        return Icons.check_circle_outline;
      case 'rejected':
        return Icons.cancel_outlined;
      default:
        return Icons.receipt_long;
    }
  }

  String _fmtDateLong(DateTime d) {
    const months = [
      'Januari',
      'Februari',
      'Maret',
      'April',
      'Mei',
      'Juni',
      'Juli',
      'Agustus',
      'September',
      'Oktober',
      'November',
      'Desember',
    ];
    return '${d.day} ${months[d.month - 1]} ${d.year}';
  }

  String _fmtDateTimeStr(String? dateStr) {
    if (dateStr == null || dateStr.isEmpty) return '-';
    try {
      final d = DateTime.parse(dateStr).toLocal();
      final hh = d.hour.toString().padLeft(2, '0');
      final mm = d.minute.toString().padLeft(2, '0');
      return '${_fmtDateLong(d)} $hh:$mm';
    } catch (_) {
      return dateStr;
    }
  }

  Widget _miniSummary({
    required String title,
    required String value,
    required IconData icon,
    required Color color,
  }) {
    return Expanded(
      child: Column(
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
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
          ),
          Text(
            title,
            style: const TextStyle(fontSize: 11, color: Colors.white),
            maxLines: 2,
            overflow: TextOverflow.ellipsis,
            textAlign: TextAlign.center,
          ),
        ],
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
          // Reset flag dulu agar listeners bisa terdaftar ulang setelah Hot Reload
          _listenersInitialized = false;
          _setupSocketListeners();
        }
      });
    }

    if (_loadingUser) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        body: const Center(child: CircularProgressIndicator()),
      );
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
            Text(
              userName,
              style: theme.textTheme.titleMedium?.copyWith(
                color: const Color(0xFF219150),
                fontWeight: FontWeight.bold,
              ),
            ),
          ],
        ),
        actions: [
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
        onRefresh: _loadFinanceData,
        child: SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          child: Padding(
            padding: const EdgeInsets.fromLTRB(18, 8, 18, 18),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Green Summary Card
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
                        offset: const Offset(0, 2),
                      ),
                    ],
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            Icons.account_balance_wallet,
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
                                'Rp${NumberFormat('#,###').format(totalAmount).replaceAll(',', '.')}',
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
                          _miniSummary(
                            title: 'Total Reimburse',
                            value: '$totalReimburse',
                            icon: Icons.receipt_long_rounded,
                            color: Colors.white,
                          ),
                          _miniSummary(
                            title: 'Total Wallet',
                            value: '$totalWalletCount',
                            icon: Icons.account_balance_wallet,
                            color: Colors.white,
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Wallet Terbaru',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        Navigator.of(context)
                            .push(
                              MaterialPageRoute(
                                builder: (_) => const FinanceHistoryScreen(),
                              ),
                            )
                            .then((_) {
                              _loadFinanceData();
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
                _loadingAdvances
                    ? const Center(
                        child: Padding(
                          padding: EdgeInsets.all(16.0),
                          child: CircularProgressIndicator(),
                        ),
                      )
                    : _advances.isEmpty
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
                                  'Belum ada advance',
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: Colors.grey[600],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      )
                    : (_advances.length >= 3)
                    ? SizedBox(
                        height: 240,
                        child: ListView.builder(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          itemCount: _advances.length,
                          shrinkWrap: true,
                          physics: const AlwaysScrollableScrollPhysics(),
                          itemBuilder: (ctx, i) {
                            final advance =
                                _advances[i] as Map<String, dynamic>;
                            final requesterName =
                                advance['requester']?['name']?.toString() ??
                                '-';
                            final title = advance['title']?.toString() ?? '-';
                            final status = advance['status']?.toString() ?? '';
                            final statusLabel = _getStatusLabel(status);
                            final statusColor = _getStatusColor(status);
                            num amount = 0;
                            final amountValue =
                                advance['requested_amount'] ??
                                advance['amount'];
                            if (amountValue is num) {
                              amount = amountValue;
                            } else if (amountValue is String) {
                              amount = num.tryParse(amountValue) ?? 0;
                            }
                            final dateStr =
                                (advance['created_at'] ??
                                        advance['createdAt'] ??
                                        '')
                                    .toString();
                            final dateTimeStr = _fmtDateTimeStr(dateStr);
                            return Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: InkWell(
                                onTap: () {
                                  final id = advance['uuid']?.toString() ?? '';
                                  if (id.isNotEmpty) {
                                    Navigator.of(context).push(
                                      MaterialPageRoute(
                                        builder: (_) =>
                                            FinanceAdvanceDetailScreen(
                                              advanceId: id,
                                            ),
                                      ),
                                    );
                                  }
                                },
                                borderRadius: BorderRadius.circular(12),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      CircleAvatar(
                                        radius: 14,
                                        backgroundColor: statusColor.withValues(
                                          alpha: 0.15,
                                        ),
                                        child: Icon(
                                          _getStatusIcon(status),
                                          color: statusColor,
                                          size: 16,
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Text(
                                                    requesterName,
                                                    style: theme
                                                        .textTheme
                                                        .bodyMedium
                                                        ?.copyWith(
                                                          fontWeight:
                                                              FontWeight.w600,
                                                        ),
                                                  ),
                                                ),
                                                Container(
                                                  padding:
                                                      const EdgeInsets.symmetric(
                                                        horizontal: 8,
                                                        vertical: 4,
                                                      ),
                                                  decoration: BoxDecoration(
                                                    color: statusColor
                                                        .withValues(
                                                          alpha: 0.12,
                                                        ),
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                          12,
                                                        ),
                                                  ),
                                                  child: Text(
                                                    statusLabel,
                                                    style: theme
                                                        .textTheme
                                                        .labelSmall
                                                        ?.copyWith(
                                                          color: statusColor,
                                                          fontWeight:
                                                              FontWeight.w600,
                                                        ),
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: 4),
                                            Text(
                                              'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                                              style: TextStyle(
                                                color: Colors.green[700],
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              title,
                                              style: theme.textTheme.bodyMedium,
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              dateTimeStr,
                                              style: theme.textTheme.labelSmall
                                                  ?.copyWith(
                                                    color: Colors.grey[600],
                                                  ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        itemCount: _advances.length,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemBuilder: (ctx, i) {
                          final advance = _advances[i] as Map<String, dynamic>;
                          final requesterName =
                              advance['requester']?['name']?.toString() ?? '-';
                          final title = advance['title']?.toString() ?? '-';
                          final status = advance['status']?.toString() ?? '';
                          final statusLabel = _getStatusLabel(status);
                          final statusColor = _getStatusColor(status);
                          num amount = 0;
                          final amountValue =
                              advance['requested_amount'] ?? advance['amount'];
                          if (amountValue is num) {
                            amount = amountValue;
                          } else if (amountValue is String) {
                            amount = num.tryParse(amountValue) ?? 0;
                          }
                          final dateStr =
                              (advance['created_at'] ??
                                      advance['createdAt'] ??
                                      '')
                                  .toString();
                          final dateTimeStr = _fmtDateTimeStr(dateStr);
                          return Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: InkWell(
                              onTap: () {
                                final id = advance['uuid']?.toString() ?? '';
                                if (id.isNotEmpty) {
                                  Navigator.of(context).push(
                                    MaterialPageRoute(
                                      builder: (_) =>
                                          FinanceAdvanceDetailScreen(
                                            advanceId: id,
                                          ),
                                    ),
                                  );
                                }
                              },
                              borderRadius: BorderRadius.circular(12),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 6,
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    CircleAvatar(
                                      radius: 14,
                                      backgroundColor: statusColor.withValues(
                                        alpha: 0.15,
                                      ),
                                      child: Icon(
                                        _getStatusIcon(status),
                                        color: statusColor,
                                        size: 16,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Expanded(
                                                child: Text(
                                                  requesterName,
                                                  style: theme
                                                      .textTheme
                                                      .bodyMedium
                                                      ?.copyWith(
                                                        fontWeight:
                                                            FontWeight.w600,
                                                      ),
                                                ),
                                              ),
                                              Container(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 8,
                                                      vertical: 4,
                                                    ),
                                                decoration: BoxDecoration(
                                                  color: statusColor.withValues(
                                                    alpha: 0.12,
                                                  ),
                                                  borderRadius:
                                                      BorderRadius.circular(12),
                                                ),
                                                child: Text(
                                                  statusLabel,
                                                  style: theme
                                                      .textTheme
                                                      .labelSmall
                                                      ?.copyWith(
                                                        color: statusColor,
                                                        fontWeight:
                                                            FontWeight.w600,
                                                      ),
                                                ),
                                              ),
                                            ],
                                          ),
                                          const SizedBox(height: 4),
                                          Text(
                                            'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                                            style: TextStyle(
                                              color: Colors.green[700],
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            title,
                                            style: theme.textTheme.bodyMedium,
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            dateTimeStr,
                                            style: theme.textTheme.labelSmall
                                                ?.copyWith(
                                                  color: Colors.grey[600],
                                                ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                const SizedBox(height: 18),
                // Reimburse Terbaru
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Reimburse Terbaru',
                      style: theme.textTheme.titleMedium?.copyWith(
                        fontWeight: FontWeight.bold,
                      ),
                    ),
                    TextButton(
                      onPressed: () {
                        Navigator.of(context)
                            .push(
                              MaterialPageRoute(
                                builder: (_) =>
                                    const FinanceReimburseHistoryScreen(),
                              ),
                            )
                            .then((_) {
                              _loadFinanceData();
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
                _loadingReimburses
                    ? const Center(
                        child: Padding(
                          padding: EdgeInsets.all(16.0),
                          child: CircularProgressIndicator(),
                        ),
                      )
                    : _recentReimburses.isEmpty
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
                                  'Belum ada reimburse',
                                  style: theme.textTheme.bodyMedium?.copyWith(
                                    color: Colors.grey[600],
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      )
                    : (_recentReimburses.length >= 3)
                    ? SizedBox(
                        height: 240,
                        child: ListView.builder(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          itemCount: _recentReimburses.length,
                          shrinkWrap: true,
                          physics: const AlwaysScrollableScrollPhysics(),
                          itemBuilder: (ctx, i) {
                            final reimburse =
                                _recentReimburses[i] as Map<String, dynamic>;
                            final submitterName =
                                (reimburse['user']?['name']?.toString() ?? '')
                                    .trim();
                            final driverCandidate =
                                (reimburse['driver_name']?.toString() ??
                                        reimburse['driver']?['name']
                                            ?.toString() ??
                                        '')
                                    .trim();
                            final employeeCandidate =
                                (reimburse['employee_name']?.toString() ??
                                        reimburse['employee']?['name']
                                            ?.toString() ??
                                        reimburse['requester']?['name']
                                            ?.toString() ??
                                        '')
                                    .trim();
                            final displayName = submitterName.isNotEmpty
                                ? submitterName
                                : (driverCandidate.isNotEmpty
                                      ? driverCandidate
                                      : (employeeCandidate.isNotEmpty
                                            ? employeeCandidate
                                            : 'Unknown User'));
                            final status =
                                reimburse['status']?.toString() ?? '';
                            final statusLabel = _getStatusLabel(status);
                            final statusColor = _getStatusColor(status);
                            final statusIcon = _getStatusIcon(status);
                            double amount = 0;
                            final amountValue = reimburse['amount'];
                            if (amountValue != null) {
                              if (amountValue is num) {
                                amount = amountValue.toDouble();
                              } else if (amountValue is String) {
                                amount = double.tryParse(amountValue) ?? 0.0;
                              }
                            }
                            final description =
                                reimburse['description']?.toString() ?? '-';
                            final dateCandidates = [
                              reimburse['date']?.toString(),
                              reimburse['approved_at']?.toString(),
                              reimburse['updated_at']?.toString(),
                              reimburse['created_at']?.toString(),
                            ];
                            String? chosenDateStr;
                            for (final c in dateCandidates) {
                              if (c == null || c.isEmpty) continue;
                              try {
                                final dt = DateTime.parse(c).toLocal();
                                if (dt.hour != 0 || dt.minute != 0) {
                                  chosenDateStr = c;
                                  break;
                                }
                                chosenDateStr ??= c;
                              } catch (_) {
                                // ignore parse errors and keep searching
                              }
                            }
                            final dateTimeStr = _fmtDateTimeStr(chosenDateStr);
                            return Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              shape: RoundedRectangleBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: InkWell(
                                onTap: () {
                                  final reimburseId =
                                      reimburse['uuid'] ??
                                      reimburse['id'] ??
                                      '';
                                  if (reimburseId.toString().isNotEmpty) {
                                    Navigator.of(context)
                                        .push(
                                          MaterialPageRoute(
                                            builder: (_) =>
                                                FinanceReimburseDetailScreen(
                                                  reimburseId: reimburseId
                                                      .toString(),
                                                ),
                                          ),
                                        )
                                        .then((_) {
                                          _loadFinanceData();
                                        });
                                  }
                                },
                                borderRadius: BorderRadius.circular(12),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 10,
                                    vertical: 6,
                                  ),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      CircleAvatar(
                                        radius: 14,
                                        backgroundColor: statusColor.withValues(
                                          alpha: 0.15,
                                        ),
                                        child: Icon(
                                          statusIcon,
                                          color: statusColor,
                                          size: 16,
                                        ),
                                      ),
                                      const SizedBox(width: 12),
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: Row(
                                                    children: [
                                                      Expanded(
                                                        child: Text(
                                                          displayName,
                                                          style: theme
                                                              .textTheme
                                                              .bodyMedium,
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                ),
                                                Container(
                                                  padding:
                                                      const EdgeInsets.symmetric(
                                                        horizontal: 8,
                                                        vertical: 4,
                                                      ),
                                                  decoration: BoxDecoration(
                                                    color: statusColor
                                                        .withValues(
                                                          alpha: 0.12,
                                                        ),
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                          12,
                                                        ),
                                                  ),
                                                  child: Text(
                                                    statusLabel,
                                                    style: theme
                                                        .textTheme
                                                        .labelSmall
                                                        ?.copyWith(
                                                          color: statusColor,
                                                          fontWeight:
                                                              FontWeight.w600,
                                                        ),
                                                  ),
                                                ),
                                              ],
                                            ),
                                            if (driverCandidate.isNotEmpty &&
                                                driverCandidate
                                                        .toLowerCase()
                                                        .trim() !=
                                                    displayName
                                                        .toLowerCase()
                                                        .trim())
                                              Padding(
                                                padding: const EdgeInsets.only(
                                                  top: 2,
                                                ),
                                                child: Text(
                                                  driverCandidate,
                                                  style: theme
                                                      .textTheme
                                                      .labelSmall
                                                      ?.copyWith(
                                                        color: Colors.grey[700],
                                                      ),
                                                ),
                                              ),
                                            if (employeeCandidate.isNotEmpty &&
                                                employeeCandidate
                                                        .toLowerCase()
                                                        .trim() !=
                                                    displayName
                                                        .toLowerCase()
                                                        .trim())
                                              Padding(
                                                padding: const EdgeInsets.only(
                                                  top: 2,
                                                ),
                                                child: Text(
                                                  'Employee $employeeCandidate',
                                                  style: theme
                                                      .textTheme
                                                      .labelSmall
                                                      ?.copyWith(
                                                        color: Colors.grey[700],
                                                      ),
                                                ),
                                              ),
                                            const SizedBox(height: 4),
                                            Text(
                                              'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                                              style: TextStyle(
                                                color: Colors.green[700],
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              description,
                                              style: TextStyle(
                                                color: Colors.grey[600],
                                                fontSize: 12,
                                              ),
                                            ),
                                            const SizedBox(height: 2),
                                            Text(
                                              dateTimeStr,
                                              style: theme.textTheme.labelSmall
                                                  ?.copyWith(
                                                    color: Colors.grey[600],
                                                  ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      )
                    : ListView.builder(
                        padding: const EdgeInsets.symmetric(vertical: 8),
                        itemCount: _recentReimburses.length,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        itemBuilder: (ctx, i) {
                          final reimburse =
                              _recentReimburses[i] as Map<String, dynamic>;
                          final submitterName =
                              (reimburse['user']?['name']?.toString() ?? '')
                                  .trim();
                          final driverCandidate =
                              (reimburse['driver_name']?.toString() ??
                                      reimburse['driver']?['name']
                                          ?.toString() ??
                                      '')
                                  .trim();
                          final employeeCandidate =
                              (reimburse['employee_name']?.toString() ??
                                      reimburse['employee']?['name']
                                          ?.toString() ??
                                      reimburse['requester']?['name']
                                          ?.toString() ??
                                      '')
                                  .trim();
                          final displayName = submitterName.isNotEmpty
                              ? submitterName
                              : (driverCandidate.isNotEmpty
                                    ? driverCandidate
                                    : (employeeCandidate.isNotEmpty
                                          ? employeeCandidate
                                          : 'Unknown User'));
                          final status = reimburse['status']?.toString() ?? '';
                          final statusLabel = _getStatusLabel(status);
                          final statusColor = _getStatusColor(status);
                          final statusIcon = _getStatusIcon(status);

                          // Handle amount conversion (can be String or num)
                          // IMPORTANT: Use approved_amount if status is approved, otherwise use amount
                          final approvedAmountValue =
                              reimburse['approved_amount'];
                          final amountValue = reimburse['amount'];

                          // Prefer approved_amount if status is approved
                          final amountToUse =
                              (status.toLowerCase() == 'approved' &&
                                  approvedAmountValue != null)
                              ? approvedAmountValue
                              : amountValue;

                          double amount = 0;
                          if (amountToUse != null) {
                            if (amountToUse is num) {
                              amount = amountToUse.toDouble();
                            } else if (amountToUse is String) {
                              // Remove formatting before parsing
                              final clean = amountToUse
                                  .replaceAll(RegExp(r'[^\d.]'), '')
                                  .trim();
                              amount = double.tryParse(clean) ?? 0.0;
                            }
                          }

                          final description =
                              reimburse['description']?.toString() ?? '-';
                          final dateCandidates = [
                            reimburse['date']?.toString(),
                            reimburse['approved_at']?.toString(),
                            reimburse['updated_at']?.toString(),
                            reimburse['created_at']?.toString(),
                          ];
                          String? chosenDateStr;
                          for (final c in dateCandidates) {
                            if (c == null || c.isEmpty) continue;
                            try {
                              final dt = DateTime.parse(c).toLocal();
                              if (dt.hour != 0 || dt.minute != 0) {
                                chosenDateStr = c;
                                break;
                              }
                              chosenDateStr ??= c;
                            } catch (_) {}
                          }
                          final dateTimeStr = _fmtDateTimeStr(chosenDateStr);

                          return Card(
                            margin: const EdgeInsets.only(bottom: 10),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: InkWell(
                              onTap: () {
                                final reimburseId =
                                    reimburse['uuid'] ?? reimburse['id'] ?? '';
                                if (reimburseId.toString().isNotEmpty) {
                                  Navigator.of(context)
                                      .push(
                                        MaterialPageRoute(
                                          builder: (_) =>
                                              FinanceReimburseDetailScreen(
                                                reimburseId: reimburseId
                                                    .toString(),
                                              ),
                                        ),
                                      )
                                      .then((_) {
                                        _loadFinanceData();
                                      });
                                }
                              },
                              borderRadius: BorderRadius.circular(12),
                              child: Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 6,
                                ),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    CircleAvatar(
                                      radius: 14,
                                      backgroundColor: statusColor.withValues(
                                        alpha: 0.15,
                                      ),
                                      child: Icon(
                                        statusIcon,
                                        color: statusColor,
                                        size: 16,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Expanded(
                                                child: Row(
                                                  children: [
                                                    Expanded(
                                                      child: Text(
                                                        displayName,
                                                        style: theme
                                                            .textTheme
                                                            .bodyMedium,
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                              Container(
                                                padding:
                                                    const EdgeInsets.symmetric(
                                                      horizontal: 8,
                                                      vertical: 4,
                                                    ),
                                                decoration: BoxDecoration(
                                                  color: statusColor.withValues(
                                                    alpha: 0.12,
                                                  ),
                                                  borderRadius:
                                                      BorderRadius.circular(12),
                                                ),
                                                child: Text(
                                                  statusLabel,
                                                  style: theme
                                                      .textTheme
                                                      .labelSmall
                                                      ?.copyWith(
                                                        color: statusColor,
                                                        fontWeight:
                                                            FontWeight.w600,
                                                      ),
                                                ),
                                              ),
                                            ],
                                          ),
                                          if (driverCandidate.isNotEmpty &&
                                              driverCandidate
                                                      .toLowerCase()
                                                      .trim() !=
                                                  displayName
                                                      .toLowerCase()
                                                      .trim())
                                            Padding(
                                              padding: const EdgeInsets.only(
                                                top: 2,
                                              ),
                                              child: Text(
                                                driverCandidate,
                                                style: theme
                                                    .textTheme
                                                    .labelSmall
                                                    ?.copyWith(
                                                      color: Colors.grey[700],
                                                    ),
                                              ),
                                            ),
                                          if (employeeCandidate.isNotEmpty &&
                                              employeeCandidate
                                                      .toLowerCase()
                                                      .trim() !=
                                                  displayName
                                                      .toLowerCase()
                                                      .trim())
                                            Padding(
                                              padding: const EdgeInsets.only(
                                                top: 2,
                                              ),
                                              child: Text(
                                                'Employee $employeeCandidate',
                                                style: theme
                                                    .textTheme
                                                    .labelSmall
                                                    ?.copyWith(
                                                      color: Colors.grey[700],
                                                    ),
                                              ),
                                            ),
                                          const SizedBox(height: 4),
                                          Text(
                                            'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                                            style: TextStyle(
                                              color: Colors.green[700],
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            description,
                                            style: TextStyle(
                                              color: Colors.grey[600],
                                              fontSize: 12,
                                            ),
                                          ),
                                          const SizedBox(height: 2),
                                          Text(
                                            dateTimeStr,
                                            style: theme.textTheme.labelSmall
                                                ?.copyWith(
                                                  color: Colors.grey[600],
                                                ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
              ],
            ),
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
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const FinanceWalletTopupScreen(),
                  ),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadFinanceData();
                });
          } else if (i == 2) {
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                .then((_) {
                  setState(() => _selectedIndex = 0);
                });
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Dashboard'),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Top Up',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
