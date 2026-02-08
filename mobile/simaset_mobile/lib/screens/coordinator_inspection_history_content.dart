import 'package:flutter/material.dart';

import '../services/api.dart';
import '../services/socket_service.dart';
import 'driver_inspection_detail.dart';

class CoordinatorInspectionHistoryContent extends StatefulWidget {
  final bool initialShowAll;
  const CoordinatorInspectionHistoryContent({
    super.key,
    this.initialShowAll = false,
  });

  @override
  State<CoordinatorInspectionHistoryContent> createState() =>
      _CoordinatorInspectionHistoryContentState();
}

class _CoordinatorInspectionHistoryContentState
    extends State<CoordinatorInspectionHistoryContent> {
  bool _loading = false;
  List<dynamic> _inspections = [];
  String? _error;
  String _searchQuery = '';
  late bool _showAll;

  @override
  void initState() {
    super.initState();
    _showAll = widget.initialShowAll;
    ensureApiInitialized();
    _loadInspections();
    _setupSocketListeners();
  }

  @override
  void didUpdateWidget(CoordinatorInspectionHistoryContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialShowAll != widget.initialShowAll) {
      setState(() {
        _showAll = widget.initialShowAll;
      });
    }
  }

  @override
  void dispose() {
    SocketService.off('inspection-updated');
    SocketService.off('new-notification');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('inspection-updated', (data) {
      if (mounted) {
        _loadInspections();
      }
    });

    SocketService.on('new-notification', (notification) {
      if (mounted) {
        final type = notification?['type']?.toString() ?? '';
        if (type == 'inspection_rejected' ||
            type == 'inspection_pending' ||
            type == 'inspection_approved') {
          _loadInspections();
        }
      }
    });
  }

  Future<void> _loadInspections() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/driver/coordinator/inspections/all');
      if (mounted) {
        if (res.data is Map) {
          final data = res.data['data'] ?? res.data;
          setState(() {
            _inspections = data is List ? data : [];
            _loading = false;
          });
        } else if (res.data is List) {
          setState(() {
            _inspections = res.data as List<dynamic>;
            _loading = false;
          });
        } else {
          setState(() {
            _inspections = [];
            _loading = false;
          });
        }
      }
    } catch (e) {
      debugPrint('Error loading inspections: $e');
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  String _getInspectionStatus(Map<String, dynamic> inspection) {
    final status =
        (inspection['inspectionData']?['inspection_status'] ??
                inspection['inspection_status'] ??
                inspection['status'] ??
                '')
            .toString()
            .toLowerCase();
    if (status == 'approved') return 'Approved';
    if (status == 'rejected') return 'Rejected';
    if (status == 'pending') return 'Pending';
    return inspection['inspectionData'] != null
        ? 'Tidak Diketahui'
        : 'Tidak Ada Data';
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

  List<dynamic> get _filteredInspections {
    List<dynamic> filtered = _inspections.where((item) {
      final status = _getInspectionStatus(item as Map<String, dynamic>);
      // Only show approved inspections
      if (status != 'Approved') return false;

      if (_searchQuery.isNotEmpty) {
        final query = _searchQuery.toLowerCase();
        final driverName =
            item['driver']?['name']?.toString().toLowerCase() ?? '';
        final employeeName =
            item['user']?['name']?.toString().toLowerCase() ?? '';
        final mobilInfo =
            '${item['mobil']?['merk'] ?? ''} ${item['mobil']?['no_polisi'] ?? ''}'
                .toLowerCase();
        final purpose = item['purpose']?.toString().toLowerCase() ?? '';
        if (!driverName.contains(query) &&
            !employeeName.contains(query) &&
            !mobilInfo.contains(query) &&
            !purpose.contains(query)) {
          return false;
        }
      }
      return true;
    }).toList();

    return filtered;
  }

  List<dynamic> get _displayedInspections {
    final filtered = _filteredInspections;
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
              hintText: 'Cari inspeksi...',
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
                        onPressed: _loadInspections,
                        child: const Text('Coba Lagi'),
                      ),
                    ],
                  ),
                )
              : RefreshIndicator(
                  onRefresh: _loadInspections,
                  child: _buildList(theme),
                ),
        ),
      ],
    );
  }

  Widget _buildList(ThemeData theme) {
    final displayed = _displayedInspections;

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
                    'Belum ada riwayat inspeksi',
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
        final inspection = displayed[i] as Map<String, dynamic>;
        final tripId =
            inspection['uuid']?.toString() ??
            inspection['tripId']?.toString() ??
            '';
        final userName = inspection['user']?['name']?.toString() ?? '-';
        final driverName = inspection['driver']?['name']?.toString() ?? '-';
        final mobilName = inspection['mobil']?['merk']?.toString() ?? '-';
        final noPolisi = inspection['mobil']?['no_polisi']?.toString() ?? '';
        final displayMobilName = noPolisi.isNotEmpty
            ? '$mobilName ($noPolisi)'
            : mobilName;
        final purpose = inspection['purpose']?.toString() ?? '-';
        final borrowedAt = _formatDate(inspection['borrowed_at_plan']);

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
                    builder: (_) =>
                        DriverInspectionDetailScreen(tripId: tripId),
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
                          color: Colors.green.withValues(alpha: 0.1),
                          border: Border.all(
                            color: Colors.green.withValues(alpha: 0.3),
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Text(
                          'Approved',
                          style: TextStyle(
                            color: Colors.green[700],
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
