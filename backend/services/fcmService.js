import admin from '../config/firebaseAdmin.js';
import Users from '../models/UserModel.js';

/**
 * Send FCM notification to user
 * @param {string} userId - User UUID
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {object} data - Additional data (payload, etc.)
 */
export const sendNotification = async (userId, title, body, data = {}) => {
  try {
    // Get user FCM token
    const user = await Users.findOne({ where: { uuid: userId } });
    if (!user || !user.fcm_token) {
      console.log(`⚠️ User ${userId} has no FCM token`);
      return null;
    }

    // Untuk foreground: kirim dengan notification field agar Flutter onMessage handler bisa menangani
    // Untuk background/terminated: notification field akan otomatis ditampilkan oleh sistem
    const message = {
      notification: {
        title: title,
        body: body,
      },
      data: {
        ...data,
        payload: data.payload || '',
        title: title, // Tambahkan title dan body di data juga untuk fallback
        body: body,
        content: body,
        click_action: 'FLUTTER_NOTIFICATION_CLICK',
        to_user_id: userId || '', // Tambahkan to_user_id untuk filtering di mobile
        to_role: data.to_role || '', // Tambahkan to_role untuk filtering di mobile
      },
      token: user.fcm_token,
      android: {
        priority: 'high',
        notification: {
          channelId: 'high_importance_channel',
          sound: 'default',
          priority: 'high',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
            alert: {
              title: title,
              body: body,
            },
          },
        },
      },
    };

    console.log(`📱 [FCM] Sending to user ${userId} with title: "${title}", body: "${body}"`);
    console.log(`📱 [FCM] Payload: ${data.payload || 'N/A'}`);
    console.log(`📱 [FCM] Token: ${user.fcm_token?.substring(0, 20)}...`);
    
    const response = await admin.messaging().send(message);
    console.log(`✅ [FCM] Notification sent to ${userId}: ${response}`);
    return response;
  } catch (error) {
    console.error(`❌ Error sending FCM notification to ${userId}: ${error.message}`);
    // If token is invalid, remove it
    // Handle berbagai error code untuk invalid token:
    // - messaging/invalid-registration-token
    // - messaging/registration-token-not-registered
    // - messaging/not-found (Requested entity was not found)
    // - Error message contains "Requested entity was not found"
    const isInvalidToken = 
      error.code === 'messaging/invalid-registration-token' || 
      error.code === 'messaging/registration-token-not-registered' ||
      error.code === 'messaging/not-found' ||
      (error.message && error.message.includes('Requested entity was not found'));
    
    if (isInvalidToken) {
      await Users.update(
        { fcm_token: null },
        { where: { uuid: userId } }
      );
      console.log(`🗑️ Removed invalid FCM token for user ${userId} (error: ${error.code || error.message})`);
    }
    return null;
  }
};

/**
 * Send FCM notification to multiple users
 * @param {string[]} userIds - Array of User UUIDs
 * @param {string} title - Notification title
 * @param {string} body - Notification body
 * @param {object} data - Additional data (payload, etc.)
 */
export const sendNotificationToMultiple = async (userIds, title, body, data = {}) => {
  try {
    const users = await Users.findAll({
      where: { uuid: userIds },
      attributes: ['uuid', 'fcm_token']
    });

    // Filter dan deduplicate tokens (jika ada user yang berbeda tapi token sama = device yang sama)
    // CRITICAL: Untuk role-based notifications (seperti advance_submitted ke Finance),
    // kita hanya perlu 1 FCM per device, bukan per user
    // Jadi kita deduplicate berdasarkan token (1 token = 1 device)
    const tokenMap = new Map(); // Map<token, userId[]> untuk tracking
    users.forEach(u => {
      if (u.fcm_token) {
        if (!tokenMap.has(u.fcm_token)) {
          tokenMap.set(u.fcm_token, []);
        }
        tokenMap.get(u.fcm_token).push(u.uuid);
      }
    });

    const tokens = Array.from(tokenMap.keys());

    if (tokens.length === 0) {
      console.log('⚠️ No valid FCM tokens found');
      return null;
    }

    // Log jika ada token duplikat (multiple users di device yang sama)
    tokenMap.forEach((userIdsForToken, token) => {
      if (userIdsForToken.length > 1) {
        console.log(`⚠️ [FCM] Token ${token.substring(0, 20)}... is shared by ${userIdsForToken.length} users: ${userIdsForToken.join(', ')}`);
        console.log(`ℹ️ [FCM] Sending 1 FCM to this device (token) for ${userIdsForToken.length} users`);
      }
    });
    
    console.log(`📱 [FCM] Deduplicated: ${userIds.length} users -> ${tokens.length} unique tokens (devices)`);

    // Untuk foreground: kirim dengan notification field agar Flutter onMessage handler bisa menangani
    // Untuk background/terminated: notification field akan otomatis ditampilkan oleh sistem
    const message = {
      notification: {
        title: title,
        body: body,
      },
      data: {
        ...data,
        payload: data.payload || '',
        title: title, // Tambahkan title dan body di data juga untuk fallback
        body: body,
        content: body,
        click_action: 'FLUTTER_NOTIFICATION_CLICK',
        to_user_ids: userIds.join(','), // Tambahkan to_user_ids untuk filtering di mobile
        to_role: data.to_role || '', // Tambahkan to_role untuk filtering di mobile
      },
      tokens: tokens,
      android: {
        priority: 'high',
        notification: {
          channelId: 'high_importance_channel',
          sound: 'default',
          priority: 'high',
        },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            badge: 1,
            alert: {
              title: title,
              body: body,
            },
          },
        },
      },
    };

    console.log(`📱 [FCM] Sending to ${tokens.length} tokens with title: "${title}", body: "${body}"`);
    console.log(`📱 [FCM] Payload: ${data.payload || 'N/A'}`);
    
    const response = await admin.messaging().sendEachForMulticast(message);
    console.log(`✅ [FCM] Notifications sent: ${response.successCount}/${tokens.length}`);
    if (response.failureCount > 0) {
      console.log(`⚠️ [FCM] ${response.failureCount} notifications failed`);
      
      // Clean invalid tokens
      const invalidTokens = [];
      response.responses.forEach((resp, idx) => {
        if (!resp.success) {
          const error = resp.error;
          const errorCode = error?.code;
          const errorMessage = error?.message || '';
          
          console.error(`❌ [FCM] Failed for token ${idx}: ${errorMessage}`);
          
          // Check if token is invalid
          const isInvalidToken = 
            errorCode === 'messaging/invalid-registration-token' || 
            errorCode === 'messaging/registration-token-not-registered' ||
            errorCode === 'messaging/not-found' ||
            errorMessage.includes('Requested entity was not found');
          
          if (isInvalidToken && tokens[idx]) {
            invalidTokens.push(tokens[idx]);
          }
        }
      });
      
      // Remove invalid tokens from database
      if (invalidTokens.length > 0) {
        await Users.update(
          { fcm_token: null },
          { where: { fcm_token: invalidTokens } }
        );
        console.log(`🗑️ Removed ${invalidTokens.length} invalid FCM tokens from database`);
      }
    }
    return response;
  } catch (error) {
    console.error(`❌ Error sending FCM notifications: ${error.message}`);
    return null;
  }
};

