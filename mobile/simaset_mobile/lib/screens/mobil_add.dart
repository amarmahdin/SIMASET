import 'dart:io';

import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import '../services/api.dart';
import 'dart:convert';
import '../services/media_compression_service.dart';

class MobilAddScreen extends StatefulWidget {
  const MobilAddScreen({super.key});

  @override
  State<MobilAddScreen> createState() => _MobilAddScreenState();
}

class _MobilAddScreenState extends State<MobilAddScreen> {
  final _formKey = GlobalKey<FormState>();
  final _namaCtrl = TextEditingController();
  final _tipeCtrl = TextEditingController();
  final _tahunCtrl = TextEditingController();
  final _kapasitasKursiCtrl = TextEditingController();
  final _masaBerlakuStnkCtrl = TextEditingController();
  final _masaBerlakuAsuransiCtrl = TextEditingController();
  final _merkCtrl = TextEditingController();
  final _noPolisiCtrl = TextEditingController();
  final _warnaCtrl = TextEditingController();
  final _deskripsiCtrl = TextEditingController();

  bool _submitting = false;
  File? _imageFile;
  String _status = 'Available';
  final List<Map<String, TextEditingController>> _barangItems = [
    {'nama': TextEditingController(), 'jumlah': TextEditingController()},
  ]; // Mulai dengan 1 field kosong

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
  }

  @override
  void dispose() {
    _namaCtrl.dispose();
    _tipeCtrl.dispose();
    _tahunCtrl.dispose();
    _kapasitasKursiCtrl.dispose();
    _masaBerlakuStnkCtrl.dispose();
    _masaBerlakuAsuransiCtrl.dispose();
    _merkCtrl.dispose();
    _noPolisiCtrl.dispose();
    _warnaCtrl.dispose();
    _deskripsiCtrl.dispose();
    for (var item in _barangItems) {
      item['nama']?.dispose();
      item['jumlah']?.dispose();
    }
    super.dispose();
  }

  Future<void> _pickImage() async {
    final picker = ImagePicker();
    final picked = await picker.pickImage(
      source: ImageSource.gallery,
      imageQuality: 80,
    );
    if (picked != null) {
      setState(() {
        _imageFile = File(picked.path);
      });
    }
  }

  void _addBarang() {
    setState(() {
      _barangItems.add({
        'nama': TextEditingController(),
        'jumlah': TextEditingController(),
      });
    });
  }

  void _removeBarang(int index) {
    setState(() {
      _barangItems[index]['nama']?.dispose();
      _barangItems[index]['jumlah']?.dispose();
      _barangItems.removeAt(index);
      if (_barangItems.isEmpty) {
        _barangItems.add({
          'nama': TextEditingController(),
          'jumlah': TextEditingController(),
        });
      }
    });
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _submitting = true);
    try {
      // Build barang array dengan nama dan jumlah
      final barangList = _barangItems
          .map((item) {
            final nama = item['nama']?.text.trim() ?? '';
            final jumlahStr = item['jumlah']?.text.trim() ?? '';
            if (nama.isNotEmpty) {
              final jumlah = jumlahStr.isNotEmpty
                  ? int.tryParse(jumlahStr) ?? 0
                  : 0;
              return {'nama': nama, 'jumlah': jumlah.toString()};
            }
            return null;
          })
          .where((item) => item != null)
          .toList();

      final map = <String, dynamic>{
        'nama': _namaCtrl.text.trim(),
        'tipe': _tipeCtrl.text.trim(),
        'tahun': _tahunCtrl.text.trim(),
        'kapasitas_kursi': int.tryParse(_kapasitasKursiCtrl.text.trim()) ?? 0,
        'masa_berlaku_stnk': _masaBerlakuStnkCtrl.text.trim(),
        'masa_berlaku_asuransi': _masaBerlakuAsuransiCtrl.text.trim(),
        'merk': _merkCtrl.text.trim(),
        'no_polisi': _noPolisiCtrl.text.trim(),
        'warna': _warnaCtrl.text.trim(),
        'deskripsi': _deskripsiCtrl.text.trim(),
        'status': _status,
        'barang': jsonEncode(barangList),
      };

      if (_imageFile != null) {
        final compressed =
            await MediaCompressionService.compressImage(_imageFile!);
        map['image'] = await MultipartFile.fromFile(
          compressed.path,
          filename: compressed.path.split('/').last,
        );
      }

      final res = await dio.post(
        '/mobils',
        data: FormData.fromMap(map),
        options: Options(
          contentType: 'multipart/form-data',
          validateStatus: (s) => s != null && s < 500,
        ),
      );

      if (!mounted) return;
      if (res.statusCode == 201 || res.statusCode == 200) {
        Navigator.of(context).pop(true);
      } else {
        final msg = res.data is Map && res.data['msg'] != null
            ? res.data['msg']
            : 'Gagal menambahkan mobil';
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error: $e')));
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
        title: const Text('Tambah Mobil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: SafeArea(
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
                    Container(
                      width: 80,
                      height: 80,
                      decoration: BoxDecoration(
                        color: Colors.grey.shade100,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(color: Colors.grey.shade300),
                      ),
                      child: ClipRRect(
                        borderRadius: BorderRadius.circular(12),
                        child: _imageFile != null
                            ? Image.file(_imageFile!, fit: BoxFit.contain)
                            : const Icon(
                                Icons.directions_car,
                                color: Color(0xFF219150),
                                size: 40,
                              ),
                      ),
                    ),
                    const SizedBox(width: 12),
                    TextButton.icon(
                      onPressed: _pickImage,
                      icon: const Icon(Icons.photo_library_outlined),
                      label: const Text('Pilih Foto'),
                    ),
                  ],
                ),
                const SizedBox(height: 12),

                _TextInput(label: 'Nama Mobil', controller: _namaCtrl),
                _TextInput(label: 'Merk', controller: _merkCtrl),
                _TextInput(label: 'Tipe', controller: _tipeCtrl),
                _TextInput(label: 'Nomor Polisi', controller: _noPolisiCtrl),
                _TextInput(
                  label: 'Tahun',
                  controller: _tahunCtrl,
                  keyboardType: TextInputType.number,
                ),
                _TextInput(label: 'Warna', controller: _warnaCtrl),
                _TextInput(
                  label: 'Kapasitas Kursi',
                  controller: _kapasitasKursiCtrl,
                  keyboardType: TextInputType.number,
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
                      value: 'Available',
                      child: Text('Available'),
                    ),
                    DropdownMenuItem(value: 'In Use', child: Text('In Use')),
                    DropdownMenuItem(
                      value: 'Maintenance',
                      child: Text('Maintenance'),
                    ),
                  ],
                  onChanged: (v) => setState(() => _status = v ?? 'Available'),
                ),
                const SizedBox(height: 12), // Spacing tambahan agar tidak mepet

                _DateInput(
                  label: 'Masa Berlaku STNK',
                  controller: _masaBerlakuStnkCtrl,
                ),
                _DateInput(
                  label: 'Masa Berlaku Asuransi',
                  controller: _masaBerlakuAsuransiCtrl,
                ),
                _TextInput(
                  label: 'Deskripsi',
                  controller: _deskripsiCtrl,
                  maxLines: 3,
                  requiredField: false,
                ),

                // Barang
                const SizedBox(height: 12),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Barang',
                      style: theme.textTheme.bodyMedium?.copyWith(
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    TextButton.icon(
                      onPressed: _addBarang,
                      icon: const Icon(Icons.add, size: 18),
                      label: const Text('Tambah'),
                    ),
                  ],
                ),
                ..._barangItems.asMap().entries.map((entry) {
                  final index = entry.key;
                  final namaCtrl = entry.value['nama']!;
                  final jumlahCtrl = entry.value['jumlah']!;
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 8),
                    child: Row(
                      children: [
                        Expanded(
                          flex: 3,
                          child: TextFormField(
                            controller: namaCtrl,
                            decoration: InputDecoration(
                              labelText: 'Nama Barang ${index + 1}',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              prefixIcon: const Icon(
                                Icons.inventory_2_outlined,
                              ),
                            ),
                            validator: (v) {
                              final nama = v?.trim() ?? '';
                              final jumlah = jumlahCtrl.text.trim();
                              // Jika jumlah diisi, nama wajib diisi
                              if (jumlah.isNotEmpty && nama.isEmpty) {
                                return 'Nama barang wajib diisi';
                              }
                              return null;
                            },
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          flex: 2,
                          child: TextFormField(
                            controller: jumlahCtrl,
                            keyboardType: TextInputType.number,
                            decoration: InputDecoration(
                              labelText: 'Jumlah',
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                              prefixIcon: const Icon(Icons.numbers),
                            ),
                            validator: (v) {
                              if (namaCtrl.text.trim().isNotEmpty &&
                                  (v == null || v.trim().isEmpty)) {
                                return 'Jumlah wajib diisi';
                              }
                              if (v != null && v.trim().isNotEmpty) {
                                final num = int.tryParse(v.trim());
                                if (num == null || num < 0) {
                                  return 'Jumlah harus angka';
                                }
                              }
                              return null;
                            },
                          ),
                        ),
                        if (_barangItems.length > 1)
                          IconButton(
                            icon: const Icon(
                              Icons.delete_outline,
                              color: Colors.red,
                            ),
                            onPressed: () => _removeBarang(index),
                          ),
                      ],
                    ),
                  );
                }),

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
                    label: const Text('Simpan'),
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
  final bool requiredField;

  const _TextInput({
    required this.label,
    required this.controller,
    this.keyboardType,
    this.maxLines = 1,
    this.requiredField = true,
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
          if (requiredField && (v == null || v.trim().isEmpty)) {
            return '$label wajib diisi';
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

class _DateInput extends StatelessWidget {
  final String label;
  final TextEditingController controller;

  const _DateInput({required this.label, required this.controller});

  Future<void> _selectDate(BuildContext context) async {
    DateTime? picked = await showDatePicker(
      context: context,
      initialDate: DateTime.tryParse(controller.text) ?? DateTime.now(),
      firstDate: DateTime(2000),
      lastDate: DateTime(2101),
    );
    if (picked != null) {
      controller.text = picked.toIso8601String().split(
        'T',
      )[0]; // Format YYYY-MM-DD
    }
  }

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: TextFormField(
        controller: controller,
        readOnly: true,
        onTap: () => _selectDate(context),
        decoration: InputDecoration(
          labelText: label,
          border: OutlineInputBorder(borderRadius: BorderRadius.circular(12)),
          prefixIcon: const Icon(Icons.calendar_today_outlined),
        ),
        validator: (v) =>
            (v == null || v.trim().isEmpty) ? '$label wajib diisi' : null,
      ),
    );
  }
}
