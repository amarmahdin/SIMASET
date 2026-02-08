'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('reimburses').catch(() => ({}));

    // Add account_number field if it doesn't exist
    if (!tableDefinition.account_number) {
      await queryInterface.addColumn('reimburses', 'account_number', {
        type: Sequelize.STRING(255),
        allowNull: true,
        comment: 'Nomor rekening untuk transfer reimburse'
      });
      console.log('[add-bank-account-to-reimburses] Added account_number column');
    } else {
      console.warn('[add-bank-account-to-reimburses] Skipping addColumn: "account_number" already exists on reimburses');
    }

    // Add bank_name field if it doesn't exist
    if (!tableDefinition.bank_name) {
      await queryInterface.addColumn('reimburses', 'bank_name', {
        type: Sequelize.STRING(255),
        allowNull: true,
        comment: 'Nama bank untuk transfer reimburse'
      });
      console.log('[add-bank-account-to-reimburses] Added bank_name column');
    } else {
      console.warn('[add-bank-account-to-reimburses] Skipping addColumn: "bank_name" already exists on reimburses');
    }

    // Add account_owner_name field if it doesn't exist
    if (!tableDefinition.account_owner_name) {
      await queryInterface.addColumn('reimburses', 'account_owner_name', {
        type: Sequelize.STRING(255),
        allowNull: true,
        comment: 'Nama pemilik rekening untuk transfer reimburse'
      });
      console.log('[add-bank-account-to-reimburses] Added account_owner_name column');
    } else {
      console.warn('[add-bank-account-to-reimburses] Skipping addColumn: "account_owner_name" already exists on reimburses');
    }
  },

  async down(queryInterface, Sequelize) {
    const tableDefinition = await queryInterface.describeTable('reimburses').catch(() => ({}));

    if (tableDefinition.account_number) {
      await queryInterface.removeColumn('reimburses', 'account_number');
      console.log('[add-bank-account-to-reimburses] Removed account_number column');
    }

    if (tableDefinition.bank_name) {
      await queryInterface.removeColumn('reimburses', 'bank_name');
      console.log('[add-bank-account-to-reimburses] Removed bank_name column');
    }

    if (tableDefinition.account_owner_name) {
      await queryInterface.removeColumn('reimburses', 'account_owner_name');
      console.log('[add-bank-account-to-reimburses] Removed account_owner_name column');
    }
  }
};

