import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../utils/export_utils.dart' show formatRupiah, formatDateForExport, exportToExcel, exportToPdf;
import 'finance_reimburse_detail.dart';
import 'dashboard_finance.dart';

class FinanceReimburseHistoryScreen extends StatefulWidget {
  final bool returnToFinanceDashboard;
  const FinanceReimburseHistoryScreen({
    super.key,
    this.returnToFinanceDashboard = true,
  });

  @override
  State<FinanceReimburseHistoryScreen> createState() =>
      _FinanceReimburseHistoryScreenState();
}

class _FinanceReimburseHistoryScreenState
    extends State<FinanceReimburseHistoryScreen>
    with SingleTickerProviderStateMixin {
  bool _loading = false;
  List<dynamic> _approvedReimburses = [];
  bool _showAll = false;
  final Map<String, String> _fundingCache = {};
  final Map<String, String> _employeeCache = {};
  late TabController _tabController;
  int _activeTabIndex = 0; // 0: Pribadi, 1: Kas, 2: Advance

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) {
        setState(() {
          _activeTabIndex = _tabController.index;
          _showAll = false; // Reset showAll when switching tabs
        });
        _prefetchFundingLabelsFor(_filteredReimburses);
      }
    });
    _setupSocketListeners();
    _loadApprovedReimburses();
  }

  @override
  void dispose() {
    _tabController.dispose();
    SocketService.off('reimburse-updated');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('reimburse-updated', (data) {
      if (mounted) {
        _loadApprovedReimburses();
      }
    });
  }

  Future<void> _loadApprovedReimburses() async {
    setState(() => _loading = true);
    // Clear cache when loading new data to ensure consistency
    _fundingCache.clear();
    _employeeCache.clear();
    try {
      final response = await dio.get('/finance/reimburses/approved');

      if (mounted) {
        if (response.data is Map) {
          final data = response.data['data'] ?? response.data;
          final reimburses = data['reimburses'] ?? [];
          setState(() {
            _approvedReimburses = reimburses as List<dynamic>;
            _loading = false;
          });
          await _prefetchFundingLabelsFor(_filteredReimburses);
        }
      }
    } catch (e) {
      debugPrint('❌ [Finance Reimburse History] Error: $e');
      if (mounted) {
        setState(() {
          _loading = false;
          _approvedReimburses = [];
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

        // Always use source_type from current data (most reliable)
        // Don't fetch from detail API as it might have different data
        final localLabel = _getFundingLabel(it as Map<String, dynamic>);
        _fundingCache[id] = localLabel;

        // Only fetch employee name from detail if not available in current data
        final employeeCandidate =
            it['employee_name']?.toString() ??
            it['employee']?['name']?.toString() ??
            it['requester']?['name']?.toString() ??
            it['trip']?['user']?['name']?.toString() ??
            it['trip']?['employee']?['name']?.toString() ??
            '';

        if (employeeCandidate.isEmpty && !_employeeCache.containsKey(id)) {
          // Try to fetch employee name from detail when needed
          try {
            final res = await dio.get('/finance/reimburse/$id');
            if (res.data is Map) {
              final data = res.data['data'] ?? res.data;
              if (data is Map) {
                final empName =
                    (data['employee_name']?.toString() ??
                            data['employee']?['name']?.toString() ??
                            data['trip']?['user']?['name']?.toString() ??
                            data['trip']?['employee']?['name']?.toString() ??
                            '')
                        .trim();
                if (empName.isNotEmpty) {
                  _employeeCache[id] = empName;
                }
              }
            }
          } catch (_) {}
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
    // PRIORITY 1: Check source_type first (most reliable - this is the source of truth)
    // source_type is ENUM: 'personal', 'company_wallet', 'advance'
    final sourceTypeRaw = r['source_type'];
    final type = sourceTypeRaw?.toString().toLowerCase().trim() ?? '';

    if (type.isNotEmpty) {
      // Exact match only - no fallback if source_type is present
      // This ensures consistency with database values
      if (type == 'personal' || type == 'pribadi') {
        return 'Dana Pribadi';
      }
      if (type == 'advance') {
        return 'Advance';
      }
      if (type == 'company_wallet') {
        return 'Kas Perusahaan';
      }
      // If source_type exists but doesn't match known values, default to personal
      return 'Dana Pribadi';
    }

    // PRIORITY 2: Only use fallback if source_type is missing or empty
    // This is for backward compatibility with old data that might not have source_type

    // Check for advance indicators
    if (r['advance'] != null ||
        r['advance_id'] != null ||
        r['advanceUuid'] != null ||
        r['advance_uuid'] != null ||
        r['is_advance'] == true ||
        (r['payment'] is Map && (r['payment']['is_advance'] == true))) {
      return 'Advance';
    }

    // Check for wallet/company indicators
    if (r['wallet'] != null ||
        r['wallet_id'] != null ||
        r['walletUuid'] != null ||
        r['wallet_uuid'] != null ||
        r['walletId'] != null ||
        r['use_wallet'] == true ||
        r['is_from_wallet'] == true ||
        (r['payment'] is Map &&
            (r['payment']['use_wallet'] == true ||
                r['payment']['is_from_wallet'] == true))) {
      return 'Kas Perusahaan';
    }

    // Check other fields for source type hints (only if source_type is missing)
    String raw = '';
    final keys = [
      'fund_source',
      'funding_source',
      'source',
      'payment_source',
      'paid_from',
      'paid_from_type',
      'payment_source_type',
      'payment_method',
      'sourceType',
    ];
    final containers = [
      r,
      r['payment'],
      r['finance'],
      r['fund'],
      r['source'],
      r['meta'],
      r['data'],
      r['transaction'],
    ];
    for (final c in containers) {
      if (c is Map) {
        for (final k in keys) {
          final v = c[k];
          if (v is String && v.trim().isNotEmpty) {
            raw = v.trim().toLowerCase();
            if (raw.contains('personal') || raw.contains('pribadi')) {
              return 'Dana Pribadi';
            }
            if (raw.contains('advance') ||
                raw.contains('advance_release') ||
                raw.contains('uang_muka')) {
              return 'Advance';
            }
            if (raw.contains('company') ||
                raw.contains('perusahaan') ||
                raw.contains('kas') ||
                raw.contains('wallet') ||
                raw.contains('dompet') ||
                raw.contains('company_cash')) {
              return 'Kas Perusahaan';
            }
          }
        }
      }
    }

    // Default to personal if no indicators found
    return 'Dana Pribadi';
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

      final tabName = ['Pribadi', 'Kas', 'Advance'][_activeTabIndex];
      final filename = 'reimburse-history-$tabName-${DateTime.now().toIso8601String().split('T')[0]}.xlsx';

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
        ];
      }).toList();

      final tabName = ['Pribadi', 'Kas', 'Advance'][_activeTabIndex];
      final filename = 'reimburse-history-$tabName-${DateTime.now().toIso8601String().split('T')[0]}.pdf';

      await exportToPdf(
        title: 'Riwayat Reimburse - $tabName',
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

  List<dynamic> get _filteredReimburses {
    // Filter by funding label (consistent with badge display) based on active tab
    // This ensures filtering matches exactly what badge shows
    return _approvedReimburses.where((reimburse) {
      if (reimburse is! Map<String, dynamic>) return false;

      // Use the same logic as badge display to ensure consistency
      // Get funding label using the same method as badge
      final sourceType = (reimburse['source_type']?.toString() ?? '')
          .toLowerCase()
          .trim();
      String fundingLabel;

      if (sourceType == 'personal' || sourceType == 'pribadi') {
        fundingLabel = 'Dana Pribadi';
      } else if (sourceType == 'company_wallet') {
        fundingLabel = 'Kas Perusahaan';
      } else if (sourceType == 'advance') {
        fundingLabel = 'Advance';
      } else {
        // If source_type is missing, use _getFundingLabel() to determine category
        // This ensures consistency with badge display
        fundingLabel = _getFundingLabel(reimburse);
      }

      switch (_activeTabIndex) {
        case 0: // Pribadi
          // Show only "Dana Pribadi" - must match exactly
          return fundingLabel == 'Dana Pribadi';
        case 1: // Kas
          // Show only "Kas Perusahaan" - must match exactly
          return fundingLabel == 'Kas Perusahaan';
        case 2: // Advance
          // Show only "Advance" - must match exactly
          return fundingLabel == 'Advance';
        default:
          return true;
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

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Riwayat Reimburse'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        toolbarHeight: 48,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            if (widget.returnToFinanceDashboard) {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const FinanceDashboard()),
                (route) => false,
              );
            } else {
              Navigator.of(context).pop();
            }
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
          // Icon sorting untuk menampilkan semua data (10 data vs semua) di semua tab
          IconButton(
            tooltip: 'Tampilkan semua',
            icon: Icon(_showAll ? Icons.unfold_less : Icons.unfold_more),
            onPressed: () {
              setState(() => _showAll = !_showAll);
              _prefetchFundingLabelsFor(_filteredReimburses);
            },
          ),
        ],
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(40),
          child: TabBar(
            controller: _tabController,
            indicatorColor: Colors.white,
            labelColor: Colors.white,
            unselectedLabelColor: Colors.white70,
            labelStyle: const TextStyle(
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
            unselectedLabelStyle: const TextStyle(
              fontWeight: FontWeight.normal,
              fontSize: 13,
            ),
            onTap: (index) {
              setState(() {
                _activeTabIndex = index;
                _showAll = false; // Reset showAll when switching tabs
              });
              _prefetchFundingLabelsFor(_filteredReimburses);
            },
            tabs: const [
              Tab(text: 'Pribadi'),
              Tab(text: 'Kas'),
              Tab(text: 'Advance'),
            ],
          ),
        ),
      ),
      body: PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, result) {
          if (didPop) return;
          Navigator.of(context).pop(true);
        },
        child: RefreshIndicator(
          onRefresh: _loadApprovedReimburses,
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
                        'Belum ada riwayat reimburse',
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
                    final submitterName =
                        reimburse['user']?['name']?.toString() ?? '';
                    final driverCandidate =
                        reimburse['driver_name']?.toString() ??
                        reimburse['driver']?['name']?.toString() ??
                        reimburse['trip']?['driver']?['name']?.toString() ??
                        '';
                    final employeeCandidate =
                        reimburse['employee_name']?.toString() ??
                        reimburse['employee']?['name']?.toString() ??
                        reimburse['requester']?['name']?.toString() ??
                        reimburse['trip']?['user']?['name']?.toString() ??
                        reimburse['trip']?['employee']?['name']?.toString() ??
                        '';
                    final employeeLabel =
                        (_employeeCache[reimburseId] ?? employeeCandidate)
                            .toString();
                    final displayName = driverCandidate.isNotEmpty
                        ? driverCandidate.trim()
                        : (submitterName.isNotEmpty
                              ? submitterName.trim()
                              : (employeeCandidate.isNotEmpty
                                    ? employeeCandidate.trim()
                                    : 'Unknown User'));
                    final status = reimburse['status']?.toString() ?? '';
                    final statusLabel = _getStatusLabel(status);
                    // Get funding label directly from source_type (same as filtering)
                    // Don't use cache to ensure consistency with actual data
                    final sourceType =
                        (reimburse['source_type']?.toString() ?? '')
                            .toLowerCase()
                            .trim();
                    String fundingLabel;
                    if (sourceType == 'personal' || sourceType == 'pribadi') {
                      fundingLabel = 'Dana Pribadi';
                    } else if (sourceType == 'company_wallet') {
                      fundingLabel = 'Kas Perusahaan';
                    } else if (sourceType == 'advance') {
                      fundingLabel = 'Advance';
                    } else {
                      // Only use fallback if source_type is missing
                      fundingLabel = _getFundingLabel(reimburse);
                    }
                    final statusColor = _getStatusColor(status);
                    final statusIcon = _getStatusIcon(status);

                    // Handle amount conversion (can be String or num)
                    // IMPORTANT: Use approved_amount if status is approved, otherwise use amount
                    final approvedAmountValue = reimburse['approved_amount'];
                    final amountValue = reimburse['amount'];

                    // Prefer approved_amount if status is approved
                    final amountToUse =
                        (status.toLowerCase() == 'approved' &&
                            approvedAmountValue != null)
                        ? approvedAmountValue
                        : amountValue;

                    double amount = 0;
                    if (amountToUse != null) {
                      if (amountToUse is num) {
                        amount = amountToUse.toDouble();
                      } else if (amountToUse is String) {
                        // Remove formatting before parsing
                        final clean = amountToUse
                            .replaceAll(RegExp(r'[^\d.]'), '')
                            .trim();
                        amount = double.tryParse(clean) ?? 0.0;
                      }
                    }

                    // Usage/description text
                    final description =
                        reimburse['description']?.toString() ?? '-';

                    // Try multiple date fields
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
                                displayName,
                                style: theme.textTheme.bodyLarge,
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
                            if (employeeLabel.isNotEmpty)
                              Text(
                                'Employee $employeeLabel',
                                style: theme.textTheme.labelSmall?.copyWith(
                                  color: Colors.grey[700],
                                ),
                              ),
                            Text(
                              'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                              style: TextStyle(
                                color: Colors.green[700],
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              description,
                              style: TextStyle(
                                color: Colors.grey[600],
                                fontSize: 12,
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
                          final reimburseId =
                              reimburse['uuid'] ?? reimburse['id'] ?? '';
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
