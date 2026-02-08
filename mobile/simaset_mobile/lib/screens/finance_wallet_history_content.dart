import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import 'finance_wallet_topup_detail.dart';
import 'finance_wallet_expenses.dart';
import 'finance_advance_detail.dart';

class FinanceWalletHistoryContent extends StatefulWidget {
  final Function(bool)? onShowAllChanged;
  final bool initialShowAll;
  final String initialFilter;
  const FinanceWalletHistoryContent({
    super.key,
    this.onShowAllChanged,
    this.initialShowAll = false,
    this.initialFilter = 'all',
  });

  @override
  State<FinanceWalletHistoryContent> createState() =>
      _FinanceWalletHistoryContentState();
}

class _FinanceWalletHistoryContentState
    extends State<FinanceWalletHistoryContent> {
  bool _loading = false;
  List<dynamic> _transactions = [];
  String? _error;
  late String _filter;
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
    _filter = widget.initialFilter;
    ensureApiInitialized();
    _loadTransactions();
  }

  @override
  void didUpdateWidget(FinanceWalletHistoryContent oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialShowAll != widget.initialShowAll) {
      setState(() {
        _showAll = widget.initialShowAll;
      });
    }
    if (oldWidget.initialFilter != widget.initialFilter) {
      setState(() {
        _filter = widget.initialFilter;
      });
    }
  }

  Future<void> _loadTransactions() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/finance/wallet/transactions');
      List<dynamic> items = [];
      if (res.data is Map) {
        items = res.data['data'] ?? [];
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

  List<dynamic> get _filteredTransactions {
    return _transactions.where((x) {
      final t = x as Map<String, dynamic>;
      final type = (t['transaction_type'] ?? '').toString();
      // Hanya tampilkan topup dan spend (pengeluaran umum), tidak termasuk advance_release
      if (_filter == 'topup') return type == 'topup';
      if (_filter == 'spend') {
        return type == 'spend' || type == 'advance_settlement';
      }
      // Filter 'all' hanya menampilkan topup dan spend
      if (_filter == 'all') {
        return type == 'topup' || type == 'spend' || type == 'advance_settlement';
      }
      return false;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return _loading
        ? const Center(child: CircularProgressIndicator())
        : _error != null
        ? Center(child: Text(_error!))
        : RefreshIndicator(
            onRefresh: _loadTransactions,
            child: _filteredTransactions.isEmpty
                ? Center(
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: [
                        Icon(Icons.history, size: 64, color: Colors.grey[400]),
                        const SizedBox(height: 16),
                        Text(
                          'Belum ada riwayat wallet',
                          style: theme.textTheme.bodyLarge?.copyWith(
                            color: Colors.grey[600],
                          ),
                        ),
                      ],
                    ),
                  )
                : ListView.builder(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(12),
                    itemCount: _showAll
                        ? _filteredTransactions.length
                        : _filteredTransactions.take(10).length,
                    itemBuilder: (ctx, i) {
                            final visible = _showAll
                                ? _filteredTransactions
                                : _filteredTransactions.take(10).toList();
                            final t = visible[i] as Map<String, dynamic>;
                            final type = (t['transaction_type'] ?? '').toString();
                            final amountVal = t['amount'];
                            num amount = 0;
                            if (amountVal is num) {
                              amount = amountVal;
                            } else if (amountVal is String) {
                              amount = num.tryParse(amountVal) ?? 0;
                            }
                            final userName =
                                t['wallet']?['user']?['name']?.toString() ?? '-';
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
                                        userName,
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
                                  } else if (type == 'spend' || type == 'advance_settlement') {
                                    // Check if spend is from advance
                                    final sourceType = (t['metadata']?['sourceType'] ?? 
                                                       t['generalExpense']?['source_type'] ?? 
                                                       '').toString().toLowerCase();
                                    final isAdvance = sourceType == 'advance' || type == 'advance_settlement';
                                    
                                    if (isAdvance) {
                                      // Try to get advance_id from metadata or generalExpense
                                      String? advanceId;
                                      if (t['metadata']?['advance_id'] != null) {
                                        advanceId = t['metadata']?['advance_id'].toString();
                                      } else if (t['generalExpense']?['advance_id'] != null) {
                                        advanceId = t['generalExpense']?['advance_id'].toString();
                                      } else {
                                        // If advance_id not found, try to fetch expense detail first
                                        final expId = (t['reference_id'] ?? '').toString();
                                        if (expId.isNotEmpty) {
                                          // For now, navigate to expense detail
                                          // In a real scenario, you might want to fetch expense detail first
                                          // to get the advance_id, then navigate to advance detail
                                          Navigator.of(context).push(
                                            MaterialPageRoute(
                                              builder: (_) =>
                                                  FinanceWalletExpenseDetailScreen(
                                                    expenseUuid: expId,
                                                  ),
                                            ),
                                          );
                                          return;
                                        }
                                      }
                                      
                                      if (advanceId != null && advanceId.isNotEmpty) {
                                        Navigator.of(context).push(
                                          MaterialPageRoute(
                                            builder: (_) => FinanceAdvanceDetailScreen(
                                              advanceId: advanceId!,
                                            ),
                                          ),
                                        );
                                      } else {
                                        // Fallback to expense detail if advanceId not found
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
                                      }
                                    } else {
                                      // Not from advance, navigate to expense detail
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
            );
  }
}
