import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'dart:convert';
import '../services/api.dart';

class SettingKopSuratScreen extends StatefulWidget {
  const SettingKopSuratScreen({super.key});

  @override
  State<SettingKopSuratScreen> createState() => _SettingKopSuratScreenState();
}

class _SettingKopSuratScreenState extends State<SettingKopSuratScreen> {
  bool _loading = true;
  bool _saving = false;
  String? _error;
  String? _success;
  String? _validationError;

  Map<String, dynamic> _settings = {
    'company_name': '',
    'address': '',
    'phone': '',
    'email': '',
    'website': '',
    'logo_url': '',
  };

  final _formKey = GlobalKey<FormState>();
  final _companyNameController = TextEditingController();
  final _addressController = TextEditingController();
  final _phoneController = TextEditingController();
  final _emailController = TextEditingController();
  final _websiteController = TextEditingController();

  String? _logoBase64;

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadSettings();
  }

  @override
  void dispose() {
    _companyNameController.dispose();
    _addressController.dispose();
    _phoneController.dispose();
    _emailController.dispose();
    _websiteController.dispose();
    super.dispose();
  }

  Future<void> _loadSettings() async {
    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final response = await dio.get('/letterhead-settings');
      if (!mounted) return;

      if (response.statusCode == 200 && response.data != null) {
        final result = response.data;
        if (result is Map && result['success'] == true && result['data'] != null) {
          final data = result['data'] as Map<String, dynamic>;
          setState(() {
            _settings = {
              'company_name': data['company_name'] ?? '',
              'address': data['address'] ?? '',
              'phone': data['phone'] ?? '',
              'email': data['email'] ?? '',
              'website': data['website'] ?? '',
              'logo_url': data['logo_url'] ?? '',
            };

            // Update controllers
            _companyNameController.text = _settings['company_name'] ?? '';
            _addressController.text = _settings['address'] ?? '';
            _phoneController.text = _settings['phone'] ?? '';
            _emailController.text = _settings['email'] ?? '';
            _websiteController.text = _settings['website'] ?? '';
          });
        }
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal memuat pengaturan kop surat: ${e.toString()}';
      });
      debugPrint('❌ Error loading letterhead settings: $e');
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _pickLogo() async {
    try {
      final ImagePicker picker = ImagePicker();
      final XFile? image = await picker.pickImage(
        source: ImageSource.gallery,
        maxWidth: 1024,
        maxHeight: 1024,
        imageQuality: 85,
      );

      if (image == null) return;

      // Validate file size (max 2MB)
      final fileSize = await image.length();
      if (fileSize > 2 * 1024 * 1024) {
        if (!mounted) return;
        setState(() {
          _validationError = 'Ukuran file maksimal 2MB';
        });
        return;
      }

      // Convert to base64
      final bytes = await image.readAsBytes();
      final base64String = base64Encode(bytes);
      final dataUri = 'data:image/${image.path.split('.').last};base64,$base64String';

      setState(() {
        _logoBase64 = dataUri;
        _validationError = null;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _validationError = 'Gagal memilih gambar: ${e.toString()}';
      });
      debugPrint('❌ Error picking logo: $e');
    }
  }

  Future<void> _removeLogo() async {
    setState(() {
      _logoBase64 = null;
    });
  }

  Future<void> _saveSettings() async {
    // Validate form
    if (!_formKey.currentState!.validate()) {
      return;
    }

    // Check required fields
    if (_companyNameController.text.trim().isEmpty ||
        _addressController.text.trim().isEmpty ||
        _phoneController.text.trim().isEmpty ||
        _emailController.text.trim().isEmpty ||
        _websiteController.text.trim().isEmpty) {
      setState(() {
        _validationError = 'Semua field wajib diisi';
      });
      return;
    }

    // Show confirmation dialog
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Simpan Pengaturan'),
        content: const Text('Apakah Anda yakin ingin menyimpan perubahan pada pengaturan kop surat?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Batal'),
          ),
          TextButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: TextButton.styleFrom(foregroundColor: const Color(0xFF219150)),
            child: const Text('Simpan'),
          ),
        ],
      ),
    );

    if (confirmed != true) return;

    setState(() {
      _saving = true;
      _error = null;
      _success = null;
      _validationError = null;
    });

    try {
      final logoUrl = _logoBase64 ?? _settings['logo_url'] ?? '';

      final response = await dio.put(
        '/letterhead-settings',
        data: {
          'company_name': _companyNameController.text.trim(),
          'address': _addressController.text.trim(),
          'phone': _phoneController.text.trim(),
          'email': _emailController.text.trim(),
          'website': _websiteController.text.trim(),
          'logo_url': logoUrl,
        },
      );

      if (!mounted) return;

      if (response.statusCode == 200) {
        final result = response.data;
        setState(() {
          _success = result['msg'] ?? 'Pengaturan kop surat berhasil diperbarui';
        });

        // Reload settings
        await _loadSettings();

        // Clear success message after 3 seconds
        Future.delayed(const Duration(seconds: 3), () {
          if (mounted) {
            setState(() => _success = null);
          }
        });
      } else {
        throw Exception('Failed to update settings');
      }
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = 'Gagal menyimpan pengaturan: ${e.toString()}';
      });
      debugPrint('❌ Error saving letterhead settings: $e');
    } finally {
      if (mounted) {
        setState(() => _saving = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Setting Kop Surat'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(
                valueColor: AlwaysStoppedAnimation<Color>(Color(0xFF219150)),
              ),
            )
          : SafeArea(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Logo
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 32,
                            backgroundColor: const Color(0xFF219150).withValues(alpha: 0.15),
                            backgroundImage: _logoBase64 != null
                                ? MemoryImage(base64Decode(_logoBase64!.split(',')[1]))
                                : _settings['logo_url'] != null &&
                                        _settings['logo_url'].toString().isNotEmpty &&
                                        !_settings['logo_url'].toString().startsWith('data:')
                                    ? NetworkImage(_settings['logo_url'].toString())
                                    : null,
                            onBackgroundImageError: (_, __) {
                              // Handle image loading error
                            },
                            child: _logoBase64 == null &&
                                    (_settings['logo_url'] == null ||
                                        _settings['logo_url'].toString().isEmpty ||
                                        _settings['logo_url'].toString().startsWith('data:'))
                                ? const Icon(
                                    Icons.image,
                                    color: Color(0xFF219150),
                                    size: 28,
                                  )
                                : null,
                          ),
                          const SizedBox(width: 12),
                          TextButton.icon(
                            onPressed: _pickLogo,
                            icon: const Icon(Icons.photo_library_outlined),
                            label: const Text('Pilih Logo'),
                          ),
                          if (_logoBase64 != null ||
                              (_settings['logo_url'] != null &&
                                  _settings['logo_url'].toString().isNotEmpty &&
                                  !_settings['logo_url'].toString().startsWith('data:')))
                            TextButton.icon(
                              onPressed: _removeLogo,
                              icon: const Icon(Icons.delete_outline, color: Colors.red),
                              label: const Text('Hapus', style: TextStyle(color: Colors.red)),
                            ),
                        ],
                      ),
                      const SizedBox(height: 12),

                      // Validation Error
                      if (_validationError != null)
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: Colors.red[100],
                            border: Border.all(color: Colors.red[400]!),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            _validationError!,
                            style: TextStyle(color: Colors.red[700]),
                          ),
                        ),

                      // Success Message
                      if (_success != null)
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: Colors.green[100],
                            border: Border.all(color: Colors.green[400]!),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            _success!,
                            style: TextStyle(color: Colors.green[700]),
                          ),
                        ),

                      // Error Message
                      if (_error != null)
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.all(12),
                          margin: const EdgeInsets.only(bottom: 12),
                          decoration: BoxDecoration(
                            color: Colors.red[100],
                            border: Border.all(color: Colors.red[400]!),
                            borderRadius: BorderRadius.circular(4),
                          ),
                          child: Text(
                            'Error: $_error',
                            style: TextStyle(color: Colors.red[700]),
                          ),
                        ),

                      // Company Name
                      _TextInput(
                        label: 'Nama Perusahaan',
                        controller: _companyNameController,
                      ),
                      
                      // Address
                      _TextInput(
                        label: 'Alamat',
                        controller: _addressController,
                        maxLines: 3,
                      ),

                      // Phone
                      _TextInput(
                        label: 'Nomor Telepon',
                        controller: _phoneController,
                        keyboardType: TextInputType.phone,
                      ),

                      // Email
                      _TextInput(
                        label: 'Email',
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                      ),

                      // Website
                      _TextInput(
                        label: 'Website',
                        controller: _websiteController,
                      ),

                      const SizedBox(height: 16),
                      
                      // Save Button
                      SizedBox(
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: _saving ? null : _saveSettings,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF219150),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: _saving
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.save_outlined),
                          label: const Text('Simpan Pengaturan'),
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

class _TextInput extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final TextInputType? keyboardType;
  final int maxLines;

  const _TextInput({
    required this.label,
    required this.controller,
    this.keyboardType,
    this.maxLines = 1,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        keyboardType: keyboardType,
        maxLines: maxLines,
        validator: (v) {
          if (v == null || v.trim().isEmpty) return '$label wajib diisi';
          if (label.toLowerCase().contains('email') && !v.contains('@')) {
            return 'Email tidak valid';
          }
          return null;
        },
        decoration: InputDecoration(
          labelText: label,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
    );
  }
}
