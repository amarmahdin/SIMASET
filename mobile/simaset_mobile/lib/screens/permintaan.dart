import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'permintaan_detail.dart';
import '../widgets/status_chip.dart';

class PermintaanScreen extends StatefulWidget {
  const PermintaanScreen({super.key});

  @override
  State<PermintaanScreen> createState() => _PermintaanScreenState();
}

class _PermintaanScreenState extends State<PermintaanScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  bool _loading = true;
  bool _refreshing = false;
  String _search = '';
  List<dynamic> _all = [];
  bool _showAll = false;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _tabController = TabController(length: 4, vsync: this);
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
    _tabController.dispose();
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
      final res = await dio.get('/permintaan');
      if (!mounted) return;
      setState(() {
        _all = (res.data is List) ? (res.data as List) : [];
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

  List<dynamic> _filtered(String status) {
    final normalized = _all.where((e) {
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

    // Filter by status
    List<dynamic> filtered;
    if (status == 'all') {
      filtered = normalized;
    } else {
      filtered = normalized
          .where((e) => (e['status'] ?? '').toString().toLowerCase() == status)
          .toList();
    }

    // Sort by createdAt/created_at (terbaru dulu)
    filtered.sort((a, b) {
      final aDate = a['createdAt'] ?? a['created_at'] ?? '';
      final bDate = b['createdAt'] ?? b['created_at'] ?? '';
      if (aDate.toString().isEmpty && bDate.toString().isEmpty) return 0;
      if (aDate.toString().isEmpty) return 1;
      if (bDate.toString().isEmpty) return -1;
      try {
        final aDateTime = DateTime.parse(aDate.toString());
        final bDateTime = DateTime.parse(bDate.toString());
        return bDateTime.compareTo(aDateTime); // Descending (terbaru dulu)
      } catch (_) {
        return 0;
      }
    });

    // Limit to 10 data terbaru jika _showAll = false
    if (!_showAll && filtered.length > 10) {
      return filtered.take(10).toList();
    }

    return filtered;
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Permintaan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            icon: Icon(_showAll ? Icons.unfold_less : Icons.unfold_more),
            tooltip: _showAll ? 'Tampilkan 10 data terbaru' : 'Tampilkan semua',
            onPressed: () {
              setState(() {
                _showAll = !_showAll;
              });
            },
          ),
        ],
        bottom: TabBar(
          controller: _tabController,
          isScrollable: false,
          labelColor: Colors.white,
          unselectedLabelColor: Colors.white70,
          indicatorColor: Colors.white,
          indicatorSize: TabBarIndicatorSize.tab,
          labelStyle: const TextStyle(
            fontWeight: FontWeight.w600,
            fontSize: 13,
          ),
          unselectedLabelStyle: const TextStyle(
            fontWeight: FontWeight.normal,
            fontSize: 13,
          ),
          tabs: const [
            Tab(text: 'Semua'),
            Tab(text: 'Pending'),
            Tab(text: 'Borrowed'),
            Tab(text: 'Returned'),
          ],
        ),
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
                    hintText: 'Cari permintaan...',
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
                    child: TabBarView(
                      controller: _tabController,
                      children: [
                        _ListView(data: _filtered('all')),
                        _ListView(data: _filtered('pending')),
                        _ListView(data: _filtered('borrowed')),
                        _ListView(data: _filtered('returned')),
                      ],
                    ),
                  ),
          ),
        ],
      ),
    );
  }
}

class _ListView extends StatelessWidget {
  final List<dynamic> data;
  const _ListView({required this.data});

  String _formatDate(String? dateString) {
    if (dateString == null || dateString.isEmpty) return '-';
    try {
      final date = DateTime.parse(dateString).toLocal();
      // Format: 30 Oktober 2025 09:00
      final day = date.day.toString(); // Tidak perlu pad untuk hari
      final monthNames = [
        'Januari',
        'Februari',
        'Maret',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Agustus',
        'September',
        'Oktober',
        'November',
        'Desember',
      ];
      final month = monthNames[date.month - 1];
      final year = date.year;
      final hour = date.hour.toString().padLeft(2, '0');
      final minute = date.minute.toString().padLeft(2, '0');
      return '$day $month $year $hour:$minute';
    } catch (_) {
      return dateString;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (data.isEmpty) {
      return ListView(
        physics: const AlwaysScrollableScrollPhysics(),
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
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      itemCount: data.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (ctx, i) {
        final item = data[i] as Map<String, dynamic>;
        final uuid = (item['uuid'] ?? item['id'] ?? '').toString();
        final userName = (item['user']?['name'] ?? item['User']?['name'] ?? '-')
            .toString();
        final driverName = (item['driver']?['name'] ?? 
                           item['Driver']?['name'] ?? 
                           item['driver_name'] ?? 
                           '-').toString();
        final mobilMerk = (item['mobil']?['merk'] ?? item['Mobil']?['merk'] ?? '')
            .toString()
            .toLowerCase();
        final nopol =
            (item['mobil']?['no_polisi'] ?? item['Mobil']?['no_polisi'] ?? '')
                .toString();
        final status = (item['status'] ?? '').toString();
        
        // Format mobil: avanza (b 64478 H)
        String mobilDisplay = '-';
        if (mobilMerk.isNotEmpty && mobilMerk != '-') {
          if (nopol.isNotEmpty && nopol != '-') {
            mobilDisplay = '$mobilMerk ($nopol)';
          } else {
            mobilDisplay = mobilMerk;
          }
        } else if (nopol.isNotEmpty && nopol != '-') {
          mobilDisplay = nopol;
        }
        
        // Tanggal diajukan: createdAt atau created_at
        final createdAt = item['createdAt'] ?? item['created_at'] ?? '';
        final tanggalDiajukan = _formatDate(createdAt.toString());

        return Card(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          elevation: 1.5,
          child: InkWell(
            onTap: () async {
              await Navigator.of(ctx).push(
                MaterialPageRoute(
                  builder: (_) => PermintaanDetailScreen(permintaanId: uuid),
                ),
              );
            },
            borderRadius: BorderRadius.circular(12),
            child: Padding(
              padding: const EdgeInsets.all(16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Nama user (bold)
                            Text(
                              userName,
                              style: theme.textTheme.bodyLarge?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            // Nama driver (kecil)
                            if (driverName.isNotEmpty && driverName != '-')
                              Padding(
                                padding: const EdgeInsets.only(top: 2),
                                child: Text(
                                  driverName,
                                  style: theme.textTheme.bodySmall?.copyWith(
                                    fontSize: 12,
                                    color: Colors.grey[700],
                                  ),
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                            const SizedBox(height: 4),
                            // Nama mobil
                            Text(
                              mobilDisplay,
                              style: theme.textTheme.bodyMedium,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
                            // Tanggal diajukan
                            Row(
                              children: [
                                Icon(Icons.access_time, size: 14, color: Colors.grey[600]),
                                const SizedBox(width: 4),
                                Expanded(
                                  child: Text(
                                    tanggalDiajukan,
                                    style: theme.textTheme.labelSmall?.copyWith(
                                      color: Colors.grey[600],
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ),
                      // Status badge di sebelah kanan
                      StatusChip(status: status, type: 'permintaan'),
                    ],
                  ),
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
