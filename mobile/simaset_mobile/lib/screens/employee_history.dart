import 'package:flutter/material.dart';
import 'employee_wallet_history_content.dart';
import 'employee_advance_history_content.dart';
import 'employee_reimburse_history_content.dart';
import 'dashboard_employee.dart';
import 'pengajuan_add.dart';
import 'profile.dart';

class EmployeeHistoryScreen extends StatefulWidget {
  const EmployeeHistoryScreen({super.key});

  @override
  State<EmployeeHistoryScreen> createState() => _EmployeeHistoryScreenState();
}

class _EmployeeHistoryScreenState extends State<EmployeeHistoryScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  // Wallet states
  bool _showAllWallet = false;
  String _walletFilter = 'all';
  final ValueNotifier<bool> _walletShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<String> _walletFilterNotifier = ValueNotifier<String>('all');
  // Advance states
  bool _showAllAdvance = false;
  String _advanceFilter = 'all';
  final ValueNotifier<bool> _advanceShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<String> _advanceFilterNotifier = ValueNotifier<String>('all');
  // Reimburse states
  bool _showAllReimburse = false;
  String? _reimburseDayFilter;
  final ValueNotifier<bool> _reimburseShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<String?> _reimburseDayFilterNotifier = ValueNotifier<String?>(null);

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) {
        setState(() {
          // Reset showAll when switching tabs
          if (_tabController.index == 0) {
            _showAllAdvance = false;
            _showAllReimburse = false;
            _advanceShowAllNotifier.value = false;
            _reimburseShowAllNotifier.value = false;
          } else if (_tabController.index == 1) {
            _showAllWallet = false;
            _showAllReimburse = false;
            _walletShowAllNotifier.value = false;
            _reimburseShowAllNotifier.value = false;
          } else if (_tabController.index == 2) {
            _showAllWallet = false;
            _showAllAdvance = false;
            _walletShowAllNotifier.value = false;
            _advanceShowAllNotifier.value = false;
          }
          // Reset filters when switching tabs
          if (_tabController.previousIndex == 0 && _tabController.index != 0) {
            _walletFilter = 'all';
            _walletFilterNotifier.value = 'all';
          } else if (_tabController.previousIndex == 1 && _tabController.index != 1) {
            _advanceFilter = 'all';
            _advanceFilterNotifier.value = 'all';
          } else if (_tabController.previousIndex == 2 && _tabController.index != 2) {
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
    _advanceFilterNotifier.dispose();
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

  void _onAdvanceFilterChanged(String value) {
    setState(() {
      _advanceFilter = value;
      _advanceFilterNotifier.value = value;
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

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Riwayat'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        toolbarHeight: 48,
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
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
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
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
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
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
                      else
                        const SizedBox(width: 18),
                      const Text('Spend'),
                    ],
                  ),
                ),
              ],
            ),
          // Filter for Advance tab
          if (_tabController.index == 1)
            PopupMenuButton<String>(
              icon: const Icon(Icons.filter_list),
              tooltip: 'Filter',
              onSelected: _onAdvanceFilterChanged,
              itemBuilder: (context) => [
                PopupMenuItem(
                  value: 'all',
                  child: Row(
                    children: [
                      if ('all' == _advanceFilter)
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
                      else
                        const SizedBox(width: 18),
                      const Text('Semua'),
                    ],
                  ),
                ),
                PopupMenuItem(
                  value: 'pending',
                  child: Row(
                    children: [
                      if ('pending' == _advanceFilter)
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
                      else
                        const SizedBox(width: 18),
                      const Text('Pending'),
                    ],
                  ),
                ),
                PopupMenuItem(
                  value: 'approved',
                  child: Row(
                    children: [
                      if ('approved' == _advanceFilter)
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
                      else
                        const SizedBox(width: 18),
                      const Text('Approved'),
                    ],
                  ),
                ),
                PopupMenuItem(
                  value: 'rejected',
                  child: Row(
                    children: [
                      if ('rejected' == _advanceFilter)
                        const Icon(Icons.check, size: 18, color: Color(0xFF219150))
                      else
                        const SizedBox(width: 18),
                      const Text('Rejected'),
                    ],
                  ),
                ),
              ],
            ),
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
                  final isSelected = (_reimburseDayFilter == null && dayName == 'All') ||
                      _reimburseDayFilter == dayName;
                  return PopupMenuItem<String>(
                    value: dayName,
                    child: Row(
                      children: [
                        if (isSelected)
                          const Icon(Icons.check, size: 18, color: Color(0xFF219150))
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
              icon: Icon(_showAllWallet ? Icons.unfold_less : Icons.unfold_more),
              onPressed: _toggleShowAllWallet,
            ),
          if (_tabController.index == 1)
            IconButton(
              tooltip: 'Tampilkan semua',
              icon: Icon(_showAllAdvance ? Icons.unfold_less : Icons.unfold_more),
              onPressed: _toggleShowAllAdvance,
            ),
          if (_tabController.index == 2)
            IconButton(
              tooltip: 'Tampilkan semua',
              icon: Icon(_showAllReimburse ? Icons.unfold_less : Icons.unfold_more),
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
            labelStyle: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600),
            unselectedLabelStyle: const TextStyle(fontSize: 13),
            tabs: const [
              Tab(text: 'Wallet'),
              Tab(text: 'Advance'),
              Tab(text: 'Reimburse'),
            ],
          ),
        ),
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          ValueListenableBuilder<bool>(
            valueListenable: _walletShowAllNotifier,
            builder: (context, showAll, child) {
              return ValueListenableBuilder<String>(
                valueListenable: _walletFilterNotifier,
                builder: (context, filter, child) {
                  return EmployeeWalletHistoryContent(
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
              return ValueListenableBuilder<String>(
                valueListenable: _advanceFilterNotifier,
                builder: (context, filter, child) {
                  return EmployeeAdvanceHistoryContent(
                    initialShowAll: showAll,
                    initialFilter: filter,
                  );
                },
              );
            },
          ),
          ValueListenableBuilder<bool>(
            valueListenable: _reimburseShowAllNotifier,
            builder: (context, showAll, child) {
              return ValueListenableBuilder<String?>(
                valueListenable: _reimburseDayFilterNotifier,
                builder: (context, dayFilter, child) {
                  return EmployeeReimburseHistoryContent(
                    initialShowAll: showAll,
                    initialDayFilter: dayFilter,
                  );
                },
              );
            },
          ),
        ],
      ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: 2, // Wallet menu aktif (tapi ini halaman history gabungan)
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (i) {
          if (i == 0) {
            // Home
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
              (route) => false,
            );
          } else if (i == 1) {
            // Pengajuan - navigate to pengajuan add form
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const PengajuanAddScreen()),
              (route) => false,
            );
          } else if (i == 2) {
            // Wallet - sudah di halaman history dengan TabBar, tidak perlu navigasi
            // Do nothing
          } else if (i == 3) {
            // Profil
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const ProfileScreen()),
              (route) => false,
            );
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
          BottomNavigationBarItem(
            icon: Icon(Icons.receipt_long),
            label: 'Pengajuan',
          ),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Wallet',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profil'),
        ],
      ),
    );
  }
}

