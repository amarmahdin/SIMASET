SIMASET Mobile (Flutter) – Guide

Dokumen ini menjelaskan cara menyiapkan aplikasi mobile (Flutter) yang terintegrasi dengan backend SIMASET Anda. Ada 2 jalur:
- Quick Start (pakai session cookies – backend Anda saat ini sudah mendukung)
- Rekomendasi Produksi (pakai JWT – lebih aman dan skalabel)

0. Prasyarat
- Flutter SDK terbaru (3.x)
- Android Studio (Android SDK + emulator) / Xcode (untuk iOS)
- VS Code atau Android Studio (opsional)
- Backend SIMASET berjalan (default: http://localhost:5000)

1. Struktur Direktori (disarankan)
- Root proyek ini (monorepo)
  - backend/ (Node.js Express + Socket.IO)
  - frontend/ (React web)
  - mobile/ (folder ini)

Anda bebas menaruh proyek Flutter di dalam `mobile/` atau di luar repo; keduanya valid.

2. Buat Proyek Flutter
Jalankan di terminal (PowerShell/cmd) pada folder `mobile/`:

cd mobile
flutter create simaset_mobile
cd simaset_mobile

Ini membuat aplikasi Flutter bernama `simaset_mobile` di dalam `mobile/`.

3. Tentukan Mode Integrasi
Opsi A – Quick Start (Session Cookie)
- Tanpa ubah backend. Flutter akan menyimpan cookie session dan otomatis kirim di setiap request.
- Tambahkan dependensi ke pubspec.yaml:
  - dio
  - cookie_jar
  - dio_cookie_manager
- Contoh inisialisasi (pseudo):
  - Base URL: String.fromEnvironment('API_BASE', defaultValue: 'http://10.0.2.2:5000')
  - Interceptor CookieManager agar cookie tersimpan/terkirim otomatis
- Login (POST /login) → cookie otomatis tersimpan; panggilan berikutnya membawa cookie.
- Catatan: Untuk production, gunakan HTTPS dan setelan cookie yang benar (secure, sameSite) di backend.

Opsi B – Rekomendasi Produksi (JWT)
- Tambah endpoint JWT di backend:
  - POST /auth/login → { accessToken, refreshToken }
  - POST /auth/refresh → accessToken baru
  - POST /auth/logout → revoke/blacklist refreshToken
  - Middleware verifikasi JWT untuk protected routes
- Tambahkan dependensi di Flutter:
  - dio
  - flutter_secure_storage
- Pola client:
  - Simpan refreshToken di secure storage
  - Simpan accessToken di memori dan sisipkan header Authorization: Bearer <token> via Dio interceptor
  - Saat 401 → panggil /auth/refresh, perbarui access token, retry request

4. Konfigurasi Environment
- Gunakan --dart-define agar base URL fleksibel:
  - flutter run --dart-define=API_BASE=http://10.0.2.2:5000
- Android emulator: 10.0.2.2 → mengarah ke localhost PC
- iOS simulator: bisa http://localhost:5000
- Device fisik: gunakan IP jaringan PC, contoh http://192.168.1.10:5000

5. Fitur Minimum MVP (Direkomendasikan)
1) Auth
   - Login (username/email + password)
   - Simpan sesi (cookie) atau token (JWT)
   - Profil (GET /me jika tersedia)
2) Daftar & Detail
   - Pengajuan: GET /pengajuan (pagination), detail GET /pengajuan/:uuid
   - Permintaan (admin/driver): GET /permintaan, detail GET /permintaan/:uuid
   - Mobil & Users: GET /mobils, /users (sesuai role)
3) Aksi Utama
   - Approve/Reject (PUT /permintaan/:uuid/approve|reject)
   - Return (POST /permintaan/:uuid/return)
   - Buat/Edit/Hapus sesuai izin
4) Upload Foto
   - multipart/form-data → akses via /uploads/...
5) Notifikasi
   - Quick: polling /notifications/all & /messages/all
   - Realtime: socket_io_client (opsional)
     - Setelah login, connect Socket.IO dan emit join-room dengan { role, userId }

6. Menjalankan Aplikasi
- Pastikan backend berjalan di http://localhost:5000
- Android emulator:
  - flutter run -d emulator-5554 --dart-define=API_BASE=http://10.0.2.2:5000
- iOS simulator (Mac):
  - flutter run -d ios --dart-define=API_BASE=http://localhost:5000

7. Checklist Keamanan (Produksi)
- Backend di HTTPS (SSL)
- Rate limiting untuk /login, /auth/refresh
- Helmet (HTTP headers) di Express
- Validasi payload (Joi/Zod) di endpoint
- Jika JWT: rotasi refresh token + deteksi reuse, blacklist saat logout

8. Saran Arsitektur Flutter
- State management: Provider / Riverpod / Bloc (pilih salah satu)
- Folder:
  - lib/api/ (client Dio, models, services)
  - lib/features/ (screen per fitur: auth, pengajuan, permintaan)
  - lib/widgets/ (komponen UI reusable)
- Interceptor Dio untuk auth (inject token, auto-refresh, retry)

9. Langkah Anda Selanjutnya
1) Tentukan mode: Quick Start (session) atau JWT.
2) Buat project Flutter (langkah #2) di folder ini.
3) Tambahkan dependency sesuai mode (#3), set API_BASE (#4).
4) Implementasi halaman Login → List Pengajuan/Permintaan → Detail & Aksi.
5) Coba run di emulator/device (#6).
6) (Opsional) Tambahkan Socket.IO untuk notifikasi realtime.

Catatan: Jika Anda mau, kami bisa menambahkan boilerplate kode Flutter (Dio client + auth flow) di mobile/simaset_mobile/ agar langsung siap jalan.

