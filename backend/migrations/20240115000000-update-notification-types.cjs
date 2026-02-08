'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Update the ENUM type to include new notification types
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
  },

  async down(queryInterface, Sequelize) {
    // Revert back to original ENUM values
    await queryInterface.sequelize.query(`
      ALTER TABLE notifications 
      MODIFY COLUMN type ENUM(
        'new_request', 
        'maintenance_alert', 
        'policy_update', 
        'urgent_alert', 
        'payment_received', 
        'return_request', 
        'return_approved'
      ) NOT NULL;
    `);
  }
};
