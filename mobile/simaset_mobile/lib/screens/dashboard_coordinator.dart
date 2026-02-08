import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/notification_service.dart';
import '../services/message_service.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import '../services/local_notifications_service.dart';
import 'dart:convert';
import 'notifications.dart';
import 'messages.dart';
import 'profile.dart';
import 'coordinator_return_detail.dart';

import 'coordinator_car_history.dart';
import 'mobil.dart';
import 'driver_inspection_detail.dart';

class CoordinatorDashboard extends StatefulWidget {
  const CoordinatorDashboard({super.key});

  @override
  State<CoordinatorDashboard> createState() => _CoordinatorDashboardState();
}

class _CoordinatorDashboardState extends State<CoordinatorDashboard> {
  int _selectedIndex = 0;
  String userName = 'Coordinator';
  String? userRole;
  String? userId;

  // Stats
  int totalReturned = 0;
  int returnPending = 0;
  int totalLate = 0;
  int inspectionPending = 0;
  int inspectionRejected = 0;
  int inspectionApproved = 0;

  bool _loadingUser = true;
  bool _loadingStats = false;
  bool _loadingInspection = false;
  List<dynamic> _returnData = []; // return_pending dan returned (filtered)
  List<dynamic> _inspectionData = [];

  int _unreadNotificationCount = 0;
  bool _loadingNotifications = false;
  int _messageCount = 0;
  bool _loadingMessages = false;
  bool _listenersInitialized = false;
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
      debugPrint('🗑️ [Dashboard Coordinator] Removing socket listeners on dispose...');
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
      debugPrint('🔄 [Dashboard Coordinator] Removing old socket listeners before re-registering...');
      _socketCallbacks.forEach((event, callback) {
        SocketService.off(event, callback);
      });
      _socketCallbacks.clear();
    }
    
    // Setelah Hot Reload, callback references mungkin hilang tapi flag masih true
    // Jadi kita selalu register ulang untuk memastikan callback menggunakan context yang fresh
    if (_listenersInitialized && _socketCallbacks.isEmpty) {
      debugPrint('⚠️ [Dashboard Coordinator] Listeners were initialized but callbacks lost (Hot Reload?), re-registering...');
      // Reset flag agar listener terdaftar ulang
      _listenersInitialized = false;
    }
    
    // Skip jika sudah terdaftar dan callbacks masih ada (tidak perlu re-register)
    if (_listenersInitialized && _socketCallbacks.isNotEmpty) {
      debugPrint('⏭️ [Dashboard Coordinator] Socket listeners already initialized with callbacks, skipping...');
      return;
    }
    
    // Set flag setelah listener lama dihapus
    _listenersInitialized = true;
    debugPrint('👂 [Dashboard Coordinator] Setting up socket listeners...');
    
    final newNotificationCallback = (data) {
      if (mounted) {
        SoundService.playNotificationSound();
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
            
            // Determine payload based on notification type for Coordinator
            if (type == 'inspection_pending' || type == 'inspection_rejected') {
              final tripId = (notificationData['related_id'] ??
                      notificationData['trip_id'] ??
                      notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (tripId.isNotEmpty) {
                payload = 'target=inspection_detail;tripId=$tripId';
              }
            } else if (type == 'return_request') {
              final returnId = (notificationData['related_id'] ??
                      notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      '')
                  .toString();
              if (returnId.isNotEmpty) {
                payload = 'target=return_pending_detail;id=$returnId';
        }
            } else if (type == 'new_request' || type.contains('new_request') || type.contains('pengajuan_baru')) {
              final pengajuanId = (notificationData['pengajuan_id'] ??
                      notificationData['pengajuan_uuid'] ??
                      data['pengajuan_id'] ??
                      data['pengajuan_uuid'] ??
                      '')
                  .toString();
              final permintaanId = (notificationData['permintaan_id'] ??
                      notificationData['request_id'] ??
                      data['permintaan_id'] ??
                      data['request_id'] ??
                      '')
                  .toString();
              if (permintaanId.isNotEmpty) {
                payload = 'target=permintaan_detail;id=$permintaanId';
              } else if (pengajuanId.isNotEmpty) {
                payload = 'target=permintaan_detail;id=$pengajuanId';
              }
            }
          }
        } catch (_) {}
        
        // FCM menangani semua heads-up + bunyi untuk semua kondisi (foreground, background, terminated)
        // Socket.IO listener hanya untuk refresh badge count dan data update
        // Tidak perlu menampilkan heads-up di sini karena FCM sudah menanganinya
        _loadNotificationCount();
        
        // Refresh data when relevant notifications arrive
        if (type == 'inspection_pending' || 
            type == 'inspection_rejected' || 
            type == 'inspection_approved' ||
            type == 'return_request' ||
            type == 'new_request') {
          debugPrint('🔄 [Coordinator Dashboard] Refreshing data after notification type: $type');
          if (type == 'inspection_pending' || 
              type == 'inspection_rejected' || 
              type == 'inspection_approved') {
            _loadInspectionData();
          }
          if (type == 'return_request' || type == 'new_request') {
            _loadReturnData();
          }
        }
      }
    };
    SocketService.on('new-notification', newNotificationCallback);
    _socketCallbacks['new-notification'] = newNotificationCallback;

    final requestUpdatedCallback = (data) {
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        debugPrint(
          '🔄 [Coordinator Dashboard] Request updated, refreshing data...',
        );
        _loadReturnData();
      }
    };
    SocketService.on('request-updated', requestUpdatedCallback);
    _socketCallbacks['request-updated'] = requestUpdatedCallback;

    final returnRequestCallback = (data) {
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        debugPrint(
          '🔄 [Coordinator Dashboard] New return request received, refreshing data...',
        );
        _loadReturnData();
      }
    };
    SocketService.on('return-request', returnRequestCallback);
    _socketCallbacks['return-request'] = returnRequestCallback;

    final newRequestCallback = (data) {
      if (mounted) {
        // NOTE: Heads-up untuk new_request sudah ditangani di new-notification listener
        // Listener ini hanya untuk refresh data, tidak menampilkan heads-up lagi untuk menghindari duplikasi
        _loadReturnData();
      }
    };
    SocketService.on('new-request', newRequestCallback);
    _socketCallbacks['new-request'] = newRequestCallback;

    final pendingRequestUpdateCallback = (data) {
      if (mounted) {
        _loadReturnData();
      }
    };
    SocketService.on('pendingRequestUpdate', pendingRequestUpdateCallback);
    _socketCallbacks['pendingRequestUpdate'] = pendingRequestUpdateCallback;

    final returnApprovedCallback = (data) {
      if (mounted) {
        // FCM menangani heads-up + bunyi, Socket.IO hanya untuk refresh data
        debugPrint(
          '✅ [Coordinator Dashboard] Return approved, refreshing data...',
        );
        _loadReturnData();
      }
    };
    SocketService.on('return-approved', returnApprovedCallback);
    _socketCallbacks['return-approved'] = returnApprovedCallback;

    final notificationDeletedCallback = (data) {
      if (mounted) {
        _loadNotificationCount();
      }
    };
    SocketService.on('notification-deleted', notificationDeletedCallback);
    _socketCallbacks['notification-deleted'] = notificationDeletedCallback;

    final messageDeletedCallback = (data) {
      if (mounted) {
        _loadMessageCount();
      }
    };
    SocketService.on('message-deleted', messageDeletedCallback);
    _socketCallbacks['message-deleted'] = messageDeletedCallback;

    final newMessageCallback = (data) {
      if (mounted) {
        // SKIP heads-up untuk new-message karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Dashboard listener hanya perlu refresh badge count, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [Dashboard Coordinator] Skipping heads-up for new-message (handled by FCM)');
        _loadMessageCount();
      }
    };
    SocketService.on('new-message', newMessageCallback);
    _socketCallbacks['new-message'] = newMessageCallback;

    // Listen to inspection updates - refresh inspection data immediately
    final inspectionUpdatedCallback = (data) {
      if (mounted) {
        debugPrint('🔄 [Coordinator Dashboard] Inspection updated, refreshing inspection data...');
        _loadInspectionData();
      }
    };
    SocketService.on('inspection-updated', inspectionUpdatedCallback);
    _socketCallbacks['inspection-updated'] = inspectionUpdatedCallback;

    final inspectionApprovedCallback = (data) {
      if (mounted) {
        debugPrint('✅ [Coordinator Dashboard] Inspection approved, refreshing inspection data...');
        _loadInspectionData();
        _loadReturnData();
      }
    };
    SocketService.on('inspection-approved', inspectionApprovedCallback);
    _socketCallbacks['inspection-approved'] = inspectionApprovedCallback;

    final inspectionRejectedCallback = (data) {
      if (mounted) {
        debugPrint('❌ [Coordinator Dashboard] Inspection rejected, refreshing inspection data...');
        _loadInspectionData();
      }
    };
    SocketService.on('inspection-rejected', inspectionRejectedCallback);
    _socketCallbacks['inspection-rejected'] = inspectionRejectedCallback;
    
    debugPrint('✅ [Dashboard Coordinator] Socket listeners registered: ${_socketCallbacks.keys.toList()}');
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final userData = res.data as Map<String, dynamic>;
      if (mounted) {
        setState(() {
          userName = (userData['name'] ?? 'Coordinator').toString();
          userRole = userData['role']?.toString();
          userId = userData['uuid']?.toString();
          _loadingUser = false;
        });
        if ((userRole ?? '').isNotEmpty && (userId ?? '').isNotEmpty) {
          await SocketService.connect(userRole!, userId!);
        }
        // Load data after user data is loaded
        _loadReturnData();
        _loadInspectionData();
        _loadNotificationCount();
        _loadMessageCount();
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Dashboard] Error loading user data: $e');
      if (mounted) {
        setState(() {
          userName = 'Coordinator';
          _loadingUser = false;
        });
        // Still try to load return data even if user data fails
        _loadReturnData();
        _loadInspectionData();
      }
    }
  }

  Future<void> _loadReturnData() async {
    if (_loadingStats) {
      debugPrint(
        '⚠️ [Coordinator Dashboard] Already loading, skipping duplicate call',
      );
      return;
    }

    if (!mounted) return;
    setState(() => _loadingStats = true);

    // Fallback: Reset loading after 10 seconds if something goes wrong
    Future.delayed(const Duration(seconds: 10), () {
      if (mounted && _loadingStats) {
        debugPrint(
          '⚠️ [Coordinator Dashboard] Loading timeout, resetting state',
        );
        setState(() {
          _loadingStats = false;
        });
      }
    });

    try {
      debugPrint('🔄 [Coordinator Dashboard] Loading return data...');
      final res = await dio.get('/permintaan');

      if (!mounted) {
        debugPrint('⚠️ [Coordinator Dashboard] Widget unmounted, aborting');
        _loadingStats = false;
        return;
      }

      if (res.data is List) {
        final allData = res.data as List<dynamic>;
        debugPrint(
          '📦 [Coordinator Dashboard] Received ${allData.length} items',
        );

        // Calculate statistics from all data
        final returned = allData
            .where(
              (item) =>
                  (item['status'] ?? '').toString().toLowerCase() == 'returned',
            )
            .length;
        final pending = allData
            .where(
              (item) =>
                  (item['status'] ?? '').toString().toLowerCase() ==
                  'return_pending',
            )
            .length;
        final late = allData
            .where((item) => (item['is_late_return'] == true))
            .length;

        // Filter hanya return_pending dan late (bukan returned untuk dashboard)
        final filtered = allData.where((item) {
          final status = (item['status'] ?? '').toString().toLowerCase();
          final isLate = item['is_late_return'] == true;
          // Hanya tampilkan yang bukan returned (jadi return_pending dan late)
          return status == 'return_pending' || (isLate && status != 'returned');
        }).toList();

        if (mounted) {
          setState(() {
            _returnData = filtered;
            totalReturned = returned;
            returnPending = pending;
            totalLate = late;
            _loadingStats = false;
          });
          debugPrint('✅ [Coordinator Dashboard] Data loaded successfully');
        }
      } else {
        debugPrint('⚠️ [Coordinator Dashboard] Response is not a list');
        if (mounted) {
          setState(() {
            _returnData = [];
            totalReturned = 0;
            returnPending = 0;
            totalLate = 0;
            _loadingStats = false;
          });
        }
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Dashboard] Error loading return data: $e');
      if (mounted) {
        setState(() {
          _returnData = [];
          totalReturned = 0;
          returnPending = 0;
          totalLate = 0;
          _loadingStats = false;
        });
      }
    }
  }

  Future<void> _loadInspectionData() async {
    if (_loadingInspection) return;
    if (!mounted) return;
    setState(() => _loadingInspection = true);

    try {
      debugPrint('🔄 [Coordinator Dashboard] Loading inspection data...');
      final res = await dio.get('/driver/coordinator/inspections/all');

      if (!mounted) return;

      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        final inspections = data is List ? data : [];

        // Filter pending dan rejected
        final pending = inspections.where((item) {
          final status =
              (item['inspectionData']?['inspection_status'] ??
                      item['inspection_status'] ??
                      '')
                  .toString()
                  .toLowerCase();
          return status == 'pending';
        }).length;

        final rejected = inspections.where((item) {
          final status =
              (item['inspectionData']?['inspection_status'] ??
                      item['inspection_status'] ??
                      '')
                  .toString()
                  .toLowerCase();
          return status == 'rejected';
        }).length;
        final approved = inspections.where((item) {
          final status =
              (item['inspectionData']?['inspection_status'] ??
                      item['inspection_status'] ??
                      '')
                  .toString()
                  .toLowerCase();
          return status == 'approved';
        }).length;

        final List<dynamic> enriched = [];
        for (final it in inspections) {
          final m = Map<String, dynamic>.from(it as Map);
          String destination = (m['trip']?['destination']?.toString() ?? '')
              .trim();
          if (destination.isEmpty || destination == '-') {
            destination = (m['permintaan']?['destination']?.toString() ?? '')
                .trim();
          }
          if (destination.isEmpty || destination == '-') {
            destination = (m['pengajuan']?['destination']?.toString() ?? '')
                .trim();
          }
          if (destination.isEmpty || destination == '-') {
            destination = (m['request']?['destination']?.toString() ?? '')
                .trim();
          }
          if (destination.isEmpty || destination == '-') {
            destination =
                (m['data']?['trip']?['destination']?.toString() ??
                        m['data']?['destination']?.toString() ??
                        '')
                    .trim();
          }
          if (destination.isEmpty || destination == '-') {
            destination = (m['destination']?.toString() ?? '').trim();
          }
          if (destination.isEmpty || destination == '-') {
            final candidates = [
              m['uuid']?.toString(),
              m['id']?.toString(),
              m['request_id']?.toString(),
              m['permintaan_id']?.toString(),
              m['trip_id']?.toString(),
              m['pengajuan_id']?.toString(),
              m['request']?['uuid']?.toString(),
              m['permintaan']?['uuid']?.toString(),
              m['pengajuan']?['uuid']?.toString(),
            ].where((e) => e != null && e.trim().isNotEmpty).cast<String>();
            for (final cid in candidates) {
              try {
                final r = await dio.get('/permintaan/$cid');
                if (r.data is Map) {
                  final mm = r.data as Map<String, dynamic>;
                  final d = (mm['destination'] ?? '').toString().trim();
                  if (d.isNotEmpty && d != '-') {
                    destination = d;
                    break;
                  }
                }
              } catch (_) {
                try {
                  final r2 = await dio.get('/pengajuan/$cid');
                  if (r2.data is Map) {
                    final mm2 = r2.data as Map<String, dynamic>;
                    final d2 = (mm2['destination'] ?? '').toString().trim();
                    if (d2.isNotEmpty && d2 != '-') {
                      destination = d2;
                      break;
                    }
                  }
                } catch (_) {}
              }
            }
          }
          m['destinationResolved'] = destination.isEmpty ? '-' : destination;
          enriched.add(m);
        }

        if (mounted) {
          setState(() {
            _inspectionData = enriched;
            inspectionPending = pending;
            inspectionRejected = rejected;
            inspectionApproved = approved;
            _loadingInspection = false;
          });
        }
      } else {
        if (mounted) {
          setState(() {
            _inspectionData = [];
            inspectionPending = 0;
            inspectionRejected = 0;
            _loadingInspection = false;
          });
        }
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Dashboard] Error loading inspection data: $e');
      if (mounted) {
        setState(() {
          _inspectionData = [];
          inspectionPending = 0;
          inspectionRejected = 0;
          _loadingInspection = false;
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

  List<dynamic> get _filteredData {
    return _returnData;
  }

  String _getStatusLabel(String? status, bool? isLate) {
    if (status == null) return 'Unknown';
    final statusLower = status.toLowerCase();
    if (statusLower == 'returned') {
      return 'Returned';
    } else if (statusLower == 'return_pending') {
      return isLate == true ? 'Late' : 'Return Pending';
    }
    return status;
  }

  Color _getStatusColor(String? status, bool? isLate) {
    if (status == null) return Colors.grey;
    final statusLower = status.toLowerCase();
    if (statusLower == 'returned') {
      return Colors.green;
    } else if (statusLower == 'return_pending') {
      return isLate == true ? Colors.red : Colors.orange;
    }
    return Colors.grey;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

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
                icon: const Icon(
                  Icons.notifications,
                  color: Colors.black54,
                  size: 20,
                ),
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
        onRefresh: () async {
          await Future.wait([
            _loadReturnData(),
            _loadInspectionData(),
            _loadNotificationCount(),
            _loadMessageCount(),
          ]);
        },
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
                      ],
                    ),
                    const SizedBox(height: 18),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        _MiniSummary(
                          title: 'Total Return',
                          value: '$totalReturned',
                          icon: Icons.directions_car,
                          color: Colors.white,
                        ),
                        _MiniSummary(
                          title: 'Total Inspeksi',
                          value: '$inspectionApproved',
                          icon: Icons.checklist,
                          color: Colors.white,
                        ),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 18),
              // Data Inspeksi Section
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Data Inspeksi',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              // Inspection Data List
              _loadingInspection
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(16.0),
                        child: CircularProgressIndicator(),
                      ),
                    )
                  : (inspectionPending == 0 && inspectionRejected == 0)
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
                                Icons.check_circle_outline,
                                size: 48,
                                color: Colors.grey[400],
                              ),
                              const SizedBox(height: 8),
                              Text(
                                'Tidak ada data inspeksi',
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: Colors.grey[600],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      itemCount: _inspectionData.where((item) {
                        final status =
                            (item['inspectionData']?['inspection_status'] ??
                                    item['inspection_status'] ??
                                    '')
                                .toString()
                                .toLowerCase();
                        return status == 'pending' || status == 'rejected';
                      }).length,
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemBuilder: (ctx, i) {
                        final filteredInspections = _inspectionData.where((
                          item,
                        ) {
                          final status =
                              (item['inspectionData']?['inspection_status'] ??
                                      item['inspection_status'] ??
                                      '')
                                  .toString()
                                  .toLowerCase();
                          return status == 'pending' || status == 'rejected';
                        }).toList();
                        if (i >= filteredInspections.length) {
                          return const SizedBox();
                        }
                        final item =
                            filteredInspections[i] as Map<String, dynamic>;
                        final userName =
                            item['user']?['name']?.toString() ?? '-';
                        final driverName =
                            item['driver']?['name']?.toString() ?? '';
                        final mobilMerk =
                            item['mobil']?['merk']?.toString() ?? '-';
                        final noPolisi =
                            item['mobil']?['no_polisi']?.toString() ?? '';
                        String destination =
                            (item['trip']?['destination']?.toString() ?? '')
                                .trim();
                        if (destination.isEmpty || destination == '-') {
                          destination =
                              (item['permintaan']?['destination']?.toString() ??
                                      '')
                                  .trim();
                        }
                        if (destination.isEmpty || destination == '-') {
                          destination =
                              (item['pengajuan']?['destination']?.toString() ??
                                      '')
                                  .trim();
                        }
                        if (destination.isEmpty || destination == '-') {
                          destination =
                              (item['request']?['destination']?.toString() ??
                                      '')
                                  .trim();
                        }
                        if (destination.isEmpty || destination == '-') {
                          destination =
                              (item['data']?['trip']?['destination']
                                          ?.toString() ??
                                      item['data']?['destination']
                                          ?.toString() ??
                                      '')
                                  .trim();
                        }
                        if (destination.isEmpty || destination == '-') {
                          destination = (item['destination']?.toString() ?? '')
                              .trim();
                        }
                        if (destination.isEmpty || destination == '-') {
                          final resolved =
                              (item['destinationResolved']?.toString() ?? '')
                                  .trim();
                          if (resolved.isNotEmpty && resolved != '-') {
                            destination = resolved;
                          }
                        }
                        final agendaText =
                            destination.isNotEmpty && destination != '-'
                            ? destination
                            : '-';
                        final status =
                            (item['inspectionData']?['inspection_status'] ??
                                    item['inspection_status'] ??
                                    '')
                                .toString()
                                .toLowerCase();
                        final statusLabel = status == 'pending'
                            ? 'Pending'
                            : status == 'rejected'
                            ? 'Rejected'
                            : 'Unknown';
                        final statusColor = status == 'pending'
                            ? Colors.orange
                            : status == 'rejected'
                            ? Colors.red
                            : Colors.grey;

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
                                status == 'pending'
                                    ? Icons.pending_actions
                                    : Icons.cancel,
                                color: statusColor,
                                size: 20,
                              ),
                            ),
                            title: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  userName,
                                  style: theme.textTheme.bodyLarge,
                                ),
                                if (driverName.isNotEmpty) ...[
                                  const SizedBox(height: 2),
                                  Text(
                                    'Driver: $driverName',
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: Colors.grey[700],
                                    ),
                                  ),
                                ],
                              ],
                            ),
                            subtitle: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  '$mobilMerk - $noPolisi',
                                  style: theme.textTheme.bodySmall,
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  agendaText,
                                  style: theme.textTheme.bodySmall,
                                ),
                              ],
                            ),
                            trailing: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: statusColor.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: Text(
                                statusLabel,
                                style: TextStyle(
                                  color: statusColor,
                                  fontWeight: FontWeight.w600,
                                  fontSize: 12,
                                ),
                              ),
                            ),
                            onTap: () {
                              final tripId = item['uuid']?.toString() ?? '';
                              if (tripId.isNotEmpty) {
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) =>
                                        DriverInspectionDetailScreen(
                                          tripId: tripId,
                                        ),
                                  ),
                                );
                              }
                            },
                          ),
                        );
                      },
                    ),
              const SizedBox(height: 18),
              // Data Return Section
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    'Data Return',
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),

              // Return Data List
              _loadingStats
                  ? const Center(
                      child: Padding(
                        padding: EdgeInsets.all(16.0),
                        child: CircularProgressIndicator(),
                      ),
                    )
                  : _filteredData.isEmpty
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
                                'Tidak ada data return',
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  color: Colors.grey[600],
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.symmetric(vertical: 8),
                      itemCount: _filteredData.length,
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      itemBuilder: (ctx, i) {
                        final item = _filteredData[i] as Map<String, dynamic>;
                        final employeeName =
                            item['user']?['name']?.toString() ?? '-';
                        final driverName =
                            item['driver']?['name']?.toString() ?? '-';
                        final mobilMerk =
                            item['mobil']?['merk']?.toString() ?? '-';
                        final noPolisi =
                            item['mobil']?['no_polisi']?.toString() ?? '';
                        final mobilDisplay = noPolisi.isNotEmpty
                            ? '$mobilMerk ($noPolisi)'
                            : mobilMerk;
                        final status = item['status']?.toString() ?? '';
                        final isLate = item['is_late_return'] == true;
                        final statusLabel = _getStatusLabel(status, isLate);
                        final statusColor = _getStatusColor(status, isLate);

                        // Get status icon
                        IconData statusIcon;
                        if (status.toLowerCase() == 'returned') {
                          statusIcon = Icons.check_circle_outline;
                        } else if (status.toLowerCase() == 'return_pending') {
                          statusIcon = isLate
                              ? Icons.warning
                              : Icons.access_time;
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
                              employeeName,
                              style: theme.textTheme.bodyLarge?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            subtitle: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  driverName,
                                  style: theme.textTheme.bodyMedium,
                                ),
                                const SizedBox(height: 4),
                                Text(
                                  mobilDisplay,
                                  style: theme.textTheme.bodySmall,
                                ),
                                const SizedBox(height: 4),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 4,
                                  ),
                                  decoration: BoxDecoration(
                                    color: statusColor.withValues(alpha: 0.1),
                                    borderRadius: BorderRadius.circular(8),
                                  ),
                                  child: Text(
                                    statusLabel,
                                    style: TextStyle(
                                      color: statusColor,
                                      fontWeight: FontWeight.w600,
                                      fontSize: 12,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            onTap: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => CoordinatorReturnDetailScreen(
                                    returnData: item,
                                    onApprove: () {
                                      _loadReturnData();
                                    },
                                  ),
                                ),
                              );
                            },
                          ),
                        );
                      },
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
            // Mobil
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const MobilScreen()))
                .then((_) {
                  setState(() => _selectedIndex = 0);
                });
          } else if (index == 2) {
            // Riwayat Car
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const CoordinatorCarHistoryScreen(),
                  ),
                )
                .then((_) {
                  setState(() => _selectedIndex = 0);
                  _loadReturnData();
                  _loadInspectionData();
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
          BottomNavigationBarItem(
            icon: Icon(Icons.directions_car),
            label: 'Mobil',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.history),
            label: 'Riwayat Car',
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
        Icon(icon, color: color, size: 24),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            fontSize: 18,
            color: color,
            fontWeight: FontWeight.bold,
          ),
        ),
        Text(
          title,
          style: TextStyle(fontSize: 10, color: color.withValues(alpha: 0.9)),
        ),
      ],
    );
  }
}
