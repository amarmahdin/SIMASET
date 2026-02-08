import 'dart:io';
import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter_image_compress/flutter_image_compress.dart';
import 'package:video_compress/video_compress.dart';
import 'package:path/path.dart' as p;
import 'package:uuid/uuid.dart';
import 'api.dart';
// In-memory setting; persisted per app session

class MediaCompressionService {
  static final Uuid _uuid = const Uuid();
  static bool _photoEnabled = true;
  static bool _videoEnabled = true;

  static bool getEnabled() {
    return _photoEnabled && _videoEnabled;
  }

  static bool getPhotoEnabled() {
    return _photoEnabled;
  }

  static bool getVideoEnabled() {
    return _videoEnabled;
  }

  static void setEnabled(bool value) {
    _photoEnabled = value;
    _videoEnabled = value;
  }

  static void setPhotoEnabled(bool value) {
    _photoEnabled = value;
  }

  static void setVideoEnabled(bool value) {
    _videoEnabled = value;
  }

  static Future<void> syncFromServer() async {
    try {
      final res = await dio.get('/compression-settings');
      if (res.data is Map) {
        final m = res.data as Map<String, dynamic>;
        final data = (m['data'] is Map) ? m['data'] as Map<String, dynamic> : m;
        final photoVal = data['compress_photo'];
        final videoVal = data['compress_video'];
        _photoEnabled = photoVal is bool
            ? photoVal
            : photoVal is String
            ? (photoVal.toLowerCase() == 'true' ||
                  photoVal.toLowerCase() == '1' ||
                  photoVal.toLowerCase() == 'on' ||
                  photoVal.toLowerCase() == 'aktif')
            : photoVal is num
            ? photoVal != 0
            : _photoEnabled;
        _videoEnabled = videoVal is bool
            ? videoVal
            : videoVal is String
            ? (videoVal.toLowerCase() == 'true' ||
                  videoVal.toLowerCase() == '1' ||
                  videoVal.toLowerCase() == 'on' ||
                  videoVal.toLowerCase() == 'aktif')
            : videoVal is num
            ? videoVal != 0
            : _videoEnabled;
      }
    } catch (_) {}
  }

  static Future<File> compressImage(
    File file, {
    int maxBytes = 2 * 1024 * 1024,
    int maxWidth = 1920,
    int maxHeight = 1920,
    int initialQuality = 85,
  }) async {
    try {
      if (!getPhotoEnabled()) return file;
      final originalSize = await file.length();
      if (originalSize <= maxBytes) return file;

      int quality = initialQuality;
      File currentFile = file;

      for (int i = 0; i < 5; i++) {
        final outBytes = await FlutterImageCompress.compressWithFile(
          currentFile.path,
          minWidth: maxWidth,
          minHeight: maxHeight,
          quality: quality,
          keepExif: true,
        );
        if (outBytes == null || outBytes.isEmpty) break;
        final tmpPath = _tempPathFor(currentFile, ext: '.jpg');
        final outFile = File(tmpPath);
        await outFile.writeAsBytes(outBytes, flush: true);
        final size = await outFile.length();
        if (size <= maxBytes || quality <= 40) {
          return outFile;
        }
        currentFile = outFile;
        quality = (quality - 10).clamp(40, 95);
      }
      return currentFile;
    } catch (e) {
      debugPrint('Image compression error: $e');
      return file;
    }
  }

  static Stream<double> videoProgressStream() {
    final controller = StreamController<double>();
    final sub = VideoCompress.compressProgress$.subscribe((p) {
      double val = 0.0;
      try {
        val = (p as num).toDouble();
      } catch (_) {
        val = 0.0;
      }
      if (val.isNaN || val.isInfinite) val = 0.0;
      if (!controller.isClosed) {
        controller.add(val.clamp(0.0, 100.0));
      }
    });
    controller.onCancel = () {
      try {
        sub.unsubscribe();
      } catch (_) {}
    };
    return controller.stream;
  }

  static Future<File> compressVideo(
    File file, {
    VideoQuality quality = VideoQuality.MediumQuality,
    bool deleteOrigin = false,
  }) async {
    try {
      if (!getVideoEnabled()) return file;
      await VideoCompress.setLogLevel(0);
      final info = await VideoCompress.compressVideo(
        file.path,
        quality: quality,
        deleteOrigin: deleteOrigin,
      );
      final outPath = info?.path ?? file.path;
      return File(outPath);
    } catch (e) {
      debugPrint('Video compression error: $e');
      return file;
    }
  }

  static String _tempPathFor(File file, {String ext = '.jpg'}) {
    final dir = p.dirname(file.path);
    final base = p.basenameWithoutExtension(file.path);
    final id = _uuid.v4();
    return p.join(dir, '${base}_cmp_$id$ext');
  }
}
