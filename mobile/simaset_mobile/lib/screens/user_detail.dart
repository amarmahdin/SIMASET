import 'package:flutter/material.dart';
import '../services/api.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'user_edit.dart';
import '../widgets/status_chip.dart';

class UserDetailScreen extends StatefulWidget {
  final String userId;
  const UserDetailScreen({super.key, required this.userId});

  @override
  State<UserDetailScreen> createState() => _UserDetailScreenState();
}

class _UserDetailScreenState extends State<UserDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _user;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/users/${widget.userId}');
      if (!mounted) return;
      setState(() => _user = (res.data as Map<String, dynamic>?));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat detail pengguna')),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final name = (_user?['name'] ?? '-') as String;
    final email = (_user?['email'] ?? '-') as String;
    final role = (_user?['Role']?['name'] ?? _user?['jabatan'] ?? _user?['role'] ?? '-') as String;
    final nip = (_user?['nip'] ?? _user?['NIP'] ?? _user?['no_induk'] ?? '-') as String; 
    final phone = (_user?['no_hp'] ?? _user?['phone'] ?? _user?['telp'] ?? '-') as String;
    final statusRaw = _user?['status'] ?? _user?['isActive'] ?? _user?['active'];
    String status;
    if (statusRaw == null) {
      status = '-';
    } else if (statusRaw is bool) {
      status = statusRaw ? 'Active' : 'Inactive';
    } else {
      final s = statusRaw.toString().toLowerCase();
      status = (s == 'active' || s == 'aktif') ? 'Active' : 'Inactive';
    }
    final address = (_user?['alamat'] ?? _user?['address'] ?? '-') as String;
    String avatar = (_user?['url'] ?? '') as String;
    if (avatar.isNotEmpty && !kIsWeb && Platform.isAndroid) {
      avatar = avatar.replaceFirst('http://localhost:', 'http://10.0.2.2:');
    }

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Pengguna'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: () async {
              final updated = await Navigator.of(context).push<bool>(
                MaterialPageRoute(builder: (_) => UserEditScreen(userId: widget.userId)),
              );
              if (updated == true && mounted) _load();
            },
            icon: const Icon(Icons.edit_rounded),
          )
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: SingleChildScrollView(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Center(
                    child: CircleAvatar(
                      radius: 44,
                      backgroundColor: const Color(0xFF219150).withValues(alpha: 0.15),
                      backgroundImage: avatar.isNotEmpty ? NetworkImage(avatar) : null,
                      child: avatar.isEmpty
                          ? const Icon(Icons.person, size: 44, color: Color(0xFF219150))
                          : null,
                    ),
                  ),
                  const SizedBox(height: 16),
                  Center(
                    child: Text(
                      name,
                      style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Center(
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                      decoration: BoxDecoration(
                        color: const Color(0xFF219150).withValues(alpha: 0.12),
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(role, style: const TextStyle(color: Color(0xFF219150))),
                    ),
                  ),
                  const SizedBox(height: 16),
                  // Seksi Informasi Pribadi
                  Card(
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Informasi Pribadi', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                          const SizedBox(height: 12),
                          _InfoRow(icon: Icons.confirmation_number_outlined, label: 'NIK', value: nip),
                          _InfoRow(icon: Icons.person_outline, label: 'Nama', value: name),
                          _InfoRow(icon: Icons.phone_outlined, label: 'No HP', value: phone),
                          _InfoRow(icon: Icons.home_outlined, label: 'Alamat', value: address),  
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  // Seksi Informasi Pekerjaan
                  Card(
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                    child: Padding(
                      padding: const EdgeInsets.all(16.0),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text('Informasi Pekerjaan', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                          const SizedBox(height: 12),
                          Padding(
                            padding: const EdgeInsets.symmetric(vertical: 6),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.verified_user_outlined, color: const Color(0xFF219150)),
                                const SizedBox(width: 12),
                                SizedBox(
                                  width: 110,
                                  child: Text('Status', style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Align(
                                    alignment: Alignment.centerRight,
                                    child: StatusChip(status: statusRaw?.toString() ?? status, type: 'user'),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          _InfoRow(icon: Icons.badge_outlined, label: 'Jabatan', value: role),
                          _InfoRow(icon: Icons.email_outlined, label: 'Email', value: email),
                        ],
                      ),
                    ),
                  ),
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
  const _InfoRow({required this.icon, required this.label, required this.value});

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
            child: Text(label, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(value, textAlign: TextAlign.right, style: theme.textTheme.bodyMedium),
          ),
        ],
      ),
    );
  }
}



