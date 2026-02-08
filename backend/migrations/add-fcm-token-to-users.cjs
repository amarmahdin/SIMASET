'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    await queryInterface.addColumn('users', 'fcm_token', {
      type: Sequelize.TEXT,
      allowNull: true,
      comment: 'Firebase Cloud Messaging token for push notifications'
    });
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeColumn('users', 'fcm_token');
  }
};

