'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Add new ENUM values for reimburse notifications
    await queryInterface.sequelize.query(`
      ALTER TABLE notifications 
      MODIFY COLUMN type ENUM(
        'new_request', 
        'maintenance_alert', 
        'policy_update', 
        'urgent_alert', 
        'payment_received', 
        'return_request', 
        'return_approved', 
        'driver_assigned', 
        'request_approved',
        'reimburse_submitted',
        'reimburse_approved',
        'reimburse_rejected'
      ) NOT NULL;
    `);
  },

  async down(queryInterface, Sequelize) {
    // Remove the new ENUM values
    await queryInterface.sequelize.query(`
      ALTER TABLE notifications 
      MODIFY COLUMN type ENUM(
        'new_request', 
        'maintenance_alert', 
        'policy_update', 
        'urgent_alert', 
        'payment_received', 
        'return_request', 
        'return_approved', 
        'driver_assigned', 
        'request_approved'
      ) NOT NULL;
    `);
  }
};
