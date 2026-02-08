import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'pengajuan_detail.dart';
import 'pengajuan_add.dart';
import '../widgets/status_chip.dart';
import 'dashboard_employee.dart';
import 'dashboard.dart';

class PengajuanScreen extends StatefulWidget {
  const PengajuanScreen({super.key});

  @override
  State<PengajuanScreen> createState() => _PengajuanScreenState();
}

class _PengajuanScreenState extends State<PengajuanScreen> {
  bool _loading = true;
  bool _refreshing = false;
  String _search = '';
  List<dynamic> _all = [];

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _fetchAll();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    SocketService.off('new-request');
    SocketService.off('request-updated');
    SocketService.off('request-approved');
    SocketService.off('request-rejected');
    SocketService.off('return-approved');
    super.dispose();
  }

  void _setupSocketListeners() {
    // Listen to new requests - auto-refresh
    SocketService.on('new-request', (data) {
      if (mounted) {
        _fetchAll();
      }
    });

    // Listen to request updates
    SocketService.on('request-updated', (data) {
      if (mounted) {
        _fetchAll();
      }
    });

    // Listen to approval/rejection
    SocketService.on('request-approved', (data) {
      if (mounted) {
        _fetchAll();
      }
    });

    SocketService.on('request-rejected', (data) {
      if (mounted) {
        _fetchAll();
      }
    });

    // Listen to return approval
    SocketService.on('return-approved', (data) {
      if (mounted) {
        _fetchAll();
      }
    });
  }

  Future<void> _fetchAll() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/pengajuan');
      if (!mounted) return;
      // Filter: hanya tampilkan status returned
      final allData = (res.data is List) ? (res.data as List) : [];
      setState(() {
        _all = allData.where((e) {
          final status = (e['status'] ?? '').toString().toLowerCase();
          return status == 'returned';
        }).toList();
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _all = []);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    try {
      await _fetchAll();
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  List<dynamic> _filtered() {
    // Filter berdasarkan search query (data sudah di-filter hanya returned di _fetchAll)
    return _all.where((e) {
      final userName = (e['user']?['name'] ?? e['User']?['name'] ?? '')
          .toString()
          .toLowerCase();
      final nopol = (e['mobil']?['no_polisi'] ?? e['Mobil']?['no_polisi'] ?? '')
          .toString()
          .toLowerCase();
      final purpose = (e['purpose'] ?? '').toString().toLowerCase();
      final q = _search.toLowerCase();
      return userName.contains(q) || nopol.contains(q) || purpose.contains(q);
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Riwayat Pengajuan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: _navigateBackByRole,
        ),
        actions: [
          IconButton(
            icon: const Icon(Icons.add),
            tooltip: 'Tambah Pengajuan',
            onPressed: () => Navigator.of(context)
                .push(
                  MaterialPageRoute(builder: (_) => const PengajuanAddScreen()),
                )
                .then((_) => _fetchAll()),
          ),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
            child: Column(
              children: [
                // Search bar
                TextField(
                  decoration: InputDecoration(
                    hintText: 'Cari pengajuan...',
                    prefixIcon: const Icon(Icons.search),
                    border: OutlineInputBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                    isDense: true,
                  ),
                  onChanged: (v) => setState(() => _search = v),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : RefreshIndicator(
                    onRefresh: _refresh,
                    child: _ListView(data: _filtered()),
                  ),
          ),
        ],
      ),
    );
  }
}

extension on _PengajuanScreenState {
  Future<void> _navigateBackByRole() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      String roleRaw = '';
      if (res.data is Map) {
        final me = res.data as Map<String, dynamic>;
        roleRaw = (me['Role']?['name'] ?? me['jabatan'] ?? me['role'] ?? '')
            .toString();
      }
      final role = roleRaw.toLowerCase();
      if (!mounted) return;
      if (role == 'employee' || role == 'karyawan') {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
          (route) => false,
        );
      } else {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const Dashboard()),
          (route) => false,
        );
      }
    } catch (_) {
      if (!mounted) return;
      Navigator.of(context).pop();
    }
  }
}

class _ListView extends StatelessWidget {
  final List<dynamic> data;
  const _ListView({required this.data});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (data.isEmpty) {
      return ListView(
        children: [
          Padding(
            padding: const EdgeInsets.all(24.0),
            child: Center(
              child: Column(
                children: [
                  Icon(
                    Icons.receipt_long_outlined,
                    size: 48,
                    color: Colors.grey[400],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Tidak ada data',
                    style: theme.textTheme.bodyMedium?.copyWith(
                      color: Colors.grey[600],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ],
      );
    }

    return ListView.separated(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      itemCount: data.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (ctx, i) {
        final item = data[i] as Map<String, dynamic>;
        final uuid = (item['uuid'] ?? item['id'] ?? '').toString();
        final userName = (item['user']?['name'] ?? item['User']?['name'] ?? '-')
            .toString();
        final nopol =
            (item['mobil']?['no_polisi'] ?? item['Mobil']?['no_polisi'] ?? '-')
                .toString();
        final purpose = (item['purpose'] ?? '').toString();
        final status = (item['status'] ?? '').toString();

        String waktu = '';
        final borrowedAtPlan = (item['borrowed_at_plan'] ?? '').toString();
        final returnedAtPlan = (item['returned_at_plan'] ?? '').toString();
        try {
          if (borrowedAtPlan.isNotEmpty) {
            final b = DateTime.parse(borrowedAtPlan);
            waktu =
                '${b.day}/${b.month}/${b.year} ${b.hour.toString().padLeft(2, '0')}:${b.minute.toString().padLeft(2, '0')}';
          }
          if (returnedAtPlan.isNotEmpty) {
            final r = DateTime.parse(returnedAtPlan);
            final rs =
                '${r.day}/${r.month}/${r.year} ${r.hour.toString().padLeft(2, '0')}:${r.minute.toString().padLeft(2, '0')}';
            waktu = waktu.isEmpty ? rs : '$waktu  •  $rs';
          }
        } catch (_) {}

        return Card(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 12,
              vertical: 8,
            ),
            leading: CircleAvatar(
              radius: 20,
              backgroundColor: const Color(0xFF219150).withValues(alpha: 0.12),
              child: const Icon(
                Icons.receipt_long_rounded,
                color: Color(0xFF219150),
              ),
            ),
            title: Text(
              '$userName • $nopol',
              style: theme.textTheme.bodyMedium?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (purpose.isNotEmpty)
                  Text(
                    purpose,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.bodySmall,
                  ),
                if (waktu.isNotEmpty)
                  Text(
                    waktu,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: Colors.grey[600],
                    ),
                  ),
              ],
            ),
            trailing: StatusChip(status: status, type: 'permintaan'),
            onTap: () async {
              await Navigator.of(ctx).push(
                MaterialPageRoute(
                  builder: (_) => PengajuanDetailScreen(pengajuanId: uuid),
                ),
              );
            },
          ),
        );
      },
    );
  }
}
