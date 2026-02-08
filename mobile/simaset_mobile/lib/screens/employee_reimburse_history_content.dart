import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'finance_reimburse_detail.dart';

class EmployeeReimburseHistoryContent extends StatefulWidget {
  final bool initialShowAll;
  final String? initialDayFilter;
  const EmployeeReimburseHistoryContent({
    super.key,
    this.initialShowAll = false,
    this.initialDayFilter,
  });

  @override
  State<EmployeeReimburseHistoryContent> createState() =>
      _EmployeeReimburseHistoryContentState();
}

class _EmployeeReimburseHistoryContentState
    extends State<EmployeeReimburseHistoryContent> {
  bool _loading = false;
  List<dynamic> _reimburses = [];
  String? _selectedDay;
  late bool _showAll;
  final Map<String, String> _fundingCache = {};

  final List<Map<String, int>> _daysOfWeek = [
    {'All': 0},
    {'Mon': 1},
    {'Tue': 2},
    {'Wed': 3},
    {'Thu': 4},
    {'Fri': 5},
    {'Sat': 6},
    {'Sun': 7},
  ];

  @override
  void initState() {
    super.initState();
    _showAll = widget.initialShowAll;
    _selectedDay = widget.initialDayFilter;
    ensureApiInitialized();
    _setupSocketListeners();
    _loadReimburses();
  }

  @override
  void didUpdateWidget(EmployeeReimburseHistoryContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialShowAll != widget.initialShowAll) {
      setState(() {
        _showAll = widget.initialShowAll;
      });
      _prefetchFundingLabelsFor(_filteredReimburses);
    }
    if (oldWidget.initialDayFilter != widget.initialDayFilter) {
      setState(() {
        _selectedDay = widget.initialDayFilter;
      });
      _prefetchFundingLabelsFor(_filteredReimburses);
    }
  }

  @override
  void dispose() {
    SocketService.off('reimburse-updated');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('reimburse-updated', (data) {
      if (mounted) {
        _loadReimburses();
      }
    });
  }

  Future<void> _loadReimburses() async {
    setState(() => _loading = true);
    try {
      final response = await dio.get('/employee/reimburses');
      if (mounted) {
        if (response.data is Map) {
          final data = response.data['data'] ?? response.data;
          final reimburses = data['reimburses'] ?? data;
          setState(() {
            _reimburses = reimburses is List ? reimburses : [];
            _loading = false;
          });
          await _prefetchFundingLabelsFor(_filteredReimburses);
        } else if (response.data is List) {
          setState(() {
            _reimburses = response.data as List<dynamic>;
            _loading = false;
          });
          await _prefetchFundingLabelsFor(_filteredReimburses);
        }
      }
    } catch (e) {
      debugPrint('❌ [Employee Reimburse History] Error: $e');
      if (mounted) {
        setState(() {
          _loading = false;
          _reimburses = [];
        });
      }
    }
  }

  Future<void> _prefetchFundingLabelsFor(List<dynamic> items) async {
    try {
      final list = _showAll ? items : items.take(10).toList();
      for (final it in list) {
        if (it is! Map) continue;
        final id = (it['uuid'] ?? it['id'] ?? '').toString();
        if (id.isEmpty) continue;
        if (_fundingCache.containsKey(id)) continue;
        final localLabel = _getFundingLabel(it as Map<String, dynamic>);
        if (localLabel != 'Dana Pribadi') {
          _fundingCache[id] = localLabel;
        }
      }
      if (mounted) setState(() {});
    } catch (_) {}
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

  String _getFundingLabel(Map<String, dynamic> r) {
    final type = r['source_type']?.toString().toLowerCase();
    if (type != null && type.isNotEmpty) {
      if (type.contains('personal') || type.contains('pribadi')) {
        return 'Dana Pribadi';
      }
      if (type.contains('advance') ||
          type.contains('advance_release') ||
          type.contains('uang_muka')) {
        return 'Advance';
      }
      if (type.contains('company') ||
          type.contains('perusahaan') ||
          type.contains('kas') ||
          type.contains('wallet') ||
          type.contains('dompet') ||
          type.contains('company_cash')) {
        return 'Kas Perusahaan';
      }
    }
    return 'Dana Pribadi';
  }

  List<dynamic> get _filteredReimburses {
    if (_selectedDay == null || _selectedDay == 'All') {
      return _reimburses;
    }

    final selectedDayIndex = _daysOfWeek
        .firstWhere(
          (day) => day.keys.first == _selectedDay,
          orElse: () => {'All': 0},
        )
        .values
        .first;

    return _reimburses.where((reimburse) {
      final dateStr = reimburse['date']?.toString() ??
          reimburse['approved_at']?.toString() ??
          reimburse['created_at']?.toString() ??
          reimburse['updated_at']?.toString() ??
          '';

      if (dateStr.isEmpty) return false;

      try {
        final dt = DateTime.parse(dateStr);
        final localDt = dt.toLocal();
        return localDt.weekday == selectedDayIndex;
      } catch (_) {
        return false;
      }
    }).toList();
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
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Column(
      children: [
        // Content
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : RefreshIndicator(
                  onRefresh: _loadReimburses,
                  child: _buildList(theme),
                ),
        ),
      ],
    );
  }

  Widget _buildList(ThemeData theme) {
    if (_filteredReimburses.isEmpty) {
      return Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Icon(Icons.history, size: 64, color: Colors.grey[400]),
            const SizedBox(height: 16),
            Text(
              _selectedDay == null || _selectedDay == 'All'
                  ? 'Belum ada riwayat reimburse'
                  : 'Tidak ada reimburse pada hari $_selectedDay',
              style: theme.textTheme.bodyLarge?.copyWith(
                color: Colors.grey[600],
              ),
            ),
          ],
        ),
      );
    }

    final filtered = _showAll
        ? _filteredReimburses
        : _filteredReimburses.take(10).toList();

    return ListView.builder(
      padding: const EdgeInsets.all(12),
      itemCount: filtered.length,
      itemBuilder: (ctx, i) {
        final reimburse = filtered[i] as Map<String, dynamic>;
        final reimburseId =
            (reimburse['uuid'] ?? reimburse['id'] ?? '').toString();
        final status = reimburse['status']?.toString() ?? '';
        final statusLabel = _getStatusLabel(status);
        final fundingLabel =
            _fundingCache[reimburseId] ?? _getFundingLabel(reimburse);
        final statusColor = _getStatusColor(status);
        final statusIcon = _getStatusIcon(status);

        // IMPORTANT: Use approved_amount if status is approved, otherwise use amount
        final approvedAmountValue = reimburse['approved_amount'];
        final amountValue = reimburse['amount'];
        
        // Prefer approved_amount if status is approved
        final amountToUse = (status.toLowerCase() == 'approved' && approvedAmountValue != null)
            ? approvedAmountValue
            : amountValue;
        
        double amount = 0;
        if (amountToUse != null) {
          if (amountToUse is num) {
            amount = amountToUse.toDouble();
          } else if (amountToUse is String) {
            // Remove formatting before parsing
            final clean = amountToUse.replaceAll(RegExp(r'[^\d.]'), '').trim();
            amount = double.tryParse(clean) ?? 0.0;
          }
        }

        final description = reimburse['description']?.toString() ?? '-';

        final candidates = [
          reimburse['date']?.toString(),
          reimburse['approved_at']?.toString(),
          reimburse['updated_at']?.toString(),
          reimburse['created_at']?.toString(),
        ];
        DateTime? chosen;
        for (final c in candidates) {
          if (c == null || c.isEmpty) continue;
          try {
            final dt = DateTime.parse(c).toLocal();
            if (dt.hour != 0 || dt.minute != 0) {
              chosen = dt;
              break;
            }
            chosen ??= dt;
          } catch (_) {}
        }
        String dtStr = '';
        if (chosen != null) {
          final hh = chosen.hour.toString().padLeft(2, '0');
          final mm = chosen.minute.toString().padLeft(2, '0');
          dtStr = '${_fmtDateLong(chosen)} $hh:$mm';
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
                    description,
                    style: theme.textTheme.bodyLarge,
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
                    status.toLowerCase() == 'approved'
                        ? fundingLabel
                        : statusLabel,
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
                Text(
                  'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                  style: TextStyle(
                    color: Colors.green[700],
                    fontWeight: FontWeight.w600,
                  ),
                ),
                if (dtStr.isNotEmpty)
                  Text(
                    dtStr,
                    style: theme.textTheme.labelSmall?.copyWith(
                      color: Colors.grey[600],
                    ),
                  ),
              ],
            ),
            trailing: const Icon(
              Icons.chevron_right,
              color: Colors.grey,
            ),
            onTap: () {
              if (reimburseId.toString().isNotEmpty) {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => FinanceReimburseDetailScreen(
                      reimburseId: reimburseId.toString(),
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

