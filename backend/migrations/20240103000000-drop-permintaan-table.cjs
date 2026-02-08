'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Drop the old 'permintaan' table since it's been renamed to 'pengajuan'
    await queryInterface.dropTable('permintaan');
  },

  async down(queryInterface, Sequelize) {
    // Recreate the 'permintaan' table if needed for rollback
    await queryInterface.createTable('permintaan', {
      uuid: {
        allowNull: false,
        primaryKey: true,
        type: Sequelize.STRING,
        defaultValue: Sequelize.UUIDV4
      },
      car_id: {
        type: Sequelize.STRING,
        allowNull: false,
        references: {
          model: 'mobil',
          key: 'uuid'
        },
        onUpdate: 'CASCADE',
        onDelete: 'CASCADE'
      },
      driver_id: {
        type: Sequelize.STRING,
        allowNull: true,
        references: {
          model: 'users',
          key: 'uuid'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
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
      borrowed_at_plan: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      returned_at_plan: {
        type: Sequelize.DATEONLY,
        allowNull: false
      },
      borrowed_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      returned_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      status: {
        type: Sequelize.ENUM('pending', 'approved', 'borrowed', 'returned', 'rejected'),
        allowNull: false,
        defaultValue: 'pending'
      },
      purpose: {
        type: Sequelize.TEXT,
        allowNull: false
      },
      otp_code: {
        type: Sequelize.STRING,
        allowNull: true
      },
      otp_expired_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      approved_by: {
        type: Sequelize.STRING,
        allowNull: true,
        references: {
          model: 'users',
          key: 'uuid'
        },
        onUpdate: 'CASCADE',
        onDelete: 'SET NULL'
      },
      approved_at: {
        type: Sequelize.DATE,
        allowNull: true
      },
      createdAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      },
      updatedAt: {
        allowNull: false,
        type: Sequelize.DATE,
        defaultValue: Sequelize.literal('CURRENT_TIMESTAMP')
      }
    });
  }
};
