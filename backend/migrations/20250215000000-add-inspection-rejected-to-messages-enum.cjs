'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Add 'inspection_rejected' to messages.type ENUM
    await queryInterface.sequelize.query(`
      ALTER TABLE messages 
      MODIFY COLUMN type ENUM(
        'otp',
        'reject_feedback',
        'inspection_rejected',
        'inter_department',
        'broadcast',
        'payment_reminder'
      ) NOT NULL
    `);
    
    console.log('✅ Updated messages.type ENUM to include inspection_rejected');
  },

  async down(queryInterface, Sequelize) {
    // Remove 'inspection_rejected' from messages.type ENUM
    await queryInterface.sequelize.query(`
      ALTER TABLE messages 
      MODIFY COLUMN type ENUM(
        'otp',
        'reject_feedback',
        'inter_department',
        'broadcast',
        'payment_reminder'
      ) NOT NULL
    `);
    
    console.log('⚠️ Removed inspection_rejected from messages.type ENUM (this may cause data loss if there are existing inspection_rejected messages!)');
  }
};

