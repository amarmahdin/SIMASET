import 'package:flutter/material.dart';
import '../services/api.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'dart:convert';
import 'mobil_edit.dart';
import '../widgets/status_chip.dart';

class MobilDetailScreen extends StatefulWidget {
  final String mobilId;
  const MobilDetailScreen({super.key, required this.mobilId});

  @override
  State<MobilDetailScreen> createState() => _MobilDetailScreenState();
}

class _MobilDetailScreenState extends State<MobilDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _mobil;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await dio.get('/mobils/${widget.mobilId}');
      if (!mounted) return;
      setState(() => _mobil = (res.data as Map<String, dynamic>?));
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat detail mobil')),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  // Helper function untuk format tanggal saja (untuk masa berlaku)
  String _formatDateOnly(String? dateString) {
    if (dateString == null || dateString.isEmpty || dateString == '-') return '-';
    try {
      // Handle format YYYY-MM-DD atau ISO datetime
      DateTime dateTime;
      if (dateString.contains('T')) {
        dateTime = DateTime.parse(dateString).toLocal();
      } else {
        // Format YYYY-MM-DD
        dateTime = DateTime.parse(dateString);
      }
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
      return dateString;
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    if (_loading) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Mobil'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }
    if (_mobil == null) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Mobil'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: Text('Mobil tidak ditemukan')),
      );
    }

    final nama = (_mobil!['nama'] ?? '-') as String;
    final tipe = (_mobil!['tipe'] ?? '-') as String;
    final tahun = (_mobil!['tahun'] ?? '-') as String;
    final kapasitasKursi = (_mobil!['kapasitas_kursi'] ?? '-').toString();
    final masaBerlakuStnkRaw = _mobil!['masa_berlaku_stnk'];
    final masaBerlakuAsuransiRaw = _mobil!['masa_berlaku_asuransi'];
    final merk = (_mobil!['merk'] ?? '-') as String;
    final noPolisi = (_mobil!['no_polisi'] ?? '-') as String;
    final warna = (_mobil!['warna'] ?? '-') as String;
    final deskripsi = (_mobil!['deskripsi'] ?? '-') as String;
    
    // Handle barang - bisa berupa List, String (JSON), atau null
    List<dynamic> barang = [];
    final barangRaw = _mobil!['barang'];
    if (barangRaw != null) {
      if (barangRaw is List) {
        barang = barangRaw;
      } else if (barangRaw is String) {
        try {
          // Try to parse JSON string
          if (barangRaw.isNotEmpty && barangRaw != 'null' && barangRaw.trim().isNotEmpty) {
            if (barangRaw.startsWith('[') || barangRaw.startsWith('{')) {
              final decoded = jsonDecode(barangRaw);
              if (decoded is List) {
                barang = decoded;
              } else if (decoded is Map) {
                barang = [decoded];
              }
            }
          }
        } catch (e) {
          // If parsing fails, treat as empty list
          barang = [];
        }
      }
    }
    
    final statusRaw = _mobil!['status'] ?? '-';
    
    String status;
    if (statusRaw == null || statusRaw == '-') {
      status = '-';
    } else {
      final s = statusRaw.toString();
      if (s.toLowerCase() == 'available') {
        status = 'Available';
      } else if (s.toLowerCase() == 'in use') {
        status = 'In Use';
      } else if (s.toLowerCase() == 'maintenance') {
        status = 'Maintenance';
      } else {
        status = s;
      }
    }

    String imageUrl = (_mobil!['url'] ?? '') as String;
    if (imageUrl.isNotEmpty && !kIsWeb && Platform.isAndroid) {
      imageUrl = imageUrl.replaceFirst('http://localhost:', 'http://10.0.2.2:');
    }

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Mobil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            onPressed: () async {
              final updated = await Navigator.of(context).push<bool>(
                MaterialPageRoute(builder: (_) => MobilEditScreen(mobilId: widget.mobilId)),
              );
              if (updated == true && mounted) _load();
            },
            icon: const Icon(Icons.edit_rounded),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Center(
                child: Container(
                  width: double.infinity,
                  constraints: const BoxConstraints(maxWidth: 300, maxHeight: 300),
                  decoration: BoxDecoration(
                    color: Colors.grey.shade100,
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(color: Colors.grey.shade300),
                  ),
                    child: ClipRRect(
                    borderRadius: BorderRadius.circular(12),
                    child: imageUrl.isNotEmpty
                        ? Image.network(
                            imageUrl,
                            fit: BoxFit.contain,
                            errorBuilder: (context, error, stackTrace) {
                              return Container(
                                width: double.infinity,
                                height: 200,
                                decoration: BoxDecoration(
                                  color: Colors.grey.shade100,
                                  borderRadius: BorderRadius.circular(12),
                                ),
                                child: const Icon(
                                  Icons.directions_car,
                                  size: 80,
                                  color: Color(0xFF219150),
                                ),
                              );
                            },
                            loadingBuilder: (context, child, loadingProgress) {
                              if (loadingProgress == null) return child;
                              return Container(
                                width: double.infinity,
                                height: 200,
                                color: Colors.grey.shade200,
                                child: const Center(
                                  child: CircularProgressIndicator(),
                                ),
                              );
                            },
                          )
                        : Container(
                            width: double.infinity,
                            height: 200,
                            decoration: BoxDecoration(
                              color: Colors.grey.shade100,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: const Icon(
                              Icons.directions_car,
                              size: 80,
                              color: Color(0xFF219150),
                            ),
                          ),
                  ),
                ),
              ),
              const SizedBox(height: 16),
              Center(
                child: Text(
                  nama,
                  style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
                ),
              ),
              const SizedBox(height: 6),
              Center(
                child: StatusChip(status: status, type: 'mobil'),
              ),
              const SizedBox(height: 16),
              // Seksi Informasi Umum
              Card(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Informasi Umum', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 12),
                      _InfoRow(icon: Icons.directions_car_outlined, label: 'Nama', value: nama),
                      _InfoRow(icon: Icons.category_outlined, label: 'Tipe', value: tipe),
                      _InfoRow(icon: Icons.calendar_today_outlined, label: 'Tahun', value: tahun),
                      _InfoRow(icon: Icons.event_seat_outlined, label: 'Kapasitas Kursi', value: kapasitasKursi),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),
              // Seksi Informasi Kendaraan
              Card(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Informasi Kendaraan', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 12),
                      _InfoRow(icon: Icons.directions_car_rounded, label: 'Merk', value: merk),
                      _InfoRow(icon: Icons.confirmation_number_outlined, label: 'Nomor Polisi', value: noPolisi),
                      _InfoRow(icon: Icons.palette_outlined, label: 'Warna', value: warna),
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Icon(Icons.verified_user_outlined, color: const Color(0xFF219150)),
                            const SizedBox(width: 12),
                            SizedBox(
                              width: 140,
                              child: Text('Status', style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
                            ),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Align(
                                alignment: Alignment.centerRight,
                                child: StatusChip(status: status, type: 'mobil'),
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
              // Seksi Dokumen
              Card(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text('Dokumen', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                      const SizedBox(height: 12),
                      _InfoRow(icon: Icons.description_outlined, label: 'Masa Berlaku STNK', value: _formatDateOnly(masaBerlakuStnkRaw?.toString())),
                      _InfoRow(icon: Icons.description_outlined, label: 'Masa Berlaku Asuransi', value: _formatDateOnly(masaBerlakuAsuransiRaw?.toString())),
                    ],
                  ),
                ),
              ),
              if (deskripsi.isNotEmpty && deskripsi != '-') ...[
                const SizedBox(height: 12),
                // Seksi Deskripsi
                Card(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Deskripsi', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 12),
                        Text(deskripsi, style: theme.textTheme.bodyMedium),
                      ],
                    ),
                  ),
                ),
              ],
              if (barang.isNotEmpty) ...[
                const SizedBox(height: 12),
                // Seksi Barang
                Card(
                  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Barang', style: theme.textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700)),
                        const SizedBox(height: 12),
                        ...barang.asMap().entries.map((entry) {
                          final index = entry.key;
                          final item = entry.value;
                          
                          String nama = '';
                          String jumlah = '';
                          
                          if (item is Map) {
                            nama = (item['nama'] ?? item['name'] ?? '').toString();
                            jumlah = (item['jumlah'] ?? item['quantity'] ?? item['qty'] ?? '').toString();
                          } else if (item != null) {
                            nama = item.toString();
                          }
                          
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(Icons.inventory_2_outlined, size: 16, color: Colors.grey.shade600),
                                const SizedBox(width: 8),
                                Text('${index + 1}.', style: theme.textTheme.bodyMedium),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(nama, style: theme.textTheme.bodyMedium),
                                ),
                                if (jumlah.isNotEmpty && jumlah != '0')
                                  Text(
                                    jumlah,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      fontWeight: FontWeight.w600,
                                      color: const Color(0xFF219150),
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
              ],
            ],
          ),
        ),
      ),
    );
  }
}

class _InfoRow extends StatelessWidget {
  final IconData icon;
  final String label;
  final String value;
  const _InfoRow({required this.icon, required this.label, required this.value});

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    const double labelWidth = 140;
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 6),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, color: const Color(0xFF219150)),
          const SizedBox(width: 12),
          SizedBox(
            width: labelWidth,
            child: Text(label, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600)),
          ),
          const SizedBox(width: 8),
          Expanded(
            child: Text(value, textAlign: TextAlign.right, style: theme.textTheme.bodyMedium),
          ),
        ],
      ),
    );
  }
}


