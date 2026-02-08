'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Check if columns already exist before adding
    const tableDescription = await queryInterface.describeTable('reimburses');
    
    if (!tableDescription.approved_amount) {
      await queryInterface.addColumn('reimburses', 'approved_amount', {
        type: Sequelize.DECIMAL(10, 2),
        allowNull: true,
        comment: 'Jumlah yang disetujui oleh Finance (bisa berbeda dari amount yang diajukan)'
      });
    }
    
    if (!tableDescription.partial_approval_reason) {
      await queryInterface.addColumn('reimburses', 'partial_approval_reason', {
        type: Sequelize.TEXT,
        allowNull: true,
        comment: 'Alasan jika approved_amount berbeda dari amount yang diajukan'
      });
    }
  },

  async down(queryInterface, Sequelize) {
    // Remove columns if they exist
    const tableDescription = await queryInterface.describeTable('reimburses');
    
    if (tableDescription.approved_amount) {
      await queryInterface.removeColumn('reimburses', 'approved_amount');
    }
    
    if (tableDescription.partial_approval_reason) {
      await queryInterface.removeColumn('reimburses', 'partial_approval_reason');
    }
  }
};

