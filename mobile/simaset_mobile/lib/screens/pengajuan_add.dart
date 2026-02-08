import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:intl/intl.dart';
import 'package:dio/dio.dart';
import 'dart:io' show Platform;
import '../services/api.dart';
import 'pengajuan_detail.dart';
import 'dashboard.dart';
import 'dashboard_employee.dart';
import 'pengajuan.dart';
import 'employee_history.dart';
import 'profile.dart';

class PengajuanAddScreen extends StatefulWidget {
  final String? pengajuanId; // For edit mode (when rejected)

  const PengajuanAddScreen({super.key, this.pengajuanId});

  @override
  State<PengajuanAddScreen> createState() => _PengajuanAddScreenState();
}

class _PengajuanAddScreenState extends State<PengajuanAddScreen> {
  final _formKey = GlobalKey<FormState>();
  final PageController _pageController = PageController(viewportFraction: 0.8);

  bool _loading = false;
  bool _submitting = false;

  List<dynamic> _mobils = [];
  List<dynamic> _employees = [];

  String? _mobilId;
  Map<String, dynamic>? _selectedMobil;
  int _currentPageIndex = 0;
  bool _isEmployee = false;
  DateTime? _borrowedDate;
  TimeOfDay? _borrowedTime;
  DateTime? _returnedDate;
  TimeOfDay? _returnedTime;
  final _destinationCtrl = TextEditingController();
  final _purposeCtrl = TextEditingController();
  List<Map<String, String>> _passengers = [
    {'type': '', 'userId': '', 'name': '', 'nip': ''},
  ];

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadData().then((_) {
      if (widget.pengajuanId != null && mounted) {
        _loadExistingPengajuan();
      }
    });
  }

  Future<void> _loadExistingPengajuan() async {
    try {
      debugPrint('🔄 Loading existing pengajuan: ${widget.pengajuanId}');
      final response = await dio.get('/pengajuan/${widget.pengajuanId}');
      if (response.statusCode == 200 && mounted) {
        final pengajuan = response.data;
        debugPrint('📦 Pengajuan data: ${pengajuan['passengers']}');

        // Wait for employees to be loaded first
        if (_employees.isEmpty) {
          debugPrint('⏳ Waiting for employees to load...');
          await Future.delayed(const Duration(milliseconds: 500));
          // Continue even if still empty to avoid blocking
        }

        setState(() {
          // Destination
          _destinationCtrl.text = pengajuan['destination']?.toString() ?? '';

          // Set borrowed date/time
          if (pengajuan['borrowed_at_plan'] != null) {
            try {
              final dt = DateTime.parse(
                pengajuan['borrowed_at_plan'],
              ).toLocal();
              _borrowedDate = dt;
              _borrowedTime = TimeOfDay.fromDateTime(dt);
            } catch (_) {}
          }

          // Set returned date/time
          if (pengajuan['returned_at_plan'] != null) {
            try {
              final dt = DateTime.parse(
                pengajuan['returned_at_plan'],
              ).toLocal();
              _returnedDate = dt;
              _returnedTime = TimeOfDay.fromDateTime(dt);
            } catch (_) {}
          }

          _purposeCtrl.text = pengajuan['purpose'] ?? '';

          // Load passengers based on existing data (not car capacity)
          if (pengajuan['passengers'] != null &&
              pengajuan['passengers'] is List) {
            final passengers = pengajuan['passengers'] as List;
            debugPrint('👥 Loading ${passengers.length} passengers');

            _passengers = passengers.map<Map<String, String>>((p) {
              final passengerType = p['type']?.toString() ?? '';
              final userId = p['userId']?.toString() ?? '';
              if (passengerType == 'guest' || userId.isEmpty) {
                return {
                  'userId': 'guest',
                  'name': p['name']?.toString() ?? '',
                  'nip': p['nip']?.toString() ?? '',
                };
              }
              // Resolve user info from employees list if available
              final empIndex = _employees.indexWhere(
                (e) => (e['uuid'] ?? e['id'])?.toString() == userId,
              );
              if (empIndex >= 0) {
                final emp = _employees[empIndex] as Map<String, dynamic>;
                return {
                  'userId': userId,
                  'name':
                      emp['name']?.toString() ?? p['name']?.toString() ?? '',
                  'nip': emp['nip']?.toString() ?? p['nip']?.toString() ?? '',
                };
              }
              return {
                'userId': userId,
                'name': p['name']?.toString() ?? '',
                'nip': p['nip']?.toString() ?? '',
              };
            }).toList();

            debugPrint('✅ Passengers loaded: $_passengers');
          } else {
            debugPrint('⚠️ No passengers data, generating empty list');
            _passengers = [
              {'userId': '', 'name': '', 'nip': ''},
            ];
          }

          // Ignore mobil selection in mobile (Employee tidak memilih mobil)
        });
      }
    } catch (e) {
      debugPrint('❌ Error loading existing pengajuan: $e');
    }
  }

  @override
  void dispose() {
    _destinationCtrl.dispose();
    _purposeCtrl.dispose();
    _pageController.dispose();
    super.dispose();
  }

  Future<void> _loadData() async {
    setState(() => _loading = true);
    try {
      final mob = await dio.get('/mobils/available');
      final emp = await dio.get('/users/employees/for-request');
      final me = await dio.get('/me');

      if (!mounted) return;
      setState(() {
        _mobils = (mob.data is List) ? mob.data : [];
        _employees = (emp.data is List) ? emp.data : [];
        String roleRaw = '';
        if (me.data is Map) {
          final m = me.data as Map<String, dynamic>;
          roleRaw = (m['Role']?['name'] ?? m['jabatan'] ?? m['role'] ?? '')
              .toString();
        }
        _isEmployee =
            roleRaw.toLowerCase() == 'employee' ||
            roleRaw.toLowerCase() == 'karyawan';

        // Set default selected mobil if available (only if not in edit mode)
        if (!_isEmployee && _mobils.isNotEmpty && widget.pengajuanId == null) {
          _currentPageIndex = 0;
          _selectedMobil = _mobils[0] as Map<String, dynamic>?;
          _mobilId = _selectedMobil?['uuid']?.toString();

          // Reset passengers based on selected mobil (only for new pengajuan)
          if (!_isEmployee && _selectedMobil != null) {
            final kapasitas = _selectedMobil!['kapasitas_kursi'] ?? 0;
            _passengers = List.generate(
              kapasitas,
              (_) => {'type': '', 'userId': '', 'name': '', 'nip': ''},
            );
          }
        }
      });
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Gagal memuat data')));
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onPageChanged(int index) {
    setState(() {
      _currentPageIndex = index;
      final newMobil = _mobils[index] as Map<String, dynamic>?;
      final newMobilId = newMobil?['uuid']?.toString();

      // Only reset passengers if mobil actually changed (not during initial load)
      if (_mobilId != null && _mobilId != newMobilId) {
        _selectedMobil = newMobil;
        _mobilId = newMobilId;

        // Reset passengers dan generate ulang berdasarkan kapasitas
        _passengers = [];
        if (_selectedMobil != null) {
          final kapasitas = _selectedMobil!['kapasitas_kursi'] ?? 0;
          _passengers = List.generate(
            kapasitas,
            (_) => {'type': '', 'userId': '', 'name': '', 'nip': ''},
          );
        }
      } else {
        // Mobil didn't change, just update selection
        _selectedMobil = newMobil;
        _mobilId = newMobilId;
      }
    });
  }

  void _onPassengerTypeChanged(int index, String? value) {
    setState(() {
      _passengers[index]['type'] = value ?? '';
      if (value == 'guest') {
        _passengers[index]['userId'] = 'guest';
        _passengers[index]['name'] = '';
        _passengers[index]['nip'] = '';
      } else if (value != null && value.isNotEmpty) {
        final emp = _employees.firstWhere(
          (e) => e['uuid'] == value,
          orElse: () => null,
        );
        if (emp != null) {
          _passengers[index]['userId'] = emp['uuid'];
          _passengers[index]['name'] = emp['name'];
          _passengers[index]['nip'] = emp['nip'];
        }
      } else {
        _passengers[index]['userId'] = '';
        _passengers[index]['name'] = '';
        _passengers[index]['nip'] = '';
      }
    });
  }

  void _onGuestNameChanged(int index, String value) {
    setState(() {
      _passengers[index]['name'] = value;
    });
  }

  void _addPassenger() {
    setState(() {
      _passengers.add({'type': '', 'userId': '', 'name': '', 'nip': ''});
    });
  }

  void _removePassenger(int index) {
    setState(() {
      if (_passengers.length > 1) {
        _passengers.removeAt(index);
      }
    });
  }

  Future<void> _pickDate(BuildContext ctx, bool isBorrowed) async {
    final picked = await showDatePicker(
      context: ctx,
      initialDate: isBorrowed
          ? _borrowedDate ?? DateTime.now()
          : _returnedDate ?? _borrowedDate ?? DateTime.now(),
      firstDate: DateTime.now().subtract(const Duration(days: 1)),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (picked != null) {
      setState(() {
        if (isBorrowed) {
          _borrowedDate = picked;
        } else {
          _returnedDate = picked;
        }
      });
    }
  }

  Future<void> _pickTime(BuildContext ctx, bool isBorrowed) async {
    final picked = await showTimePicker(
      context: ctx,
      initialTime: isBorrowed
          ? _borrowedTime ?? TimeOfDay.now()
          : _returnedTime ?? TimeOfDay.now(),
      initialEntryMode: TimePickerEntryMode.input,
    );
    if (picked != null) {
      setState(() {
        if (isBorrowed) {
          _borrowedTime = picked;
        } else {
          _returnedTime = picked;
        }
      });
    }
  }

  String? _validateForm() {
    if (_borrowedDate == null || _borrowedTime == null) {
      return 'Masukkan waktu pinjam';
    }
    if (_returnedDate == null || _returnedTime == null) {
      return 'Masukkan waktu kembali';
    }

    final borrowed = DateTime(
      _borrowedDate!.year,
      _borrowedDate!.month,
      _borrowedDate!.day,
      _borrowedTime!.hour,
      _borrowedTime!.minute,
    );
    final returned = DateTime(
      _returnedDate!.year,
      _returnedDate!.month,
      _returnedDate!.day,
      _returnedTime!.hour,
      _returnedTime!.minute,
    );

    if (returned.isBefore(borrowed) || returned.isAtSameMomentAs(borrowed)) {
      return 'Waktu kembali harus setelah waktu pinjam';
    }
    if (_destinationCtrl.text.trim().isEmpty) {
      return 'Masukkan destinasi';
    }
    if (_purposeCtrl.text.trim().isEmpty) {
      return 'Masukkan keperluan';
    }

    // Validate passengers
    bool hasPassenger = false;
    for (int i = 0; i < _passengers.length; i++) {
      final p = _passengers[i];
      if (p['userId']?.isNotEmpty == true && p['userId'] != 'guest') {
        hasPassenger = true;
      } else if (p['userId'] == 'guest' &&
          p['name']?.trim().isNotEmpty == true) {
        hasPassenger = true;
      }
    }
    if (!hasPassenger) {
      return 'Tambahkan minimal satu penumpang';
    }

    return null;
  }

  Future<void> _submit() async {
    // If pengajuanId exists, use PUT (update), otherwise POST (create)
    final isEditMode = widget.pengajuanId != null;
    final error = _validateForm();
    if (error != null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(error)));
      return;
    }

    // Confirmation dialog
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(isEditMode ? 'Update Pengajuan' : 'Tambah Pengajuan'),
        content: Text(
          isEditMode
              ? 'Apakah Anda yakin ingin mengupdate pengajuan peminjaman mobil ini?'
              : 'Apakah Anda yakin ingin menambahkan pengajuan peminjaman mobil ini?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(ctx).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF219150),
            ),
            child: Text(isEditMode ? 'Update' : 'Tambah'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    setState(() => _submitting = true);
    try {
      final borrowed = DateTime(
        _borrowedDate!.year,
        _borrowedDate!.month,
        _borrowedDate!.day,
        _borrowedTime!.hour,
        _borrowedTime!.minute,
      );
      final returned = DateTime(
        _returnedDate!.year,
        _returnedDate!.month,
        _returnedDate!.day,
        _returnedTime!.hour,
        _returnedTime!.minute,
      );

      final passengers = _passengers
          .where(
            (p) =>
                p['userId']?.isNotEmpty == true &&
                (p['userId'] != 'guest' ||
                    p['name']?.trim().isNotEmpty == true),
          )
          .map((p) {
            if (p['userId'] == 'guest') {
              return {
                'type': 'guest',
                'userId': null,
                'name': p['name'],
                'nip': '',
              };
            } else {
              return {
                'type': 'user',
                'userId': p['userId'],
                'name': p['name'],
                'nip': p['nip'] ?? '',
              };
            }
          })
          .toList();

      final data = {
        'borrowed_at_plan': borrowed.toIso8601String(),
        'returned_at_plan': returned.toIso8601String(),
        'destination': _destinationCtrl.text.trim(),
        'purpose': _purposeCtrl.text.trim(),
        'passengers': passengers,
      };

      if (isEditMode) {
        await dio.put('/pengajuan/${widget.pengajuanId}', data: data);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Pengajuan berhasil diupdate dan dikirim kembali ke HRD',
            ),
          ),
        );
        // Navigate to pengajuan detail instead of going back
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(
            builder: (_) =>
                PengajuanDetailScreen(pengajuanId: widget.pengajuanId!),
          ),
          (route) =>
              route.isFirst, // Keep only the first route (dashboard/home)
        );
      } else {
        await dio.post('/pengajuan', data: data);
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Pengajuan berhasil ditambahkan')),
        );
        Navigator.of(context).pop(true);
      }
    } catch (e) {
      if (!mounted) return;
      String errorMsg = 'Gagal menambahkan pengajuan';
      if (e is DioException && e.response?.data is Map) {
        errorMsg = e.response!.data['msg'] ?? errorMsg;
      }
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(errorMsg)));
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: Text(
          widget.pengajuanId != null ? 'Edit Pengajuan' : 'Tambah Pengajuan',
        ),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: _navigateBackByRole,
        ),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Pilih Mobil dengan swipe (sembunyikan untuk Employee)
                    if (!_isEmployee && _mobils.isNotEmpty) ...[
                      const _Label(text: 'Pilih Mobil', required: true),
                      SizedBox(
                        height: 260,
                        child: Stack(
                          children: [
                            PageView.builder(
                              controller: _pageController,
                              onPageChanged: _onPageChanged,
                              itemCount: _mobils.length,
                              itemBuilder: (ctx, index) {
                                return AnimatedBuilder(
                                  animation: _pageController,
                                  builder: (context, child) {
                                    double value = 1.0;
                                    if (_pageController
                                        .position
                                        .haveDimensions) {
                                      value = _pageController.page! - index;
                                      value = (1 - (value.abs() * 0.3)).clamp(
                                        0.0,
                                        1.0,
                                      );
                                    }

                                    final mobil =
                                        _mobils[index] as Map<String, dynamic>;
                                    final isSelected =
                                        index == _currentPageIndex;

                                    return Transform.scale(
                                      scale: value,
                                      child: Container(
                                        margin: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                        ),
                                        child: Column(
                                          children: [
                                            // Car image
                                            Opacity(
                                              opacity: value.clamp(0.5, 1.0),
                                              child: SizedBox(
                                                width: 200,
                                                height: 150,
                                                child:
                                                    mobil['url'] != null &&
                                                        mobil['url']
                                                            .toString()
                                                            .isNotEmpty
                                                    ? ClipRRect(
                                                        borderRadius:
                                                            BorderRadius.circular(
                                                              12,
                                                            ),
                                                        child: Image.network(
                                                          () {
                                                            String imageUrl =
                                                                mobil['url']
                                                                    .toString();
                                                            if (imageUrl
                                                                    .isNotEmpty &&
                                                                !kIsWeb &&
                                                                Platform
                                                                    .isAndroid) {
                                                              imageUrl = imageUrl
                                                                  .replaceFirst(
                                                                    'http://localhost',
                                                                    'http://10.0.2.2',
                                                                  );
                                                            }
                                                            return imageUrl;
                                                          }(),
                                                          fit: BoxFit.contain,
                                                          errorBuilder:
                                                              (
                                                                context,
                                                                error,
                                                                stackTrace,
                                                              ) {
                                                                return Container(
                                                                  decoration: BoxDecoration(
                                                                    color: Colors
                                                                        .grey
                                                                        .shade100,
                                                                    borderRadius:
                                                                        BorderRadius.circular(
                                                                          12,
                                                                        ),
                                                                  ),
                                                                  child: const Icon(
                                                                    Icons
                                                                        .directions_car,
                                                                    size: 60,
                                                                    color: Color(
                                                                      0xFF219150,
                                                                    ),
                                                                  ),
                                                                );
                                                              },
                                                        ),
                                                      )
                                                    : Container(
                                                        decoration: BoxDecoration(
                                                          color: Colors
                                                              .grey
                                                              .shade100,
                                                          borderRadius:
                                                              BorderRadius.circular(
                                                                12,
                                                              ),
                                                        ),
                                                        child: const Icon(
                                                          Icons.directions_car,
                                                          size: 60,
                                                          color: Color(
                                                            0xFF219150,
                                                          ),
                                                        ),
                                                      ),
                                              ),
                                            ),
                                            const SizedBox(height: 12),
                                            // Info text
                                            Text(
                                              mobil['nama'] ?? '-',
                                              style: TextStyle(
                                                fontWeight: FontWeight.bold,
                                                fontSize: 16,
                                                color: isSelected
                                                    ? const Color(0xFF219150)
                                                    : Colors.black87,
                                              ),
                                              textAlign: TextAlign.center,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                            const SizedBox(height: 4),
                                            Text(
                                              '${mobil['merk'] ?? ''} ${mobil['tipe'] ?? ''}',
                                              style: TextStyle(
                                                fontSize: 13,
                                                color: Colors.grey[600],
                                              ),
                                              textAlign: TextAlign.center,
                                              maxLines: 1,
                                              overflow: TextOverflow.ellipsis,
                                            ),
                                            const SizedBox(height: 6),
                                            Row(
                                              mainAxisAlignment:
                                                  MainAxisAlignment.center,
                                              children: [
                                                Icon(
                                                  Icons.event_seat,
                                                  size: 16,
                                                  color: Colors.grey[600],
                                                ),
                                                const SizedBox(width: 4),
                                                Text(
                                                  '${mobil['kapasitas_kursi'] ?? 0} Kursi',
                                                  style: TextStyle(
                                                    fontSize: 12,
                                                    color: Colors.grey[600],
                                                    fontWeight: FontWeight.w500,
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ],
                                        ),
                                      ),
                                    );
                                  },
                                );
                              },
                            ),
                            // Navigation buttons
                            Positioned.fill(
                              child: Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  IconButton(
                                    onPressed: _currentPageIndex > 0
                                        ? () {
                                            _pageController.previousPage(
                                              duration: const Duration(
                                                milliseconds: 300,
                                              ),
                                              curve: Curves.easeInOut,
                                            );
                                          }
                                        : null,
                                    icon: Container(
                                      width: 40,
                                      height: 40,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: Colors.white,
                                        boxShadow: [
                                          BoxShadow(
                                            color: Colors.black.withValues(
                                              alpha: 0.1,
                                            ),
                                            blurRadius: 4,
                                            offset: const Offset(0, 2),
                                          ),
                                        ],
                                      ),
                                      child: const Icon(
                                        Icons.arrow_back_ios_new,
                                        color: Color(0xFF219150),
                                        size: 20,
                                      ),
                                    ),
                                  ),
                                  IconButton(
                                    onPressed:
                                        _currentPageIndex < _mobils.length - 1
                                        ? () {
                                            _pageController.nextPage(
                                              duration: const Duration(
                                                milliseconds: 300,
                                              ),
                                              curve: Curves.easeInOut,
                                            );
                                          }
                                        : null,
                                    icon: Container(
                                      width: 40,
                                      height: 40,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: Colors.white,
                                        boxShadow: [
                                          BoxShadow(
                                            color: Colors.black.withValues(
                                              alpha: 0.1,
                                            ),
                                            blurRadius: 4,
                                            offset: const Offset(0, 2),
                                          ),
                                        ],
                                      ),
                                      child: const Icon(
                                        Icons.arrow_forward_ios,
                                        color: Color(0xFF219150),
                                        size: 20,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      // Dots indicator
                      const SizedBox(height: 8),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: List.generate(
                          _mobils.length,
                          (index) => Container(
                            width: _currentPageIndex == index ? 24 : 8,
                            height: 8,
                            margin: const EdgeInsets.symmetric(horizontal: 2),
                            decoration: BoxDecoration(
                              borderRadius: BorderRadius.circular(4),
                              color: _currentPageIndex == index
                                  ? const Color(0xFF219150)
                                  : Colors.grey[300],
                            ),
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                    ] else if (!_isEmployee) ...[
                      Container(
                        height: 180,
                        margin: const EdgeInsets.only(bottom: 16),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: Colors.grey.shade300),
                        ),
                        child: const Center(
                          child: Text('Tidak ada mobil tersedia'),
                        ),
                      ),
                    ],

                    // Waktu Pinjam
                    const _Label(text: 'Waktu Pinjam', required: true),
                    Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            onTap: () => _pickDate(context, true),
                            child: InputDecorator(
                              decoration: InputDecoration(
                                hintText: 'Tanggal',
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                prefixIcon: const Icon(Icons.calendar_today),
                                suffixIcon: const Icon(Icons.arrow_drop_down),
                              ),
                              child: Text(
                                _borrowedDate != null
                                    ? DateFormat(
                                        'yyyy-MM-dd',
                                      ).format(_borrowedDate!)
                                    : '',
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: InkWell(
                            onTap: () => _pickTime(context, true),
                            child: InputDecorator(
                              decoration: InputDecoration(
                                hintText: 'Jam',
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                prefixIcon: const Icon(Icons.access_time),
                                suffixIcon: const Icon(Icons.arrow_drop_down),
                              ),
                              child: Text(
                                _borrowedTime != null
                                    ? _borrowedTime!.format(context)
                                    : '',
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    // Waktu Kembali
                    const _Label(text: 'Waktu Kembali', required: true),
                    Row(
                      children: [
                        Expanded(
                          child: InkWell(
                            onTap: () => _pickDate(context, false),
                            child: InputDecorator(
                              decoration: InputDecoration(
                                hintText: 'Tanggal',
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                prefixIcon: const Icon(Icons.calendar_today),
                                suffixIcon: const Icon(Icons.arrow_drop_down),
                              ),
                              child: Text(
                                _returnedDate != null
                                    ? DateFormat(
                                        'yyyy-MM-dd',
                                      ).format(_returnedDate!)
                                    : '',
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: InkWell(
                            onTap: () => _pickTime(context, false),
                            child: InputDecorator(
                              decoration: InputDecoration(
                                hintText: 'Jam',
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                prefixIcon: const Icon(Icons.access_time),
                                suffixIcon: const Icon(Icons.arrow_drop_down),
                              ),
                              child: Text(
                                _returnedTime != null
                                    ? _returnedTime!.format(context)
                                    : '',
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 16),

                    const _Label(text: 'Tujuan', required: true),
                    TextFormField(
                      controller: _destinationCtrl,
                      decoration: InputDecoration(
                        hintText: 'Tujuan perjalanan...',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.location_on),
                      ),
                    ),
                    const SizedBox(height: 16),

                    // Keperluan
                    const _Label(text: 'Keperluan', required: true),
                    TextFormField(
                      controller: _purposeCtrl,
                      maxLines: 3,
                      decoration: InputDecoration(
                        hintText: 'Keperluan penggunaan mobil...',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.description),
                      ),
                    ),
                    const SizedBox(height: 16),

                    // Penumpang
                    if (_passengers.isNotEmpty) ...[
                      const _Label(text: 'Penumpang', required: true),
                      Align(
                        alignment: Alignment.centerLeft,
                        child: OutlinedButton.icon(
                          onPressed: _submitting ? null : _addPassenger,
                          icon: const Icon(Icons.person_add),
                          label: const Text('Tambah Penumpang'),
                        ),
                      ),
                      ..._passengers.asMap().entries.map((entry) {
                        final index = entry.key;
                        final p = entry.value;
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 12),
                          child: Card(
                            child: Padding(
                              padding: const EdgeInsets.all(12),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Penumpang ${index + 1}',
                                    style: const TextStyle(
                                      fontWeight: FontWeight.bold,
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  Align(
                                    alignment: Alignment.centerRight,
                                    child: IconButton(
                                      onPressed:
                                          (_submitting ||
                                              _passengers.length <= 1)
                                          ? null
                                          : () => _removePassenger(index),
                                      icon: const Icon(Icons.delete_outline),
                                      color: Colors.redAccent,
                                      tooltip: 'Hapus',
                                    ),
                                  ),
                                  const SizedBox(height: 8),
                                  DropdownButtonFormField<String>(
                                    initialValue:
                                        (p['userId']?.isEmpty == true ||
                                            p['userId'] == null)
                                        ? null
                                        : (p['userId'] == 'guest'
                                              ? 'guest'
                                              : p['userId']),
                                    isExpanded: true,
                                    items: [
                                      const DropdownMenuItem<String>(
                                        value: null,
                                        child: Text('Pilih Penumpang'),
                                      ),
                                      ..._employees.map((emp) {
                                        final e = emp as Map<String, dynamic>;
                                        final label =
                                            '${e['nip']} - ${e['name']}';
                                        return DropdownMenuItem<String>(
                                          value: e['uuid']?.toString(),
                                          child: Text(
                                            label,
                                            overflow: TextOverflow.ellipsis,
                                            maxLines: 1,
                                          ),
                                        );
                                      }),
                                      const DropdownMenuItem<String>(
                                        value: 'guest',
                                        child: Text('Guest'),
                                      ),
                                    ],
                                    onChanged: (v) =>
                                        _onPassengerTypeChanged(index, v),
                                    decoration: InputDecoration(
                                      hintText: 'Pilih Penumpang',
                                      border: OutlineInputBorder(
                                        borderRadius: BorderRadius.circular(12),
                                      ),
                                      prefixIcon: const Icon(Icons.person),
                                    ),
                                  ),
                                  if (p['userId'] == 'guest') ...[
                                    const SizedBox(height: 8),
                                    TextFormField(
                                      initialValue: p['name'],
                                      onChanged: (v) =>
                                          _onGuestNameChanged(index, v),
                                      decoration: InputDecoration(
                                        hintText: 'Nama Guest',
                                        border: OutlineInputBorder(
                                          borderRadius: BorderRadius.circular(
                                            12,
                                          ),
                                        ),
                                        prefixIcon: const Icon(
                                          Icons.person_outline,
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        );
                      }),
                      const SizedBox(height: 16),
                    ],

                    // Buttons
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: _submitting
                                ? null
                                : () => Navigator.of(context).pop(),
                            child: const Text('Batal'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: ElevatedButton(
                            onPressed: _submitting ? null : _submit,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF219150),
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                            ),
                            child: _submitting
                                ? const SizedBox(
                                    width: 20,
                                    height: 20,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Text('Simpan'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: 1, // Pengajuan menu aktif
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (i) {
          if (i == 0) {
            // Home
            _navigateHomeByRole();
          } else if (i == 1) {
            // Pengajuan
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const PengajuanScreen()),
              (route) => false,
            );
          } else if (i == 2) {
            // Wallet - navigate to History screen with TabBar
            Navigator.of(context).pushAndRemoveUntil(
              MaterialPageRoute(builder: (_) => const EmployeeHistoryScreen()),
              (route) => false,
            );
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

  Future<void> _navigateBackByRole() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      String roleRaw = '';
      if (res.data is Map) {
        final me = res.data as Map<String, dynamic>;
        roleRaw = (me['Role']?['name'] ?? me['jabatan'] ?? me['role'] ?? '')
            .toString();
      }
      final role = roleRaw.toLowerCase();
      if (!mounted) return;
      if (role == 'employee' || role == 'karyawan') {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
          (route) => false,
        );
      } else {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const Dashboard()),
          (route) => false,
        );
      }
    } catch (_) {
      if (!mounted) return;
      Navigator.of(context).pop();
    }
  }

  Future<void> _navigateHomeByRole() async {
    try {
      final res = await dio.get('/me');
      if (!mounted) return;
      String roleRaw = '';
      if (res.data is Map) {
        final me = res.data as Map<String, dynamic>;
        roleRaw = (me['Role']?['name'] ?? me['jabatan'] ?? me['role'] ?? '')
            .toString();
      }
      final role = roleRaw.toLowerCase();
      if (!mounted) return;
      if (role == 'employee' || role == 'karyawan') {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const EmployeeDashboard()),
          (route) => false,
        );
      } else {
        Navigator.of(context).pushAndRemoveUntil(
          MaterialPageRoute(builder: (_) => const Dashboard()),
          (route) => false,
        );
      }
    } catch (_) {
      if (!mounted) return;
      Navigator.of(context).pop();
    }
  }
}

class _Label extends StatelessWidget {
  final String text;
  final bool required;
  const _Label({required this.text, this.required = false});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Row(
        children: [
          Text(text, style: const TextStyle(fontWeight: FontWeight.w600)),
          if (required) const Text(' *', style: TextStyle(color: Colors.red)),
        ],
      ),
    );
  }
}
