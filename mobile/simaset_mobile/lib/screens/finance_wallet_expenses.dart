import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;
import '../services/api.dart';

class FinanceWalletExpensesScreen extends StatefulWidget {
  const FinanceWalletExpensesScreen({super.key});

  @override
  State<FinanceWalletExpensesScreen> createState() =>
      _FinanceWalletExpensesScreenState();
}

class _FinanceWalletExpensesScreenState
    extends State<FinanceWalletExpensesScreen> {
  bool _loading = true;
  String? _error;
  List<dynamic> _expenses = [];

  @override
  void initState() {
    super.initState();
    ensureApiInitialized();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/finance/wallet/expenses');
      List<dynamic> data = [];
      if (res.data is Map) {
        data = res.data['data'] ?? [];
      } else if (res.data is List) {
        data = res.data as List<dynamic>;
      }
      setState(() {
        _expenses = data;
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

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Pengeluaran Wallet'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView.builder(
                physics: const AlwaysScrollableScrollPhysics(),
                padding: const EdgeInsets.all(12),
                itemCount: _expenses.length,
                itemBuilder: (ctx, i) {
                  final e = _expenses[i] as Map<String, dynamic>;
                  final userName = e['user']?['name']?.toString() ?? '-';
                  final category = (e['category'] ?? '').toString();
                  final description = (e['description'] ?? '').toString();
                  final amountVal = e['amount'];
                  num amount = 0;
                  if (amountVal is num) {
                    amount = amountVal;
                  } else if (amountVal is String) {
                    amount = num.tryParse(amountVal) ?? 0;
                  }
                  final createdAt = e['created_at']?.toString() ?? '';
                  String dateStr = '';
                  if (createdAt.isNotEmpty) {
                    try {
                      final d = DateTime.parse(createdAt).toLocal();
                      final hh = d.hour.toString().padLeft(2, '0');
                      final mm = d.minute.toString().padLeft(2, '0');
                      dateStr = '${_fmtDateLong(d)} $hh:$mm';
                    } catch (_) {}
                  }

                  return Card(
                    margin: const EdgeInsets.only(bottom: 12),
                    child: ListTile(
                      leading: CircleAvatar(
                        backgroundColor: Colors.orange.withValues(alpha: 0.15),
                        child: const Icon(
                          Icons.receipt_long,
                          color: Colors.orange,
                        ),
                      ),
                      title: Text(
                        userName,
                        style: theme.textTheme.bodyLarge?.copyWith(
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                      subtitle: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            '${_fmtCurrency(amount)}${category.isNotEmpty ? ' • $category' : ''}',
                          ),
                          if (description.isNotEmpty) Text(description),
                        ],
                      ),
                      trailing: dateStr.isNotEmpty
                          ? Text(
                              dateStr,
                              style: theme.textTheme.labelSmall?.copyWith(
                                color: Colors.grey[600],
                              ),
                            )
                          : null,
                      onTap: () {
                        final uuid = (e['uuid'] ?? '').toString();
                        if (uuid.isNotEmpty) {
                          Navigator.of(context).push(
                            MaterialPageRoute(
                              builder: (_) => FinanceWalletExpenseDetailScreen(
                                expenseUuid: uuid,
                              ),
                            ),
                          );
                        }
                      },
                    ),
                  );
                },
              ),
            ),
    );
  }
}

class FinanceWalletExpenseDetailScreen extends StatefulWidget {
  final String expenseUuid;
  const FinanceWalletExpenseDetailScreen({
    super.key,
    required this.expenseUuid,
  });

  @override
  State<FinanceWalletExpenseDetailScreen> createState() =>
      _FinanceWalletExpenseDetailScreenState();
}

class _FinanceWalletExpenseDetailScreenState
    extends State<FinanceWalletExpenseDetailScreen> {
  bool _loading = true;
  String? _error;
  Map<String, dynamic>? _expense;

  String _fmtCurrency(num value) {
    return 'Rp${NumberFormat('#,###').format(value).replaceAll(',', '.')}'
        .replaceAll('Rp-', '-Rp');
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

  String _toAbsoluteUrl(dynamic file) {
    if (file == null) return '';
    String? candidate;
    if (file is String) {
      candidate = file;
    } else if (file is Map) {
      if (file['url'] is String) {
        candidate = file['url'];
      } else if (file['path'] is String) {
        candidate = file['path'];
      } else if (file['filename'] is String) {
        candidate = file['filename'];
      }
    }
    if (candidate == null || candidate.isEmpty) return '';

    final base = dio.options.baseUrl;
    String url = candidate;
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return _normalizeHost(url);
    }
    if (url.startsWith('/')) {
      final host = base.isNotEmpty ? base.replaceAll(RegExp(r"/+$"), '') : '';
      final path = url.replaceAll(RegExp(r"^/+"), '');
      if (host.isNotEmpty) {
        return _normalizeHost('$host/$path');
      }
      return _normalizeHost('http://10.0.2.2/$path');
    }
    final host = base.isNotEmpty ? base.replaceAll(RegExp(r"/+$"), '') : '';
    if (host.isNotEmpty) {
      return _normalizeHost('$host/$url');
    }
    return _normalizeHost('http://10.0.2.2/$url');
  }

  void _openImageViewer(String imageUrl) {
    if (imageUrl.isEmpty) return;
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
                      if (loadingProgress == null) return child;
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

  Widget _infoRow(
    BuildContext context,
    String label,
    String value, {
    Color? valueColor,
  }) {
    final theme = Theme.of(context);
    final vc = valueColor ?? Colors.grey[900];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: theme.textTheme.bodyMedium),
        const SizedBox(height: 4),
        Text(
          value.isNotEmpty ? value : '-',
          style: theme.textTheme.titleSmall?.copyWith(
            fontWeight: FontWeight.w700,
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
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final res = await dio.get('/wallet/expense/${widget.expenseUuid}');
      Map<String, dynamic>? data;
      if (res.data is Map) data = res.data['data'] ?? res.data;
      setState(() {
        _expense = data;
        _loading = false;
      });
    } catch (e) {
      setState(() {
        _error = e.toString();
        _loading = false;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Detail Pengeluaran'),
        backgroundColor: const Color(0xFF219150),
        foregroundColor: Colors.white,
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _error != null
          ? Center(child: Text(_error!))
          : _expense == null
          ? const Center(child: Text('Data tidak tersedia'))
          : RefreshIndicator(
              onRefresh: _load,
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
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      elevation: 2,
                      child: Padding(
                        padding: const EdgeInsets.all(20),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            _infoRow(
                              context,
                              'User',
                              (_expense!['user']?['name'] ?? '-').toString(),
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                num amt = 0;
                                final v = _expense!['amount'];
                                if (v is num) {
                                  amt = v;
                                } else if (v is String) {
                                  amt = num.tryParse(v) ?? 0;
                                }
                                return _infoRow(
                                  context,
                                  'Jumlah Pengeluaran',
                                  _fmtCurrency(amt),
                                  valueColor: Colors.green[700],
                                );
                              },
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                final s = (_expense!['source_type'] ?? '-')
                                    .toString();
                                final label = s == 'advance'
                                    ? 'Dana Advance'
                                    : s == 'company_wallet'
                                    ? 'Kas Perusahaan'
                                    : s;
                                return _infoRow(context, 'Sumber Dana', label);
                              },
                            ),
                            const Divider(height: 24),
                            _infoRow(
                              context,
                              'Kategori',
                              (_expense!['category'] ?? '').toString(),
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                final expCreated =
                                    (_expense!['created_at'] ?? '').toString();
                                final txCreated =
                                    (_expense!['transaction']?['created_at'] ??
                                            '')
                                        .toString();
                                return _infoRow(
                                  context,
                                  'Tanggal Pengeluaran',
                                  _formatDateTimeWithFallback(
                                    expCreated,
                                    txCreated,
                                  ),
                                );
                              },
                            ),
                            const Divider(height: 24),
                            _infoRow(
                              context,
                              'Deskripsi',
                              (_expense!['description'] ?? '').toString(),
                            ),
                            const Divider(height: 24),
                            Builder(
                              builder: (_) {
                                final meta = _expense!['metadata'];
                                String note = '';
                                if (meta is Map) {
                                  final n1 = (meta['note'] ?? '').toString();
                                  final n2 = (meta['additional_note'] ?? '')
                                      .toString();
                                  note = n1.isNotEmpty ? n1 : n2;
                                } else if (meta is String) {
                                  try {
                                    final parsed = jsonDecode(meta);
                                    if (parsed is Map) {
                                      final n1 = (parsed['note'] ?? '')
                                          .toString();
                                      final n2 =
                                          (parsed['additional_note'] ?? '')
                                              .toString();
                                      note = n1.isNotEmpty ? n1 : n2;
                                    }
                                  } catch (_) {}
                                }
                                if (note.isEmpty) {
                                  final txMeta =
                                      (_expense!['transaction']?['metadata']) ??
                                      {};
                                  if (txMeta is Map) {
                                    final n1 = (txMeta['note'] ?? '')
                                        .toString();
                                    final n2 = (txMeta['additional_note'] ?? '')
                                        .toString();
                                    note = n1.isNotEmpty ? n1 : n2;
                                  } else if (txMeta is String) {
                                    try {
                                      final p = jsonDecode(txMeta);
                                      if (p is Map) {
                                        final n1 = (p['note'] ?? '').toString();
                                        final n2 = (p['additional_note'] ?? '')
                                            .toString();
                                        note = n1.isNotEmpty ? n1 : n2;
                                      }
                                    } catch (_) {}
                                  }
                                }
                                return _infoRow(
                                  context,
                                  'Catatan Tambahan',
                                  note,
                                );
                              },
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
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      elevation: 2,
                      child: Padding(
                        padding: const EdgeInsets.all(20.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Lampiran Nota',
                              style: theme.textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Builder(
                              builder: (_) {
                                final notaUrls = <String>[];
                                final attachments = _expense!['attachments'];
                                final notaFiles = _expense!['nota_files'];

                                Map<String, dynamic>? attMap;
                                if (attachments is String) {
                                  try {
                                    final parsed = jsonDecode(attachments);
                                    if (parsed is Map<String, dynamic>) {
                                      attMap = parsed;
                                    }
                                  } catch (_) {}
                                } else if (attachments
                                    is Map<String, dynamic>) {
                                  attMap = attachments;
                                }

                                void addList(dynamic list) {
                                  if (list is List) {
                                    for (var a in list) {
                                      final abs = _toAbsoluteUrl(a);
                                      if (abs.isNotEmpty) notaUrls.add(abs);
                                    }
                                  }
                                }

                                if (attMap != null) {
                                  addList(attMap['nota']);
                                }
                                addList(notaFiles);

                                if (notaUrls.isEmpty) {
                                  return const Text('Tidak ada lampiran');
                                }
                                return Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: notaUrls.map((u) {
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
                                              (context, error, stack) {
                                                return Container(
                                                  width: 120,
                                                  height: 120,
                                                  color: Colors.grey[200],
                                                  child: const Icon(
                                                    Icons.image_not_supported,
                                                  ),
                                                );
                                              },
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
                    const SizedBox(height: 16),
                    Card(
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(16),
                      ),
                      elevation: 2,
                      child: Padding(
                        padding: const EdgeInsets.all(20.0),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              'Lampiran Bukti',
                              style: theme.textTheme.titleSmall?.copyWith(
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 12),
                            Builder(
                              builder: (_) {
                                final buktiUrls = <String>[];
                                final attachments = _expense!['attachments'];
                                Map<String, dynamic>? attMap;
                                if (attachments is String) {
                                  try {
                                    final parsed = jsonDecode(attachments);
                                    if (parsed is Map<String, dynamic>) {
                                      attMap = parsed;
                                    }
                                  } catch (_) {}
                                } else if (attachments
                                    is Map<String, dynamic>) {
                                  attMap = attachments;
                                }

                                void addList(dynamic list) {
                                  if (list is List) {
                                    for (var a in list) {
                                      final abs = _toAbsoluteUrl(a);
                                      if (abs.isNotEmpty) buktiUrls.add(abs);
                                    }
                                  }
                                }

                                if (attMap != null) {
                                  addList(attMap['general']);
                                } else {
                                  addList(attachments);
                                }

                                if (buktiUrls.isEmpty) {
                                  return const Text('Tidak ada lampiran');
                                }
                                return Wrap(
                                  spacing: 8,
                                  runSpacing: 8,
                                  children: buktiUrls.map((u) {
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
                                              (context, error, stack) {
                                                return Container(
                                                  width: 120,
                                                  height: 120,
                                                  color: Colors.grey[200],
                                                  child: const Icon(
                                                    Icons.image_not_supported,
                                                  ),
                                                );
                                              },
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
