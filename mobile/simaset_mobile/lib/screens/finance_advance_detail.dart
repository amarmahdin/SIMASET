import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import 'dart:convert' as convert;
import 'package:flutter/foundation.dart';
import 'dart:io';
import 'package:image_picker/image_picker.dart';
import 'package:dio/dio.dart';
import '../services/media_compression_service.dart';

class FinanceAdvanceDetailScreen extends StatefulWidget {
  final String advanceId;
  const FinanceAdvanceDetailScreen({super.key, required this.advanceId});

  @override
  State<FinanceAdvanceDetailScreen> createState() =>
      _FinanceAdvanceDetailScreenState();
}

class _FinanceAdvanceDetailScreenState
    extends State<FinanceAdvanceDetailScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _advance;
  bool _actionLoading = false;
  final TextEditingController _approvedAmountCtl = TextEditingController();
  final TextEditingController _partialApprovalReasonCtl = TextEditingController();
  final TextEditingController _rejectReasonCtl = TextEditingController();
  final ImagePicker _picker = ImagePicker();
  final List<XFile> _transferProofs = [];

  Widget _infoRow(String label, String value, {Color? valueColor}) {
    final vc = valueColor ?? Colors.grey[900];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: TextStyle(
            fontSize: 12,
            color: Colors.grey[600],
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            fontSize: 15,
            fontWeight: FontWeight.w600,
            color: vc,
          ),
        ),
      ],
    );
  }

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _loadDetail();
  }

  Future<void> _loadDetail() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/finance/advance/${widget.advanceId}');
      Map<String, dynamic>? data;
      if (res.data is Map) {
        data = (res.data['data'] ?? res.data) as Map<String, dynamic>;
      }
      setState(() {
        _advance = data;
        _loading = false;
        final ra = _advance?['requested_amount'];
        num n = 0;
        if (ra is num) {
          n = ra;
        } else if (ra is String) {
          n = num.tryParse(ra) ?? 0;
        }
        final digits = n.toInt().toString();
        _approvedAmountCtl.text = _formatThousands(digits);
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  Future<void> _pickTransferProofs() async {
    try {
      final files = await _picker.pickMultiImage(
        imageQuality: 85,
        maxWidth: 1920,
        maxHeight: 1080,
      );
      if (files.isNotEmpty) {
        setState(() {
          _transferProofs.addAll(files);
        });
      }
    } catch (_) {}
  }

  Future<void> _captureTransferProof() async {
    try {
      final photo = await _picker.pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
        maxWidth: 1920,
        maxHeight: 1080,
      );
      if (photo != null) {
        setState(() {
          _transferProofs.add(photo);
        });
      }
    } catch (_) {}
  }

  void _showPickProofOptions() {
    showModalBottomSheet(
      context: context,
      builder: (ctx) {
        return SafeArea(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ListTile(
                leading: const Icon(Icons.photo_library),
                title: const Text('Pilih dari Galeri'),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _pickTransferProofs();
                },
              ),
              ListTile(
                leading: const Icon(Icons.camera_alt),
                title: const Text('Ambil dari Kamera'),
                onTap: () async {
                  Navigator.pop(ctx);
                  await _captureTransferProof();
                },
              ),
            ],
          ),
        );
      },
    );
  }

  Future<void> _approveAdvance() async {
    if (_advance == null) return;
    final amtStr = _approvedAmountCtl.text.trim();
    final amtNum =
        num.tryParse(amtStr.replaceAll('.', '').replaceAll(',', '')) ?? 0;
    if (amtNum <= 0) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Jumlah approval tidak valid')),
      );
      return;
    }
    if (_transferProofs.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Bukti transfer wajib diupload')),
      );
      return;
    }
    
    // Validate partial approval reason if amount differs
    final requestedAmount = num.tryParse((_advance!['requested_amount'] ?? 0).toString()) ?? 0;
    final isPartialApproval = amtNum != requestedAmount;
    if (isPartialApproval && _partialApprovalReasonCtl.text.trim().isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan')),
      );
      return;
    }
    setState(() => _actionLoading = true);
    try {
      final form = FormData();
      for (final f in _transferProofs) {
        final original = File(f.path);
        final compressed = await MediaCompressionService.compressImage(
          original,
        );
        form.files.add(
          MapEntry(
            'transferProof',
            await MultipartFile.fromFile(
              compressed.path,
              filename: compressed.path.split('/').last,
            ),
          ),
        );
      }
      form.fields.add(MapEntry('approvedAmount', amtNum.toInt().toString()));
      if (isPartialApproval && _partialApprovalReasonCtl.text.trim().isNotEmpty) {
        form.fields.add(MapEntry('partial_approval_reason', _partialApprovalReasonCtl.text.trim()));
      }
      final res = await dio.put(
        '/finance/advance/${widget.advanceId}/approve',
        data: form,
        options: Options(headers: {'Content-Type': 'multipart/form-data'}),
      );
      if (!mounted) return;
      if (res.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Advance berhasil disetujui')),
        );
        setState(() {
          _transferProofs.clear();
          _approvedAmountCtl.clear();
          _partialApprovalReasonCtl.clear();
        });
        await _loadDetail();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text('Gagal menyetujui: ${res.statusMessage ?? ''}'),
          ),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Error: $e')));
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  Future<void> _rejectAdvance() async {
    if (_advance == null) return;
    final reason = _rejectReasonCtl.text.trim();
    if (reason.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Alasan penolakan harus diisi')),
      );
      return;
    }
    setState(() => _actionLoading = true);
    try {
      final res = await dio.put(
        '/finance/advance/${widget.advanceId}/reject',
        data: {'reason': reason},
      );
      if (!mounted) return;
      if (res.statusCode == 200) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Advance berhasil ditolak')),
        );
        setState(() {
          _rejectReasonCtl.clear();
        });
        await _loadDetail();
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Gagal menolak: ${res.statusMessage ?? ''}')),
        );
      }
    } catch (e) {
      if (!mounted) return;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text('Error: $e')));
    } finally {
      if (mounted) setState(() => _actionLoading = false);
    }
  }

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}';
  }

  String _formatThousands(String digits) {
    final clean = digits.replaceAll(RegExp(r'[^0-9]'), '');
    if (clean.isEmpty) return '';
    final formatted = NumberFormat('#,###').format(int.parse(clean));
    return formatted.replaceAll(',', '.');
  }

  String _fmtDateLong(DateTime d) {
    const months = [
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
    return '${d.day} ${months[d.month - 1]} ${d.year}';
  }

  void _openImageViewer(String imageUrl) {
    showDialog(
      context: context,
      barrierColor: Colors.black87,
      barrierDismissible: true,
      builder: (ctx) {
        return Dialog(
          backgroundColor: Colors.transparent,
          insetPadding: EdgeInsets.zero,
          child: Stack(
            children: [
              Positioned(
                top: 16,
                right: 16,
                child: Container(
                  decoration: BoxDecoration(
                    color: Colors.black.withValues(alpha: 0.4),
                    borderRadius: BorderRadius.circular(20),
                  ),
                  child: IconButton(
                    icon: const Icon(
                      Icons.close,
                      color: Colors.white,
                      size: 28,
                    ),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                ),
              ),
              Center(
                child: InteractiveViewer(
                  minScale: 0.5,
                  maxScale: 4.0,
                  child: Image.network(
                    imageUrl,
                    fit: BoxFit.contain,
                    loadingBuilder: (context, child, loadingProgress) {
                      if (loadingProgress == null) {
                        return child;
                      }
                      return const Center(
                        child: CircularProgressIndicator(
                          valueColor: AlwaysStoppedAnimation<Color>(
                            Colors.white,
                          ),
                        ),
                      );
                    },
                    errorBuilder: (context, error, stackTrace) {
                      return const Center(
                        child: Icon(
                          Icons.error_outline,
                          color: Colors.white,
                          size: 48,
                        ),
                      );
                    },
                  ),
                ),
              ),
            ],
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final statusStr = (_advance?['status'] ?? '').toString().toLowerCase();
    return Scaffold(
      appBar: AppBar(
        title: const Text('Detail Advance'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : _advance == null
          ? const Center(child: Text('Data tidak tersedia'))
          : RefreshIndicator(
              onRefresh: _loadDetail,
              child: SingleChildScrollView(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Informasi Detail',
                      style: theme.textTheme.titleLarge?.copyWith(
                        fontWeight: FontWeight.bold,
                        color: Colors.grey[800],
                      ),
                    ),
                    const SizedBox(height: 12),
                    Card(
                      elevation: 2,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _infoRow(
                              'Judul Pengajuan',
                              (_advance!['title'] ?? '-').toString(),
                            ),
                            const Divider(height: 24),
                            _infoRow(
                              'Mengajukan',
                              _advance!['requester']?['name']?.toString() ??
                                  '-',
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                num amt = 0;
                                final v =
                                    _advance!['requested_amount'] ??
                                    _advance!['amount'];
                                if (v is num) {
                                  amt = v;
                                } else if (v is String) {
                                  amt = num.tryParse(v) ?? 0;
                                }
                                return _infoRow(
                                  'Jumlah Diajukan',
                                  _fmtCurrency(amt),
                                  valueColor: Colors.green[700],
                                );
                              },
                            ),
                            if (_advance!['approved_amount'] != null) ...[
                              const Divider(height: 24),
                              Builder(
                                builder: (_) {
                                  num approved = 0;
                                  final v = _advance!['approved_amount'] ?? 0;
                                  if (v is num) {
                                    approved = v;
                                  } else if (v is String) {
                                    approved = num.tryParse(v) ?? 0;
                                  }
                                  return _infoRow(
                                    'Jumlah yang di Setujui',
                                    _fmtCurrency(approved),
                                    valueColor: Colors.green[700],
                                  );
                                },
                              ),
                            ],
                            const Divider(height: 24),
                            _infoRow(
                              'Deskripsi',
                              (_advance!['description'] ?? '-').toString(),
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                final dateStr =
                                    (_advance!['created_at'] ??
                                            _advance!['createdAt'] ??
                                            '')
                                        .toString();
                                String dt = '-';
                                if (dateStr.isNotEmpty) {
                                  try {
                                    final d = DateTime.parse(dateStr).toLocal();
                                    final hh = d.hour.toString().padLeft(
                                      2,
                                      '0',
                                    );
                                    final mm = d.minute.toString().padLeft(
                                      2,
                                      '0',
                                    );
                                    dt = '${_fmtDateLong(d)} $hh:$mm';
                                  } catch (_) {}
                                }
                                return _infoRow('Tanggal Pengajuan', dt);
                              },
                            ),
                            const Divider(height: 24),
                            if (statusStr == 'approved') ...[
                              _infoRow(
                                'Disetujui Oleh',
                                (_advance!['approver']?['name'] ?? '-')
                                    .toString(),
                              ),
                              // Show selisih and alasan pemotongan if amount differs
                              Builder(
                                builder: (_) {
                                  num approved = 0;
                                  num requested = 0;
                                  final approvedVal = _advance!['approved_amount'] ?? 0;
                                  final requestedVal = _advance!['requested_amount'] ?? _advance!['amount'] ?? 0;
                                  
                                  if (approvedVal is num) {
                                    approved = approvedVal;
                                  } else if (approvedVal is String) {
                                    approved = num.tryParse(approvedVal) ?? 0;
                                  }
                                  
                                  if (requestedVal is num) {
                                    requested = requestedVal;
                                  } else if (requestedVal is String) {
                                    requested = num.tryParse(requestedVal) ?? 0;
                                  }
                                  
                                  if (approved != requested) {
                                    final selisih = (requested - approved).abs();
                                    return Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        const Divider(height: 24),
                                        _infoRow(
                                          'Selisih',
                                          _fmtCurrency(selisih),
                                          valueColor: Colors.red[700],
                                        ),
                                        // Show alasan pemotongan
                                        Builder(
                                          builder: (_) {
                                            String? reason;
                                  // Cek langsung di root
                                            if (_advance!['partial_approval_reason'] != null) {
                                              reason = _advance!['partial_approval_reason'].toString();
                                  } else {
                                    // Cek di metadata
                                    dynamic mdRaw = _advance!['metadata'];
                                    if (mdRaw is String) {
                                      try {
                                        final parsed = convert.jsonDecode(mdRaw);
                                        if (parsed is Map<String, dynamic>) {
                                                    reason = parsed['partial_approval_reason']?.toString();
                                        }
                                      } catch (_) {}
                                    } else if (mdRaw is Map<String, dynamic>) {
                                                reason = mdRaw['partial_approval_reason']?.toString();
                                    }
                                  }
                                  
                                            if (reason != null && reason.trim().isNotEmpty) {
                                    return Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        const Divider(height: 24),
                                        _infoRow(
                                                    'Alasan Pemotongan',
                                                    reason.trim(),
                                                    valueColor: Colors.orange[700],
                                                  ),
                                                ],
                                              );
                                            }
                                            return const SizedBox.shrink();
                                          },
                                        ),
                                      ],
                                    );
                                  }
                                  return const SizedBox.shrink();
                                },
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    if (statusStr == 'approved')
                      Text(
                        'Bukti Foto',
                        style: theme.textTheme.titleLarge?.copyWith(
                          fontWeight: FontWeight.bold,
                          color: Colors.grey[800],
                        ),
                      ),
                    if (statusStr == 'approved') const SizedBox(height: 12),
                    if (statusStr == 'approved')
                      Card(
                        elevation: 2,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(20.0),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Builder(
                                builder: (_) {
                                  return Text(
                                    'Bukti Transfer',
                                    style: theme.textTheme.titleSmall?.copyWith(
                                      fontWeight: FontWeight.w600,
                                    ),
                                  );
                                },
                              ),
                              const SizedBox(height: 8),
                              Builder(
                                builder: (_) {
                                  dynamic mdRaw = _advance!['metadata'];
                                  Map<String, dynamic>? md;
                                  if (mdRaw is String) {
                                    try {
                                      final parsed = convert.jsonDecode(mdRaw);
                                      if (parsed is Map<String, dynamic>) {
                                        md = parsed;
                                      }
                                    } catch (_) {}
                                  } else if (mdRaw is Map<String, dynamic>) {
                                    md = mdRaw;
                                  }

                                  final proofs =
                                      md?['transferProof'] ??
                                      md?['proofs'] ??
                                      md?['attachments'];
                                  final urls = <String>[];

                                  String normalizeHost(String url) {
                                    if (!kIsWeb && Platform.isAndroid) {
                                      if (url.startsWith('https://localhost')) {
                                        return url.replaceFirst(
                                          'https://localhost',
                                          'http://10.0.2.2',
                                        );
                                      }
                                      if (url.startsWith('http://localhost')) {
                                        return url.replaceFirst(
                                          'http://localhost',
                                          'http://10.0.2.2',
                                        );
                                      }
                                    }
                                    return url;
                                  }

                                  String toAbsoluteUrl(String p) {
                                    final base = normalizeHost(
                                      dio.options.baseUrl,
                                    );
                                    if (p.startsWith('http://') ||
                                        p.startsWith('https://')) {
                                      return normalizeHost(p);
                                    }
                                    if (p.startsWith('/')) {
                                      if (base.endsWith('/')) {
                                        return normalizeHost(
                                          '${base.substring(0, base.length - 1)}$p',
                                        );
                                      }
                                      return normalizeHost('$base$p');
                                    }
                                    final prefix = base.endsWith('/')
                                        ? base.substring(0, base.length - 1)
                                        : base;
                                    return normalizeHost(
                                      '$prefix/uploads/wallet/$p',
                                    );
                                  }

                                  void addAnyList(dynamic list) {
                                    if (list is List) {
                                      for (var p in list) {
                                        if (p is String) {
                                          urls.add(toAbsoluteUrl(p));
                                        } else if (p is Map) {
                                          final urlVal = p['url'];
                                          final filenameVal = p['filename'];
                                          if (urlVal is String &&
                                              urlVal.isNotEmpty) {
                                            urls.add(toAbsoluteUrl(urlVal));
                                          } else if (filenameVal is String &&
                                              filenameVal.isNotEmpty) {
                                            urls.add(
                                              toAbsoluteUrl(filenameVal),
                                            );
                                          }
                                        }
                                      }
                                    }
                                  }

                                  if (proofs is List) {
                                    addAnyList(proofs);
                                  } else if (proofs is Map) {
                                    addAnyList(proofs['general']);
                                    addAnyList(proofs['nota']);
                                  } else if (proofs is String) {
                                    urls.add(toAbsoluteUrl(proofs));
                                  }

                                  if (urls.isEmpty) {
                                    return Text(
                                      'Tidak ada lampiran',
                                      style: TextStyle(color: Colors.grey[600]),
                                    );
                                  }
                                  return Wrap(
                                    spacing: 12,
                                    runSpacing: 12,
                                    children: urls.map((u) {
                                      return GestureDetector(
                                        onTap: () => _openImageViewer(u),
                                        child: ClipRRect(
                                          borderRadius: BorderRadius.circular(
                                            8,
                                          ),
                                          child: Image.network(
                                            u,
                                            width: 120,
                                            height: 120,
                                            fit: BoxFit.cover,
                                            errorBuilder:
                                                (
                                                  context,
                                                  error,
                                                  stackTrace,
                                                ) => Container(
                                                  width: 120,
                                                  height: 120,
                                                  color: Colors.grey[200],
                                                  child: const Icon(
                                                    Icons.image_not_supported,
                                                  ),
                                                ),
                                          ),
                                        ),
                                      );
                                    }).toList(),
                                  );
                                },
                              ),
                            ],
                          ),
                        ),
                      ),
                    const SizedBox(height: 12),
                    if ((_advance!['status'] ?? '').toString().toLowerCase() ==
                        'pending')
                      Card(
                        elevation: 2,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.all(20),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Kirim Advance',
                                style: theme.textTheme.titleMedium?.copyWith(
                                  fontWeight: FontWeight.bold,
                                ),
                              ),
                              const SizedBox(height: 12),
                              TextField(
                                controller: _approvedAmountCtl,
                                keyboardType: TextInputType.number,
                                onChanged: (v) {
                                  final clean = v.replaceAll(
                                    RegExp(r'[^0-9]'),
                                    '',
                                  );
                                  final formatted = _formatThousands(clean);
                                  _approvedAmountCtl.value = TextEditingValue(
                                    text: formatted,
                                    selection: TextSelection.collapsed(
                                      offset: formatted.length,
                                    ),
                                  );
                                },
                                decoration: const InputDecoration(
                                  labelText: 'Jumlah Disetujui (Rp)',
                                  border: OutlineInputBorder(),
                                ),
                              ),
                              // Show warning if amount differs
                              Builder(
                                builder: (_) {
                                  final amtStr = _approvedAmountCtl.text.trim();
                                  final amtNum = num.tryParse(amtStr.replaceAll('.', '').replaceAll(',', '')) ?? 0;
                                  final requestedAmount = num.tryParse((_advance!['requested_amount'] ?? 0).toString()) ?? 0;
                                  if (amtNum > 0 && amtNum != requestedAmount) {
                                    return Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                                        const SizedBox(height: 12),
                                        Container(
                                          padding: const EdgeInsets.all(12),
                                          decoration: BoxDecoration(
                                            color: Colors.orange[50],
                                            border: Border.all(color: Colors.orange[200]!),
                                            borderRadius: BorderRadius.circular(8),
                                          ),
                                          child: Row(
                                            children: [
                                              Icon(Icons.warning, color: Colors.orange[700], size: 20),
                                              const SizedBox(width: 8),
                                              Expanded(
                                                child: Text(
                                                  'Jumlah berbeda: Rp ${(amtNum - requestedAmount).abs().toString().replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+(?!\d))'), (Match m) => '${m[1]}.')} ${amtNum < requestedAmount ? '(Dikurangi)' : '(Ditambah)'}',
                                                  style: TextStyle(
                                                    color: Colors.orange[700],
                                                    fontWeight: FontWeight.w600,
                                                    fontSize: 12,
                                                  ),
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      ],
                                    );
                                  }
                                  return const SizedBox.shrink();
                                },
                              ),
                              // Partial approval reason input (shown only if amount differs)
                              Builder(
                                builder: (_) {
                                  final amtStr = _approvedAmountCtl.text.trim();
                                  final amtNum = num.tryParse(amtStr.replaceAll('.', '').replaceAll(',', '')) ?? 0;
                                  final requestedAmount = num.tryParse((_advance!['requested_amount'] ?? 0).toString()) ?? 0;
                                  if (amtNum > 0 && amtNum != requestedAmount) {
                                    return Column(
                                      crossAxisAlignment: CrossAxisAlignment.start,
                                      children: [
                              const SizedBox(height: 12),
                              TextField(
                                          controller: _partialApprovalReasonCtl,
                                          maxLines: 4,
                                          decoration: InputDecoration(
                                            labelText: 'Alasan Pengurangan/Penambahan Jumlah *',
                                            hintText: 'Contoh: Jumlah terlalu tinggi, tidak sesuai dengan kebijakan perusahaan, dll.',
                                            border: const OutlineInputBorder(),
                                            helperText: 'Wajib diisi karena jumlah yang disetujui berbeda dari yang diajukan',
                                            helperStyle: TextStyle(
                                              color: Colors.orange[700],
                                              fontSize: 11,
                                            ),
                                          ),
                                        ),
                                      ],
                                    );
                                  }
                                  return const SizedBox.shrink();
                                },
                              ),
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  ElevatedButton.icon(
                                    onPressed: _actionLoading
                                        ? null
                                        : _showPickProofOptions,
                                    icon: const Icon(Icons.upload_file),
                                    label: const Text('Upload Bukti Transfer'),
                                  ),
                                  const SizedBox(width: 12),
                                  if (_transferProofs.isNotEmpty)
                                    Text(
                                      '${_transferProofs.length} file',
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                ],
                              ),
                              const SizedBox(height: 16),
                              Row(
                                children: [
                                  Expanded(
                                    child: ElevatedButton.icon(
                                      onPressed: _actionLoading
                                          ? null
                                          : _approveAdvance,
                                      icon: const Icon(Icons.check),
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: Colors.green,
                                        foregroundColor: Colors.white,
                                        padding: const EdgeInsets.symmetric(
                                          vertical: 12,
                                        ),
                                      ),
                                      label: const Text('Approve'),
                                    ),
                                  ),
                                  const SizedBox(width: 12),
                                  Expanded(
                                    child: ElevatedButton.icon(
                                      onPressed: _actionLoading
                                          ? null
                                          : () {
                                              showDialog(
                                                context: context,
                                                barrierColor: Colors.black54,
                                                builder: (context) => StatefulBuilder(
                                                  builder: (dialogContext, setDialogState) {
                                                    return AlertDialog(
                                                      shape: RoundedRectangleBorder(
                                                        borderRadius: BorderRadius.circular(16),
                                                      ),
                                                      title: Row(
                                                        children: [
                                                          Icon(
                                                            Icons.close,
                                                            color: Colors.red[700],
                                                            size: 24,
                                                          ),
                                                          const SizedBox(width: 8),
                                                          const Text(
                                                            'Alasan Penolakan',
                                                            style: TextStyle(
                                                              fontSize: 18,
                                                              fontWeight: FontWeight.bold,
                                                              color: Colors.grey,
                                                            ),
                                                          ),
                                                        ],
                                                      ),
                                                      content: TextField(
                                                        controller: _rejectReasonCtl,
                                                        maxLines: 4,
                                                        onChanged: (_) {
                                                          setDialogState(() {});
                                                        },
                                                        decoration: InputDecoration(
                                                          hintText: 'Masukkan alasan penolakan...',
                                                          border: OutlineInputBorder(
                                                            borderRadius: BorderRadius.circular(12),
                                                          ),
                                                          focusedBorder: OutlineInputBorder(
                                                            borderRadius: BorderRadius.circular(12),
                                                            borderSide: BorderSide(
                                                              color: Colors.red[700]!,
                                                              width: 2,
                                                            ),
                                                          ),
                                                          filled: true,
                                                          fillColor: Colors.grey[50],
                                                        ),
                                                      ),
                                                      actions: [
                                                        TextButton(
                                                          onPressed: () {
                                                            Navigator.of(context).pop();
                                                            _rejectReasonCtl.clear();
                                                          },
                                                          style: TextButton.styleFrom(
                                                            padding: const EdgeInsets.symmetric(
                                                              horizontal: 20,
                                                              vertical: 12,
                                                            ),
                                                          ),
                                                          child: const Text(
                                                            'Batal',
                                                            style: TextStyle(
                                                              fontSize: 15,
                                                              fontWeight: FontWeight.w600,
                                                            ),
                                                          ),
                                                        ),
                                                        ValueListenableBuilder<TextEditingValue>(
                                                          valueListenable: _rejectReasonCtl,
                                                          builder: (context, value, child) {
                                                            final isEmpty = value.text.trim().isEmpty;
                                                            return ElevatedButton(
                                                              onPressed: isEmpty
                                                                  ? null
                                                                  : () {
                                                                      Navigator.of(context).pop();
                                                                      _rejectAdvance();
                                                                    },
                                                              style: ElevatedButton.styleFrom(
                                                                backgroundColor: Colors.red[700],
                                                                foregroundColor: Colors.white,
                                                                padding: const EdgeInsets.symmetric(
                                                                  horizontal: 20,
                                                                  vertical: 12,
                                                                ),
                                                                shape: RoundedRectangleBorder(
                                                                  borderRadius: BorderRadius.circular(8),
                                                                ),
                                                              ),
                                                              child: const Text(
                                                                'Reject',
                                                                style: TextStyle(
                                                                  fontSize: 15,
                                                                  fontWeight: FontWeight.w600,
                                                                ),
                                                              ),
                                                            );
                                                          },
                                                        ),
                                                      ],
                                                    );
                                                  },
                                                ),
                                              );
                                            },
                                      icon: const Icon(Icons.close),
                                      style: ElevatedButton.styleFrom(
                                        backgroundColor: Colors.red,
                                        foregroundColor: Colors.white,
                                        padding: const EdgeInsets.symmetric(
                                          vertical: 12,
                                        ),
                                      ),
                                      label: const Text('Reject'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
    );
  }
}
