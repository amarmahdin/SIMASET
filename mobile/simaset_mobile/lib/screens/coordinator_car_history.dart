import 'package:flutter/material.dart';
import 'coordinator_inspection_history_content.dart';
import 'coordinator_return_history_content.dart';
import 'dashboard.dart';

class CoordinatorCarHistoryScreen extends StatefulWidget {
  final bool forceReturnToAdmin;
  const CoordinatorCarHistoryScreen({
    super.key,
    this.forceReturnToAdmin = false,
  });

  @override
  State<CoordinatorCarHistoryScreen> createState() => _CoordinatorCarHistoryScreenState();
}

class _CoordinatorCarHistoryScreenState extends State<CoordinatorCarHistoryScreen>
    with SingleTickerProviderStateMixin {
  late TabController _tabController;
  final ValueNotifier<bool> _inspectionShowAll = ValueNotifier<bool>(false);
  final ValueNotifier<bool> _returnShowAll = ValueNotifier<bool>(false);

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
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Riwayat Mobil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () {
            if (widget.forceReturnToAdmin) {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute(builder: (_) => const Dashboard()),
                (route) => false,
              );
            } else {
              Navigator.of(context).pop();
            }
          },
        ),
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
        actions: [
          ValueListenableBuilder<bool>(
            valueListenable: _tabController.index == 0
                ? _inspectionShowAll
                : _returnShowAll,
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
      ),
      body: TabBarView(
        controller: _tabController,
        children: [
          ValueListenableBuilder<bool>(
            valueListenable: _inspectionShowAll,
            builder: (context, showAll, _) {
              return CoordinatorInspectionHistoryContent(
                initialShowAll: showAll,
              );
            },
          ),
          ValueListenableBuilder<bool>(
            valueListenable: _returnShowAll,
            builder: (context, showAll, _) {
              return CoordinatorReturnHistoryContent(
                initialShowAll: showAll,
              );
            },
          ),
        ],
      ),
    );
  }
}

