import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import '../services/api.dart';
import '../services/media_compression_service.dart';

class UserEditScreen extends StatefulWidget {
  final String userId;
  const UserEditScreen({super.key, required this.userId});

  @override
  State<UserEditScreen> createState() => _UserEditScreenState();
}

class _UserEditScreenState extends State<UserEditScreen> {
  final _formKey = GlobalKey<FormState>();
  final _nipCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _addressCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _confirmCtrl = TextEditingController();

  bool _loading = true;
  bool _submitting = false;
  bool _obscurePass = true;
  bool _obscureConfirm = true;
  File? _imageFile;
  String _currentImageUrl = '';

  List<dynamic> _roles = [];
  String? _selectedRoleName;
  String _status = 'active';

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadAll();
  }

  Future<void> _loadAll() async {
    try {
      final resUser = await dio.get('/users/${widget.userId}');
      final u = resUser.data as Map<String, dynamic>;
      _nipCtrl.text = (u['nip'] ?? '').toString();
      _nameCtrl.text = (u['name'] ?? '').toString();
      _emailCtrl.text = (u['email'] ?? '').toString();
      _phoneCtrl.text = (u['no_hp'] ?? '').toString();
      _addressCtrl.text = (u['alamat'] ?? '').toString();
      _status = (u['status'] ?? 'active').toString().toLowerCase();
      _selectedRoleName = (u['Role']?['name'] ?? u['role'] ?? '') as String?;
      _currentImageUrl = (u['url'] ?? '') as String;
    } catch (_) {}

    try {
      final resRoles = await dio.get('/roles');
      List<dynamic> rolesData = (resRoles.data as List?) ?? [];
      rolesData = rolesData.where((r) {
        final name = (r as Map<String, dynamic>)['name']?.toString() ?? '';
        return name != 'Superadmin';
      }).toList();
      const order = [
        'Administrator',
        'Human Resource Development',
        'Finance',
        'Cars Coordinator',
        'Driver',
        'Employee',
      ];
      rolesData.sort((a, b) {
        final an = (a as Map<String, dynamic>)['name']?.toString() ?? '';
        final bn = (b as Map<String, dynamic>)['name']?.toString() ?? '';
        final ai = order.indexOf(an);
        final bi = order.indexOf(bn);
        return (ai == -1 ? 999 : ai).compareTo(bi == -1 ? 999 : bi);
      });
      _roles = rolesData;
      // Pastikan nilai dropdown valid
      if (_selectedRoleName != null &&
          !rolesData.any(
            (r) => (r as Map<String, dynamic>)['name'] == _selectedRoleName,
          )) {
        _selectedRoleName = null;
      }
    } catch (_) {}

    if (mounted) setState(() => _loading = false);
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 80,
    );
    if (picked != null) {
      final original = File(picked.path);
      final compressed = await MediaCompressionService.compressImage(original);
      setState(() => _imageFile = compressed);
    }
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;
    final pass = _passwordCtrl.text.trim();
    final conf = _confirmCtrl.text.trim();
    if (pass.isNotEmpty && pass != conf) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Konfirmasi kata sandi tidak sama')),
      );
      return;
    }
    setState(() => _submitting = true);
    try {
      final map = <String, dynamic>{
        'nip': _nipCtrl.text.trim(),
        'name': _nameCtrl.text.trim(),
        'email': _emailCtrl.text.trim(),
        'no_hp': _phoneCtrl.text.trim(),
        'alamat': _addressCtrl.text.trim(),
        'status': _status,
        'role': _selectedRoleName,
      };
      if (pass.isNotEmpty) {
        map['password'] = pass;
        map['confirmPassword'] = conf;
      }
      if (_imageFile != null) {
        map['image'] = await MultipartFile.fromFile(
          _imageFile!.path,
          filename: _imageFile!.path.split('/').last,
        );
      }

      final res = await dio.patch(
        '/users/${widget.userId}',
        data: FormData.fromMap(map),
        options: Options(
          contentType: 'multipart/form-data',
          validateStatus: (s) => s != null && s < 500,
        ),
      );
      if (!mounted) return;
      if (res.statusCode == 200) {
        Navigator.of(context).pop(true);
      } else {
        final msg = res.data is Map && res.data['msg'] != null
            ? res.data['msg']
            : 'Gagal memperbarui user';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(const SnackBar(content: Text('Gagal konek ke server')));
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Edit Pengguna'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : SafeArea(
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      // Foto
                      Row(
                        children: [
                          CircleAvatar(
                            radius: 32,
                            backgroundColor: const Color(
                              0xFF219150,
                            ).withValues(alpha: 0.15),
                            backgroundImage: _imageFile != null
                                ? FileImage(_imageFile!)
                                : (_currentImageUrl.isNotEmpty
                                      ? NetworkImage(
                                              !kIsWeb &&
                                                      Platform.isAndroid &&
                                                      _currentImageUrl
                                                          .startsWith(
                                                            'http://localhost:',
                                                          )
                                                  ? _currentImageUrl
                                                        .replaceFirst(
                                                          'http://localhost:',
                                                          'http://10.0.2.2:',
                                                        )
                                                  : _currentImageUrl,
                                            )
                                            as ImageProvider
                                      : null),
                            child:
                                (_imageFile == null && _currentImageUrl.isEmpty)
                                ? const Icon(
                                    Icons.person,
                                    color: Color(0xFF219150),
                                    size: 28,
                                  )
                                : null,
                          ),
                          const SizedBox(width: 12),
                          TextButton.icon(
                            onPressed: _pickImage,
                            icon: const Icon(Icons.photo_library_outlined),
                            label: const Text('Ubah Foto'),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),

                      _TextInput(
                        label: 'NIK',
                        controller: _nipCtrl,
                        keyboardType: TextInputType.number,
                      ),
                      _TextInput(label: 'Nama', controller: _nameCtrl),
                      _TextInput(
                        label: 'Email',
                        controller: _emailCtrl,
                        keyboardType: TextInputType.emailAddress,
                      ),
                      _TextInput(
                        label: 'No HP',
                        controller: _phoneCtrl,
                        keyboardType: TextInputType.phone,
                      ),
                      _TextInput(
                        label: 'Alamat',
                        controller: _addressCtrl,
                        maxLines: 2,
                      ),

                      // Jabatan
                      const SizedBox(height: 12),
                      Text(
                        'Pilih Jabatan',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 6),
                      DropdownButtonFormField<String>(
                        initialValue: _selectedRoleName,
                        items: _roles.map((r) {
                          final m = r as Map<String, dynamic>;
                          return DropdownMenuItem<String>(
                            value: (m['name'] ?? '-') as String,
                            child: Text((m['name'] ?? '-') as String),
                          );
                        }).toList(),
                        onChanged: (v) => setState(() => _selectedRoleName = v),
                        validator: (v) => v == null || v.isEmpty
                            ? 'Jabatan wajib dipilih'
                            : null,
                      ),

                      // Status
                      const SizedBox(height: 12),
                      Text(
                        'Status',
                        style: theme.textTheme.bodyMedium?.copyWith(
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      const SizedBox(height: 6),
                      DropdownButtonFormField<String>(
                        initialValue: _status,
                        items: const [
                          DropdownMenuItem(
                            value: 'active',
                            child: Text('Active'),
                          ),
                          DropdownMenuItem(
                            value: 'inactive',
                            child: Text('Inactive'),
                          ),
                        ],
                        onChanged: (v) =>
                            setState(() => _status = v ?? 'active'),
                      ),

                      // Password (opsional)
                      const SizedBox(height: 12),
                      _PasswordInput(
                        label: 'Kata sandi (opsional)',
                        controller: _passwordCtrl,
                        obscure: _obscurePass,
                        onToggle: () =>
                            setState(() => _obscurePass = !_obscurePass),
                        minLength: 5,
                        requiredField: false,
                      ),
                      _PasswordInput(
                        label: 'Konfirmasi Kata Sandi (opsional)',
                        controller: _confirmCtrl,
                        obscure: _obscureConfirm,
                        onToggle: () =>
                            setState(() => _obscureConfirm = !_obscureConfirm),
                        minLength: 5,
                        requiredField: false,
                      ),

                      const SizedBox(height: 16),
                      SizedBox(
                        height: 48,
                        child: ElevatedButton.icon(
                          onPressed: _submitting ? null : _submit,
                          style: ElevatedButton.styleFrom(
                            backgroundColor: const Color(0xFF219150),
                            foregroundColor: Colors.white,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                          icon: _submitting
                              ? const SizedBox(
                                  width: 18,
                                  height: 18,
                                  child: CircularProgressIndicator(
                                    strokeWidth: 2,
                                    color: Colors.white,
                                  ),
                                )
                              : const Icon(Icons.save_outlined),
                          label: const Text('Simpan Perubahan'),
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
        obscureText: false,
        keyboardType: keyboardType,
        maxLines: maxLines,
        validator: (v) =>
            (v == null || v.trim().isEmpty) ? '$label wajib diisi' : null,
        decoration: InputDecoration(
          labelText: label,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
        ),
      ),
    );
  }
}

class _PasswordInput extends StatelessWidget {
  final String label;
  final TextEditingController controller;
  final bool obscure;
  final VoidCallback onToggle;
  final int minLength;
  final bool requiredField;

  const _PasswordInput({
    required this.label,
    required this.controller,
    required this.obscure,
    required this.onToggle,
    this.minLength = 6,
    this.requiredField = true,
  });

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        obscureText: obscure,
        validator: (v) {
          final text = v?.trim() ?? '';
          if (!requiredField && text.isEmpty) return null;
          if (text.isEmpty) return '$label wajib diisi';
          if (text.length < minLength) return 'Minimal $minLength karakter';
          return null;
        },
        decoration: InputDecoration(
          labelText: label,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          suffixIcon: IconButton(
            icon: Icon(obscure ? Icons.visibility : Icons.visibility_off),
            onPressed: onToggle,
          ),
        ),
      ),
    );
  }
}
