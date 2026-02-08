import 'package:flutter/material.dart';
import 'package:dio/dio.dart';
import '../services/api.dart';
import '../services/socket_service.dart';
import '../services/media_compression_service.dart';
import '../services/fcm_service.dart';

class Login extends StatefulWidget {
  const Login({super.key});

  @override
  State<Login> createState() => _LoginState();
}

class _LoginState extends State<Login> {
  final GlobalKey<FormState> _formKey = GlobalKey<FormState>();
  final TextEditingController _emailController = TextEditingController();
  final TextEditingController _passwordController = TextEditingController();
  bool _obscure = true;
  bool _isLoading = false;
  bool _isCheckingSession = true; // Flag untuk check session
  // Gunakan dio & cookieJar bersama dari services/api.dart

  @override
  void initState() {
    super.initState();
    // Check existing session saat app dibuka
    // ensureApiInitialized() akan dipanggil di dalam _checkExistingSession()
    _checkExistingSession();
  }

  /// Check apakah user sudah login sebelumnya (ada cookie session)
  Future<void> _checkExistingSession() async {
    print('🔍 [Login] Checking existing session...');
    try {
      // Tunggu API initialization selesai
      await ensureApiInitialized();
      print('✅ [Login] API initialized, checking /me endpoint...');
      
      // Cek session dengan memanggil /me endpoint
      // Jika cookie masih valid, akan return user data
      final response = await dio.get(
        '/me',
        options: Options(
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      print('📡 [Login] /me response status: ${response.statusCode}');

      // Jika status 200, berarti session masih valid
      if (response.statusCode == 200 && mounted) {
        print('✅ [Login] Session valid! Auto-login...');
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

        print('👤 [Login] User role: $role, userId: $userId');

        // Connect Socket.IO jika role dan userId valid
        if (role.isNotEmpty && userId.isNotEmpty) {
          await SocketService.connect(role, userId);
          await FCMService.sendTokenToBackend(userId);
          FCMService.updateUserInfoCache(userId, role);
        }

        // Redirect ke dashboard sesuai role
        final roleLower = role.toLowerCase();
        if (!mounted) return;
        
        print('🚀 [Login] Redirecting to dashboard for role: $roleLower');
        
        if (roleLower == 'employee' || roleLower == 'karyawan') {
          Navigator.of(context).pushReplacementNamed('/dashboard-employee');
        } else if (roleLower == 'driver' || roleLower == 'pengemudi') {
          Navigator.of(context).pushReplacementNamed('/dashboard-driver');
        } else if (roleLower == 'finance') {
          Navigator.of(context).pushReplacementNamed('/dashboard-finance');
        } else if (roleLower == 'cars coordinator' ||
            roleLower == 'coordinator' ||
            roleLower == 'koordinator' ||
            roleLower == 'coordinator mobil' ||
            roleLower == 'koordinator mobil') {
          Navigator.of(context).pushReplacementNamed('/dashboard-coordinator');
        } else {
          Navigator.of(context).pushReplacementNamed('/dashboard');
        }
        // Return langsung, tidak perlu update state karena akan redirect
        return;
      } else {
        print('ℹ️ [Login] No valid session (status: ${response.statusCode}), showing login screen');
      }
      // Jika status bukan 200 (401, 404, dll), berarti tidak ada session valid
      // Biarkan user login manual
    } catch (e) {
      // Jika error (network error, dll), biarkan user login manual
      // Tidak perlu show error, karena ini background check
      print('⚠️ [Login] Error checking session: $e');
      print('ℹ️ [Login] Showing login screen (user needs to login)');
    } finally {
      // Update state untuk menampilkan login screen jika session tidak valid
      if (mounted) {
        setState(() {
          _isCheckingSession = false;
        });
      }
    }
  }

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _onSubmit() async {
    if (!_formKey.currentState!.validate()) return;
    setState(() => _isLoading = true);
    try {
      final response = await dio.post(
        '/login',
        data: {
          'email': _emailController.text.trim(),
          'password': _passwordController.text.trim(),
        },
        options: Options(
          contentType: 'application/json',
          validateStatus: (status) => status != null && status < 500,
        ),
      );

      if (response.statusCode == 200) {
        print('✅ [Login] Login successful! Cookie should be saved automatically by CookieManager');
        // Cookie session tersimpan otomatis oleh CookieManager.
        // Verifikasi sesi dan ambil data user untuk cek role
        final meRes = await dio.get('/me');
        print('✅ [Login] /me response received, session verified');
        if (!mounted) return;

        // Ambil role dari response
        final dynamic meData = meRes.data;
        final Map<String, dynamic> userData = meData is Map<String, dynamic>
            ? meData
            : {};
        // Keep original role format (capitalized) for socket room joining
        // Backend uses capitalized role names for rooms (e.g., 'Finance', 'Employee')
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

        // Connect Socket.IO untuk real-time updates
        // Use original role format (capitalized) to match backend room names
        if (role.isNotEmpty && userId.isNotEmpty) {
          await SocketService.connect(role, userId);
          // Send FCM token to backend setelah login berhasil
          await FCMService.sendTokenToBackend(userId);
          // Update FCM user info cache untuk menghindari API call berulang
          FCMService.updateUserInfoCache(userId, role);
        }

        // Redirect berdasarkan role
        final roleLower = role.toLowerCase();
        try {
          await MediaCompressionService.syncFromServer();
        } catch (_) {}
        if (!mounted) return;
        if (roleLower == 'employee' || roleLower == 'karyawan') {
          Navigator.of(context).pushReplacementNamed('/dashboard-employee');
        } else if (roleLower == 'driver' || roleLower == 'pengemudi') {
          Navigator.of(context).pushReplacementNamed('/dashboard-driver');
        } else if (roleLower == 'finance') {
          Navigator.of(context).pushReplacementNamed('/dashboard-finance');
        } else if (roleLower == 'cars coordinator' ||
            roleLower == 'coordinator' ||
            roleLower == 'koordinator' ||
            roleLower == 'coordinator mobil' ||
            roleLower == 'koordinator mobil') {
          Navigator.of(context).pushReplacementNamed('/dashboard-coordinator');
        } else {
          Navigator.of(context).pushReplacementNamed('/dashboard');
        }
      } else {
        final msg = response.data is Map && response.data['msg'] != null
            ? response.data['msg']
            : 'Login gagal';
        if (mounted) {
          ScaffoldMessenger.of(context).showSnackBar(
            SnackBar(content: Text(msg), backgroundColor: Colors.red),
          );
        }
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Gagal terhubung ke server'),
            backgroundColor: Colors.red,
          ),
        );
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    
    // Jika sedang check session, tampilkan loading screen (tidak tampilkan login form)
    if (_isCheckingSession) {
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
    
    // Tampilkan login form jika session check selesai dan tidak ada session valid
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
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.symmetric(horizontal: 28.0),
            child: Form(
              key: _formKey,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  CircleAvatar(
                    radius: 42,
                    backgroundColor: Colors.white.withValues(alpha: 0.13),
                    child: const Icon(
                      Icons.directions_car,
                      color: Colors.white,
                      size: 48,
                    ),
                  ),
                  const SizedBox(height: 32),
                  Text(
                    'SIMASET',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.headlineMedium?.copyWith(
                      color: Colors.white,
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 8),
                  Text(
                    'Silakan masuk untuk melanjutkan',
                    textAlign: TextAlign.center,
                    style: theme.textTheme.bodyLarge?.copyWith(
                      color: Colors.white.withValues(alpha: 0.92),
                    ),
                  ),
                  const SizedBox(height: 28),
                  TextFormField(
                    controller: _emailController,
                    keyboardType: TextInputType.emailAddress,
                    textInputAction: TextInputAction.next,
                    style: const TextStyle(color: Colors.black87),
                    decoration: InputDecoration(
                      filled: true,
                      fillColor: Colors.white,
                      hintText: 'Email',
                      hintStyle: TextStyle(color: Colors.grey[700]),
                      floatingLabelBehavior: FloatingLabelBehavior.never,
                      contentPadding: const EdgeInsets.symmetric(
                        vertical: 14,
                        horizontal: 12,
                      ),
                      prefixIcon: const Icon(Icons.email_outlined),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: BorderSide.none,
                      ),
                    ),
                    validator: (value) {
                      if (value == null || value.trim().isEmpty) {
                        return 'Email tidak boleh kosong';
                      }
                      final email = value.trim();
                      final emailRegex = RegExp(r'^.+@.+\..+$');
                      if (!emailRegex.hasMatch(email)) {
                        return 'Format email tidak valid';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 16),
                  TextFormField(
                    controller: _passwordController,
                    obscureText: _obscure,
                    textInputAction: TextInputAction.done,
                    style: const TextStyle(color: Colors.black87),
                    onFieldSubmitted: (_) => _onSubmit(),
                    decoration: InputDecoration(
                      filled: true,
                      fillColor: Colors.white,
                      hintText: 'Password',
                      hintStyle: TextStyle(color: Colors.grey[700]),
                      floatingLabelBehavior: FloatingLabelBehavior.never,
                      contentPadding: const EdgeInsets.symmetric(
                        vertical: 14,
                        horizontal: 12,
                      ),
                      prefixIcon: const Icon(Icons.lock_outline),
                      border: OutlineInputBorder(
                        borderRadius: BorderRadius.circular(12),
                        borderSide: BorderSide.none,
                      ),
                      suffixIcon: IconButton(
                        icon: Icon(
                          _obscure ? Icons.visibility : Icons.visibility_off,
                        ),
                        color: Colors.grey[600],
                        onPressed: () => setState(() => _obscure = !_obscure),
                      ),
                    ),
                    validator: (value) {
                      if (value == null || value.isEmpty) {
                        return 'Password tidak boleh kosong';
                      }
                      if (value.length < 5) {
                        return 'Minimal 5 karakter';
                      }
                      return null;
                    },
                  ),
                  const SizedBox(height: 22),
                  SizedBox(
                    height: 48,
                    child: ElevatedButton(
                      style: ElevatedButton.styleFrom(
                        backgroundColor: Colors.white,
                        foregroundColor: theme.colorScheme.primary,
                        textStyle: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                        elevation: 1,
                      ),
                      onPressed: _isLoading ? null : _onSubmit,
                      child: _isLoading
                          ? const SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2,
                                color: Color(0xFF219150),
                              ),
                            )
                          : const Text('Login'),
                    ),
                  ),
                  const SizedBox(height: 20),
                  Row(
                    mainAxisAlignment: MainAxisAlignment.center,
                    children: [
                      Text(
                        'Belum punya akun?',
                        style: TextStyle(
                          color: Colors.white.withValues(alpha: 0.84),
                        ),
                      ),
                      TextButton(
                        onPressed: () {},
                        style: TextButton.styleFrom(
                          foregroundColor: Colors.white,
                        ),
                        child: const Text(
                          'Silahkan Hubungi Admin',
                          style: TextStyle(
                            color: Colors.white,
                            fontWeight: FontWeight.bold,
                            decoration: TextDecoration.underline,
                          ), 
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
