import 'dart:io';
import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
// Removed redundant Platform import; 'dart:io' already provides Platform
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import '../services/api.dart';
import 'dart:convert';
import '../services/media_compression_service.dart';

class MobilEditScreen extends StatefulWidget {
  final String mobilId;
  const MobilEditScreen({super.key, required this.mobilId});

  @override
  State<MobilEditScreen> createState() => _MobilEditScreenState();
}

class _MobilEditScreenState extends State<MobilEditScreen> {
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

  bool _loading = true;
  bool _submitting = false;
  File? _imageFile;
  String _currentImageUrl = '';
  String _status = 'Available';
  final List<Map<String, TextEditingController>> _barangItems =
      []; // [{nama: Controller, jumlah: Controller}]

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadMobil();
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

  Future<void> _loadMobil() async {
    try {
      final res = await dio.get('/mobils/${widget.mobilId}');
      final mobil = res.data as Map<String, dynamic>;

      _namaCtrl.text = (mobil['nama'] ?? '').toString();
      _tipeCtrl.text = (mobil['tipe'] ?? '').toString();
      _tahunCtrl.text = (mobil['tahun'] ?? '').toString();
      _kapasitasKursiCtrl.text = (mobil['kapasitas_kursi'] ?? '').toString();
      _masaBerlakuStnkCtrl.text = (mobil['masa_berlaku_stnk'] ?? '').toString();
      _masaBerlakuAsuransiCtrl.text = (mobil['masa_berlaku_asuransi'] ?? '')
          .toString();
      _merkCtrl.text = (mobil['merk'] ?? '').toString();
      _noPolisiCtrl.text = (mobil['no_polisi'] ?? '').toString();
      _warnaCtrl.text = (mobil['warna'] ?? '').toString();
      _deskripsiCtrl.text = (mobil['deskripsi'] ?? '').toString();

      final statusRaw = mobil['status'] ?? 'Available';
      _status = statusRaw.toString();
      if (_status != 'Available' &&
          _status != 'In Use' &&
          _status != 'Maintenance') {
        _status = 'Available';
      }

      _currentImageUrl = (mobil['url'] ?? '') as String;

      // Handle barang - pastikan selalu ada minimal 1 field
      _barangItems.clear();
      final barangRaw = mobil['barang'];
      List<dynamic> barangList = [];

      if (barangRaw != null) {
        if (barangRaw is List) {
          barangList = barangRaw;
        } else if (barangRaw is String) {
          try {
            if (barangRaw.isNotEmpty &&
                barangRaw != 'null' &&
                barangRaw.trim().isNotEmpty) {
              if (barangRaw.startsWith('[') || barangRaw.startsWith('{')) {
                final decoded = jsonDecode(barangRaw);
                if (decoded is List) {
                  barangList = decoded;
                } else if (decoded is Map) {
                  barangList = [decoded];
                }
              }
            }
          } catch (e) {
            // Jika parsing gagal, treat as empty
            barangList = [];
          }
        }
      }

      // Load barang ke controllers dengan nama dan jumlah
      if (barangList.isNotEmpty) {
        for (var item in barangList) {
          final namaCtrl = TextEditingController();
          final jumlahCtrl = TextEditingController();

          if (item is Map) {
            namaCtrl.text = (item['nama'] ?? item['name'] ?? '').toString();
            jumlahCtrl.text =
                (item['jumlah'] ?? item['quantity'] ?? item['qty'] ?? '')
                    .toString();
          } else if (item != null) {
            // Jika format lama (string saja), gunakan sebagai nama
            namaCtrl.text = item.toString();
            jumlahCtrl.text = '';
          }

          if (namaCtrl.text.isNotEmpty || jumlahCtrl.text.isNotEmpty) {
            _barangItems.add({'nama': namaCtrl, 'jumlah': jumlahCtrl});
          } else {
            namaCtrl.dispose();
            jumlahCtrl.dispose();
          }
        }
      }

      // Pastikan selalu ada minimal 1 field barang kosong
      if (_barangItems.isEmpty) {
        _barangItems.add({
          'nama': TextEditingController(),
          'jumlah': TextEditingController(),
        });
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal memuat data mobil')),
        );
        Navigator.of(context).pop();
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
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
        _currentImageUrl = '';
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
              return {
                'nama': nama,
                'jumlah': jumlah
                    .toString(), // Kirim sebagai string untuk konsistensi
              };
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

      final res = await dio.patch(
        '/mobils/${widget.mobilId}',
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
            : 'Gagal memperbarui mobil';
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
        title: const Text('Edit Mobil'),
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
                                  : (_currentImageUrl.isNotEmpty
                                        ? Image.network(
                                            !kIsWeb &&
                                                    Platform.isAndroid &&
                                                    _currentImageUrl.startsWith(
                                                      'http://localhost:',
                                                    )
                                                ? _currentImageUrl.replaceFirst(
                                                    'http://localhost:',
                                                    'http://10.0.2.2:',
                                                  )
                                                : _currentImageUrl,
                                            fit: BoxFit.contain,
                                            errorBuilder:
                                                (context, error, stackTrace) {
                                                  return const Icon(
                                                    Icons.directions_car,
                                                    color: Color(0xFF219150),
                                                    size: 40,
                                                  );
                                                },
                                          )
                                        : const Icon(
                                            Icons.directions_car,
                                            color: Color(0xFF219150),
                                            size: 40,
                                          )),
                            ),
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

                      _TextInput(label: 'Nama', controller: _namaCtrl),
                      _TextInput(label: 'Tipe', controller: _tipeCtrl),
                      _TextInput(
                        label: 'Tahun',
                        controller: _tahunCtrl,
                        keyboardType: TextInputType.number,
                      ),
                      _TextInput(
                        label: 'Kapasitas Kursi',
                        controller: _kapasitasKursiCtrl,
                        keyboardType: TextInputType.number,
                      ),
                      _TextInput(label: 'Merk', controller: _merkCtrl),
                      _TextInput(
                        label: 'Nomor Polisi',
                        controller: _noPolisiCtrl,
                      ),
                      _TextInput(label: 'Warna', controller: _warnaCtrl),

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
                          DropdownMenuItem(
                            value: 'In Use',
                            child: Text('In Use'),
                          ),
                          DropdownMenuItem(
                            value: 'Maintenance',
                            child: Text('Maintenance'),
                          ),
                        ],
                        onChanged: (v) =>
                            setState(() => _status = v ?? 'Available'),
                      ),
                      const SizedBox(
                        height: 12,
                      ), // Spacing tambahan agar tidak mepet

                      _TextInput(
                        label: 'Masa Berlaku STNK (YYYY-MM-DD)',
                        controller: _masaBerlakuStnkCtrl,
                      ),
                      _TextInput(
                        label: 'Masa Berlaku Asuransi (YYYY-MM-DD)',
                        controller: _masaBerlakuAsuransiCtrl,
                      ),
                      _TextInput(
                        label: 'Deskripsi',
                        controller: _deskripsiCtrl,
                        maxLines: 3,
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
