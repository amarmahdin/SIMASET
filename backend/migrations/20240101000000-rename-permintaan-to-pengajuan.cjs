'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    // Rename table from 'permintaan' to 'pengajuan' only if it exists
    const tables = await queryInterface.showAllTables();
    const hasPermintaan = tables.includes('permintaan') || tables.includes('Permintaan');

    if (!hasPermintaan) {
      console.warn('[rename-permintaan-to-pengajuan] Skipping rename: table "permintaan" not found');
      return;
    }

    await queryInterface.renameTable('permintaan', 'pengajuan');
  },

  async down(queryInterface, Sequelize) {
    // Rename back from 'pengajuan' to 'permintaan' only if it exists
    const tables = await queryInterface.showAllTables();
    const hasPengajuan = tables.includes('pengajuan') || tables.includes('Pengajuan');

    if (!hasPengajuan) {
      console.warn('[rename-permintaan-to-pengajuan] Skipping revert: table "pengajuan" not found');
      return;
    }

    await queryInterface.renameTable('pengajuan', 'permintaan');
  }
};
