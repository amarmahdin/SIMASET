import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter/foundation.dart';
import 'package:permission_handler/permission_handler.dart';
import 'navigation_service.dart';

class LocalNotificationsService {
  static final FlutterLocalNotificationsPlugin _plugin =
      FlutterLocalNotificationsPlugin();
  static int _nextId = 1;
  static final Map<String, DateTime> _recent = {};
  static final Map<String, DateTime> _recentByRequest = {};

  static const AndroidNotificationChannel _androidChannel =
      AndroidNotificationChannel(
        'high_importance_channel',
        'High Importance',
        description: 'Channel untuk notifikasi penting (heads-up + bunyi)',
        importance: Importance.max,
        playSound: true,
      );

  static Future<void> initialize() async {
    const androidInit = AndroidInitializationSettings('@mipmap/ic_launcher');
    const iosInit = DarwinInitializationSettings(
      requestAlertPermission: true,
      requestSoundPermission: true,
      requestBadgePermission: true,
    );
    const initSettings = InitializationSettings(
      android: androidInit,
      iOS: iosInit,
    );
    await _plugin.initialize(
      initSettings,
      onDidReceiveNotificationResponse: (NotificationResponse response) {
        final payload = response.payload;
        if (payload != null && payload.isNotEmpty) {
          NavigationService.handleNotificationPayload(payload);
        }
      },
    );

    try {
      final androidSpecific = _plugin
          .resolvePlatformSpecificImplementation<
            AndroidFlutterLocalNotificationsPlugin
          >();
      await androidSpecific?.createNotificationChannel(_androidChannel);
      if (defaultTargetPlatform == TargetPlatform.android) {
        await Permission.notification.request();
      }
    } catch (e) {
      debugPrint('LocalNotificationsService init error: $e');
    }
  }

  static Future<void> showHeadsUp({
    required String title,
    required String body,
    String? payload,
  }) async {
    final now = DateTime.now();
    // Improved deduplication: use messageId/notificationId from payload if available, otherwise use title+body+payload
    String? messageId;
    String? notificationId;
    if (payload != null && payload.isNotEmpty) {
      final parts = payload.split(';');
      for (final part in parts) {
        if (part.startsWith('messageId=')) {
          messageId = part.substring('messageId='.length);
        } else if (part.startsWith('notificationId=')) {
          notificationId = part.substring('notificationId='.length);
        }
      }
    }
    // Use messageId/notificationId for better deduplication, fallback to title+body+payload
    // CRITICAL: Prioritize messageId untuk messages (seperti reject_feedback), notificationId untuk notifications
    // Ini memastikan hanya 1 heads-up per message/notification, meskipun ada multiple users dengan role yang sama
    // atau FCM dikirim dengan notification field DAN data field
    final key = (messageId != null && messageId.isNotEmpty)
        ? 'msg_$messageId' // Prioritize messageId untuk messages (reject_feedback, otp, dll)
        : (notificationId != null && notificationId.isNotEmpty)
            ? 'notif_$notificationId' // Use notificationId untuk role-based notifications
            : '${title.trim()}|${body.trim()}|${(payload ?? '').trim()}';
    
    debugPrint('🔑 [LocalNotifications] Deduplication key: $key (notificationId: $notificationId, messageId: $messageId)');
    
    final last = _recent[key];
    if (last != null) {
      final diff = now.difference(last).inMilliseconds;
      // Increase window to 60 seconds untuk role-based notifications dan messages yang mungkin dikirim ke multiple users
      // Ini penting untuk mencegah duplikasi ketika ada multiple users login di device yang sama atau berbeda
      // Window 60 detik memastikan bahwa meskipun FCM diterima dengan delay atau dipanggil dari background + foreground handler,
      // tetap hanya 1 heads-up yang muncul
      if (diff < 60000) {
        debugPrint('⏭️ [LocalNotifications] Skipping duplicate heads-up (key: $key, diff: ${diff}ms, window: 60s)');
        return;
      } else {
        debugPrint('✅ [LocalNotifications] Allowing heads-up (key: $key, diff: ${diff}ms > 60s)');
      }
    } else {
      debugPrint('✅ [LocalNotifications] First time showing heads-up (key: $key)');
    }
    _recent[key] = now;
    
    // Cleanup old entries (older than 2 minutes) untuk mencegah memory leak
    _recent.removeWhere((k, v) => now.difference(v).inSeconds > 120);
    const androidDetails = AndroidNotificationDetails(
      'high_importance_channel',
      'High Importance',
      importance: Importance.max,
      priority: Priority.max,
      playSound: true,
      enableVibration: true,
      category: AndroidNotificationCategory.message,
      ticker: 'notification',
    );
    const iosDetails = DarwinNotificationDetails(
      presentAlert: true,
      presentSound: true,
    );
    const notiDetails = NotificationDetails(
      android: androidDetails,
      iOS: iosDetails,
    );
    final id = _nextId++;
    await _plugin.show(id, title, body, notiDetails, payload: payload);
  }

  // Coalescing berbasis pengajuan/permintaan ID untuk menahan duplikasi lintas kanal
  static bool allowRequestHeadsUp(String requestId, {int windowMs = 7000}) {
    if (requestId.isEmpty) return true;
    final now = DateTime.now();
    final last = _recentByRequest[requestId];
    if (last != null) {
      final diff = now.difference(last).inMilliseconds;
      if (diff < windowMs) {
        return false;
      }
    }
    _recentByRequest[requestId] = now;
    return true;
  }
}
