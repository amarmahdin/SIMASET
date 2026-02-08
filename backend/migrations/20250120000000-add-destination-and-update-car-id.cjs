'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));

    // Add destination column if it doesn't exist
    if (!tableDefinition.destination) {
      await queryInterface.addColumn('pengajuan', 'destination', {
        type: Sequelize.STRING,
        allowNull: true
      });
      console.log('[add-destination] Added "destination" column to pengajuan table');
    } else {
      console.warn('[add-destination] Skipping addColumn: "destination" already exists on pengajuan');
    }

    // Update car_id to allow null (if it's currently NOT NULL)
    if (tableDefinition.car_id && tableDefinition.car_id.allowNull === false) {
      await queryInterface.changeColumn('pengajuan', 'car_id', {
        type: Sequelize.STRING,
        allowNull: true
      });
      console.log('[add-destination] Updated "car_id" column to allow NULL');
    } else {
      console.warn('[add-destination] Skipping changeColumn: "car_id" already allows NULL or column does not exist');
    }
  },

  async down(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));

    // Remove destination column if it exists
    if (tableDefinition.destination) {
      await queryInterface.removeColumn('pengajuan', 'destination');
      console.log('[add-destination] Removed "destination" column from pengajuan table');
    }

    // Revert car_id to NOT NULL (optional - you may want to keep it as nullable)
    // Uncomment if you want to revert car_id back to NOT NULL
    /*
    if (tableDefinition.car_id) {
      await queryInterface.changeColumn('pengajuan', 'car_id', {
        type: Sequelize.STRING,
        allowNull: false
      });
      console.log('[add-destination] Reverted "car_id" column to NOT NULL');
    }
    */
  }
};

