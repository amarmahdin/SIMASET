import 'package:socket_io_client/socket_io_client.dart' as io;
import 'package:flutter/foundation.dart';
import 'dart:io' show Platform;

class SocketService {
  static io.Socket? _socket;
  static bool _isConnecting = false;
  static final Map<String, List<Function(dynamic)>> _pendingListeners = {};
  // Store callback references for proper cleanup
  static final Map<String, List<Function(dynamic)>> _activeListeners = {};

  // Get socket instance
  static io.Socket? get socket => _socket;

  // Check if connected
  static bool get isConnected => _socket?.connected ?? false;

  // Connect to Socket.IO server
  static Future<void> connect(String role, String userId) async {
    if (_socket?.connected == true) {
      // Already connected, just update room
      updateRoom(role, userId);
      return;
    }

    if (_isConnecting) {
      // Connection in progress, wait for it
      return;
    }

    _isConnecting = true;

    try {
      // Determine server URL - same as API base URL
      String serverUrl = const String.fromEnvironment(
        'API_BASE',
        defaultValue: 'http://10.0.2.2:5000',
      );
      if (serverUrl == 'http://10.0.2.2:5000' || serverUrl.isEmpty) {
        // Default: Android emulator uses 10.0.2.2, iOS simulator uses localhost
        if (!kIsWeb && Platform.isIOS) {
          serverUrl = 'http://localhost:5000';
        } else {
          serverUrl = 'http://10.0.2.2:5000';
        }
      }

      _socket = io.io(serverUrl, <String, dynamic>{
        'transports': ['websocket', 'polling'],
        'autoConnect': true,
        'forceNew': false,
        'reconnection': true,
        'reconnectionDelay': 2000,
        'reconnectionAttempts': 5,
        'timeout': 10000,
      });

      _socket!.onConnect((_) {
        debugPrint('✅ Socket.IO connected: ${_socket!.id}');
        // Join room after connection
        updateRoom(role, userId);
        // Flush pending listeners
        if (_pendingListeners.isNotEmpty) {
          _pendingListeners.forEach((event, callbacks) {
            for (final cb in callbacks) {
              _socket!.on(event, (data) {
                debugPrint(
                  '📨 [SocketService] Received event: $event with data: $data',
                );
                cb(data);
              });
            }
          });
          _pendingListeners.clear();
        }
        // Re-register all active listeners after connection (for reconnection scenarios)
        if (_activeListeners.isNotEmpty) {
          _activeListeners.forEach((event, callbacks) {
            for (final cb in callbacks) {
              _socket!.on(event, (data) {
                debugPrint(
                  '📨 [SocketService] Received event: $event with data: $data',
                );
                cb(data);
              });
            }
          });
          debugPrint('🔄 Re-registered ${_activeListeners.length} event listeners after connect');
        }
      });

      _socket!.onDisconnect((reason) {
        debugPrint('⚠️ Socket.IO disconnected: $reason');
      });

      _socket!.onConnectError((error) {
        debugPrint('❌ Socket.IO connection error: $error');
      });

      _socket!.onReconnect((attemptNumber) {
        debugPrint('🔄 Socket.IO reconnected after $attemptNumber attempts');
        // Rejoin room after reconnection
        updateRoom(role, userId);
        // Re-register all active listeners after reconnection
        if (_activeListeners.isNotEmpty) {
          _activeListeners.forEach((event, callbacks) {
            for (final cb in callbacks) {
              _socket!.on(event, (data) {
                debugPrint(
                  '📨 [SocketService] Received event: $event with data: $data',
                );
                cb(data);
              });
            }
          });
          debugPrint('🔄 Re-registered ${_activeListeners.length} event listeners after reconnect');
        }
      });

      _socket!.onError((error) {
        debugPrint('❌ Socket.IO error: $error');
      });
    } catch (e) {
      debugPrint('❌ Failed to initialize Socket.IO: $e');
    } finally {
      _isConnecting = false;
    }
  }

  // Update room (role and user-specific)
  static void updateRoom(String role, String userId) {
    if (_socket?.connected != true) {
      debugPrint('⚠️ Socket not connected, cannot update room');
      return;
    }

    // Update current room context

    // Join role-based room
    _socket!.emit('join-room', {'role': role, 'userId': userId});
    debugPrint('📡 Joined room: role=$role, userId=$userId');
  }

  // Listen to event
  static void on(String event, Function(dynamic) callback) {
    // Store callback reference for proper cleanup
    _activeListeners.putIfAbsent(event, () => []);
    _activeListeners[event]!.add(callback);
    
    if (_socket == null) {
      // Buffer listeners until socket is created and connected
      _pendingListeners.putIfAbsent(event, () => []);
      _pendingListeners[event]!.add(callback);
      debugPrint('⏳ Buffered listener for event: $event (socket not ready)');
      return;
    }

    _socket!.on(event, (data) {
      debugPrint('📨 [SocketService] Received event: $event with data: $data');
      callback(data);
    });
    debugPrint(
      '👂 [SocketService] Listening to event: $event (socket connected: ${_socket!.connected})',
    );
  }

  // Remove listener - remove specific callback if provided, otherwise remove all
  static void off(String event, [Function? callback]) {
    if (_socket == null) return;
    
    if (callback != null) {
      // Remove specific callback
      _socket!.off(event, callback as void Function(dynamic)?);
      // Remove from active listeners map
      _activeListeners[event]?.remove(callback);
      if (_activeListeners[event]?.isEmpty == true) {
        _activeListeners.remove(event);
      }
      debugPrint('🔇 Removed specific listener for event: $event');
    } else {
      // Remove all listeners for this event
      _socket!.off(event);
      _activeListeners.remove(event);
      debugPrint('🔇 Removed all listeners for event: $event');
    }
  }

  // Emit event
  static void emit(String event, dynamic data) {
    if (_socket?.connected != true) {
      debugPrint('⚠️ Socket not connected, cannot emit $event');
      return;
    }
    _socket!.emit(event, data);
  }

  // Disconnect
  static void disconnect() {
    if (_socket != null) {
      _socket!.disconnect();
      _socket!.dispose();
      _socket = null;
      debugPrint('🔌 Socket.IO disconnected');
    }
  }

  // Reconnect with new role/userId
  static Future<void> reconnect(String role, String userId) async {
    disconnect();
    await connect(role, userId);
  }
}
