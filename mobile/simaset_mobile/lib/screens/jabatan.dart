import 'package:flutter/material.dart';
import '../services/api.dart';
import 'jabatan_detail.dart';
import 'jabatan_add.dart';

class JabatanScreen extends StatefulWidget {
  const JabatanScreen({super.key});

  @override
  State<JabatanScreen> createState() => _JabatanScreenState();
}

class _JabatanScreenState extends State<JabatanScreen> {
  bool _loading = true;
  List<dynamic> _jabatan = [];
  List<dynamic> _filtered = [];
  final TextEditingController _searchCtrl = TextEditingController();

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/roles');
      final data = (res.data as List<dynamic>?) ?? [];
      // Urutkan sesuai permintaan
      const order = [
        'Superadmin',
        'Administrator',
        'Human Resource Development',
        'Finance',
        'Cars Coordinator',
        'Driver',
        'Employee',
      ];
      data.sort((a, b) {
        final an = (a as Map<String, dynamic>)['name']?.toString() ?? '';
        final bn = (b as Map<String, dynamic>)['name']?.toString() ?? '';
        final ai = order.indexOf(an);
        final bi = order.indexOf(bn);
        return (ai == -1 ? 999 : ai).compareTo(bi == -1 ? 999 : bi);
      });
      setState(() {
        _jabatan = data;
        _filtered = data;
      });
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat data jabatan')),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _deleteJabatan(String jabatanId, String jabatanName) async {
    try {
      final res = await dio.delete('/roles/$jabatanId');
      if (!mounted) return;
      if (res.statusCode == 200 || res.statusCode == 204) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Jabatan berhasil dihapus')),
        );
        _load();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal menghapus jabatan')),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal menghapus jabatan')),
        );
      }
    }
  }

  void _onSearchChanged(String q) {
    final query = q.trim().toLowerCase();
    if (query.isEmpty) {
      setState(() {
        _filtered = _jabatan;
      });
      return;
    }
    setState(() {
      _filtered = _jabatan.where((e) {
        final m = e as Map<String, dynamic>;
        final name = (m['name'] ?? '').toString().toLowerCase();
        final description = (m['description'] ?? '').toString().toLowerCase();
        return name.contains(query) || description.contains(query);
      }).toList();
    });
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Jabatan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: RefreshIndicator(
        onRefresh: _load,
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
                              'Total Jabatan',
                              style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                              decoration: BoxDecoration(
                                color: const Color(0xFF219150).withValues(alpha: 0.12),
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text('${_filtered.length}',
                                  style: const TextStyle(color: Color(0xFF219150), fontWeight: FontWeight.w600)),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        // Search bar
                        TextField(
                          controller: _searchCtrl,
                          onChanged: _onSearchChanged,
                          decoration: InputDecoration(
                            hintText: 'Cari Jabatan...',
                            prefixIcon: const Icon(Icons.search),
                            filled: true,
                            fillColor: Colors.white,
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                              borderSide: BorderSide(color: Colors.grey.shade300),
                            ),
                            contentPadding: const EdgeInsets.symmetric(vertical: 12, horizontal: 12),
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
                        final jabatan = _filtered[i] as Map<String, dynamic>;
                        final name = (jabatan['name'] ?? '-') as String;
                        final description = (jabatan['description'] ?? '') as String;
                        final uc = jabatan['userCount'] ?? 0;
                        final userCount = uc is num ? uc.toInt() : int.tryParse(uc.toString()) ?? 0;

                        final id = (jabatan['uuid'] ?? jabatan['id'] ?? '').toString();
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
                            child: const Icon(Icons.delete, color: Colors.white, size: 28),
                          ),
                          confirmDismiss: (direction) async {
                            final confirmed = await showDialog<bool>(
                              context: context,
                              builder: (context) => AlertDialog(
                                title: const Text('Hapus Jabatan'),
                                content: Text('Apakah Anda yakin ingin menghapus jabatan "$name"?'),
                                actions: [
                                  TextButton(
                                    onPressed: () => Navigator.of(context).pop(false),
                                    child: const Text('Batal'),
                                  ),
                                  TextButton(
                                    onPressed: () => Navigator.of(context).pop(true),
                                    style: TextButton.styleFrom(foregroundColor: Colors.red),
                                    child: const Text('Hapus'),
                                  ),
                                ],
                              ),
                            );
                            if (confirmed == true) {
                              await _deleteJabatan(id, name);
                            }
                            return confirmed;
                          },
                          child: Container(
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              boxShadow: const [
                                BoxShadow(color: Color(0x14000000), blurRadius: 8, offset: Offset(0, 2)),
                              ],
                              border: Border.all(color: Colors.grey.shade100),
                            ),
                            child: ListTile(
                              contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
                              leading: CircleAvatar(
                                radius: 24,
                                backgroundColor: const Color(0xFF219150).withValues(alpha: 0.15),
                                child: const Icon(Icons.badge_rounded, color: Color(0xFF219150), size: 28),
                              ),
                              title: Text(
                                name,
                                style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w600),
                              ),
                              subtitle: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (description.isNotEmpty) ...[
                                    const SizedBox(height: 4),
                                    Text(
                                      description,
                                      style: theme.textTheme.bodySmall?.copyWith(
                                        color: Colors.grey.shade700,
                                      ),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ],
                                  const SizedBox(height: 4),
                                  Row(
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFF219150).withValues(alpha: 0.12),
                                          borderRadius: BorderRadius.circular(12),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(Icons.people, size: 14, color: Colors.grey.shade700),
                                            const SizedBox(width: 4),
                                            Text(
                                              '$userCount Pengguna',
                                              style: theme.textTheme.bodySmall?.copyWith(
                                                color: const Color(0xFF219150),
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                              trailing: Icon(Icons.chevron_right, color: Colors.grey.shade600),
                              onTap: () {
                                if (id.isEmpty) return;
                                Navigator.of(context).push(
                                  MaterialPageRoute(
                                    builder: (_) => JabatanDetailScreen(jabatanId: id),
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
            MaterialPageRoute(builder: (_) => const JabatanAddScreen()),
          );
          if (created == true) {
            _load();
          }
        },
        backgroundColor: const Color(0xFF219150),
        icon: const Icon(Icons.add_rounded, color: Colors.white),
        label: const Text('Tambah', style: TextStyle(color: Colors.white)),
      ),
    );
  }
}
