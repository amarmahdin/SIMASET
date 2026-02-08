import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'dart:io';
import 'dart:convert';
import '../services/api.dart';
import 'package:video_player/video_player.dart';
import 'package:chewie/chewie.dart';
import 'package:url_launcher/url_launcher.dart';

class CoordinatorReturnDetailScreen extends StatefulWidget {
  final Map<String, dynamic>? returnData;
  final String? permintaanId;
  final VoidCallback? onApprove;

  const CoordinatorReturnDetailScreen({
    super.key,
    this.returnData,
    this.permintaanId,
    this.onApprove,
  }) : assert(returnData != null || permintaanId != null, 'Either returnData or permintaanId must be provided');

  @override
  State<CoordinatorReturnDetailScreen> createState() => _CoordinatorReturnDetailScreenState();
}

class _CoordinatorReturnDetailScreenState extends State<CoordinatorReturnDetailScreen> {
  bool _loading = false;
  bool _fetchingData = false;
  Map<String, dynamic>? _data;
  String? _userRole;

  @override
  void initState() {
    super.initState();
    _loadUserRole();
    if (widget.returnData != null) {
      _data = widget.returnData;
    } else if (widget.permintaanId != null) {
      _loadReturnData();
    }
  }

  Future<void> _loadUserRole() async {
    try {
      ensureApiInitialized();
      final res = await dio.get('/me');
      if (mounted) {
        final userData = res.data as Map<String, dynamic>;
        final role = userData['role'] ?? userData['Role']?['name'] ?? '';
        setState(() {
          _userRole = role.toString().toLowerCase();
        });
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Return Detail] Error loading user role: $e');
    }
  }

  Future<void> _loadReturnData() async {
    setState(() => _fetchingData = true);
    try {
      ensureApiInitialized();
      final res = await dio.get('/permintaan/${widget.permintaanId}');
      if (res.data is Map) {
        setState(() {
          _data = res.data;
        });
      }
    } catch (e) {
      debugPrint('❌ [Coordinator Return Detail] Error loading return data: $e');
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal memuat data pengembalian: ${e.toString()}')),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _fetchingData = false);
      }
    }
  }

  String _formatDateTime(String? dateString) {
    if (dateString == null || dateString.isEmpty) return '-';
    try {
      final dt = DateTime.parse(dateString).toLocal();
      final day = dt.day.toString().padLeft(2, '0');
      final monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      final month = monthNames[dt.month - 1];
      final year = dt.year.toString();
      final hour = dt.hour.toString().padLeft(2, '0');
      final minute = dt.minute.toString().padLeft(2, '0');
      return '$day $month $year $hour:$minute';
    } catch (_) {
      return dateString;
    }
  }

  String _formatDateOnly(String? dateString) {
    if (dateString == null || dateString.isEmpty || dateString == '-') return '-';
    try {
      DateTime dateTime;
      if (dateString.contains('T')) {
        dateTime = DateTime.parse(dateString).toLocal();
      } else {
        dateTime = DateTime.parse(dateString);
      }
      final day = dateTime.day.toString().padLeft(2, '0');
      final monthNames = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
      final month = monthNames[dateTime.month - 1];
      final year = dateTime.year;
      return '$day $month $year';
    } catch (_) {
      return dateString;
    }
  }

  String _buildImageUrl(String? filename) {
    if (filename == null || filename.isEmpty) return '';

    // Jika sudah URL lengkap, gunakan langsung
    if (filename.startsWith('http://') || filename.startsWith('https://')) {
      if (!kIsWeb && Platform.isAndroid) {
        return filename.replaceFirst('http://localhost', 'http://10.0.2.2');
      }
      return filename;
    }

    // Normalize backslash ke forward slash
    String normalizedPath = filename.replaceAll('\\', '/');

    // Jika sudah mengandung uploads/, pastikan URL absolut yang benar
    if (normalizedPath.toLowerCase().startsWith('uploads/')) {
      String baseUrl = dio.options.baseUrl;
      if (!kIsWeb && Platform.isAndroid && baseUrl.contains('localhost')) {
        baseUrl = baseUrl.replaceFirst('http://localhost', 'http://10.0.2.2');
      }
      final cleanPath = normalizedPath.startsWith('/')
          ? normalizedPath.substring(1)
          : normalizedPath;
      return '$baseUrl/$cleanPath';
    }

    // Jika hanya nama file, tebak subfolder berdasarkan prefix
    String subfolder = 'returns'; // Default untuk halaman ini
    if (normalizedPath.startsWith('photos-') || normalizedPath.startsWith('videos-')) {
      subfolder = 'inspections';
    } else if (normalizedPath.startsWith('reimburse_')) {
      subfolder = 'reimburses';
    }

    String baseUrl = dio.options.baseUrl;
    if (!kIsWeb && Platform.isAndroid && baseUrl.contains('localhost')) {
      baseUrl = baseUrl.replaceFirst('http://localhost', 'http://10.0.2.2');
    }

    final cleanFilename = normalizedPath.startsWith('/')
        ? normalizedPath.substring(1)
        : normalizedPath;

    return '$baseUrl/uploads/$subfolder/$cleanFilename';
  }

  Future<void> _approveReturn() async {
    final uuid = _data?['uuid']?.toString();
    if (uuid == null || uuid.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('UUID tidak ditemukan')),
      );
      return;
    }

    final confirm = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Konfirmasi'),
        content: const Text('Apakah Anda yakin ingin menyetujui pengembalian mobil ini?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.of(context).pop(true),
            style: ElevatedButton.styleFrom(
              backgroundColor: const Color(0xFF219150),
              foregroundColor: Colors.white,
            ),
            child: const Text('Setujui'),
          ),
        ],
      ),
    );

    if (confirm != true) return;

    setState(() => _loading = true);
    try {
      final response = await dio.patch('/permintaan/$uuid/approve-return');
      if (response.statusCode == 200) {
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text('Pengembalian berhasil disetujui!'),
              backgroundColor: Colors.green,
            ),
          );
          if (widget.onApprove != null) {
            widget.onApprove!();
          }
          Future.delayed(const Duration(milliseconds: 500), () {
            if (mounted) {
              Navigator.of(context).pop(true);
            }
          });
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal menyetujui pengembalian: ${e.toString()}'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _showPhotoModal(BuildContext context, String photoUrl) {
    showDialog(
      context: context,
      barrierColor: Colors.black87,
      builder: (context) => Scaffold(
        backgroundColor: Colors.black,
        appBar: AppBar(
          backgroundColor: Colors.transparent,
          elevation: 0,
          leading: IconButton(
            icon: const Icon(Icons.close, color: Colors.white, size: 28),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ),
        body: Center(
          child: InteractiveViewer(
            minScale: 0.5,
            maxScale: 4.0,
            child: Image.network(
              photoUrl,
              fit: BoxFit.contain,
              loadingBuilder: (context, child, loadingProgress) {
                if (loadingProgress == null) return child;
                return const Center(
                  child: CircularProgressIndicator(
                    valueColor: AlwaysStoppedAnimation<Color>(Colors.white),
                  ),
                );
              },
              errorBuilder: (context, error, stackTrace) {
                return const Center(
                  child: Icon(Icons.error_outline, color: Colors.white, size: 48),
                );
              },
            ),
          ),
        ),
      ),
    );
  }

  void _showVideoModal(BuildContext context, String videoUrl) {
    showDialog(
      context: context,
      builder: (context) => Dialog(
        backgroundColor: Colors.black,
        child: Stack(
          children: [
            Center(child: VideoPlayerWidget(videoUrl: videoUrl)),
            Positioned(
              top: 8,
              right: 8,
              child: IconButton(
                icon: const Icon(Icons.close, color: Colors.white),
                onPressed: () => Navigator.of(context).pop(),
                style: IconButton.styleFrom(
                  backgroundColor: Colors.black.withValues(alpha: 0.5),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    
    if (_fetchingData) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Return'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_data == null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Return'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: Text('Data tidak ditemukan')),
      );
    }

    final data = _data!;
    final mobilNama = data['mobil']?['nama']?.toString() ?? '-';
    final status = data['status']?.toString() ?? '';
    final isLate = data['is_late_return'] == true;
    
    Map<String, dynamic>? returnData;
    try {
      if (data['return_data'] != null) {
        returnData = data['return_data'] is String ? jsonDecode(data['return_data']) : data['return_data'];
      }
    } catch (_) {}

    final photos = (returnData?['photos'] as List<dynamic>?) ?? [];
    final videos = (returnData?['videos'] as List<dynamic>?) ?? [];
    final returnNotes = returnData?['returnNotes']?.toString() ?? '';
    final returnPhotoRaw = data['return_photo']?.toString();
    final hasReturnData = returnData != null && (photos.isNotEmpty || videos.isNotEmpty || returnNotes.isNotEmpty);
    final hasOldPhoto = returnPhotoRaw != null && returnPhotoRaw.isNotEmpty && !hasReturnData;
    final returnPhoto = hasOldPhoto ? _buildImageUrl(returnPhotoRaw) : null;
    
    final statusLabel = status.toLowerCase() == 'returned' ? 'Returned' : isLate ? 'Late' : 'Return Pending';
    final statusColor = status.toLowerCase() == 'returned' ? Colors.green : isLate ? Colors.red : Colors.orange;

    return Scaffold(
      backgroundColor: Colors.grey[100],
      appBar: AppBar(
        title: const Text('Detail Return'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: RefreshIndicator(
        onRefresh: _loadReturnData,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (data['mobil'] != null && data['mobil']?['url'] != null) ...[
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Foto Mobil',
                          style: theme.textTheme.titleMedium?.copyWith(
                            fontWeight: FontWeight.bold,
                            color: const Color(0xFF1F5AAD),
                          ),
                        ),
                        const SizedBox(height: 12),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: Image.network(
                            _buildImageUrl(data['mobil']?['url']?.toString()),
                            fit: BoxFit.contain,
                            width: double.infinity,
                            height: 200,
                            errorBuilder: (context, error, stackTrace) {
                              return Container(
                                height: 200,
                                color: Colors.grey[200],
                                child: Center(
                                  child: Text(
                                    mobilNama.isNotEmpty ? mobilNama[0].toUpperCase() : 'M',
                                    style: const TextStyle(fontSize: 64, fontWeight: FontWeight.bold, color: Colors.white),
                                  ),
                                ),
                              );
                            },
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                const SizedBox(height: 24),
              ],

              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Detail Mobil',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: const Color(0xFF1F5AAD),
                        ),
                      ),
                      const SizedBox(height: 16),
                      _buildInfoRow('Nama Mobil', mobilNama),
                      _buildInfoRow('Merek', data['mobil']?['merk']?.toString() ?? '-'),
                      _buildInfoRow('Tipe', data['mobil']?['tipe']?.toString() ?? '-'),
                      _buildInfoRow('Nomor Polisi', data['mobil']?['no_polisi']?.toString() ?? '-'),
                      _buildInfoRow('Tahun', data['mobil']?['tahun']?.toString() ?? '-'),
                      _buildInfoRow('Warna', data['mobil']?['warna']?.toString() ?? '-'),
                      _buildInfoRow('Kapasitas Kursi', '${data['mobil']?['kapasitas_kursi']?.toString() ?? '-'} kursi'),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),

              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Detail Peminjaman',
                        style: theme.textTheme.titleMedium?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: const Color(0xFF1F5AAD),
                        ),
                      ),
                      const SizedBox(height: 16),
                      _buildInfoRow('Peminjam', data['user']?['name']?.toString() ?? '-'),
                      _buildInfoRow('Pengemudi', data['driver']?['name']?.toString() ?? '-'),
                      _buildInfoRow('Keperluan', data['purpose']?.toString() ?? '-'),
                      _buildInfoRow('Tujuan', data['destination']?.toString() ?? '-'),
                      _buildInfoRow('Waktu Pinjam', _formatDateTime(data['borrowed_at_plan']?.toString())),
                      _buildInfoRow('Waktu Kembali', _formatDateTime(data['returned_at_plan']?.toString())),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),

              _buildReturnSection(
                theme: theme,
                photos: photos,
                videos: videos,
                returnNotes: returnNotes,
                status: statusLabel,
                statusColor: statusColor,
                data: data,
                returnData: returnData,
                returnPhoto: returnPhoto,
              ),
              
              const SizedBox(height: 18),
              
              if (status.toLowerCase() == 'return_pending' &&
                  (_userRole == 'cars coordinator' ||
                      _userRole == 'superadmin' ||
                      _userRole == 'administrator' ||
                      _userRole == 'hrd' ||
                      _userRole == 'human resource development'))
                SizedBox(
                  width: double.infinity,
                  child: ElevatedButton(
                    onPressed: _loading ? null : _approveReturn,
                    style: ElevatedButton.styleFrom(
                      backgroundColor: const Color(0xFF219150),
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.symmetric(vertical: 16),
                      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                    ),
                    child: _loading
                        ? const SizedBox(height: 20, width: 20, child: CircularProgressIndicator(strokeWidth: 2, valueColor: AlwaysStoppedAnimation<Color>(Colors.white)))
                        : const Text('Setujui Pengembalian', style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold)),
                  ),
                ),
              
              const SizedBox(height: 18),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildReturnSection({
    required ThemeData theme,
    required List<dynamic> photos,
    required List<dynamic> videos,
    required String returnNotes,
    required String status,
    required Color statusColor,
    required Map<String, dynamic> data,
    Map<String, dynamic>? returnData,
    String? returnPhoto,
  }) {
    final List<Widget> children = [];
    children.add(
      Text(
        'Data Return',
        style: theme.textTheme.titleMedium?.copyWith(
          fontWeight: FontWeight.bold,
          color: const Color(0xFF1F5AAD),
        ),
      ),
    );
    children.add(const SizedBox(height: 16));
    children.add(
      Container(
        padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
        decoration: BoxDecoration(
          color: statusColor.withValues(alpha: 0.1),
          border: Border.all(color: statusColor.withValues(alpha: 0.3)),
          borderRadius: BorderRadius.circular(12),
        ),
        child: Text(
          'Status: $status',
          style: TextStyle(color: statusColor, fontWeight: FontWeight.w600),
        ),
      ),
    );
    children.add(const SizedBox(height: 16));

    List<dynamic> barangList = [];
    try {
      if (returnData != null && returnData['barangDataWithHistory'] != null) {
        barangList = returnData['barangDataWithHistory'] as List<dynamic>;
      } else if (data['mobil']?['barang'] != null) {
        final rawBarang = data['mobil']['barang'];
        barangList = rawBarang is String ? jsonDecode(rawBarang) : rawBarang;
      }
    } catch (_) {}

    if (barangList.isNotEmpty) {
      final checklist = (returnData?['checklist_items'] as Map<String, dynamic>?) ?? 
                       (returnData?['checklistItems'] as Map<String, dynamic>?) ?? {};
      final quantities = (returnData?['barangQuantities'] as Map<String, dynamic>?) ?? {};
      final notes = (returnData?['barangNotes'] as Map<String, dynamic>?) ?? {};

      children.add(
        Row(
          children: [
            const Icon(Icons.check_circle, color: Colors.green, size: 20),
            const SizedBox(width: 8),
            Text(
              'Checklist Barang',
              style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
            ),
          ],
        ),
      );
      children.add(const SizedBox(height: 12));
      children.addAll(
        barangList.asMap().entries.map((entry) {
          final idx = entry.key;
          final item = entry.value;
          final itemName = item is Map ? (item['nama'] ?? 'Barang') : item.toString();
          final originalQty = item is Map ? item['jumlah'] : null;
          final isChecked = checklist[idx.toString()] == true || 
                           checklist[idx.toString()] == 'true' ||
                           checklist[idx] == true;
          final editedQty = quantities[idx.toString()] ?? quantities[idx];
          final itemNote = notes[idx.toString()] ?? notes[idx];

          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(isChecked ? Icons.check : Icons.close, color: isChecked ? Colors.green : Colors.red, size: 16),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '$itemName ${originalQty != null ? "($originalQty)" : ""}',
                        style: TextStyle(color: isChecked ? Colors.green[700] : Colors.grey[600], fontSize: 12),
                      ),
                      if (!isChecked && (editedQty != null || itemNote != null)) ...[
                        const SizedBox(height: 6),
                        Container(
                          padding: const EdgeInsets.all(12),
                          decoration: BoxDecoration(
                            color: const Color(0xFFFFF4E5),
                            borderRadius: BorderRadius.circular(8),
                            border: Border.all(color: const Color(0xFFFFE1B2)),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (editedQty != null && editedQty.toString().trim().isNotEmpty)
                                RichText(
                                  text: TextSpan(
                                    style: const TextStyle(fontSize: 12, color: Colors.black87),
                                    children: [
                                      const TextSpan(text: 'Jumlah Aktual: '),
                                      TextSpan(text: editedQty.toString(), style: const TextStyle(fontWeight: FontWeight.w700, color: Colors.red)),
                                    ],
                                  ),
                                ),
                              if (itemNote != null && itemNote.toString().trim().isNotEmpty) ...[
                                if (editedQty != null) const SizedBox(height: 6),
                                RichText(
                                  text: TextSpan(
                                    style: const TextStyle(fontSize: 12, color: Colors.black87),
                                    children: [
                                      const TextSpan(text: 'Catatan: '),
                                      TextSpan(text: itemNote.toString(), style: const TextStyle(fontWeight: FontWeight.w500)),
                                    ],
                                  ),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          );
        }),
      );
      children.add(const SizedBox(height: 16));
    }

    if (photos.isNotEmpty || returnPhoto != null) {
      final allPhotos = photos.isNotEmpty ? photos : [returnPhoto];
      children.add(
        Row(
          children: [
            const Icon(Icons.camera_alt, color: Colors.blue, size: 20),
            const SizedBox(width: 8),
            Text(
              'Foto Bukti (${allPhotos.length})',
              style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
            ),
          ],
        ),
      );
      children.add(const SizedBox(height: 12));
      children.add(
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2, crossAxisSpacing: 8, mainAxisSpacing: 8, childAspectRatio: 1.0,
          ),
          itemCount: allPhotos.length,
          itemBuilder: (context, index) {
            final url = _buildImageUrl(allPhotos[index].toString());
            return GestureDetector(
              onTap: () => _showPhotoModal(context, url),
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.grey[300]!),
                  color: Colors.grey[100],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.network(url, fit: BoxFit.contain, width: double.infinity, height: double.infinity),
                ),
              ),
            );
          },
        ),
      );
      children.add(const SizedBox(height: 16));
    }

    if (videos.isNotEmpty) {
      children.add(
        Row(
          children: [
            const Icon(Icons.videocam, color: Colors.purple, size: 20),
            const SizedBox(width: 8),
            Text(
              'Video Bukti (${videos.length})',
              style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
            ),
          ],
        ),
      );
      children.add(const SizedBox(height: 12));
      children.add(
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
            crossAxisCount: 2, crossAxisSpacing: 8, mainAxisSpacing: 8, childAspectRatio: 1.0,
          ),
          itemCount: videos.length,
          itemBuilder: (context, index) {
            final url = _buildImageUrl(videos[index].toString());
            return GestureDetector(
              onTap: () => _showVideoModal(context, url),
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.grey[300]!),
                  color: Colors.black,
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    const Icon(Icons.play_circle_filled, color: Colors.white, size: 48),
                    Positioned(
                      bottom: 8, left: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                        decoration: BoxDecoration(color: Colors.black.withValues(alpha: 0.7), borderRadius: BorderRadius.circular(4)),
                        child: Text('Video ${index + 1}', style: const TextStyle(color: Colors.white, fontSize: 10)),
                      ),
                    ),
                  ],
                ),
              ),
            );
          },
        ),
      );
      children.add(const SizedBox(height: 16));
    }

    final notesText = [
      if (data['return_reason'] != null && data['return_reason'].toString().isNotEmpty && data['return_reason'] != '-')
        'Alasan: ${data['return_reason']}',
      if (returnNotes.isNotEmpty) returnNotes,
    ].join('\n\n');

    if (notesText.isNotEmpty) {
      children.add(
        Text(
          'Catatan Return',
          style: theme.textTheme.titleSmall?.copyWith(fontWeight: FontWeight.w600),
        ),
      );
      children.add(const SizedBox(height: 8));
      children.add(
        Container(
          width: double.infinity,
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(color: Colors.grey[100], borderRadius: BorderRadius.circular(8)),
          child: Text(notesText, style: const TextStyle(fontSize: 12)),
        ),
      );
    }

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: children),
      ),
    );
  }

  Widget _buildInfoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: Colors.grey[700]),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
            ),
          ),
        ],
      ),
    );
  }
}

class VideoPlayerWidget extends StatefulWidget {
  final String videoUrl;

  const VideoPlayerWidget({super.key, required this.videoUrl});

  @override
  State<VideoPlayerWidget> createState() => _VideoPlayerWidgetState();
}

class _VideoPlayerWidgetState extends State<VideoPlayerWidget> {
  late VideoPlayerController _videoPlayerController;
  ChewieController? _chewieController;
  bool _hasError = false;
  String _errorMessage = "";

  @override
  void initState() {
    super.initState();
    _initializePlayer();
  }

  Future<void> _initializePlayer() async {
    try {
      debugPrint('🎬 [VideoPlayer] Initializing with URL: ${widget.videoUrl}');
      
      // Validasi URL
      final uri = Uri.tryParse(widget.videoUrl);
      if (widget.videoUrl.isEmpty || uri == null || !uri.hasScheme) {
        throw Exception('URL video tidak valid');
      }
      
      _videoPlayerController = VideoPlayerController.networkUrl(
        Uri.parse(widget.videoUrl),
        httpHeaders: {
          'User-Agent': 'Mozilla/5.0',
        },
      );
      
      // Add error listener untuk menangkap error dari platform
      _videoPlayerController.addListener(() {
        if (_videoPlayerController.value.hasError) {
          final error = _videoPlayerController.value.errorDescription;
          debugPrint('❌ [VideoPlayer] Controller error: $error');
          if (mounted) {
            setState(() {
              _hasError = true;
              _errorMessage = error ?? 'Terjadi kesalahan saat memutar video';
            });
          }
        }
      });
      
      // Initialize dengan timeout
      await _videoPlayerController.initialize().timeout(
        const Duration(seconds: 15),
        onTimeout: () {
          throw Exception('Timeout: Gagal memuat video (lebih dari 15 detik)');
        },
      );
      
      // Cek apakah video berhasil di-initialize
      if (!_videoPlayerController.value.isInitialized) {
        throw Exception('Video gagal di-initialize');
      }
      
      _chewieController = ChewieController(
        videoPlayerController: _videoPlayerController,
        autoPlay: false, // Set false untuk menghindari auto play yang bisa menyebabkan error
        looping: false,
        aspectRatio: _videoPlayerController.value.aspectRatio,
        placeholder: Container(
          color: Colors.black,
          child: const Center(child: CircularProgressIndicator()),
        ),
        errorBuilder: (context, errorMessage) {
          debugPrint('❌ [Chewie] Error builder: $errorMessage');
          return Center(
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                const Icon(Icons.error_outline, color: Colors.red, size: 42),
                const SizedBox(height: 12),
                Text(
                  'Gagal memutar video\n\n$errorMessage',
                  style: const TextStyle(color: Colors.white, fontSize: 12),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 12),
                ElevatedButton(
                  onPressed: () {
                    // Reset state dan retry initialize
                    if (mounted) {
                      setState(() {
                        _hasError = false;
                        _errorMessage = "";
                      });
                    }
                    _videoPlayerController.dispose();
                    _chewieController?.dispose();
                    _initializePlayer();
                  },
                  child: const Text('Coba Lagi'),
                ),
              ],
            ),
          );
        },
      );
      if (mounted) setState(() {});
    } catch (e) {
      debugPrint('❌ [VideoPlayer] Error: $e');
      String errorMsg = 'Gagal memutar video';
      if (e.toString().contains('MediacodecVideoRender') || 
          e.toString().contains('VidioError') ||
          e.toString().contains('codec')) {
        errorMsg = 'Format video tidak didukung atau video corrupt.\nSilakan coba video lain atau hubungi admin.';
      } else if (e.toString().contains('Timeout')) {
        errorMsg = 'Video terlalu lama dimuat. Periksa koneksi internet Anda.';
      } else {
        errorMsg = e.toString();
      }
      
      if (mounted) {
        setState(() {
          _hasError = true;
          _errorMessage = errorMsg;
        });
      }
    }
  }

  @override
  void dispose() {
    _videoPlayerController.dispose();
    _chewieController?.dispose();
    super.dispose();
  }

  Future<void> _openVideoInBrowser() async {
    final uri = Uri.parse(widget.videoUrl);
    if (await canLaunchUrl(uri)) {
      await launchUrl(uri, mode: LaunchMode.externalApplication);
    } else {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Tidak dapat membuka video di browser')),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_hasError) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              const Icon(Icons.error_outline, color: Colors.red, size: 48),
              const SizedBox(height: 16),
              const Text(
                'Gagal memutar video',
                style: TextStyle(color: Colors.white, fontWeight: FontWeight.bold),
                textAlign: TextAlign.center,
              ),
              const SizedBox(height: 12),
              Container(
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Colors.amber.shade50,
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.amber.shade200),
                ),
                child: Text(
                  'Video tidak dapat diputar di aplikasi.\nCoba buka di browser atau video player eksternal.',
                  style: TextStyle(
                    color: Colors.amber.shade900,
                    fontSize: 12,
                  ),
                  textAlign: TextAlign.center,
                ),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  ElevatedButton.icon(
                    onPressed: () {
                      if (mounted) {
                        setState(() {
                          _hasError = false;
                          _errorMessage = "";
                        });
                      }
                      _videoPlayerController.dispose();
                      _chewieController?.dispose();
                      _initializePlayer();
                    },
                    icon: const Icon(Icons.refresh),
                    label: const Text('Coba Lagi'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.blue,
                      foregroundColor: Colors.white,
                    ),
                  ),
                  const SizedBox(width: 12),
                  ElevatedButton.icon(
                    onPressed: _openVideoInBrowser,
                    icon: const Icon(Icons.open_in_browser),
                    label: const Text('Buka di Browser'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: Colors.green,
                      foregroundColor: Colors.white,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text(
                'URL: ${widget.videoUrl}',
                style: const TextStyle(color: Colors.white70, fontSize: 9),
                textAlign: TextAlign.center,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
              ),
            ],
          ),
        ),
      );
    }

    if (_chewieController != null && _chewieController!.videoPlayerController.value.isInitialized) {
      return Chewie(controller: _chewieController!);
    } else {
      return const Center(
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            CircularProgressIndicator(color: Colors.white),
            SizedBox(height: 12),
            Text('Loading video...', style: TextStyle(color: Colors.white, fontSize: 12)),
          ],
        ),
      );
    }
  }
}
