import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'dart:io';
import 'package:intl/intl.dart';
import '../services/api.dart';
import 'profile.dart';
import 'dashboard_finance.dart';
import '../services/media_compression_service.dart';

class FinanceWalletTopupScreen extends StatefulWidget {
  const FinanceWalletTopupScreen({super.key});

  @override
  State<FinanceWalletTopupScreen> createState() =>
      _FinanceWalletTopupScreenState();
}

class _FinanceWalletTopupScreenState extends State<FinanceWalletTopupScreen> {
  final _formKey = GlobalKey<FormState>();
  final ImagePicker _picker = ImagePicker();

  bool _loadingWallets = true;
  bool _submitting = false;
  String? _error;

  List<dynamic> _employees = [];
  List<dynamic> _drivers = [];
  String? _selectedUserId;
  String _userType = 'Employee';
  bool _employeesLoading = false;
  bool _driversLoading = false;

  final TextEditingController _amountController = TextEditingController();
  final TextEditingController _descriptionController = TextEditingController();
  final DateTime _transferDate = DateTime.now();

  final List<File> _proofPhotos = [];
  int _selectedIndex = 1;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadWallets();
  }

  @override
  void dispose() {
    _amountController.dispose();
    _descriptionController.dispose();
    super.dispose();
  }

  Future<void> _loadWallets() async {
    setState(() {
      _loadingWallets = true;
      _error = null;
    });
    try {
      await _loadEmployees();
      await _loadDrivers();
      setState(() {
        _loadingWallets = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loadingWallets = false;
      });
    }
  }

  Future<void> _loadEmployees() async {
    setState(() {
      _employeesLoading = true;
    });
    try {
      final res = await dio.get('/users/employees/for-request');
      List<dynamic> data = [];
      if (res.data is Map) {
        data = res.data['data'] ?? res.data['employees'] ?? [];
      } else if (res.data is List) {
        data = res.data as List<dynamic>;
      }
      setState(() {
        _employees = data;
        _employeesLoading = false;
      });
    } catch (e) {
      setState(() {
        _employees = [];
        _employeesLoading = false;
      });
    }
  }

  Future<void> _loadDrivers() async {
    setState(() {
      _driversLoading = true;
    });
    try {
      final res = await dio.get('/users/drivers/for-request');
      List<dynamic> data = [];
      if (res.data is Map) {
        data = res.data['data'] ?? res.data['drivers'] ?? [];
      } else if (res.data is List) {
        data = res.data as List<dynamic>;
      }
      setState(() {
        _drivers = data;
        _driversLoading = false;
      });
    } catch (e) {
      setState(() {
        _drivers = [];
        _driversLoading = false;
      });
    }
  }

  String _formatCurrency(num value) {
    return NumberFormat('#,###').format(value).replaceAll(',', '.');
  }

  Future<void> _chooseUploadSource() async {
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

      if (source == ImageSource.gallery) {
        final List<XFile> pickedFiles = await _picker.pickMultiImage(
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
        if (pickedFiles.isNotEmpty) {
          final remaining = 5 - _proofPhotos.length;
          final addFiles = pickedFiles.take(remaining);
          for (final f in addFiles) {
            final original = File(f.path);
            final compressed = await MediaCompressionService.compressImage(
              original,
              maxBytes: 2 * 1024 * 1024,
            );
            setState(() {
              _proofPhotos.add(compressed);
            });
          }
        }
      } else {
        final XFile? photo = await _picker.pickImage(
          source: ImageSource.camera,
          maxWidth: 1920,
          maxHeight: 1080,
          imageQuality: 85,
        );
        if (photo != null) {
          final original = File(photo.path);
          final compressed = await MediaCompressionService.compressImage(
            original,
            maxBytes: 2 * 1024 * 1024,
          );
          if (_proofPhotos.length < 5) {
            setState(() {
              _proofPhotos.add(compressed);
            });
          }
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Gagal memilih foto: $e')));
      }
    }
  }

  void _removePhoto(int index) {
    setState(() {
      _proofPhotos.removeAt(index);
    });
  }

  Future<void> _submitTopup() async {
    if (_submitting) return;
    if (!_formKey.currentState!.validate()) return;

    if (_selectedUserId == null || _selectedUserId!.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Pilih penerima terlebih dahulu')),
      );
      return;
    }
    if (_proofPhotos.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Upload minimal 1 bukti transfer')),
      );
      return;
    }

    setState(() {
      _submitting = true;
    });
    try {
      final formData = FormData();

      for (var photo in _proofPhotos) {
        formData.files.add(
          MapEntry(
            'transferProof',
            await MultipartFile.fromFile(
              photo.path,
              filename: photo.path.split('/').last,
            ),
          ),
        );
      }

      // Remove formatting dots before sending
      final amountText = _amountController.text
          .replaceAll('.', '')
          .replaceAll(',', '');

      formData.fields.addAll([
        MapEntry('userId', _selectedUserId!),
        MapEntry('amount', amountText),
        MapEntry('description', _descriptionController.text.trim()),
        MapEntry('transferDate', _transferDate.toIso8601String()),
      ]);

      final res = await dio.post(
        '/finance/wallet/transfer',
        data: formData,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
      );

      if (!mounted) return;
      if (res.statusCode == 200 || res.statusCode == 201) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Top up berhasil')));
        Navigator.of(context).pop(true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Gagal top up: ${res.data['message'] ?? 'Terjadi kesalahan'}',
            ),
          ),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error: ${e.toString()}')));
      }
    } finally {
      if (mounted) {
        setState(() {
          _submitting = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Top Up Wallet'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loadingWallets
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : RefreshIndicator(
              onRefresh: _loadWallets,
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Text(
                          'Pilih Tipe User',
                          style: theme.textTheme.titleSmall,
                        ),
                      ),
                      Builder(
                        builder: (context) {
                          final isSelected = [
                            _userType == 'Employee',
                            _userType == 'Driver',
                          ];
                          return ToggleButtons(
                            isSelected: isSelected,
                            onPressed: (index) {
                              setState(() {
                                _userType = index == 0 ? 'Employee' : 'Driver';
                                _selectedUserId = null;
                                if (_userType == 'Driver' &&
                                    _drivers.isEmpty &&
                                    !_driversLoading) {
                                  _loadDrivers();
                                }
                              });
                            },
                            borderRadius: const BorderRadius.all(
                              Radius.circular(8),
                            ),
                            selectedColor: const Color(0xFF219150),
                            color: Colors.grey[700],
                            fillColor: const Color(0x1A219150),
                            children: const [
                              Padding(
                                padding: EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 8,
                                ),
                                child: Text('Employee'),
                              ),
                              Padding(
                                padding: EdgeInsets.symmetric(
                                  horizontal: 12,
                                  vertical: 8,
                                ),
                                child: Text('Driver'),
                              ),
                            ],
                          );
                        },
                      ),
                      DropdownButtonFormField<String>(
                        initialValue: _selectedUserId,
                        isExpanded: true,
                        items: (_userType == 'Employee' ? _employees : _drivers)
                            .map((w) {
                              final m = Map<String, dynamic>.from(w as Map);
                              final name = (m['name'] ?? '-').toString();
                              final nip = (m['nip'] ?? '').toString();
                              final userId = (m['uuid'] ?? m['id'] ?? '')
                                  .toString();
                              if (userId.isEmpty) return null;
                              final label = nip.isNotEmpty
                                  ? '$nip - $name'
                                  : name;
                              return DropdownMenuItem<String>(
                                value: userId,
                                child: Text(label),
                              );
                            })
                            .whereType<DropdownMenuItem<String>>()
                            .toList(),
                        onChanged:
                            (_userType == 'Employee'
                                ? _employeesLoading
                                : _driversLoading)
                            ? null
                            : (v) => setState(() => _selectedUserId = v),
                        decoration: InputDecoration(
                          labelText: 'Penerima',
                          suffixIcon:
                              (_userType == 'Employee'
                                  ? _employeesLoading
                                  : _driversLoading)
                              ? const Padding(
                                  padding: EdgeInsets.all(8.0),
                                  child: SizedBox(
                                    width: 16,
                                    height: 16,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                    ),
                                  ),
                                )
                              : null,
                        ),
                        validator: (v) =>
                            (v == null || v.isEmpty) ? 'Wajib dipilih' : null,
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _amountController,
                        keyboardType: TextInputType.number,
                        decoration: const InputDecoration(
                          labelText: 'Jumlah (Rp)',
                          hintText: 'Contoh: 10.000',
                        ),
                        validator: (v) {
                          final cleaned = (v ?? '')
                              .replaceAll('.', '')
                              .replaceAll(',', '')
                              .trim();
                          final numVal = num.tryParse(cleaned);
                          if (numVal == null || numVal <= 0) {
                            return 'Masukkan jumlah > 0';
                          }
                          return null;
                        },
                        onChanged: (value) {
                          // Format currency dengan titik sebagai pemisah ribuan
                          final cleaned = value
                              .replaceAll('.', '')
                              .replaceAll(',', '');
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
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _descriptionController,
                        decoration: const InputDecoration(
                          labelText: 'Keterangan',
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        'Tanggal Transfer: ${DateFormat('dd/MM/yyyy').format(_transferDate)}',
                      ),
                      const SizedBox(height: 12),
                      const SizedBox(height: 12),
                      const SizedBox(height: 16),
                      Text('Bukti Transfer', style: theme.textTheme.titleSmall),
                      const SizedBox(height: 8),
                      if (_proofPhotos.isEmpty)
                        OutlinedButton.icon(
                          onPressed: _chooseUploadSource,
                          icon: const Icon(Icons.upload_file),
                          label: const Text('Upload Bukti'),
                        )
                      else ...[
                        Wrap(
                          spacing: 8,
                          runSpacing: 8,
                          children: [
                            ..._proofPhotos.asMap().entries.map(
                              (e) => Stack(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(8),
                                    child: Image.file(
                                      e.value,
                                      width: 90,
                                      height: 90,
                                      fit: BoxFit.cover,
                                    ),
                                  ),
                                  Positioned(
                                    right: 0,
                                    top: 0,
                                    child: InkWell(
                                      onTap: () => _removePhoto(e.key),
                                      child: Container(
                                        padding: const EdgeInsets.all(4),
                                        decoration: BoxDecoration(
                                          color: Colors.black54,
                                          borderRadius: BorderRadius.circular(
                                            8,
                                          ),
                                        ),
                                        child: const Icon(
                                          Icons.close,
                                          size: 16,
                                          color: Colors.white,
                                        ),
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            if (_proofPhotos.length < 5)
                              OutlinedButton.icon(
                                onPressed: _chooseUploadSource,
                                icon: const Icon(Icons.add_photo_alternate),
                                label: const Text('Tambah Bukti'),
                              ),
                          ],
                        ),
                      ],
                      const SizedBox(height: 24),
                      SizedBox(
                        width: double.infinity,
                        child: FilledButton(
                          onPressed: _submitting ? null : _submitTopup,
                          child: _submitting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                  ),
                                )
                              : const Text('Kirim Top Up'),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
      bottomNavigationBar: BottomNavigationBar(
        type: BottomNavigationBarType.fixed,
        currentIndex: _selectedIndex,
        selectedItemColor: const Color(0xFF219150),
        unselectedItemColor: Colors.grey[500],
        onTap: (i) {
          setState(() => _selectedIndex = i);
          if (i == 0) {
            Navigator.of(context)
                .push(
                  MaterialPageRoute(builder: (_) => const FinanceDashboard()),
                )
                .then((_) => setState(() => _selectedIndex = 1));
          } else if (i == 2) {
            Navigator.of(context)
                .push(MaterialPageRoute(builder: (_) => const ProfileScreen()))
                .then((_) => setState(() => _selectedIndex = 1));
          }
        },
        items: const [
          BottomNavigationBarItem(icon: Icon(Icons.home), label: 'Dashboard'),
          BottomNavigationBarItem(
            icon: Icon(Icons.account_balance_wallet),
            label: 'Top Up',
          ),
          BottomNavigationBarItem(icon: Icon(Icons.person), label: 'Profile'),
        ],
      ),
    );
  }
}
