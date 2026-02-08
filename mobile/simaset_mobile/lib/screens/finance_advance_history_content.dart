import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'finance_advance_detail.dart';

class FinanceAdvanceHistoryContent extends StatefulWidget {
  final Function(bool)? onShowAllChanged;
  final bool initialShowAll;
  const FinanceAdvanceHistoryContent({
    super.key,
    this.onShowAllChanged,
    this.initialShowAll = false,
  });

  @override
  State<FinanceAdvanceHistoryContent> createState() =>
      _FinanceAdvanceHistoryContentState();
}

class _FinanceAdvanceHistoryContentState
    extends State<FinanceAdvanceHistoryContent> {
  bool _loading = false;
  List<dynamic> _advances = [];
  String? _error;
  late bool _showAll;

  void setShowAll(bool value) {
    if (mounted) {
      setState(() {
        _showAll = value;
      });
      widget.onShowAllChanged?.call(value);
    }
  }

  String _fmtDateLong(DateTime d) {
    const months = [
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
    return '${d.day} ${months[d.month - 1]} ${d.year}';
  }

  @override
  void initState() {
    super.initState();
    _showAll = widget.initialShowAll;
    ensureApiInitialized();
    _setupSocketListeners();
    _loadAdvances();
  }

  @override
  void didUpdateWidget(FinanceAdvanceHistoryContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialShowAll != widget.initialShowAll) {
      setState(() {
        _showAll = widget.initialShowAll;
      });
    }
  }

  @override
  void dispose() {
    SocketService.off('advance-updated');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('advance-updated', (data) {
      if (mounted) {
        _loadAdvances();
      }
    });
  }

  Future<void> _loadAdvances() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/finance/advances');
      List<dynamic> items = [];
      if (res.data is Map) {
        items = res.data['data'] ?? [];
      } else if (res.data is List) {
        items = res.data as List<dynamic>;
      }
      // Hanya ambil yang status approved
      final approvedOnly = items.where((a) {
        final s = (a['status'] ?? '').toString().toLowerCase();
        return s == 'approved';
      }).toList();
      setState(() {
        _advances = approvedOnly;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
        _advances = [];
      });
    }
  }

  String _getStatusLabel(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return 'Pending';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      default:
        return status ?? '-';
    }
  }

  Color _getStatusColor(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return Colors.orange;
      case 'approved':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  IconData _getStatusIcon(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return Icons.access_time;
      case 'approved':
        return Icons.check_circle_outline;
      case 'rejected':
        return Icons.cancel_outlined;
      default:
        return Icons.receipt_long;
    }
  }

  List<dynamic> get _filteredAdvances {
    // Hanya menampilkan status approved (sudah di-filter di _loadAdvances)
    return _advances;
  }

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      children: [
        // Filter and show all buttons
        // Content
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? Center(child: Text(_error!))
              : RefreshIndicator(
                  onRefresh: _loadAdvances,
                  child: _buildList(theme),
                ),
        ),
      ],
    );
  }

  Widget _buildList(ThemeData theme) {
    if (_filteredAdvances.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.history, size: 64, color: Colors.grey[400]),
            const SizedBox(height: 16),
            Text(
              'Belum ada riwayat advance',
              style: theme.textTheme.bodyLarge?.copyWith(
                color: Colors.grey[600],
              ),
            ),
          ],
        ),
      );
    }

    final visible = _showAll
        ? _filteredAdvances
        : _filteredAdvances.take(10).toList();

    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(12),
      itemCount: visible.length,
      itemBuilder: (ctx, i) {
        final advance = visible[i] as Map<String, dynamic>;
        final advanceId =
            (advance['uuid'] ?? advance['id'] ?? '').toString();
        final status = advance['status']?.toString() ?? '';
        final statusLabel = _getStatusLabel(status);
        final statusColor = _getStatusColor(status);
        final statusIcon = _getStatusIcon(status);

        num amount = 0;
        final amountVal = advance['requested_amount'] ??
            advance['amount'] ??
            advance['approved_amount'] ??
            0;
        if (amountVal is num) {
          amount = amountVal;
        } else if (amountVal is String) {
          amount = num.tryParse(amountVal) ?? 0;
        }

        final title = advance['title']?.toString() ?? '-';
        final description = advance['description']?.toString() ?? '';
        final requesterName =
            advance['requester']?['name']?.toString() ?? '-';

        final dateStr = advance['created_at']?.toString() ?? '';
        String dt = '';
        if (dateStr.isNotEmpty) {
          try {
            final d = DateTime.parse(dateStr).toLocal();
            final hh = d.hour.toString().padLeft(2, '0');
            final mm = d.minute.toString().padLeft(2, '0');
            dt = '${_fmtDateLong(d)} $hh:$mm';
          } catch (_) {}
        }

        return Card(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          elevation: 1.5,
          margin: const EdgeInsets.only(bottom: 10),
          child: ListTile(
            contentPadding: const EdgeInsets.symmetric(
              horizontal: 12,
              vertical: 8,
            ),
            leading: CircleAvatar(
              backgroundColor: statusColor.withValues(alpha: 0.15),
              child: Icon(statusIcon, color: statusColor, size: 20),
            ),
            title: Row(
              children: [
                Expanded(
                  child: Text(
                    requesterName,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                  ),
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 8,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: statusColor.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(999),
                  ),
                  child: Text(
                    statusLabel,
                    style: TextStyle(
                      color: statusColor,
                      fontWeight: FontWeight.w600,
                      fontSize: 12,
                    ),
                  ),
                ),
              ],
            ),
            subtitle: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                // Jumlah dana
                Text(
                  _fmtCurrency(amount),
                  style: TextStyle(
                    color: Colors.green[700],
                    fontWeight: FontWeight.w600,
                    fontSize: 14,
                  ),
                ),
                const SizedBox(height: 4),
                // Judul pengajuan
                Text(
                  title,
                  style: theme.textTheme.bodyMedium?.copyWith(
                    fontWeight: FontWeight.w500,
                  ),
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                ),
                // Deskripsi
                if (description.isNotEmpty) ...[
                  const SizedBox(height: 2),
                  Text(
                    description,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: Colors.grey[600],
                    ),
                  ),
                ],
                // Tanggal dan waktu
                if (dt.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    dt,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: Colors.grey[600],
                    ),
                  ),
                ],
              ],
            ),
            trailing: const Icon(
              Icons.chevron_right,
              color: Colors.grey,
            ),
            onTap: () {
              if (advanceId.isNotEmpty) {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => FinanceAdvanceDetailScreen(
                      advanceId: advanceId,
                    ),
                  ),
                );
              }
            },
          ),
        );
      },
    );
  }
}

