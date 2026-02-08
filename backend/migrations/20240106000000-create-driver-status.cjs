'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasDriverStatus = tables.includes('driver_status') || tables.includes('Driver_status');

    if (!hasDriverStatus) {
      await queryInterface.createTable('driver_status', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        user_id: {
          type: Sequelize.STRING,
          allowNull: false,
          references: {
            model: 'users',
            key: 'uuid'
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE'
        },
        status: {
          type: Sequelize.ENUM('available', 'on_trip', 'busy', 'off_duty'),
          defaultValue: 'available',
          allowNull: false
        },
        current_trip_id: {
          type: Sequelize.STRING,
          allowNull: true,
          references: {
            model: 'pengajuan',
            key: 'uuid'
          },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL'
        },
        last_update: {
          type: Sequelize.DATE,
          defaultValue: Sequelize.NOW,
          allowNull: false
        },
        notes: {
          type: Sequelize.TEXT,
          allowNull: true
        }
      });

      await queryInterface.addIndex('driver_status', ['user_id'], {
        unique: true,
        name: 'driver_status_user_id_unique'
      });

      await queryInterface.addIndex('driver_status', ['status'], {
        name: 'driver_status_status_index'
      });

      await queryInterface.addIndex('driver_status', ['current_trip_id'], {
        name: 'driver_status_current_trip_id_index'
      });
    } else {
      console.warn('[create-driver-status] Skipping createTable: "driver_status" already exists');
    }
  },

  async down(queryInterface, Sequelize) {
    const tables = await queryInterface.showAllTables();
    const hasDriverStatus = tables.includes('driver_status') || tables.includes('Driver_status');

    if (hasDriverStatus) {
      await queryInterface.dropTable('driver_status');
    }
  }
};
