import 'package:flutter/material.dart';
import 'driver_inspection_history_content.dart';
import 'driver_return_history_content.dart';
import 'dashboard_driver.dart';
import 'driver_wallet_history.dart';
import 'profile.dart';

class DriverCarHistoryScreen extends StatefulWidget {
  const DriverCarHistoryScreen({super.key});

  @override
  State<DriverCarHistoryScreen> createState() => _DriverCarHistoryScreenState();
}

class _DriverCarHistoryScreenState extends State<DriverCarHistoryScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final ValueNotifier<bool> _inspectionShowAll = ValueNotifier<bool>(false);
  final ValueNotifier<bool> _returnShowAll = ValueNotifier<bool>(false);
  int _selectedIndex = 1; // Riwayat Car aktif

  void _handleBack(BuildContext context) {
    // Selalu arahkan ke dashboard driver (hindari kembali ke wallet)
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => DriverDashboard()),
      (route) => false,
    );
  }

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
    _tabController.dispose();
    _inspectionShowAll.dispose();
    _returnShowAll.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return WillPopScope(
      onWillPop: () async {
        _handleBack(context);
        return false;
      },
      child: Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
          title: const Text('Riwayat Car'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
            onPressed: () {
              _handleBack(context);
            },
        ),
        actions: [
          ValueListenableBuilder<bool>(
              valueListenable:
                  _tabController.index == 0 ? _inspectionShowAll : _returnShowAll,
            builder: (context, showAll, _) {
              return IconButton(
                icon: Icon(showAll ? Icons.unfold_less : Icons.unfold_more),
                tooltip: showAll ? 'Tampilkan 10 data' : 'Tampilkan semua',
                onPressed: () {
                    if (_tabController.index == 0) {
                  _inspectionShowAll.value = !_inspectionShowAll.value;
                    } else {
                      _returnShowAll.value = !_returnShowAll.value;
                    }
                },
              );
            },
          ),
        ],
          bottom: PreferredSize(
            preferredSize: const Size.fromHeight(48),
            child: TabBar(
              controller: _tabController,
              indicatorColor: Colors.white,
              labelColor: Colors.white,
              unselectedLabelColor: Colors.white70,
              tabs: const [
                Tab(text: 'Inspeksi'),
                Tab(text: 'Return'),
              ],
            ),
          ),
      ),
        body: TabBarView(
          controller: _tabController,
          children: [
            ValueListenableBuilder<bool>(
        valueListenable: _inspectionShowAll,
        builder: (context, showAll, _) {
          return DriverInspectionHistoryContent(
            initialShowAll: showAll,
          );
        },
            ),
            ValueListenableBuilder<bool>(
              valueListenable: _returnShowAll,
              builder: (context, showAll, _) {
                return DriverReturnHistoryContent(
                  initialShowAll: showAll,
                );
              },
            ),
          ],
        ),
        bottomNavigationBar: BottomNavigationBar(
          type: BottomNavigationBarType.fixed,
          currentIndex: _selectedIndex,
          selectedItemColor: const Color(0xFF219150),
          unselectedItemColor: Colors.grey[500],
          onTap: (index) {
            if (index == 0) {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const DriverDashboard()),
                (route) => false,
              );
            } else if (index == 1) {
              // stay here
            } else if (index == 2) {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(
                  builder: (_) => const DriverWalletHistoryScreen(),
                ),
                (route) => false,
              );
            } else if (index == 3) {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const ProfileScreen()),
                (route) => false,
              );
            }
          },
          items: const [
            BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Home'),
            BottomNavigationBarItem(icon: Icon(Icons.history), label: 'Riwayat Car'),
            BottomNavigationBarItem(
              icon: Icon(Icons.account_balance_wallet),
              label: 'Wallet',
            ),
            BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
          ],
        ),
      ),
    );
  }
}

