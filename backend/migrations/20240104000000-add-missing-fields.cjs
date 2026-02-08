'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Add passengers field if it doesn't exist
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));

    if (!tableDefinition.passengers) {
      await queryInterface.addColumn('pengajuan', 'passengers', {
        type: Sequelize.TEXT,
        allowNull: true,
        defaultValue: '[]'
      });
    } else {
      console.warn('[add-missing-fields] Skipping addColumn: "passengers" already exists on pengajuan');
    }
  },

  async down(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));

    if (tableDefinition.passengers) {
      await queryInterface.removeColumn('pengajuan', 'passengers');
    }
  }
};

