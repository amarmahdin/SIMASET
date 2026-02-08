import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'package:intl/intl.dart';
import 'dart:io';
import '../services/api.dart';
import 'dashboard_employee.dart';
import '../services/media_compression_service.dart';

class EmployeeWalletExpenseScreen extends StatefulWidget {
  const EmployeeWalletExpenseScreen({super.key});

  @override
  State<EmployeeWalletExpenseScreen> createState() =>
      _EmployeeWalletExpenseScreenState();
}

class _EmployeeWalletExpenseScreenState
    extends State<EmployeeWalletExpenseScreen> {
  final _formKey = GlobalKey<FormState>();
  final ImagePicker _picker = ImagePicker();

  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _categoryController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();

  final List<File> _attachments = [];
  final List<File> _notaFiles = [];

  bool _loading = false;
  bool _loadingWallet = true;
  String? _walletError;
  String _sourceType = 'company_wallet'; // company_wallet atau advance

  // Wallet info
  double _walletBalance = 0.0;
  double _advanceBalance = 0.0;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadWalletInfo();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _categoryController.dispose();
    _descriptionController.dispose();
    super.dispose();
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
        final result = res.data;
        final data = result['data'] ?? result;
        if (mounted) {
          setState(() {
            // Get wallet balance
            final balance = data['balance'];
            if (balance is num) {
              _walletBalance = balance.toDouble();
            } else if (balance is String) {
              _walletBalance = double.tryParse(balance) ?? 0.0;
            } else {
              _walletBalance = 0.0;
            }

            // Get advance balance directly from response
            final advanceBalance = data['advanceBalance'];
            if (advanceBalance is num) {
              _advanceBalance = advanceBalance.toDouble();
            } else if (advanceBalance is String) {
              _advanceBalance = double.tryParse(advanceBalance) ?? 0.0;
            } else {
              _advanceBalance = 0.0;
            }

            _loadingWallet = false;
          });
        }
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

  String _formatCurrency(num value) {
    return NumberFormat('#,###').format(value).replaceAll(',', '.');
  }

  String? _validateAmount(String? value) {
    if (value == null || value.isEmpty) {
      return 'Jumlah pengeluaran harus diisi';
    }
    final cleaned = value.replaceAll('.', '').replaceAll(',', '');
    final amount = int.tryParse(cleaned);
    if (amount == null || amount <= 0) {
      return 'Jumlah harus lebih besar dari 0';
    }
    if (_sourceType == 'company_wallet' && amount > _walletBalance) {
      return 'Saldo kas perusahaan tidak mencukupi';
    }
    if (_sourceType == 'advance' && amount > _advanceBalance) {
      return 'Saldo advance tidak mencukupi';
    }
    return null;
  }

  Future<void> _chooseUploadSource(bool isNota) async {
    try {
      final source = await showModalBottomSheet<ImageSource?>(
        context: context,
        builder: (context) => SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.photo_library),
                title: const Text('Galeri'),
                onTap: () => Navigator.of(context).pop(ImageSource.gallery),
              ),
              ListTile(
                leading: const Icon(Icons.photo_camera),
                title: const Text('Kamera'),
                onTap: () => Navigator.of(context).pop(ImageSource.camera),
              ),
            ],
          ),
        ),
      );

      if (source == null) return;

      await _pickImages(isNota, source);
    } catch (e) {
      debugPrint('Error choosing upload source: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal memilih sumber: $e')),
        );
      }
    }
  }

  Future<void> _pickImages(bool isNota, ImageSource source) async {
    try {
      List<XFile> images = [];
      
      if (source == ImageSource.gallery) {
        images = await _picker.pickMultiImage(
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
      } else {
        final XFile? photo = await _picker.pickImage(
          source: ImageSource.camera,
        maxWidth: 1920,
        maxHeight: 1080,
        imageQuality: 85,
      );
        if (photo != null) {
          images = [photo];
        }
      }

      if (images.isEmpty) return;

      final List<File> files = [];
      for (final x in images) {
        final f = File(x.path);
        final cf = await MediaCompressionService.compressImage(
          f,
          maxBytes: 5 * 1024 * 1024,
        );
        files.add(cf);
      }
      final maxFiles = isNota ? 5 : 5;
      final maxSize = 5 * 1024 * 1024; // 5MB

      final validFiles = <File>[];
      for (final file in files) {
        if (validFiles.length >= maxFiles) break;
        final size = await file.length();
        if (size <= maxSize) {
          validFiles.add(file);
        }
      }

      if (mounted) {
        setState(() {
          if (isNota) {
            _notaFiles.addAll(validFiles);
            if (_notaFiles.length > maxFiles) {
              _notaFiles.removeRange(maxFiles, _notaFiles.length);
            }
          } else {
            _attachments.addAll(validFiles);
            if (_attachments.length > maxFiles) {
              _attachments.removeRange(maxFiles, _attachments.length);
            }
          }
        });

        if (files.length > validFiles.length) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'Beberapa file melebihi 5MB dan/atau melebihi batas jumlah. File berlebih diabaikan.',
              ),
            ),
          );
        }
      }
    } catch (e) {
      debugPrint('Error picking images: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal memilih gambar: $e')),
        );
      }
    }
  }

  void _removeFile(int index, bool isNota) {
    setState(() {
      if (isNota) {
        _notaFiles.removeAt(index);
      } else {
        _attachments.removeAt(index);
      }
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    if (_attachments.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Lampiran bukti wajib diupload')),
      );
      return;
    }

    if (_notaFiles.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Lampiran nota wajib diupload')),
      );
      return;
    }

    setState(() => _loading = true);

    try {
      final amountText = _amountController.text.replaceAll('.', '').replaceAll(',', '');
      final amount = int.tryParse(amountText);
      if (amount == null || amount <= 0) {
        throw Exception('Jumlah pengeluaran tidak valid');
      }

      final formData = FormData();

      // Add text fields
      formData.fields.addAll([
        MapEntry('amount', amount.toString()),
        MapEntry('sourceType', _sourceType),
        MapEntry('category', _categoryController.text.trim()),
        MapEntry('description', _descriptionController.text.trim()),
      ]);

      // Add attachment files
      for (final file in _attachments) {
        formData.files.add(
          MapEntry(
            'attachments',
            await MultipartFile.fromFile(file.path),
          ),
        );
      }

      // Add nota files
      for (final file in _notaFiles) {
        formData.files.add(
          MapEntry(
            'notaFiles',
            await MultipartFile.fromFile(file.path),
          ),
        );
      }

      final response = await dio.post(
        '/wallet/expense',
        data: formData,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
      );

      if (!mounted) return;

      if (response.statusCode == 200 || response.statusCode == 201) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Pengeluaran berhasil dicatat')),
        );
        Navigator.of(context).pop(true);
      } else {
        throw Exception(
          response.data['message'] ?? 'Gagal menyimpan pengeluaran',
        );
      }
    } catch (e) {
      debugPrint('Error submitting wallet expense: $e');
      if (mounted) {
        String errorMsg = 'Gagal menyimpan pengeluaran';
        if (e is DioException && e.response?.data is Map) {
          errorMsg = e.response!.data['message'] ?? errorMsg;
        } else if (e is Exception) {
          errorMsg = e.toString().replaceAll('Exception: ', '');
        }
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(errorMsg)),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Penggunaan Saldo'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: _loadingWallet
          ? const Center(child: CircularProgressIndicator())
          : _walletError != null
          ? Center(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  Text(
                    _walletError!,
                    style: const TextStyle(color: Colors.red),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 16),
                  ElevatedButton(
                    onPressed: () {
                      Navigator.of(context).pushAndRemoveUntil(
                        MaterialPageRoute(
                          builder: (_) => const EmployeeDashboard(),
                        ),
                        (route) => false,
                      );
                    },
                    child: const Text('Kembali ke Dashboard'),
                  ),
                ],
              ),
            )
          : RefreshIndicator(
              onRefresh: _loadWalletInfo,
              child: SingleChildScrollView(
              padding: const EdgeInsets.all(16),
              child: Form(
                key: _formKey,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Text(
                      'Formulir Penggunaan Kas Perusahaan atau Dana Advance',
                      style: TextStyle(
                        fontSize: 14,
                        color: Colors.grey,
                      ),
                    ),
                    const SizedBox(height: 16),
                    // Sumber Dana
                    const _Label(text: 'Sumber Dana', required: true),
                    DropdownButtonFormField<String>(
                      initialValue: _sourceType,
                      decoration: InputDecoration(
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.account_balance_wallet),
                      ),
                      items: [
                        DropdownMenuItem(
                          value: 'company_wallet',
                          child: Text(
                            'Kas Perusahaan (Rp ${_formatCurrency(_walletBalance)})',
                          ),
                        ),
                        DropdownMenuItem(
                          value: 'advance',
                          child: Text(
                            'Dana Advance (Rp ${_formatCurrency(_advanceBalance)})',
                          ),
                        ),
                      ],
                      onChanged: (v) {
                        if (v != null) {
                          setState(() {
                            _sourceType = v;
                            // Trigger validation
                            _formKey.currentState?.validate();
                          });
                        }
                      },
                    ),
                    const SizedBox(height: 16),
                    // Jumlah Pengeluaran
                    const _Label(text: 'Jumlah Pengeluaran', required: true),
                    TextFormField(
                      controller: _amountController,
                      keyboardType: TextInputType.number,
                      decoration: InputDecoration(
                        hintText: 'Contoh: 100.000',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.currency_exchange),
                        prefixText: 'Rp ',
                      ),
                      validator: _validateAmount,
                      onChanged: (value) {
                        // Format currency
                        final cleaned = value.replaceAll('.', '').replaceAll(',', '');
                        if (cleaned.isNotEmpty) {
                          final amount = int.tryParse(cleaned);
                          if (amount != null) {
                            final formatted = _formatCurrency(amount);
                            if (formatted != value) {
                              _amountController.value = TextEditingValue(
                                text: formatted,
                                selection: TextSelection.collapsed(
                                  offset: formatted.length,
                                ),
                              );
                            }
                          }
                        }
                      },
                    ),
                    const SizedBox(height: 16),
                    // Kategori Pengeluaran
                    const _Label(text: 'Kategori Pengeluaran', required: true),
                    TextFormField(
                      controller: _categoryController,
                      decoration: InputDecoration(
                        hintText: 'Contoh: ATK, Konsumsi, Transportasi',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.category),
                      ),
                      validator: (v) {
                        if (v == null || v.trim().isEmpty) {
                          return 'Kategori pengeluaran harus diisi';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 16),
                    // Deskripsi
                    const _Label(text: 'Deskripsi', required: true),
                    TextFormField(
                      controller: _descriptionController,
                      maxLines: 3,
                      decoration: InputDecoration(
                        hintText: 'Contoh: Pembelian ATK untuk kantor',
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        prefixIcon: const Icon(Icons.description),
                      ),
                      validator: (v) {
                        if (v == null || v.trim().isEmpty) {
                          return 'Deskripsi harus diisi';
                        }
                        return null;
                      },
                    ),
                    const SizedBox(height: 16),
                    // Lampiran Bukti
                    const _Label(
                      text: 'Lampiran Bukti',
                      required: true,
                      subtitle: '(Maksimal 5 file, 5MB per file)',
                    ),
                    InkWell(
                      onTap: () => _chooseUploadSource(false),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          border: Border.all(
                            color: Colors.grey[300]!,
                            style: BorderStyle.solid,
                            width: 2,
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          children: [
                            Icon(Icons.upload_file, size: 48, color: Colors.grey[400]),
                            const SizedBox(height: 8),
                            const Text(
                              'Upload Lampiran Bukti',
                              style: TextStyle(fontWeight: FontWeight.w500),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Format: JPG, PNG (Maks 5MB per file)',
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.grey[600],
                              ),
                            ),
                            if (_attachments.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(
                                  '${_attachments.length} file terupload',
                                  style: const TextStyle(
                                    color: Colors.green,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                    if (_attachments.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      ..._attachments.asMap().entries.map((entry) {
                        final index = entry.key;
                        final file = entry.value;
                        return Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            leading: const Icon(Icons.image, color: Colors.blue),
                            title: Text(
                              file.path.split('/').last,
                              overflow: TextOverflow.ellipsis,
                            ),
                            subtitle: FutureBuilder<int>(
                              future: file.length(),
                              builder: (ctx, snapshot) {
                                if (snapshot.hasData) {
                                  final sizeMB = (snapshot.data! / 1024 / 1024).toStringAsFixed(2);
                                  return Text('$sizeMB MB');
                                }
                                return const Text('Loading...');
                              },
                            ),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete, color: Colors.red),
                              onPressed: () => _removeFile(index, false),
                            ),
                          ),
                        );
                      }),
                    ],
                    const SizedBox(height: 16),
                    // Lampiran Nota
                    const _Label(
                      text: 'Lampiran Nota',
                      required: true,
                      subtitle: '(Maksimal 5 file, 5MB per file)',
                    ),
                    InkWell(
                      onTap: () => _chooseUploadSource(true),
                      child: Container(
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          border: Border.all(
                            color: Colors.grey[300]!,
                            style: BorderStyle.solid,
                            width: 2,
                          ),
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          children: [
                            Icon(Icons.receipt, size: 48, color: Colors.grey[400]),
                            const SizedBox(height: 8),
                            const Text(
                              'Upload Lampiran Nota',
                              style: TextStyle(fontWeight: FontWeight.w500),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              'Format: JPG, PNG (Maks 5MB per file)',
                              style: TextStyle(
                                fontSize: 12,
                                color: Colors.grey[600],
                              ),
                            ),
                            if (_notaFiles.isNotEmpty)
                              Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(
                                  '${_notaFiles.length} file terupload',
                                  style: const TextStyle(
                                    color: Colors.green,
                                    fontWeight: FontWeight.w600,
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ),
                    if (_notaFiles.isNotEmpty) ...[
                      const SizedBox(height: 12),
                      ..._notaFiles.asMap().entries.map((entry) {
                        final index = entry.key;
                        final file = entry.value;
                        return Card(
                          margin: const EdgeInsets.only(bottom: 8),
                          child: ListTile(
                            leading: const Icon(Icons.receipt_long, color: Colors.orange),
                            title: Text(
                              file.path.split('/').last,
                              overflow: TextOverflow.ellipsis,
                            ),
                            subtitle: FutureBuilder<int>(
                              future: file.length(),
                              builder: (ctx, snapshot) {
                                if (snapshot.hasData) {
                                  final sizeMB = (snapshot.data! / 1024 / 1024).toStringAsFixed(2);
                                  return Text('$sizeMB MB');
                                }
                                return const Text('Loading...');
                              },
                            ),
                            trailing: IconButton(
                              icon: const Icon(Icons.delete, color: Colors.red),
                              onPressed: () => _removeFile(index, true),
                            ),
                          ),
                        );
                      }),
                    ],
                    const SizedBox(height: 24),
                    // Buttons
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton(
                            onPressed: _loading ? null : () => Navigator.of(context).pop(),
                            child: const Text('Batal'),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: ElevatedButton(
                            onPressed: _loading ? null : _submit,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: const Color(0xFF219150),
                              foregroundColor: Colors.white,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                            ),
                            child: _loading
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
            ),
    );
  }
}

class _Label extends StatelessWidget {
  final String text;
  final bool required;
  final String? subtitle;

  const _Label({
    required this.text,
    this.required = false,
    this.subtitle,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Text(
                text,
                style: const TextStyle(fontWeight: FontWeight.w600),
              ),
              if (required)
                const Text(' *', style: TextStyle(color: Colors.red)),
            ],
          ),
          if (subtitle != null)
            Padding(
              padding: const EdgeInsets.only(top: 2),
              child: Text(
                subtitle!,
                style: TextStyle(
                  fontSize: 12,
                  color: Colors.grey[600],
                ),
              ),
            ),
        ],
      ),
    );
  }
}
