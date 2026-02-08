import 'package:flutter/material.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'coordinator_return_detail.dart';

class CoordinatorReturnHistoryContent extends StatefulWidget {
  final bool initialShowAll;
  const CoordinatorReturnHistoryContent({
    super.key,
    this.initialShowAll = false,
  });

  @override
  State<CoordinatorReturnHistoryContent> createState() =>
      _CoordinatorReturnHistoryContentState();
}

class _CoordinatorReturnHistoryContentState
    extends State<CoordinatorReturnHistoryContent> {
  bool _loading = false;
  List<dynamic> _returns = [];
  String? _error;
  String _searchQuery = '';
  late bool _showAll;

  @override
  void initState() {
    super.initState();
    _showAll = widget.initialShowAll;
    ensureApiInitialized();
    _loadReturns();
    _setupSocketListeners();
  }

  @override
  void didUpdateWidget(CoordinatorReturnHistoryContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialShowAll != widget.initialShowAll) {
      setState(() {
        _showAll = widget.initialShowAll;
      });
    }
  }

  @override
  void dispose() {
    SocketService.off('return-approved');
    SocketService.off('request-updated');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('return-approved', (data) {
      if (mounted) {
        _loadReturns();
      }
    });

    SocketService.on('request-updated', (data) {
      if (mounted) {
        _loadReturns();
      }
    });
  }

  Future<void> _loadReturns() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/permintaan');
      if (mounted) {
        final allData = res.data is List ? res.data as List<dynamic> : [];
        // Filter hanya returned dan late return
        final filtered = allData.where((item) {
          final status = item['status']?.toString().toLowerCase() ?? '';
          final isReturned = status == 'returned';
          final isLate = item['is_late_return'] == true;
          return isReturned || isLate;
        }).toList();
        setState(() {
          _returns = filtered;
          _loading = false;
        });
      }
    } catch (e) {
      debugPrint('Error loading returns: $e');
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  String _getReturnStatus(Map<String, dynamic> item) {
    final status = item['status']?.toString().toLowerCase() ?? '';
    if (status == 'returned') return 'Returned';
    if (item['is_late_return'] == true) return 'Late';
    if (status == 'return_pending') return 'Return Pending';
    return 'Unknown';
  }

  Color _getReturnStatusColor(String status) {
    switch (status.toLowerCase()) {
      case 'returned':
        return Colors.green;
      case 'late':
        return Colors.red;
      case 'return pending':
        return Colors.orange;
      default:
        return Colors.grey;
    }
  }

  String _formatDate(String? dateString) {
    if (dateString == null || dateString.isEmpty) return '-';
    try {
      final date = DateTime.parse(dateString).toLocal();
      // Format: 26 Oktober 2025 08:00
      final day = date.day.toString().padLeft(2, '0');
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

  List<dynamic> get _filteredReturns {
    List<dynamic> filtered = _returns.where((item) {
      if (_searchQuery.isNotEmpty) {
        final query = _searchQuery.toLowerCase();
        final userName = item['user']?['name']?.toString().toLowerCase() ?? '';
        final mobilInfo =
            '${item['mobil']?['merk'] ?? ''} ${item['mobil']?['no_polisi'] ?? ''}'
                .toLowerCase();
        final purpose = item['purpose']?.toString().toLowerCase() ?? '';
        if (!userName.contains(query) &&
            !mobilInfo.contains(query) &&
            !purpose.contains(query)) {
          return false;
        }
      }
      return true;
    }).toList();

    return filtered;
  }

  List<dynamic> get _displayedReturns {
    final filtered = _filteredReturns;
    return _showAll ? filtered : filtered.take(10).toList();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      children: [
        // Search bar
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 12, 16, 8),
          child: TextField(
            decoration: InputDecoration(
              hintText: 'Cari return...',
              prefixIcon: const Icon(Icons.search),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              isDense: true,
            ),
            onChanged: (value) {
              setState(() {
                _searchQuery = value;
              });
            },
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? Center(
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Icon(
                        Icons.error_outline,
                        size: 64,
                        color: Colors.grey[400],
                      ),
                      const SizedBox(height: 16),
                      Text(
                        'Error: $_error',
                        style: theme.textTheme.bodyLarge?.copyWith(
                          color: Colors.grey[600],
                        ),
                      ),
                      const SizedBox(height: 16),
                      ElevatedButton(
                        onPressed: _loadReturns,
                        child: const Text('Coba Lagi'),
                      ),
                    ],
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadReturns,
                  child: _buildList(theme),
                ),
        ),
      ],
    );
  }

  Widget _buildList(ThemeData theme) {
    final displayed = _displayedReturns;

    if (displayed.isEmpty) {
      return ListView(
        children: [
          Padding(
            padding: const EdgeInsets.all(24.0),
            child: Center(
              child: Column(
                children: [
                  Icon(Icons.history, size: 48, color: Colors.grey[400]),
                  const SizedBox(height: 8),
                  Text(
                    'Belum ada riwayat return',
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
      itemCount: displayed.length,
      separatorBuilder: (_, __) => const SizedBox(height: 8),
      itemBuilder: (ctx, i) {
        final returnItem = displayed[i] as Map<String, dynamic>;
        final tripId = returnItem['uuid']?.toString() ?? '';
        final userName = returnItem['user']?['name']?.toString() ?? '-';
        final driverName = returnItem['driver']?['name']?.toString() ?? '-';
        final mobilName = returnItem['mobil']?['merk']?.toString() ?? '-';
        final noPolisi = returnItem['mobil']?['no_polisi']?.toString() ?? '';
        final displayMobilName = noPolisi.isNotEmpty
            ? '$mobilName ($noPolisi)'
            : mobilName;
        final purpose = returnItem['purpose']?.toString() ?? '-';
        final borrowedAt = _formatDate(returnItem['borrowed_at_plan']);
        final status = _getReturnStatus(returnItem);
        final statusColor = _getReturnStatusColor(status);

        return Card(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          elevation: 1.5,
          child: InkWell(
            onTap: () {
              if (tripId.isNotEmpty) {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => CoordinatorReturnDetailScreen(
                      returnData: returnItem,
                      onApprove: () {
                        _loadReturns();
                      },
                    ),
                  ),
                );
              }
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
                              driverName,
                              style: theme.textTheme.bodyMedium,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              displayMobilName,
                              style: theme.textTheme.bodyMedium,
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                            const SizedBox(height: 4),
                            Text(
                              purpose,
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: Colors.grey[600],
                              ),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ],
                        ),
                      ),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        decoration: BoxDecoration(
                          color: statusColor.withValues(alpha: 0.1),
                          border: Border.all(
                            color: statusColor.withValues(alpha: 0.3),
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          status,
                          style: TextStyle(
                            color: statusColor,
                            fontWeight: FontWeight.w600,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Icon(
                        Icons.access_time,
                        size: 14,
                        color: Colors.grey[600],
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          borrowedAt,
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
          ),
        );
      },
    );
  }
}
