'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Check if columns already exist before adding
    const tableDescription = await queryInterface.describeTable('reimburses');
    
    if (!tableDescription.transfer_proof) {
      await queryInterface.addColumn('reimburses', 'transfer_proof', {
        type: Sequelize.JSON,
        allowNull: true,
        comment: 'Bukti transfer dari Finance ke Driver (array of file info)'
      });
    }
    
    if (!tableDescription.transfer_proof_uploaded_at) {
      await queryInterface.addColumn('reimburses', 'transfer_proof_uploaded_at', {
        type: Sequelize.DATE,
        allowNull: true,
        comment: 'Waktu upload bukti transfer oleh Finance'
      });
    }
  },

  async down(queryInterface, Sequelize) {
    // Remove columns if they exist
    const tableDescription = await queryInterface.describeTable('reimburses');
    
    if (tableDescription.transfer_proof) {
      await queryInterface.removeColumn('reimburses', 'transfer_proof');
    }
    
    if (tableDescription.transfer_proof_uploaded_at) {
      await queryInterface.removeColumn('reimburses', 'transfer_proof_uploaded_at');
    }
  }
};

