import 'package:flutter/material.dart';
import '../screens/messages.dart';
import '../screens/pengajuan.dart';
import '../screens/notifications.dart';
import '../screens/permintaan_detail.dart';
import '../screens/pengajuan_detail.dart';
import '../screens/permintaan_edit.dart';
import '../screens/pengajuan_add.dart';
import '../screens/driver_inspection.dart';
import '../screens/employee_reimburse.dart';
import '../screens/employee_advance.dart';
import '../screens/driver_advance.dart';
import '../screens/reimburse.dart';
import '../screens/finance_reimburse_detail.dart';
import '../screens/finance_advance_detail.dart';
import '../screens/finance_wallet_topup_detail.dart';
import '../screens/driver_inspection_detail.dart';
import '../screens/coordinator_return_detail.dart';
import '../screens/driver_return_detail.dart';
import '../widgets/otp_input_dialog.dart';
import '../services/api.dart';
import '../services/message_service.dart';
import '../services/notification_service.dart';
import 'dart:convert';

class NavigationService {
  static final GlobalKey<NavigatorState> navigatorKey =
      GlobalKey<NavigatorState>();

  static void handleNotificationPayload(String payload) async {
    try {
      // Simple parse: expected "target=messages" or "target=pengajuan"
      // plus optional "id=<uuid>", "type=<type>", "notificationId=<uuid>", "messageId=<uuid>"
      final parts = payload.split(';');
      final map = <String, String>{};
      for (final p in parts) {
        final idx = p.indexOf('=');
        if (idx > 0) {
          final k = p.substring(0, idx).trim();
          final v = p.substring(idx + 1).trim();
          map[k] = v;
        }
      }
      final target = map['target'] ?? '';
      final notificationId = map['notificationId'] ?? '';
      final messageId = map['messageId'] ?? '';
      
      // Mark as read jika ada notificationId atau messageId
      if (notificationId.isNotEmpty) {
        try {
          await NotificationService.markAsRead(notificationId);
        } catch (_) {
          // Ignore errors
        }
      }
      if (messageId.isNotEmpty) {
        try {
          await MessageService.markAsRead(messageId);
        } catch (_) {
          // Ignore errors
        }
      }
      
      final nav = navigatorKey.currentState;
      if (nav == null) return;
      if (target == 'messages') {
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      } else if (target == 'pengajuan') {
        nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
      } else if (target == 'notifications') {
        nav.push(
          MaterialPageRoute(builder: (_) => const NotificationsScreen()),
        );
      } else if (target == 'permintaan_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => PermintaanDetailScreen(permintaanId: id),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'permintaan_edit') {
        final id = map['id'] ?? '';
        debugPrint('🧭 [Navigation] Navigating to permintaan_edit with id: $id');
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => PermintaanEditScreen(permintaanId: id),
            ),
          );
        } else {
          debugPrint('⚠️ [Navigation] No id found for permintaan_edit, navigating to PengajuanScreen');
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'pengajuan_add_edit') {
        // Navigate to PengajuanAddScreen in edit mode (for employee to edit their rejected pengajuan)
        final id = map['id'] ?? '';
        debugPrint('🧭 [Navigation] Navigating to pengajuan_add_edit with id: $id');
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => PengajuanAddScreen(pengajuanId: id),
            ),
          );
        } else {
          debugPrint('⚠️ [Navigation] No id found for pengajuan_add_edit, navigating to PengajuanScreen');
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'pengajuan_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => PengajuanDetailScreen(pengajuanId: id),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'driver_inspection') {
        final tripId = map['tripId'] ?? '';
        if (tripId.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => DriverInspectionScreen(tripId: tripId),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'otp_dialog') {
        final pengajuanId = map['pengajuanId'] ?? '';
        if (pengajuanId.isNotEmpty) {
          // Show OTP dialog
          showDialog(
            context: nav.context,
            barrierDismissible: false,
            builder: (context) => OTPInputDialog(
              pengajuanId: pengajuanId,
              pengajuanData: null,
              onSuccess: () {},
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'reimburse_resubmit') {
        final reimburseId = map['reimburseId'] ?? '';
        if (reimburseId.isNotEmpty) {
          // Determine if Employee or Driver
          _handleReimburseResubmit(nav, reimburseId);
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'advance_resubmit') {
        final advanceId = map['advanceId'] ?? '';
        if (advanceId.isNotEmpty) {
          // Only Employee can resubmit advance
          _handleAdvanceResubmit(nav, advanceId);
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'message_detail') {
        // Fallback to messages screen (detail page not implemented yet)
        final uuid = map['uuid'] ?? '';
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      } else if (target == 'announcement_detail') {
        // Fallback to messages screen (announcement detail not implemented yet)
        final id = map['id'] ?? '';
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      } else if (target == 'payment_detail') {
        // Fallback to messages screen (payment detail not implemented yet)
        final id = map['id'] ?? '';
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      } else if (target == 'reimburse_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => FinanceReimburseDetailScreen(reimburseId: id),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'advance_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => FinanceAdvanceDetailScreen(advanceId: id),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'wallet_topup_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => FinanceWalletTopupDetailScreen(transactionId: id),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else if (target == 'return_approved') {
        final id = map['id'] ?? '';
        String roleStr = map['role']?.toString().toLowerCase() ?? '';
        if (id.isNotEmpty) {
          if (roleStr == 'driver' || roleStr == 'pengemudi') {
            nav.push(
              MaterialPageRoute(
                builder: (_) => DriverReturnDetailScreen(tripId: id),
              ),
            );
          } else if (roleStr == 'employee') {
            nav.push(
              MaterialPageRoute(
                builder: (_) => PengajuanDetailScreen(pengajuanId: id),
              ),
            );
          } else {
            // Jika role tidak ada di payload, cek current role via API
            try {
              ensureApiInitialized();
              dio.get('/me').then((meRes) {
                if (meRes.data is Map) {
                  final curRole =
                      meRes.data['role']?.toString().toLowerCase() ?? '';
                  if (curRole.contains('driver') ||
                      curRole.contains('pengemudi')) {
                    nav.push(
                      MaterialPageRoute(
                        builder: (_) => DriverReturnDetailScreen(tripId: id),
                      ),
                    );
                  } else {
                    nav.push(
                      MaterialPageRoute(
                        builder: (_) => PengajuanDetailScreen(pengajuanId: id),
                      ),
                    );
                  }
                }
              }).catchError((_) {
                nav.push(
                  MaterialPageRoute(
                    builder: (_) => PengajuanDetailScreen(pengajuanId: id),
                  ),
                );
              });
            } catch (_) {
              nav.push(
                MaterialPageRoute(
                  builder: (_) => PengajuanDetailScreen(pengajuanId: id),
                ),
              );
            }
          }
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'return_pending_detail') {
        final id = map['id'] ?? '';
        if (id.isNotEmpty) {
          try {
            ensureApiInitialized();
            final me = await dio.get('/me');
            String? userRole;
            if (me.data is Map) {
              userRole = me.data['role']?.toString().toLowerCase();
            }
            if (userRole == 'driver' || userRole == 'pengemudi') {
              nav.push(
                MaterialPageRoute(
                  builder: (_) => DriverReturnDetailScreen(tripId: id),
                ),
              );
            } else {
              nav.push(
                MaterialPageRoute(
                  builder: (_) => CoordinatorReturnDetailScreen(permintaanId: id),
                ),
              );
            }
          } catch (_) {
            nav.push(
              MaterialPageRoute(
                builder: (_) => CoordinatorReturnDetailScreen(permintaanId: id),
              ),
            );
          }
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const PengajuanScreen()));
        }
      } else if (target == 'inspection_detail') {
        final tripId = map['tripId'] ?? '';
        if (tripId.isNotEmpty) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => DriverInspectionDetailScreen(tripId: tripId),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      }
    } catch (_) {
      // ignore parse errors
    }
  }

  static Future<void> _handleReimburseResubmit(
      NavigatorState nav, String reimburseId) async {
    try {
      ensureApiInitialized();
      // Get user role
      final me = await dio.get('/me');
      String? userRole;
      if (me.data is Map) {
        userRole = me.data['role']?.toString();
      }
      final isEmployee =
          userRole == 'Employee' || userRole == 'employee';
      final isDriver =
          userRole == 'Driver' || userRole == 'driver' || userRole == 'Pengemudi';

      // Fetch reimburse detail
      final res = await dio.get('/finance/reimburse/$reimburseId');
      if (res.data is Map) {
        final reimburseData = res.data['data'] ?? res.data;
        final tripId = (reimburseData['trip_id'] ?? '').toString();

        if (isEmployee) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => EmployeeReimburseScreen(
                tripId: tripId,
                initialData: {
                  ...reimburseData,
                  'reimburse_id': reimburseId,
                },
              ),
            ),
          );
        } else if (isDriver) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => ReimburseScreen(
                tripId: tripId,
                initialData: {
                  ...reimburseData,
                  'reimburse_id': reimburseId,
                },
              ),
            ),
          );
        } else {
          // Fallback to messages
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else {
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      }
    } catch (_) {
      nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
    }
  }

  static Future<void> _handleAdvanceResubmit(
      NavigatorState nav, String advanceId) async {
    try {
      ensureApiInitialized();
      // Get user role
      final me = await dio.get('/me');
      String? userRole;
      if (me.data is Map) {
        userRole = me.data['role']?.toString();
      }
      final isEmployee =
          userRole == 'Employee' || userRole == 'employee';
      final isDriver =
          userRole == 'Driver' || userRole == 'driver';

      if (!isEmployee && !isDriver) {
        // Only Employee or Driver can resubmit advance
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        return;
      }

      // Fetch advance detail
      final res = await dio.get('/finance/advance/$advanceId');
      if (res.data is Map) {
        final advanceData = res.data['data'] ?? res.data;
        // Navigate to appropriate screen based on role
        if (isEmployee) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => EmployeeAdvanceScreen(
                initialData: {
                  ...advanceData,
                  'advance_id': advanceId,
                  'advance_uuid': advanceId,
                },
              ),
            ),
          );
        } else if (isDriver) {
          nav.push(
            MaterialPageRoute(
              builder: (_) => DriverAdvanceScreen(
                initialData: {
                  ...advanceData,
                  'advance_id': advanceId,
                  'advance_uuid': advanceId,
                },
              ),
            ),
          );
        } else {
          nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
        }
      } else {
        nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
      }
    } catch (_) {
      nav.push(MaterialPageRoute(builder: (_) => const MessagesScreen()));
    }
  }
}
