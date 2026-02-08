import 'package:flutter/material.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:dio/dio.dart';
import 'services/sound_service.dart';
import 'services/local_notifications_service.dart';
import 'services/fcm_service.dart';
import 'screens/login.dart';
import 'services/navigation_service.dart';
import 'screens/dashboard.dart';
import 'screens/dashboard_employee.dart';
import 'screens/dashboard_finance.dart';
import 'screens/dashboard_driver.dart';
import 'screens/dashboard_coordinator.dart';
import 'services/api.dart';
import 'services/media_compression_service.dart';
import 'services/socket_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  
  // Initialize Firebase (harus pertama sebelum FCM)
  try {
    await Firebase.initializeApp();
  } catch (e) {
    debugPrint('⚠️ Firebase initialization error: $e');
    debugPrint('⚠️ Pastikan google-services.json sudah ada di android/app/ (Android)');
    debugPrint('⚠️ Pastikan GoogleService-Info.plist sudah ada di ios/Runner/ (iOS)');
  }
  
  // Initialize sound service
  try {
    await SoundService.initialize();
  } catch (e) {
    debugPrint('⚠️ SoundService initialization error: $e');
  }
  
  // Initialize local notifications (heads-up + sound)
  try {
    await LocalNotificationsService.initialize();
  } catch (e) {
    debugPrint('⚠️ LocalNotificationsService initialization error: $e');
  }
  
  // Initialize FCM (untuk push notifications saat app closed)
  try {
    await FCMService.initialize();
  } catch (e) {
    debugPrint('⚠️ FCMService initialization error: $e');
  }
  
  // Initialize API dengan persistent cookie jar
  await ensureApiInitialized();
  try {
    await MediaCompressionService.syncFromServer();
  } catch (_) {
    debugPrint('⚠️ MediaCompressionService sync failed (backend mungkin tidak tersedia)');
  }
  
  runApp(const MyApp());
}

class MyApp extends StatelessWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'SIMASET',
      navigatorKey: NavigationService.navigatorKey,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: Colors.green),
        useMaterial3: true,
      ),
      home: const AuthWrapper(),
      routes: {
        '/dashboard': (context) => const Dashboard(),
        '/dashboard-employee': (context) => const EmployeeDashboard(),
        '/dashboard-finance': (context) => const FinanceDashboard(),
        '/dashboard-driver': (context) => const DriverDashboard(),
        '/dashboard-coordinator': (context) => const CoordinatorDashboard(),
      },
    );
  }
}

/// Widget wrapper untuk check session sebelum menentukan home screen
/// Ini mencegah login screen muncul jika session masih valid
class AuthWrapper extends StatefulWidget {
  const AuthWrapper({super.key});

  @override
  State<AuthWrapper> createState() => _AuthWrapperState();
}

class _AuthWrapperState extends State<AuthWrapper> {
  bool _isChecking = true;
  bool _hasSession = false;

  @override
  void initState() {
    super.initState();
    // Check session saat widget pertama kali dibuat
    _checkSession();
  }

  Future<void> _checkSession() async {
    print('🔍 [AuthWrapper] Checking existing session...');
    try {
      // API sudah di-initialize di main(), jadi langsung check session
      final response = await dio.get(
        '/me',
        options: Options(
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      print('📡 [AuthWrapper] /me response status: ${response.statusCode}');

      // Jika status 200, berarti session masih valid
      if (response.statusCode == 200 && mounted) {
        print('✅ [AuthWrapper] Session valid! Redirecting to dashboard...');
        final dynamic meData = response.data;
        final Map<String, dynamic> userData = meData is Map<String, dynamic>
            ? meData
            : {};

        // Ambil role dan userId
        final dynamic roleRaw =
            userData['role'] ??
            (userData['Role'] is Map
                ? (userData['Role'] as Map)['name']
                : userData['Role']) ??
            userData['role_name'] ??
            '';
        final String role = roleRaw.toString();
        final String userId =
            (userData['uuid'] ?? userData['id'] ?? userData['userId'] ?? '')
                .toString();

        // Connect Socket.IO jika role dan userId valid
        if (role.isNotEmpty && userId.isNotEmpty) {
          await SocketService.connect(role, userId);
          await FCMService.sendTokenToBackend(userId);
          FCMService.updateUserInfoCache(userId, role);
        }

        // Redirect ke dashboard sesuai role
        final roleLower = role.toLowerCase();
        if (!mounted) return;
        
        print('🚀 [AuthWrapper] Redirecting to dashboard for role: $roleLower');
        
        Widget targetDashboard;
        if (roleLower == 'employee' || roleLower == 'karyawan') {
          targetDashboard = const EmployeeDashboard();
        } else if (roleLower == 'driver' || roleLower == 'pengemudi') {
          targetDashboard = const DriverDashboard();
        } else if (roleLower == 'finance') {
          targetDashboard = const FinanceDashboard();
        } else if (roleLower == 'cars coordinator' ||
            roleLower == 'coordinator' ||
            roleLower == 'koordinator' ||
            roleLower == 'coordinator mobil' ||
            roleLower == 'koordinator mobil') {
          targetDashboard = const CoordinatorDashboard();
        } else if (roleLower == 'superadmin' || roleLower == 'administrator') {
          // Admin bisa akses FinanceDashboard untuk melihat semua sumber dana
          // Atau bisa tetap di Dashboard utama (pilih Dashboard utama untuk fleksibilitas)
          targetDashboard = const Dashboard();
        } else {
          targetDashboard = const Dashboard();
        }

        // Replace current route dengan dashboard (tidak akan render Login screen)
        Navigator.of(context).pushReplacement(
          MaterialPageRoute(builder: (_) => targetDashboard),
        );
        // Set flag untuk mencegah build() dipanggil lagi
        _hasSession = true;
        return;
      } else {
        print('ℹ️ [AuthWrapper] No valid session, showing login screen');
      }
    } catch (e) {
      print('⚠️ [AuthWrapper] Error checking session: $e');
      print('ℹ️ [AuthWrapper] Showing login screen (user needs to login)');
    } finally {
      // Update state untuk menampilkan login screen jika session tidak valid
      if (mounted && !_hasSession) {
        setState(() {
          _isChecking = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    // Jika sedang check session, tampilkan loading screen
    if (_isChecking) {
      return Scaffold(
        body: Container(
          width: double.infinity,
          height: double.infinity,
          decoration: const BoxDecoration(
            gradient: LinearGradient(
              colors: [Color(0xFF219150), Color(0xFF165B32)],
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
            ),
          ),
          child: const Center(
            child: CircularProgressIndicator(
              color: Colors.white,
            ),
          ),
        ),
      );
    }

    // Jika session tidak valid, tampilkan login screen
    return const Login();
  }
}
