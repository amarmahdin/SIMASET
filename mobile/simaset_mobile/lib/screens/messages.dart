import 'package:flutter/material.dart';
// Removed unnecessary foundation and dio imports
import 'package:intl/intl.dart';
import 'dart:convert';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../services/sound_service.dart';
import '../services/local_notifications_service.dart';
import '../services/message_service.dart';
import '../widgets/otp_input_dialog.dart';
import 'pengajuan_add.dart'; // For edit pengajuan when rejected
import 'employee_reimburse.dart'; // For rejected reimburse resubmission (Employee)
import 'reimburse.dart'; // For rejected reimburse resubmission (Driver)
import 'employee_advance.dart'; // For rejected advance resubmission (Employee)
import 'driver_advance.dart'; // For rejected advance resubmission (Driver)
import 'driver_inspection_history.dart'; // For inspection rejected navigation
import 'driver_inspection.dart'; // For inspection popup

class MessagesScreen extends StatefulWidget {
  final bool historyOnly;
  const MessagesScreen({super.key, this.historyOnly = false});

  @override
  State<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends State<MessagesScreen> {
  List<dynamic> _messages = [];
  bool _loading = true;
  bool _refreshing = false;
  String? _error;
  String _historyFilter = 'all';
  final Map<String, Map<String, dynamic>> _otpCache = {};
  final Map<String, String> _permintaanStatusCache = {};
  final Map<String, String> _inspectionStatusCache = {};
  final Map<String, String> _reimburseStatusCache = {};
  final Map<String, String> _advanceStatusCache = {};
  bool _listenersInitialized = false;
  bool _postFrameCallbackRegistered = false;

  @override
  void initState() {
    super.initState();
    _loadMessages();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    // Reset flag agar listeners bisa terdaftar ulang setelah Hot Reload
    _listenersInitialized = false;
    _postFrameCallbackRegistered = false;
    // NOTE: Jangan hapus listener di dispose() karena socket adalah singleton
    // yang digunakan oleh banyak screen. Callback sudah cek `mounted` sebelum
    // melakukan sesuatu, jadi tidak akan ada masalah.
    // Listener akan tetap aktif dan bekerja untuk semua screen yang membutuhkan.
    super.dispose();
  }

  void _setupSocketListeners() {
    if (_listenersInitialized) return;
    _listenersInitialized = true;
    SocketService.on('new-message', (data) {
      debugPrint('📨 [MessagesScreen] Received new-message event: $data');
      if (mounted) {
        // Skip inspection_rejected - it has its own dedicated listener
        if (data is Map) {
          final t = (data['type'] ?? data['message_type'] ?? '')
              .toString()
              .toLowerCase();
          if (t == 'inspection_rejected') {
            // Skip - handled by inspection-rejected listener
            _loadMessages();
            return;
          }
        }
        
        // SKIP heads-up untuk semua pesan karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk semua jenis pesan dari createMessage
        // Messages listener hanya perlu refresh data, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [MessagesScreen] Skipping heads-up for new-message (handled by FCM)');
        _loadMessages();
        return;
        
        // KODE DI BAWAH INI TIDAK AKAN DIEKSEKUSI (untuk referensi saja)
        /*
        SoundService.playNotificationSound();
        String title = '';
        String body = '';
        String payload = 'target=messages';
        String messageId = '';
        try {
          if (data is Map) {
            final t = (data['type'] ?? data['message_type'] ?? '')
                .toString()
                .toLowerCase();
            title = (data['title'] ?? '').toString();
            body = (data['content'] ?? '').toString();
            messageId = (data['uuid'] ?? data['message_id'] ?? data['id'] ?? '').toString();
            
            // Prepare payload based on message type
            // Gunakan title dan body dari backend (sama dengan yang ditampilkan di halaman pesan)
            if (t == 'otp') {
              // Navigate to OTP dialog
              final parsedData = data['data'];
              final pengajuanId = parsedData is Map
                  ? (parsedData['pengajuan_id'] ?? '').toString()
                  : (data['pengajuan_id'] ?? '').toString();
              if (pengajuanId.isNotEmpty) {
                payload = 'target=otp_dialog;pengajuanId=$pengajuanId';
              }
            } else if (t == 'reject_feedback') {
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
        // Add messageId to payload if available
        if (messageId.isNotEmpty && !payload.contains('messageId=')) {
          payload = '$payload;messageId=$messageId';
        }
        LocalNotificationsService.showHeadsUp(
          title: title,
          body: body,
          payload: payload,
        );
        _loadMessages();
        */
      }
    });

    SocketService.on('otp-notification', (data) {
      debugPrint('🔑 [MessagesScreen] Received otp-notification event: $data');
      if (mounted) {
        // SKIP heads-up untuk OTP karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk OTP dari resendOTP dan createMessage
        // OTP listener hanya perlu refresh data, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [MessagesScreen] Skipping heads-up for otp-notification (handled by FCM)');
        _loadMessages();
      }
    });

    SocketService.on('reject-feedback', (data) {
      debugPrint('❌ [MessagesScreen] Received reject-feedback event: $data');
      if (mounted) {
        // SKIP heads-up untuk reject-feedback karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk reject_feedback dari createMessage
        // Reject-feedback listener hanya perlu refresh data, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [MessagesScreen] Skipping heads-up for reject-feedback (handled by FCM)');
        _loadMessages();
      }
    });

    SocketService.on('inspection-rejected', (data) async {
      debugPrint('❌ [MessagesScreen] Received inspection-rejected event: $data');
      if (mounted) {
        // SKIP heads-up untuk inspection-rejected karena FCM sudah menanganinya dengan payload yang benar
        // Backend mengirim FCM untuk inspection_rejected dari DriverInspection.js dan createMessage
        // Inspection-rejected listener hanya perlu refresh data, tidak perlu menampilkan heads-up lagi
        debugPrint('⏭️ [MessagesScreen] Skipping heads-up for inspection-rejected (handled by FCM)');
        _loadMessages();
      }
    });

    SocketService.on('message-deleted', (data) {
      debugPrint('🗑️ [MessagesScreen] Received message-deleted event: $data');
      if (mounted) {
        _loadMessages();
      }
    });

    SocketService.on('message-dismissed', (data) {
      debugPrint('✅ [MessagesScreen] Received message-dismissed event: $data');
      if (mounted) {
        _loadMessages();
      }
    });
  }

  Future<void> _loadMessages() async {
    try {
      final response = await dio.get('/messages/all');
      if (response.statusCode == 200 && mounted) {
        final rawList = List<Map<String, dynamic>>.from(
          response.data['messages'] ?? [],
        );
        final parsed = rawList.map((m) {
          final out = Map<String, dynamic>.from(m);
          final d = out['data'];
          if (d is String) {
            try {
              final parsedData = jsonDecode(d);
              if (parsedData is Map<String, dynamic>) {
                out['data'] = parsedData;
              }
            } catch (_) {}
          }
          return out;
        }).toList();
        setState(() {
          _messages = parsed;
          _error = null;
        });
        
        // Fetch status for reject_feedback messages
        for (final msg in parsed) {
          final m = msg as Map<String, dynamic>;
          if (m['type']?.toString() == 'reject_feedback') {
            final data = m['data'] is Map
                ? m['data'] as Map<String, dynamic>
                : {};
            // Fetch reimburse status if available
            if (data['reimburse_id'] != null) {
              _fetchReimburseStatus(data['reimburse_id'].toString());
            }
            // Fetch advance status if available
            if (data['advance_id'] != null) {
              _fetchAdvanceStatus(data['advance_id'].toString());
            }
          }
        }
        
        // Mark all messages as read to clear badge when viewing screen
        await _markAllMessagesAsRead();
        debugPrint(
          '✅ [MessagesScreen] Loaded ${_messages.length} messages from API',
        );
      } else {
        setState(() {
          _messages = [];
        });
        debugPrint('⚠️ [MessagesScreen] No messages found in response');
      }
    } catch (e) {
      debugPrint('❌ [MessagesScreen] Error loading messages: $e');
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat pesan';
        _messages = [];
      });
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _markAllMessagesAsRead() async {
    try {
      for (final msg in _messages) {
        final isRead = msg['is_read'] == true;
        final id = msg['uuid']?.toString() ?? '';
        if (!isRead && id.isNotEmpty) {
          await MessageService.markAsRead(id);
        }
      }
    } catch (e) {
      debugPrint('❌ Failed to mark all messages as read: $e');
    }
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    await _loadMessages();
    if (mounted) {
      setState(() => _refreshing = false);
    }
  }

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

  Future<void> _handleMessageTap(Map<String, dynamic> message) async {
    dynamic data = message['data'];
    if (data is String) {
      try {
        final parsed = jsonDecode(data);
        if (parsed is Map<String, dynamic>) {
          data = parsed;
        }
      } catch (_) {}
    }
    if (data is Map) {
      final type = message['type']?.toString() ?? '';

      if (!mounted) return;

      // Handle OTP messages
      if (type == 'otp') {
        final pengajuanId = data['pengajuan_id']?.toString();
        if (pengajuanId == null) return;

        final allow = await _canOpenOtp(pengajuanId);
        if (!allow) {
          String statusText = await _fetchPermintaanStatus(pengajuanId) ?? '';
          statusText = statusText.isEmpty ? 'borrowed' : statusText;
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(
              content: Text(
                statusText == 'borrowed'
                    ? 'OTP sudah diverifikasi.'
                    : statusText == 'return_pending'
                    ? 'Trip sedang proses Return.'
                    : 'Trip sudah Returned.',
              ),
              backgroundColor: Colors.grey[700],
            ),
          );
          return;
        }

        // Show OTP input dialog
        showDialog(
          context: context,
          barrierDismissible: false,
          builder: (context) => OTPInputDialog(
            pengajuanId: pengajuanId,
            pengajuanData: message,
            onSuccess: () {
              _refresh();
            },
          ),
        ).then((result) {
          if (result == true) {
            _refresh();
          }
        });
        return;
      }

      // Handle reject_feedback messages
      if (type == 'reject_feedback') {
        final proceed = await _confirmProceedIfStale(
          message['createdAt']?.toString(),
        );
        if (!proceed) return;
        // Check if this is a rejected reimburse message
        final reimburseId = data['reimburse_id']?.toString();
        final tripId = data['trip_id']?.toString();

        if (reimburseId != null && tripId != null) {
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

          final isEmployee = userRole == 'Employee' || userRole == 'employee';
          final isDriver = userRole == 'Driver' || userRole == 'driver';

          // This is a rejected reimburse message - navigate based on role
          try {
            // Fetch reimburse detail to get full data for resubmission
            final reimburseRes = await dio.get(
              '/finance/reimburse/$reimburseId',
            );
            if (reimburseRes.data is Map) {
              final reimburseData =
                  reimburseRes.data['data'] ?? reimburseRes.data;
              final currentStatus =
                  reimburseData['status']?.toString().toLowerCase() ?? '';
              if (currentStatus == 'approved') {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Reimburse sudah disetujui.')),
                  );
                }
                return;
              }
              bool hasApprovedForTrip = false;
              try {
                final listRes = await dio.get('/finance/reimburses');
                List<dynamic> items = [];
                if (listRes.data is Map) {
                  items =
                      listRes.data['reimburses'] ??
                      listRes.data['data']?['reimburses'] ??
                      listRes.data['data'] ??
                      [];
                } else if (listRes.data is List) {
                  items = listRes.data as List<dynamic>;
                }
                for (final it in items) {
                  final m = it as Map<String, dynamic>;
                  final st = m['status']?.toString().toLowerCase() ?? '';
                  final tId =
                      (m['trip_id'] ??
                              (m['trip'] is Map
                                  ? ((m['trip']['uuid'] ?? m['trip']['id'])
                                        ?.toString())
                                  : null))
                          ?.toString();
                  if (st == 'approved' &&
                      tId != null &&
                      tId.isNotEmpty &&
                      tripId.isNotEmpty &&
                      tId == tripId) {
                    hasApprovedForTrip = true;
                    break;
                  }
                }
              } catch (_) {}
              if (hasApprovedForTrip) {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Sudah ada reimburse disetujui untuk trip ini. Navigasi dinonaktifkan.',
                      ),
                    ),
                  );
                }
                return;
              }

              if (mounted) {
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
            // Fallback: still try to navigate with available data
            if (mounted && tripId.isNotEmpty) {
              if (isEmployee) {
                Navigator.of(context)
                    .push(
                      MaterialPageRoute(
                        builder: (_) => EmployeeReimburseScreen(
                          tripId: tripId,
                          initialData: {'reimburse_id': reimburseId},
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
                          initialData: {'reimburse_id': reimburseId},
                        ),
                      ),
                    )
                    .then((_) => _refresh());
              }
              return;
            }
          }
        }

        // Handle rejected advance message
        final advanceIdCandidate =
            (data['advance_id'] ??
                    data['advance_uuid'] ??
                    (data['advance'] is Map
                        ? (data['advance']['uuid'] ?? data['advance']['id'])
                        : null) ??
                    data['reference_id'])
                ?.toString();
        if (advanceIdCandidate != null && advanceIdCandidate.isNotEmpty) {
          try {
            // Fetch advance detail to prefill resubmission
            final advanceRes = await dio.get(
              '/finance/advance/$advanceIdCandidate',
            );
            if (advanceRes.data is Map) {
              final advanceData = advanceRes.data['data'] ?? advanceRes.data;
              final currentStatus =
                  advanceData['status']?.toString().toLowerCase() ?? '';
              if (currentStatus == 'approved') {
                if (mounted) {
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Advance sudah disetujui.')),
                  );
                }
                return;
              }
              // Only Employee or Driver can resubmit advance
              String? userRole;
              try {
                final me = await dio.get('/me');
                if (me.data is Map) {
                  userRole = me.data['role']?.toString();
                }
              } catch (_) {}
              final isEmployee =
                  userRole == 'Employee' || userRole == 'employee';
              final isDriver =
                  userRole == 'Driver' || userRole == 'driver';
              if (mounted && (isEmployee || isDriver)) {
                if (isEmployee) {
                  Navigator.of(context)
                      .push(
                        MaterialPageRoute(
                          builder: (_) => EmployeeAdvanceScreen(
                            initialData: {
                              ...advanceData,
                              'advance_id': advanceIdCandidate,
                              'advance_uuid': advanceIdCandidate,
                            },
                          ),
                        ),
                      )
                      .then((_) => _refresh());
                } else if (isDriver) {
                  Navigator.of(context)
                      .push(
                        MaterialPageRoute(
                          builder: (_) => DriverAdvanceScreen(
                            initialData: {
                              ...advanceData,
                              'advance_id': advanceIdCandidate,
                              'advance_uuid': advanceIdCandidate,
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
            debugPrint('Error fetching advance detail for resubmit: $e');
            // Fallback: still navigate with minimal initialData for Employee
            String? userRole;
            try {
              final me = await dio.get('/me');
              if (me.data is Map) {
                userRole = me.data['role']?.toString();
              }
            } catch (_) {}
            final isEmployee = userRole == 'Employee' || userRole == 'employee';
            final isDriver = userRole == 'Driver' || userRole == 'driver';
            if (mounted && (isEmployee || isDriver)) {
              if (isEmployee) {
                Navigator.of(context)
                    .push(
                      MaterialPageRoute(
                        builder: (_) => EmployeeAdvanceScreen(
                          initialData: {
                            'advance_id': advanceIdCandidate,
                            'advance_uuid': advanceIdCandidate,
                          },
                        ),
                      ),
                    )
                    .then((_) => _refresh());
              } else if (isDriver) {
                Navigator.of(context)
                    .push(
                      MaterialPageRoute(
                        builder: (_) => DriverAdvanceScreen(
                          initialData: {
                            'advance_id': advanceIdCandidate,
                            'advance_uuid': advanceIdCandidate,
                          },
                        ),
                      ),
                    )
                    .then((_) => _refresh());
              }
              return;
            }
          }
        }

        // Otherwise, it's a rejected pengajuan - navigate to edit pengajuan
        final pengajuanId = data['pengajuan_id']?.toString();
        if (pengajuanId != null) {
          // Block navigation if pengajuan already borrowed
          try {
            String? status;
            try {
              final res = await dio.get('/permintaan/$pengajuanId');
              if (res.data is Map) {
                status = res.data['status']?.toString();
              }
            } catch (_) {
              // Fallback to /pengajuan endpoint
              try {
                final res2 = await dio.get('/pengajuan/$pengajuanId');
                if (res2.data is Map) {
                  status = res2.data['status']?.toString();
                }
              } catch (_) {}
            }
            final s = (status ?? '').toLowerCase();
            if (s == 'borrowed' || s == 'returned') {
              if (mounted) {
                ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('Pengajuan ini sudah Selesai.')),
                );
              }
              return;
            }
          } catch (_) {}
          final proceedPengajuan = await _confirmProceedIfStale(
            message['createdAt']?.toString(),
          );
          if (!proceedPengajuan) return;
          if (!mounted) return;
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => PengajuanAddScreen(pengajuanId: pengajuanId),
                ),
              )
              .then((_) => _refresh());
        }
      }

      // Handle inspection_rejected messages - navigate to inspection popup
      if (type == 'inspection_rejected') {
        // Extract tripId from message data
        final tripId = (data['related_id'] ?? 
                       data['trip_id'] ?? 
                       data['pengajuan_id'] ?? 
                       data['pengajuan_uuid'] ?? 
                       '').toString();
        
        if (tripId.isNotEmpty && mounted) {
          // Validate inspection status - don't allow navigation if already approved
          final status = await _fetchInspectionStatus(tripId);
          if (status?.toLowerCase() == 'approved') {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text('Pemeriksaan sudah disetujui.'),
                backgroundColor: Colors.grey,
              ),
            );
            return;
          }
          
          // Navigate to inspection popup (DriverInspectionScreen)
          Navigator.of(context)
              .push(
                MaterialPageRoute(
                  builder: (_) => DriverInspectionScreen(tripId: tripId),
                ),
              )
              .then((_) => _refresh());
        } else {
          // Fallback: navigate to inspection history if tripId not found
          if (mounted) {
            Navigator.of(context)
                .push(
                  MaterialPageRoute(
                    builder: (_) => const DriverInspectionHistoryScreen(),
                  ),
                )
                .then((_) => _refresh());
          }
        }
      }
    }
  }

  IconData _getMessageIcon(String? type) {
    switch (type) {
      case 'otp':
        return Icons.vpn_key;
      case 'reject_feedback':
      case 'inspection_rejected':
        return Icons.cancel;
      case 'inter_department':
        return Icons.info;
      case 'broadcast':
        return Icons.broadcast_on_personal;
      case 'payment_reminder':
        return Icons.payment;
      default:
        return Icons.email;
    }
  }

  String _formatDateTime(String? dateTime) {
    if (dateTime == null || dateTime.isEmpty) return '';
    try {
      final dt = DateTime.parse(dateTime);
      final localDt = dt.toLocal();
      return DateFormat('dd MMM yyyy, HH:mm').format(localDt);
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
        title: const Text('Pesan Lama'),
        content: const Text(
          'Pesan ini sudah lama, data mungkin tidak relevan. Tetap buka halaman yang dituju?',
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

  String _formatOTPExpiry(dynamic expiryDate) {
    if (expiryDate == null) return '';
    try {
      String expiryStr = expiryDate.toString().trim();
      if (expiryStr.isEmpty) return '';

      // Parse ISO 8601 format (e.g., "2025-11-04T03:26:50.000Z")
      DateTime dt;
      if (expiryStr.contains('T')) {
        dt = DateTime.parse(expiryStr);
      } else {
        // Fallback jika format tidak standar
        return expiryStr;
      }

      // Convert to Jakarta timezone (UTC+7)
      // DateTime.parse akan otomatis parse UTC jika ada 'Z'
      DateTime jakartaTime;
      if (dt.isUtc) {
        // Convert UTC to Jakarta time (UTC+7)
        jakartaTime = dt.add(const Duration(hours: 7));
      } else {
        // Jika sudah local time, gunakan langsung
        jakartaTime = dt.toLocal();
      }

      // Format manual tanpa locale (sama seperti web UI): "Selasa, 4 November 2025 10:26:50 WIB"
      final weekdayNames = [
        'Senin',
        'Selasa',
        'Rabu',
        'Kamis',
        'Jumat',
        'Sabtu',
        'Minggu',
      ];
      final monthNames = [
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

      final weekday = weekdayNames[jakartaTime.weekday - 1];
      final day = jakartaTime.day;
      final month = monthNames[jakartaTime.month - 1];
      final year = jakartaTime.year;
      final hour = jakartaTime.hour.toString().padLeft(2, '0');
      final minute = jakartaTime.minute.toString().padLeft(2, '0');
      final second = jakartaTime.second.toString().padLeft(2, '0');

      return '$weekday, $day $month $year $hour:$minute:$second WIB';
    } catch (e) {
      // Jika parsing gagal, return original string
      return expiryDate.toString();
    }
  }

  Future<Map<String, dynamic>?> _fetchOtpDetails(String pengajuanId) async {
    if (_otpCache.containsKey(pengajuanId)) {
      return _otpCache[pengajuanId];
    }
    try {
      final res = await dio.get('/permintaan/$pengajuanId');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final otpCode = (m['otp_code'] ?? '').toString().trim();
        final otpExpired = m['otp_expired_at'];
        if (otpCode.isNotEmpty) {
          final payload = {'otp_code': otpCode, 'otp_expired_at': otpExpired};
          _otpCache[pengajuanId] = payload;
          return payload;
        }
      }
    } catch (_) {}
    return null;
  }

  Future<String?> _fetchPermintaanStatus(String pengajuanId) async {
    if (_permintaanStatusCache.containsKey(pengajuanId)) {
      return _permintaanStatusCache[pengajuanId];
    }
    try {
      final res = await dio.get('/permintaan/$pengajuanId');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final s = (m['status'] ?? '').toString().toLowerCase();
        if (s.isNotEmpty) {
          _permintaanStatusCache[pengajuanId] = s;
          return s;
        }
      }
    } catch (_) {}
    return null;
  }

  // Check if reject_feedback message can be clicked (not disabled)
  Future<bool> _canClickRejectFeedback(Map<String, dynamic> message) async {
    final data = message['data'] is Map
        ? message['data'] as Map<String, dynamic>
        : {};
    
    // Check reimburse status
    if (data['reimburse_id'] != null) {
      final status = await _fetchReimburseStatus(data['reimburse_id'].toString());
      if (status?.toLowerCase() == 'approved') {
        return false;
      }
    }
    
    // Check advance status
    if (data['advance_id'] != null) {
      final status = await _fetchAdvanceStatus(data['advance_id'].toString());
      if (status?.toLowerCase() == 'approved') {
        return false;
      }
    }
    
    return true;
  }

  Future<bool> _canOpenOtp(String pengajuanId) async {
    final s = await _fetchPermintaanStatus(pengajuanId);
    if (s == null) return true;
    final ss = s.toLowerCase();
    if (ss == 'borrowed' || ss == 'return_pending' || ss == 'returned') {
      return false;
    }
    return true;
  }

  Future<String?> _fetchInspectionStatus(String tripId) async {
    if (_inspectionStatusCache.containsKey(tripId)) {
      return _inspectionStatusCache[tripId];
    }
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
            _inspectionStatusCache[tripId] = status;
            return status;
          }
        }
      }
    } catch (_) {}
    return null;
  }

  Future<String?> _fetchReimburseStatus(String reimburseId) async {
    if (_reimburseStatusCache.containsKey(reimburseId)) {
      return _reimburseStatusCache[reimburseId];
    }
    try {
      final res = await dio.get('/finance/reimburse/$reimburseId');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final reimburseData = m['data'] ?? m;
        final status = (reimburseData['status'] ?? '').toString().toLowerCase();
        if (status.isNotEmpty) {
          _reimburseStatusCache[reimburseId] = status;
          return status;
        }
      }
    } catch (_) {}
    return null;
  }

  Future<String?> _fetchAdvanceStatus(String advanceId) async {
    if (_advanceStatusCache.containsKey(advanceId)) {
      return _advanceStatusCache[advanceId];
    }
    try {
      final res = await dio.get('/finance/advance/$advanceId');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final advanceData = m['data'] ?? m;
        final status = (advanceData['status'] ?? '').toString().toLowerCase();
        if (status.isNotEmpty) {
          _advanceStatusCache[advanceId] = status;
          return status;
        }
      }
    } catch (_) {}
    return null;
  }

  @override
  Widget build(BuildContext context) {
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
        title: Text(widget.historyOnly ? 'Riwayat Pesan' : 'Pesan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _refresh,
              child: Column(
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
                            '10 Pesan Terbaru',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 16,
                            ),
                          ),
                          TextButton(
                            onPressed: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) =>
                                      const MessagesScreen(historyOnly: true),
                                ),
                              );
                            },
                            child: const Text('Lihat Riwayat'),
                          ),
                        ],
                      ),
                    ),
                  Expanded(
                    child: _error != null && _messages.isEmpty
                        ? Center(
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.error_outline,
                                  size: 64,
                                  color: Colors.grey[400],
                                ),
                                const SizedBox(height: 16),
                                Text(
                                  _error!,
                                  style: TextStyle(color: Colors.grey[600]),
                                ),
                                const SizedBox(height: 16),
                                ElevatedButton(
                                  onPressed: _refresh,
                                  child: const Text('Coba Lagi'),
                                ),
                              ],
                            ),
                          )
                        : _messages.isEmpty
                        ? Center(
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.email_outlined,
                                  size: 64,
                                  color: Colors.grey[400],
                                ),
                                const SizedBox(height: 16),
                                Text(
                                  'Tidak ada pesan',
                                  style: TextStyle(color: Colors.grey[600]),
                                ),
                              ],
                            ),
                          )
                        : ListView(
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
                                            setState(
                                              () => _historyFilter = val,
                                            );
                                          }
                                        },
                                      ),
                                    ],
                                  ),
                                ),
                              ...(widget.historyOnly
                                      ? _sorted(_messages).skip(10)
                                      : _sorted(_messages).take(10))
                                  .where((msg) {
                                    if (!widget.historyOnly) return true;
                                    final m = msg as Map<String, dynamic>;
                                    final isRead = m['is_read'] == true;
                                    switch (_historyFilter) {
                                      case 'unread':
                                        return !isRead;
                                      case 'read':
                                        return isRead;
                                      default:
                                        return true;
                                    }
                                  })
                                  .map((msg) {
                                    final message = msg as Map<String, dynamic>;
                                    final type =
                                        message['type']?.toString() ?? '';
                                    final data = message['data'] is Map
                                        ? message['data']
                                              as Map<String, dynamic>
                                        : {};
                                    final isRead = message['is_read'] == true;
                                    return Card(
                                      margin: const EdgeInsets.symmetric(
                                        vertical: 4,
                                        horizontal: 8,
                                      ),
                                      color: isRead
                                          ? Colors.white
                                          : Colors.green[50],
                                      elevation: 0,
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(8),
                                        side: BorderSide(
                                          color: Colors.grey[300]!,
                                          width: 1,
                                        ),
                                      ),
                                      child: Builder(
                                        builder: (context) {
                                          // Check if message should be disabled
                                          final isRejectFeedback = type == 'reject_feedback';
                                          final reimburseId = data['reimburse_id']?.toString();
                                          final advanceId = data['advance_id']?.toString();
                                          
                                          // Check status from cache (synchronous check for UI)
                                          bool isDisabled = false;
                                          String? disabledReason;
                                          
                                          if (isRejectFeedback) {
                                            if (reimburseId != null && _reimburseStatusCache.containsKey(reimburseId)) {
                                              final status = _reimburseStatusCache[reimburseId];
                                              if (status?.toLowerCase() == 'approved') {
                                                isDisabled = true;
                                                disabledReason = 'Reimburse sudah disetujui';
                                              }
                                            }
                                            if (advanceId != null && _advanceStatusCache.containsKey(advanceId)) {
                                              final status = _advanceStatusCache[advanceId];
                                              if (status?.toLowerCase() == 'approved') {
                                                isDisabled = true;
                                                disabledReason = 'Advance sudah disetujui';
                                              }
                                            }
                                          }
                                          
                                          return InkWell(
                                            onTap: isDisabled ? null : () => _handleMessageTap(message),
                                            child: Opacity(
                                              opacity: isDisabled ? 0.6 : 1.0,
                                              child: Padding(
                                                padding: const EdgeInsets.all(12),
                                                child: Column(
                                                  crossAxisAlignment:
                                                      CrossAxisAlignment.start,
                                                  children: [
                                                    Row(
                                                      children: [
                                                        Icon(
                                                          _getMessageIcon(type),
                                                          color: Colors.grey[700],
                                                          size: 20,
                                                        ),
                                                        const SizedBox(width: 8),
                                                        Expanded(
                                                          child: Text(
                                                            message['title']
                                                                    ?.toString() ??
                                                                'Pesan',
                                                            style: const TextStyle(
                                                              fontWeight:
                                                                  FontWeight.bold,
                                                              fontSize: 14,
                                                            ),
                                                          ),
                                                        ),
                                                      ],
                                                    ),
                                                    const SizedBox(height: 8),
                                                    Text(
                                                      message['content']
                                                              ?.toString() ??
                                                          '',
                                                      style: const TextStyle(
                                                        fontSize: 13,
                                                      ),
                                                    ),
                                                    if (isDisabled && disabledReason != null)
                                                      Padding(
                                                        padding: const EdgeInsets.only(top: 8),
                                                        child: Text(
                                                          disabledReason,
                                                          style: TextStyle(
                                                            fontSize: 12,
                                                            color: Colors.grey[600],
                                                            fontStyle: FontStyle.italic,
                                                          ),
                                                        ),
                                                      ),
                                                    if (type == 'otp' &&
                                                        data['otp_code'] != null)
                                                      Container(
                                                  margin: const EdgeInsets.only(
                                                    top: 8,
                                                  ),
                                                  padding: const EdgeInsets.all(
                                                    8,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: Colors.grey[50],
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                          4,
                                                        ),
                                                    border: Border.all(
                                                      color: Colors.grey[300]!,
                                                      width: 1,
                                                    ),
                                                  ),
                                                  child: Column(
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment
                                                            .start,
                                                    children: [
                                                      Text(
                                                        'Kode OTP: ${data['otp_code']}',
                                                        style: TextStyle(
                                                          fontWeight:
                                                              FontWeight.bold,
                                                          color:
                                                              Colors.grey[800],
                                                        ),
                                                      ),
                                                      if (data['otp_expired_at'] !=
                                                          null)
                                                        Text(
                                                          'Expired: ${_formatOTPExpiry(data['otp_expired_at'].toString())}',
                                                          style: TextStyle(
                                                            fontSize: 12,
                                                            color: Colors
                                                                .grey[700],
                                                          ),
                                                        ),
                                                    ],
                                                  ),
                                                      ),
                                                    if (type == 'otp' &&
                                                        data['otp_code'] == null &&
                                                        (data['pengajuan_id'] !=
                                                            null))
                                                      FutureBuilder<
                                                  Map<String, dynamic>?
                                                >(
                                                  future: _fetchOtpDetails(
                                                    data['pengajuan_id']
                                                        .toString(),
                                                  ),
                                                  builder: (context, snap) {
                                                    final payload = snap.data;
                                                    if (payload == null ||
                                                        (payload['otp_code']
                                                                ?.toString()
                                                                .isEmpty ??
                                                            true)) {
                                                      return const SizedBox();
                                                    }
                                                    return Container(
                                                      margin:
                                                          const EdgeInsets.only(
                                                            top: 8,
                                                          ),
                                                      padding:
                                                          const EdgeInsets.all(
                                                            8,
                                                          ),
                                                      decoration: BoxDecoration(
                                                        color: Colors.grey[50],
                                                        borderRadius:
                                                            BorderRadius.circular(
                                                              4,
                                                            ),
                                                        border: Border.all(
                                                          color:
                                                              Colors.grey[300]!,
                                                          width: 1,
                                                        ),
                                                      ),
                                                      child: Column(
                                                        crossAxisAlignment:
                                                            CrossAxisAlignment
                                                                .start,
                                                        children: [
                                                          Text(
                                                            'Kode OTP: ${payload['otp_code']}',
                                                            style: TextStyle(
                                                              fontWeight:
                                                                  FontWeight
                                                                      .bold,
                                                              color: Colors
                                                                  .grey[800],
                                                            ),
                                                          ),
                                                          if (payload['otp_expired_at'] !=
                                                              null)
                                                            Text(
                                                              'Expired: ${_formatOTPExpiry(payload['otp_expired_at'].toString())}',
                                                              style: TextStyle(
                                                                fontSize: 12,
                                                                color: Colors
                                                                    .grey[700],
                                                              ),
                                                            ),
                                                        ],
                                                      ),
                                                    );
                                                  },
                                                      ),
                                                    if (type == 'otp' &&
                                                        (data['pengajuan_id'] !=
                                                            null))
                                                      FutureBuilder<String?>(
                                                  future:
                                                      _fetchPermintaanStatus(
                                                        data['pengajuan_id']
                                                            .toString(),
                                                      ),
                                                  builder: (context, statusSnap) {
                                                    final s =
                                                        (statusSnap.data ?? '')
                                                            .toString()
                                                            .toLowerCase();
                                                    if (s == 'borrowed' ||
                                                        s == 'return_pending' ||
                                                        s == 'returned') {
                                                      String label;
                                                      if (s == 'borrowed') {
                                                        label =
                                                            'OTP sudah diverifikasi (Borrowed)';
                                                      } else if (s ==
                                                          'return_pending') {
                                                        label =
                                                            'Tidak dapat dibuka (Return Pending)';
                                                      } else {
                                                        label =
                                                            'Tidak dapat dibuka (Returned)';
                                                      }
                                                      return Padding(
                                                        padding:
                                                            const EdgeInsets.only(
                                                              top: 8,
                                                            ),
                                                        child: Text(
                                                          label,
                                                          style: TextStyle(
                                                            fontSize: 12,
                                                            color: Colors
                                                                .grey[700],
                                                            fontStyle: FontStyle
                                                                .italic,
                                                          ),
                                                        ),
                                                      );
                                                    }
                                                    return const SizedBox();
                                                  },
                                                      ),
                                                    if (type == 'reject_feedback' &&
                                                        data['feedback'] != null)
                                                      Container(
                                                  margin: const EdgeInsets.only(
                                                    top: 8,
                                                  ),
                                                  padding: const EdgeInsets.all(
                                                    8,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: Colors.grey[50],
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                          4,
                                                        ),
                                                    border: Border.all(
                                                      color: Colors.grey[300]!,
                                                      width: 1,
                                                    ),
                                                  ),
                                                  child: Column(
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment
                                                            .start,
                                                    children: [
                                                      Text(
                                                        'Alasan Penolakan:',
                                                        style: TextStyle(
                                                          fontWeight:
                                                              FontWeight.bold,
                                                          color:
                                                              Colors.grey[800],
                                                        ),
                                                      ),
                                                      Text(
                                                        data['feedback']
                                                            .toString(),
                                                        style: TextStyle(
                                                          fontSize: 12,
                                                          color:
                                                              Colors.grey[700],
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                      ),
                                                    if (type == 'inspection_rejected' &&
                                                        (data['feedback'] != null || data['rejection_reason'] != null))
                                                      Container(
                                                  margin: const EdgeInsets.only(
                                                    top: 8,
                                                  ),
                                                  padding: const EdgeInsets.all(
                                                    8,
                                                  ),
                                                  decoration: BoxDecoration(
                                                    color: Colors.grey[50],
                                                    borderRadius:
                                                        BorderRadius.circular(
                                                          4,
                                                        ),
                                                    border: Border.all(
                                                      color: Colors.grey[300]!,
                                                      width: 1,
                                                    ),
                                                  ),
                                                  child: Column(
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment
                                                            .start,
                                                    children: [
                                                      Text(
                                                        'Alasan Penolakan:',
                                                        style: TextStyle(
                                                          fontWeight:
                                                              FontWeight.bold,
                                                          color:
                                                              Colors.grey[800],
                                                        ),
                                                      ),
                                                      Text(
                                                        (data['feedback'] ?? data['rejection_reason'])
                                                            .toString(),
                                                        style: TextStyle(
                                                          fontSize: 12,
                                                          color:
                                                              Colors.grey[700],
                                                        ),
                                                      ),
                                                    ],
                                                  ),
                                                      ),
                                                    const SizedBox(height: 4),
                                                    Text(
                                                      _formatDateTime(
                                                        message['createdAt']
                                                            ?.toString(),
                                                      ),
                                                      style: TextStyle(
                                                        fontSize: 11,
                                                        color: Colors.grey[600],
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                              ),
                                            ),
                                          );
                                        },
                                      ),
                                    );
                                  }),
                            ],
                          ),
                        ),
              ],
            ),
          ),
    );
  }
}
