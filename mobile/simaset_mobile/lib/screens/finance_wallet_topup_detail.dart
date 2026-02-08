import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../services/api.dart';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import 'dart:convert';

class FinanceWalletTopupDetailScreen extends StatefulWidget {
  final String transactionId;
  const FinanceWalletTopupDetailScreen({
    super.key,
    required this.transactionId,
  });

  @override
  State<FinanceWalletTopupDetailScreen> createState() =>
      _FinanceWalletTopupDetailScreenState();
}

class _FinanceWalletTopupDetailScreenState
    extends State<FinanceWalletTopupDetailScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _detail;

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
      final res = await dio.get('/wallet/transaction/${widget.transactionId}');
      Map<String, dynamic>? data;
      if (res.data is Map) {
        data = res.data['data'] ?? res.data;
      }
      setState(() {
        _detail = data;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}';
  }

  String _normalizeHost(String url) {
    if (!kIsWeb && Platform.isAndroid) {
      if (url.startsWith('https://localhost')) {
        return url.replaceFirst('https://localhost', 'http://10.0.2.2');
      }
      if (url.startsWith('http://localhost')) {
        return url.replaceFirst('http://localhost', 'http://10.0.2.2');
      }
    }
    return url;
  }

  String _toAbsoluteUrl(String p) {
    final base = _normalizeHost(dio.options.baseUrl);
    if (p.startsWith('http://') || p.startsWith('https://')) {
      return _normalizeHost(p);
    }
    if (p.startsWith('/')) {
      if (base.endsWith('/')) {
        return _normalizeHost('${base.substring(0, base.length - 1)}$p');
      }
      return _normalizeHost('$base$p');
    }
    final prefix = base.endsWith('/')
        ? base.substring(0, base.length - 1)
        : base;
    return _normalizeHost('$prefix/uploads/wallet/$p');
  }

  String _formatDateTimeWithFallback(String? primaryIso, String? fallbackIso) {
    DateTime? p;
    DateTime? f;
    try {
      if (primaryIso != null && primaryIso.isNotEmpty) {
        p = DateTime.parse(primaryIso).toLocal();
      }
    } catch (_) {}
    try {
      if (fallbackIso != null && fallbackIso.isNotEmpty) {
        f = DateTime.parse(fallbackIso).toLocal();
      }
    } catch (_) {}

    DateTime? use = p ?? f;
    if (p != null && f != null && p.hour == 0 && p.minute == 0) {
      use = f;
    }
    if (use == null) return '-';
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
    final hh = use.hour.toString().padLeft(2, '0');
    final mm = use.minute.toString().padLeft(2, '0');
    return '${use.day} ${months[use.month - 1]} ${use.year} $hh:$mm';
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Detail Topup'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : _detail == null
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
                        padding: const EdgeInsets.all(20.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Builder(
                              builder: (_) {
                                final recipient =
                                    _detail!['metadata']?['recipientName']
                                        ?.toString() ??
                                    _detail!['wallet']?['user']?['name']
                                        ?.toString() ??
                                    '-';
                                return _infoRow('Penerima', recipient);
                              },
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                num amt = 0;
                                final v = _detail!['amount'];
                                if (v is num) {
                                  amt = v;
                                } else if (v is String) {
                                  amt = num.tryParse(v) ?? 0;
                                }
                                return _infoRow(
                                  'Jumlah Dana',
                                  _fmtCurrency(amt),
                                  valueColor: Colors.green[700],
                                );
                              },
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                final dt = _formatDateTimeWithFallback(
                                  _detail!['metadata']?['transferDate']
                                      ?.toString(),
                                  _detail!['created_at']?.toString(),
                                );
                                return _infoRow('Tanggal Transfer', dt);
                              },
                            ),
                            const Divider(height: 24),
                            _infoRow(
                              'Keterangan',
                              (_detail!['description'] ??
                                      _detail!['metadata']?['description'] ??
                                      '-')
                                  .toString(),
                            ),
                            const Divider(height: 24),
                            _infoRow(
                              'Pengirim',
                              (_detail!['finance_user']?['name'] ??
                                      _detail!['metadata']?['financeName'] ??
                                      '-')
                                  .toString(),
                            ),
                          ],
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      'Bukti Foto',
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
                        padding: const EdgeInsets.all(20.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Builder(
                              builder: (_) {
                                dynamic mdRaw = _detail!['metadata'];
                                Map<String, dynamic>? md;
                                if (mdRaw is String) {
                                  try {
                                    final parsed = jsonDecode(mdRaw);
                                    if (parsed is Map<String, dynamic>) {
                                      md = parsed;
                                    }
                                  } catch (_) {}
                                } else if (mdRaw is Map<String, dynamic>) {
                                  md = mdRaw;
                                }

                                final proofs = md?['transferProof'];
                                final urls = <String>[];
                                if (proofs is List) {
                                  for (var p in proofs) {
                                    if (p is String) {
                                      urls.add(_toAbsoluteUrl(p));
                                    } else if (p is Map) {
                                      final urlVal = p['url'];
                                      final filenameVal = p['filename'];
                                      if (urlVal is String &&
                                          urlVal.isNotEmpty) {
                                        urls.add(_toAbsoluteUrl(urlVal));
                                      } else if (filenameVal is String &&
                                          filenameVal.isNotEmpty) {
                                        urls.add(_toAbsoluteUrl(filenameVal));
                                      }
                                    }
                                  }
                                } else if (proofs is String) {
                                  urls.add(_toAbsoluteUrl(proofs));
                                }

                                if (urls.isEmpty) {
                                  return const Text('Tidak ada lampiran');
                                }
                                return Wrap(
                                  spacing: 12,
                                  runSpacing: 12,
                                  children: urls.map((u) {
                                    return GestureDetector(
                                      onTap: () => _openImageViewer(u),
                                      child: ClipRRect(
                                        borderRadius: BorderRadius.circular(8),
                                        child: Image.network(
                                          u,
                                          width: 120,
                                          height: 120,
                                          fit: BoxFit.cover,
                                          errorBuilder:
                                              (context, error, stackTrace) =>
                                                  Container(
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
                  ],
                ),
              ),
            ),
    );
  }
}
