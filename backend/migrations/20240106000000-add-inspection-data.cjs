'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));
    if (!tableDefinition.inspection_data) {
      await queryInterface.addColumn('pengajuan', 'inspection_data', {
        type: Sequelize.TEXT,
        allowNull: true
      });
    } else {
      console.warn('[add-inspection-data] Skipping addColumn: "inspection_data" already exists on pengajuan');
    }
  },

  async down(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('pengajuan').catch(() => ({}));
    if (tableDefinition.inspection_data) {
      await queryInterface.removeColumn('pengajuan', 'inspection_data');
    }
  }
};
