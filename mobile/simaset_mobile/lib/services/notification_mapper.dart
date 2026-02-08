import '../services/api.dart';

class NotificationMapper {
  static Future<Map<String, String>> map(
    dynamic data,
    String userRole,
    String fallbackType,
  ) async {
    String type =
        (data is Map ? (data['type'] ?? '').toString().toLowerCase() : '')
            .trim();
    if (type.isEmpty) type = fallbackType;
    String name = _extractName(data);
    final ids = await _extractIds(data);
    final permintaanId = ids['permintaanId'] ?? '';
    final pengajuanId = ids['pengajuanId'] ?? '';
    String title = (data is Map && data['title'] is String)
        ? (data['title'] as String)
        : '';
    String body = (data is Map && data['content'] is String)
        ? (data['content'] as String)
        : '';
    if (title.isEmpty || body.isEmpty) {
      if (_isResubmit(type)) {
        title = 'Pengajuan Peminjaman Mobil Ulang';
        body = '$name telah mengirim ulang pengajuan peminjaman mobil';
      } else if (_isNewRequest(type)) {
        title = 'Pengajuan Peminjaman Mobil Baru';
        body = '$name telah mengirim pengajuan peminjaman mobil';
      } else {
        title = 'Notifikasi Baru';
        body = 'Ada notifikasi baru';
      }
    }
    final role = userRole.toLowerCase();
    final isHRD = role == 'human resource development' ||
        role == 'administrator' ||
        role == 'superadmin';
    String payload;
    if (isHRD) {
      if (permintaanId.isNotEmpty) {
        payload = 'target=permintaan_edit;id=$permintaanId';
      } else if (pengajuanId.isNotEmpty) {
        payload = 'target=pengajuan_detail;id=$pengajuanId';
      } else {
        payload = 'target=pengajuan';
      }
    } else {
      if (pengajuanId.isNotEmpty) {
        payload = 'target=pengajuan_detail;id=$pengajuanId';
      } else if (permintaanId.isNotEmpty) {
        payload = 'target=permintaan_detail;id=$permintaanId';
      } else {
        payload = 'target=pengajuan';
      }
    }
    return {'title': title, 'body': body, 'payload': payload};
  }

  static String _extractName(dynamic data) {
    if (data is! Map) return 'Karyawan';
    final candidates = [
      data['requester'] is Map ? data['requester']['name'] : null,
      data['employee'] is Map ? data['employee']['name'] : null,
      data['user'] is Map ? data['user']['name'] : null,
      data['requester_name'],
      data['employee_name'],
      data['user_name'],
      data['senderName'],
      data['fullName'],
      data['nama'],
      data['nama_karyawan'],
      data['pengajuan'] is Map ? (data['pengajuan']['requester']?['name']) : null,
      data['pengajuan'] is Map ? (data['pengajuan']['employee']?['name']) : null,
      data['pengajuan'] is Map ? (data['pengajuan']['user']?['name']) : null,
      data['name'],
    ];
    for (final c in candidates) {
      if (c is String && c.trim().isNotEmpty) return c.trim();
    }
    return 'Karyawan';
  }

  static Future<Map<String, String>> _extractIds(dynamic data) async {
    String permintaanId = '';
    String pengajuanId = '';
    if (data is Map) {
      final permCandidates = [
        data['permintaan_id'],
        data['request_id'],
        data['uuid'],
        data['id'],
        data['permintaan'] is Map ? data['permintaan']['uuid'] : null,
        data['permintaan'] is Map ? data['permintaan']['id'] : null,
      ];
      final pengCandidates = [
        data['pengajuan_id'],
        data['pengajuan_uuid'],
        data['trip_id'],
        data['pengajuan'] is Map ? data['pengajuan']['uuid'] : null,
        data['pengajuan'] is Map ? data['pengajuan']['id'] : null,
        data['id'],
      ];
      for (final c in permCandidates) {
        if (c is String && c.trim().isNotEmpty) {
          permintaanId = c.trim();
          break;
        }
      }
      for (final c in pengCandidates) {
        if (c is String && c.trim().isNotEmpty) {
          pengajuanId = c.trim();
          break;
        }
      }
    }
    if (permintaanId.isEmpty && pengajuanId.isNotEmpty) {
      try {
        final res = await dio.get('/pengajuan/$pengajuanId');
        if (res.data is Map) {
          final m = res.data as Map<String, dynamic>;
          final pid = m['request_id'] ?? m['permintaan_id'] ?? m['uuid'] ?? m['id'];
          if (pid is String && pid.isNotEmpty) permintaanId = pid;
        }
      } catch (_) {}
    }
    if (pengajuanId.isEmpty && permintaanId.isNotEmpty) {
      try {
        final res = await dio.get('/permintaan/$permintaanId');
        if (res.data is Map) {
          final m = res.data as Map<String, dynamic>;
          final pgid = m['pengajuan_id'] ??
              (m['pengajuan'] is Map ? m['pengajuan']['uuid'] : null) ??
              m['trip_id'] ??
              m['id'];
          if (pgid is String && pgid.isNotEmpty) pengajuanId = pgid;
        }
      } catch (_) {}
    }
    return {'permintaanId': permintaanId, 'pengajuanId': pengajuanId};
  }

  static bool _isResubmit(String type) {
    final t = type.toLowerCase();
    return t.contains('resubmit') ||
        t.contains('resubmitted') ||
        t.contains('reapply') ||
        t.contains('reapplied') ||
        t.contains('pending');
  }

  static bool _isNewRequest(String type) {
    final t = type.toLowerCase();
    return t == 'new_request' ||
        t.contains('new_request') ||
        t.contains('pengajuan_baru') ||
        t.contains('request');
  }
}
