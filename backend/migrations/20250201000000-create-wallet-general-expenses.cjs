'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const existingTables = (await queryInterface.showAllTables()).map(t => t.toLowerCase());

    // Wallet General Expenses
    if (!existingTables.includes('wallet_general_expenses')) {
      await queryInterface.createTable('wallet_general_expenses', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        uuid: {
          type: Sequelize.STRING(36),
          allowNull: false,
          unique: true
        },
        user_id: {
          type: Sequelize.STRING(255),
          collate: 'utf8mb4_general_ci',
          allowNull: false,
          references: {
            model: 'users',
            key: 'uuid'
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE'
        },
        source_type: {
          type: Sequelize.ENUM('company_wallet', 'advance'),
          allowNull: false
        },
        advance_id: {
          type: Sequelize.STRING(36),
          allowNull: true,
          references: {
            model: 'advance_requests',
            key: 'uuid'
          },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL'
        },
        amount: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false
        },
        category: {
          type: Sequelize.STRING(150),
          allowNull: true
        },
        nota_number: {
          type: Sequelize.STRING(100),
          allowNull: true
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        attachments: {
          type: Sequelize.JSON,
          allowNull: true
        },
        nota_files: {
          type: Sequelize.JSON,
          allowNull: true
        },
        metadata: {
          type: Sequelize.JSON,
          allowNull: true
        },
        transaction_id: {
          type: Sequelize.INTEGER,
          allowNull: true,
          references: {
            model: 'employee_wallet_transactions',
            key: 'id'
          },
          onUpdate: 'CASCADE',
          onDelete: 'SET NULL'
        },
        created_at: {
          allowNull: false,
          type: Sequelize.DATE,
          defaultValue: Sequelize.fn('NOW')
        },
        updated_at: {
          allowNull: false,
          type: Sequelize.DATE,
          defaultValue: Sequelize.fn('NOW')
        }
      }, {
        charset: 'utf8mb4',
        collate: 'utf8mb4_general_ci'
      });

      // Add indexes
      await queryInterface.addIndex('wallet_general_expenses', ['user_id'], {
        name: 'wallet_general_expenses_user_id_idx'
      });
      await queryInterface.addIndex('wallet_general_expenses', ['source_type'], {
        name: 'wallet_general_expenses_source_type_idx'
      });
      await queryInterface.addIndex('wallet_general_expenses', ['transaction_id'], {
        name: 'wallet_general_expenses_transaction_id_idx'
      });
      await queryInterface.addIndex('wallet_general_expenses', ['created_at'], {
        name: 'wallet_general_expenses_created_at_idx'
      });
    } else {
      console.warn('[create-wallet-general-expenses] Table "wallet_general_expenses" already exists, skipping creation');
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.dropTable('wallet_general_expenses');
  }
};
