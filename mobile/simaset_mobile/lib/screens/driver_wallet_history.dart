import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import '../utils/export_utils.dart' show formatRupiah, formatDateForExport, exportToExcel, exportToPdf;
import 'driver_wallet_history_content.dart';
import 'driver_reimburse_history_content.dart';
import 'driver_car_history.dart';
import 'dashboard_driver.dart';
import 'profile.dart';

class DriverWalletHistoryScreen extends StatefulWidget {
  const DriverWalletHistoryScreen({super.key});

  @override
  State<DriverWalletHistoryScreen> createState() =>
      _DriverWalletHistoryScreenState();
}

class _DriverWalletHistoryScreenState extends State<DriverWalletHistoryScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  // Wallet states
  bool _showAllWallet = false;
  String _walletFilter = 'all';
  final ValueNotifier<bool> _walletShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<String> _walletFilterNotifier = ValueNotifier<String>(
    'all',
  );
  // Advance states
  bool _showAllAdvance = false;
  final ValueNotifier<bool> _advanceShowAllNotifier = ValueNotifier<bool>(
    false,
  );
  // Reimburse states
  bool _showAllReimburse = false;
  String? _reimburseDayFilter;
  final ValueNotifier<bool> _reimburseShowAllNotifier = ValueNotifier<bool>(
    false,
  );
  final ValueNotifier<String?> _reimburseDayFilterNotifier =
      ValueNotifier<String?>(null);

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) {
        setState(() {
          // Reset showAll when switching tabs
          if (_tabController.index == 0) {
            _showAllReimburse = false;
            _reimburseShowAllNotifier.value = false;
            _showAllAdvance = false;
            _advanceShowAllNotifier.value = false;
          } else if (_tabController.index == 1) {
            _showAllWallet = false;
            _walletShowAllNotifier.value = false;
            _showAllAdvance = false;
            _advanceShowAllNotifier.value = false;
          } else if (_tabController.index == 2) {
            _showAllWallet = false;
            _walletShowAllNotifier.value = false;
            _showAllReimburse = false;
            _reimburseShowAllNotifier.value = false;
          }
          // Reset filters when switching tabs
          if (_tabController.previousIndex == 0 && _tabController.index != 0) {
            _walletFilter = 'all';
            _walletFilterNotifier.value = 'all';
          } else if (_tabController.previousIndex == 1 &&
              _tabController.index != 1) {
            _reimburseDayFilter = null;
            _reimburseDayFilterNotifier.value = null;
          } else if (_tabController.previousIndex == 2 &&
              _tabController.index != 2) {
            _walletFilter = 'all';
            _walletFilterNotifier.value = 'all';
            _reimburseDayFilter = null;
            _reimburseDayFilterNotifier.value = null;
          }
        });
      }
    });
  }

  @override
  void dispose() {
    _tabController.dispose();
    _walletShowAllNotifier.dispose();
    _walletFilterNotifier.dispose();
    _advanceShowAllNotifier.dispose();
    _reimburseShowAllNotifier.dispose();
    _reimburseDayFilterNotifier.dispose();
    super.dispose();
  }

  void _toggleShowAllWallet() {
    setState(() {
      _showAllWallet = !_showAllWallet;
      _walletShowAllNotifier.value = _showAllWallet;
    });
  }

  void _onWalletFilterChanged(String value) {
    setState(() {
      _walletFilter = value;
      _walletFilterNotifier.value = value;
    });
  }

  void _toggleShowAllAdvance() {
    setState(() {
      _showAllAdvance = !_showAllAdvance;
      _advanceShowAllNotifier.value = _showAllAdvance;
    });
  }

  void _toggleShowAllReimburse() {
    setState(() {
      _showAllReimburse = !_showAllReimburse;
      _reimburseShowAllNotifier.value = _showAllReimburse;
    });
  }

  void _onReimburseDayFilterChanged(String? value) {
    setState(() {
      _reimburseDayFilter = value == 'All' ? null : value;
      _reimburseDayFilterNotifier.value = _reimburseDayFilter;
    });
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

  Future<void> _exportWalletToExcel() async {
    try {
      final res = await dio.get('/wallet');
      List<dynamic> transactions = [];
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        transactions = data['transactions'] ?? [];
      } else if (res.data is List) {
        transactions = res.data as List<dynamic>;
      }

      // Filter by current filter
      final filtered = transactions.where((x) {
        final t = x as Map<String, dynamic>;
        final type = (t['transaction_type'] ?? '').toString();
        if (_walletFilter == 'topup') return type == 'topup';
        if (_walletFilter == 'spend') {
          return type == 'spend' || type == 'advance_settlement';
        }
        return true;
      }).toList();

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

  Future<void> _exportWalletToPdf() async {
    try {
      final res = await dio.get('/wallet');
      List<dynamic> transactions = [];
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        transactions = data['transactions'] ?? [];
      } else if (res.data is List) {
        transactions = res.data as List<dynamic>;
      }

      // Filter by current filter
      final filtered = transactions.where((x) {
        final t = x as Map<String, dynamic>;
        final type = (t['transaction_type'] ?? '').toString();
        if (_walletFilter == 'topup') return type == 'topup';
        if (_walletFilter == 'spend') {
          return type == 'spend' || type == 'advance_settlement';
        }
        return true;
      }).toList();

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
    return Scaffold(
      appBar: AppBar(
        title: const Text('Riwayat Dana'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        toolbarHeight: 48,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            if (Navigator.of(context).canPop()) {
              Navigator.of(context).pop();
            } else {
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const DriverDashboard()),
              (route) => false,
            );
            }
          },
        ),
        actions: [
          // Export dropdown for Wallet tab
          if (_tabController.index == 0)
            PopupMenuButton<String>(
              icon: const Icon(Icons.download),
              tooltip: 'Export',
              onSelected: (value) async {
                if (value == 'excel') {
                  await _exportWalletToExcel();
                } else if (value == 'pdf') {
                  await _exportWalletToPdf();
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
          // Filter for Wallet tab
          if (_tabController.index == 0)
            PopupMenuButton<String>(
              icon: const Icon(Icons.filter_list),
              tooltip: 'Filter',
              onSelected: _onWalletFilterChanged,
              itemBuilder: (context) => [
                PopupMenuItem(
                  value: 'all',
                  child: Row(
                    children: [
                      if ('all' == _walletFilter)
                        const Icon(
                          Icons.check,
                          size: 18,
                          color: Color(0xFF219150),
                        )
                      else
                        const SizedBox(width: 18),
                      const Text('Semua'),
                    ],
                  ),
                ),
                PopupMenuItem(
                  value: 'topup',
                  child: Row(
                    children: [
                      if ('topup' == _walletFilter)
                        const Icon(
                          Icons.check,
                          size: 18,
                          color: Color(0xFF219150),
                        )
                      else
                        const SizedBox(width: 18),
                      const Text('Top Up'),
                    ],
                  ),
                ),
                PopupMenuItem(
                  value: 'spend',
                  child: Row(
                    children: [
                      if ('spend' == _walletFilter)
                        const Icon(
                          Icons.check,
                          size: 18,
                          color: Color(0xFF219150),
                        )
                      else
                        const SizedBox(width: 18),
                      const Text('Spend'),
                    ],
                  ),
                ),
              ],
            ),
          // No filter menu for Advance tab in transaction mode
          // Filter for Reimburse tab
          if (_tabController.index == 2)
            PopupMenuButton<String>(
              icon: const Icon(Icons.filter_list),
              tooltip: 'Filter',
              onSelected: (value) => _onReimburseDayFilterChanged(value),
              itemBuilder: (context) {
                final daysOfWeek = [
                  {'All': 0},
                  {'Mon': 1},
                  {'Tue': 2},
                  {'Wed': 3},
                  {'Thu': 4},
                  {'Fri': 5},
                  {'Sat': 6},
                  {'Sun': 7},
                ];
                return daysOfWeek.map((day) {
                  final dayName = day.keys.first;
                  final isSelected =
                      (_reimburseDayFilter == null && dayName == 'All') ||
                      _reimburseDayFilter == dayName;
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
                }).toList();
              },
            ),
          // Icon sorting for all tabs
          if (_tabController.index == 0)
            IconButton(
              tooltip: 'Tampilkan semua',
              icon: Icon(
                _showAllWallet ? Icons.unfold_less : Icons.unfold_more,
              ),
              onPressed: _toggleShowAllWallet,
            ),
          if (_tabController.index == 1)
            IconButton(
              tooltip: 'Tampilkan semua',
              icon: Icon(
                _showAllAdvance ? Icons.unfold_less : Icons.unfold_more,
              ),
              onPressed: _toggleShowAllAdvance,
            ),
          if (_tabController.index == 2)
            IconButton(
              tooltip: 'Tampilkan semua',
              icon: Icon(
                _showAllReimburse ? Icons.unfold_less : Icons.unfold_more,
              ),
              onPressed: _toggleShowAllReimburse,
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
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
            unselectedLabelStyle: const TextStyle(fontSize: 13),
            tabs: const [
              Tab(text: 'Wallet'),
              Tab(text: 'Advance'),
              Tab(text: 'Reimburse'),
            ],
          ),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: () async {
          // Refresh semua tab content
          // Child content sudah punya RefreshIndicator sendiri
          // Tapi kita bisa trigger refresh dengan cara lain jika diperlukan
          await Future.delayed(const Duration(milliseconds: 100));
        },
        child: TabBarView(
          controller: _tabController,
          children: [
          ValueListenableBuilder<bool>(
            valueListenable: _walletShowAllNotifier,
            builder: (context, showAll, child) {
              return ValueListenableBuilder<String>(
                valueListenable: _walletFilterNotifier,
                builder: (context, filter, child) {
                  return DriverWalletHistoryContent(
                    initialShowAll: showAll,
                    initialFilter: filter,
                  );
                },
              );
            },
          ),
          ValueListenableBuilder<bool>(
            valueListenable: _advanceShowAllNotifier,
            builder: (context, showAll, child) {
              return DriverWalletHistoryContent(
                initialShowAll: showAll,
                initialFilter: 'all',
                onlyAdvance: true,
              );
            },
          ),
          ValueListenableBuilder<bool>(
            valueListenable: _reimburseShowAllNotifier,
            builder: (context, showAll, child) {
              return ValueListenableBuilder<String?>(
                valueListenable: _reimburseDayFilterNotifier,
                builder: (context, dayFilter, child) {
                  return DriverReimburseHistoryContent(
                    initialShowAll: showAll,
                    initialDayFilter: dayFilter,
                  );
                },
              );
            },
          ),
        ],
        ),
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: 2, // Wallet menu aktif
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (i) {
          if (i == 0) {
            // Home
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const DriverDashboard()),
            );
          } else if (i == 1) {
            // Inspeksi (riwayat inspeksi)
            Navigator.of(context).push(
              MaterialPageRoute(
                builder: (_) => const DriverCarHistoryScreen(),
              ),
            );
          } else if (i == 2) {
            // Wallet - stay here
          } else if (i == 3) {
            // Profil
            Navigator.of(context).push(
              MaterialPageRoute(builder: (_) => const ProfileScreen()),
            );
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(
            icon: Icon(Icons.history),
            label: 'Riwayat Car',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Wallet',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
