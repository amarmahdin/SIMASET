import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';

class SoundService {
  static bool _soundEnabled = true; // Default enabled

  // Initialize sound service (no-op, but kept for consistency)
  static Future<void> initialize() async {
  }

  // Play notification sound
  static Future<void> playNotificationSound() async {
    if (!_soundEnabled) {
      debugPrint('🔇 Sound is disabled');
      return;
    }

    try {
      // Use Flutter's SystemSound (light weight, built-in, no file needed)
      // SystemSoundType.alert plays the system's default alert sound
      SystemSound.play(SystemSoundType.alert);
      debugPrint('🔔 Notification sound played');
    } catch (e) {
      debugPrint('❌ Failed to play notification sound: $e');
    }
  }

  // Enable/disable sound
  static void setSoundEnabled(bool enabled) {
    _soundEnabled = enabled;
    debugPrint('🔊 Sound ${enabled ? "enabled" : "disabled"}');
  }

  // Check if sound is enabled
  static bool get isSoundEnabled => _soundEnabled;

  // Dispose resources (no-op for SystemSound, but kept for consistency)
  static Future<void> dispose() async {
    debugPrint('🔇 Sound service disposed');
  }
}

