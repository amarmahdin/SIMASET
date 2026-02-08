import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import '../services/api.dart';
import '../widgets/status_chip.dart';
import 'permintaan_detail.dart';

class PermintaanEditScreen extends StatefulWidget {
  final String permintaanId;
  const PermintaanEditScreen({super.key, required this.permintaanId});

  @override
  State<PermintaanEditScreen> createState() => _PermintaanEditScreenState();
}

// Helper functions untuk format tanggal
String _formatDateTime(String? isoString) {
  if (isoString == null || isoString.isEmpty) return '';
  try {
    // Parse ISO 8601 format (dengan atau tanpa timezone)
    // Format: "2025-01-15T19:30:00.000Z" atau "2025-01-15T19:30:00"
    final dateTime = DateTime.parse(isoString).toLocal();
    // Format: 26 Oktober 2025 08:00
    final day = dateTime.day.toString().padLeft(2, '0');
    final monthNames = [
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
    final month = monthNames[dateTime.month - 1];
    final year = dateTime.year;
    final hour = dateTime.hour.toString().padLeft(2, '0');
    final minute = dateTime.minute.toString().padLeft(2, '0');
    return '$day $month $year $hour:$minute';
  } catch (_) {
    return isoString;
  }
}

// Helper function untuk format tanggal saja (untuk masa berlaku)
String _formatDateOnly(String? dateString) {
  if (dateString == null || dateString.isEmpty) return '-';
  try {
    // Handle format YYYY-MM-DD atau ISO datetime
    DateTime dateTime;
    if (dateString.contains('T')) {
      dateTime = DateTime.parse(dateString).toLocal();
    } else {
      // Format YYYY-MM-DD
      dateTime = DateTime.parse(dateString);
    }
    // Format: 26 Oktober 2025
    final day = dateTime.day.toString().padLeft(2, '0');
    final monthNames = [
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
    final month = monthNames[dateTime.month - 1];
    final year = dateTime.year;
    return '$day $month $year';
  } catch (_) {
    return dateString;
  }
}

class _PermintaanEditScreenState extends State<PermintaanEditScreen> {
  bool _loading = true;
  bool _processing = false;
  Map<String, dynamic>? _data;
  List<dynamic> _mobils = [];
  final PageController _carPageController = PageController(
    viewportFraction: 1.0,
  );
  List<dynamic> _drivers = [];
  List<dynamic> _employees = [];
  bool _locked = false; // borrowed/returned -> tidak bisa edit
  bool _passengersLocked =
      false; // HRD/Admin tidak boleh ubah/menambah penumpang
  String? _role;
  String? _rejectFeedback;
  bool _showRejectModal = false;
  bool _showAcceptModal = false;
  String? _validationError;

  String? _carId;
  String? _driverId;
  String _purpose = '';
  String _borrowedAt = '';
  String _returnedAt = '';
  List<Map<String, String>> _passengers = [];
  void _syncCarIdFromPage() {
    try {
      if ((_carId == null || _carId!.isEmpty) && _mobils.isNotEmpty) {
        double p = 0.0;
        if (_carPageController.hasClients) {
          p = _carPageController.page ?? 0.0;
        }
        final idx = p.round().clamp(0, _mobils.length - 1);
        final mm = _mobils[idx];
        if (mm is Map) {
          final v = (mm['uuid'] ?? mm['id'])?.toString() ?? '';
          if (v.isNotEmpty) _carId = v;
        }
      }
      if ((_carId == null || _carId!.isEmpty) && _data?['mobil'] is Map) {
        final m = _data!['mobil'] as Map;
        final v = (m['uuid'] ?? m['id'])?.toString() ?? '';
        if (v.isNotEmpty) _carId = v;
      }
    } catch (_) {}
  }

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadAll();
  }

  Future<void> _loadAll() async {
    setState(() => _loading = true);
    try {
      final me = await dio.get('/me');
      final res = await dio.get('/permintaan/${widget.permintaanId}');
      final mob = await dio.get('/mobils/available');
      final drv = await dio.get('/users/drivers/for-request');
      final emp = await dio.get('/users/employees/for-request');
      if (!mounted) return;
      final d = (res.data is Map) ? (res.data as Map<String, dynamic>) : null;

      bool restrictPassengers = false;
      String? roleValue;
      try {
        if (me.data is Map) {
          final mm = me.data as Map<String, dynamic>;
          final roleRaw =
              (mm['Role']?['name'] ?? mm['jabatan'] ?? mm['role'] ?? '')
                  .toString()
                  .toLowerCase();
          roleValue = (mm['Role']?['name'] ?? mm['jabatan'] ?? mm['role'])
              ?.toString();
          restrictPassengers =
              roleRaw == 'human resource development' ||
              roleRaw == 'hrd' ||
              roleRaw == 'administrator' ||
              roleRaw == 'superadmin';
        }
      } catch (_) {}

      // Parse passengers data
      List<Map<String, String>> passengers = [];
      if (d?['passengers'] != null && d!['passengers'] is List) {
        final passengersList = d['passengers'] as List;
        if (restrictPassengers) {
          passengers = passengersList
              .map((pp) {
                final p = pp as Map;
                return {
                  'userId': p['type'] == 'guest'
                      ? 'guest'
                      : (p['userId']?.toString() ?? ''),
                  'name': (p['name'] ?? '').toString(),
                  'nip': (p['nip'] ?? '').toString(),
                };
              })
              .cast<Map<String, String>>()
              .toList();
        } else {
          final selectedMobil = (mob.data is List)
              ? (mob.data as List).firstWhere(
                  (m) =>
                      (m['uuid'] ?? m['id'])?.toString() ==
                      d['car_id']?.toString(),
                  orElse: () => null,
                )
              : null;
          final kapasitas =
              selectedMobil?['kapasitas_kursi'] ?? passengersList.length;

          passengers = List.generate(kapasitas, (index) {
            if (index < passengersList.length) {
              final p = passengersList[index];
              return {
                'userId': p['type'] == 'guest'
                    ? 'guest'
                    : (p['userId']?.toString() ?? ''),
                'name': (p['name'] ?? '').toString(),
                'nip': (p['nip'] ?? '').toString(),
              };
            }
            return {'userId': '', 'name': '', 'nip': ''};
          });
        }
      }

      setState(() {
        _role =
            roleValue ??
            (me.data is Map ? (me.data['role']?.toString()) : null);
        _data = d;
        _mobils = (mob.data is List) ? (mob.data as List) : [];
        // Filter out drivers with status "Inactive"
        final driversList = (drv.data is List) ? (drv.data as List) : [];
        _drivers = driversList.where((driver) {
          if (driver is Map) {
            final status = (driver['status'] ?? '').toString().toLowerCase();
            return status != 'inactive';
          }
          return true;
        }).toList();
        _employees = (emp.data is List) ? (emp.data as List) : [];
        _carId = d?['car_id']?.toString();
        try {
          if (_mobils.isNotEmpty) {
            if (_carId != null && _carId!.isNotEmpty) {
              final idx = _mobils.indexWhere(
                (m) => ((m['uuid'] ?? m['id'])?.toString() ?? '') == _carId,
              );
              if (idx >= 0) {
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (_carPageController.hasClients) {
                    _carPageController.jumpToPage(idx);
                  }
                });
              }
            } else {
              final firstId = (_mobils.first['uuid'] ?? _mobils.first['id'])
                  ?.toString();
              if (firstId != null && firstId.isNotEmpty) {
                _carId = firstId;
                WidgetsBinding.instance.addPostFrameCallback((_) {
                  if (_carPageController.hasClients) {
                    _carPageController.jumpToPage(0);
                  }
                });
              }
            }
          }
        } catch (_) {}
        _driverId = d?['driver_id']?.toString();
        _purpose = (d?['purpose'] ?? '').toString();
        _borrowedAt = _formatDateTime(d?['borrowed_at_plan']?.toString());
        _returnedAt = _formatDateTime(d?['returned_at_plan']?.toString());
        _passengers = passengers;
        _passengersLocked = restrictPassengers;
        final status = (d?['status'] ?? '').toString().toLowerCase();
        _locked = status == 'borrowed' || status == 'returned';
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _data = null);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _handleAcceptClick() {
    _syncCarIdFromPage();
    if (_carId == null || _carId!.isEmpty) {
      setState(() => _validationError = 'Mobil harus dipilih terlebih dahulu');
      return;
    }
    if (_driverId == null || _driverId!.isEmpty) {
      setState(
        () => _validationError = 'Pengemudi harus dipilih terlebih dahulu',
      );
      return;
    }
    setState(() {
      _validationError = null;
      _showAcceptModal = true;
    });
  }

  Future<void> _handleAcceptConfirm() async {
    _syncCarIdFromPage();
    if (_carId == null || _carId!.isEmpty) {
      setState(() => _validationError = 'Mobil harus dipilih terlebih dahulu');
      return;
    }
    if (_driverId == null || _driverId!.isEmpty) {
      setState(
        () => _validationError = 'Pengemudi harus dipilih terlebih dahulu',
      );
      return;
    }
    setState(() {
      _processing = true;
      _showAcceptModal = false;
      _validationError = null;
    });
    try {
      await dio.patch(
        '/permintaan/${widget.permintaanId}/approve',
        data: {'mobilId': _carId, 'driverId': _driverId},
      );
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Permintaan disetujui')));
      // Navigasi ke detail setelah accept berhasil
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(
          builder: (_) =>
              PermintaanDetailScreen(permintaanId: widget.permintaanId),
        ),
      );
    } catch (e) {
      if (mounted) {
        final errorMsg = e is DioException && e.response?.data is Map
            ? (e.response!.data as Map)['msg']?.toString() ??
                  'Gagal menyetujui permintaan'
            : 'Gagal menyetujui permintaan';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(errorMsg)));
      }
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  void _handleRejectClick() {
    setState(() {
      _validationError = null;
      _showRejectModal = true;
    });
  }

  Future<void> _handleRejectConfirm() async {
    if (_rejectFeedback?.trim().isEmpty ?? true) {
      setState(() => _validationError = 'Feedback penolakan harus diisi');
      return;
    }
    setState(() {
      _processing = true;
      _validationError = null;
    });
    try {
      await dio.patch(
        '/permintaan/${widget.permintaanId}/reject',
        data: {'feedback': _rejectFeedback},
      );
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Permintaan berhasil ditolak')),
      );
      setState(() {
        _showRejectModal = false;
        _rejectFeedback = '';
      });
      await _loadAll();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal menolak permintaan')),
        );
      }
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  void _handleRejectCancel() {
    setState(() {
      _showRejectModal = false;
      _rejectFeedback = '';
      _validationError = null;
    });
  }

  bool get _isAdminRole {
    final r = (_role ?? '').toLowerCase();
    return r == 'superadmin' ||
        r == 'administrator' ||
        r == 'human resource development' ||
        r == 'hrd';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Stack(
      children: [
        Scaffold(
          backgroundColor: Colors.grey[100],
          appBar: AppBar(
            title: const Text('Edit Permintaan'),
            backgroundColor: const Color(0xFF219150),
            foregroundColor: Colors.white,
          ),
          body: _loading
              ? const Center(child: CircularProgressIndicator())
              : _data == null
              ? const Center(child: Text('Data tidak ditemukan'))
              : RefreshIndicator(
                  onRefresh: _loadAll,
                  child: SafeArea(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                      child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        // Foto Mobil di atas dihilangkan sesuai permintaan

                        // Detail Mobil (display only)
                        if (_data != null && _data!['mobil'] != null) ...[
                          Card(
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(16.0),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Detail Mobil',
                                    style: theme.textTheme.titleMedium
                                        ?.copyWith(
                                          fontWeight: FontWeight.w700,
                                          color: const Color(0xFF1F5AAD),
                                        ),
                                  ),
                                  const SizedBox(height: 12),
                                  _InfoRow(
                                    label: 'Nama Mobil',
                                    value: (_data!['mobil']?['nama'] ?? '-')
                                        .toString(),
                                  ),
                                  _InfoRow(
                                    label: 'Merek',
                                    value: (_data!['mobil']?['merk'] ?? '-')
                                        .toString(),
                                  ),
                                  _InfoRow(
                                    label: 'Tipe',
                                    value: (_data!['mobil']?['tipe'] ?? '-')
                                        .toString(),
                                  ),
                                  _InfoRow(
                                    label: 'Nomor Polisi',
                                    value:
                                        (_data!['mobil']?['no_polisi'] ?? '-')
                                            .toString(),
                                  ),
                                  _InfoRow(
                                    label: 'Tahun',
                                    value:
                                        (_data!['mobil']?['tahun']
                                            ?.toString() ??
                                        '-'),
                                  ),
                                  _InfoRow(
                                    label: 'Warna',
                                    value: (_data!['mobil']?['warna'] ?? '-')
                                        .toString(),
                                  ),
                                  _InfoRow(
                                    label: 'Kapasitas Kursi',
                                    value:
                                        '${_data!['mobil']?['kapasitas_kursi']?.toString() ?? '-'} kursi',
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.only(bottom: 8),
                                    child: Row(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        SizedBox(
                                          width: 120,
                                          child: Text(
                                            'Status',
                                            style: theme.textTheme.bodySmall
                                                ?.copyWith(
                                                  color: Colors.grey[700],
                                                  fontWeight: FontWeight.w600,
                                                ),
                                          ),
                                        ),
                                        Expanded(
                                          child: Align(
                                            alignment: Alignment.centerRight,
                                            child: StatusChip(
                                              status: (() {
                                                // Get status from selected mobil or current mobil
                                                final selected = _mobils
                                                    .firstWhere(
                                                      (m) =>
                                                          (m['uuid'] ?? m['id'])
                                                              .toString() ==
                                                          _carId,
                                                      orElse: () => null,
                                                    );
                                                return (selected != null
                                                            ? selected['status']
                                                            : _data!['mobil']?['status'])
                                                        ?.toString() ??
                                                    '-';
                                              })(),
                                              type: 'mobil',
                                            ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  _InfoRow(
                                    label: 'Masa Berlaku Asuransi',
                                    value: _formatDateOnly(
                                      _data!['mobil']?['masa_berlaku_asuransi']
                                          ?.toString(),
                                    ),
                                  ),
                                  _InfoRow(
                                    label: 'Masa Berlaku STNK',
                                    value: _formatDateOnly(
                                      _data!['mobil']?['masa_berlaku_stnk']
                                          ?.toString(),
                                    ),
                                  ),
                                  _InfoRow(
                                    label: 'Deskripsi',
                                    value:
                                        (_data!['mobil']?['deskripsi'] ?? '-')
                                            .toString(),
                                  ),
                                ],
                              ),
                            ),
                          ),
                          const SizedBox(height: 12),
                        ],

                        // Pilih Mobil
                        Text(
                          'Pilih Mobil',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        SizedBox(
                          height: 240,
                          child: _mobils.isEmpty
                              ? Center(
                                  child: Text(
                                    'Tidak ada mobil tersedia',
                                    style: theme.textTheme.bodySmall?.copyWith(
                                      color: Colors.grey[600],
                                    ),
                                  ),
                                )
                              : PageView.builder(
                                  clipBehavior: Clip.hardEdge,
                                  controller: _carPageController,
                                  onPageChanged: (index) {
                                    if (_locked) return;
                                    setState(() {
                                      final m =
                                          _mobils[index]
                                              as Map<String, dynamic>;
                                      final v = (m['uuid'] ?? m['id'])
                                          .toString();
                                      _carId = v;
                                      if (!_passengersLocked) {
                                        final kapasitas =
                                            m['kapasitas_kursi'] ?? 0;
                                        _passengers = List.generate(
                                          kapasitas is int
                                              ? kapasitas
                                              : int.tryParse(
                                                      kapasitas.toString(),
                                                    ) ??
                                                    0,
                                          (_) => {
                                            'userId': '',
                                            'name': '',
                                            'nip': '',
                                          },
                                        );
                                      }
                                    });
                                  },
                                  itemCount: _mobils.length,
                                  itemBuilder: (ctx, i) {
                                    final m =
                                        _mobils[i] as Map<String, dynamic>;
                                    final url = (m['url']?.toString() ?? '')
                                        .replaceFirst(
                                          'http://localhost',
                                          'http://10.0.2.2',
                                        );
                                    final title =
                                        '${m['nama'] ?? m['tipe'] ?? '-'}';
                                    final nopol = (m['no_polisi'] ?? '')
                                        .toString();
                                    return AnimatedContainer(
                                      duration: const Duration(
                                        milliseconds: 200,
                                      ),
                                      margin: const EdgeInsets.symmetric(
                                        horizontal: 6,
                                      ),
                                      decoration: const BoxDecoration(),
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.stretch,
                                        children: [
                                          Expanded(
                                            child: Stack(
                                              alignment: Alignment.center,
                                              children: [
                                                Positioned(
                                                  bottom: 6,
                                                  left: 0,
                                                  right: 0,
                                                  child: Center(
                                                    child: SizedBox.shrink(),
                                                  ),
                                                ),
                                                Align(
                                                  alignment: Alignment.center,
                                                  child: SizedBox(
                                                    width: 220,
                                                    height: 140,
                                                    child: ClipRRect(
                                                      borderRadius:
                                                          const BorderRadius.only(
                                                            topLeft:
                                                                Radius.circular(
                                                                  12,
                                                                ),
                                                            topRight:
                                                                Radius.circular(
                                                                  12,
                                                                ),
                                                          ),
                                                      child: url.isNotEmpty
                                                          ? Image.network(
                                                              url,
                                                              fit: BoxFit
                                                                  .contain,
                                                              errorBuilder:
                                                                  (
                                                                    c,
                                                                    e,
                                                                    s,
                                                                  ) => Center(
                                                                    child: Icon(
                                                                      Icons
                                                                          .directions_car,
                                                                      size: 60,
                                                                      color: const Color(
                                                                        0xFF219150,
                                                                      ),
                                                                    ),
                                                                  ),
                                                            )
                                                          : Center(
                                                              child: Icon(
                                                                Icons
                                                                    .directions_car,
                                                                size: 60,
                                                                color:
                                                                    const Color(
                                                                      0xFF219150,
                                                                    ),
                                                              ),
                                                            ),
                                                    ),
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                          Padding(
                                            padding: const EdgeInsets.fromLTRB(
                                              12,
                                              10,
                                              12,
                                              12,
                                            ),
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.center,
                                              children: [
                                                Text(
                                                  title,
                                                  style: theme
                                                      .textTheme
                                                      .bodyMedium
                                                      ?.copyWith(
                                                        fontWeight:
                                                            FontWeight.w600,
                                                      ),
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  textAlign: TextAlign.center,
                                                ),
                                                const SizedBox(height: 4),
                                                Text(
                                                  nopol.isNotEmpty
                                                      ? nopol
                                                      : '-',
                                                  style: theme
                                                      .textTheme
                                                      .bodySmall
                                                      ?.copyWith(
                                                        color: Colors.grey[700],
                                                      ),
                                                  maxLines: 1,
                                                  overflow:
                                                      TextOverflow.ellipsis,
                                                  textAlign: TextAlign.center,
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  },
                                ),
                        ),
                        const SizedBox(height: 12),

                        // Pilih Pengemudi
                        Text(
                          'Pilih Pengemudi',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        DropdownButtonFormField<String>(
                          initialValue: _driverId,
                          items: _drivers
                              .map(
                                (u) => DropdownMenuItem<String>(
                                  value: (u['uuid'] ?? u['id']).toString(),
                                  child: Text(
                                    '${u['name'] ?? '-'} - ${u['nip'] ?? ''}',
                                  ),
                                ),
                              )
                              .toList(),
                          onChanged: _locked
                              ? null
                              : (v) => setState(() => _driverId = v),
                          decoration: InputDecoration(
                            border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            isDense: true,
                          ),
                        ),
                        const SizedBox(height: 12),

                        // Tujuan (destinasi)
                        Text(
                          'Tujuan',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        _isAdminRole
                            ? InputDecorator(
                                decoration: InputDecoration(
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: Text(
                                  (_data?['destination'] ?? '-').toString(),
                                ),
                              )
                            : InputDecorator(
                                decoration: InputDecoration(
                                  hintText: 'Tujuan perjalanan...',
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  prefixIcon: const Icon(Icons.location_on),
                                ),
                                child: Text(
                                  (_data?['destination'] ?? '-').toString(),
                                ),
                              ),
                        const SizedBox(height: 12),

                        // Keperluan
                        Text(
                          'Keperluan',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        _isAdminRole
                            ? InputDecorator(
                                decoration: InputDecoration(
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: Text(_purpose),
                              )
                            : TextFormField(
                                initialValue: _purpose,
                                onChanged: _locked ? null : (v) => _purpose = v,
                                maxLines: 3,
                                decoration: InputDecoration(
                                  hintText: 'Masukkan keperluan...',
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                        const SizedBox(height: 12),

                        // Waktu Pinjam
                        Text(
                          'Waktu Pinjam',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        _isAdminRole
                            ? InputDecorator(
                                decoration: InputDecoration(
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: Text(_borrowedAt),
                              )
                            : TextFormField(
                                initialValue: _borrowedAt,
                                onChanged:
                                    _locked ? null : (v) => _borrowedAt = v,
                                decoration: InputDecoration(
                                  hintText: '2025-11-01 (19:00)',
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),
                        const SizedBox(height: 12),

                        // Waktu Kembali
                        Text(
                          'Waktu Kembali',
                          style: theme.textTheme.bodyMedium?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 6),
                        _isAdminRole
                            ? InputDecorator(
                                decoration: InputDecoration(
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                                child: Text(_returnedAt),
                              )
                            : TextFormField(
                                initialValue: _returnedAt,
                                onChanged:
                                    _locked ? null : (v) => _returnedAt = v,
                                decoration: InputDecoration(
                                  hintText: '2025-11-01 (19:00)',
                                  border: OutlineInputBorder(
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                ),
                              ),

                        const SizedBox(height: 12),

                        // Penumpang
                        if (_carId != null && _passengers.isNotEmpty) ...[
                          Text(
                            'Penumpang',
                            style: theme.textTheme.bodyMedium?.copyWith(
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 6),
                          ..._passengers.asMap().entries.map((entry) {
                            final index = entry.key;
                            final p = entry.value;
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 12),
                              child: Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(12),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'Penumpang ${index + 1}',
                                        style: const TextStyle(
                                          fontWeight: FontWeight.bold,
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
                                            final e =
                                                emp as Map<String, dynamic>;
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
                                        onChanged: (_locked || _passengersLocked)
                                            ? null
                                            : (v) {
                                                setState(() {
                                                  if (v == 'guest') {
                                                    _passengers[index] = {
                                                      'userId': 'guest',
                                                      'name': '',
                                                      'nip': '',
                                                    };
                                                  } else if (v != null) {
                                                    final empIndex = _employees
                                                        .indexWhere(
                                                          (e) =>
                                                              (e['uuid'] ??
                                                                      e['id'])
                                                                  ?.toString() ==
                                                              v,
                                                        );
                                                    if (empIndex >= 0) {
                                                      final emp =
                                                          _employees[empIndex]
                                                              as Map<
                                                                String,
                                                                dynamic
                                                              >;
                                                      _passengers[index] = {
                                                        'userId': v,
                                                        'name':
                                                            emp['name']
                                                                ?.toString() ??
                                                            '',
                                                        'nip':
                                                            emp['nip']
                                                                ?.toString() ??
                                                            '',
                                                      };
                                                    }
                                                  } else {
                                                    _passengers[index] = {
                                                      'userId': '',
                                                      'name': '',
                                                      'nip': '',
                                                    };
                                                  }
                                                });
                                              },
                                        decoration: InputDecoration(
                                          hintText: 'Pilih Penumpang',
                                          border: OutlineInputBorder(
                                            borderRadius: BorderRadius.circular(
                                              12,
                                            ),
                                          ),
                                          prefixIcon: const Icon(Icons.person),
                                          enabled: !(_locked || _passengersLocked),
                                        ),
                                      ),
                                      if (p['userId'] == 'guest') ...[
                                        const SizedBox(height: 8),
                                        TextFormField(
                                          initialValue: p['name'],
                                          enabled: !(_locked || _passengersLocked),
                                          onChanged:
                                              (_locked || _passengersLocked)
                                              ? null
                                              : (v) {
                                                  setState(() {
                                                    _passengers[index]['name'] =
                                                        v;
                                                  });
                                                },
                                          decoration: InputDecoration(
                                            hintText: 'Nama Guest',
                                            border: OutlineInputBorder(
                                              borderRadius:
                                                  BorderRadius.circular(12),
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
                        ],

                        // Error Message
                        if (_validationError != null) ...[
                          const SizedBox(height: 12),
                          Container(
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: Colors.red.shade50,
                              border: Border.all(color: Colors.red.shade300),
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  Icons.error_outline,
                                  color: Colors.red.shade700,
                                  size: 20,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    _validationError!,
                                    style: TextStyle(
                                      color: Colors.red.shade700,
                                      fontSize: 14,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ],

                        const SizedBox(height: 16),

                        // Action Buttons
                        if (!_locked &&
                            (_role == 'Superadmin' ||
                                _role == 'Administrator' ||
                                _role == 'Human Resource Development') &&
                            (_data!['status']?.toString().toLowerCase() ==
                                'pending')) ...[
                          // Accept & Reject buttons
                          Row(
                            children: [
                              Expanded(
                                child: ElevatedButton.icon(
                                  onPressed: _processing
                                      ? null
                                      : _handleAcceptClick,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.green,
                                    foregroundColor: Colors.white,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 12,
                                    ),
                                  ),
                                  icon: const Icon(Icons.check_circle_outline),
                                  label: const Text('Accept'),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: ElevatedButton.icon(
                                  onPressed: _processing
                                      ? null
                                      : _handleRejectClick,
                                  style: ElevatedButton.styleFrom(
                                    backgroundColor: Colors.red,
                                    foregroundColor: Colors.white,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 12,
                                    ),
                                  ),
                                  icon: const Icon(Icons.cancel_outlined),
                                  label: const Text('Reject'),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: 12),
                        ],
                      ],
                    ),
                  ),
                    ),
                  ),
                ),

        // Reject Modal
        if (_showRejectModal)
          _RejectModal(
            initialFeedback: _rejectFeedback,
            onConfirm: (feedback) {
              setState(() => _rejectFeedback = feedback);
              _handleRejectConfirm();
            },
            onCancel: _handleRejectCancel,
          ),

        // Accept Modal
        if (_showAcceptModal)
          _AcceptModal(
            mobilName: (() {
              final selected = _mobils.firstWhere(
                (m) => ((m['uuid'] ?? m['id'])?.toString() ?? '') == _carId,
                orElse: () => null,
              );
              if (selected != null) {
                final merkOrNama = (selected['merk'] ?? selected['nama'] ?? '-')
                    .toString();
                final nopol = (selected['no_polisi'] ?? '-').toString();
                return '$merkOrNama - $nopol';
              }
              return '${_data?['mobil']?['merk'] ?? '-'} - ${_data?['mobil']?['no_polisi'] ?? '-'}';
            })(),
            onConfirm: _handleAcceptConfirm,
            onCancel: () => setState(() => _showAcceptModal = false),
          ),
      ],
    );
  }
}

// Reject Modal
class _RejectModal extends StatefulWidget {
  final String? initialFeedback;
  final Function(String) onConfirm;
  final VoidCallback onCancel;
  const _RejectModal({
    required this.onConfirm,
    required this.onCancel,
    this.initialFeedback,
  });

  @override
  State<_RejectModal> createState() => _RejectModalState();
}

class _RejectModalState extends State<_RejectModal> {
  final TextEditingController _feedbackController = TextEditingController();

  @override
  void initState() {
    super.initState();
    _feedbackController.text = widget.initialFeedback ?? '';
    _feedbackController.addListener(() => setState(() {}));
  }

  @override
  void dispose() {
    _feedbackController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.red.shade50,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Icon(
                    Icons.cancel_outlined,
                    color: Colors.red.shade700,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Tolak Permintaan',
                        style: Theme.of(context).textTheme.titleMedium
                            ?.copyWith(fontWeight: FontWeight.w700),
                      ),
                      Text(
                        'Berikan alasan penolakan yang jelas',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: Colors.grey[600],
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: widget.onCancel,
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(),
                ),
              ],
            ),
            const SizedBox(height: 20),
            TextField(
              controller: _feedbackController,
              maxLines: 4,
              maxLength: 500,
              decoration: InputDecoration(
                labelText: 'Alasan Penolakan *',
                hintText:
                    'Contoh: Mobil tidak tersedia pada tanggal yang diminta...',
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                  borderSide: BorderSide(color: Colors.red.shade400, width: 2),
                ),
              ),
            ),
            const SizedBox(height: 8),
            Text(
              '${_feedbackController.text.length}/500 karakter',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: Colors.grey[600]),
            ),
            const SizedBox(height: 20),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.amber.shade50,
                border: Border.all(color: Colors.amber.shade200),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.info_outline,
                    color: Colors.amber.shade700,
                    size: 20,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Alasan penolakan akan dikirim ke pemohon melalui notifikasi.',
                      style: TextStyle(
                        color: Colors.amber.shade900,
                        fontSize: 12,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: widget.onCancel,
                    style: OutlinedButton.styleFrom(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text('Batal'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    onPressed: _feedbackController.text.trim().isEmpty
                        ? null
                        : () =>
                              widget.onConfirm(_feedbackController.text.trim()),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.red,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text('Tolak'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

// Accept Confirmation Modal
class _AcceptModal extends StatelessWidget {
  final VoidCallback onConfirm;
  final VoidCallback onCancel;
  final String mobilName;
  const _AcceptModal({
    required this.onConfirm,
    required this.onCancel,
    required this.mobilName,
  });

  @override
  Widget build(BuildContext context) {
    return Dialog(
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
      child: Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              children: [
                Container(
                  width: 40,
                  height: 40,
                  decoration: BoxDecoration(
                    color: Colors.green.shade50,
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: Icon(
                    Icons.check_circle_outline,
                    color: Colors.green.shade700,
                    size: 24,
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Text(
                    'Konfirmasi Persetujuan',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                IconButton(
                  icon: const Icon(Icons.close),
                  onPressed: onCancel,
                  padding: EdgeInsets.zero,
                  constraints: const BoxConstraints(),
                ),
              ],
            ),
            const SizedBox(height: 20),
            Text(
              'Apakah Anda yakin ingin menyetujui permintaan peminjaman mobil $mobilName?',
              style: Theme.of(context).textTheme.bodyMedium,
            ),
            const SizedBox(height: 20),
            Row(
              children: [
                Expanded(
                  child: OutlinedButton(
                    onPressed: onCancel,
                    style: OutlinedButton.styleFrom(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text('Batal'),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: ElevatedButton(
                    onPressed: onConfirm,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.green,
                      foregroundColor: Colors.white,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      padding: const EdgeInsets.symmetric(vertical: 12),
                    ),
                    child: const Text('Setujui'),
                  ),
                ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final String label;
  final String value;
  const _InfoRow({required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: theme.textTheme.bodySmall?.copyWith(
                color: Colors.grey[700],
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
          Expanded(
            child: Text(
              value.isEmpty ? '-' : value,
              style: theme.textTheme.bodySmall,
            ),
          ),
        ],
      ),
    );
  }
}
