import 'package:flutter/material.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'package:dio/dio.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import 'package:video_player/video_player.dart';
import 'package:chewie/chewie.dart';
import 'package:url_launcher/url_launcher.dart';

class DriverInspectionDetailScreen extends StatefulWidget {
  final String tripId;

  const DriverInspectionDetailScreen({super.key, required this.tripId});

  @override
  State<DriverInspectionDetailScreen> createState() =>
      _DriverInspectionDetailScreenState();
}

class _DriverInspectionDetailScreenState
    extends State<DriverInspectionDetailScreen> {
  bool _loading = true;
  Map<String, dynamic>? _data;
  String? _error;
  String? _userRole;
  bool _actionLoading = false;
  final TextEditingController _rejectReasonController = TextEditingController();

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadInspectionData();
    _loadUserRole();
    _setupSocketListeners();
  }

  Widget _buildInspectionSection({
    required ThemeData theme,
    required List<dynamic> photos,
    required List<dynamic> videos,
    required Map<String, dynamic> checkedItems,
    required List<dynamic> mobilBarang,
    required String inspectionNotes,
    required String status,
    required Color statusColor,
    Map<String, dynamic> barangQuantities = const {},
    Map<String, dynamic> barangNotes = const {},
  }) {
    final List<Widget> children = [];
    children.add(
      Text(
        'Data Inspeksi',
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

    if (photos.isNotEmpty) {
      children.add(
        Row(
          children: [
            const Icon(Icons.camera_alt, color: Colors.blue, size: 20),
            const SizedBox(width: 8),
            Text(
              'Foto Inspeksi (${photos.length})',
              style: theme.textTheme.titleSmall?.copyWith(
                fontWeight: FontWeight.w600,
              ),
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
            crossAxisCount: 2,
            crossAxisSpacing: 8,
            mainAxisSpacing: 8,
            childAspectRatio: 1.0,
          ),
          itemCount: photos.length,
          itemBuilder: (context, index) {
            final photo = photos[index].toString();
            final photoUrl = _buildImageUrl(photo);
            return GestureDetector(
              onTap: () => _showPhotoModal(context, photoUrl),
              child: Container(
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.grey[300]!),
                  color: Colors.grey[100],
                ),
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(8),
                  child: Image.network(
                    photoUrl,
                    fit: BoxFit.contain,
                    width: double.infinity,
                    height: double.infinity,
                    errorBuilder: (context, error, stackTrace) {
                      return Container(
                        color: Colors.grey[300],
                        child: const Icon(Icons.broken_image, size: 48),
                      );
                    },
                  ),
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
              'Video Inspeksi (${videos.length})',
              style: theme.textTheme.titleSmall?.copyWith(
                fontWeight: FontWeight.w600,
              ),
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
            crossAxisCount: 2,
            crossAxisSpacing: 8,
            mainAxisSpacing: 8,
            childAspectRatio: 1.0,
          ),
          itemCount: videos.length,
          itemBuilder: (context, index) {
            final video = videos[index].toString();
            final videoUrl = _buildImageUrl(video);
            return GestureDetector(
              onTap: () => _showVideoModal(context, videoUrl),
              child: Container(
                height: 150,
                decoration: BoxDecoration(
                  borderRadius: BorderRadius.circular(8),
                  border: Border.all(color: Colors.grey[300]!),
                  color: Colors.black,
                ),
                child: Stack(
                  alignment: Alignment.center,
                  children: [
                    const Icon(
                      Icons.play_circle_filled,
                      color: Colors.white,
                      size: 48,
                    ),
                    Positioned(
                      bottom: 8,
                      left: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 2,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: 0.7),
                          borderRadius: BorderRadius.circular(4),
                        ),
                        child: Text(
                          'Video ${index + 1}',
                          style: const TextStyle(
                            color: Colors.white,
                            fontSize: 10,
                          ),
                        ),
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

    if (mobilBarang.isNotEmpty) {
      children.add(
        Row(
          children: [
            const Icon(Icons.check_circle, color: Colors.green, size: 20),
            const SizedBox(width: 8),
            Text(
              'Checklist Barang',
              style: theme.textTheme.titleSmall?.copyWith(
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      );
      children.add(const SizedBox(height: 12));
      children.addAll(
        mobilBarang.asMap().entries.map((entry) {
          final index = entry.key;
          final item = entry.value;
          final itemName = item is String
              ? item
              : (item is Map ? item['nama']?.toString() ?? 'Barang' : 'Barang');
          final itemJumlah = item is Map ? item['jumlah'] : null;
          final isChecked = checkedItems[index.toString()] == true;
          final editedQtyRaw = barangQuantities[index.toString()];
          final noteRaw = barangNotes[index.toString()];
          final hasEditedQty =
              !isChecked &&
              editedQtyRaw != null &&
              editedQtyRaw.toString().trim().isNotEmpty;
          final hasNote =
              noteRaw != null && noteRaw.toString().trim().isNotEmpty;
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Row(
              children: [
                Icon(
                  isChecked ? Icons.check : Icons.close,
                  color: isChecked ? Colors.green : Colors.red,
                  size: 16,
                ),
                const SizedBox(width: 8),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '$itemName${itemJumlah != null ? ' ($itemJumlah)' : ''}',
                        style: TextStyle(
                          color: isChecked
                              ? Colors.green[700]
                              : Colors.grey[600],
                          fontSize: 12,
                        ),
                      ),
                      if (hasEditedQty || hasNote) ...[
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
                              if (hasEditedQty)
                                RichText(
                                  text: TextSpan(
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: Colors.black87,
                                    ),
                                    children: [
                                      const TextSpan(text: 'Jumlah Aktual: '),
                                      TextSpan(
                                        text: editedQtyRaw.toString(),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w700,
                                          color: Colors.red,
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              if (hasNote) ...[
                                if (hasEditedQty) const SizedBox(height: 6),
                                RichText(
                                  text: TextSpan(
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: Colors.black87,
                                    ),
                                    children: [
                                      const TextSpan(text: 'Catatan: '),
                                      TextSpan(
                                        text: noteRaw.toString(),
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w500,
                                        ),
                                      ),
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

    if (inspectionNotes.isNotEmpty) {
      children.add(
        Text(
          'Catatan Inspeksi',
          style: theme.textTheme.titleSmall?.copyWith(
            fontWeight: FontWeight.w600,
          ),
        ),
      );
      children.add(const SizedBox(height: 8));
      children.add(
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: Colors.grey[100],
            borderRadius: BorderRadius.circular(8),
          ),
          child: Text(inspectionNotes, style: const TextStyle(fontSize: 12)),
        ),
      );
      children.add(const SizedBox(height: 16));
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Card(
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: children,
            ),
          ),
        ),
        const SizedBox(height: 16),
        if (status == 'Pending' && _canCoordinate())
          Row(
            children: [
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: _actionLoading ? null : _approveInspection,
                  icon: const Icon(Icons.check),
                  label: const Text('Accept'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.green,
                    foregroundColor: Colors.white,
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ElevatedButton.icon(
                  onPressed: _actionLoading ? null : _showRejectDialog,
                  icon: const Icon(Icons.cancel),
                  label: const Text('Reject'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: Colors.red,
                    foregroundColor: Colors.white,
                  ),
                ),
              ),
            ],
          ),
      ],
    );
  }

  @override
  void dispose() {
    SocketService.off('inspection-updated');
    SocketService.off('new-notification');
    _rejectReasonController.dispose();
    super.dispose();
  }

  void _setupSocketListeners() {
    SocketService.on('inspection-updated', (data) {
      if (mounted) {
        _loadInspectionData();
      }
    });

    SocketService.on('new-notification', (notification) {
      if (mounted) {
        final type = notification?['type']?.toString() ?? '';
        if (type == 'inspection_rejected' ||
            type == 'inspection_pending' ||
            type == 'inspection_approved') {
          _loadInspectionData();
        }
      }
    });
  }

  Future<void> _loadUserRole() async {
    try {
      final res = await dio.get('/me');
      if (mounted) {
        setState(() {
          _userRole = res.data?['role']?.toString();
        });
      }
    } catch (_) {}
  }

  Future<void> _loadInspectionData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/driver/inspection/${widget.tripId}');
      if (mounted) {
        if (res.data is Map && res.data['success'] == true) {
          setState(() {
            _data = res.data['data'];
            _loading = false;
          });
        } else {
          setState(() {
            _error = 'Data inspeksi tidak tersedia';
            _loading = false;
          });
        }
      }
    } catch (e) {
      debugPrint('Error loading inspection data: $e');
      if (mounted) {
        setState(() {
          _error = e.toString();
          _loading = false;
        });
      }
    }
  }

  String _getInspectionStatus() {
    if (_data == null || _data!['inspectionData'] == null) {
      return 'Tidak Ada Data';
    }
    final status = (_data!['inspectionData']?['inspection_status'] ?? '')
        .toString()
        .toLowerCase();
    if (status == 'approved') return 'Approved';
    if (status == 'rejected') return 'Rejected';
    if (status == 'pending') return 'Pending';
    return 'Tidak Diketahui';
  }

  Color _getInspectionStatusColor(String status) {
    switch (status.toLowerCase()) {
      case 'approved':
        return Colors.green;
      case 'rejected':
        return Colors.red;
      case 'pending':
        return Colors.orange;
      default:
        return Colors.grey;
    }
  }

  bool _canCoordinate() {
    final r = (_userRole ?? '').toLowerCase();
    return r == 'cars coordinator' ||
        r == 'administrator' ||
        r == 'superadmin' ||
        r == 'human resource development';
  }

  Future<void> _approveInspection() async {
    if (_actionLoading) return;
    setState(() => _actionLoading = true);
    try {
      Response? res;
      final endpoints = [
        '/driver/inspection/${widget.tripId}/approve',
        '/driver/coordinator/inspection/${widget.tripId}/approve',
        '/inspection/${widget.tripId}/approve',
      ];
      for (final ep in endpoints) {
        try {
          res = await dio.post(ep);
          break;
        } catch (e) {
          final msg = e.toString().toLowerCase();
          if (!(msg.contains('404') || msg.contains('not found'))) {
            rethrow;
          }
        }
      }
      if (res == null) {
        throw Exception('Endpoint approve tidak tersedia');
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              res.data?['message']?.toString() ?? 'Inspeksi disetujui',
            ),
          ),
        );
        await _loadInspectionData();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal menyetujui inspeksi: $e')),
        );
      }
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  Future<void> _rejectInspection() async {
    if (_actionLoading) return;
    final reason = _rejectReasonController.text.trim();
    if (reason.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Alasan penolakan harus diisi')),
      );
      return;
    }
    setState(() => _actionLoading = true);
    try {
      Response? res;
      final endpoints = [
        '/driver/inspection/${widget.tripId}/reject',
        '/driver/coordinator/inspection/${widget.tripId}/reject',
        '/inspection/${widget.tripId}/reject',
      ];
      for (final ep in endpoints) {
        try {
          res = await dio.post(ep, data: {'rejectionReason': reason});
          break;
        } catch (e) {
          final msg = e.toString().toLowerCase();
          if (!(msg.contains('404') || msg.contains('not found'))) {
            rethrow;
          }
        }
      }
      if (res == null) {
        throw Exception('Endpoint reject tidak tersedia');
      }
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              res.data?['message']?.toString() ?? 'Inspeksi ditolak',
            ),
          ),
        );
        _rejectReasonController.clear();
        await _loadInspectionData();
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(
          context,
        ).showSnackBar(SnackBar(content: Text('Gagal menolak inspeksi: $e')));
      }
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  Future<void> _showRejectDialog() async {
    await showDialog<void>(
      context: context,
      barrierDismissible: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setLocalState) {
          return Dialog(
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(20),
            ),
            backgroundColor: const Color(0xFFF7F8F5),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Container(
                        width: 44,
                        height: 44,
                        decoration: BoxDecoration(
                          color: Colors.red.shade50,
                          borderRadius: BorderRadius.circular(22),
                        ),
                        child: Icon(
                          Icons.close,
                          color: Colors.red.shade700,
                          size: 24,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Reject Reason',
                              style: Theme.of(context).textTheme.titleMedium
                                  ?.copyWith(fontWeight: FontWeight.w700),
                            ),
                            Text(
                              'Berikan alasan penolakan yang jelas',
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(color: Colors.grey[600]),
                            ),
                          ],
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.of(ctx).pop(),
                        padding: EdgeInsets.zero,
                        constraints: const BoxConstraints(),
                      ),
                    ],
                  ),
                  const SizedBox(height: 18),
                  TextField(
                    controller: _rejectReasonController,
                    maxLines: 4,
                    maxLength: 500,
                    onChanged: (_) {
                      // ValueListenableBuilder akan handle rebuild otomatis
                      setLocalState(() {});
                    },
                    decoration: InputDecoration(
                      filled: true,
                      fillColor: Colors.white,
                      hintText: 'Masukkan alasan penolakan...',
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
                        borderSide: BorderSide(
                          color: Colors.red.shade400,
                          width: 2,
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    '${_rejectReasonController.text.length}/500 karakter',
                    style: Theme.of(
                      context,
                    ).textTheme.bodySmall?.copyWith(color: Colors.grey[600]),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    padding: const EdgeInsets.all(12),
                    decoration: BoxDecoration(
                      color: Colors.amber.shade50,
                      border: Border.all(color: Colors.amber.shade200),
                      borderRadius: BorderRadius.circular(10),
                    ),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(
                          Icons.info_outline,
                          color: Colors.amber.shade700,
                          size: 20,
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: Text(
                            'Alasan penolakan akan dikirim ke pengemudi melalui notifikasi.',
                            style: TextStyle(
                              color: Colors.amber.shade900,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),
                  Row(
                    children: [
                      Expanded(
                        child: TextButton(
                          onPressed: () => Navigator.of(ctx).pop(),
                          style: TextButton.styleFrom(
                            foregroundColor: const Color(0xFF2E7D32),
                            padding: const EdgeInsets.symmetric(vertical: 12),
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(20),
                            ),
                          ),
                          child: const Text('Cancel'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: ValueListenableBuilder<TextEditingValue>(
                          valueListenable: _rejectReasonController,
                          builder: (context, value, child) {
                            final isEmpty = value.text.trim().isEmpty;
                            return ElevatedButton(
                              onPressed: isEmpty
                                  ? null
                                  : () {
                                      Navigator.of(ctx).pop();
                                      _rejectInspection();
                                    },
                              style: ElevatedButton.styleFrom(
                                backgroundColor: Colors.red.shade700,
                                foregroundColor: Colors.white,
                                shape: RoundedRectangleBorder(
                                  borderRadius: BorderRadius.circular(22),
                                ),
                                padding: const EdgeInsets.symmetric(vertical: 12),
                              ),
                              child: const Text('Reject'),
                            );
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  String _formatDate(String? dateString) {
    if (dateString == null || dateString.isEmpty) return '-';
    try {
      final date = DateTime.parse(dateString).toLocal();
      final day = date.day.toString().padLeft(2, '0');
      final monthNames = [
        'Januari',
        'Februari',
        'Maret',
        'April',
        'Mei',
        'Juni',
        'Juli',
        'Agustus',
        'September',
        'Oktober',
        'November',
        'Desember',
      ];
      final month = monthNames[date.month - 1];
      final year = date.year;
      final hour = date.hour.toString().padLeft(2, '0');
      final minute = date.minute.toString().padLeft(2, '0');
      return '$day $month $year $hour:$minute';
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
    String subfolder = 'inspections'; // Default untuk halaman ini
    if (normalizedPath.startsWith('return_')) {
      subfolder = 'returns';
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

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);

    if (_loading) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Inspeksi'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
        ),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (_error != null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Inspeksi'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ),
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.error_outline, size: 64, color: Colors.grey[400]),
              const SizedBox(height: 16),
              Text(_error!, style: theme.textTheme.bodyLarge),
              const SizedBox(height: 16),
              ElevatedButton(
                onPressed: _loadInspectionData,
                child: const Text('Coba Lagi'),
              ),
            ],
          ),
        ),
      );
    }

    if (_data == null || _data!['trip'] == null) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Inspeksi'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ),
        body: const Center(child: Text('Data tidak ditemukan')),
      );
    }

    final trip = _data!['trip'] as Map<String, dynamic>;
    final inspection = _data!['inspectionData'] as Map<String, dynamic>?;

    if (inspection == null || inspection.isEmpty) {
      return Scaffold(
        appBar: AppBar(
          title: const Text('Detail Inspeksi'),
          backgroundColor: const Color(0xFF219150),
          foregroundColor: Colors.white,
          leading: IconButton(
            icon: const Icon(Icons.arrow_back),
            onPressed: () => Navigator.of(context).pop(),
          ),
        ),
        body: Center(
          child: Column(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(Icons.info_outline, size: 64, color: Colors.grey[400]),
              const SizedBox(height: 16),
              Text(
                'Inspeksi belum dilakukan',
                style: theme.textTheme.bodyLarge,
              ),
            ],
          ),
        ),
      );
    }

    final photos = (inspection['photos'] as List<dynamic>?) ?? [];
    final videos = (inspection['videos'] as List<dynamic>?) ?? [];
    final checkedItems =
        (inspection['checkedItems'] as Map<String, dynamic>?) ?? {};
    final mobilBarang = (inspection['mobilBarang'] as List<dynamic>?) ?? [];
    final inspectionNotes = inspection['inspectionNotes']?.toString() ?? '';
    final barangQuantities =
        (inspection['barangQuantities'] as Map<String, dynamic>?) ?? {};
    final barangNotes =
        (inspection['barangNotes'] as Map<String, dynamic>?) ?? {};
    final status = _getInspectionStatus();
    final statusColor = _getInspectionStatusColor(status);

    return Scaffold(
      appBar: AppBar(
        title: const Text('Detail Inspeksi'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
        leading: IconButton(
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.of(context).pop(),
        ),
      ),
      body: RefreshIndicator(
        onRefresh: _loadInspectionData,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (trip['mobil'] != null && trip['mobil']?['url'] != null) ...[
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
                            _buildImageUrl(trip['mobil']['url']),
                            fit: BoxFit.contain,
                            width: double.infinity,
                            height: 250,
                            errorBuilder: (context, error, stackTrace) {
                              return Container(
                                height: 250,
                                color: Colors.grey[300],
                                child: Center(
                                  child: Text(
                                    trip['mobil']?['nama']?[0]?.toUpperCase() ??
                                        'M',
                                    style: const TextStyle(
                                      fontSize: 64,
                                      fontWeight: FontWeight.bold,
                                      color: Colors.white,
                                    ),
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
              // Car Details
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
                      _buildDetailRow(
                        'Nama Mobil',
                        trip['mobil']?['nama'] ?? '-',
                      ),
                      _buildDetailRow('Merek', trip['mobil']?['merk'] ?? '-'),
                      _buildDetailRow('Tipe', trip['mobil']?['tipe'] ?? '-'),
                      _buildDetailRow(
                        'Nomor Polisi',
                        trip['mobil']?['no_polisi'] ?? '-',
                      ),
                      _buildDetailRow(
                        'Tahun',
                        trip['mobil']?['tahun']?.toString() ?? '-',
                      ),
                      _buildDetailRow('Warna', trip['mobil']?['warna'] ?? '-'),
                      _buildDetailRow(
                        'Kapasitas Kursi',
                        '${trip['mobil']?['kapasitas_kursi'] ?? '-'} kursi',
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),
              // Trip Details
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
                      _buildDetailRow('Peminjam', trip['user']?['name'] ?? '-'),
                      _buildDetailRow(
                        'Pengemudi',
                        trip['driver']?['name'] ?? '-',
                      ),
                      _buildDetailRow('Keperluan', trip['purpose'] ?? '-'),
                      _buildDetailRow('Tujuan', trip['destination'] ?? '-'),
                      _buildDetailRow(
                        'Waktu Pinjam',
                        _formatDate(trip['borrowed_at_plan']),
                      ),
                      _buildDetailRow(
                        'Waktu Kembali',
                        _formatDate(trip['returned_at_plan']),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 24),
              _buildInspectionSection(
                theme: theme,
                photos: photos,
                videos: videos,
                checkedItems: checkedItems,
                mobilBarang: mobilBarang,
                inspectionNotes: inspectionNotes,
                status: status,
                statusColor: statusColor,
                barangQuantities: barangQuantities,
                barangNotes: barangNotes,
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildDetailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 120,
            child: Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: Colors.grey[700],
              ),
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

  void _showPhotoModal(BuildContext context, String photoUrl) {
    showDialog(
      context: context,
      builder: (context) => Dialog(
        backgroundColor: Colors.transparent,
        child: Stack(
          children: [
            Center(
              child: Image.network(
                photoUrl,
                fit: BoxFit.contain,
                errorBuilder: (context, error, stackTrace) {
                  return const Icon(Icons.broken_image, size: 100);
                },
              ),
            ),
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
                child: Column(
                  children: [
                    Text(
                      'Video tidak dapat diputar di aplikasi.\nCoba buka di browser atau video player eksternal.',
                      style: TextStyle(
                        color: Colors.amber.shade900,
                        fontSize: 12,
                      ),
                      textAlign: TextAlign.center,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  ElevatedButton.icon(
                    onPressed: () {
                      // Retry initialize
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
