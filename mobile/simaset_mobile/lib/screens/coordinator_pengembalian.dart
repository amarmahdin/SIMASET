import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'permintaan_detail.dart';

class CoordinatorPengembalianScreen extends StatefulWidget {
  const CoordinatorPengembalianScreen({super.key});

  @override
  State<CoordinatorPengembalianScreen> createState() =>
      _CoordinatorPengembalianScreenState();
}

class _CoordinatorPengembalianScreenState
    extends State<CoordinatorPengembalianScreen> {
  bool _loading = true;
  List<dynamic> _returnData = [];

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadReturnData();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    SocketService.off('request-updated');
    SocketService.off('return-approved');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('request-updated', (data) {
      if (mounted) {
        _loadReturnData();
      }
    });

    SocketService.on('return-approved', (data) {
      if (mounted) {
        debugPrint(
          '✅ [Coordinator Pengembalian] Return approved, refreshing data...',
        );
        _loadReturnData();
      }
    });
  }

  Future<void> _loadReturnData() async {
    setState(() => _loading = true);
    try {
      debugPrint('🔄 [Coordinator Pengembalian] Loading return data...');
      final res = await dio.get('/permintaan');

      if (!mounted) return;

      if (res.data is List) {
        final allData = res.data as List<dynamic>;
        debugPrint(
          '📦 [Coordinator Pengembalian] Received ${allData.length} items',
        );

        // Filter hanya returned dan late (return_pending dengan is_late_return = true)
        final filtered = allData.where((item) {
          final status = (item['status'] ?? '').toString().toLowerCase();
          return status == 'returned' ||
              (status == 'return_pending' && item['is_late_return'] == true);
        }).toList();

        // Sort by returned_at descending, jika tidak ada maka createdAt descending
        final sorted = List.from(filtered);
        sorted.sort((a, b) {
          final aReturnedAt = a['returned_at']?.toString();
          final bReturnedAt = b['returned_at']?.toString();
          final aCreatedAt = a['createdAt']?.toString() ?? '';
          final bCreatedAt = b['createdAt']?.toString() ?? '';

          // Prioritize returned_at jika ada
          if (aReturnedAt != null && bReturnedAt != null) {
            try {
              final aDt = DateTime.parse(aReturnedAt);
              final bDt = DateTime.parse(bReturnedAt);
              return bDt.compareTo(aDt); // Descending (newest first)
            } catch (_) {
              // Fallback ke createdAt
            }
          }

          // Fallback ke createdAt
          if (aCreatedAt.isEmpty && bCreatedAt.isEmpty) return 0;
          if (aCreatedAt.isEmpty) return 1;
          if (bCreatedAt.isEmpty) return -1;
          try {
            final aDt = DateTime.parse(aCreatedAt);
            final bDt = DateTime.parse(bCreatedAt);
            return bDt.compareTo(aDt); // Descending (newest first)
          } catch (_) {
            return 0;
          }
        });

        debugPrint(
          '📦 [Coordinator Pengembalian] Filtered ${sorted.length} returned/late items',
        );

        if (mounted) {
          setState(() {
            _returnData = sorted;
            _loading = false;
          });
          debugPrint('✅ [Coordinator Pengembalian] Data loaded successfully');
        }
      } else {
        debugPrint('⚠️ [Coordinator Pengembalian] Response is not a list');
        if (mounted) {
          setState(() {
            _returnData = [];
            _loading = false;
          });
        }
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Pengembalian] Error loading return data: $e');
      if (mounted) {
        setState(() {
          _returnData = [];
          _loading = false;
        });
      }
    }
  }

  String _getStatusLabel(String? status, bool? isLate) {
    if (status == null) return 'Unknown';
    final statusLower = status.toLowerCase();
    if (statusLower == 'returned') {
      return 'Returned';
    } else if (statusLower == 'return_pending' && isLate == true) {
      return 'Late';
    }
    return status;
  }

  Color _getStatusColor(String? status, bool? isLate) {
    if (status == null) return Colors.grey;
    final statusLower = status.toLowerCase();
    if (statusLower == 'returned') {
      return Colors.green;
    } else if (statusLower == 'return_pending' && isLate == true) {
      return Colors.red;
    }
    return Colors.grey;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Pengembalian'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _loadReturnData,
              child: _returnData.isEmpty
                  ? ListView(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                      children: [
                        SizedBox(
                          height: MediaQuery.of(context).size.height * 0.5,
                          child: Center(
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.history,
                                  size: 64,
                                  color: Colors.grey[400],
                                ),
                                const SizedBox(height: 16),
                                Text(
                                  'Tidak ada data pengembalian',
                                  style: TextStyle(color: Colors.grey[600]),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                      itemCount: _returnData.length,
                      itemBuilder: (context, index) {
                        final item = _returnData[index] as Map<String, dynamic>;
                        final mobilName =
                            item['mobil']?['nama'] ??
                            item['mobil']?['name'] ??
                            '-';
                        final mobilMerk = item['mobil']?['merk'] ?? '-';
                        final noPolisi = item['mobil']?['no_polisi'] ?? '-';
                        final status = item['status']?.toString() ?? '';
                        final isLate = item['is_late_return'] == true;
                        final statusLabel = _getStatusLabel(status, isLate);
                        final statusColor = _getStatusColor(status, isLate);

                        // Get time from returned_at or borrowed_at_plan or createdAt
                        final createdAt =
                            item['returned_at']?.toString() ??
                            item['borrowed_at_plan']?.toString() ??
                            item['createdAt']?.toString() ??
                            '';
                        String timeStr = '';
                        if (createdAt.isNotEmpty) {
                          try {
                            final dt = DateTime.parse(createdAt);
                            final localDt = dt.toLocal();
                            timeStr =
                                '${localDt.hour.toString().padLeft(2, '0')}:${localDt.minute.toString().padLeft(2, '0')}';
                          } catch (_) {
                            timeStr = '';
                          }
                        }

                        // Get status icon
                        IconData statusIcon;
                        if (status.toLowerCase() == 'returned') {
                          statusIcon = Icons.check_circle_outline;
                        } else if (status.toLowerCase() == 'return_pending' &&
                            isLate == true) {
                          statusIcon = Icons.warning;
                        } else {
                          statusIcon = Icons.receipt_long;
                        }

                        return Card(
                          margin: const EdgeInsets.only(bottom: 10),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: ListTile(
                            leading: CircleAvatar(
                              backgroundColor: statusColor.withValues(
                                alpha: 0.15,
                              ),
                              child: Icon(
                                statusIcon,
                                color: statusColor,
                                size: 20,
                              ),
                            ),
                            title: Text(
                              mobilName.isNotEmpty
                                  ? mobilName
                                  : '$mobilMerk - $noPolisi',
                              style: theme.textTheme.bodyLarge,
                            ),
                            subtitle: Text(
                              'Status: $statusLabel',
                              style: TextStyle(
                                color: statusColor,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            trailing: timeStr.isNotEmpty
                                ? Text(
                                    timeStr,
                                    style: theme.textTheme.labelMedium
                                        ?.copyWith(color: Colors.grey[600]),
                                  )
                                : null,
                            onTap: () {
                              Navigator.of(context).push(
                                MaterialPageRoute(
                                  builder: (_) => PermintaanDetailScreen(
                                    permintaanId:
                                        item['uuid']?.toString() ?? '',
                                  ),
                                ),
                              );
                            },
                          ),
                        );
                      },
                    ),
            ),
    );
  }
}
