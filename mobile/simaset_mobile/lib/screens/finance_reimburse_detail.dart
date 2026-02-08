import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:intl/intl.dart';
import 'dart:io';
import 'dart:convert';
import '../services/api.dart';
import 'package:dio/dio.dart';
import 'package:image_picker/image_picker.dart';

class FinanceReimburseDetailScreen extends StatefulWidget {
  final String reimburseId;

  const FinanceReimburseDetailScreen({super.key, required this.reimburseId});

  @override
  State<FinanceReimburseDetailScreen> createState() =>
      _FinanceReimburseDetailScreenState();
}

class _FinanceReimburseDetailScreenState
    extends State<FinanceReimburseDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _reimburseData;
  bool _actionLoading = false;
  String? _userRole; // Store user role to check if finance
  final TextEditingController _rejectReasonController = TextEditingController();
  final TextEditingController _approvedAmountController =
      TextEditingController();
  final TextEditingController _partialReasonController =
      TextEditingController();
  final ImagePicker _picker = ImagePicker();
  final List<File> _transferProofs = [];

  @override
  void initState() {
    super.initState();
    _loadUserRole();
    _loadReimburseDetail();
  }

  Future<void> _loadUserRole() async {
    try {
      final response = await dio.get('/me');
      if (mounted && response.data is Map) {
        setState(() {
          _userRole = response.data['role']?.toString() ?? 
                     response.data['Role']?['name']?.toString() ??
                     response.data['jabatan']?.toString();
        });
      }
    } catch (e) {
      debugPrint('Error loading user role: $e');
    }
  }

  @override
  void dispose() {
    _rejectReasonController.dispose();
    _approvedAmountController.dispose();
    _partialReasonController.dispose();
    super.dispose();
  }

  Future<void> _loadReimburseDetail() async {
    try {
      setState(() => _loading = true);
      final response = await dio.get(
        '/finance/reimburse/${widget.reimburseId}',
      );

      if (mounted) {
        if (response.data is Map && response.data['success'] == true) {
          final rawData = response.data['data'];
          debugPrint('🔍 [Finance Reimburse Detail] Raw data from backend:');
          debugPrint('  - amount: ${rawData['amount']} (type: ${rawData['amount'].runtimeType})');
          debugPrint('  - approved_amount: ${rawData['approved_amount']} (type: ${rawData['approved_amount']?.runtimeType})');
          debugPrint('  - status: ${rawData['status']}');
          debugPrint('  - trip: ${rawData['trip']}');
          debugPrint('  - trip purpose: ${rawData['trip']?['purpose']}');
          debugPrint('  - trip destination: ${rawData['trip']?['destination']}');
          debugPrint('  - trip borrowed_at_plan: ${rawData['trip']?['borrowed_at_plan']}');
          debugPrint('  - purpose (direct): ${rawData['purpose']}');
          debugPrint('  - destination (direct): ${rawData['destination']}');
          debugPrint('  - borrowed_at_plan (direct): ${rawData['borrowed_at_plan']}');
          
          setState(() {
            _reimburseData = rawData;
            _loading = false;
            // For form input: ALWAYS use original amount (yang diajukan employee)
            // This allows finance to see what employee submitted and adjust if needed
            final amt = _reimburseData?['amount'];
            
            int? amountValue;
            if (amt is num) {
              amountValue = amt.toInt();
              debugPrint('🔍 [Finance Reimburse Detail] Form input amount (num): $amountValue');
            } else if (amt is String) {
              // Remove ALL non-digit characters before parsing
              final clean = amt.replaceAll(RegExp(r'[^\d]'), '').trim();
              if (clean.isNotEmpty) {
                final parsed = int.tryParse(clean);
                if (parsed != null) {
                  amountValue = parsed;
                  debugPrint('🔍 [Finance Reimburse Detail] Form input amount (string): "$amt" -> clean: "$clean" -> parsed: $amountValue');
                } else {
                  debugPrint('⚠️ [Finance Reimburse Detail] Failed to parse amount: "$amt"');
                }
              }
            } else if (amt != null) {
              try {
                final str = amt.toString();
                final clean = str.replaceAll(RegExp(r'[^\d]'), '').trim();
                if (clean.isNotEmpty) {
                  final parsed = int.tryParse(clean);
                  amountValue = parsed;
                  debugPrint('🔍 [Finance Reimburse Detail] Form input amount (other): "$str" -> clean: "$clean" -> parsed: $amountValue');
                }
              } catch (e) {
                debugPrint('⚠️ [Finance Reimburse Detail] Error parsing amount: $e');
              }
            }
            
            if (amountValue != null && amountValue > 0) {
              _approvedAmountController.text = _formatThousands(
                amountValue.toString(),
              );
              debugPrint('🔍 [Finance Reimburse Detail] Form controller set to: "${_approvedAmountController.text}"');
            } else {
              debugPrint('⚠️ [Finance Reimburse Detail] Amount value is null or <= 0: $amountValue');
            }
            
            // Set partial approval reason if exists
            final partialReason = _reimburseData?['partial_approval_reason']?.toString();
            if (partialReason != null && partialReason.isNotEmpty) {
              _partialReasonController.text = partialReason;
            }
          });
        } else {
          setState(() => _loading = false);
          if (mounted) {
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Gagal memuat detail reimburse')),
            );
          }
        }
      }
    } catch (e) {
      debugPrint('❌ [Finance Reimburse Detail] Error: $e');
      if (mounted) {
        setState(() => _loading = false);
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error: ${e.toString()}')));
      }
    }
  }

  Future<void> _approveReimburse() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Konfirmasi'),
        content: const Text(
          'Apakah Anda yakin ingin menyetujui reimburse ini?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF219150),
              foregroundColor: Colors.white,
            ),
            child: const Text('Setujui'),
          ),
        ],
      ),
    );

    if (!mounted) return;

    if (confirm != true) return;

    final data = _reimburseData;
    if (data == null) return;

    double originalAmount = 0;
    final amountValue = data['amount'];
    if (amountValue != null) {
      if (amountValue is num) {
        originalAmount = amountValue.toDouble();
      } else if (amountValue is String) {
        originalAmount = double.tryParse(amountValue) ?? 0.0;
      }
    }

    final amtStr = _approvedAmountController.text.trim();
    final approvedAmountValue = amtStr.isEmpty
        ? originalAmount
        : (double.tryParse(amtStr.replaceAll('.', '').replaceAll(',', '')) ??
              originalAmount);

    if (approvedAmountValue < 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Jumlah yang disetujui tidak valid')),
      );
      return;
    }

    final isPartialApproval = approvedAmountValue != originalAmount;
    if (isPartialApproval && _partialReasonController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan',
          ),
        ),
      );
      return;
    }

    final isPersonalSource = _isPersonalSource();
    if (isPersonalSource && _transferProofs.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text(
            'Bukti transfer wajib diupload untuk sumber dana pribadi',
          ),
        ),
      );
      return;
    }

    setState(() => _actionLoading = true);
    try {
      final form = FormData();

      if (isPersonalSource) {
        for (final f in _transferProofs) {
          form.files.add(
            MapEntry(
              'transferProof',
              await MultipartFile.fromFile(
                f.path,
                filename: f.path.split('/').last,
              ),
            ),
          );
        }
      } else {
        form.fields.add(MapEntry('no_transfer_proof', 'true'));
        form.fields.add(MapEntry('skipTransferProof', 'true'));
        form.fields.add(MapEntry('isNonPersonal', 'true'));
        form.fields.add(MapEntry('transferProofOptional', 'true'));
      }

      form.fields.add(
        MapEntry('approved_amount', approvedAmountValue.toInt().toString()),
      );

      if (isPartialApproval) {
        form.fields.add(
          MapEntry(
            'partial_approval_reason',
            _partialReasonController.text.trim(),
          ),
        );
      }

      final sourceType = data['source_type']?.toString();
      if (sourceType != null && sourceType.isNotEmpty) {
        form.fields.add(MapEntry('sourceType', sourceType));
        form.fields.add(MapEntry('source_type', sourceType));
      }

      final response = await dio.put(
        '/finance/reimburse/${widget.reimburseId}/approve',
        data: form,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
      );

      if (response.statusCode == 200) {
        if (mounted) {
          final msg = isPartialApproval
              ? 'Reimburse disetujui sebagian'
              : 'Reimburse berhasil disetujui!';
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(msg), backgroundColor: Colors.green),
          );
          Navigator.of(context).pop(true);
        }
      }
    } catch (e) {
      debugPrint('❌ [Finance Reimburse Detail] Error approving: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal menyetujui reimburse: ${e.toString()}'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _actionLoading = false);
      }
    }
  }

  Future<void> _rejectReimburse() async {
    if (_rejectReasonController.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Mohon isi alasan penolakan')),
      );
      return;
    }

    setState(() => _actionLoading = true);
    try {
      final response = await dio.put(
        '/finance/reimburse/${widget.reimburseId}/reject',
        data: {'rejection_reason': _rejectReasonController.text.trim()},
      );

      if (response.statusCode == 200) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Reimburse berhasil ditolak'),
              backgroundColor: Colors.orange,
            ),
          );
          Navigator.of(context).pop(true);
        }
      }
    } catch (e) {
      debugPrint('❌ [Finance Reimburse Detail] Error rejecting: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal menolak reimburse: ${e.toString()}'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _actionLoading = false);
        _rejectReasonController.clear();
      }
    }
  }

  String _buildImageUrl(String? filename) {
    if (filename == null || filename.isEmpty) return '';

    if (filename.startsWith('http://') || filename.startsWith('https://')) {
      if (!kIsWeb && Platform.isAndroid) {
        return filename.replaceFirst('http://localhost', 'http://10.0.2.2');
      }
      return filename;
    }

    String baseUrl = dio.options.baseUrl;
    if (!kIsWeb && Platform.isAndroid && baseUrl.contains('localhost')) {
      baseUrl = baseUrl.replaceFirst('http://localhost', 'http://10.0.2.2');
    }

    final cleanFilename = filename.startsWith('/')
        ? filename.substring(1)
        : filename;

    // Check if filename starts with 'reimburse-' to determine the correct folder
    String folder = 'uploads';
    if (cleanFilename.startsWith('reimburse-')) {
      folder = 'uploads/reimburse';
    }

    return '$baseUrl/$folder/$cleanFilename';
  }

  String _formatDate(String dateString) {
    try {
      final dt = DateTime.parse(dateString).toLocal();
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
      final day = dt.day.toString().padLeft(2, '0');
      final month = monthNames[dt.month - 1];
      final year = dt.year.toString();
      return '$day $month $year';
    } catch (_) {
      return dateString;
    }
  }

  String _formatDateTime(String dateString) {
    try {
      final dt = DateTime.parse(dateString).toLocal();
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
      final day = dt.day.toString().padLeft(2, '0');
      final month = monthNames[dt.month - 1];
      final year = dt.year.toString();
      final hour = dt.hour.toString().padLeft(2, '0');
      final minute = dt.minute.toString().padLeft(2, '0');
      return '$day $month $year $hour:$minute';
    } catch (_) {
      return dateString;
    }
  }

  String _getStatusLabel(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return 'Pending';
      case 'approved':
        return 'Approved';
      case 'rejected':
        return 'Rejected';
      default:
        return status ?? '-';
    }
  }

  Color _getStatusColor(String? status) {
    switch (status?.toLowerCase()) {
      case 'pending':
        return Colors.orange;
      case 'approved':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      default:
        return Colors.grey;
    }
  }

  String _getFundingLabel(Map<String, dynamic> r) {
    final type = r['source_type']?.toString().toLowerCase();
    if (type != null && type.isNotEmpty) {
      if (type.contains('personal') || type.contains('pribadi')) {
        return 'Dana Pribadi';
      }
      if (type.contains('advance') ||
          type.contains('advance_release') ||
          type.contains('uang_muka')) {
        return 'Advance';
      }
      if (type.contains('company') ||
          type.contains('perusahaan') ||
          type.contains('kas') ||
          type.contains('wallet') ||
          type.contains('dompet') ||
          type.contains('company_cash')) {
        return 'Kas Perusahaan';
      }
    }

    String raw = '';
    for (final key in [
      'fund_source',
      'funding_source',
      'source',
      'payment_source',
      'paid_from',
      'paid_from_type',
      'payment_source_type',
    ]) {
      final v = r[key];
      if (v is String && v.trim().isNotEmpty) {
        raw = v.trim().toLowerCase();
        break;
      }
    }
    if (raw.isNotEmpty) {
      if (raw.contains('personal') || raw.contains('pribadi')) {
        return 'Dana Pribadi';
      }
      if (raw.contains('advance') ||
          raw.contains('advance_release') ||
          raw.contains('uang_muka')) {
        return 'Advance';
      }
      if (raw.contains('company') ||
          raw.contains('perusahaan') ||
          raw.contains('kas') ||
          raw.contains('wallet') ||
          raw.contains('dompet') ||
          raw.contains('company_cash')) {
        return 'Kas Perusahaan';
      }
    }

    if (r['advance'] != null ||
        r['advance_id'] != null ||
        r['advanceUuid'] != null ||
        r['advance_uuid'] != null) {
      return 'Advance';
    }
    if (r['wallet'] != null ||
        r['wallet_id'] != null ||
        r['walletUuid'] != null ||
        r['wallet_uuid'] != null) {
      return 'Kas Perusahaan';
    }
    return 'Dana Pribadi';
  }

  bool _isPersonalSource() {
    final r = _reimburseData;
    if (r == null) return false;

    final type = r['source_type']?.toString().toLowerCase();
    if (type != null && type.isNotEmpty) {
      if (type.contains('personal') || type.contains('pribadi')) {
        return true;
      }
      if (type.contains('advance')) {
        return false;
      }
      if (type.contains('company') ||
          type.contains('kas') ||
          type.contains('wallet')) {
        return false;
      }
    }

    String raw = '';
    for (final key in [
      'fund_source',
      'funding_source',
      'source',
      'payment_source',
      'paid_from',
    ]) {
      final v = r[key];
      if (v is String && v.trim().isNotEmpty) {
        raw = v.trim().toLowerCase();
        break;
      }
    }
    if (raw.isNotEmpty) {
      if (raw.contains('personal') || raw.contains('pribadi')) {
        return true;
      }
      if (raw.contains('advance')) {
        return false;
      }
      if (raw.contains('company') ||
          raw.contains('kas') ||
          raw.contains('wallet') ||
          raw.contains('company_cash')) {
        return false;
      }
    }

    if (r['advance'] != null ||
        r['advance_id'] != null ||
        r['advanceUuid'] != null) {
      return false;
    }
    if (r['wallet'] != null || r['wallet_id'] != null) {
      return false;
    }
    return true;
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    if (_loading) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Reimburse'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_reimburseData == null) {
      return Scaffold(
        backgroundColor: Colors.grey[100],
        appBar: AppBar(
          title: const Text('Detail Reimburse'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: Text('Data tidak ditemukan')),
      );
    }

    final data = _reimburseData!;
    final status = data['status']?.toString() ?? ''; // Declare status early
    final driverName =
        data['driver']?['name'] ??
        data['driver_name']?.toString() ??
        'Unknown Driver';
    final employeeName =
        data['trip']?['user']?['name']?.toString() ??
        data['employee_name']?.toString() ??
        '-';
    String submitterName =
        data['submitted_by_name']?.toString().trim() ??
            data['submitter_name']?.toString().trim() ??
            data['submitter']?['name']?.toString().trim() ??
            data['user']?['name']?.toString().trim() ??
            data['created_by_name']?.toString().trim() ??
            data['created_by_fullname']?.toString().trim() ??
            data['submitted_by']?.toString().trim() ??
            data['created_by']?.toString().trim() ??
            employeeName;
    bool _looksLikeUuid(String s) =>
        s.contains('-') && s.replaceAll('-', '').length >= 12;
    if (submitterName.isEmpty || _looksLikeUuid(submitterName)) {
      submitterName = employeeName;
    }
    final mobilText = (() {
      final mobil = data['trip']?['mobil'];
      if (mobil is Map) {
        final nama = mobil['nama']?.toString() ?? mobil['tipe']?.toString() ?? '-';
        final nopol = mobil['no_polisi']?.toString() ?? '-';
        return '$nama - $nopol';
      }
      return '-';
    })();

    // Handle amount conversion (can be String or num)
    // IMPORTANT: Clean formatting before parsing to prevent "bertambah nolnya"
    double amount = 0; // Original amount (yang diajukan)
    double approvedAmount = 0; // Approved amount (yang disetujui)
    final amountValue = data['amount'];
    final approvedAmountValue = data['approved_amount'];
    
    // Parse original amount
    // CRITICAL: Backend sends amount as number (e.g., 10000.00) or string
    // We need to parse it correctly - convert to int first to avoid decimal issues
    if (amountValue != null) {
      if (amountValue is num) {
        // If it's already a number, convert to int first (no decimals in Indonesian currency)
        // This prevents issues like 10000.00 being treated incorrectly
        amount = amountValue.toInt().toDouble();
        debugPrint('🔍 [Finance Reimburse Detail] Amount (num): $amountValue -> int: ${amountValue.toInt()} -> double: $amount');
      } else if (amountValue is String) {
        // Remove ALL non-digit characters first (dots, commas, spaces)
        // Then parse as integer (Indonesian format doesn't use decimal for currency)
        final cleanDigits = amountValue.replaceAll(RegExp(r'[^\d]'), '').trim();
        if (cleanDigits.isNotEmpty) {
          final parsed = int.tryParse(cleanDigits);
          if (parsed != null) {
            amount = parsed.toDouble();
            debugPrint('🔍 [Finance Reimburse Detail] Amount (string): "$amountValue" -> clean: "$cleanDigits" -> parsed: $amount');
          } else {
            amount = 0.0;
            debugPrint('⚠️ [Finance Reimburse Detail] Failed to parse amount: "$amountValue"');
          }
        } else {
          amount = 0.0;
        }
      } else {
        try {
          final str = amountValue.toString();
          final cleanDigits = str.replaceAll(RegExp(r'[^\d]'), '').trim();
          if (cleanDigits.isNotEmpty) {
            final parsed = int.tryParse(cleanDigits);
            amount = parsed?.toDouble() ?? 0.0;
            debugPrint('🔍 [Finance Reimburse Detail] Amount (other): "$str" -> clean: "$cleanDigits" -> parsed: $amount');
          } else {
            amount = 0.0;
          }
        } catch (e) {
          amount = 0.0;
          debugPrint('⚠️ [Finance Reimburse Detail] Error parsing amount: $e');
        }
      }
    }
    
    // Parse approved amount (jika sudah approved)
    // CRITICAL: Database returns DECIMAL(10,2) as string like "30000.00"
    // We need to parse it correctly as a number, not remove the decimal point
    if (approvedAmountValue != null) {
      if (approvedAmountValue is num) {
        // Already a number, convert to int first (no decimals in Indonesian currency)
        approvedAmount = approvedAmountValue.toInt().toDouble();
        debugPrint('🔍 [Finance Reimburse Detail] Approved amount (num): $approvedAmountValue -> int: ${approvedAmountValue.toInt()} -> double: $approvedAmount');
      } else if (approvedAmountValue is String) {
        // For DECIMAL strings like "30000.00", parse directly as float then convert to int
        // DO NOT remove the decimal point - it's part of the number!
        final parsedFloat = double.tryParse(approvedAmountValue);
        if (parsedFloat != null) {
          // Convert to integer (no decimals in Indonesian currency)
          approvedAmount = parsedFloat.toInt().toDouble();
          debugPrint('🔍 [Finance Reimburse Detail] Approved amount (string): "$approvedAmountValue" -> parseFloat: $parsedFloat -> rounded: $approvedAmount');
        } else {
          // Fallback: if parseFloat fails, try removing non-digits (but this should not happen)
          final cleanAmount = approvedAmountValue.replaceAll(RegExp(r'[^\d.]'), ''); // Keep decimal point
          final fallbackFloat = double.tryParse(cleanAmount);
          approvedAmount = fallbackFloat != null ? fallbackFloat.toInt().toDouble() : 0.0;
          debugPrint('⚠️ [Finance Reimburse Detail] Fallback parsing approved amount: "$approvedAmountValue" -> clean: "$cleanAmount" -> parsed: $approvedAmount');
        }
      } else {
        try {
          final str = approvedAmountValue.toString();
          final parsedFloat = double.tryParse(str);
          if (parsedFloat != null) {
            approvedAmount = parsedFloat.toInt().toDouble();
            debugPrint('🔍 [Finance Reimburse Detail] Approved amount (other): "$str" -> parseFloat: $parsedFloat -> rounded: $approvedAmount');
          } else {
            approvedAmount = 0.0;
          }
        } catch (e) {
          approvedAmount = 0.0;
          debugPrint('⚠️ [Finance Reimburse Detail] Error parsing approved amount: $e');
        }
      }
    } else if (status.toLowerCase() == 'approved') {
      // Jika sudah approved tapi tidak ada approved_amount, gunakan amount
      approvedAmount = amount;
      debugPrint('🔍 [Finance Reimburse Detail] Approved amount not provided, using original amount: $approvedAmount');
    }
    
    // Display amount in header: ALWAYS show original amount (yang diajukan employee)
    // approvedAmount will be shown separately in detail info if exists
    final displayAmount = amount; // Always show original amount in header
    
    // Check if partial approval
    final isPartialApproval = approvedAmount > 0 && approvedAmount != amount;
    final partialApprovalReason = data['partial_approval_reason']?.toString();
    
    // Check if we should show partial approval info
    final hasRealPartialApproval = status.toLowerCase() == 'approved' && 
                                   approvedAmount > 0 && 
                                   approvedAmount != amount;
    final hasPartialReasonFromDB = partialApprovalReason != null && 
                                   partialApprovalReason.isNotEmpty && 
                                   partialApprovalReason != 'null';
    
    debugPrint('🔍 [Finance Reimburse Detail] Final amounts:');
    debugPrint('  - Original amount: $amount');
    debugPrint('  - Approved amount: $approvedAmount');
    debugPrint('  - Display amount: $displayAmount');
    debugPrint('🔍 [Finance Reimburse Detail] Partial approval check:');
    debugPrint('  - isPartialApproval: $isPartialApproval');
    debugPrint('  - partialApprovalReason: "$partialApprovalReason"');
    debugPrint('  - hasRealPartialApproval: $hasRealPartialApproval');
    debugPrint('  - hasPartialReasonFromDB: $hasPartialReasonFromDB');

    final description = data['description']?.toString() ?? '-';
    final fuelStation = data['fuel_station']?.toString() ?? '-';
    final date = data['date']?.toString() ?? '';
    final createdAt = data['created_at']?.toString() ?? '';
    final rejectionReason = data['rejection_reason']?.toString();
    final fundingLabel = _getFundingLabel(data);

    // Handle receipt_photos and fuel_photos (can be List, String JSON, or null)
    List<dynamic> receiptPhotos = [];
    final receiptPhotosValue = data['receipt_photos'];
    if (receiptPhotosValue != null) {
      if (receiptPhotosValue is List) {
        receiptPhotos = receiptPhotosValue;
      } else if (receiptPhotosValue is String) {
        // Try to parse as JSON string first
        try {
          final parsed = jsonDecode(receiptPhotosValue);
          if (parsed is List) {
            receiptPhotos = parsed;
          } else if (parsed is Map) {
            receiptPhotos = [parsed];
          } else {
            receiptPhotos = [receiptPhotosValue]; // Single photo as string
          }
        } catch (_) {
          // If parsing fails, treat as single photo filename
          receiptPhotos = [receiptPhotosValue];
        }
      } else if (receiptPhotosValue is Map) {
        receiptPhotos = [receiptPhotosValue];
      }
    }

    List<dynamic> fuelPhotos = [];
    final fuelPhotosValue = data['fuel_photos'];
    if (fuelPhotosValue != null) {
      if (fuelPhotosValue is List) {
        fuelPhotos = fuelPhotosValue;
      } else if (fuelPhotosValue is String) {
        // Try to parse as JSON string first
        try {
          final parsed = jsonDecode(fuelPhotosValue);
          if (parsed is List) {
            fuelPhotos = parsed;
          } else if (parsed is Map) {
            fuelPhotos = [parsed];
          } else {
            fuelPhotos = [fuelPhotosValue]; // Single photo as string
          }
        } catch (_) {
          // If parsing fails, treat as single photo filename
          fuelPhotos = [fuelPhotosValue];
        }
      } else if (fuelPhotosValue is Map) {
        fuelPhotos = [fuelPhotosValue];
      }
    }

    // Handle transfer_proof (can be List, String JSON, or null)
    List<dynamic> transferProofs = [];
    final transferProofValue = data['transfer_proof'];
    if (transferProofValue != null) {
      if (transferProofValue is List) {
        transferProofs = transferProofValue;
      } else if (transferProofValue is String) {
        // Try to parse as JSON string first
        try {
          final parsed = jsonDecode(transferProofValue);
          if (parsed is List) {
            transferProofs = parsed;
          } else if (parsed is Map) {
            transferProofs = [parsed];
          } else {
            transferProofs = [transferProofValue]; // Single photo as string
          }
        } catch (_) {
          // If parsing fails, treat as single photo filename
          transferProofs = [transferProofValue];
        }
      } else if (transferProofValue is Map) {
        transferProofs = [transferProofValue];
      }
    }

    debugPrint('📸 Receipt photos raw: $receiptPhotosValue');
    debugPrint('📸 Receipt photos parsed: $receiptPhotos');
    debugPrint('📸 Fuel photos raw: $fuelPhotosValue');
    debugPrint('📸 Fuel photos parsed: $fuelPhotos');

    final statusColor = _getStatusColor(status);

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Reimburse'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: RefreshIndicator(
        onRefresh: _loadReimburseDetail,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(18),
          child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            // Amount Header Card
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                gradient: LinearGradient(
                  colors: [
                    const Color(0xFF219150).withValues(alpha: 0.9),
                    const Color(0xFF165B32),
                  ],
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                ),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: 0.1),
                    blurRadius: 8,
                    offset: const Offset(0, 4),
                  ),
                ],
              ),
              child: Column(
                children: [
                  Row(
                    children: [
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: const Icon(
                          Icons.account_balance_wallet,
                          color: Colors.white,
                          size: 28,
                        ),
                      ),
                      const SizedBox(width: 16),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Total Reimburse',
                              style: theme.textTheme.bodySmall?.copyWith(
                                color: Colors.white.withValues(alpha: 0.9),
                                fontSize: 12,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Rp${NumberFormat('#,###').format(displayAmount).replaceAll(',', '.')}',
                              style: const TextStyle(
                                fontSize: 24,
                                fontWeight: FontWeight.bold,
                                color: Colors.white,
                              ),
                            ),
                            // Show approved amount ONLY if different from original (partial approval)
                            if (status.toLowerCase() == 'approved' && 
                                approvedAmount > 0 && 
                                approvedAmount != amount) ...[
                              const SizedBox(height: 4),
                              Text(
                                'Disetujui: Rp${NumberFormat('#,###').format(approvedAmount).replaceAll(',', '.')}',
                                style: TextStyle(
                                  fontSize: 12,
                                  color: Colors.white.withValues(alpha: 0.9),
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      // Status Badge
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 12,
                          vertical: 8,
                        ),
                        decoration: BoxDecoration(
                          color: statusColor.withValues(alpha: 0.2),
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: statusColor, width: 1.5),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Icon(
                              status.toLowerCase() == 'approved'
                                  ? Icons.check_circle
                                  : status.toLowerCase() == 'rejected'
                                  ? Icons.cancel
                                  : Icons.access_time,
                              color: statusColor,
                              size: 16,
                            ),
                            const SizedBox(width: 6),
                            Text(
                              _getStatusLabel(status),
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.bold,
                                color: statusColor,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 20),
            // Informasi Reimburse
            Text(
              'Informasi Detail',
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.bold,
                color: Colors.grey[800],
              ),
            ),
            const SizedBox(height: 12),
            Card(
              elevation: 2,
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              child: Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    _buildInfoRow(Icons.person_outline, 'Driver', driverName),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.badge_outlined,
                      'Employee (Peminjam)',
                      employeeName,
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.person,
                      'Mengajukan',
                      submitterName,
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.directions_car_outlined,
                      'Mobil',
                      mobilText,
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.place,
                      'Tujuan',
                      (data['trip']?['destination']?.toString() ??
                       data['destination']?.toString() ??
                       data['trip']?['purpose']?.toString() ?? 
                       data['purpose']?.toString() ??
                       '-'),
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.calendar_today,
                      'Tanggal Perjalanan',
                      ((data['trip']?['borrowed_at_plan']?.toString() ?? 
                        data['borrowed_at_plan']?.toString() ??
                        data['trip']?['borrowed_at']?.toString() ?? '').isNotEmpty)
                          ? _formatDateTime(data['trip']?['borrowed_at_plan']?.toString() ?? 
                                            data['borrowed_at_plan']?.toString() ??
                                            data['trip']?['borrowed_at']?.toString() ?? '')
                          : '-',
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.calendar_today,
                      'Tanggal Pengeluaran',
                      date.isNotEmpty ? _formatDateTime(date) : '-',
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.location_on,
                      'Lokasi Pengeluaran',
                      fuelStation,
                    ),
                    const Divider(height: 24),
                    _buildInfoRow(Icons.description, 'Keterangan', description),
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.account_balance,
                      'Sumber Dana',
                      fundingLabel,
                    ),
                    // Informasi Rekening hanya untuk Dana Pribadi
                    if (fundingLabel.toLowerCase() == 'uang pribadi' ||
                        fundingLabel.toLowerCase() == 'dana pribadi') ...[
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.credit_card,
                        'Nomor Rekening',
                        (data['account_number'] ?? '').toString().isNotEmpty
                            ? data['account_number'].toString()
                            : '-',
                      ),
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.account_balance,
                        'Nama Bank',
                        (data['bank_name'] ?? '').toString().isNotEmpty
                            ? data['bank_name'].toString()
                            : '-',
                      ),
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.person,
                        'Nama Pemilik Rekening',
                        (data['account_owner_name'] ?? '').toString().isNotEmpty
                            ? data['account_owner_name'].toString()
                            : '-',
                      ),
                    ],
                    const Divider(height: 24),
                    _buildInfoRow(
                      Icons.access_time,
                      'Tanggal Pengajuan',
                      createdAt.isNotEmpty ? _formatDateTime(createdAt) : '-',
                    ),
                    // Show partial approval info ONLY if there's a real difference
                    // CRITICAL: Only show if approvedAmount is different from amount (actual partial approval)
                    // OR if there's a partial_approval_reason from database (not from form controller)
                    if (hasRealPartialApproval || hasPartialReasonFromDB) ...[
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.attach_money,
                        'Jumlah yang Diajukan',
                        'Rp${NumberFormat('#,###').format(amount).replaceAll(',', '.')}',
                      ),
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.check_circle_outline,
                        'Jumlah yang Disetujui',
                        'Rp${NumberFormat('#,###').format(approvedAmount).replaceAll(',', '.')}',
                      ),
                      const Divider(height: 24),
                      _buildInfoRow(
                        Icons.remove_circle_outline,
                        'Selisih (Dikurangi)',
                        'Rp${NumberFormat('#,###').format(amount - approvedAmount).replaceAll(',', '.')}',
                        isWarning: true,
                      ),
                      // Show partial approval reason if exists (from database or controller)
                      if ((partialApprovalReason != null && partialApprovalReason.isNotEmpty) ||
                          (_partialReasonController.text.trim().isNotEmpty)) ...[
                        const Divider(height: 24),
                        _buildInfoRow(
                          Icons.info_outline,
                          'Alasan Pemotongan',
                          partialApprovalReason?.isNotEmpty == true 
                              ? partialApprovalReason! 
                              : _partialReasonController.text.trim(),
                          isWarning: true,
                        ),
                      ],
                    ],
                    if (rejectionReason != null &&
                        rejectionReason.isNotEmpty) ...[
                      const Divider(height: 24),
                      // Styled rejection card (match inspection reject dialog)
                      Container(
                        decoration: BoxDecoration(
                          color: Colors.red.shade50,
                          borderRadius: BorderRadius.circular(20),
                          border: Border.all(color: Colors.red.shade200),
                        ),
                        padding: const EdgeInsets.all(16),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.red.shade100,
                                shape: BoxShape.circle,
                              ),
                              child: Icon(
                                Icons.warning_amber_rounded,
                                color: Colors.red.shade700,
                                size: 22,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Alasan Penolakan',
                                    style: theme.textTheme.titleMedium?.copyWith(
                                      fontWeight: FontWeight.w700,
                                      color: Colors.red.shade700,
                                    ),
                                  ),
                                  const SizedBox(height: 6),
                                  Text(
                                    rejectionReason,
                                    style: theme.textTheme.bodyMedium?.copyWith(
                                      color: Colors.red.shade800,
                                      height: 1.4,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ),
            const SizedBox(height: 18),
            // Bukti Foto
            if (receiptPhotos.isNotEmpty || fuelPhotos.isNotEmpty) ...[
              const SizedBox(height: 8),
              Text(
                'Bukti Foto',
                style: theme.textTheme.titleLarge?.copyWith(
                  fontWeight: FontWeight.bold,
                  color: Colors.grey[800],
                ),
              ),
              const SizedBox(height: 12),
              if (receiptPhotos.isNotEmpty) ...[
                Card(
                  elevation: 2,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.blue.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: const Icon(
                                Icons.receipt_long,
                                color: Colors.blue,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Text(
                              'Bukti Nota',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        GridView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                crossAxisSpacing: 16,
                                mainAxisSpacing: 16,
                                childAspectRatio: 1,
                              ),
                          itemCount: receiptPhotos.length,
                          itemBuilder: (context, index) {
                            final photo = receiptPhotos[index];
                            String photoUrl = '';
                            if (photo is Map) {
                              photoUrl =
                                  photo['filename']?.toString() ??
                                  photo['path']?.toString() ??
                                  '';
                            } else {
                              photoUrl = photo.toString();
                            }
                            if (photoUrl.isEmpty) {
                              return const SizedBox.shrink();
                            }
                            final imageUrl = _buildImageUrl(photoUrl);
                            return GestureDetector(
                              onTap: () {
                                // Show full screen image
                                showDialog(
                                  context: context,
                                  barrierColor: Colors.black87,
                                  builder: (context) => Scaffold(
                                    backgroundColor: Colors.black,
                                    appBar: AppBar(
                                      backgroundColor: Colors.transparent,
                                      elevation: 0,
                                      leading: IconButton(
                                        icon: const Icon(
                                          Icons.close,
                                          color: Colors.white,
                                          size: 28,
                                        ),
                                        onPressed: () =>
                                            Navigator.of(context).pop(),
                                      ),
                                    ),
                                    body: Center(
                                      child: InteractiveViewer(
                                        minScale: 0.5,
                                        maxScale: 4.0,
                                        child: Image.network(
                                          imageUrl,
                                          fit: BoxFit.contain,
                                          loadingBuilder:
                                              (
                                                context,
                                                child,
                                                loadingProgress,
                                              ) {
                                                if (loadingProgress == null) {
                                                  return child;
                                                }
                                                return const Center(
                                                  child: CircularProgressIndicator(
                                                    valueColor:
                                                        AlwaysStoppedAnimation<
                                                          Color
                                                        >(Colors.white),
                                                  ),
                                                );
                                              },
                                          errorBuilder:
                                              (context, error, stackTrace) {
                                                return const Center(
                                                  child: Icon(
                                                    Icons.error_outline,
                                                    color: Colors.white,
                                                    size: 48,
                                                  ),
                                                );
                                              },
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                              child: Container(
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: Colors.grey.shade300,
                                    width: 1.5,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withValues(
                                        alpha: 0.05,
                                      ),
                                      blurRadius: 4,
                                      offset: const Offset(0, 2),
                                    ),
                                  ],
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(12),
                                  child: Image.network(
                                    imageUrl,
                                    fit: BoxFit.cover,
                                    loadingBuilder:
                                        (context, child, loadingProgress) {
                                          if (loadingProgress == null) {
                                            return child;
                                          }
                                          return const Center(
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                            ),
                                          );
                                        },
                                    errorBuilder: (context, error, stackTrace) {
                                      debugPrint(
                                        '❌ Error loading receipt photo: $imageUrl',
                                      );
                                      return Container(
                                        color: Colors.grey[200],
                                        child: const Icon(
                                          Icons.error_outline,
                                          color: Colors.grey,
                                          size: 32,
                                        ),
                                      );
                                    },
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 16),
              ],
              if (fuelPhotos.isNotEmpty) ...[
                Card(
                  elevation: 2,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              padding: const EdgeInsets.all(8),
                              decoration: BoxDecoration(
                                color: Colors.green.withValues(alpha: 0.1),
                                borderRadius: BorderRadius.circular(8),
                              ),
                              child: const Icon(
                                Icons.camera_alt,
                                color: Colors.green,
                                size: 20,
                              ),
                            ),
                            const SizedBox(width: 12),
                            Text(
                              'Bukti Foto',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 16),
                        GridView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          gridDelegate:
                              const SliverGridDelegateWithFixedCrossAxisCount(
                                crossAxisCount: 2,
                                crossAxisSpacing: 16,
                                mainAxisSpacing: 16,
                                childAspectRatio: 1,
                              ),
                          itemCount: fuelPhotos.length,
                          itemBuilder: (context, index) {
                            final photo = fuelPhotos[index];
                            String photoUrl = '';
                            if (photo is Map) {
                              photoUrl =
                                  photo['filename']?.toString() ??
                                  photo['path']?.toString() ??
                                  '';
                            } else {
                              photoUrl = photo.toString();
                            }
                            if (photoUrl.isEmpty) {
                              return const SizedBox.shrink();
                            }
                            final imageUrl = _buildImageUrl(photoUrl);
                            return GestureDetector(
                              onTap: () {
                                // Show full screen image
                                showDialog(
                                  context: context,
                                  barrierColor: Colors.black87,
                                  builder: (context) => Scaffold(
                                    backgroundColor: Colors.black,
                                    appBar: AppBar(
                                      backgroundColor: Colors.transparent,
                                      elevation: 0,
                                      leading: IconButton(
                                        icon: const Icon(
                                          Icons.close,
                                          color: Colors.white,
                                          size: 28,
                                        ),
                                        onPressed: () =>
                                            Navigator.of(context).pop(),
                                      ),
                                    ),
                                    body: Center(
                                      child: InteractiveViewer(
                                        minScale: 0.5,
                                        maxScale: 4.0,
                                        child: Image.network(
                                          imageUrl,
                                          fit: BoxFit.contain,
                                          loadingBuilder:
                                              (
                                                context,
                                                child,
                                                loadingProgress,
                                              ) {
                                                if (loadingProgress == null) {
                                                  return child;
                                                }
                                                return const Center(
                                                  child: CircularProgressIndicator(
                                                    valueColor:
                                                        AlwaysStoppedAnimation<
                                                          Color
                                                        >(Colors.white),
                                                  ),
                                                );
                                              },
                                          errorBuilder:
                                              (context, error, stackTrace) {
                                                return const Center(
                                                  child: Icon(
                                                    Icons.error_outline,
                                                    color: Colors.white,
                                                    size: 48,
                                                  ),
                                                );
                                              },
                                        ),
                                      ),
                                    ),
                                  ),
                                );
                              },
                              child: Container(
                                decoration: BoxDecoration(
                                  borderRadius: BorderRadius.circular(12),
                                  border: Border.all(
                                    color: Colors.grey.shade300,
                                    width: 1.5,
                                  ),
                                  boxShadow: [
                                    BoxShadow(
                                      color: Colors.black.withValues(
                                        alpha: 0.05,
                                      ),
                                      blurRadius: 4,
                                      offset: const Offset(0, 2),
                                    ),
                                  ],
                                ),
                                child: ClipRRect(
                                  borderRadius: BorderRadius.circular(12),
                                  child: Image.network(
                                    imageUrl,
                                    fit: BoxFit.cover,
                                    loadingBuilder:
                                        (context, child, loadingProgress) {
                                          if (loadingProgress == null) {
                                            return child;
                                          }
                                          return const Center(
                                            child: CircularProgressIndicator(
                                              strokeWidth: 2,
                                            ),
                                          );
                                        },
                                    errorBuilder: (context, error, stackTrace) {
                                      debugPrint(
                                        '❌ Error loading fuel photo: $imageUrl',
                                      );
                                      return Container(
                                        color: Colors.grey[200],
                                        child: const Icon(
                                          Icons.error_outline,
                                          color: Colors.grey,
                                          size: 32,
                                        ),
                                      );
                                    },
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                    ),
                  ),
                ),
              ],
            ],
            // Transfer Proof Section - tampil hanya untuk dana pribadi yang sudah approved
            if (_isPersonalSource() &&
                status.toLowerCase() == 'approved' &&
                transferProofs.isNotEmpty) ...[
              const SizedBox(height: 24),
              Card(
                elevation: 2,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                color: Colors.green.shade50,
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Container(
                            padding: const EdgeInsets.all(8),
                            decoration: BoxDecoration(
                              color: Colors.green.shade100,
                              borderRadius: BorderRadius.circular(8),
                            ),
                            child: Icon(
                              Icons.check_circle,
                              color: Colors.green.shade700,
                              size: 20,
                            ),
                          ),
                          const SizedBox(width: 12),
                          Text(
                            'Bukti Transfer dari Finance',
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.bold,
                              color: Colors.green.shade800,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Bukti transfer pembayaran reimburse telah diupload oleh Finance.',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          color: Colors.grey[700],
                        ),
                      ),
                      if (data['transfer_proof_uploaded_at'] != null) ...[
                        const SizedBox(height: 8),
                        Text(
                          'Diupload pada: ${_formatDateTime(data['transfer_proof_uploaded_at'].toString())}',
                          style: theme.textTheme.bodySmall?.copyWith(
                            color: Colors.grey[600],
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),
                      GridView.builder(
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        gridDelegate:
                            const SliverGridDelegateWithFixedCrossAxisCount(
                          crossAxisCount: 2,
                          crossAxisSpacing: 16,
                          mainAxisSpacing: 16,
                          childAspectRatio: 1,
                        ),
                        itemCount: transferProofs.length,
                        itemBuilder: (context, index) {
                          final proof = transferProofs[index];
                          String proofUrl = '';
                          if (proof is Map) {
                            proofUrl =
                                proof['filename']?.toString() ??
                                proof['path']?.toString() ??
                                proof['url']?.toString() ??
                                '';
                          } else {
                            proofUrl = proof.toString();
                          }
                          if (proofUrl.isEmpty) {
                            return const SizedBox.shrink();
                          }
                          final imageUrl = _buildImageUrl(proofUrl);
                          return GestureDetector(
                            onTap: () {
                              // Show full screen image
                              showDialog(
                                context: context,
                                barrierColor: Colors.black87,
                                builder: (context) => Scaffold(
                                  backgroundColor: Colors.black,
                                  appBar: AppBar(
                                    backgroundColor: Colors.transparent,
                                    elevation: 0,
                                    leading: IconButton(
                                      icon: const Icon(
                                        Icons.close,
                                        color: Colors.white,
                                        size: 28,
                                      ),
                                      onPressed: () =>
                                          Navigator.of(context).pop(),
                                    ),
                                  ),
                                  body: Center(
                                    child: InteractiveViewer(
                                      minScale: 0.5,
                                      maxScale: 4.0,
                                      child: Image.network(
                                        imageUrl,
                                        fit: BoxFit.contain,
                                        loadingBuilder:
                                            (context, child, loadingProgress) {
                                          if (loadingProgress == null) {
                                            return child;
                                          }
                                          return const Center(
                                            child: CircularProgressIndicator(
                                              valueColor:
                                                  AlwaysStoppedAnimation<
                                                      Color>(Colors.white),
                                            ),
                                          );
                                        },
                                        errorBuilder:
                                            (context, error, stackTrace) {
                                          return const Center(
                                            child: Icon(
                                              Icons.error_outline,
                                              color: Colors.white,
                                              size: 48,
                                            ),
                                          );
                                        },
                                      ),
                                    ),
                                  ),
                                ),
                              );
                            },
                            child: Container(
                              decoration: BoxDecoration(
                                borderRadius: BorderRadius.circular(12),
                                border: Border.all(
                                  color: Colors.grey.shade300,
                                  width: 1.5,
                                ),
                                boxShadow: [
                                  BoxShadow(
                                    color: Colors.black.withValues(alpha: 0.05),
                                    blurRadius: 4,
                                    offset: const Offset(0, 2),
                                  ),
                                ],
                              ),
                              child: ClipRRect(
                                borderRadius: BorderRadius.circular(12),
                                child: Image.network(
                                  imageUrl,
                                  fit: BoxFit.cover,
                                  loadingBuilder:
                                      (context, child, loadingProgress) {
                                    if (loadingProgress == null) {
                                      return child;
                                    }
                                    return const Center(
                                      child: CircularProgressIndicator(
                                        strokeWidth: 2,
                                      ),
                                    );
                                  },
                                  errorBuilder: (context, error, stackTrace) {
                                    debugPrint(
                                      '❌ Error loading transfer proof: $imageUrl',
                                    );
                                    return Container(
                                      color: Colors.grey[200],
                                      child: const Icon(
                                        Icons.error_outline,
                                        color: Colors.grey,
                                        size: 32,
                                      ),
                                    );
                                  },
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ],
                  ),
                ),
              ),
            ],
            const SizedBox(height: 24),
            // Card "Kirim Reimburse" - Show for Finance and Admin roles
            if (status.toLowerCase() == 'pending' && 
                (_userRole?.toLowerCase() == 'finance' || 
                 _userRole?.toLowerCase() == 'superadmin' || 
                 _userRole?.toLowerCase() == 'administrator' ||
                 _userRole == null)) ...[
              Card(
                elevation: 2,
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Kirim Reimburse',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: const Color(0xFF1F5AAD),
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextField(
                        controller: _approvedAmountController,
                        keyboardType: TextInputType.number,
                        onChanged: (v) {
                          final clean = v.replaceAll(RegExp(r'[^0-9]'), '');
                          final formatted = _formatThousands(clean);
                          _approvedAmountController.value = TextEditingValue(
                            text: formatted,
                            selection: TextSelection.collapsed(
                              offset: formatted.length,
                            ),
                          );
                          // Trigger rebuild to show/hide form alasan
                          setState(() {});
                        },
                        decoration: InputDecoration(
                          labelText: 'Total Disetujui (Rupiah)',
                          prefixText: 'Rp ',
                          border: const OutlineInputBorder(),
                          hintText: amount > 0
                              ? NumberFormat(
                                  '#,###',
                                ).format(amount).replaceAll(',', '.')
                              : '0',
                        ),
                      ),
                      const SizedBox(height: 12),
                      Builder(
                        builder: (_) {
                          final amtStr = _approvedAmountController.text.trim();
                          final approvedVal = amtStr.isEmpty
                              ? amount
                              : (int.tryParse(
                                      amtStr
                                          .replaceAll('.', '')
                                          .replaceAll(',', ''),
                                    )?.toDouble() ??
                                    amount);
                          // Compare as integers to avoid floating point precision issues
                          final approvedInt = approvedVal.toInt();
                          final originalInt = amount.toInt();
                          final differs = approvedInt != originalInt;
                          debugPrint('🔍 [Finance Reimburse Detail] Form alasan check:');
                          debugPrint('  - Original amount: $originalInt');
                          debugPrint('  - Approved amount: $approvedInt');
                          debugPrint('  - Differs: $differs');
                          return differs
                              ? Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    TextField(
                                      controller: _partialReasonController,
                                      maxLines: 3,
                                      decoration: const InputDecoration(
                                        labelText:
                                            'Alasan Pengurangan/Penambahan Jumlah',
                                        border: OutlineInputBorder(),
                                      ),
                                    ),
                                    const SizedBox(height: 8),
                                  ],
                                )
                              : const SizedBox.shrink();
                        },
                      ),
                      const SizedBox(height: 8),
                      if (_isPersonalSource()) ...[
                        Text(
                          'Upload Bukti Transfer',
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Row(
                          children: [
                            ElevatedButton.icon(
                              onPressed: _showPickProofOptions,
                              icon: const Icon(Icons.upload_file),
                              label: const Text('Pilih Foto'),
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.blueGrey[700],
                                foregroundColor: Colors.white,
                              ),
                            ),
                            const SizedBox(width: 12),
                            if (_transferProofs.isNotEmpty)
                              Text(
                                '${_transferProofs.length} file terpilih',
                                style: theme.textTheme.bodyMedium,
                              ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        if (_transferProofs.isNotEmpty)
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: List.generate(_transferProofs.length, (
                              i,
                            ) {
                              final f = _transferProofs[i];
                              return Stack(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: Image.file(
                                      f,
                                      width: 80,
                                      height: 80,
                                      fit: BoxFit.cover,
                                    ),
                                  ),
                                  Positioned(
                                    right: 0,
                                    top: 0,
                                    child: InkWell(
                                      onTap: () {
                                        setState(() {
                                          _transferProofs.removeAt(i);
                                        });
                                      },
                                      child: Container(
                                        decoration: BoxDecoration(
                                          color: Colors.red,
                                          borderRadius: BorderRadius.circular(
                                            10,
                                          ),
                                        ),
                                        padding: const EdgeInsets.all(2),
                                        child: const Icon(
                                          Icons.close,
                                          color: Colors.white,
                                          size: 16,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              );
                            }),
                          ),
                      ],
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
            ],
            // Action Buttons - Show for Finance and Admin roles
            if (status.toLowerCase() == 'pending' && 
                (_userRole?.toLowerCase() == 'finance' || 
                 _userRole?.toLowerCase() == 'superadmin' || 
                 _userRole?.toLowerCase() == 'administrator' ||
                 _userRole == null))
              SizedBox(
                width: double.infinity,
                child: Row(
                  children: [
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: _actionLoading ? null : _approveReimburse,
                        icon: _actionLoading
                            ? const SizedBox(
                                width: 16,
                                height: 16,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  valueColor: AlwaysStoppedAnimation<Color>(
                                    Colors.white,
                                  ),
                                ),
                              )
                            : const Icon(Icons.check),
                        label: Text(
                          _actionLoading ? 'Processing...' : 'Approve',
                        ),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: const Color(0xFF219150),
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: ElevatedButton.icon(
                        onPressed: _actionLoading
                            ? null
                            : () {
                                // Clear reject reason controller before showing dialog
                                _rejectReasonController.clear();
                                
                                showDialog(
                                  context: context,
                                  barrierDismissible: true,
                                  builder: (context) => StatefulBuilder(
                                    builder: (dialogContext, setDialogState) {
                                      return Dialog(
                                        backgroundColor: const Color(0xFFF7F8F5),
                                        shape: RoundedRectangleBorder(
                                          borderRadius: BorderRadius.circular(20),
                                        ),
                                        child: Padding(
                                          padding: const EdgeInsets.all(20),
                                          child: Column(
                                            mainAxisSize: MainAxisSize.min,
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Row(
                                                children: [
                                                  Container(
                                                    width: 44,
                                                    height: 44,
                                                    decoration: BoxDecoration(
                                                      color: Colors.red.shade50,
                                                      borderRadius:
                                                          BorderRadius.circular(22),
                                                    ),
                                                    child: Icon(
                                                      Icons.close,
                                                      color: Colors.red.shade700,
                                                      size: 24,
                                                    ),
                                                  ),
                                                  const SizedBox(width: 12),
                                                  Expanded(
                                                    child: Column(
                                                      crossAxisAlignment:
                                                          CrossAxisAlignment.start,
                                                      children: [
                                                        Text(
                                                          'Reject Reason',
                                                          style: Theme.of(context)
                                                              .textTheme
                                                              .titleMedium
                                                              ?.copyWith(
                                                                fontWeight:
                                                                    FontWeight.w700,
                                                              ),
                                                        ),
                                                        Text(
                                                          'Berikan alasan penolakan yang jelas',
                                                          style: Theme.of(context)
                                                              .textTheme
                                                              .bodySmall
                                                              ?.copyWith(
                                                                color: Colors
                                                                        .grey[
                                                                    600],
                                                              ),
                                                        ),
                                                      ],
                                                    ),
                                                  ),
                                                  IconButton(
                                                    icon: const Icon(Icons.close),
                                                    onPressed: () {
                                                      Navigator.of(context).pop();
                                                      _rejectReasonController.clear();
                                                    },
                                                    padding: EdgeInsets.zero,
                                                    constraints:
                                                        const BoxConstraints(),
                                                  ),
                                                ],
                                              ),
                                              const SizedBox(height: 18),
                                              TextField(
                                                controller:
                                                    _rejectReasonController,
                                                maxLines: 4,
                                                onChanged: (_) {
                                                  // Trigger rebuild when text changes to update button state
                                                  setDialogState(() {});
                                                },
                                                decoration: InputDecoration(
                                                  filled: true,
                                                  fillColor: Colors.white,
                                                  hintText:
                                                      'Masukkan alasan penolakan...',
                                                  border: OutlineInputBorder(
                                                    borderRadius:
                                                        BorderRadius.circular(12),
                                                    borderSide: BorderSide.none,
                                                  ),
                                                  enabledBorder:
                                                      OutlineInputBorder(
                                                    borderRadius:
                                                        BorderRadius.circular(12),
                                                    borderSide: BorderSide.none,
                                                  ),
                                                  focusedBorder:
                                                      OutlineInputBorder(
                                                    borderRadius:
                                                        BorderRadius.circular(12),
                                                    borderSide: BorderSide(
                                                      color: Colors.red.shade400,
                                                      width: 2,
                                                    ),
                                                  ),
                                                ),
                                              ),
                                              const SizedBox(height: 6),
                                              Text(
                                                '${_rejectReasonController.text.length}/500 karakter',
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .bodySmall
                                                    ?.copyWith(
                                                      color: Colors.grey[600],
                                                    ),
                                              ),
                                              const SizedBox(height: 16),
                                              Row(
                                                children: [
                                                  Expanded(
                                                    child: TextButton(
                                                      onPressed: () {
                                                        Navigator.of(context).pop();
                                                        _rejectReasonController.clear();
                                                      },
                                                      style: TextButton.styleFrom(
                                                        foregroundColor:
                                                            const Color(
                                                                0xFF2E7D32),
                                                        padding: const EdgeInsets
                                                            .symmetric(
                                                          vertical: 12,
                                                        ),
                                                        shape:
                                                            RoundedRectangleBorder(
                                                          borderRadius:
                                                              BorderRadius.circular(
                                                                  20),
                                                        ),
                                                      ),
                                                      child: const Text('Cancel'),
                                                    ),
                                                  ),
                                                  const SizedBox(width: 10),
                                                  Expanded(
                                                    child: ValueListenableBuilder<TextEditingValue>(
                                                      valueListenable: _rejectReasonController,
                                                      builder: (context, value, child) {
                                                        final isEmpty = value.text.trim().isEmpty;
                                                        return ElevatedButton(
                                                          onPressed: isEmpty
                                                              ? null
                                                              : () {
                                                                  Navigator.of(context).pop();
                                                                  _rejectReimburse();
                                                                },
                                                          style: ElevatedButton.styleFrom(
                                                            backgroundColor: Colors.red.shade700,
                                                            foregroundColor: Colors.white,
                                                            shape: RoundedRectangleBorder(
                                                              borderRadius: BorderRadius.circular(22),
                                                            ),
                                                            padding: const EdgeInsets.symmetric(
                                                              vertical: 12,
                                                            ),
                                                          ),
                                                          child: const Text('Reject'),
                                                        );
                                                      },
                                                    ),
                                                  ),
                                                ],
                                              ),
                                            ],
                                          ),
                                        ),
                                      );
                                    },
                                  ),
                                );
                              },
                        icon: const Icon(Icons.close),
                        label: const Text('Reject'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.red,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(vertical: 12),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            const SizedBox(height: 18),
          ],
        ),
      ),
      ),
    );
  }

  Widget _buildInfoRow(
    IconData icon,
    String label,
    String value, {
    bool isRejection = false,
    bool isWarning = false,
  }) {
    Color iconColor;
    Color backgroundColor;
    if (isRejection) {
      iconColor = Colors.red;
      backgroundColor = Colors.red.withValues(alpha: 0.1);
    } else if (isWarning) {
      iconColor = Colors.orange;
      backgroundColor = Colors.orange.withValues(alpha: 0.1);
    } else {
      iconColor = const Color(0xFF219150);
      backgroundColor = const Color(0xFF219150).withValues(alpha: 0.1);
    }
    
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Container(
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: backgroundColor,
            borderRadius: BorderRadius.circular(10),
          ),
          child: Icon(
            icon,
            color: iconColor,
            size: 20,
          ),
        ),
        const SizedBox(width: 16),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: TextStyle(
                  fontSize: 12,
                  color: Colors.grey[600],
                  fontWeight: FontWeight.w500,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                value,
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w600,
                  color: isRejection ? Colors.red : Colors.grey[900],
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }

  String _formatThousands(String digits) {
    final clean = digits.replaceAll(RegExp(r'[^0-9]'), '');
    if (clean.isEmpty) return '';
    final formatted = NumberFormat('#,###').format(int.parse(clean));
    return formatted.replaceAll(',', '.');
  }

  Future<void> _pickTransferProofsFromGallery() async {
    try {
      final files = await _picker.pickMultiImage(
        maxWidth: 1920,
        maxHeight: 1080,
        imageQuality: 85,
      );
      if (files.isNotEmpty) {
        setState(() {
          _transferProofs.addAll(files.map((x) => File(x.path)).toList());
        });
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Gagal memilih foto: ${e.toString()}')),
      );
    }
  }

  Future<void> _captureTransferProof() async {
    try {
      final photo = await _picker.pickImage(
        source: ImageSource.camera,
        maxWidth: 1920,
        maxHeight: 1080,
        imageQuality: 85,
      );
      if (photo != null) {
        setState(() {
          _transferProofs.add(File(photo.path));
        });
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Gagal mengambil foto: ${e.toString()}')),
      );
    }
  }

  void _showPickProofOptions() {
    showModalBottomSheet(
      context: context,
      builder: (ctx) {
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.photo_library),
                title: const Text('Pilih dari Galeri'),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _pickTransferProofsFromGallery();
                },
              ),
              ListTile(
                leading: const Icon(Icons.camera_alt),
                title: const Text('Ambil dari Kamera'),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _captureTransferProof();
                },
              ),
            ],
          ),
        );
      },
    );
  }
}
