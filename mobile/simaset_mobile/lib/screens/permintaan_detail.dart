import 'package:flutter/material.dart';
import '../services/api.dart';
import '../widgets/status_chip.dart';
import '../utils/generate_surat_pengajuan_pdf.dart';
import '../utils/export_utils.dart' show formatRupiah, exportReimburseSummaryToExcel, exportReimburseSummaryToPdf;
import 'permintaan_edit.dart';

// Helper function untuk format tanggal
String _formatDateTime(String? isoString) {
  if (isoString == null || isoString.isEmpty) return '-';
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

// Helper function untuk format tanggal saja (tanpa jam, untuk masa berlaku)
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

// Helper function untuk format OTP expiry (sama seperti web UI)
String _formatOTPExpiry(dynamic expiryDate) {
  if (expiryDate == null) return '-';
  try {
    String expiryStr = expiryDate.toString().trim();
    if (expiryStr.isEmpty || expiryStr == '-') return '-';

    // Parse ISO 8601 format (e.g., "2025-11-04T03:26:50.000Z")
    DateTime dt;
    if (expiryStr.contains('T')) {
      dt = DateTime.parse(expiryStr);
    } else {
      // Fallback jika format tidak standar
      return expiryStr;
    }

    // Convert to Jakarta timezone (UTC+7)
    // DateTime.parse akan otomatis parse UTC jika ada 'Z'
    DateTime jakartaTime;
    if (dt.isUtc) {
      // Convert UTC to Jakarta time (UTC+7)
      jakartaTime = dt.add(const Duration(hours: 7));
    } else {
      // Jika sudah local time, gunakan langsung
      jakartaTime = dt.toLocal();
    }

    // Format manual tanpa locale (sama seperti web UI): "Selasa, 4 November 2025 10:26:50 WIB"
    final weekdayNames = [
      'Senin',
      'Selasa',
      'Rabu',
      'Kamis',
      'Jumat',
      'Sabtu',
      'Minggu',
    ];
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

    final weekday = weekdayNames[jakartaTime.weekday - 1];
    final day = jakartaTime.day;
    final month = monthNames[jakartaTime.month - 1];
    final year = jakartaTime.year;
    final hour = jakartaTime.hour.toString().padLeft(2, '0');
    final minute = jakartaTime.minute.toString().padLeft(2, '0');
    final second = jakartaTime.second.toString().padLeft(2, '0');

    return '$weekday, $day $month $year $hour:$minute:$second WIB';
  } catch (e) {
    // Jika parsing gagal, return original string
    return expiryDate.toString();
  }
}

class PermintaanDetailScreen extends StatefulWidget {
  final String permintaanId;
  const PermintaanDetailScreen({super.key, required this.permintaanId});

  @override
  State<PermintaanDetailScreen> createState() => _PermintaanDetailScreenState();
}

class _PermintaanDetailScreenState extends State<PermintaanDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _data;
  String? _role;
  bool _processing = false;
  bool _reimburseLoading = false;
  Map<String, dynamic>? _reimburseTotal;
  bool _isExportDropdownOpen = false;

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
      if (!mounted) return;
      setState(() {
        _role = me.data is Map ? (me.data['role']?.toString()) : null;
        _data = (res.data is Map) ? (res.data as Map<String, dynamic>) : null;
      });
      // Load reimburse total if data is loaded
      if (_data != null) {
        _loadReimburseTotal();
      }
    } catch (_) {
      if (!mounted) return;
      setState(() => _data = null);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadReimburseTotal() async {
    if (_data?['uuid'] == null) return;
    setState(() => _reimburseLoading = true);
    try {
      final res = await dio.get('/trip/${_data!['uuid']}/reimburse-total');
      if (!mounted) return;
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        setState(() {
          _reimburseTotal = data is Map ? data as Map<String, dynamic> : null;
        });
      }
    } catch (e) {
      debugPrint('Error loading reimburse total: $e');
    } finally {
      if (mounted) setState(() => _reimburseLoading = false);
    }
  }

  bool get _canExportReimbursePerTrip {
    if (_role == null || _data == null) return false;
    final adminRoles = ['Superadmin', 'Administrator', 'Human Resource Development', 'Finance'];
    final isAdmin = adminRoles.contains(_role);
    // Admin atau employee/driver punya sendiri
    return isAdmin || _role == 'Employee' || _role == 'Driver';
  }

  Future<void> _exportReimbursePerTripToExcel() async {
    try {
      if (_reimburseTotal == null || _reimburseTotal!['reimburses'] == null) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data reimburse yang dapat diekspor')),
          );
        }
        return;
      }

      final reimburses = (_reimburseTotal!['reimburses'] as List)
          .map((r) => r as Map<String, dynamic>)
          .toList();
      
      if (reimburses.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data reimburse yang dapat diekspor')),
          );
        }
        return;
      }

      final totalRequested = reimburses.fold<double>(
        0,
        (sum, r) => sum + (double.tryParse(r['amount']?.toString() ?? '0') ?? 0),
      );
      final totalApproved = _reimburseTotal!['totalAmount'] ?? 0.0;
      final approvalDateStr = _reimburseTotal!['latestApprovalDate']?.toString();
      DateTime? approvalDate;
      if (approvalDateStr != null && approvalDateStr.isNotEmpty) {
        try {
          approvalDate = DateTime.parse(approvalDateStr).toLocal();
        } catch (_) {}
      }

      // Helper to sanitize filename
      String sanitizeFilename(String str) {
        if (str.isEmpty || str == '-') return 'Unknown';
        return str
            .replaceAll(RegExp(r'\s+'), '_')
            .replaceAll(RegExp(r'[^a-zA-Z0-9_]'), '')
            .substring(0, str.length > 50 ? 50 : str.length);
      }

      final employeeName = _data!['employee']?['name']?.toString() ?? 
                           _data!['user']?['name']?.toString() ?? 
                           _data!['borrower_name']?.toString() ?? 
                           'Unknown';
      final driverName = _data!['driver']?['name']?.toString() ?? 
                         _data!['driver_name']?.toString() ?? 
                         'Unknown';
      final nameToUse = employeeName != 'Unknown' ? employeeName : driverName;
      final sanitizedName = sanitizeFilename(nameToUse);
      final dateStr = DateTime.now().toIso8601String().split('T')[0];
      final filename = 'Ringkasan_Reimburse_${sanitizedName}_$dateStr.xlsx';

      await exportReimburseSummaryToExcel(
        reimburses: reimburses,
        totalRequested: totalRequested,
        totalApproved: totalApproved is num ? totalApproved.toDouble() : double.tryParse(totalApproved.toString()) ?? 0.0,
        approvalDate: approvalDate,
        tripInfo: {
          'destination': _data!['destination']?.toString() ?? '-',
          'purpose': _data!['purpose']?.toString() ?? '-',
          'driver': _data!['driver']?['name']?.toString() ?? '-',
        },
        filename: filename,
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

  Future<void> _exportReimbursePerTripToPdf() async {
    try {
      if (_reimburseTotal == null || _reimburseTotal!['reimburses'] == null) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data reimburse yang dapat diekspor')),
          );
        }
        return;
      }

      final reimburses = (_reimburseTotal!['reimburses'] as List)
          .map((r) => r as Map<String, dynamic>)
          .toList();
      
      if (reimburses.isEmpty) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Tidak ada data reimburse yang dapat diekspor')),
          );
        }
        return;
      }

      final totalRequested = reimburses.fold<double>(
        0,
        (sum, r) => sum + (double.tryParse(r['amount']?.toString() ?? '0') ?? 0),
      );
      final totalApproved = _reimburseTotal!['totalAmount'] ?? 0.0;
      final approvalDateStr = _reimburseTotal!['latestApprovalDate']?.toString();
      DateTime? approvalDate;
      if (approvalDateStr != null && approvalDateStr.isNotEmpty) {
        try {
          approvalDate = DateTime.parse(approvalDateStr).toLocal();
        } catch (_) {}
      }

      // Helper to sanitize filename
      String sanitizeFilename(String str) {
        if (str.isEmpty || str == '-') return 'Unknown';
        return str
            .replaceAll(RegExp(r'\s+'), '_')
            .replaceAll(RegExp(r'[^a-zA-Z0-9_]'), '')
            .substring(0, str.length > 50 ? 50 : str.length);
      }

      final employeeName = _data!['employee']?['name']?.toString() ?? 
                           _data!['user']?['name']?.toString() ?? 
                           _data!['borrower_name']?.toString() ?? 
                           'Unknown';
      final driverName = _data!['driver']?['name']?.toString() ?? 
                         _data!['driver_name']?.toString() ?? 
                         'Unknown';
      final nameToUse = employeeName != 'Unknown' ? employeeName : driverName;
      final sanitizedName = sanitizeFilename(nameToUse);
      final dateStr = DateTime.now().toIso8601String().split('T')[0];
      final filename = 'Ringkasan_Reimburse_${sanitizedName}_$dateStr.pdf';

      await exportReimburseSummaryToPdf(
        reimburses: reimburses,
        totalRequested: totalRequested,
        totalApproved: totalApproved is num ? totalApproved.toDouble() : double.tryParse(totalApproved.toString()) ?? 0.0,
        approvalDate: approvalDate,
        tripInfo: {
          'destination': _data!['destination']?.toString() ?? '-',
          'purpose': _data!['purpose']?.toString() ?? '-',
          'driver': _data!['driver']?['name']?.toString() ?? '-',
        },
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

  Future<void> _returnRequest() async {
    if (_processing) return;
    setState(() => _processing = true);
    try {
      await dio.post('/permintaan/${widget.permintaanId}/return');
      await _loadAll();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Permintaan pengembalian dikirim')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gagal mengirim return')));
      }
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Permintaan'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          // Export Surat Pengajuan button (untuk Driver atau Admin roles)
          if (_data != null &&
              (_role == 'Driver' ||
                  _role == 'Superadmin' ||
                  _role == 'Administrator' ||
                  _role == 'Human Resource Development'))
            IconButton(
              icon: const Icon(Icons.picture_as_pdf),
              onPressed: () async {
                try {
                  final data = _data!;
                  await generateSuratPengajuanPdf(
                    driverName: data['driver']?['name']?.toString() ?? '-',
                    employeeName: data['user']?['name']?.toString() ?? '-',
                    destination: data['destination']?.toString() ?? '-',
                    purpose: data['purpose']?.toString() ?? '-',
                    unitKendaraan: data['mobil']?['tipe']?.toString() ?? 
                                  data['mobil']?['nama']?.toString() ?? '-',
                    nomorPolisi: data['mobil']?['no_polisi']?.toString() ?? '-',
                    borrowedAtPlan: data['borrowed_at_plan'] != null
                        ? DateTime.parse(data['borrowed_at_plan'].toString()).toLocal()
                        : null,
                    returnedAtPlan: data['returned_at_plan'] != null
                        ? DateTime.parse(data['returned_at_plan'].toString()).toLocal()
                        : null,
                    createdAt: data['created_at'] != null
                        ? DateTime.parse(data['created_at'].toString()).toLocal()
                        : null,
                    nomorSurat: data['uuid']?.toString() ?? '-',
                    status: data['status']?.toString() ?? '-',
                    uuid: data['uuid']?.toString() ?? '-',
                  );
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Berhasil mengekspor Surat Pengajuan')),
                    );
                  }
                } catch (e) {
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      SnackBar(content: Text('Gagal mengekspor: $e')),
                    );
                  }
                }
              },
              tooltip: 'Export Surat Pengajuan',
            ),
          // Edit button untuk HRD/Admin jika status pending
          if ((_role == 'Superadmin' ||
                  _role == 'Administrator' ||
                  _role == 'Human Resource Development') &&
              (_data?['status']?.toString().toLowerCase() == 'pending'))
            IconButton(
              icon: const Icon(Icons.edit_rounded),
              onPressed: () async {
                final updated = await Navigator.of(context).push<bool>(
                  MaterialPageRoute(
                    builder: (_) =>
                        PermintaanEditScreen(permintaanId: widget.permintaanId),
                  ),
                );
                if (updated == true && mounted) {
                  _loadAll();
                }
              },
              tooltip: 'Edit',
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _data == null
          ? const Center(child: Text('Data tidak ditemukan'))
          : RefreshIndicator(
              onRefresh: _loadAll,
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    // Foto Mobil
                    if ((_data!['mobil']?['url'] ?? '').toString().isNotEmpty)
                      Card(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(12.0),
                          child: Container(
                            constraints: const BoxConstraints(maxHeight: 220),
                            decoration: BoxDecoration(
                              border: Border.all(color: Colors.grey.shade200),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: ClipRRect(
                              borderRadius: BorderRadius.circular(12),
                              child: Image.network(
                                (_data!['mobil']?['url'])
                                    .toString()
                                    .replaceFirst(
                                      'http://localhost',
                                      'http://10.0.2.2',
                                    ),
                                fit: BoxFit.contain,
                                width: double.infinity,
                                errorBuilder: (context, error, stackTrace) {
                                  return Container(
                                    decoration: BoxDecoration(
                                      color: Colors.grey.shade100,
                                      borderRadius: BorderRadius.circular(12),
                                    ),
                                    child: const Icon(
                                      Icons.directions_car,
                                      size: 60,
                                      color: Color(0xFF219150),
                                    ),
                                  );
                                },
                              ),
                            ),
                          ),
                        ),
                      ),

                    // Header + Status
                    Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(16.0),
                        child: Row(
                          children: [
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    (_data!['mobil']?['nama'] ??
                                            _data!['mobil']?['tipe'] ??
                                            '-')
                                        .toString(),
                                    style: theme.textTheme.titleMedium
                                        ?.copyWith(fontWeight: FontWeight.w700),
                                  ),
                                  Text(
                                    (_data!['mobil']?['no_polisi'] ?? '-')
                                        .toString(),
                                    style: theme.textTheme.bodySmall,
                                  ),
                                ],
                              ),
                            ),
                            StatusChip(
                              status: (_data!['status'] ?? '').toString(),
                              type: 'permintaan',
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Detail Mobil (sesuai web)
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
                              style: theme.textTheme.titleMedium?.copyWith(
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
                              value: (_data!['mobil']?['no_polisi'] ?? '-')
                                  .toString(),
                            ),
                            _InfoRow(
                              label: 'Tahun',
                              value:
                                  (_data!['mobil']?['tahun']?.toString() ??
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
                                crossAxisAlignment: CrossAxisAlignment.start,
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
                                        status:
                                            (_data!['mobil']?['status'] ?? '-')
                                                .toString(),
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
                              value: (_data!['mobil']?['deskripsi'] ?? '-')
                                  .toString(),
                            ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Detail Peminjaman (sesuai web)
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
                              'Detail Peminjaman',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w700,
                                color: const Color(0xFF1F5AAD),
                              ),
                            ),
                            const SizedBox(height: 12),
                            _InfoRow(
                              label: 'Peminjam',
                              value: (_data!['user']?['name'] ?? '-')
                                  .toString(),
                            ),
                            _InfoRow(
                              label: 'Pengemudi',
                              value: (_data!['driver']?['name'] ?? '-')
                                  .toString(),
                            ),
                            _InfoRow(
                              label: 'Keperluan',
                              value: (_data!['purpose'] ?? '-').toString(),
                            ),
                            _InfoRow(
                              label: 'Tujuan',
                              value: (_data!['destination'] ?? '-').toString(),
                            ),
                            _InfoRow(
                              label: 'Waktu Pinjam',
                              value: _formatDateTime(
                                _data!['borrowed_at_plan']?.toString(),
                              ),
                            ),
                            _InfoRow(
                              label: 'Waktu Kembali',
                              value: _formatDateTime(
                                _data!['returned_at_plan']?.toString(),
                              ),
                            ),
                            if (!(((_role ?? '').toLowerCase() == 'driver') ||
                                ((_role ?? '').toLowerCase() == 'pengemudi')))
                              _InfoRow(
                                label: 'Kode OTP',
                                value: (_data!['otp_code'] ?? '-').toString(),
                              ),
                            if (!(((_role ?? '').toLowerCase() == 'driver') ||
                                ((_role ?? '').toLowerCase() == 'pengemudi')))
                              _InfoRow(
                                label: 'OTP Expired',
                                value:
                                    _formatOTPExpiry(_data!['otp_expired_at']),
                              ),
                          ],
                        ),
                      ),
                    ),

                    const SizedBox(height: 12),

                    // Data Penumpang (ringkas)
                    if (_data!['passengers'] is List &&
                        (_data!['passengers'] as List).isNotEmpty)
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
                                'Data Penumpang',
                                style: theme.textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.w700,
                                  color: const Color(0xFF1F5AAD),
                                ),
                              ),
                              const SizedBox(height: 12),
                              ...(_data!['passengers'] as List)
                                  .asMap()
                                  .entries
                                  .map((entry) {
                                    final i = entry.key;
                                    final p =
                                        entry.value as Map<String, dynamic>;
                                    final type = (p['type'] ?? 'employee')
                                        .toString();
                                    final isGuest = type == 'guest';
                                    return Padding(
                                      padding: const EdgeInsets.only(
                                        bottom: 8.0,
                                      ),
                                      child: Row(
                                        children: [
                                          Container(
                                            width: 22,
                                            height: 22,
                                            alignment: Alignment.center,
                                            decoration: BoxDecoration(
                                              color: const Color(
                                                0xFF219150,
                                              ).withValues(alpha: 0.12),
                                              borderRadius:
                                                  BorderRadius.circular(11),
                                            ),
                                            child: Text(
                                              '${i + 1}',
                                              style: const TextStyle(
                                                fontSize: 11,
                                                fontWeight: FontWeight.w700,
                                                color: Color(0xFF219150),
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          Expanded(
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  isGuest
                                                      ? (p['name'] ?? '-')
                                                            .toString()
                                                      : '${p['nip'] ?? ''} - ${p['name'] ?? '-'}',
                                                  style: theme
                                                      .textTheme
                                                      .bodyMedium
                                                      ?.copyWith(
                                                        fontWeight:
                                                            FontWeight.w600,
                                                      ),
                                                ),
                                                Text(
                                                  isGuest
                                                      ? 'Guest'
                                                      : 'Employee',
                                                  style: theme
                                                      .textTheme
                                                      .labelSmall
                                                      ?.copyWith(
                                                        color: Colors.grey[600],
                                                      ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        ],
                                      ),
                                    );
                                  }),
                            ],
                          ),
                        ),
                      ),

                    const SizedBox(height: 12),

                    // Ringkasan Reimburse (hanya muncul jika ada reimburse yang sudah approved)
                    if (!_reimburseLoading && 
                        _reimburseTotal != null && 
                        (_reimburseTotal!['totalAmount'] ?? 0) > 0 &&
                        _canExportReimbursePerTrip)
                      Card(
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Container(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [
                                Colors.blue[50]!,
                                Colors.indigo[50]!,
                              ],
                              begin: Alignment.topLeft,
                              end: Alignment.bottomRight,
                            ),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          padding: const EdgeInsets.all(16),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Row(
                                    children: [
                                      Icon(
                                        Icons.account_balance_wallet,
                                        color: const Color(0xFF1F5AAD),
                                        size: 20,
                                      ),
                                      const SizedBox(width: 8),
                                      Text(
                                        'Ringkasan Reimburse',
                                        style: theme.textTheme.titleMedium?.copyWith(
                                          fontWeight: FontWeight.bold,
                                          color: const Color(0xFF1F5AAD),
                                        ),
                                      ),
                                    ],
                                  ),
                                  if (_data!['status']?.toString().toLowerCase() == 'returned')
                                    PopupMenuButton<String>(
                                      icon: Container(
                                        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFE6F4EA),
                                          borderRadius: BorderRadius.circular(8),
                                        ),
                                        child: Row(
                                          mainAxisSize: MainAxisSize.min,
                                          children: [
                                            Icon(Icons.table_chart, color: const Color(0xFF1B5E20), size: 16),
                                            const SizedBox(width: 4),
                                            Text(
                                              'Export',
                                              style: TextStyle(
                                                color: const Color(0xFF1B5E20),
                                                fontWeight: FontWeight.w600,
                                                fontSize: 12,
                                              ),
                                            ),
                                            const SizedBox(width: 4),
                                            Icon(Icons.arrow_drop_down, color: const Color(0xFF1B5E20), size: 16),
                                          ],
                                        ),
                                      ),
                                      onSelected: (value) async {
                                        if (value == 'excel') {
                                          await _exportReimbursePerTripToExcel();
                                        } else if (value == 'pdf') {
                                          await _exportReimbursePerTripToPdf();
                                        }
                                      },
                                      itemBuilder: (context) => [
                                        const PopupMenuItem(
                                          value: 'excel',
                                          child: Row(
                                            children: [
                                              Icon(Icons.table_chart, color: Colors.green, size: 20),
                                              SizedBox(width: 8),
                                              Text('Excel'),
                                            ],
                                          ),
                                        ),
                                        const PopupMenuItem(
                                          value: 'pdf',
                                          child: Row(
                                            children: [
                                              Icon(Icons.picture_as_pdf, color: Colors.red, size: 20),
                                              SizedBox(width: 8),
                                              Text('PDF'),
                                            ],
                                          ),
                                        ),
                                      ],
                                    ),
                                ],
                              ),
                              if (_reimburseTotal!['reimburses'] != null &&
                                  (_reimburseTotal!['reimburses'] as List).isNotEmpty)
                                Container(
                                  margin: const EdgeInsets.only(top: 12),
                                  decoration: BoxDecoration(
                                    color: Colors.white,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: Colors.grey[200]!),
                                  ),
                                  child: SingleChildScrollView(
                                    scrollDirection: Axis.horizontal,
                                    child: DataTable(
                                      headingRowColor: MaterialStateProperty.all(Colors.grey[50]!),
                                      dataRowMinHeight: 40,
                                      dataRowMaxHeight: 60,
                                      columns: const [
                                        DataColumn(label: Text('No', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                        DataColumn(label: Text('Diajukan', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                        DataColumn(label: Text('Disetujui', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                        DataColumn(label: Text('Selisih', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                        DataColumn(label: Text('Alasan', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                        DataColumn(label: Text('Lokasi', style: TextStyle(fontSize: 11, fontWeight: FontWeight.bold))),
                                      ],
                                      rows: (_reimburseTotal!['reimburses'] as List).asMap().entries.map((entry) {
                                        final idx = entry.key;
                                        final r = entry.value as Map<String, dynamic>;
                                        final amount = double.tryParse(r['amount']?.toString() ?? '0') ?? 0;
                                        final approvedAmount = double.tryParse((r['approved_amount'] ?? r['amount'])?.toString() ?? '0') ?? 0;
                                        final diff = amount - approvedAmount;
                                        return DataRow(
                                          cells: [
                                            DataCell(Text('${idx + 1}', style: const TextStyle(fontSize: 11))),
                                            DataCell(Text(formatRupiah(amount), style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600))),
                                            DataCell(Text(formatRupiah(approvedAmount), style: TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Colors.green[700]!))),
                                            DataCell(Text(formatRupiah(diff), style: TextStyle(fontSize: 11, color: diff != 0 ? Colors.orange[700]! : Colors.grey))),
                                            DataCell(Text(r['partial_approval_reason']?.toString() ?? '-', style: const TextStyle(fontSize: 11))),
                                            DataCell(Text(r['fuel_station']?.toString() ?? '-', style: const TextStyle(fontSize: 11))),
                                          ],
                                        );
                                      }).toList(),
                                    ),
                                  ),
                                ),
                              if (_reimburseTotal!['totalAmount'] != null)
                                Container(
                                  margin: const EdgeInsets.only(top: 12),
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: Colors.green[50]!,
                                    borderRadius: BorderRadius.circular(8),
                                    border: Border.all(color: Colors.green[200]!),
                                  ),
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Text(
                                        'Total Disetujui:',
                                        style: TextStyle(
                                          fontSize: 14,
                                          fontWeight: FontWeight.bold,
                                          color: Colors.green[800]!,
                                        ),
                                      ),
                                      Text(
                                        formatRupiah(_reimburseTotal!['totalAmount']),
                                        style: TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.bold,
                                          color: Colors.green[800]!,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                            ],
                          ),
                        ),
                      ),

                    const SizedBox(height: 12),

                    // Aksi untuk Driver (Return button)
                    if (_role == 'Driver' &&
                        _data!['status']?.toString().toLowerCase() ==
                            'borrowed')
                      SizedBox(
                        width: double.infinity,
                        child: ElevatedButton.icon(
                          onPressed: _processing ? null : _returnRequest,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF219150),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: const Icon(Icons.undo_rounded),
                          label: Text(_processing ? 'Memproses...' : 'Return'),
                        ),
                      ),
                  ],
                ),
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
