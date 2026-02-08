import 'package:dio/dio.dart';
import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
import 'package:path_provider/path_provider.dart';
import 'package:path/path.dart' as path;
import 'dart:io';

// Shared Dio client with Cookie-based session for the whole app
final Dio dio = Dio(
  BaseOptions(
    baseUrl: const String.fromEnvironment('API_BASE', defaultValue: 'http://10.0.2.2:5000'),
    connectTimeout: const Duration(seconds: 30), // 30 detik untuk connect
    receiveTimeout: const Duration(seconds: 30), // 30 detik untuk receive
    sendTimeout: const Duration(seconds: 30), // 30 detik untuk send
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  ),
);

// Interceptor untuk otomatis menambahkan /api prefix ke semua requests
// KECUALI untuk /uploads dan /socket.io
class ApiPrefixInterceptor extends Interceptor {
  @override
  void onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    // Tambahkan /api prefix jika belum ada (untuk production)
    final baseUrl = options.baseUrl;
    final isProduction = baseUrl.contains('https://') || baseUrl.contains('malakautama.my.id');
    
    if (isProduction && !options.path.startsWith('/api') && 
        !options.path.startsWith('/uploads') && 
        !options.path.startsWith('/socket.io')) {
      options.path = '/api${options.path}';
    }
    
    // Log request untuk debugging
    print('🌐 [API] ${options.method} ${options.baseUrl}${options.path}');
    
    handler.next(options);
  }
  
  @override
  void onError(DioException err, ErrorInterceptorHandler handler) {
    // Log error untuk debugging
    print('❌ [API] Error: ${err.type}');
    print('❌ [API] URL: ${err.requestOptions.baseUrl}${err.requestOptions.path}');
    print('❌ [API] Message: ${err.message}');
    if (err.response != null) {
      print('❌ [API] Status: ${err.response?.statusCode}');
      print('❌ [API] Response: ${err.response?.data}');
    }
    
    handler.next(err);
  }
  
  @override
  void onResponse(Response response, ResponseInterceptorHandler handler) {
    // Log response untuk debugging
    print('✅ [API] ${response.statusCode} ${response.requestOptions.path}');
    
    handler.next(response);
  }
}

// Persistent CookieJar untuk menyimpan session cookies ke disk
// Ini memungkinkan session tetap tersimpan meskipun app ditutup
CookieJar? _persistentCookieJar;

Future<CookieJar> _getPersistentCookieJar() async {
  if (_persistentCookieJar != null) {
    print('✅ [API] Using existing persistent cookie jar');
    return _persistentCookieJar!;
  }
  
  print('🔧 [API] Initializing persistent cookie jar...');
  
  // Get app documents directory untuk menyimpan cookies
  final Directory appDocDir = await getApplicationDocumentsDirectory();
  final String cookiePath = path.join(appDocDir.path, '.cookies');
  
  print('📁 [API] Cookie storage path: $cookiePath');
  
  // Create directory jika belum ada
  final Directory cookieDir = Directory(cookiePath);
  if (!await cookieDir.exists()) {
    await cookieDir.create(recursive: true);
    print('📁 [API] Created cookie directory');
  } else {
    print('📁 [API] Cookie directory already exists');
  }
  
  // Create PersistCookieJar dengan storage ke disk
  _persistentCookieJar = PersistCookieJar(
    storage: FileStorage(cookiePath),
    ignoreExpires: false, // Respect cookie expiration
  );
  
  print('✅ [API] Persistent cookie jar initialized');
  
  return _persistentCookieJar!;
}

// Fallback ke in-memory CookieJar jika path_provider belum ready
final CookieJar _memoryCookieJar = CookieJar();

bool _interceptorsInstalled = false;
bool _isInitializing = false;

Future<void> ensureApiInitialized() async {
  if (_interceptorsInstalled) {
    print('ℹ️ [API] Interceptors already installed');
    return;
  }
  if (_isInitializing) {
    print('⏳ [API] Already initializing, waiting...');
    return;
  }
  
  print('🔧 [API] Initializing API...');
  _isInitializing = true;
  
  try {
    // Add API prefix interceptor first (before CookieManager)
    final hasApiInterceptor = dio.interceptors.any((i) => i is ApiPrefixInterceptor);
    if (!hasApiInterceptor) {
      dio.interceptors.add(ApiPrefixInterceptor());
      print('✅ [API] ApiPrefixInterceptor added');
    }
    
    // Initialize persistent cookie jar
    final cookieJar = await _getPersistentCookieJar();
    
    // Add CookieManager dengan persistent cookie jar
    final alreadyInstalled = dio.interceptors.any((i) => i is CookieManager);
    if (!alreadyInstalled) {
      dio.interceptors.add(CookieManager(cookieJar));
      print('✅ [API] CookieManager added with persistent cookie jar');
    }
    
    _interceptorsInstalled = true;
    print('✅ [API] API initialization complete');
  } catch (e) {
    // Fallback ke memory cookie jar jika ada error
    print('⚠️ [API] Failed to initialize persistent cookie jar, using memory: $e');
    final alreadyInstalled = dio.interceptors.any((i) => i is CookieManager);
    if (!alreadyInstalled) {
      dio.interceptors.add(CookieManager(_memoryCookieJar));
      print('⚠️ [API] Using memory cookie jar (cookies will NOT persist)');
    }
    _interceptorsInstalled = true;
  } finally {
    _isInitializing = false;
  }
}

// Helper function untuk clear cookies (logout)
Future<void> clearCookies() async {
  try {
    final cookieJar = await _getPersistentCookieJar();
    await cookieJar.deleteAll();
    print('✅ Cookies cleared');
  } catch (e) {
    print('⚠️ Failed to clear cookies: $e');
    // Fallback: clear memory cookie jar
    _memoryCookieJar.deleteAll();
  }
}


