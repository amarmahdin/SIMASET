import 'dart:io';
import 'dart:typed_data';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:intl/intl.dart';
import 'package:flutter/services.dart';
import 'package:flutter/foundation.dart';
import '../services/api.dart';

/// Format date to Indonesian format (e.g., "26 Oktober 2025")
String _formatDateIndonesia(DateTime date) {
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
  return '${date.day} ${months[date.month - 1]} ${date.year}';
}

/// Format date time to Indonesian format (e.g., "26 Oktober 2025 08:00")
String _formatDateTimeIndonesiaFull(DateTime date) {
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
  final day = date.day.toString().padLeft(2, '0');
  final month = months[date.month - 1];
  final year = date.year;
  final hour = date.hour.toString().padLeft(2, '0');
  final minute = date.minute.toString().padLeft(2, '0');
  return '$day $month $year $hour:$minute';
}

/// Format date with city (e.g., "Jakarta, 20 Oktober 2025")
String _formatDateWithCity(DateTime? date) {
  if (date == null) return '-';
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
  final day = date.day;
  final month = months[date.month - 1];
  final year = date.year;
  return 'Jakarta, $day $month $year';
}


/// Generate "Surat Pengajuan Peminjaman Kendaraan Dinas" PDF with letterhead
Future<void> generateSuratPengajuanPdf({
  String driverName = '-',
  String employeeName = '-',
  String destination = '-',
  String purpose = '-',
  String unitKendaraan = '-',
  String nomorPolisi = '-',
  DateTime? borrowedAtPlan,
  DateTime? returnedAtPlan,
  DateTime? createdAt,
  String nomorSurat = '-',
  String status = '-',
  String uuid = '-',
}) async {
  // Fetch letterhead settings from API
  Map<String, dynamic> letterheadSettings = {
    'company_name': 'PT MALAKA UTAMA',
    'address': 'Alamat Perusahaan',
    'phone': '+00 0000 0000',
    'email': 'email@contoh.com',
    'website': 'www.contoh.com',
    'logo_url': '/assets/logo.jpg',
  };

  try {
    ensureApiInitialized();
    final response = await dio.get('/letterhead-settings');
    if (response.statusCode == 200 && response.data != null) {
      final result = response.data;
      if (result is Map && result['success'] == true && result['data'] != null) {
        final data = result['data'] as Map<String, dynamic>;
        letterheadSettings = {
          'company_name': data['company_name'] ?? 'PT MALAKA UTAMA',
          'address': data['address'] ?? 'Alamat Perusahaan',
          'phone': data['phone'] ?? '+00 0000 0000',
          'email': data['email'] ?? 'email@contoh.com',
          'website': data['website'] ?? 'www.contoh.com',
          'logo_url': data['logo_url'] ?? '/assets/logo.jpg',
        };
        debugPrint('✅ Letterhead settings loaded from API');
      }
    }
  } catch (e) {
    debugPrint('⚠️ Failed to fetch letterhead settings, using defaults: $e');
  }

  final pdf = pw.Document();

  // Load logo from assets
  pw.MemoryImage? logoImage;
  try {
    // Try with the exact path from pubspec.yaml
    final ByteData logoData = await rootBundle.load('lib/assets/logo.jpg');
    final Uint8List logoBytes = logoData.buffer.asUint8List();
    if (logoBytes.isNotEmpty) {
      logoImage = pw.MemoryImage(logoBytes);
      debugPrint('✅ Logo loaded successfully: ${logoBytes.length} bytes');
    } else {
      debugPrint('⚠️ Logo file is empty');
    }
  } catch (e) {
    debugPrint('❌ Error loading logo: $e');
    // Try alternative path without lib/ prefix
    try {
      final ByteData logoData = await rootBundle.load('assets/logo.jpg');
      final Uint8List logoBytes = logoData.buffer.asUint8List();
      if (logoBytes.isNotEmpty) {
        logoImage = pw.MemoryImage(logoBytes);
        debugPrint('✅ Logo loaded successfully with alternative path: ${logoBytes.length} bytes');
      }
    } catch (e2) {
      debugPrint('❌ Error loading logo with alternative path: $e2');
      // Continue without logo if loading fails
    }
  }

  // Format tanggal pengajuan: gunakan createdAt, fallback ke borrowedAtPlan
  final dateForTanggalPengajuan = createdAt ?? borrowedAtPlan;
  final formattedTanggalPengajuan = dateForTanggalPengajuan != null
      ? _formatDateWithCity(dateForTanggalPengajuan)
      : '-';

  // Format untuk jadwal
  final formattedBorrowed = borrowedAtPlan != null ? _formatDateTimeIndonesiaFull(borrowedAtPlan) : '-';
  final formattedReturned = returnedAtPlan != null ? _formatDateTimeIndonesiaFull(returnedAtPlan) : '-';

  pdf.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(40),
      build: (pw.Context context) {
        return [
          // Header / Kop Surat
          pw.Row(
            children: [
              // Logo from assets
              if (logoImage != null)
                pw.Container(
                  width: 60,
                  height: 60,
                  child: pw.Image(
                    logoImage!,
                    fit: pw.BoxFit.contain,
                  ),
                )
              else
                pw.Container(
                  width: 60,
                  height: 60,
                  decoration: pw.BoxDecoration(
                    border: pw.Border.all(color: PdfColors.grey),
                  ),
                  child: pw.Center(
                    child: pw.Text(
                      'LOGO',
                      style: pw.TextStyle(fontSize: 8, color: PdfColors.grey),
                    ),
                  ),
                ),
              pw.SizedBox(width: 20),
              pw.Column(
                crossAxisAlignment: pw.CrossAxisAlignment.start,
                children: [
                  pw.Text(
                    letterheadSettings['company_name'] ?? 'PT MALAKA UTAMA',
                    style: pw.TextStyle(
                      fontSize: 16,
                      fontWeight: pw.FontWeight.bold,
                      color: PdfColor.fromInt(0xFF1B5E20),
                    ),
                  ),
                  pw.SizedBox(height: 4),
                  pw.Text(
                    letterheadSettings['address'] ?? 'Alamat Perusahaan',
                    style: pw.TextStyle(fontSize: 11),
                  ),
                  pw.SizedBox(height: 2),
                  pw.Text(
                    '${letterheadSettings['phone'] ?? '+00 0000 0000'}  |  ${letterheadSettings['email'] ?? 'email@contoh.com'}  |  ${letterheadSettings['website'] ?? 'www.contoh.com'}',
                    style: pw.TextStyle(fontSize: 10),
                  ),
                ],
              ),
            ],
          ),
          pw.SizedBox(height: 12),
          pw.Divider(color: PdfColor.fromInt(0xFF1B5E20), thickness: 1),
          pw.SizedBox(height: 20),

          // Judul Surat (center)
          pw.Center(
            child: pw.Text(
              'SURAT PENGAJUAN PEMINJAMAN KENDARAAN DINAS',
              style: pw.TextStyle(
                fontSize: 13,
                fontWeight: pw.FontWeight.bold,
              ),
            ),
          ),
          pw.SizedBox(height: 18),

          // Tanggal Pengajuan (kanan)
          pw.Align(
            alignment: pw.Alignment.centerRight,
            child: pw.Text(
              'Tanggal Pengajuan: $formattedTanggalPengajuan',
              style: pw.TextStyle(
                fontSize: 10,
                fontWeight: pw.FontWeight.bold,
              ),
            ),
          ),
          pw.SizedBox(height: 18),

          // Kepada
          pw.Text(
            'Kepada Yth,',
            style: pw.TextStyle(
              fontSize: 10,
              fontWeight: pw.FontWeight.bold,
            ),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'HRD ${letterheadSettings['company_name'] ?? 'PT MALAKA UTAMA'}',
            style: pw.TextStyle(
              fontSize: 10,
              fontWeight: pw.FontWeight.bold,
            ),
          ),
          pw.SizedBox(height: 12),

          // Pembuka
          pw.Text(
            'Dengan hormat,',
            style: pw.TextStyle(fontSize: 10),
          ),
          pw.SizedBox(height: 8),
          pw.Text(
            'Bersama surat ini, kami bermaksud mengajukan permohonan peminjaman kendaraan operasional perusahaan untuk menunjang kegiatan kedinasan dengan rincian sebagai berikut:',
            style: pw.TextStyle(fontSize: 10),
          ),
          pw.SizedBox(height: 12),

          // Detail informasi (tanpa bullet point)
          pw.Text(
            'Nama Peminjam (Employee): $employeeName',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Pengendara (Driver): $driverName',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Tujuan Perjalanan: $destination',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Keperluan: $purpose',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Unit Kendaraan: $unitKendaraan',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Nomor Polisi: $nomorPolisi',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 12),

          // Jadwal Penggunaan (tanpa bullet point)
          pw.Text(
            'Jadwal Penggunaan:',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 6),
          pw.Text(
            'Waktu Pengambilan: $formattedBorrowed',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            'Waktu Pengembalian: $formattedReturned',
            style: pw.TextStyle(fontSize: 10, fontWeight: pw.FontWeight.bold),
          ),
          pw.SizedBox(height: 12),

          // Penutup
          pw.Text(
            'Demikian permohonan ini kami sampaikan. Kami berkomitmen untuk menjaga kondisi kendaraan dengan baik dan mematuhi aturan lalu lintas yang berlaku. Mohon kiranya dapat diproses sesuai dengan prosedur operasional yang ada.',
            style: pw.TextStyle(fontSize: 10),
          ),
          pw.SizedBox(height: 8),
          pw.Text(
            'Atas perhatian dan kerja samanya, kami ucapkan terima kasih.',
            style: pw.TextStyle(fontSize: 10),
          ),
          pw.SizedBox(height: 20),

          // Signature (kiri) dengan QR Code - Layout vertikal
          pw.Align(
            alignment: pw.Alignment.centerLeft,
            child: pw.Column(
              crossAxisAlignment: pw.CrossAxisAlignment.start,
              children: [
                pw.Text(
                  'Hormat Kami,',
                  style: pw.TextStyle(fontSize: 10),
                ),
                pw.SizedBox(height: 20),
                // QR Code (jika uuid tersedia)
                if (uuid != '-' && uuid.isNotEmpty)
                  pw.BarcodeWidget(
                    data: 'https://malakautama.my.id/verify/pengajuan/$uuid',
                    barcode: pw.Barcode.qrCode(),
                    width: 60,
                    height: 60,
                    color: PdfColors.black,
                  ),
                if (uuid != '-' && uuid.isNotEmpty) pw.SizedBox(height: 15),
                pw.Text(
                  employeeName != '-' ? employeeName : driverName,
                  style: pw.TextStyle(
                    fontSize: 10,
                    fontWeight: pw.FontWeight.bold,
                  ),
                ),
                pw.SizedBox(height: 18),
                pw.Text(
                  'Status : ${status != '-' ? status : '-'}',
                  style: pw.TextStyle(fontSize: 10),
                ),
              ],
            ),
          ),
        ];
      },
    ),
  );

  // Generate filename: Surat_Pengajuan_(nama employee)_(tanggal pengajuan)_(jam menit detik)
  String sanitizeFilename(String str) {
    if (str.isEmpty || str == '-') return 'Unknown';
    return str
        .replaceAll(RegExp(r'\s+'), '_') // Replace spaces with underscore
        .replaceAll(RegExp(r'[^a-zA-Z0-9_]'), '') // Remove special characters except underscore
        .substring(0, str.length > 50 ? 50 : str.length); // Limit length
  }

  String formatDateFilename(DateTime date) {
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
    final day = date.day;
    final month = months[date.month - 1];
    final year = date.year;
    return '${day}_${month}_${year}'; // Spasi jadi underscore
  }

  String formatTimeFilename(DateTime date) {
    final hours = date.hour.toString().padLeft(2, '0');
    final minutes = date.minute.toString().padLeft(2, '0');
    final seconds = date.second.toString().padLeft(2, '0');
    return '$hours:$minutes:$seconds';
  }

  final namaEmployee = sanitizeFilename(employeeName != '-' ? employeeName : driverName);
  final tanggalPengajuan = dateForTanggalPengajuan != null
      ? formatDateFilename(dateForTanggalPengajuan)
      : 'Tanggal_Tidak_Tersedia';
  final jamMenitDetik = dateForTanggalPengajuan != null
      ? formatTimeFilename(dateForTanggalPengajuan)
      : '00:00:00';

  final filename = 'Surat_Pengajuan_${namaEmployee}_${tanggalPengajuan}_${jamMenitDetik}.pdf';

  // Save and share
  final directory = await getApplicationDocumentsDirectory();
  final file = File('${directory.path}/$filename');
  await file.writeAsBytes(await pdf.save());

  await Share.shareXFiles(
    [XFile(file.path)],
    text: 'Surat Pengajuan Peminjaman Kendaraan Dinas',
  );
}
