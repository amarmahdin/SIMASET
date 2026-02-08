import java.util.Properties
import java.io.FileInputStream

plugins {
    id("com.android.application")
    id("kotlin-android")
    // The Flutter Gradle Plugin must be applied after the Android and Kotlin Gradle plugins.
    id("dev.flutter.flutter-gradle-plugin")
    // Google Services plugin untuk Firebase
    id("com.google.gms.google-services")
}

// Load keystore properties untuk release signing
val keystoreProperties = Properties()
val keystorePropertiesFile = rootProject.file("key.properties")
if (keystorePropertiesFile.exists()) {
    keystoreProperties.load(FileInputStream(keystorePropertiesFile))
}

android {
    namespace = "com.example.simaset_mobile"
    compileSdk = flutter.compileSdkVersion
    ndkVersion = flutter.ndkVersion

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
        isCoreLibraryDesugaringEnabled = true
    }

    kotlinOptions {
        jvmTarget = JavaVersion.VERSION_11.toString()
    }

    defaultConfig {
        // TODO: Specify your own unique Application ID (https://developer.android.com/studio/build/application-id.html).
        applicationId = "com.example.simaset_mobile"
        // You can update the following values to match your application needs.
        // For more information, see: https://flutter.dev/to/review-gradle-config.
        minSdk = flutter.minSdkVersion
        targetSdk = flutter.targetSdkVersion
        versionCode = flutter.versionCode
        versionName = flutter.versionName
        
        // Support semua arsitektur Android (universal APK)
        ndk {
            abiFilters += listOf("armeabi-v7a", "arm64-v8a", "x86", "x86_64")
        }
    }

    // Disable split APKs untuk membuat universal APK
    // Universal APK support semua arsitektur dalam satu file
    splits {
        abi {
            isEnable = false  // Disable split per ABI
        }
    }

    // Signing configs untuk release build
    signingConfigs {
        if (keystorePropertiesFile.exists()) {
            create("release") {
                keyAlias = keystoreProperties["keyAlias"] as String
                keyPassword = keystoreProperties["keyPassword"] as String
                // Path keystore: dari android/app ke android/upload-keystore.jks
                val keystoreFileName = keystoreProperties["storeFile"] as String
                val keystoreFile = rootProject.file(keystoreFileName)
                storeFile = keystoreFile
                storePassword = keystoreProperties["storePassword"] as String
            }
        }
    }

    buildTypes {
        release {
            if (keystorePropertiesFile.exists()) {
                // Use release signing jika key.properties ada
                signingConfig = signingConfigs.getByName("release")
            } else {
                // Fallback ke debug signing jika key.properties tidak ada
                signingConfig = signingConfigs.getByName("debug")
            }
        }
    }
}

dependencies {
    coreLibraryDesugaring("com.android.tools:desugar_jdk_libs:2.1.4")
    // Firebase BOM untuk manage Firebase library versions
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    // Firebase Cloud Messaging
    implementation("com.google.firebase:firebase-messaging")
}

flutter {
    source = "../.."
}
