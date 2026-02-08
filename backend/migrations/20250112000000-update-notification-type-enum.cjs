'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Update ENUM to include all notification types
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
        'request_rejected',
        'reimburse_submitted',
        'reimburse_approved',
        'reimburse_approved_with_proof',
        'reimburse_rejected',
        'inspection_pending',
        'inspection_rejected',
        'advance_submitted',
        'advance_approved',
        'advance_rejected',
        'wallet_topup'
      ) NOT NULL
    `);
    
    console.log('✅ Updated notifications.type ENUM to include all notification types (including advance types)');
  },

  async down(queryInterface, Sequelize) {
    // Revert to original ENUM (but keep reimburse types for safety)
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
      ) NOT NULL
    `);
    
    console.log('⚠️ Reverted notifications.type ENUM (this may cause data loss!)');
  }
};

