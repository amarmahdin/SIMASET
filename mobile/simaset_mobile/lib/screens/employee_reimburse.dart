import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'package:intl/intl.dart';
import 'dart:io';
import '../services/api.dart';
import '../services/media_compression_service.dart';

class EmployeeReimburseScreen extends StatefulWidget {
  final String? tripId;
  final Map<String, dynamic>? initialData; // Untuk resubmit dari notifikasi

  const EmployeeReimburseScreen({super.key, this.tripId, this.initialData});

  @override
  State<EmployeeReimburseScreen> createState() =>
      _EmployeeReimburseScreenState();
}

class _EmployeeReimburseScreenState extends State<EmployeeReimburseScreen> {
  final _formKey = GlobalKey<FormState>();
  final ImagePicker _picker = ImagePicker();

  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();
  final TextEditingController _expenseLocationController =
      TextEditingController();
  final TextEditingController _dateController = TextEditingController();
  final TextEditingController _accountNumberController =
      TextEditingController();
  final TextEditingController _bankNameController = TextEditingController();
  final TextEditingController _accountOwnerNameController =
      TextEditingController();

  final List<File> _receiptPhotos = [];
  final List<File> _fuelPhotos = [];

  bool _loading = false;
  bool _fetchingData = true;
  String? _userId;
  DateTime? _selectedDate;
  String _sourceType = 'personal'; // personal, company_wallet, advance

  // Wallet info
  Map<String, dynamic>? _walletInfo;
  bool _loadingWallet = false;
  String? _walletError;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    if (widget.tripId != null) {
      _loadTripData();
    } else {
      _fetchingData = false;
    }
    _loadUserData();
    _loadWalletInfo();
    _selectedDate = DateTime.now();
    _dateController.text = DateFormat('yyyy-MM-dd').format(_selectedDate!);

    // Prefill jika initialData ada (resubmit dari notifikasi)
    if (widget.initialData != null) {
      final init = widget.initialData!;
      if (init['amount'] != null) {
        final amount = init['amount'];
        int? amountValue;

        // Parse amount dengan lebih hati-hati
        if (amount is num) {
          // Jika number, pastikan tidak ada decimal yang menyebabkan masalah
          amountValue = amount.toInt();
          debugPrint(
            '🔍 [EmployeeReimburse] Initial amount (num): $amount -> $amountValue',
          );
        } else if (amount is String) {
          // Remove semua formatting (dots, commas, spaces) sebelum parsing
          final clean = amount.replaceAll(RegExp(r'[^\d]'), '').trim();
          if (clean.isNotEmpty) {
            amountValue = int.tryParse(clean);
            debugPrint(
              '🔍 [EmployeeReimburse] Initial amount (string): "$amount" -> clean: "$clean" -> $amountValue',
            );
          }
        } else {
          // Try to convert to string first, then parse
          try {
            final str = amount.toString();
            final clean = str.replaceAll(RegExp(r'[^\d]'), '').trim();
            if (clean.isNotEmpty) {
              amountValue = int.tryParse(clean);
              debugPrint(
                '🔍 [EmployeeReimburse] Initial amount (other): $amount -> "$str" -> clean: "$clean" -> $amountValue',
              );
            }
          } catch (e) {
            debugPrint('🔍 [EmployeeReimburse] Error parsing amount: $e');
          }
        }

        if (amountValue != null && amountValue > 0) {
          // Format dengan titik sebagai pemisah ribuan
          final formatted = NumberFormat(
            '#,###',
          ).format(amountValue).replaceAll(',', '.');
          _amountController.text = formatted;
          debugPrint(
            '🔍 [EmployeeReimburse] Set amount controller to: "$formatted" (from value: $amountValue)',
          );
        } else {
          debugPrint(
            '🔍 [EmployeeReimburse] Invalid amount value: $amountValue (from: $amount)',
          );
        }
      }
      if (init['description'] != null) {
        _descriptionController.text = init['description'].toString();
      }
      if (init['fuel_station'] != null ||
          init['fuelStation'] != null ||
          init['expense_location'] != null) {
        _expenseLocationController.text =
            (init['fuel_station'] ??
                    init['fuelStation'] ??
                    init['expense_location'])
                .toString();
      }
      if (init['date'] != null) {
        try {
          final date = DateTime.parse(init['date'].toString());
          _selectedDate = date;
          _dateController.text = DateFormat('yyyy-MM-dd').format(date);
        } catch (_) {}
      }
      if (init['source_type'] != null) {
        final st = init['source_type'].toString().toLowerCase();
        if (st == 'advance') {
          _sourceType = 'company_wallet'; // Advance sudah disatukan
        } else if (['personal', 'company_wallet'].contains(st)) {
          _sourceType = st;
        }
      }
      final accNum = init['account_number'] ?? init['accountNumber'];
      final bName = init['bank_name'] ?? init['bankName'];
      final owner =
          init['account_owner_name'] ??
          init['accountOwnerName'] ??
          init['account_owner'];
      if (accNum != null) {
        _accountNumberController.text = accNum.toString();
      }
      if (bName != null) {
        _bankNameController.text = bName.toString();
      }
      if (owner != null) {
        _accountOwnerNameController.text = owner.toString();
      }
    }
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descriptionController.dispose();
    _expenseLocationController.dispose();
    _dateController.dispose();
    _accountNumberController.dispose();
    _bankNameController.dispose();
    _accountOwnerNameController.dispose();
    super.dispose();
  }

  Future<void> _loadUserData() async {
    try {
      final res = await dio.get('/me');
      if (mounted) {
        setState(() {
          _userId = res.data['uuid']?.toString();
        });
      }
    } catch (_) {
      // Ignore
    }
  }

  Future<void> _loadTripData() async {
    if (widget.tripId == null) return;
    setState(() => _fetchingData = true);
    try {
      await dio.get('/permintaan/${widget.tripId}');
      if (!mounted) return;
      setState(() {});
    } catch (e) {
      debugPrint('Error loading trip data: $e');
    } finally {
      if (mounted) setState(() => _fetchingData = false);
    }
  }

  Future<void> _loadWalletInfo() async {
    setState(() {
      _loadingWallet = true;
      _walletError = null;
    });
    try {
      final res = await dio.get('/wallet');
      if (!mounted) return;
      if (res.data is Map) {
        final data = res.data['data'] ?? res.data;
        setState(() {
          _walletInfo = data is Map ? Map<String, dynamic>.from(data) : null;
          _loadingWallet = false;
        });
      }
    } catch (e) {
      debugPrint('Error loading wallet info: $e');
      if (mounted) {
        setState(() {
          _walletError = e.toString();
          _loadingWallet = false;
        });
      }
    }
  }

  Future<void> _selectDate() async {
    final DateTime? picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate ?? DateTime.now(),
      firstDate: DateTime(2020),
      lastDate: DateTime.now(),
    );
    if (picked != null && picked != _selectedDate) {
      setState(() {
        _selectedDate = picked;
        _dateController.text = DateFormat('yyyy-MM-dd').format(picked);
      });
    }
  }

  Future<void> _showReceiptPhotoSourceDialog() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(
                Icons.photo_library,
                color: Color(0xFF219150),
              ),
              title: const Text('Pilih dari Galeri'),
              onTap: () => Navigator.of(context).pop(ImageSource.gallery),
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt, color: Color(0xFF219150)),
              title: const Text('Ambil dari Kamera'),
              onTap: () => Navigator.of(context).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );

    if (source != null) {
      await _pickReceiptPhotos(source);
    }
  }

  Future<void> _pickReceiptPhotos(ImageSource source) async {
    try {
      List<XFile> pickedFiles = [];

      if (source == ImageSource.camera) {
        // Single image from camera
        final XFile? pickedFile = await _picker.pickImage(
          source: source,
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
        if (pickedFile != null) {
          pickedFiles = [pickedFile];
        }
      } else {
        // Multiple images from gallery
        pickedFiles = await _picker.pickMultiImage(
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
      }

      if (pickedFiles.isNotEmpty) {
        final List<File> compressed = [];
        for (final xf in pickedFiles) {
          final f = File(xf.path);
          final cf = await MediaCompressionService.compressImage(f);
          compressed.add(cf);
        }
        if (mounted) {
          setState(() {
            _receiptPhotos.addAll(compressed);
          });
        }
      }
    } catch (e) {
      debugPrint('Error picking photos: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error memilih foto: $e')));
      }
    }
  }

  Future<void> _showFuelPhotoSourceDialog() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(
                Icons.photo_library,
                color: Color(0xFF219150),
              ),
              title: const Text('Pilih dari Galeri'),
              onTap: () => Navigator.of(context).pop(ImageSource.gallery),
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt, color: Color(0xFF219150)),
              title: const Text('Ambil dari Kamera'),
              onTap: () => Navigator.of(context).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );

    if (source != null) {
      await _pickFuelPhotos(source);
    }
  }

  Future<void> _pickFuelPhotos(ImageSource source) async {
    try {
      List<XFile> pickedFiles = [];

      if (source == ImageSource.camera) {
        // Single image from camera
        final XFile? pickedFile = await _picker.pickImage(
          source: source,
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
        if (pickedFile != null) {
          pickedFiles = [pickedFile];
        }
      } else {
        // Multiple images from gallery
        pickedFiles = await _picker.pickMultiImage(
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
      }

      if (pickedFiles.isNotEmpty) {
        final List<File> compressed = [];
        for (final xf in pickedFiles) {
          final f = File(xf.path);
          final cf = await MediaCompressionService.compressImage(f);
          compressed.add(cf);
        }
        if (mounted) {
          setState(() {
            _fuelPhotos.addAll(compressed);
          });
        }
      }
    } catch (e) {
      debugPrint('Error picking photos: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error memilih foto: $e')));
      }
    }
  }

  void _removeReceiptPhoto(int index) {
    setState(() {
      _receiptPhotos.removeAt(index);
    });
  }

  void _removeFuelPhoto(int index) {
    setState(() {
      _fuelPhotos.removeAt(index);
    });
  }

  bool _isSourceValid() {
    if (_sourceType == 'personal') return true;
    if (_loadingWallet || _walletError != null || _walletInfo == null) {
      return false;
    }

    final amountText = _amountController.text.replaceAll('.', '');
    final amount = int.tryParse(amountText) ?? 0;
    if (amount <= 0) return true; // Will be validated elsewhere

    if (_sourceType == 'company_wallet') {
      final balance = (_walletInfo!['balance'] ?? 0).toDouble();
      final allowOverdraft = _walletInfo!['allowOverdraft'] ?? false;
      if (allowOverdraft) {
        final limit = (_walletInfo!['overdraftLimit'] ?? 0).toDouble();
        return balance - amount >= -limit;
      }
      return balance >= amount;
    } else if (_sourceType == 'advance') {
      final advanceBalance = (_walletInfo!['advanceBalance'] ?? 0).toDouble();
      return advanceBalance >= amount;
    }

    return true;
  }

  Future<void> _submitReimburse() async {
    if (!_formKey.currentState!.validate()) return;
    if (_userId == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('User ID tidak ditemukan')));
      return;
    }
    if (widget.tripId == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Trip ID tidak ditemukan')));
      return;
    }
    if (_receiptPhotos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Minimal upload 1 foto bukti nota pengeluaran'),
        ),
      );
      return;
    }
    if (_fuelPhotos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Minimal upload 1 foto bukti tempat pengeluaran'),
        ),
      );
      return;
    }

    if (!_isSourceValid()) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Saldo tidak mencukupi untuk jumlah pengeluaran ini'),
        ),
      );
      return;
    }

    setState(() => _loading = true);

    try {
      final formData = FormData();

      // Add receipt photos
      for (var photo in _receiptPhotos) {
        formData.files.add(
          MapEntry(
            'receiptPhotos',
            await MultipartFile.fromFile(
              photo.path,
              filename: photo.path.split('/').last,
            ),
          ),
        );
      }

      // Add fuel photos
      for (var photo in _fuelPhotos) {
        formData.files.add(
          MapEntry(
            'fuelPhotos',
            await MultipartFile.fromFile(
              photo.path,
              filename: photo.path.split('/').last,
            ),
          ),
        );
      }

      // Normalize amount (remove dots/commas)
      final amountText = _amountController.text
          .replaceAll('.', '')
          .replaceAll(',', '');
      final amount = int.tryParse(amountText);

      // Debug logging
      debugPrint('🔍 [Employee Reimburse Submit] Amount Debug:');
      debugPrint('  - Controller text: "${_amountController.text}"');
      debugPrint('  - After remove dots/commas: "$amountText"');
      debugPrint('  - Parsed int: $amount');
      debugPrint('  - Amount to send: "${amount?.toString()}"');

      if (amount == null || amount <= 0) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Jumlah pengeluaran tidak valid')),
        );
        setState(() => _loading = false);
        return;
      }

      // Add other data
      // CRITICAL: Ensure amount is sent as string, not number
      // This prevents FormData from auto-converting "10000" to number 10000
      // Backend expects string and will normalize it
      final amountString = amount.toString();

      debugPrint('🔍 [Employee Reimburse Submit] Final amount to send:');
      debugPrint('  - Amount as string: "$amountString"');
      debugPrint('  - Type check: ${amountString.runtimeType}');
      debugPrint('  - Should be: "10000" for input "10.000"');

      formData.fields.addAll([
        MapEntry('tripId', widget.tripId!),
        MapEntry(
          'amount',
          amountString,
        ), // Send as string (e.g., "10000" not "10.000")
        MapEntry('description', _descriptionController.text),
        MapEntry('fuelStation', _expenseLocationController.text),
        MapEntry('date', _dateController.text),
        MapEntry('userId', _userId!),
        MapEntry('sourceType', _sourceType),
        if (_accountNumberController.text.trim().isNotEmpty)
          MapEntry('accountNumber', _accountNumberController.text.trim()),
        if (_bankNameController.text.trim().isNotEmpty)
          MapEntry('bankName', _bankNameController.text.trim()),
        if (_accountOwnerNameController.text.trim().isNotEmpty)
          MapEntry('accountOwnerName', _accountOwnerNameController.text.trim()),
      ]);

      // If resubmit, include reimburseId
      if (widget.initialData?['reimburse_id'] != null) {
        formData.fields.add(
          MapEntry(
            'reimburseId',
            widget.initialData!['reimburse_id'].toString(),
          ),
        );
      }

      // Debug: Log FormData before sending
      debugPrint('🔍 [Employee Reimburse Submit] FormData fields:');
      for (final entry in formData.fields) {
        if (entry.key == 'amount') {
          debugPrint(
            '  - ${entry.key}: "${entry.value}" (type: ${entry.value.runtimeType})',
          );
        } else {
          debugPrint('  - ${entry.key}: ${entry.value}');
        }
      }

      final response = await dio.post(
        '/employee/reimburse',
        data: formData,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
      );

      debugPrint(
        '🔍 [Employee Reimburse Submit] Response status: ${response.statusCode}',
      );
      if (response.data != null) {
        debugPrint(
          '🔍 [Employee Reimburse Submit] Response data: ${response.data}',
        );
      }

      if (!mounted) return;

      if (response.statusCode == 200 || response.statusCode == 201) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Pengajuan reimburse berhasil dikirim!'),
          ),
        );
        Navigator.of(context).pop(true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Gagal mengirim reimburse: ${response.data['message'] ?? 'Terjadi kesalahan'}',
            ),
          ),
        );
      }
    } catch (e) {
      debugPrint('Error submitting reimburse: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error: ${e.toString()}')));
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _formatCurrency(String value) {
    final clean = value.replaceAll('.', '').replaceAll(',', '');
    final num = int.tryParse(clean) ?? 0;
    return NumberFormat('#,###').format(num).replaceAll(',', '.');
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Pengajuan Reimburse'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _fetchingData
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () async {
                if (widget.tripId != null) {
                  await _loadTripData();
                }
                await _loadUserData();
                await _loadWalletInfo();
              },
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Sumber Dana Reimburse
                      Container(
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: Colors.grey[50],
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: Colors.grey[300]!),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                Icon(
                                  Icons.account_balance_wallet,
                                  size: 18,
                                  color: Colors.blue[700],
                                ),
                                const SizedBox(width: 8),
                                Text(
                                  'Sumber Dana Reimburse',
                                  style: theme.textTheme.titleSmall?.copyWith(
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 12),
                            RadioGroup<String>(
                              groupValue: _sourceType,
                              onChanged: (value) {
                                setState(
                                  () => _sourceType = value ?? _sourceType,
                                );
                              },
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  RadioListTile<String>(
                                    title: const Text('Uang Pribadi'),
                                    subtitle: const Text(
                                      'Pengeluaran ditanggung pribadi dan direimburse seperti biasa.',
                                      style: TextStyle(fontSize: 12),
                                    ),
                                    value: 'personal',
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                  ),
                                  RadioListTile<String>(
                                    title: Row(
                                      children: [
                                        const Text('Kas Perusahaan'),
                                        if (_loadingWallet)
                                          const Padding(
                                            padding: EdgeInsets.only(left: 8),
                                            child: SizedBox(
                                              width: 12,
                                              height: 12,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                              ),
                                            ),
                                          ),
                                        if (_walletError != null)
                                          Padding(
                                            padding: const EdgeInsets.only(
                                              left: 8,
                                            ),
                                            child: Text(
                                              'Gagal memuat',
                                              style: TextStyle(
                                                fontSize: 10,
                                                color: Colors.red[600],
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    subtitle: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          'Pengeluaran dipotong langsung dari saldo kas perusahaan Anda.',
                                          style: TextStyle(fontSize: 12),
                                        ),
                                        if (_walletInfo != null)
                                          Container(
                                            margin: const EdgeInsets.only(
                                              top: 8,
                                            ),
                                            padding: const EdgeInsets.all(8),
                                            decoration: BoxDecoration(
                                              color: Colors.white,
                                              borderRadius:
                                                  BorderRadius.circular(8),
                                              border: Border.all(
                                                color: Colors.grey[300]!,
                                              ),
                                            ),
                                            child: Row(
                                              mainAxisAlignment:
                                                  MainAxisAlignment
                                                      .spaceBetween,
                                              children: [
                                                Column(
                                                  crossAxisAlignment:
                                                      CrossAxisAlignment.start,
                                                  children: [
                                                    Text(
                                                      'Saldo Tersedia',
                                                      style: TextStyle(
                                                        fontSize: 11,
                                                        color: Colors.grey[700],
                                                      ),
                                                    ),
                                                    Text(
                                                      'Rp${_formatCurrency((_walletInfo!['balance'] ?? 0).toString())}',
                                                      style: TextStyle(
                                                        fontSize: 13,
                                                        fontWeight:
                                                            FontWeight.bold,
                                                        color:
                                                            Colors.green[700],
                                                      ),
                                                    ),
                                                  ],
                                                ),
                                                Text(
                                                  _walletInfo!['allowOverdraft'] ==
                                                          true
                                                      ? 'Limit overdraft: Rp${_formatCurrency((_walletInfo!['overdraftLimit'] ?? 0).toString())}'
                                                      : 'Tidak boleh minus',
                                                  style: TextStyle(
                                                    fontSize: 10,
                                                    color: Colors.grey[600],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        if (_sourceType == 'company_wallet' &&
                                            !_isSourceValid())
                                          Padding(
                                            padding: const EdgeInsets.only(
                                              top: 4,
                                            ),
                                            child: Row(
                                              children: [
                                                Icon(
                                                  Icons.info_outline,
                                                  size: 14,
                                                  color: Colors.red[600],
                                                ),
                                                const SizedBox(width: 4),
                                                Text(
                                                  'Saldo tidak mencukupi untuk jumlah pengeluaran ini.',
                                                  style: TextStyle(
                                                    fontSize: 11,
                                                    color: Colors.red[600],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                      ],
                                    ),
                                    value: 'company_wallet',
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                  ),
                                  RadioListTile<String>(
                                    title: Row(
                                      children: [
                                        const Text('Dana Advance'),
                                        if (_loadingWallet)
                                          const Padding(
                                            padding: EdgeInsets.only(left: 8),
                                            child: SizedBox(
                                              width: 12,
                                              height: 12,
                                              child: CircularProgressIndicator(
                                                strokeWidth: 2,
                                              ),
                                            ),
                                          ),
                                        if (_walletError != null)
                                          Padding(
                                            padding: const EdgeInsets.only(
                                              left: 8,
                                            ),
                                            child: Text(
                                              'Gagal memuat',
                                              style: TextStyle(
                                                fontSize: 10,
                                                color: Colors.red[600],
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                    subtitle: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        const Text(
                                          'Gunakan dana advance yang sudah disetujui Finance sebelumnya.',
                                          style: TextStyle(fontSize: 12),
                                        ),
                                        if (_walletInfo != null)
                                          Container(
                                            margin: const EdgeInsets.only(
                                              top: 8,
                                            ),
                                            padding: const EdgeInsets.all(8),
                                            decoration: BoxDecoration(
                                              color: Colors.white,
                                              borderRadius:
                                                  BorderRadius.circular(8),
                                              border: Border.all(
                                                color: Colors.grey[300]!,
                                              ),
                                            ),
                                            child: Column(
                                              crossAxisAlignment:
                                                  CrossAxisAlignment.start,
                                              children: [
                                                Text(
                                                  'Saldo Advance Tersedia',
                                                  style: TextStyle(
                                                    fontSize: 11,
                                                    color: Colors.grey[700],
                                                  ),
                                                ),
                                                Text(
                                                  'Rp${_formatCurrency((_walletInfo!['advanceBalance'] ?? 0).toString())}',
                                                  style: TextStyle(
                                                    fontSize: 13,
                                                    fontWeight: FontWeight.bold,
                                                    color: Colors.green[700],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                        if (_sourceType == 'advance' &&
                                            !_isSourceValid())
                                          Padding(
                                            padding: const EdgeInsets.only(
                                              top: 4,
                                            ),
                                            child: Row(
                                              children: [
                                                Icon(
                                                  Icons.info_outline,
                                                  size: 14,
                                                  color: Colors.red[600],
                                                ),
                                                const SizedBox(width: 4),
                                                Text(
                                                  'Saldo advance tidak mencukupi untuk jumlah pengeluaran ini.',
                                                  style: TextStyle(
                                                    fontSize: 11,
                                                    color: Colors.red[600],
                                                  ),
                                                ),
                                              ],
                                            ),
                                          ),
                                      ],
                                    ),
                                    value: 'advance',
                                    contentPadding: EdgeInsets.zero,
                                    dense: true,
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),

                      // Tanggal Pengeluaran
                      TextFormField(
                        controller: _dateController,
                        readOnly: true,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Tanggal Pengeluaran',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.calendar_today,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                        onTap: _selectDate,
                      ),
                      const SizedBox(height: 16),

                      // Lokasi Pengeluaran
                      TextFormField(
                        controller: _expenseLocationController,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Lokasi Pengeluaran',
                          hintText:
                              'Contoh: SPBU Pertamina, Rest Area, Tol, Parkir, dll',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.location_on,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          errorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 1,
                            ),
                          ),
                          focusedErrorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.isEmpty) {
                            return 'Masukkan lokasi pengeluaran';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 16),

                      // Jumlah Pengeluaran
                      TextFormField(
                        controller: _amountController,
                        keyboardType: TextInputType.number,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Jumlah Pengeluaran (Rp)',
                          hintText: 'Contoh: 50.000',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.attach_money,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          errorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 1,
                            ),
                          ),
                          focusedErrorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                        onChanged: (value) {
                          // Format dengan titik sebagai pemisah ribuan
                          // Simpan cursor position sebelum formatting
                          final oldText = _amountController.text;
                          final oldSelection = _amountController.selection;

                          // Remove all formatting (dots, commas, spaces)
                          final clean = value
                              .replaceAll(RegExp(r'[^\d]'), '')
                              .trim();

                          // Debug logging untuk troubleshooting
                          if (clean.length > 6) {
                            debugPrint(
                              '⚠️ [Employee Reimburse] Large amount detected:',
                            );
                            debugPrint('  - Input value: "$value"');
                            debugPrint('  - Clean value: "$clean"');
                            debugPrint('  - Old text: "$oldText"');
                          }

                          if (clean.isEmpty) {
                            _amountController.value = TextEditingValue(
                              text: '',
                              selection: TextSelection.collapsed(offset: 0),
                            );
                            return;
                          }

                          // Parse to int - prevent parsing if already formatted correctly
                          final numValue = int.tryParse(clean);
                          if (numValue == null || numValue < 0) {
                            // Invalid input, revert to old value
                            _amountController.value = TextEditingValue(
                              text: oldText,
                              selection: oldSelection,
                            );
                            return;
                          }

                          // Format dengan titik sebagai pemisah ribuan
                          final formatted = NumberFormat(
                            '#,###',
                          ).format(numValue).replaceAll(',', '.');

                          // Only update if formatted text is different from current text
                          // This prevents infinite loop and duplication
                          if (formatted == oldText) {
                            return;
                          }

                          // Additional safety check: if formatted length is much longer than clean, something is wrong
                          if (formatted.length > clean.length + 10) {
                            debugPrint(
                              '⚠️ [Employee Reimburse] Formatting issue detected:',
                            );
                            debugPrint(
                              '  - Clean: "$clean" (length: ${clean.length})',
                            );
                            debugPrint(
                              '  - Formatted: "$formatted" (length: ${formatted.length})',
                            );
                            debugPrint('  - numValue: $numValue');
                            // Revert to old value if formatting seems wrong
                            _amountController.value = TextEditingValue(
                              text: oldText,
                              selection: oldSelection,
                            );
                            return;
                          }

                          // Calculate new cursor position
                          // Try to maintain relative position based on digit count
                          int newCursorPos = formatted.length;
                          if (oldText.isNotEmpty &&
                              oldSelection.isValid &&
                              oldSelection.start <= oldText.length) {
                            // Calculate how many digits before cursor in old text
                            final oldTextBeforeCursor = oldText.substring(
                              0,
                              oldSelection.start,
                            );
                            final oldDigitsBeforeCursor = oldTextBeforeCursor
                                .replaceAll(RegExp(r'[^\d]'), '')
                                .length;

                            // Find position in new formatted text
                            int digitCount = 0;
                            for (int i = 0; i < formatted.length; i++) {
                              if (RegExp(r'\d').hasMatch(formatted[i])) {
                                digitCount++;
                                if (digitCount > oldDigitsBeforeCursor) {
                                  newCursorPos = i;
                                  break;
                                }
                              }
                            }
                            // If we didn't find a position, put cursor at end
                            if (newCursorPos == formatted.length &&
                                digitCount <= oldDigitsBeforeCursor) {
                              newCursorPos = formatted.length;
                            }
                          }

                          _amountController.value = TextEditingValue(
                            text: formatted,
                            selection: TextSelection.collapsed(
                              offset: newCursorPos.clamp(0, formatted.length),
                            ),
                          );
                        },
                        validator: (value) {
                          if (value == null || value.isEmpty) {
                            return 'Masukkan jumlah pengeluaran';
                          }
                          final clean = value
                              .replaceAll('.', '')
                              .replaceAll(',', '');
                          if (int.tryParse(clean) == null) {
                            return 'Masukkan angka yang valid';
                          }
                          if (int.parse(clean) <= 0) {
                            return 'Jumlah harus lebih dari 0';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 16),

                      // Keterangan
                      TextFormField(
                        controller: _descriptionController,
                        maxLines: 3,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Keterangan',
                          hintText:
                              'Contoh: Bensin, Tol, Parkir, Makan, dll...',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.description,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          errorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 1,
                            ),
                          ),
                          focusedErrorBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Colors.red,
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                        validator: (value) {
                          if (value == null || value.isEmpty) {
                            return 'Masukkan keterangan';
                          }
                          return null;
                        },
                      ),
                      // Informasi Rekening hanya untuk Dana Pribadi
                      if (_sourceType == 'personal') ...[
                      const SizedBox(height: 16),
                      TextFormField(
                        controller: _accountNumberController,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Nomor Rekening',
                          hintText: 'Contoh: 1234567890',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.credit_card,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextFormField(
                        controller: _bankNameController,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Nama Bank',
                          hintText: 'Contoh: Bank BCA, Bank Mandiri',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.account_balance,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                      ),
                      const SizedBox(height: 16),
                      TextFormField(
                        controller: _accountOwnerNameController,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          labelText: 'Nama Pemilik Rekening',
                          hintText: 'Nama sesuai rekening',
                          labelStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.person,
                            color: Colors.grey,
                          ),
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: BorderSide.none,
                          ),
                          focusedBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(12),
                            borderSide: const BorderSide(
                              color: Color(0xFF219150),
                              width: 2,
                            ),
                          ),
                          contentPadding: const EdgeInsets.symmetric(
                            vertical: 14,
                            horizontal: 12,
                          ),
                        ),
                      ),
                      ],
                      const SizedBox(height: 24),

                      // Bukti Nota Pengeluaran
                      Text(
                        'Bukti Nota Pengeluaran',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_receiptPhotos.isEmpty)
                        OutlinedButton.icon(
                          onPressed: _showReceiptPhotoSourceDialog,
                          icon: const Icon(Icons.receipt),
                          label: const Text('Upload Bukti Nota Pengeluaran'),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                              vertical: 12,
                              horizontal: 16,
                            ),
                            side: const BorderSide(color: Color(0xFF219150)),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                        )
                      else
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ..._receiptPhotos.asMap().entries.map((entry) {
                              final index = entry.key;
                              final photo = entry.value;
                              return Stack(
                                children: [
                                  Container(
                                    width: 100,
                                    height: 100,
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: Colors.grey.shade300,
                                        width: 1,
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
                                      child: Image.file(
                                        photo,
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                  ),
                                  Positioned(
                                    top: 4,
                                    right: 4,
                                    child: CircleAvatar(
                                      radius: 12,
                                      backgroundColor: Colors.red,
                                      child: IconButton(
                                        padding: EdgeInsets.zero,
                                        iconSize: 16,
                                        icon: const Icon(
                                          Icons.close,
                                          color: Colors.white,
                                        ),
                                        onPressed: () =>
                                            _removeReceiptPhoto(index),
                                      ),
                                    ),
                                  ),
                                ],
                              );
                            }),
                            OutlinedButton.icon(
                              onPressed: _showReceiptPhotoSourceDialog,
                              icon: const Icon(Icons.add),
                              label: const Text('Tambah Foto'),
                              style: OutlinedButton.styleFrom(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 8,
                                  horizontal: 12,
                                ),
                                side: const BorderSide(
                                  color: Color(0xFF219150),
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                            ),
                          ],
                        ),
                      const SizedBox(height: 16),

                      // Bukti Foto Tempat
                      Text(
                        'Bukti Foto Tempat',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_fuelPhotos.isEmpty)
                        OutlinedButton.icon(
                          onPressed: _showFuelPhotoSourceDialog,
                          icon: const Icon(Icons.camera_alt),
                          label: const Text('Upload Foto Pengeluaran'),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                              vertical: 12,
                              horizontal: 16,
                            ),
                            side: const BorderSide(color: Color(0xFF219150)),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                        )
                      else
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ..._fuelPhotos.asMap().entries.map((entry) {
                              final index = entry.key;
                              final photo = entry.value;
                              return Stack(
                                children: [
                                  Container(
                                    width: 100,
                                    height: 100,
                                    decoration: BoxDecoration(
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: Colors.grey.shade300,
                                        width: 1,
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
                                      child: Image.file(
                                        photo,
                                        fit: BoxFit.cover,
                                      ),
                                    ),
                                  ),
                                  Positioned(
                                    top: 4,
                                    right: 4,
                                    child: CircleAvatar(
                                      radius: 12,
                                      backgroundColor: Colors.red,
                                      child: IconButton(
                                        padding: EdgeInsets.zero,
                                        iconSize: 16,
                                        icon: const Icon(
                                          Icons.close,
                                          color: Colors.white,
                                        ),
                                        onPressed: () =>
                                            _removeFuelPhoto(index),
                                      ),
                                    ),
                                  ),
                                ],
                              );
                            }),
                            OutlinedButton.icon(
                              onPressed: _showFuelPhotoSourceDialog,
                              icon: const Icon(Icons.add),
                              label: const Text('Tambah Foto'),
                              style: OutlinedButton.styleFrom(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 8,
                                  horizontal: 12,
                                ),
                                side: const BorderSide(
                                  color: Color(0xFF219150),
                                ),
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(8),
                                ),
                              ),
                            ),
                          ],
                        ),
                      const SizedBox(height: 24),

                      // Submit Button
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: ElevatedButton(
                          onPressed: _loading ? null : _submitReimburse,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF219150),
                            foregroundColor: Colors.white,
                            textStyle: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.bold,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                            elevation: 1,
                          ),
                          child: _loading
                              ? const SizedBox(
                                  width: 20,
                                  height: 20,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    valueColor: AlwaysStoppedAnimation<Color>(
                                      Colors.white,
                                    ),
                                  ),
                                )
                              : const Text('Kirim Pengajuan Reimburse'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
    );
  }
}
