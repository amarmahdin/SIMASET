import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../utils/export_utils.dart' show formatRupiah, formatDateForExport, exportToExcel, exportToPdf;
import 'finance_wallet_topup_detail.dart';
import 'finance_wallet_expenses.dart';
import 'finance_advance_detail.dart';
import 'dashboard_employee.dart';

class EmployeeWalletHistoryScreen extends StatefulWidget {
  const EmployeeWalletHistoryScreen({super.key});

  @override
  State<EmployeeWalletHistoryScreen> createState() =>
      _EmployeeWalletHistoryScreenState();
}

class _EmployeeWalletHistoryScreenState
    extends State<EmployeeWalletHistoryScreen> {
  bool _loading = false;
  List<dynamic> _transactions = [];
  String? _error;
  String _filter = 'all';
  bool _showAll = false;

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
    ensureApiInitialized();
    _loadTransactions();
  }

  Future<void> _loadTransactions() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      // Endpoint /wallet sudah filter by user_id di backend
      final res = await dio.get('/wallet');
      List<dynamic> items = [];
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        // Transactions ada di data['transactions']
        items = data['transactions'] ?? [];
      } else if (res.data is List) {
        items = res.data as List<dynamic>;
      }
      setState(() {
        _transactions = items;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}';
  }

  String _getTransactionTypeLabel(String? type) {
    switch (type?.toLowerCase()) {
      case 'topup':
        return 'Top Up';
      case 'advance_release':
        return 'Advance';
      case 'spend':
      case 'advance_settlement':
        return 'Spend';
      default:
        return 'Transaksi';
    }
  }

  List<dynamic> get _filteredTransactions {
    return _transactions.where((x) {
      final t = x as Map<String, dynamic>;
      final type = (t['transaction_type'] ?? '').toString();
      if (_filter == 'topup') return type == 'topup';
      if (_filter == 'spend') {
        return type == 'spend' || type == 'advance_settlement';
      }
      if (_filter == 'advance') {
        return type == 'advance_release';
      }
      return true;
    }).toList();
  }

  Future<void> _exportToExcel() async {
    try {
      final filtered = _filteredTransactions;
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
        'Tanggal',
        'Tipe',
        'Jumlah',
        'Saldo Setelah',
        'Keterangan',
      ];

      final rows = filtered.asMap().entries.map((entry) {
        final idx = entry.key;
        final t = entry.value as Map<String, dynamic>;
        final amountVal = t['amount'];
        num amount = 0;
        if (amountVal is num) {
          amount = amountVal;
        } else if (amountVal is String) {
          amount = num.tryParse(amountVal) ?? 0;
        }
        final balanceAfterVal = t['balance_after'];
        num balanceAfter = 0;
        if (balanceAfterVal is num) {
          balanceAfter = balanceAfterVal;
        } else if (balanceAfterVal is String) {
          balanceAfter = num.tryParse(balanceAfterVal) ?? 0;
        }
        return [
          (idx + 1).toString(),
          formatDateForExport(t['created_at']?.toString()),
          _getTransactionTypeLabel(t['transaction_type']?.toString()),
          formatRupiah(amount),
          formatRupiah(balanceAfter),
          t['description']?.toString() ?? '-',
        ];
      }).toList();

      final filename = 'riwayat-wallet-${DateTime.now().toIso8601String().split('T')[0]}.xlsx';

      await exportToExcel(
        filename: filename,
        sheetName: 'Riwayat Wallet',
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
      final filtered = _filteredTransactions;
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
        'Tanggal',
        'Tipe',
        'Jumlah',
        'Saldo Setelah',
        'Keterangan',
      ];

      final rows = filtered.asMap().entries.map((entry) {
        final idx = entry.key;
        final t = entry.value as Map<String, dynamic>;
        final amountVal = t['amount'];
        num amount = 0;
        if (amountVal is num) {
          amount = amountVal;
        } else if (amountVal is String) {
          amount = num.tryParse(amountVal) ?? 0;
        }
        final balanceAfterVal = t['balance_after'];
        num balanceAfter = 0;
        if (balanceAfterVal is num) {
          balanceAfter = balanceAfterVal;
        } else if (balanceAfterVal is String) {
          balanceAfter = num.tryParse(balanceAfterVal) ?? 0;
        }
        return [
          (idx + 1).toString(),
          formatDateForExport(t['created_at']?.toString()),
          _getTransactionTypeLabel(t['transaction_type']?.toString()),
          formatRupiah(amount),
          formatRupiah(balanceAfter),
          t['description']?.toString() ?? '-',
        ].map((e) => e.toString()).toList();
      }).toList();

      final filename = 'riwayat-wallet-${DateTime.now().toIso8601String().split('T')[0]}.pdf';

      await exportToPdf(
        title: 'Riwayat Wallet',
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
      appBar: AppBar(
        title: const Text('Riwayat Dana'),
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
            onSelected: (v) => setState(() => _filter = v),
            itemBuilder: (context) => [
              const PopupMenuItem(value: 'topup', child: Text('Top Up')),
              const PopupMenuItem(value: 'advance', child: Text('Advance')),
              const PopupMenuItem(value: 'spend', child: Text('Spend')),
            ],
          ),
          IconButton(
            tooltip: 'Tampilkan semua',
            icon: Icon(_showAll ? Icons.unfold_less : Icons.unfold_more),
            onPressed: () => setState(() => _showAll = !_showAll),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : RefreshIndicator(
              onRefresh: _loadTransactions,
              child: ListView.builder(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(12),
                itemCount: _showAll
                    ? _transactions.where((x) {
                        final t = x as Map<String, dynamic>;
                        final type = (t['transaction_type'] ?? '').toString();
                        if (_filter == 'topup') return type == 'topup';
                        if (_filter == 'spend') {
                          return type == 'spend' ||
                              type == 'advance_settlement';
                        }
                        if (_filter == 'advance') {
                          return type == 'advance_release';
                        }
                        return true;
                      }).length
                    : _transactions
                        .where((x) {
                          final t = x as Map<String, dynamic>;
                          final type = (t['transaction_type'] ?? '')
                              .toString();
                          if (_filter == 'topup') return type == 'topup';
                          if (_filter == 'spend') {
                            return type == 'spend' ||
                                type == 'advance_settlement';
                          }
                          if (_filter == 'advance') {
                            return type == 'advance_release';
                          }
                          return true;
                        })
                        .take(10)
                        .length,
                itemBuilder: (ctx, i) {
                  final filteredAll = _transactions.where((x) {
                    final m = x as Map<String, dynamic>;
                    final type = (m['transaction_type'] ?? '').toString();
                    if (_filter == 'topup') return type == 'topup';
                    if (_filter == 'spend') {
                      return type == 'spend' || type == 'advance_settlement';
                    }
                    if (_filter == 'advance') {
                      return type == 'advance_release';
                    }
                    return true;
                  }).toList();
                  final visible = _showAll
                      ? filteredAll
                      : filteredAll.take(10).toList();
                  final t = visible[i] as Map<String, dynamic>;
                  final type = (t['transaction_type'] ?? '').toString();
                  final amountVal = t['amount'];
                  num amount = 0;
                  if (amountVal is num) {
                    amount = amountVal;
                  } else if (amountVal is String) {
                    amount = num.tryParse(amountVal) ?? 0;
                  }
                  final dateStr = t['created_at']?.toString() ?? '';
                  String dt = '';
                  if (dateStr.isNotEmpty) {
                    try {
                      final d = DateTime.parse(dateStr).toLocal();
                      final hh = d.hour.toString().padLeft(2, '0');
                      final mm = d.minute.toString().padLeft(2, '0');
                      dt = '${_fmtDateLong(d)} $hh:$mm';
                    } catch (_) {}
                  }
                  Color color;
                  IconData icon;
                  String typeLabel;
                  switch (type) {
                    case 'topup':
                      color = Colors.blue;
                      icon = Icons.arrow_downward;
                      typeLabel = 'Top Up';
                      break;
                    case 'spend':
                      color = Colors.orange;
                      icon = Icons.shopping_cart_checkout;
                      typeLabel = 'Spend';
                      break;
                    case 'advance_release':
                      color = Colors.green;
                      icon = Icons.payments;
                      typeLabel = 'Advance';
                      break;
                    case 'advance_settlement':
                      color = Colors.orange;
                      icon = Icons.shopping_cart_checkout;
                      typeLabel = 'Spend';
                      break;
                    default:
                      color = Colors.grey;
                      icon = Icons.receipt_long;
                      typeLabel = 'Transaksi';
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
                        backgroundColor: color.withValues(alpha: 0.15),
                        child: Icon(icon, color: color, size: 20),
                      ),
                      title: Row(
                        children: [
                          Expanded(
                            child: Text(
                              typeLabel,
                              style: theme.textTheme.bodyLarge,
                            ),
                          ),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: color.withValues(alpha: 0.12),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              typeLabel,
                              style: TextStyle(
                                color: color,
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
                            _fmtCurrency(amount),
                            style: TextStyle(
                              color: color,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          if (dt.isNotEmpty)
                            Text(
                              dt,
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
                        if (type == 'topup') {
                          final idVal = t['id'];
                          String idStr = '';
                          if (idVal is int) {
                            idStr = idVal.toString();
                          } else if (idVal is String) {
                            idStr = idVal;
                          }
                          if (idStr.isNotEmpty) {
                            Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => FinanceWalletTopupDetailScreen(
                                  transactionId: idStr,
                                ),
                              ),
                            );
                          }
                        } else if (type == 'spend') {
                          final expId = (t['reference_id'] ?? '').toString();
                          if (expId.isNotEmpty) {
                            Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) =>
                                    FinanceWalletExpenseDetailScreen(
                                  expenseUuid: expId,
                                ),
                              ),
                            );
                          }
                        } else if (type == 'advance_release') {
                          final advId = (t['reference_id'] ?? '').toString();
                          if (advId.isNotEmpty) {
                            Navigator.of(context).push(
                              MaterialPageRoute(
                                builder: (_) => FinanceAdvanceDetailScreen(
                                  advanceId: advId,
                                ),
                              ),
                            );
                          }
                        }
                      },
                    ),
                  );
                },
              ),
            ),
    );
  }
}

