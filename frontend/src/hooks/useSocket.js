import { useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { API_BASE } from '../utils/apiBase.js';

// Global socket instance
let globalSocketInstance = null;

const useSocket = (userRole, userId) => {
  const socketRef = useRef(null);
  

  useEffect(() => {
    // Use global socket instance to prevent multiple connections
    if (!globalSocketInstance && !socketRef.current) {
      try {
        globalSocketInstance = socketRef.current = io(API_BASE, {
          path: '/socket.io',
          withCredentials: true,
          transports: ['websocket', 'polling'],
          timeout: 10000,
          forceNew: false,
          reconnection: true,
          reconnectionDelay: 2000,
          reconnectionAttempts: 5,
          maxReconnectionAttempts: 5,
          autoConnect: true,
          upgrade: true,
          rememberUpgrade: false
        });

        const socket = socketRef.current;

        // Handle connection events
        socket.on('connect', () => {
          // console.log('WebSocket connected:', socket.id);
          // Join room immediately on connect if we have role and userId
          const storedRole = localStorage.getItem('userRole');
          const storedUserId = localStorage.getItem('userId');
          if (storedRole && storedUserId) {
            socket.emit('join-room', { role: storedRole, userId: storedUserId });
            console.log('✅ Auto-joined room on connect:', { role: storedRole, userId: storedUserId });
          } else if (storedRole) {
            socket.emit('join-room', storedRole);
            console.log('✅ Auto-joined role room on connect:', storedRole);
          }
        });

        socket.on('disconnect', () => {
          // console.log('WebSocket disconnected');
        });

        socket.on('connect_error', (error) => {
          // Log connection errors for debugging
          if (error.message && !error.message.includes('Invalid namespace')) {
            console.log('WebSocket connection error:', error.message);
          }
        });

        socket.on('reconnect', () => {
          // console.log('WebSocket reconnected after', attemptNumber, 'attempts');
        });

        socket.on('reconnect_error', (error) => {
          // Log reconnection errors for debugging
          if (error.message && !error.message.includes('Invalid namespace')) {
            console.log('WebSocket reconnection error:', error.message);
          }
        });

        socket.on('reconnect_failed', () => {
          // console.log('WebSocket reconnection failed - falling back to polling');
        });

      } catch (error) {
        console.error('Failed to initialize WebSocket:', error);
      }
    }

    // Cleanup on unmount
    return () => {
      // Don't cleanup global socket, let it persist across components
      socketRef.current = globalSocketInstance;
    };
  }, []);

  // Method to update room if user role changes
  const updateRoom = (newUserRole, newUserId) => {
    if (globalSocketInstance && globalSocketInstance.connected) {
      // console.log('Updating room with new role:', newUserRole, 'userId:', newUserId);
      globalSocketInstance.emit('join-room', { role: newUserRole, userId: newUserId });
    }
  };

  // Rejoin or join room when role/id changes
  useEffect(() => {
    if (globalSocketInstance && globalSocketInstance.connected) {
      if (userRole && userId) {
        globalSocketInstance.emit('join-room', { role: userRole, userId });
      } else if (userRole) {
        globalSocketInstance.emit('join-room', userRole);
      }
    }
  }, [userRole, userId]);

  return { socket: globalSocketInstance || socketRef.current, updateRoom };
};

export default useSocket;
