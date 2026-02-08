import 'package:flutter/material.dart';
import '../services/api.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'user_detail.dart';
import 'user_add.dart';
import '../widgets/status_chip.dart';

class UserScreen extends StatefulWidget {
  const UserScreen({super.key});

  @override
  State<UserScreen> createState() => _UserScreenState();
}

class _UserScreenState extends State<UserScreen> {
  bool _loading = true;
  List<dynamic> _users = [];
  List<dynamic> _filtered = [];
  final TextEditingController _searchCtrl = TextEditingController();
  String? _currentUserRole;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _initialize();
  }

  Future<void> _initialize() async {
    await _loadCurrentUserRole();
    _load();
  }

  Future<void> _loadCurrentUserRole() async {
    try {
      final meRes = await dio.get('/me');
      if (meRes.data is Map) {
        final data = meRes.data as Map;
        _currentUserRole = data['role']?.toString() ??
            (data['Role'] is Map
                ? (data['Role'] as Map)['name']?.toString()
                : null) ??
            data['role_name']?.toString() ??
            '';
      }
    } catch (_) {
      // Jika gagal, set ke null (akan filter semua Superadmin untuk safety)
      _currentUserRole = null;
    }
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/users');
      final data = (res.data as List<dynamic>?) ?? [];
      
      // Filter: Hanya Superadmin yang bisa melihat akun Superadmin
      List<dynamic> filteredData = data;
      if (_currentUserRole?.toLowerCase() != 'superadmin') {
        filteredData = data.where((e) {
          final m = e as Map<String, dynamic>;
          final userRole = (m['Role']?['name'] ?? m['role'] ?? '')
              .toString()
              .toLowerCase();
          return userRole != 'superadmin';
        }).toList();
      }
      
      setState(() {
        _users = filteredData;
        _filtered = filteredData;
      });
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gagal memuat pengguna')));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _deleteUser(String userId, String userName) async {
    try {
      final res = await dio.delete('/users/$userId');
      if (!mounted) return;
      if (res.statusCode == 200 || res.statusCode == 204) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Pengguna berhasil dihapus')),
        );
        _load();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal menghapus pengguna')),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal menghapus pengguna')),
        );
      }
    }
  }

  void _onSearchChanged(String q) {
    final query = q.trim().toLowerCase();
    if (query.isEmpty) {
      setState(() {
        _filtered = _users;
      });
      return;
    }
    setState(() {
      _filtered = _users.where((e) {
        final m = e as Map<String, dynamic>;
        final name = (m['name'] ?? '').toString().toLowerCase();
        final role = (m['Role']?['name'] ?? m['role'] ?? '')
            .toString()
            .toLowerCase();
        final nip = (m['nip'] ?? m['NIP'] ?? m['no_induk'] ?? '')
            .toString()
            .toLowerCase();
        return name.contains(query) ||
            role.contains(query) ||
            nip.contains(query);
      }).toList();
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Pengguna'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          await _loadCurrentUserRole();
          await _load();
        },
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : Column(
                children: [
                  // Header section with search and pagination
                  Padding(
                    padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
                    child: Column(
                      children: [
                        // Total count
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              'Total Pengguna',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 10,
                                vertical: 6,
                              ),
                              decoration: BoxDecoration(
                                color: const Color(
                                  0xFF219150,
                                ).withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                '${_filtered.length}',
                                style: const TextStyle(
                                  color: Color(0xFF219150),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        // Search bar
                        TextField(
                          controller: _searchCtrl,
                          onChanged: _onSearchChanged,
                          decoration: InputDecoration(
                            hintText: 'Cari User...',
                            prefixIcon: const Icon(Icons.search),
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: BorderSide(
                                color: Colors.grey.shade300,
                              ),
                            ),
                            contentPadding: const EdgeInsets.symmetric(
                              vertical: 12,
                              horizontal: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  // List content
                  Expanded(
                    child: ListView.separated(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
                      itemCount: _filtered.length,
                      separatorBuilder: (_, __) => const SizedBox(height: 10),
                      itemBuilder: (ctx, i) {
                        final u = _filtered[i] as Map<String, dynamic>;
                        final name = (u['name'] ?? '-') as String;
                        final role =
                            (u['Role']?['name'] ?? u['role'] ?? '-') as String;
                        final status = (u['status'] ?? '-').toString();
                        String avatar = (u['url'] ?? '') as String;
                        if (avatar.isNotEmpty &&
                            !kIsWeb &&
                            Platform.isAndroid) {
                          avatar = avatar.replaceFirst(
                            'http://localhost:',
                            'http://10.0.2.2:',
                          );
                        }

                        final id = (u['uuid'] ?? u['id'] ?? '').toString();
                        return Dismissible(
                          key: Key(id),
                          direction: DismissDirection.endToStart,
                          background: Container(
                            alignment: Alignment.centerRight,
                            padding: const EdgeInsets.only(right: 20),
                            decoration: BoxDecoration(
                              color: Colors.red,
                              borderRadius: BorderRadius.circular(16),
                            ),
                            child: const Icon(
                              Icons.delete,
                              color: Colors.white,
                              size: 28,
                            ),
                          ),
                          confirmDismiss: (direction) async {
                            final confirmed = await showDialog<bool>(
                              context: context,
                              builder: (context) => AlertDialog(
                                title: const Text('Hapus Pengguna'),
                                content: Text(
                                  'Apakah Anda yakin ingin menghapus pengguna "$name"?',
                                ),
                                actions: [
                                  TextButton(
                                    onPressed: () =>
                                        Navigator.of(context).pop(false),
                                    child: const Text('Batal'),
                                  ),
                                  TextButton(
                                    onPressed: () =>
                                        Navigator.of(context).pop(true),
                                    style: TextButton.styleFrom(
                                      foregroundColor: Colors.red,
                                    ),
                                    child: const Text('Hapus'),
                                  ),
                                ],
                              ),
                            );
                            if (confirmed == true) {
                              await _deleteUser(id, name);
                            }
                            return confirmed;
                          },
                          child: Container(
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: const [
                                BoxShadow(
                                  color: Color(0x14000000),
                                  blurRadius: 8,
                                  offset: Offset(0, 2),
                                ),
                              ],
                              border: Border.all(color: Colors.grey.shade100),
                            ),
                            child: ListTile(
                              contentPadding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 8,
                              ),
                              leading: CircleAvatar(
                                radius: 24,
                                backgroundColor: const Color(
                                  0xFF219150,
                                ).withValues(alpha: 0.15),
                                backgroundImage: avatar.isNotEmpty
                                    ? NetworkImage(avatar)
                                    : null,
                                child: avatar.isEmpty
                                    ? const Icon(
                                        Icons.person,
                                        color: Color(0xFF219150),
                                      )
                                    : null,
                              ),
                              title: Text(
                                name,
                                style: theme.textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Icon(
                                        Icons.badge,
                                        size: 16,
                                        color: Colors.grey.shade600,
                                      ),
                                      const SizedBox(width: 4),
                                      Text(
                                        role,
                                        style: theme.textTheme.bodySmall,
                                      ),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  StatusChip(status: status, type: 'user'),
                                ],
                              ),
                              trailing: Icon(
                                Icons.chevron_right,
                                color: Colors.grey.shade600,
                              ),
                              onTap: () {
                                if (id.isEmpty) return;
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) =>
                                        UserDetailScreen(userId: id),
                                  ),
                                );
                              },
                            ),
                          ),
                        );
                      },
                    ),
                  ),
                ],
              ),
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          final created = await Navigator.of(context).push<bool>(
            MaterialPageRoute(builder: (_) => const UserAddScreen()),
          );
          if (created == true) {
            _load();
          }
        },
        backgroundColor: const Color(0xFF219150),
        icon: const Icon(Icons.person_add_alt_1_rounded, color: Colors.white),
        label: const Text('Tambah', style: TextStyle(color: Colors.white)),
      ),
    );
  }
}
