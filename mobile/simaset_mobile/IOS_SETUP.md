# Panduan Setup iOS untuk SIMASET Mobile

## ✅ Yang Sudah Dikonfigurasi

1. **Folder iOS** - Sudah dibuat dengan `flutter create --platforms=ios`
2. **pubspec.yaml** - iOS launcher icons sudah diaktifkan
3. **Info.plist** - Permissions sudah dikonfigurasi:
   - Photo Library (baca & tulis)
   - Camera
   - Microphone
   - Background notifications
   - App Transport Security (untuk HTTP)
4. **Nama Aplikasi** - Sudah diubah menjadi "Simaset"

## ⚠️ Yang Masih Perlu Dilakukan

### 1. Firebase Configuration untuk iOS

**Langkah:**
1. Buka [Firebase Console](https://console.firebase.google.com/)
2. Pilih project yang sama dengan Android
3. Klik **Add App** → **iOS**
4. Masukkan **Bundle ID** (bisa dilihat di `ios/Runner.xcodeproj/project.pbxproj` atau buka dengan Xcode)
5. Download file `GoogleService-Info.plist`
6. Copy file tersebut ke folder: `ios/Runner/GoogleService-Info.plist`

**Catatan:** Bundle ID biasanya format: `com.example.simaset_mobile` atau sesuai yang Anda set di Firebase Console.

### 2. Install Dependencies iOS

Jalankan perintah berikut untuk menginstall dependencies iOS:

```bash
cd ios
pod install
cd ..
```

**Catatan:** Perlu **CocoaPods** terlebih dahulu. Install dengan:
```bash
sudo gem install cocoapods
```

### 3. Generate Launcher Icons

Jalankan perintah untuk generate icon iOS:

```bash
flutter pub run flutter_launcher_icons
```

### 4. Build untuk iOS

**Untuk Development:**
```bash
flutter build ios --debug
```

**Untuk Release:**
```bash
flutter build ios --release
```

**Untuk Simulator:**
```bash
flutter run -d ios
```

**Untuk Physical Device:**
- Buka `ios/Runner.xcworkspace` dengan Xcode
- Connect iPhone/iPad via USB
- Pilih device di Xcode
- Klik Run (atau `flutter run`)

## 📝 Catatan Penting

### URL Handling
- Kode sudah menggunakan `Platform.isAndroid` untuk handle localhost
- **iOS Simulator** menggunakan `localhost` langsung (tidak perlu `10.0.2.2` seperti Android emulator)
- **iOS Physical Device** perlu menggunakan IP address komputer (bukan localhost)

### Dependencies
Semua dependencies yang digunakan sudah kompatibel dengan iOS:
- ✅ `firebase_core` & `firebase_messaging`
- ✅ `flutter_local_notifications`
- ✅ `image_picker`
- ✅ `video_player` & `chewie`
- ✅ `url_launcher`
- ✅ `permission_handler`
- ✅ `socket_io_client`
- ✅ Dan lainnya

### Permissions
Permissions sudah dikonfigurasi di `Info.plist`. iOS akan otomatis meminta permission saat pertama kali digunakan.

### Firebase Cloud Messaging (FCM)
- FCM sudah dikonfigurasi untuk iOS
- Perlu `GoogleService-Info.plist` (lihat langkah 1)
- Background notifications sudah dikonfigurasi di `Info.plist` dengan `UIBackgroundModes`

## 🔧 Troubleshooting

### Error: "No Podfile found"
```bash
cd ios
pod init
pod install
```

### Error: "CocoaPods not installed"
```bash
sudo gem install cocoapods
```

### Error: "Firebase initialization error"
- Pastikan `GoogleService-Info.plist` sudah ada di `ios/Runner/`
- Pastikan Bundle ID di Firebase Console sama dengan di Xcode

### Error: "Signing for Runner requires a development team"
- Buka `ios/Runner.xcworkspace` dengan Xcode
- Pilih **Runner** di Project Navigator
- Pilih tab **Signing & Capabilities**
- Pilih **Team** (perlu Apple Developer Account)

## 📱 Testing

Setelah setup selesai, test dengan:

1. **Simulator:**
   ```bash
   flutter run -d ios
   ```

2. **Physical Device:**
   - Connect iPhone/iPad
   - Buka Xcode → `ios/Runner.xcworkspace`
   - Pilih device dan Run

## ✅ Checklist

- [ ] `GoogleService-Info.plist` sudah ada di `ios/Runner/`
- [ ] `pod install` sudah dijalankan
- [ ] Launcher icons sudah di-generate
- [ ] Bundle ID sudah sesuai dengan Firebase
- [ ] Apple Developer Account sudah setup (untuk physical device)
- [ ] App sudah bisa di-build dan di-run

## 🎯 Next Steps

Setelah semua setup selesai, aplikasi bisa digunakan di iOS sama seperti Android!

