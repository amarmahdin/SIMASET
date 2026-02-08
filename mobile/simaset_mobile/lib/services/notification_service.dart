import 'api.dart';

class NotificationService {
  static Future<Map<String, dynamic>> getNotificationsCount() async {
    try {
      final res = await dio.get('/notifications/all');
      
      int unreadCount = 0;
      if (res.data is Map && res.data['notifications'] is List) {
        final notifications = res.data['notifications'] as List<dynamic>;
        unreadCount = notifications.where((n) {
          final notif = n as Map<String, dynamic>;
          return notif['is_read'] != true;
        }).length;
      } else if (res.data is List) {
        final notifications = res.data as List<dynamic>;
        unreadCount = notifications.where((n) {
          final notif = n as Map<String, dynamic>;
          return notif['is_read'] != true;
        }).length;
      }
      
      return {
        'success': true,
        'unreadCount': unreadCount,
      };
    } catch (e) {
      return {
        'success': false,
        'unreadCount': 0,
        'error': e.toString(),
      };
    }
  }

  static Future<bool> markAsRead(String notificationId) async {
    try {
      await dio.patch('/notifications/$notificationId/read');
      return true;
    } catch (_) {
      return false;
    }
  }
}

