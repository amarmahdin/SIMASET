import 'package:flutter/material.dart';
import '../services/api.dart';
import 'permintaan_detail.dart';
import '../widgets/status_chip.dart';

class DriverHistoryScreen extends StatefulWidget {
  const DriverHistoryScreen({super.key});

  @override
  State<DriverHistoryScreen> createState() => _DriverHistoryScreenState();
}

class _DriverHistoryScreenState extends State<DriverHistoryScreen> {
  bool _loading = true;
  bool _refreshing = false;
  String _search = '';
  List<dynamic> _historyTrips = [];
  String? _userId;
  bool _showAll = false;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadUserData();
    _loadHistory();
  }

  @override
  void dispose() {
    super.dispose();
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (mounted) {
        setState(() {
          _userId = res.data['uuid']?.toString();
        });
        _loadHistory();
      }
    } catch (_) {
      // Ignore
    }
  }

  Future<void> _loadHistory() async {
    if (_userId == null) return;

    setState(() => _loading = true);
    try {
      debugPrint('🔄 [Driver History] Loading history for: $_userId');
      final res = await dio.get('/driver/history/$_userId');
      if (!mounted) return;

      if (res.statusCode == 200) {
        setState(() {
          _historyTrips = res.data is List ? res.data as List<dynamic> : [];
          debugPrint('✅ [Driver History] Loaded ${_historyTrips.length} trips');
        });
      }
    } catch (e) {
      debugPrint('❌ [Driver History] Error loading history: $e');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _refresh() async {
    if (_refreshing) return;
    setState(() => _refreshing = true);
    try {
      await _loadHistory();
    } finally {
      if (mounted) setState(() => _refreshing = false);
    }
  }

  List<dynamic> _filtered() {
    final filtered = _historyTrips.where((e) {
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
    
    return _showAll ? filtered : filtered.take(10).toList();
  }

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

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Riwayat Perjalanan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            icon: Icon(_showAll ? Icons.unfold_less : Icons.unfold_more),
            tooltip: _showAll ? 'Tampilkan 10 data' : 'Tampilkan semua',
            onPressed: () {
              setState(() {
                _showAll = !_showAll;
              });
            },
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
                    hintText: 'Cari riwayat perjalanan...',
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
                    child: _ListView(
                      data: _filtered(),
                      theme: theme,
                      formatDate: _formatDate,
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
  final ThemeData theme;
  final String Function(String?) formatDate;
  const _ListView({
    required this.data,
    required this.theme,
    required this.formatDate,
  });

  @override
  Widget build(BuildContext context) {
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
        final tanggalDiajukan = formatDate(createdAt.toString());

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
                            Text(
                              userName,
                              style: theme.textTheme.bodyLarge?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              mobilDisplay,
                              style: theme.textTheme.bodyMedium,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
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
