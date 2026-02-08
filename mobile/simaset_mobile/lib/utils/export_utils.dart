import 'dart:io';
import 'package:excel/excel.dart';
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import 'package:intl/intl.dart';
import 'package:flutter/foundation.dart';
import '../services/api.dart';

// Format currency to RP. 30.000
String formatRupiah(dynamic value) {
  if (value == null || value == '' || value == '-') return '-';
  try {
    final number = double.parse(value.toString());
    final rounded = number.round();
    final formatted = NumberFormat('#,###', 'id_ID').format(rounded);
    return 'RP. $formatted';
  } catch (e) {
    return value.toString();
  }
}

// Format date to Indonesian format for export
String formatDateForExport(String? value) {
  if (value == null || value == '') return '-';
  try {
    final date = DateTime.parse(value).toLocal();
    return DateFormat('dd MMMM yyyy HH:mm', 'id_ID').format(date);
  } catch (e) {
    return value;
  }
}

// Export to Excel (simple version with headers and rows)
Future<void> exportToExcel({
  required String filename,
  required String sheetName,
  required List<String> headers,
  required List<List<dynamic>> rows,
}) async {
  if (rows.isEmpty) {
    throw Exception('Tidak ada data yang dapat diekspor.');
  }

  final excel = Excel.createExcel();
  excel.delete('Sheet1');
  final sheet = excel[sheetName];

  // Add header row
  for (var i = 0; i < headers.length; i++) {
    final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: i, rowIndex: 0));
    cell.value = headers[i];
    cell.cellStyle = CellStyle(
      bold: true,
      backgroundColorHex: '#1B5E20',
      fontColorHex: '#FFFFFF',
    );
  }

  // Add data rows
  for (var rowIdx = 0; rowIdx < rows.length; rowIdx++) {
    final row = rows[rowIdx];
    for (var colIdx = 0; colIdx < row.length; colIdx++) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: colIdx, rowIndex: rowIdx + 1));
      final value = row[colIdx];
      cell.value = (value == null || value == '') ? '-' : value.toString();
    }
  }

  // Save file
  final bytes = excel.save();
  if (bytes == null) {
    throw Exception('Gagal membuat file Excel.');
  }

  // Get directory
  final directory = await getApplicationDocumentsDirectory();
  final file = File('${directory.path}/$filename');
  await file.writeAsBytes(bytes);

  // Share file
  await Share.shareXFiles(
    [XFile(file.path)],
    text: 'Export Excel',
  );
}

class ExportUtils {
  // Format currency to RP. 30.000
  static String formatCurrency(dynamic value) {
    return formatRupiah(value);
  }

  // Format date to Indonesian format
  static String formatDate(dynamic value) {
    if (value == null || value == '') return '-';
    try {
      DateTime date;
      if (value is String) {
        date = DateTime.parse(value);
      } else if (value is DateTime) {
        date = value;
      } else {
        return value.toString();
      }
      return DateFormat('dd MMMM yyyy HH:mm', 'id_ID').format(date.toLocal());
    } catch (e) {
      return value.toString();
    }
  }

  // Export to Excel (with Map data)
  static Future<void> exportToExcelFromMap({
    required String title,
    required List<Map<String, dynamic>> data,
    required String filename,
    String worksheetName = 'Sheet1',
  }) async {
    if (data.isEmpty) {
      throw Exception('Tidak ada data yang dapat diekspor.');
    }

    final excel = Excel.createExcel();
    excel.delete('Sheet1');
    final sheet = excel[worksheetName];

    // Get all unique keys from data
    final keys = <String>{};
    for (var row in data) {
      keys.addAll(row.keys);
    }
    final sortedKeys = keys.toList()..sort();

    // Add header row
    for (var i = 0; i < sortedKeys.length; i++) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: i, rowIndex: 0));
      cell.value = sortedKeys[i];
      cell.cellStyle = CellStyle(
        bold: true,
        backgroundColorHex: '#1B5E20',
        fontColorHex: '#FFFFFF',
      );
    }

    // Add data rows
    for (var rowIdx = 0; rowIdx < data.length; rowIdx++) {
      final rowData = data[rowIdx];
      for (var colIdx = 0; colIdx < sortedKeys.length; colIdx++) {
        final key = sortedKeys[colIdx];
        final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: colIdx, rowIndex: rowIdx + 1));
        final value = rowData[key];
        cell.value = (value == null || value == '') ? '-' : value.toString();
      }
    }

    // Save file
    final bytes = excel.save();
    if (bytes == null) {
      throw Exception('Gagal membuat file Excel.');
    }

    // Get directory
    final directory = await getApplicationDocumentsDirectory();
    final file = File('${directory.path}/$filename');
    await file.writeAsBytes(bytes);

    // Share file
    await Share.shareXFiles(
      [XFile(file.path)],
      text: 'Export $title',
    );
  }

  // Export to PDF (static method - wrapper)
  static Future<void> exportToPdfStatic({
    required String title,
    required List<String> headers,
    required List<List<String>> rows,
    required String filename,
  }) async {
    await exportToPdf(
      title: title,
      headers: headers,
      rows: rows,
      filename: filename,
    );
  }
}

// Export to PDF (standalone function)
Future<void> exportToPdf({
  required String title,
  required List<String> headers,
  required List<List<String>> rows,
  required String filename,
}) async {
  if (rows.isEmpty) {
    throw Exception('Tidak ada data yang dapat diekspor.');
  }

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
    await ensureApiInitialized();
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

  pdf.addPage(
    pw.MultiPage(
      pageFormat: PdfPageFormat.a4,
      margin: const pw.EdgeInsets.all(40),
      build: (pw.Context context) {
        return [
          // Header
          pw.Row(
            children: [
              pw.Text(
                letterheadSettings['company_name'] ?? 'PT MALAKA UTAMA',
                style: pw.TextStyle(
                  fontSize: 16,
                  fontWeight: pw.FontWeight.bold,
                  color: PdfColors.green.shade(700),
                ),
              ),
            ],
          ),
          pw.SizedBox(height: 8),
          pw.Text(
            letterheadSettings['address'] ?? 'Alamat Perusahaan',
            style: pw.TextStyle(fontSize: 11),
          ),
          pw.SizedBox(height: 4),
          pw.Text(
            '${letterheadSettings['phone'] ?? '+00 0000 0000'}  |  ${letterheadSettings['email'] ?? 'email@contoh.com'}  |  ${letterheadSettings['website'] ?? 'www.contoh.com'}',
            style: pw.TextStyle(fontSize: 10),
          ),
          pw.SizedBox(height: 12),
          pw.Divider(color: PdfColors.green.shade(700), thickness: 1),
          pw.SizedBox(height: 16),
          // Title
          pw.Text(
            title,
            style: pw.TextStyle(
              fontSize: 14,
              fontWeight: pw.FontWeight.bold,
            ),
          ),
          pw.SizedBox(height: 12),
          // Table
          pw.Table(
            border: pw.TableBorder.all(color: PdfColors.grey.shade(300), width: 0.5),
            children: [
              // Header row
              pw.TableRow(
                decoration: const pw.BoxDecoration(
                  color: PdfColor.fromInt(0xFF1B5E20),
                ),
                children: headers.map((header) => pw.Padding(
                  padding: const pw.EdgeInsets.all(6),
                  child: pw.Text(
                    header,
                    style: pw.TextStyle(
                      color: PdfColors.white,
                      fontSize: 9,
                      fontWeight: pw.FontWeight.bold,
                    ),
                  ),
                )).toList(),
              ),
              // Data rows
              ...rows.asMap().entries.map((entry) {
                final index = entry.key;
                final row = entry.value;
                return pw.TableRow(
                  decoration: index % 2 == 0
                      ? const pw.BoxDecoration(color: PdfColors.grey100)
                      : null,
                  children: row.map((cell) => pw.Padding(
                    padding: const pw.EdgeInsets.all(6),
                    child: pw.Text(
                      cell,
                      style: pw.TextStyle(fontSize: 9),
                    ),
                  )).toList(),
                );
              }),
            ],
          ),
        ];
      },
    ),
  );

  // Save and share
  final directory = await getApplicationDocumentsDirectory();
  final file = File('${directory.path}/$filename');
  await file.writeAsBytes(await pdf.save());

  await Share.shareXFiles(
    [XFile(file.path)],
    text: 'Export $title',
  );
}

// Export Reimburse Summary per Trip (Excel)
Future<void> exportReimburseSummaryToExcel({
  required List<Map<String, dynamic>> reimburses,
  required double totalRequested,
  required double totalApproved,
  DateTime? approvalDate,
  Map<String, dynamic>? tripInfo,
  required String filename,
  String worksheetName = 'Ringkasan Reimburse',
}) async {
  if (reimburses.isEmpty) {
    throw Exception('Tidak ada data reimburse yang dapat diekspor.');
  }

  final excel = Excel.createExcel();
  excel.delete('Sheet1');
  final sheet = excel[worksheetName];

  // Headers
  final headers = [
    'No',
    'Description',
    'Fuel Station',
    'Amount Requested',
    'Amount Approved',
    'Date',
    'Borrower',
    'Driver',
    'Car Plate',
  ];

  // Add header row
  for (var i = 0; i < headers.length; i++) {
    final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: i, rowIndex: 0));
    cell.value = headers[i];
    cell.cellStyle = CellStyle(
      bold: true,
      backgroundColorHex: '#1B5E20',
      fontColorHex: '#FFFFFF',
    );
  }

  // Add data rows
  for (var rowIdx = 0; rowIdx < reimburses.length; rowIdx++) {
    final item = reimburses[rowIdx];
    final dateStr = item['date']?.toString() ?? 
                   item['approvedAt']?.toString() ?? 
                   item['created_at']?.toString() ?? '';
    final dateFormatted = dateStr.isNotEmpty 
        ? formatDateForExport(dateStr)
        : '-';
    
    final rowData = [
      (rowIdx + 1).toString(),
      item['description']?.toString() ?? '-',
      item['fuel_station']?.toString() ?? '-',
      formatRupiah(item['amount']),
      formatRupiah(item['approved_amount'] ?? item['amount']),
      dateFormatted,
      item['borrower_name']?.toString() ?? '-',
      item['driver_name']?.toString() ?? '-',
      item['car_plate']?.toString() ?? '-',
    ];
    
    for (var colIdx = 0; colIdx < rowData.length; colIdx++) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: colIdx, rowIndex: rowIdx + 1));
      cell.value = rowData[colIdx];
    }
  }

  // Add summary row
  final summaryRowIdx = reimburses.length + 1;
  final approvalDateStr = approvalDate != null ? formatDateForExport(approvalDate.toIso8601String()) : '';
  final summaryRow = [
    '',
    '',
    '',
    'Total yang Diajukan: ${formatRupiah(totalRequested)}',
    'Total yang Disetujui: ${formatRupiah(totalApproved)}',
    approvalDateStr.isNotEmpty ? 'Disetujui: $approvalDateStr' : '',
    '',
    '',
    '',
  ];
  for (var colIdx = 0; colIdx < summaryRow.length; colIdx++) {
    final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: colIdx, rowIndex: summaryRowIdx));
    cell.value = summaryRow[colIdx];
  }

  // Add trip info if available
  if (tripInfo != null) {
    var infoRowIdx = summaryRowIdx + 1;
    
    // Empty row
    for (var colIdx = 0; colIdx < headers.length; colIdx++) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: colIdx, rowIndex: infoRowIdx));
      cell.value = '';
    }
    infoRowIdx++;
    
    if (tripInfo['destination'] != null) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 0, rowIndex: infoRowIdx));
      cell.value = 'Tujuan';
      final descCell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 1, rowIndex: infoRowIdx));
      descCell.value = tripInfo['destination'].toString();
      infoRowIdx++;
    }
    
    if (tripInfo['purpose'] != null) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 0, rowIndex: infoRowIdx));
      cell.value = 'Keperluan';
      final descCell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 1, rowIndex: infoRowIdx));
      descCell.value = tripInfo['purpose'].toString();
      infoRowIdx++;
    }
    
    if (tripInfo['driver'] != null) {
      final cell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 0, rowIndex: infoRowIdx));
      cell.value = 'Pengemudi';
      final descCell = sheet.cell(CellIndex.indexByColumnRow(columnIndex: 1, rowIndex: infoRowIdx));
      descCell.value = tripInfo['driver'].toString();
    }
  }

  // Save file
  final bytes = excel.save();
  if (bytes == null) {
    throw Exception('Gagal membuat file Excel.');
  }

  // Get directory
  final directory = await getApplicationDocumentsDirectory();
  final file = File('${directory.path}/$filename');
  await file.writeAsBytes(bytes);

  // Share file
  await Share.shareXFiles(
    [XFile(file.path)],
    text: 'Export Ringkasan Reimburse',
  );
}

// Export Reimburse Summary per Trip (PDF)
Future<void> exportReimburseSummaryToPdf({
  required List<Map<String, dynamic>> reimburses,
  required double totalRequested,
  required double totalApproved,
  DateTime? approvalDate,
  Map<String, dynamic>? tripInfo,
  required String filename,
}) async {
  if (reimburses.isEmpty) {
    throw Exception('Tidak ada data reimburse yang dapat diekspor.');
  }

  final headers = [
    'No',
    'Diajukan',
    'Disetujui',
    'Selisih',
    'Alasan',
    'Lokasi',
  ];

  final rows = reimburses.asMap().entries.map((entry) {
    final idx = entry.key;
    final r = entry.value;
    final amount = double.tryParse(r['amount']?.toString() ?? '0') ?? 0;
    final approvedAmount = double.tryParse((r['approved_amount'] ?? r['amount'])?.toString() ?? '0') ?? 0;
    final diff = amount - approvedAmount;
    
    return [
      (idx + 1).toString(),
      formatRupiah(amount),
      formatRupiah(approvedAmount),
      formatRupiah(diff),
      r['partial_approval_reason']?.toString() ?? '-',
      r['fuel_station']?.toString() ?? '-',
    ].map((e) => e.toString()).toList();
  }).toList();

  await exportToPdf(
    title: 'Ringkasan Reimburse',
    headers: headers,
    rows: rows,
    filename: filename,
  );
}
