import 'api.dart';
import 'package:flutter/foundation.dart';

class MessageService {
  static Future<Map<String, int>> getMessagesCount() async {
    try {
      final response = await dio.get('/messages/all');
      if (response.statusCode == 200) {
        final List<dynamic> messages = response.data['messages'] ?? [];
        int unread = 0;
        for (final m in messages) {
          final mm = m as Map<String, dynamic>;
          if (mm['is_read'] != true) unread++;
        }
        return {'totalCount': messages.length, 'unreadCount': unread};
      }
      return {'totalCount': 0, 'unreadCount': 0};
    } catch (e) {
      debugPrint('Error fetching message count: $e');
      return {'totalCount': 0, 'unreadCount': 0};
    }
  }

  static Future<void> markAsRead(String messageId) async {
    try {
      await dio.patch('/messages/$messageId/read');
    } catch (e) {
      debugPrint('Error marking message as read: $e');
    }
  }

  static Future<List<dynamic>> getAllMessages() async {
    try {
      final response = await dio.get('/messages/all');
      if (response.statusCode == 200) {
        return response.data['messages'] ?? [];
      }
      return [];
    } catch (e) {
      debugPrint('Error fetching all messages: $e');
      return [];
    }
  }
}
