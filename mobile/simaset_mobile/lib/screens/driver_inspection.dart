import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'dart:io';
import 'dart:convert';
import '../services/api.dart';
import '../services/media_compression_service.dart';

class DriverInspectionScreen extends StatefulWidget {
  final String tripId;

  const DriverInspectionScreen({super.key, required this.tripId});

  @override
  State<DriverInspectionScreen> createState() => _DriverInspectionScreenState();
}

class _DriverInspectionScreenState extends State<DriverInspectionScreen> {
  final _formKey = GlobalKey<FormState>();
  final ImagePicker _picker = ImagePicker();

  final List<File> _photos = [];
  final List<File> _videos = [];
  final Map<String, bool> _checkedItems = {};
  List<Map<String, dynamic>> _mobilBarang = [];
  final Map<String, String> _barangQuantities = {};
  final Map<String, String> _barangNotes = {};
  final TextEditingController _notesController = TextEditingController();

  bool _loading = false;
  bool _fetchingData = true;
  Map<String, dynamic>? _tripData;
  String? _userId;
  bool _videoCompressing = false;
  double _videoCompressPercent = 0.0;
  int _uploadProgress = 0; // Progress untuk upload file ke server

  List<Map<String, dynamic>> _normalizeMobilBarang(dynamic raw) {
    try {
      if (raw is String) {
        final decoded = jsonDecode(raw);
        if (decoded is List) {
          return decoded.map<Map<String, dynamic>>((e) {
            if (e is Map) {
              return {
                'nama': e['nama']?.toString() ?? '-',
                'jumlah': e['jumlah']?.toString() ?? '',
              };
            }
            return {'nama': e.toString(), 'jumlah': ''};
          }).toList();
        }
      } else if (raw is List) {
        return raw.map<Map<String, dynamic>>((e) {
          if (e is Map) {
            return {
              'nama': e['nama']?.toString() ?? '-',
              'jumlah': e['jumlah']?.toString() ?? '',
            };
          }
          return {'nama': e.toString(), 'jumlah': ''};
        }).toList();
      }
    } catch (_) {}
    return [];
  }

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadTripData();
    _loadUserData();
  }

  @override
  void dispose() {
    _notesController.dispose();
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
    setState(() => _fetchingData = true);
    try {
      final res = await dio.get('/permintaan/${widget.tripId}');
      if (!mounted) return;

      setState(() {
        _tripData = res.data as Map<String, dynamic>?;

        // Parse mobil barang
        if (_tripData?['mobil']?['barang'] != null) {
          try {
            final barang = _tripData!['mobil']['barang'];
            _mobilBarang = _normalizeMobilBarang(barang);

            // Initialize checked items
            for (int i = 0; i < _mobilBarang.length; i++) {
              final idx = i.toString();
              _checkedItems[idx] = false;
              _barangQuantities[idx] =
                  _mobilBarang[i]['jumlah']?.toString() ?? '';
              _barangNotes[idx] = '';
            }
          } catch (e) {
            debugPrint('Error parsing barang: $e');
            _mobilBarang = [];
          }
        }
      });
    } catch (e) {
      debugPrint('Error loading trip data: $e');
    } finally {
      if (mounted) setState(() => _fetchingData = false);
    }
  }

  Future<void> _showPhotoSourceDialog() async {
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
      await _pickPhotos(source);
    }
  }

  Future<void> _pickPhotos(ImageSource source) async {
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
            _photos.addAll(compressed);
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

  Future<void> _showVideoSourceDialog() async {
    final source = await showModalBottomSheet<ImageSource>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(
                Icons.video_library,
                color: Color(0xFF219150),
              ),
              title: const Text('Pilih dari Galeri'),
              onTap: () => Navigator.of(context).pop(ImageSource.gallery),
            ),
            ListTile(
              leading: const Icon(Icons.videocam, color: Color(0xFF219150)),
              title: const Text('Ambil dari Kamera'),
              onTap: () => Navigator.of(context).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );

    if (source != null) {
      await _pickVideos(source);
    }
  }

  Future<void> _pickVideos(ImageSource source) async {
    try {
      final XFile? video = await _picker.pickVideo(
        source: source,
        maxDuration: const Duration(minutes: 5),
      );

      if (video != null) {
        final original = File(video.path);
        setState(() {
          _videoCompressing = true;
          _videoCompressPercent = 0.0;
        });
        final sub = MediaCompressionService.videoProgressStream().listen((p) {
          if (mounted) {
            setState(() {
              _videoCompressPercent = p;
            });
          }
        });
        final compressed = await MediaCompressionService.compressVideo(
          original,
        );
        await sub.cancel();
        if (mounted) {
          setState(() {
            _videos.add(compressed);
            _videoCompressing = false;
            _videoCompressPercent = 0.0;
          });
        }
      }
    } catch (e) {
      debugPrint('Error picking video: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error memilih video: $e')));
      }
    }
  }

  void _removePhoto(int index) {
    setState(() {
      _photos.removeAt(index);
    });
  }

  void _removeVideo(int index) {
    setState(() {
      _videos.removeAt(index);
    });
  }

  Future<void> _submitInspection() async {
    if (!_formKey.currentState!.validate()) return;
    if (_userId == null) {
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('User ID tidak ditemukan')));
      return;
    }

    setState(() {
      _loading = true;
      _uploadProgress = 0;
    });

    try {
      final formData = FormData();

      // Add photos
      for (var photo in _photos) {
        formData.files.add(
          MapEntry(
            'photos',
            await MultipartFile.fromFile(
              photo.path,
              filename: photo.path.split('/').last,
            ),
          ),
        );
      }

      // Add videos
      for (var video in _videos) {
        formData.files.add(
          MapEntry(
            'videos',
            await MultipartFile.fromFile(
              video.path,
              filename: video.path.split('/').last,
            ),
          ),
        );
      }

      // Build barang quantities (only for unchecked items) and history payload
      final Map<String, String> quantitiesToSend = {};
      final List<Map<String, dynamic>> barangDataWithHistory = [];
      for (var i = 0; i < _mobilBarang.length; i++) {
        final idx = i.toString();
        final item = _mobilBarang[i];
        final isChecked = _checkedItems[idx] == true;
        final originalJumlah = item['jumlah']?.toString() ?? '';
        final editedJumlah = _barangQuantities[idx]?.toString().trim();
        if (!isChecked && editedJumlah != null && editedJumlah.isNotEmpty) {
          quantitiesToSend[idx] = editedJumlah;
        }
        barangDataWithHistory.add({
          'nama': item['nama']?.toString() ?? '-',
          'jumlah': originalJumlah,
          'originalJumlah': originalJumlah,
          'editedJumlah': isChecked
              ? originalJumlah
              : (editedJumlah ?? originalJumlah),
          'note': _barangNotes[idx]?.toString() ?? '',
          'isChecked': isChecked,
          'checkedAt': isChecked ? DateTime.now().toIso8601String() : null,
        });
      }

      // Add other data
      formData.fields.addAll([
        MapEntry('tripId', widget.tripId),
        MapEntry('checkedItems', jsonEncode(_checkedItems)),
        MapEntry('mobilBarang', jsonEncode(_mobilBarang)),
        if (quantitiesToSend.isNotEmpty)
          MapEntry('barangQuantities', jsonEncode(quantitiesToSend)),
        MapEntry('barangNotes', jsonEncode(_barangNotes)),
        MapEntry('barangDataWithHistory', jsonEncode(barangDataWithHistory)),
        MapEntry('inspectionNotes', _notesController.text),
        MapEntry('driverId', _userId!),
      ]);

      final response = await dio.post(
        '/driver/inspection',
        data: formData,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
        onSendProgress: (sent, total) {
          if (mounted && total > 0) {
            final percent = ((sent / total) * 100).round();
            setState(() {
              _uploadProgress = percent;
            });
          }
        },
      );

      if (!mounted) return;

      if (response.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Pemeriksaan berhasil dikirim')),
        );
        Navigator.of(context).pop(true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Gagal mengirim pemeriksaan: ${response.data['message'] ?? 'Terjadi kesalahan'}',
            ),
          ),
        );
      }
    } catch (e) {
      debugPrint('Error submitting inspection: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error: ${e.toString()}')));
      }
    } finally {
      if (mounted) {
        setState(() {
          _loading = false;
          _uploadProgress = 0;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Pemeriksaan Mobil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _fetchingData
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () async {
                await _loadTripData();
                await _loadUserData();
              },
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Checklist Barang
                      if (_mobilBarang.isNotEmpty) ...[
                        Text(
                          'Checklist Barang Mobil',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.bold,
                            color: Colors.black87,
                          ),
                        ),
                        const SizedBox(height: 12),
                        ..._mobilBarang.asMap().entries.map((entry) {
                          final index = entry.key;
                          final item = entry.value;
                          final idx = index.toString();
                          final isChecked = _checkedItems[idx] ?? false;
                          final name = item['nama']?.toString() ?? '-';
                          final originalJumlah =
                              item['jumlah']?.toString() ?? '';
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              CheckboxListTile(
                                title: Row(
                                  children: [
                                    Expanded(child: Text(name)),
                                    if (originalJumlah.isNotEmpty)
                                      Text(
                                        'Data: $originalJumlah',
                                        style: const TextStyle(
                                          fontSize: 12,
                                          color: Colors.grey,
                                        ),
                                      ),
                                  ],
                                ),
                                value: isChecked,
                                onChanged: (value) {
                                  setState(() {
                                    _checkedItems[idx] = value ?? false;
                                  });
                                },
                              ),
                              if (!isChecked) ...[
                                Container(
                                  margin: const EdgeInsets.only(
                                    left: 12,
                                    right: 12,
                                    bottom: 8,
                                  ),
                                  padding: const EdgeInsets.all(12),
                                  decoration: BoxDecoration(
                                    color: Colors.orange.shade50,
                                    border: Border.all(
                                      color: Colors.orange.shade200,
                                    ),
                                    borderRadius: BorderRadius.circular(12),
                                  ),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      TextFormField(
                                        initialValue: _barangQuantities[idx],
                                        keyboardType: TextInputType.number,
                                        decoration: InputDecoration(
                                          labelText: 'Jumlah aktual',
                                          hintText: 'Masukkan jumlah aktual',
                                          border: OutlineInputBorder(
                                            borderRadius: BorderRadius.circular(
                                              8,
                                            ),
                                          ),
                                        ),
                                        onChanged: (val) {
                                          setState(() {
                                            _barangQuantities[idx] = val;
                                          });
                                        },
                                      ),
                                      const SizedBox(height: 8),
                                      TextFormField(
                                        initialValue: _barangNotes[idx],
                                        maxLines: 2,
                                        decoration: InputDecoration(
                                          labelText: 'Catatan (opsional)',
                                          hintText:
                                              'Tambahkan catatan jika ada ketidaksesuaian',
                                          border: OutlineInputBorder(
                                            borderRadius: BorderRadius.circular(
                                              8,
                                            ),
                                          ),
                                        ),
                                        onChanged: (val) {
                                          setState(() {
                                            _barangNotes[idx] = val;
                                          });
                                        },
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          );
                        }),
                        const SizedBox(height: 16),
                      ],

                      // Photos
                      Text(
                        'Foto Kondisi Mobil',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_photos.isEmpty)
                        OutlinedButton.icon(
                          onPressed: _showPhotoSourceDialog,
                          icon: const Icon(Icons.camera_alt),
                          label: const Text('Pilih Foto'),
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
                            ..._photos.asMap().entries.map((entry) {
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
                                        onPressed: () => _removePhoto(index),
                                      ),
                                    ),
                                  ),
                                ],
                              );
                            }),
                            OutlinedButton.icon(
                              onPressed: _showPhotoSourceDialog,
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

                      // Videos
                      Text(
                        'Video Kondisi Mobil',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      if (_videos.isEmpty)
                        OutlinedButton.icon(
                          onPressed: _showVideoSourceDialog,
                          icon: const Icon(Icons.videocam),
                          label: const Text('Pilih Video'),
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
                        Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            // Upload Progress Indicator - Hanya muncul jika ada file yang diupload
                            if (_loading && _uploadProgress > 0 && _uploadProgress < 100 && (_photos.isNotEmpty || _videos.isNotEmpty)) ...[
                              const SizedBox(height: 8),
                              Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color: const Color(0xFFF0FDF4),
                                  border: Border.all(color: const Color(0xFF86EFAC)),
                                  borderRadius: BorderRadius.circular(8),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                      children: [
                                        const Text(
                                          'Mengupload file ke server...',
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w600,
                                            color: Color(0xFF166534),
                                          ),
                                        ),
                                        Text(
                                          '$_uploadProgress%',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.bold,
                                            color: Color(0xFF16A34A),
                                          ),
                                        ),
                                      ],
                                    ),
                                    const SizedBox(height: 8),
                                    ClipRRect(
                                      borderRadius: BorderRadius.circular(4),
                                      child: LinearProgressIndicator(
                                        value: _uploadProgress > 0
                                            ? (_uploadProgress / 100.0)
                                            : null,
                                        minHeight: 6,
                                        backgroundColor: const Color(0xFF86EFAC),
                                        valueColor: const AlwaysStoppedAnimation<Color>(
                                          Color(0xFF16A34A),
                                        ),
                                      ),
                                    ),
                                    if (_photos.isNotEmpty || _videos.isNotEmpty) ...[
                                      const SizedBox(height: 6),
                                      Text(
                                        '${_photos.length} foto${_videos.isNotEmpty ? ' + ${_videos.length} video' : ''}',
                                        style: const TextStyle(
                                          fontSize: 11,
                                          color: Color(0xFF166534),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              const SizedBox(height: 8),
                            ],
                            // Compression Progress Indicator (untuk kompresi video di client)
                            if (_videoCompressing) ...[
                              const SizedBox(height: 8),
                              LinearProgressIndicator(
                                value: _videoCompressPercent > 0
                                    ? (_videoCompressPercent / 100.0)
                                    : null,
                                minHeight: 6,
                              ),
                              const SizedBox(height: 8),
                            ],
                            ..._videos.asMap().entries.map((entry) {
                              final index = entry.key;
                              final video = entry.value;
                              return ListTile(
                                leading: const Icon(Icons.video_library),
                                title: Text(video.path.split('/').last),
                                trailing: IconButton(
                                  icon: const Icon(
                                    Icons.delete,
                                    color: Colors.red,
                                  ),
                                  onPressed: () => _removeVideo(index),
                                ),
                              );
                            }),
                            OutlinedButton.icon(
                              onPressed: _showVideoSourceDialog,
                              icon: const Icon(Icons.add),
                              label: const Text('Tambah Video'),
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

                      // Notes
                      Text(
                        'Catatan Pemeriksaan',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _notesController,
                        maxLines: 4,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          hintText: 'Masukkan catatan pemeriksaan...',
                          hintStyle: TextStyle(color: Colors.grey[700]),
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
                        child: ElevatedButton(
                          onPressed: _loading ? null : _submitInspection,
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
                              : const Text('Kirim Pemeriksaan'),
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
