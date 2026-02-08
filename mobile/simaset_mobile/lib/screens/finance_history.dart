import 'package:flutter/material.dart';
import 'finance_wallet_history_content.dart';
import 'finance_advance_history_content.dart';
import 'dashboard_finance.dart';

class FinanceHistoryScreen extends StatefulWidget {
  final bool returnToFinanceDashboard;
  const FinanceHistoryScreen({
    super.key,
    this.returnToFinanceDashboard = true,
  });

  @override
  State<FinanceHistoryScreen> createState() => _FinanceHistoryScreenState();
}

class _FinanceHistoryScreenState extends State<FinanceHistoryScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  bool _showAllWallet = false;
  bool _showAllAdvance = false;
  String _walletFilter = 'all'; // all, topup, spend
  final ValueNotifier<bool> _walletShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<bool> _advanceShowAllNotifier = ValueNotifier<bool>(false);
  final ValueNotifier<String> _walletFilterNotifier = ValueNotifier<String>('all');

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    _tabController.addListener(() {
      if (!_tabController.indexIsChanging) {
        setState(() {});
      }
    });
  }

  @override
  void dispose() {
    _walletShowAllNotifier.dispose();
    _advanceShowAllNotifier.dispose();
    _walletFilterNotifier.dispose();
    _tabController.dispose();
    super.dispose();
  }

  void _onWalletFilterChanged(String filter) {
    setState(() {
      _walletFilter = filter;
      _walletFilterNotifier.value = filter;
    });
  }

  void _toggleShowAll() {
    if (_tabController.index == 0) {
      _showAllWallet = !_showAllWallet;
      _walletShowAllNotifier.value = _showAllWallet;
      setState(() {});
    } else {
      _showAllAdvance = !_showAllAdvance;
      _advanceShowAllNotifier.value = _showAllAdvance;
      setState(() {});
    }
  }

  bool get _currentShowAll {
    return _tabController.index == 0 ? _showAllWallet : _showAllAdvance;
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
          // Filter hanya untuk tab Wallet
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
          // Icon sorting untuk menampilkan semua data (10 data vs semua)
          IconButton(
            tooltip: 'Tampilkan semua',
            icon: Icon(_currentShowAll ? Icons.unfold_less : Icons.unfold_more),
            onPressed: _toggleShowAll,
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
            tabs: const [
              Tab(text: 'Wallet'),
              Tab(text: 'Advance'),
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
                  return FinanceWalletHistoryContent(
                    initialShowAll: showAll,
                    initialFilter: filter,
                    onShowAllChanged: (value) {
                      setState(() {
                        _showAllWallet = value;
                      });
                    },
                  );
                },
              );
            },
          ),
          ValueListenableBuilder<bool>(
            valueListenable: _advanceShowAllNotifier,
            builder: (context, showAll, child) {
              return FinanceAdvanceHistoryContent(
                initialShowAll: showAll,
                onShowAllChanged: (value) {
                  setState(() {
                    _showAllAdvance = value;
                  });
                },
              );
            },
          ),
        ],
      ),
    );
  }
}

