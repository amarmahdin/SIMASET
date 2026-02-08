import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../utils/export_utils.dart' show formatRupiah, formatDateForExport, exportToExcel, exportToPdf;
import 'finance_reimburse_detail.dart';
import 'dashboard_employee.dart';

class EmployeeReimburseHistoryScreen extends StatefulWidget {
  const EmployeeReimburseHistoryScreen({super.key});

  @override
  State<EmployeeReimburseHistoryScreen> createState() =>
      _EmployeeReimburseHistoryScreenState();
}

class _EmployeeReimburseHistoryScreenState
    extends State<EmployeeReimburseHistoryScreen> {
  bool _loading = false;
  List<dynamic> _reimburses = [];
  String? _selectedDay;
  bool _showAll = false;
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
    ensureApiInitialized();
    _setupSocketListeners();
    _loadReimburses();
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
      // Endpoint untuk employee sudah filter by user_id di backend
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

  Future<void> _exportToExcel() async {
    try {
      final filtered = _filteredReimburses;
      if (filtered.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data yang dapat diekspor')),
          );
        }
        return;
      }

      final headers = [
        'No',
        'Deskripsi',
        'SPBU',
        'Diajukan',
        'Disetujui',
        'Status',
        'Tanggal',
        'Peminjam',
        'Driver',
        'No Polisi',
        'Trip ID',
      ];

      final rows = filtered.asMap().entries.map((entry) {
        final idx = entry.key;
        final r = entry.value as Map<String, dynamic>;
        return [
          (idx + 1).toString(),
          r['description']?.toString() ?? '-',
          r['fuel_station']?.toString() ?? '-',
          formatRupiah(r['amount']),
          formatRupiah(r['approved_amount'] ?? r['amount']),
          (r['status']?.toString() ?? '-').toUpperCase(),
          formatDateForExport(r['date']?.toString() ?? r['created_at']?.toString() ?? r['updated_at']?.toString()),
          r['employee_name']?.toString() ?? r['borrower_name']?.toString() ?? r['user_name']?.toString() ?? (r['user'] is Map ? r['user']['name']?.toString() : null) ?? '-',
          r['driver_name']?.toString() ?? (r['trip'] is Map && r['trip']['driver'] is Map ? r['trip']['driver']['name']?.toString() : null) ?? '-',
          r['car_plate']?.toString() ?? r['no_polisi']?.toString() ?? (r['mobil'] is Map ? r['mobil']['no_polisi']?.toString() : null) ?? (r['trip'] is Map && r['trip']['mobil'] is Map ? r['trip']['mobil']['no_polisi']?.toString() : null) ?? '-',
          r['trip_id']?.toString() ?? r['trip_uuid']?.toString() ?? (r['trip'] is Map ? r['trip']['uuid']?.toString() : null) ?? '-',
        ];
      }).toList();

      final filename = 'reimburse-history-employee-${DateTime.now().toIso8601String().split('T')[0]}.xlsx';

      await exportToExcel(
        filename: filename,
        sheetName: 'Riwayat Reimburse',
        headers: headers,
        rows: rows,
      );

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Berhasil mengekspor ke Excel')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal mengekspor: $e')),
        );
      }
    }
  }

  Future<void> _exportToPdf() async {
    try {
      final filtered = _filteredReimburses;
      if (filtered.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data yang dapat diekspor')),
          );
        }
        return;
      }

      final headers = [
        'No',
        'Mengajukan',
        'Diajukan',
        'Disetujui',
        'Selisih',
        'Alasan',
        'Lokasi',
      ];

      final rows = filtered.asMap().entries.map((entry) {
        final idx = entry.key;
        final r = entry.value as Map<String, dynamic>;
        
        // Get submitter name (who submitted the reimburse)
        final submitterName = r['submitter_name']?.toString().trim() ?? 
                             r['submitted_by_name']?.toString().trim() ?? 
                             r['user']?['name']?.toString().trim() ?? 
                             r['submitter']?['name']?.toString().trim() ?? 
                             '';
        final submitterRole = r['submitter_role']?.toString().trim() ?? '';
        final submitterDisplay = submitterName.isNotEmpty && submitterRole.isNotEmpty
            ? '$submitterName ($submitterRole)'
            : submitterName.isNotEmpty
                ? submitterName
                : (r['driver_name']?.toString() ?? 
                   (r['trip'] is Map && r['trip']['driver'] is Map ? r['trip']['driver']['name']?.toString() : null) ?? 
                   '-');
        
        // Calculate amounts
        final amount = double.tryParse(r['amount']?.toString() ?? '0') ?? 0.0;
        final approvedAmount = double.tryParse((r['approved_amount'] ?? r['amount'])?.toString() ?? '0') ?? 0.0;
        final selisih = r['status']?.toString().toLowerCase() == 'approved' && approvedAmount > 0 && approvedAmount != amount
            ? amount - approvedAmount
            : null;
        
        return [
          (idx + 1).toString(),
          submitterDisplay,
          formatRupiah(r['amount']),
          r['status']?.toString().toLowerCase() == 'approved' && approvedAmount > 0 
              ? formatRupiah(approvedAmount.toString())
              : '-',
          selisih != null ? formatRupiah(selisih.toString()) : '-',
          r['partial_approval_reason']?.toString() ?? '-',
          r['fuel_station']?.toString() ?? r['expense_location']?.toString() ?? '-',
        ].map((e) => e.toString()).toList();
      }).toList();

      final filename = 'reimburse-history-employee-${DateTime.now().toIso8601String().split('T')[0]}.pdf';

      await exportToPdf(
        title: 'Riwayat Reimburse',
        headers: headers,
        rows: rows,
        filename: filename,
      );

      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Berhasil mengekspor ke PDF')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal mengekspor: $e')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Riwayat Reimburse'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
              (route) => false,
            );
          },
        ),
        actions: [
          // Export dropdown
          PopupMenuButton<String>(
            icon: const Icon(Icons.download),
            tooltip: 'Export',
            onSelected: (value) async {
              if (value == 'excel') {
                await _exportToExcel();
              } else if (value == 'pdf') {
                await _exportToPdf();
              }
            },
            itemBuilder: (context) => [
              const PopupMenuItem(
                value: 'excel',
                child: Row(
                  children: [
                    Icon(Icons.table_chart, color: Colors.green, size: 20),
                    SizedBox(width: 8),
                    Text('Export Excel'),
                  ],
                ),
              ),
              const PopupMenuItem(
                value: 'pdf',
                child: Row(
                  children: [
                    Icon(Icons.picture_as_pdf, color: Colors.red, size: 20),
                    SizedBox(width: 8),
                    Text('Export PDF'),
                  ],
                ),
              ),
            ],
          ),
          PopupMenuButton<String>(
            icon: const Icon(Icons.filter_list),
            onSelected: (value) {
              setState(() {
                _selectedDay = value == 'All' ? null : value;
              });
              _prefetchFundingLabelsFor(_filteredReimburses);
            },
            itemBuilder: (context) => _daysOfWeek.map((day) {
              final dayName = day.keys.first;
              final isSelected =
                  (_selectedDay == null && dayName == 'All') ||
                  _selectedDay == dayName;
              return PopupMenuItem<String>(
                value: dayName,
                child: Row(
                  children: [
                    if (isSelected)
                      const Icon(
                        Icons.check,
                        size: 18,
                        color: Color(0xFF219150),
                      )
                    else
                      const SizedBox(width: 18),
                    Text(dayName),
                  ],
                ),
              );
            }).toList(),
          ),
          IconButton(
            tooltip: 'Tampilkan semua',
            icon: Icon(_showAll ? Icons.unfold_less : Icons.unfold_more),
            onPressed: () {
              setState(() => _showAll = !_showAll);
              _prefetchFundingLabelsFor(_filteredReimburses);
            },
          ),
        ],
      ),
      body: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, result) {
          if (didPop) return;
          Navigator.of(context).pop(true);
        },
        child: RefreshIndicator(
          onRefresh: _loadReimburses,
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _filteredReimburses.isEmpty
              ? Center(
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
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(12),
                  itemCount: _showAll
                      ? _filteredReimburses.length
                      : _filteredReimburses.take(10).length,
                  itemBuilder: (ctx, i) {
                    final filtered = _showAll
                        ? _filteredReimburses
                        : _filteredReimburses.take(10).toList();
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

                    final description =
                        reimburse['description']?.toString() ?? '-';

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
                ),
        ),
      ),
    );
  }
}
