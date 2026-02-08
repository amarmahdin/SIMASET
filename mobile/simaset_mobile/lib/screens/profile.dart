import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../services/fcm_service.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'login.dart';
import '../widgets/status_chip.dart';
import 'dashboard_employee.dart';
import 'dashboard_finance.dart';
import 'dashboard_driver.dart';
import 'dashboard_coordinator.dart';
import 'dashboard.dart';
import '../services/media_compression_service.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  bool _loading = true;
  Map<String, dynamic>? _user;
  bool _hasCompressionToggleAccess = false;
  bool _photoCompressionEnabled = true;
  bool _videoCompressionEnabled = true;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      final me = (res.data as Map<String, dynamic>?);
      bool hasAccess = false;
      try {
        final roleRaw =
            me?['Role']?['name'] ?? me?['jabatan'] ?? me?['role'] ?? '';
        final role = roleRaw.toString().toLowerCase();
        hasAccess =
            role == 'superadmin' ||
            role == 'administrator' ||
            role == 'human resource development' ||
            role == 'hrd';
      } catch (_) {}
      try {
        await MediaCompressionService.syncFromServer();
      } catch (_) {}
      final photoEnabled = MediaCompressionService.getPhotoEnabled();
      final videoEnabled = MediaCompressionService.getVideoEnabled();
      setState(() {
        _user = me;
        _hasCompressionToggleAccess = hasAccess;
        _photoCompressionEnabled = photoEnabled;
        _videoCompressionEnabled = videoEnabled;
      });
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gagal memuat profil')));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _navigateToDashboard() {
    if (!mounted) return;

    // Jika user belum dimuat, fallback ke pop
    if (_user == null) {
      Navigator.of(context).pop();
      return;
    }

    final roleRaw =
        _user!['Role']?['name'] ?? _user!['jabatan'] ?? _user!['role'] ?? '';
    final role = roleRaw.toString().toLowerCase();

    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(
        builder: (_) {
          if (role == 'employee' || role == 'karyawan') {
            return const EmployeeDashboard();
          } else if (role == 'driver' || role == 'pengemudi') {
            return const DriverDashboard();
          } else if (role == 'cars coordinator' || role == 'coordinator') {
            return const CoordinatorDashboard();
          } else if (role == 'finance') {
            return const FinanceDashboard();
          } else if (role?.toLowerCase() == 'superadmin' || role?.toLowerCase() == 'administrator') {
            // Admin bisa akses FinanceDashboard untuk melihat semua sumber dana
            // Atau tetap di Dashboard utama (pilih Dashboard utama untuk fleksibilitas)
            return const Dashboard();
          } else {
            return const Dashboard();
          }
        },
      ),
      (route) => false,
    );
  }

  Future<void> _logout() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Logout'),
        content: const Text('Apakah Anda yakin ingin logout?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Batal'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: TextButton.styleFrom(foregroundColor: Colors.red),
            child: const Text('Logout'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    try {
      await dio.post('/logout');
    } catch (_) {
      // Ignore logout errors
    }

    // Clear cookies (persistent session)
    await clearCookies();

    // Disconnect Socket.IO
    SocketService.disconnect();
    
    // Delete FCM token
    await FCMService.deleteToken();

    if (!mounted) return;

    // Clear navigation stack and navigate to login
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const Login()),
      (route) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (_loading) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Profil'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: _navigateToDashboard,
          ),
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_user == null) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Profil'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: _navigateToDashboard,
          ),
        ),
        body: const Center(child: Text('Gagal memuat data profil')),
      );
    }

    final name = (_user!['name'] ?? '-') as String;
    final email = (_user!['email'] ?? '-') as String;
    final role =
        (_user!['Role']?['name'] ?? _user!['jabatan'] ?? _user!['role'] ?? '-')
            as String;
    final nip =
        (_user!['nip'] ?? _user!['NIP'] ?? _user!['no_induk'] ?? '-') as String;
    final phone =
        (_user!['no_hp'] ?? _user!['phone'] ?? _user!['telp'] ?? '-') as String;
    final statusRaw =
        _user!['status'] ?? _user!['isActive'] ?? _user!['active'];
    String status;
    if (statusRaw == null) {
      status = '-';
    } else if (statusRaw is bool) {
      status = statusRaw ? 'Active' : 'Inactive';
    } else {
      final s = statusRaw.toString().toLowerCase();
      status = (s == 'active' || s == 'aktif') ? 'Active' : 'Inactive';
    }
    final address = (_user!['alamat'] ?? _user!['address'] ?? '-') as String;
    String avatar = (_user!['url'] ?? '') as String;
    if (avatar.isNotEmpty && !kIsWeb && Platform.isAndroid) {
      avatar = avatar.replaceFirst('http://localhost:', 'http://10.0.2.2:');
    }

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Profil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: _navigateToDashboard,
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Avatar Section
              Center(
                child: CircleAvatar(
                  radius: 50,
                  backgroundColor: const Color(
                    0xFF219150,
                  ).withValues(alpha: 0.15),
                  backgroundImage: avatar.isNotEmpty
                      ? NetworkImage(avatar)
                      : null,
                  child: avatar.isEmpty
                      ? const Icon(
                          Icons.person,
                          size: 50,
                          color: Color(0xFF219150),
                        )
                      : null,
                ),
              ),
              const SizedBox(height: 16),

              // Name
              Center(
                child: Text(
                  name,
                  style: theme.textTheme.headlineSmall?.copyWith(
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const SizedBox(height: 6),

              // Role Badge
              Center(
                child: Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: const Color(0xFF219150).withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    role,
                    style: const TextStyle(
                      color: Color(0xFF219150),
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ),

              const SizedBox(height: 24),

              // Informasi Pribadi Card
              Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Informasi Pribadi',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      _InfoRow(
                        icon: Icons.confirmation_number_outlined,
                        label: 'NIK',
                        value: nip,
                      ),
                      _InfoRow(
                        icon: Icons.person_outline,
                        label: 'Nama',
                        value: name,
                      ),
                      _InfoRow(
                        icon: Icons.phone_outlined,
                        label: 'No HP',
                        value: phone,
                      ),
                      _InfoRow(
                        icon: Icons.home_outlined,
                        label: 'Alamat',
                        value: address,
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 12),

              // Informasi Pekerjaan Card
              Card(
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Informasi Pekerjaan',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(
                              Icons.verified_user_outlined,
                              color: const Color(0xFF219150),
                            ),
                            const SizedBox(width: 12),
                            SizedBox(
                              width: 110,
                              child: Text(
                                'Status',
                                style: theme.textTheme.bodyMedium?.copyWith(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Align(
                                alignment: Alignment.centerRight,
                                child: StatusChip(
                                  status: statusRaw?.toString() ?? status,
                                  type: 'user',
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                      _InfoRow(
                        icon: Icons.badge_outlined,
                        label: 'Jabatan',
                        value: role,
                      ),
                      _InfoRow(
                        icon: Icons.email_outlined,
                        label: 'Email',
                        value: email,
                      ),
                    ],
                  ),
                ),
              ),

              const SizedBox(height: 12),

              if (_hasCompressionToggleAccess)
                Card(
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Pengaturan',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(height: 8),
                        SwitchListTile(
                          contentPadding: EdgeInsets.zero,
                          title: const Text('Kompresi Foto saat Upload'),
                          subtitle: const Text(
                            'Mengurangi ukuran gambar sebelum dikirim',
                          ),
                          value: _photoCompressionEnabled,
                          activeThumbColor: const Color(0xFF219150),
                          onChanged: (v) async {
                            final messenger = ScaffoldMessenger.of(context);
                            setState(() => _photoCompressionEnabled = v);
                            MediaCompressionService.setPhotoEnabled(v);
                            try {
                              await dio.put(
                                '/compression-settings',
                                data: {
                                  'compress_photo': v,
                                  'compress_video': _videoCompressionEnabled,
                                },
                              );
                            } catch (_) {}
                            if (!mounted) return;
                            messenger.showSnackBar(
                              SnackBar(
                                content: Text(
                                  v
                                      ? 'Kompresi foto diaktifkan'
                                      : 'Kompresi foto dimatikan',
                                ),
                                duration: const Duration(seconds: 2),
                              ),
                            );
                          },
                        ),
                        const SizedBox(height: 6),
                        SwitchListTile(
                          contentPadding: EdgeInsets.zero,
                          title: const Text('Kompresi Video saat Upload'),
                          subtitle: const Text(
                            'Mengurangi ukuran video sebelum dikirim',
                          ),
                          value: _videoCompressionEnabled,
                          activeThumbColor: const Color(0xFF219150),
                          onChanged: (v) async {
                            final messenger = ScaffoldMessenger.of(context);
                            setState(() => _videoCompressionEnabled = v);
                            MediaCompressionService.setVideoEnabled(v);
                            try {
                              await dio.put(
                                '/compression-settings',
                                data: {
                                  'compress_photo': _photoCompressionEnabled,
                                  'compress_video': v,
                                },
                              );
                            } catch (_) {}
                            if (!mounted) return;
                            messenger.showSnackBar(
                              SnackBar(
                                content: Text(
                                  v
                                      ? 'Kompresi video diaktifkan'
                                      : 'Kompresi video dimatikan',
                                ),
                                duration: const Duration(seconds: 2),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ),

              const SizedBox(height: 24),

              // Logout Button
              SizedBox(
                height: 50,
                child: ElevatedButton.icon(
                  onPressed: _logout,
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.red,
                    foregroundColor: Colors.white,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                    elevation: 2,
                  ),
                  icon: const Icon(Icons.logout_rounded),
                  label: const Text(
                    'Logout',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  ),
                ),
              ),

              const SizedBox(height: 16),
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  const _InfoRow({
    required this.icon,
    required this.label,
    required this.value,
  });

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const double labelWidth = 110;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: const Color(0xFF219150)),
          const SizedBox(width: 12),
          SizedBox(
            width: labelWidth,
            child: Text(
              label,
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: theme.textTheme.bodyMedium,
            ),
          ),
        ],
      ),
    );
  }
}
