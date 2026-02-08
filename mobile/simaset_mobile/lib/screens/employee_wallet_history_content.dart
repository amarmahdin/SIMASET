import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import 'finance_wallet_topup_detail.dart';
import 'finance_wallet_expenses.dart';
import 'finance_advance_detail.dart';

class EmployeeWalletHistoryContent extends StatefulWidget {
  final bool initialShowAll;
  final String initialFilter;
  const EmployeeWalletHistoryContent({
    super.key,
    this.initialShowAll = false,
    this.initialFilter = 'all',
  });

  @override
  State<EmployeeWalletHistoryContent> createState() =>
      _EmployeeWalletHistoryContentState();
}

class _EmployeeWalletHistoryContentState
    extends State<EmployeeWalletHistoryContent> {
  bool _loading = false;
  List<dynamic> _transactions = [];
  String? _error;
  late String _filter;
  late bool _showAll;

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
    _filter = widget.initialFilter;
    _showAll = widget.initialShowAll;
    ensureApiInitialized();
    _loadTransactions();
  }

  @override
  void didUpdateWidget(EmployeeWalletHistoryContent oldWidget) {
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
      final res = await dio.get('/wallet');
      List<dynamic> items = [];
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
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

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Column(
      children: [
        // Content
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _error != null
              ? Center(child: Text(_error!))
              : RefreshIndicator(
                  onRefresh: _loadTransactions,
                  child: _buildList(theme),
                ),
        ),
      ],
    );
  }

  Widget _buildList(ThemeData theme) {
    final filteredAll = _transactions.where((x) {
      final m = x as Map<String, dynamic>;
      final type = (m['transaction_type'] ?? '').toString();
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

    if (filteredAll.isEmpty) {
      return Center(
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
      );
    }

    final visible = _showAll ? filteredAll : filteredAll.take(10).toList();

    return ListView.builder(
      physics: const AlwaysScrollableScrollPhysics(),
      padding: const EdgeInsets.all(12),
      itemCount: visible.length,
      itemBuilder: (ctx, i) {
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
            onTap: () async {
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
                // Cek apakah menggunakan advance
                final metadata = t['metadata'];
                final sourceType = metadata is Map 
                    ? (metadata['sourceType'] ?? '').toString().toLowerCase()
                    : '';
                
                // Cek juga di generalExpense jika ada
                final generalExpense = t['generalExpense'];
                final expenseSourceType = generalExpense is Map
                    ? (generalExpense['source_type'] ?? '').toString().toLowerCase()
                    : '';
                
                final isAdvance = sourceType == 'advance' || expenseSourceType == 'advance';
                
                if (isAdvance) {
                  // Coba ambil advance_id dari generalExpense atau metadata
                  String? advanceId;
                  
                  if (generalExpense is Map) {
                    final advId = generalExpense['advance_id'];
                    if (advId != null) {
                      advanceId = advId.toString();
                    }
                  }
                  
                  if (advanceId == null || advanceId.isEmpty) {
                    // Jika tidak ada advance_id, coba fetch detail expense untuk mendapatkan advance_id
                    final expId = (t['reference_id'] ?? '').toString();
                    if (expId.isNotEmpty) {
                      try {
                        final res = await dio.get('/wallet/expense/$expId');
                        if (!mounted) return;
                        if (res.data is Map) {
                          final data = res.data['data'] ?? res.data;
                          final advId = data['advance_id'];
                          if (advId != null) {
                            advanceId = advId.toString();
                          }
                        }
                      } catch (e) {
                        debugPrint('Error fetching expense detail: $e');
                      }
                    }
                  }
                  
                  // Jika masih tidak ada advance_id, coba ambil dari reference_id jika transaction_type adalah advance_settlement
                  if ((advanceId == null || advanceId.isEmpty) && type == 'advance_settlement') {
                    final refId = (t['reference_id'] ?? '').toString();
                    if (refId.isNotEmpty) {
                      // Untuk advance_settlement, reference_id mungkin mengarah ke advance
                      // Tapi biasanya mengarah ke expense, jadi kita skip
                    }
                  }
                  
                  // Jika ada advance_id, navigasi ke detail advance
                  if (advanceId != null && advanceId.isNotEmpty) {
                    if (!mounted) return;
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => FinanceAdvanceDetailScreen(
                          advanceId: advanceId!,
                        ),
                      ),
                    );
                  } else {
                    // Jika tidak ada advance_id, navigasi ke detail expense
                    final expId = (t['reference_id'] ?? '').toString();
                    if (expId.isNotEmpty) {
                      if (!mounted) return;
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => FinanceWalletExpenseDetailScreen(
                            expenseUuid: expId,
                          ),
                        ),
                      );
                    }
                  }
                } else {
                  // Jika bukan advance, navigasi ke detail expense
                  final expId = (t['reference_id'] ?? '').toString();
                  if (expId.isNotEmpty) {
                    if (!mounted) return;
                    Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => FinanceWalletExpenseDetailScreen(
                          expenseUuid: expId,
                        ),
                      ),
                    );
                  }
                }
              } else if (type == 'advance_release') {
                final advId = (t['reference_id'] ?? '').toString();
                if (advId.isNotEmpty) {
                  if (!mounted) return;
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
    );
  }
}
