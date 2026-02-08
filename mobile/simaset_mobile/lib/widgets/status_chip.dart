import 'package:flutter/material.dart';

/// Widget untuk menampilkan status chip dengan styling sesuai UI Web
class StatusChip extends StatelessWidget {
  final String status;
  final String type; // 'user', 'mobil', 'permintaan'

  const StatusChip({
    super.key,
    required this.status,
    this.type = 'user',
  });

  @override
  Widget build(BuildContext context) {
    final s = status.toLowerCase().trim();
    final style = _getStatusStyle(s, type);
    
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: style['bg'] as Color,
        border: Border.all(
          color: style['border'] as Color,
          width: 1,
        ),
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        style['label'] as String,
        style: TextStyle(
          color: style['text'] as Color,
          fontSize: 12,
          fontWeight: FontWeight.w600,
        ),
      ),
    );
  }

  static Map<String, dynamic> _getStatusStyle(String s, String type) {
    switch (type) {
      case 'mobil':
        return _getMobilStatusStyle(s);
      case 'permintaan':
        return _getPermintaanStatusStyle(s);
      case 'user':
      default:
        return _getUserStatusStyle(s);
    }
  }

  // Styling untuk status Mobil
  static Map<String, dynamic> _getMobilStatusStyle(String s) {
    switch (s) {
      case 'available':
        return {
          'bg': const Color(0xFFE2FCF3),
          'border': const Color(0xFF8ADFC3),
          'text': const Color(0xFF0EA976),
          'label': 'Available',
        };
      case 'in use':
        return {
          'bg': const Color(0xFFFFEDD5), // bg-orange-100
          'border': const Color(0xFFD97706), // border-orange-800
          'text': const Color(0xFF9A3412), // text-orange-800
          'label': 'In Use',
        };
      case 'maintenance':
        return {
          'bg': const Color(0xFFFEE2E2),
          'border': const Color(0xFFFCA5A5),
          'text': const Color(0xFF991B1B),
          'label': 'Maintenance',
        };
      default:
        return {
          'bg': const Color(0xFFF3F4F6),
          'border': const Color(0xFFD1D5DB),
          'text': const Color(0xFF374151),
          'label': s.isNotEmpty ? s.substring(0, s.length > 1 ? 1 : s.length).toUpperCase() + (s.length > 1 ? s.substring(1) : '') : '-',
        };
    }
  }

  // Styling untuk status User
  static Map<String, dynamic> _getUserStatusStyle(String s) {
    switch (s) {
      case 'active':
      case 'aktif':
      case 'available':
        return {
          'bg': const Color(0xFFE2FCF3),
          'border': const Color(0xFF8ADFC3),
          'text': const Color(0xFF0EA976),
          'label': 'Active',
        };
      case 'on_trip':
      case 'on trip':
        return {
          'bg': const Color(0xFFFFE5E6),
          'border': const Color(0xFFFD8A8A),
          'text': const Color(0xFFFF5656),
          'label': 'On Trip',
        };
      case 'busy':
        return {
          'bg': const Color(0xFFFFF3E6),
          'border': const Color(0xFFFFD6AD),
          'text': const Color(0xFFFF8000),
          'label': 'Busy',
        };
      case 'off_duty':
      case 'off duty':
      case 'inactive':
        return {
          'bg': const Color(0xFFFFE5E6),
          'border': const Color(0xFFFD8A8A),
          'text': const Color(0xFFFF5656),
          'label': 'Inactive',
        };
      default:
        return {
          'bg': const Color(0xFFF3F4F6),
          'border': const Color(0xFFD1D5DB),
          'text': const Color(0xFF374151),
          'label': s.isNotEmpty ? (s.substring(0, 1).toUpperCase() + (s.length > 1 ? s.substring(1) : '')) : '-',
        };
    }
  }

  // Styling untuk status Permintaan
  static Map<String, dynamic> _getPermintaanStatusStyle(String s) {
    switch (s) {
      case 'pending':
        return {
          'bg': const Color(0xFFFFF3E6),
          'border': const Color(0xFFFFD6AD),
          'text': const Color(0xFFFF8000),
          'label': 'Pending',
        };
      case 'approved':
        return {
          'bg': const Color(0xFFE3F2FD),
          'border': const Color(0xFF90CAF9),
          'text': const Color(0xFF1976D2),
          'label': 'Approved',
        };
      case 'borrowed':
        return {
          'bg': const Color(0xFFFFE5E6),
          'border': const Color(0xFFFD8A8A),
          'text': const Color(0xFFFF5656),
          'label': 'Borrowed',
        };
      case 'returned':
        return {
          'bg': const Color(0xFFE2FCF3),
          'border': const Color(0xFF8ADFC3),
          'text': const Color(0xFF0EA976),
          'label': 'Returned',
        };
      case 'return_pending':
        return {
          'bg': const Color(0xFFFFF7D6),
          'border': const Color(0xFFFFDB00),
          'text': const Color(0xFFFF9500),
          'label': 'Return Pending',
        };
      case 'rejected':
        return {
          'bg': const Color(0xFFFFE5E6),
          'border': const Color(0xFFFD8A8A),
          'text': const Color(0xFFFF5656),
          'label': 'Rejected',
        };
      default:
        return {
          'bg': const Color(0xFFF3F4F6),
          'border': const Color(0xFFD1D5DB),
          'text': const Color(0xFF374151),
          'label': s.isNotEmpty ? (s.substring(0, 1).toUpperCase() + (s.length > 1 ? s.substring(1) : '')) : '-',
        };
    }
  }
}

