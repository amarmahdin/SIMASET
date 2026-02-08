import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import 'dart:io';
import 'dart:convert';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../services/media_compression_service.dart';

class DriverReturnScreen extends StatefulWidget {
  final String tripId;

  const DriverReturnScreen({super.key, required this.tripId});

  @override
  State<DriverReturnScreen> createState() => _DriverReturnScreenState();
}

class _DriverReturnScreenState extends State<DriverReturnScreen> {
  final _formKey = GlobalKey<FormState>();
  final ImagePicker _picker = ImagePicker();
  final TextEditingController _reasonController = TextEditingController();
  final TextEditingController _returnNotesController = TextEditingController();

  final List<File> _returnPhotos = [];
  final List<File> _returnVideos = [];
  Map<int, bool> _checkedItems = {};
  List<dynamic> _mobilBarang = [];
  Map<int, String> _barangQuantities = {};
  Map<int, String> _barangNotes = {};
  Map<String, String> _errors = {};
  bool _loading = false;
  bool _fetchingData = true;
  Map<String, dynamic>? _tripData;
  bool _isCompressing = false;
  int _compressPercent = 0;
  String _compressMessage = '';
  int _compressTotalVideos = 0;
  int _uploadProgress = 0; // Progress untuk upload file ke server

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadTripData();
    _setupSocketListeners();
  }

  @override
  void dispose() {
    _reasonController.dispose();
    _returnNotesController.dispose();
    SocketService.off('video-compression-progress');
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('video-compression-progress', (data) {
      try {
        if (!mounted) return;
        int percent = 0;
        String message = 'Mengompresi video...';
        int total = 0;
        if (data is Map) {
          percent = int.tryParse((data['percent'] ?? 0).toString()) ?? 0;
          message = (data['message'] ?? message).toString();
          total = int.tryParse((data['totalVideos'] ?? 0).toString()) ?? 0;
        }
        setState(() {
          _isCompressing = true;
          _compressPercent = percent.clamp(0, 100);
          _compressMessage = message;
          _compressTotalVideos = total;
        });
        if (percent >= 100) {
          Future.delayed(const Duration(seconds: 2), () {
            if (mounted) {
              setState(() {
                _isCompressing = false;
              });
            }
          });
        }
      } catch (_) {}
    });
  }

  Future<void> _loadTripData() async {
    setState(() => _fetchingData = true);
    try {
      final res = await dio.get('/permintaan/${widget.tripId}');
      if (!mounted) return;
      final data = res.data as Map<String, dynamic>?;
      setState(() {
        _tripData = data;
        // Load mobil barang
        if (data != null && data['mobil'] != null) {
          final mobil = data['mobil'] as Map<String, dynamic>;
          if (mobil['barang'] != null) {
            try {
              if (mobil['barang'] is String) {
                _mobilBarang =
                    jsonDecode(mobil['barang']) as List<dynamic>? ?? [];
              } else if (mobil['barang'] is List) {
                _mobilBarang = mobil['barang'] as List<dynamic>;
              } else {
                _mobilBarang = [];
              }
              // Initialize checked items
              _checkedItems = {};
              _barangQuantities = {};
              _barangNotes = {};
              for (int i = 0; i < _mobilBarang.length; i++) {
                _checkedItems[i] = false;
                final item = _mobilBarang[i] as Map<String, dynamic>;
                final jumlah = item['jumlah'];
                _barangQuantities[i] = (jumlah != null
                    ? jumlah.toString()
                    : '');
                _barangNotes[i] = '';
              }
            } catch (e) {
              debugPrint('Error parsing barang: $e');
              _mobilBarang = [];
            }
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
    final source = await showModalBottomSheet<ImageSource?>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Pilih dari Galeri'),
              onTap: () => Navigator.of(context).pop(ImageSource.gallery),
            ),
            ListTile(
              leading: const Icon(Icons.camera_alt),
              title: const Text('Ambil dari Kamera'),
              onTap: () => Navigator.of(context).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );

    if (source != null) {
      await _pickPhoto(source);
    }
  }

  Future<void> _pickPhoto(ImageSource source) async {
    try {
      final XFile? pickedFile = await _picker.pickImage(
        source: source,
        maxWidth: 1920,
        maxHeight: 1080,
        imageQuality: 85,
      );

      if (pickedFile != null) {
        final file = File(pickedFile.path);
        final compressed = await MediaCompressionService.compressImage(file);
        final fileSize = await compressed.length();
        if (fileSize > 10 * 1024 * 1024) {
          if (mounted) {
            setState(() {
              _errors['photo'] = 'Ukuran foto maksimal 10MB';
            });
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(content: Text('Ukuran foto maksimal 10MB')),
            );
          }
          return;
        }
        setState(() {
          _returnPhotos.add(compressed);
          _errors.remove('photo');
        });
      }
    } catch (e) {
      debugPrint('Error picking photo: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error mengambil foto: $e')));
      }
    }
  }

  Future<void> _showVideoSourceDialog() async {
    final source = await showModalBottomSheet<ImageSource?>(
      context: context,
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ListTile(
              leading: const Icon(Icons.photo_library),
              title: const Text('Pilih dari Galeri'),
              onTap: () => Navigator.of(context).pop(ImageSource.gallery),
            ),
            ListTile(
              leading: const Icon(Icons.videocam),
              title: const Text('Ambil dari Kamera'),
              onTap: () => Navigator.of(context).pop(ImageSource.camera),
            ),
          ],
        ),
      ),
    );

    if (source != null) {
      await _pickVideo(source);
    }
  }

  Future<void> _pickVideo(ImageSource source) async {
    try {
      final XFile? pickedFile = await _picker.pickVideo(
        source: source,
        maxDuration: const Duration(minutes: 5),
      );

      if (pickedFile != null) {
        final file = File(pickedFile.path);
        final sub = MediaCompressionService.videoProgressStream().listen((p) {
          if (mounted) {
            setState(() {
              _isCompressing = true;
              _compressPercent = p.toInt();
              _compressMessage = 'Mengompresi video...';
            });
          }
        });
        final compressed = await MediaCompressionService.compressVideo(file);
        await sub.cancel();
        final fileSize = await file.length();
        // Allow up to 500MB input size (akan dikompresi di backend)
        if (fileSize > 500 * 1024 * 1024) {
          if (mounted) {
            setState(() {
              _errors['video'] =
                  'Video terlalu besar. Maksimal 500MB sebelum kompresi';
            });
            ScaffoldMessenger.of(context).showSnackBar(
              const SnackBar(
                content: Text(
                  'Video terlalu besar. Maksimal 500MB sebelum kompresi',
                ),
              ),
            );
          }
          return;
        }
        setState(() {
          _returnVideos.add(compressed);
          _errors.remove('video');
          // Show initial compression hint
          _isCompressing = false;
          _compressPercent = 0;
          _compressMessage = '';
          _compressTotalVideos = _returnVideos.length;
        });
      }
    } catch (e) {
      debugPrint('Error picking video: $e');
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Error mengambil video: $e')));
      }
    }
  }

  void _removePhoto(int index) {
    setState(() {
      _returnPhotos.removeAt(index);
    });
  }

  void _removeVideo(int index) {
    setState(() {
      _returnVideos.removeAt(index);
    });
  }

  void _handleItemCheck(int index) {
    setState(() {
      _checkedItems[index] = !(_checkedItems[index] ?? false);
    });
  }

  Future<void> _submitReturn() async {
    // Validate
    setState(() {
      _errors = {};
    });

    if (_reasonController.text.trim().isEmpty) {
      setState(() {
        _errors['reason'] = 'Alasan pengembalian harus diisi';
      });
      return;
    }

    if (_returnPhotos.isEmpty) {
      setState(() {
        _errors['photo'] = 'Minimal 1 foto kondisi mobil harus diupload';
      });
      return;
    }

    if (_returnVideos.isEmpty) {
      setState(() {
        _errors['video'] = 'Minimal 1 video kondisi mobil harus diupload';
      });
      return;
    }

    setState(() {
      _loading = true;
      _uploadProgress = 0;
    });

    try {
      final formData = FormData();

      // Add reason
      formData.fields.add(MapEntry('reason', _reasonController.text.trim()));

      // Add return notes if exists
      if (_returnNotesController.text.trim().isNotEmpty) {
        formData.fields.add(
          MapEntry('returnNotes', _returnNotesController.text.trim()),
        );
      }

      // Add checklist items if exists
      if (_mobilBarang.isNotEmpty) {
        // Convert Map<int, bool> to Map<String, bool> for JSON encoding
        final checklistMap = <String, bool>{};
        _checkedItems.forEach((key, value) {
          checklistMap[key.toString()] = value;
        });
        formData.fields.add(
          MapEntry('checklistItems', jsonEncode(checklistMap)),
        );

        // Prepare barangQuantities: only include edited quantities for unchecked items
        final quantitiesToSend = <String, String>{};
        for (int i = 0; i < _mobilBarang.length; i++) {
          final isChecked = _checkedItems[i] ?? false;
          final q = _barangQuantities[i];
          if (!isChecked && q != null && q.trim().isNotEmpty) {
            quantitiesToSend[i.toString()] = q.trim();
          }
        }
        if (quantitiesToSend.isNotEmpty) {
          formData.fields.add(
            MapEntry('barangQuantities', jsonEncode(quantitiesToSend)),
          );
        }

        // Prepare barangNotes map (send all notes, empty allowed)
        final notesMap = <String, String>{};
        for (int i = 0; i < _mobilBarang.length; i++) {
          final note = _barangNotes[i] ?? '';
          notesMap[i.toString()] = note;
        }
        formData.fields.add(MapEntry('barangNotes', jsonEncode(notesMap)));

        // Prepare barangDataWithHistory list
        final List<Map<String, dynamic>> barangDataWithHistory = [];
        final nowIso = DateTime.now().toIso8601String();
        for (int i = 0; i < _mobilBarang.length; i++) {
          final item = (_mobilBarang[i] as Map<String, dynamic>);
          final originalJumlah = item['jumlah'];
          final isChecked = _checkedItems[i] ?? false;
          final editedQtyStr = _barangQuantities[i];
          dynamic editedJumlah;
          if (isChecked) {
            editedJumlah = originalJumlah;
          } else {
            editedJumlah =
                (editedQtyStr != null && editedQtyStr.trim().isNotEmpty)
                ? editedQtyStr
                : originalJumlah;
          }
          barangDataWithHistory.add({
            ...item,
            'originalJumlah': originalJumlah,
            'editedJumlah': editedJumlah,
            'note': _barangNotes[i] ?? '',
            'isChecked': isChecked,
            'checkedAt': isChecked ? nowIso : null,
          });
        }
        formData.fields.add(
          MapEntry('barangDataWithHistory', jsonEncode(barangDataWithHistory)),
        );
      }

      // Add return photos
      for (var photo in _returnPhotos) {
        formData.files.add(
          MapEntry(
            'return_photos',
            await MultipartFile.fromFile(
              photo.path,
              filename: photo.path.split('/').last,
            ),
          ),
        );
      }

      // Add return videos
      for (var video in _returnVideos) {
        formData.files.add(
          MapEntry(
            'return_videos',
            await MultipartFile.fromFile(
              video.path,
              filename: video.path.split('/').last,
            ),
          ),
        );
      }

      final response = await dio.post(
        '/permintaan/${widget.tripId}/return',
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

      if (response.statusCode == 200 || response.statusCode == 201) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Return request berhasil dikirim')),
        );
        Navigator.of(context).pop(true);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              'Gagal mengirim return: ${response.data['message'] ?? 'Terjadi kesalahan'}',
            ),
          ),
        );
      }
    } catch (e) {
      debugPrint('Error submitting return: $e');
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
        title: const Text('Return Mobil'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _fetchingData
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: () async {
                await _loadTripData();
              },
              child: SingleChildScrollView(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                child: Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Trip Info
                      if (_tripData != null) ...[
                        Card(
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  'Informasi Perjalanan',
                                  style: theme.textTheme.titleMedium?.copyWith(
                                    fontWeight: FontWeight.bold,
                                  ),
                                ),
                                const SizedBox(height: 12),
                                Row(
                                  children: [
                                    const Icon(Icons.person, size: 20),
                                    const SizedBox(width: 8),
                                    Text(
                                      _tripData!['user']?['name']?.toString() ??
                                          '-',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.bold,
                                      ),
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    const Icon(Icons.directions_car, size: 20),
                                    const SizedBox(width: 8),
                                    Text(
                                      '${_tripData!['mobil']?['merk'] ?? ''} ${_tripData!['mobil']?['nama'] ?? ''} - ${_tripData!['mobil']?['no_polisi'] ?? '-'}',
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 8),
                                Row(
                                  children: [
                                    const Icon(Icons.description, size: 20),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        _tripData!['purpose']?.toString() ??
                                            '-',
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                        const SizedBox(height: 16),
                      ],

                      // Reason
                      Text(
                        'Alasan Pengembalian *',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _reasonController,
                        maxLines: 4,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          hintText: 'Masukkan alasan pengembalian mobil...',
                          hintStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.notes,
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
                            return 'Alasan pengembalian harus diisi';
                          }
                          return null;
                        },
                      ),
                      const SizedBox(height: 16),

                      // Catatan Pengembalian (Opsional)
                      Text(
                        'Catatan Pengembalian (Opsional)',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.black87,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _returnNotesController,
                        maxLines: 2,
                        style: const TextStyle(color: Colors.black87),
                        decoration: InputDecoration(
                          filled: true,
                          fillColor: Colors.white,
                          hintText:
                              'Tambahkan catatan tentang kondisi mobil...',
                          hintStyle: TextStyle(color: Colors.grey[700]),
                          prefixIcon: const Icon(
                            Icons.note,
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

                      // Checklist Barang di Mobil (Opsional)
                      if (_mobilBarang.isNotEmpty) ...[
                        Row(
                          children: [
                            const Icon(
                              Icons.check_circle,
                              color: Colors.green,
                              size: 20,
                            ),
                            const SizedBox(width: 8),
                            Text(
                              'Checklist Barang di Mobil (Opsional)',
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.bold,
                                color: Colors.black87,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 12),
                        Container(
                          constraints: const BoxConstraints(maxHeight: 150),
                          decoration: BoxDecoration(
                            border: Border.all(color: Colors.grey[300]!),
                            borderRadius: BorderRadius.circular(12),
                          ),
                          child: ListView.builder(
                            shrinkWrap: true,
                            itemCount: _mobilBarang.length,
                            itemBuilder: (context, index) {
                              final item =
                                  _mobilBarang[index] as Map<String, dynamic>;
                              final isChecked = _checkedItems[index] ?? false;
                              return Padding(
                                padding: const EdgeInsets.symmetric(
                                  vertical: 4,
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    CheckboxListTile(
                                      title: Text(
                                        item['nama']?.toString() ?? '-',
                                        style: const TextStyle(fontSize: 14),
                                      ),
                                      subtitle: item['jumlah'] != null
                                          ? Text(
                                              'Jumlah: ${item['jumlah']}',
                                              style: TextStyle(
                                                fontSize: 12,
                                                color: Colors.grey[600],
                                              ),
                                            )
                                          : null,
                                      value: isChecked,
                                      onChanged: (_) => _handleItemCheck(index),
                                      dense: true,
                                    ),
                                    if (!isChecked) ...[
                                      Container(
                                        margin: const EdgeInsets.symmetric(
                                          horizontal: 12,
                                        ),
                                        padding: const EdgeInsets.all(12),
                                        decoration: BoxDecoration(
                                          color: const Color(0xFFFFF7ED),
                                          border: Border(
                                            left: BorderSide(
                                              color: const Color(0xFFFFEDD5),
                                              width: 3,
                                            ),
                                          ),
                                          borderRadius: BorderRadius.circular(
                                            8,
                                          ),
                                        ),
                                        child: Column(
                                          children: [
                                            Row(
                                              children: [
                                                Expanded(
                                                  child: TextFormField(
                                                    initialValue:
                                                        _barangQuantities[index] ??
                                                        '',
                                                    keyboardType:
                                                        TextInputType.number,
                                                    decoration:
                                                        const InputDecoration(
                                                          labelText:
                                                              'Edit Jumlah',
                                                          hintText:
                                                              'Jumlah aktual',
                                                        ),
                                                    onChanged: (v) {
                                                      setState(() {
                                                        _barangQuantities[index] =
                                                            v;
                                                      });
                                                    },
                                                  ),
                                                ),
                                              ],
                                            ),
                                            const SizedBox(height: 8),
                                            TextFormField(
                                              initialValue:
                                                  _barangNotes[index] ?? '',
                                              maxLines: 2,
                                              decoration: const InputDecoration(
                                                labelText: 'Catatan',
                                                hintText:
                                                    'Tambahkan catatan jika ada ketidaksesuaian...',
                                              ),
                                              onChanged: (v) {
                                                setState(() {
                                                  _barangNotes[index] = v;
                                                });
                                              },
                                            ),
                                          ],
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              );
                            },
                          ),
                        ),
                        const SizedBox(height: 16),
                      ],

                      // Foto Kondisi Mobil *
                      Row(
                        children: [
                          const Icon(
                            Icons.camera_alt,
                            color: Colors.blue,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Text(
                            'Foto Kondisi Mobil *',
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.bold,
                              color: Colors.black87,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      Container(
                        decoration: BoxDecoration(
                          border: Border.all(
                            color: _errors.containsKey('photo')
                                ? Colors.red
                                : _returnPhotos.isNotEmpty
                                ? const Color(0xFF219150)
                                : Colors.grey[300]!,
                            width: 2,
                          ),
                          borderRadius: BorderRadius.circular(12),
                          color: _errors.containsKey('photo')
                              ? Colors.red[50]
                              : Colors.transparent,
                        ),
                        child: OutlinedButton.icon(
                          onPressed: _showPhotoSourceDialog,
                          icon: const Icon(Icons.upload),
                          label: Text(
                            _returnPhotos.isEmpty
                                ? 'Upload Foto (Minimal 1 foto)'
                                : '${_returnPhotos.length} foto terupload',
                          ),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                              vertical: 12,
                              horizontal: 16,
                            ),
                            side: BorderSide.none,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                        ),
                      ),
                      if (_errors.containsKey('photo'))
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(
                            _errors['photo']!,
                            style: const TextStyle(
                              color: Colors.red,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      if (_returnPhotos.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        SizedBox(
                          height: 100,
                          child: ListView.builder(
                            scrollDirection: Axis.horizontal,
                            itemCount: _returnPhotos.length,
                            itemBuilder: (context, index) {
                              return Padding(
                                padding: const EdgeInsets.only(right: 8),
                                child: Stack(
                                  children: [
                                    Container(
                                      width: 100,
                                      height: 100,
                                      decoration: BoxDecoration(
                                        borderRadius: BorderRadius.circular(8),
                                        border: Border.all(
                                          color: Colors.grey[300]!,
                                        ),
                                      ),
                                      child: ClipRRect(
                                        borderRadius: BorderRadius.circular(8),
                                        child: Image.file(
                                          _returnPhotos[index],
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
                                          icon: const Icon(
                                            Icons.close,
                                            color: Colors.white,
                                            size: 16,
                                          ),
                                          onPressed: () => _removePhoto(index),
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              );
                            },
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),

                      // Video Kondisi Mobil *
                      Row(
                        children: [
                          const Icon(
                            Icons.videocam,
                            color: Colors.red,
                            size: 20,
                          ),
                          const SizedBox(width: 8),
                          Text(
                            'Video Kondisi Mobil *',
                            style: theme.textTheme.titleMedium?.copyWith(
                              fontWeight: FontWeight.bold,
                              color: Colors.black87,
                            ),
                          ),
                        ],
                      ),
                      // Upload Progress Indicator - Hanya muncul jika ada file yang diupload
                      if (_loading && _uploadProgress > 0 && _uploadProgress < 100 && (_returnPhotos.isNotEmpty || _returnVideos.isNotEmpty)) ...[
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
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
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
                                  valueColor:
                                      const AlwaysStoppedAnimation<Color>(
                                        Color(0xFF16A34A),
                                      ),
                                ),
                              ),
                              if (_returnPhotos.isNotEmpty || _returnVideos.isNotEmpty) ...[
                                const SizedBox(height: 6),
                                Text(
                                  '${_returnPhotos.length} foto${_returnVideos.isNotEmpty ? ' + ${_returnVideos.length} video' : ''}',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: Color(0xFF166534),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                      // Compression Progress Indicator
                      if (_isCompressing) ...[
                        const SizedBox(height: 8),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFEFF6FF),
                            border: Border.all(color: const Color(0xFFBFDBFE)),
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  Text(
                                    _compressMessage.isNotEmpty
                                        ? _compressMessage
                                        : 'Mengompresi video...',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: Color(0xFF1E3A8A),
                                    ),
                                  ),
                                  Text(
                                    '$_compressPercent%',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      fontWeight: FontWeight.bold,
                                      color: Color(0xFF2563EB),
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 8),
                              ClipRRect(
                                borderRadius: BorderRadius.circular(4),
                                child: LinearProgressIndicator(
                                  value: _compressPercent > 0
                                      ? (_compressPercent / 100.0)
                                      : null,
                                  minHeight: 6,
                                  backgroundColor: const Color(0xFFBFDBFE),
                                  valueColor:
                                      const AlwaysStoppedAnimation<Color>(
                                        Color(0xFF2563EB),
                                      ),
                                ),
                              ),
                              if (_compressTotalVideos > 0) ...[
                                const SizedBox(height: 6),
                                Text(
                                  'Total video: $_compressTotalVideos',
                                  style: const TextStyle(
                                    fontSize: 11,
                                    color: Color(0xFF1E3A8A),
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                      const SizedBox(height: 12),
                      Container(
                        decoration: BoxDecoration(
                          border: Border.all(
                            color: _errors.containsKey('video')
                                ? Colors.red
                                : _returnVideos.isNotEmpty
                                ? const Color(0xFF219150)
                                : Colors.grey[300]!,
                            width: 2,
                          ),
                          borderRadius: BorderRadius.circular(12),
                          color: _errors.containsKey('video')
                              ? Colors.red[50]
                              : Colors.transparent,
                        ),
                        child: OutlinedButton.icon(
                          onPressed: _showVideoSourceDialog,
                          icon: const Icon(Icons.upload),
                          label: Text(
                            _returnVideos.isEmpty
                                ? 'Upload Video (Minimal 1 video)'
                                : '${_returnVideos.length} video terupload',
                          ),
                          style: OutlinedButton.styleFrom(
                            padding: const EdgeInsets.symmetric(
                              vertical: 12,
                              horizontal: 16,
                            ),
                            side: BorderSide.none,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(12),
                            ),
                          ),
                        ),
                      ),
                      if (_errors.containsKey('video'))
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(
                            _errors['video']!,
                            style: const TextStyle(
                              color: Colors.red,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      if (_returnVideos.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        ListView.builder(
                          shrinkWrap: true,
                          physics: const NeverScrollableScrollPhysics(),
                          itemCount: _returnVideos.length,
                          itemBuilder: (context, index) {
                            return Padding(
                              padding: const EdgeInsets.only(bottom: 8),
                              child: Container(
                                padding: const EdgeInsets.all(12),
                                decoration: BoxDecoration(
                                  color: Colors.grey[50],
                                  borderRadius: BorderRadius.circular(8),
                                  border: Border.all(color: Colors.grey[300]!),
                                ),
                                child: Row(
                                  children: [
                                    const Icon(
                                      Icons.videocam,
                                      color: Colors.red,
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Text(
                                        _returnVideos[index].path
                                            .split('/')
                                            .last,
                                        style: const TextStyle(fontSize: 12),
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    IconButton(
                                      icon: const Icon(
                                        Icons.delete,
                                        color: Colors.red,
                                      ),
                                      onPressed: () => _removeVideo(index),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                      ],
                      const SizedBox(height: 24),

                      // Submit Button
                      SizedBox(
                        width: double.infinity,
                        height: 48,
                        child: ElevatedButton(
                          onPressed: _loading ? null : _submitReturn,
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
                              : const Text('Kirim Return Mobil'),
                        ),
                      ),
                      if (_errors.containsKey('reason'))
                        Padding(
                          padding: const EdgeInsets.only(top: 8),
                          child: Text(
                            _errors['reason']!,
                            style: const TextStyle(
                              color: Colors.red,
                              fontSize: 12,
                            ),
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
