'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasNotifications = tables.includes('notifications') || tables.includes('Notifications');
    const hasMessages = tables.includes('messages') || tables.includes('Messages');

    if (!hasNotifications) {
      await queryInterface.createTable('notifications', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        uuid: {
          type: Sequelize.STRING,
          allowNull: false,
          unique: true
        },
        type: {
          type: Sequelize.ENUM('new_request', 'maintenance_alert', 'policy_update', 'urgent_alert', 'payment_received'),
          allowNull: false
        },
        from_role: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        to_role: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        from_user_id: {
          type: Sequelize.STRING(36),
          allowNull: true
        },
        to_user_id: {
          type: Sequelize.STRING(36),
          allowNull: true
        },
        title: {
          type: Sequelize.STRING(255),
          allowNull: false
        },
        content: {
          type: Sequelize.TEXT,
          allowNull: false
        },
        data: {
          type: Sequelize.JSON,
          allowNull: true
        },
        is_read: {
          type: Sequelize.BOOLEAN,
          defaultValue: false
        },
        createdAt: {
          allowNull: false,
          type: Sequelize.DATE
        },
        updatedAt: {
          allowNull: false,
          type: Sequelize.DATE
        }
      });
    } else {
      console.warn('[create-universal-notifications] Skipping createTable for "notifications": already exists');
    }

    if (!hasMessages) {
      await queryInterface.createTable('messages', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        uuid: {
          type: Sequelize.STRING,
          allowNull: false,
          unique: true
        },
        type: {
          type: Sequelize.ENUM('otp', 'reject_feedback', 'inter_department', 'broadcast', 'payment_reminder'),
          allowNull: false
        },
        from_role: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        to_role: {
          type: Sequelize.STRING(50),
          allowNull: true
        },
        from_user_id: {
          type: Sequelize.STRING(36),
          allowNull: true
        },
        to_user_id: {
          type: Sequelize.STRING(36),
          allowNull: true
        },
        title: {
          type: Sequelize.STRING(255),
          allowNull: false
        },
        content: {
          type: Sequelize.TEXT,
          allowNull: false
        },
        data: {
          type: Sequelize.JSON,
          allowNull: true
        },
        is_read: {
          type: Sequelize.BOOLEAN,
          defaultValue: false
        },
        createdAt: {
          allowNull: false,
          type: Sequelize.DATE
        },
        updatedAt: {
          allowNull: false,
          type: Sequelize.DATE
        }
      });
    } else {
      console.warn('[create-universal-notifications] Skipping createTable for "messages": already exists');
    }

    // Add indexes for better performance if tables exist
    const notificationsIndexes = await queryInterface.showIndex('notifications').catch(() => []);
    const messagesIndexes = await queryInterface.showIndex('messages').catch(() => []);

    const notificationsIndexNames = notificationsIndexes.map((idx) => idx.name);
    const messagesIndexNames = messagesIndexes.map((idx) => idx.name);

    const notifIndexNameSet = new Set(
      notificationsIndexNames.map((name) => (name || '').toLowerCase())
    );
    const messageIndexNameSet = new Set(
      messagesIndexNames.map((name) => (name || '').toLowerCase())
    );

    if (!notifIndexNameSet.has('notifications_to_user_role_idx')) {
      await queryInterface.addIndex('notifications', ['to_user_id', 'to_role'], {
        name: 'notifications_to_user_role_idx'
      });
    }
    if (
      !notifIndexNameSet.has('notifications_created_at_idx') &&
      !notifIndexNameSet.has('notifications_created_at')
    ) {
      await queryInterface.addIndex('notifications', ['createdAt'], {
        name: 'notifications_created_at_idx'
      });
    }
    if (!messageIndexNameSet.has('messages_to_user_role_idx')) {
      await queryInterface.addIndex('messages', ['to_user_id', 'to_role'], {
        name: 'messages_to_user_role_idx'
      });
    }
    if (
      !messageIndexNameSet.has('messages_created_at_idx') &&
      !messageIndexNameSet.has('messages_created_at')
    ) {
      await queryInterface.addIndex('messages', ['createdAt'], {
        name: 'messages_created_at_idx'
      });
    }
  },

  async down(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasMessages = tables.includes('messages') || tables.includes('Messages');
    const hasNotifications = tables.includes('notifications') || tables.includes('Notifications');

    if (hasMessages) {
      await queryInterface.dropTable('messages');
    }
    if (hasNotifications) {
      await queryInterface.dropTable('notifications');
    }
  }
};
