import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';

class EmployeeAdvanceScreen extends StatefulWidget {
  final Map<String, dynamic>? initialData; // Untuk resubmit dari notifikasi

  const EmployeeAdvanceScreen({super.key, this.initialData});

  @override
  State<EmployeeAdvanceScreen> createState() => _EmployeeAdvanceScreenState();
}

class _EmployeeAdvanceScreenState extends State<EmployeeAdvanceScreen> {
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _titleController = TextEditingController();
  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();
  final TextEditingController _accountNumberController =
      TextEditingController();
  final TextEditingController _bankNameController = TextEditingController();
  final TextEditingController _accountOwnerNameController =
      TextEditingController();

  bool _loading = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();

    // Prefill jika initialData ada (resubmit dari notifikasi)
    if (widget.initialData != null) {
      final init = widget.initialData!;
      if (init['title'] != null) {
        _titleController.text = init['title'].toString();
      }
      if (init['amount'] != null || init['requested_amount'] != null) {
        final amount = init['amount'] ?? init['requested_amount'];
        if (amount is num) {
          _amountController.text = amount.toInt().toString();
        } else if (amount is String) {
          _amountController.text = amount;
        }
      }
      if (init['description'] != null) {
        _descriptionController.text = init['description'].toString();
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
    _titleController.dispose();
    _amountController.dispose();
    _descriptionController.dispose();
    _accountNumberController.dispose();
    _bankNameController.dispose();
    _accountOwnerNameController.dispose();
    super.dispose();
  }

  Future<void> _submitAdvance() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      // Normalize amount (remove dots/commas)
      final amountText = _amountController.text
          .replaceAll('.', '')
          .replaceAll(',', '');
      final amount = int.tryParse(amountText);
      if (amount == null || amount <= 0) {
        setState(() {
          _error = 'Jumlah dana harus lebih dari 0.';
          _loading = false;
        });
        return;
      }

      // Check if resubmit
      final isResubmit =
          widget.initialData?['advance_id'] != null ||
          widget.initialData?['advance_uuid'] != null;
      final advanceId =
          widget.initialData?['advance_id'] ??
          widget.initialData?['advance_uuid'];

      final url = isResubmit ? '/advance/$advanceId/resubmit' : '/advance';
      final method = isResubmit ? 'PUT' : 'POST';

      final response = await dio.request(
        url,
        data: {
          'title': _titleController.text.trim(),
          'amount': amount,
          'description': _descriptionController.text.trim(),
          'account_number': _accountNumberController.text.trim().isEmpty
              ? null
              : _accountNumberController.text.trim(),
          'bank_name': _bankNameController.text.trim().isEmpty
              ? null
              : _bankNameController.text.trim(),
          'account_owner_name': _accountOwnerNameController.text.trim().isEmpty
              ? null
              : _accountOwnerNameController.text.trim(),
        },
        options: Options(
          method: method,
          headers: {'Content-Type': 'application/json'},
        ),
      );

      if (!mounted) return;

      if (response.statusCode == 200 || response.statusCode == 201) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              isResubmit
                  ? 'Dana advance berhasil diajukan ulang. Finance akan meninjau pengajuan Anda.'
                  : 'Dana advance berhasil diajukan. Finance akan meninjau pengajuan Anda.',
            ),
          ),
        );
        Navigator.of(context).pop(true);
      } else {
        final errorMsg =
            response.data['message'] ??
            response.data['msg'] ??
            'Gagal mengajukan advance';
        setState(() {
          _error = errorMsg;
          _loading = false;
        });
      }
    } catch (e) {
      debugPrint('Error submitting advance: $e');
      if (mounted) {
        String errorMsg = 'Gagal mengajukan advance';
        if (e is DioException && e.response != null) {
          final data = e.response!.data;
          if (data is Map) {
            errorMsg = data['message'] ?? data['msg'] ?? errorMsg;
          } else if (data is String) {
            errorMsg = data;
          }
        }
        setState(() {
          _error = errorMsg;
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final isResubmit =
        widget.initialData?['advance_id'] != null ||
        widget.initialData?['advance_uuid'] != null;

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: Text(
          isResubmit ? 'Ajukan Ulang Dana Advance' : 'Pengajuan Dana Advance',
        ),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: SingleChildScrollView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
        child: Form(
          key: _formKey,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (_error != null)
                Container(
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 16),
                  decoration: BoxDecoration(
                    color: Colors.red[50],
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: Colors.red[200]!),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        Icons.error_outline,
                        color: Colors.red[600],
                        size: 20,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _error!,
                          style: TextStyle(
                            color: Colors.red[600],
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),

              // Judul Pengajuan
              TextFormField(
                controller: _titleController,
                style: const TextStyle(color: Colors.black87),
                decoration: InputDecoration(
                  filled: true,
                  fillColor: Colors.white,
                  labelText: 'Judul Pengajuan',
                  hintText: 'Contoh: Belanja operasional, pembelian peralatan',
                  labelStyle: TextStyle(color: Colors.grey[700]),
                  prefixIcon: const Icon(Icons.title, color: Colors.grey),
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
                    borderSide: const BorderSide(color: Colors.red, width: 1),
                  ),
                  focusedErrorBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: Colors.red, width: 2),
                  ),
                  contentPadding: const EdgeInsets.symmetric(
                    vertical: 14,
                    horizontal: 12,
                  ),
                ),
                validator: (value) {
                  if (value == null || value.trim().isEmpty) {
                    return 'Judul pengajuan harus diisi.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),

              // Jumlah Dana
              TextFormField(
                controller: _amountController,
                keyboardType: TextInputType.number,
                style: const TextStyle(color: Colors.black87),
                decoration: InputDecoration(
                  filled: true,
                  fillColor: Colors.white,
                  labelText: 'Jumlah Dana (Rp)',
                  hintText: 'Contoh: 1.500.000',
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
                    borderSide: const BorderSide(color: Colors.red, width: 1),
                  ),
                  focusedErrorBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: Colors.red, width: 2),
                  ),
                  contentPadding: const EdgeInsets.symmetric(
                    vertical: 14,
                    horizontal: 12,
                  ),
                ),
                onChanged: (value) {
                  // Format dengan titik sebagai pemisah ribuan
                  final clean = value.replaceAll('.', '').replaceAll(',', '');
                  if (clean.isEmpty) {
                    _amountController.value = TextEditingValue(
                      text: '',
                      selection: TextSelection.collapsed(offset: 0),
                    );
                    return;
                  }
                  final num = int.tryParse(clean);
                  if (num != null) {
                    final formatted = NumberFormat(
                      '#,###',
                    ).format(num).replaceAll(',', '.');
                    _amountController.value = TextEditingValue(
                      text: formatted,
                      selection: TextSelection.collapsed(
                        offset: formatted.length,
                      ),
                    );
                  }
                },
                validator: (value) {
                  if (value == null || value.isEmpty) {
                    return 'Jumlah dana harus diisi.';
                  }
                  final clean = value.replaceAll('.', '').replaceAll(',', '');
                  final num = int.tryParse(clean);
                  if (num == null) {
                    return 'Masukkan angka yang valid';
                  }
                  if (num <= 0) {
                    return 'Jumlah dana harus lebih dari 0.';
                  }
                  return null;
                },
              ),
              const SizedBox(height: 16),

              // Deskripsi / Rencana Penggunaan
              TextFormField(
                controller: _descriptionController,
                maxLines: 3,
                style: const TextStyle(color: Colors.black87),
                decoration: InputDecoration(
                  filled: true,
                  fillColor: Colors.white,
                  labelText: 'Deskripsi / Rencana Penggunaan',
                  hintText: 'Jelaskan detail penggunaan dana advance',
                  labelStyle: TextStyle(color: Colors.grey[700]),
                  prefixIcon: const Icon(Icons.description, color: Colors.grey),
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
                    borderSide: const BorderSide(color: Colors.red, width: 1),
                  ),
                  focusedErrorBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: Colors.red, width: 2),
                  ),
                  contentPadding: const EdgeInsets.symmetric(
                    vertical: 14,
                    horizontal: 12,
                  ),
                ),
              ),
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
                  prefixIcon: const Icon(Icons.credit_card, color: Colors.grey),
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
                  prefixIcon: const Icon(Icons.person, color: Colors.grey),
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
              const SizedBox(height: 24),

              // Submit Button
              SizedBox(
                width: double.infinity,
                height: 48,
                child: ElevatedButton.icon(
                  onPressed: _loading ? null : _submitAdvance,
                  icon: const Icon(Icons.send),
                  label: Text(
                    _loading
                        ? 'Mengirim...'
                        : (isResubmit ? 'Ajukan Ulang' : 'Ajukan Advance'),
                  ),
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
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
