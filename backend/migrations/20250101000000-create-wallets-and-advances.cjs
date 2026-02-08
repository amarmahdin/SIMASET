'use strict';

module.exports = {
  async up(queryInterface, Sequelize) {
    const existingTables = (await queryInterface.showAllTables()).map(t => t.toLowerCase());

    // Employee wallets
    if (!existingTables.includes('employee_wallets')) {
      await queryInterface.createTable('employee_wallets', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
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
        balance: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false,
          defaultValue: 0
        },
        allow_overdraft: {
          type: Sequelize.BOOLEAN,
          allowNull: false,
          defaultValue: false
        },
        overdraft_limit: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false,
          defaultValue: 0
        },
        metadata: {
          type: Sequelize.JSON,
          allowNull: true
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
      await queryInterface.addConstraint('employee_wallets', {
        fields: ['user_id'],
        type: 'unique',
        name: 'employee_wallets_user_id_unique'
      });
    } else {
      console.warn('[create-wallets] Table "employee_wallets" already exists, skipping creation');
    }

    // Wallet transactions
    if (!existingTables.includes('employee_wallet_transactions')) {
      await queryInterface.createTable('employee_wallet_transactions', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        wallet_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'employee_wallets',
            key: 'id'
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE'
        },
        transaction_type: {
          type: Sequelize.ENUM('topup', 'spend', 'adjustment', 'advance_release', 'advance_settlement'),
          allowNull: false
        },
        amount: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false
        },
        balance_after: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false
        },
        reference_type: {
          type: Sequelize.STRING(100),
          allowNull: true
        },
        reference_id: {
          type: Sequelize.STRING(255),
          allowNull: true
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        metadata: {
          type: Sequelize.JSON,
          allowNull: true
        },
        created_by: {
          type: Sequelize.STRING(255),
          collate: 'utf8mb4_general_ci',
          allowNull: true,
          references: {
            model: 'users',
            key: 'uuid'
          },
          onUpdate: 'SET NULL',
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
      await queryInterface.addIndex('employee_wallet_transactions', ['wallet_id']);
      await queryInterface.addIndex('employee_wallet_transactions', ['reference_type']);
      await queryInterface.addIndex('employee_wallet_transactions', ['reference_id']);
    } else {
      console.warn('[create-wallets] Table "employee_wallet_transactions" already exists, skipping creation');
    }

    // Advance requests
    if (!existingTables.includes('advance_requests')) {
      await queryInterface.createTable('advance_requests', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        uuid: {
          type: Sequelize.UUID,
          defaultValue: Sequelize.UUIDV4,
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
        title: {
          type: Sequelize.STRING(255),
          allowNull: false
        },
        description: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        requested_amount: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: false
        },
        status: {
          type: Sequelize.ENUM('pending', 'approved', 'rejected', 'completed'),
          allowNull: false,
          defaultValue: 'pending'
        },
        approved_amount: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: true
        },
        approved_by: {
          type: Sequelize.STRING(255),
          collate: 'utf8mb4_general_ci',
          allowNull: true,
          references: {
            model: 'users',
            key: 'uuid'
          },
          onUpdate: 'SET NULL',
          onDelete: 'SET NULL'
        },
        issued_at: {
          type: Sequelize.DATE,
          allowNull: true
        },
        remaining_amount: {
          type: Sequelize.DECIMAL(14, 2),
          allowNull: true
        },
        rejection_reason: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        attachments: {
          type: Sequelize.JSON,
          allowNull: true
        },
        metadata: {
          type: Sequelize.JSON,
          allowNull: true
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
      await queryInterface.addIndex('advance_requests', ['user_id']);
      await queryInterface.addIndex('advance_requests', ['status']);
    } else {
      console.warn('[create-wallets] Table "advance_requests" already exists, skipping creation');
    }

    // Advance request logs
    if (!existingTables.includes('advance_request_logs')) {
      await queryInterface.createTable('advance_request_logs', {
        id: {
          allowNull: false,
          autoIncrement: true,
          primaryKey: true,
          type: Sequelize.INTEGER
        },
        advance_id: {
          type: Sequelize.INTEGER,
          allowNull: false,
          references: {
            model: 'advance_requests',
            key: 'id'
          },
          onUpdate: 'CASCADE',
          onDelete: 'CASCADE'
        },
        action: {
          type: Sequelize.ENUM('submitted', 'approved', 'rejected', 'fund_released', 'fund_used', 'completed', 'adjusted'),
          allowNull: false
        },
        actor_id: {
          type: Sequelize.STRING(255),
          collate: 'utf8mb4_general_ci',
          allowNull: true,
          references: {
            model: 'users',
            key: 'uuid'
          },
          onUpdate: 'SET NULL',
          onDelete: 'SET NULL'
        },
        note: {
          type: Sequelize.TEXT,
          allowNull: true
        },
        metadata: {
          type: Sequelize.JSON,
          allowNull: true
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
      await queryInterface.addIndex('advance_request_logs', ['advance_id']);
      await queryInterface.addIndex('advance_request_logs', ['action']);
    } else {
      console.warn('[create-wallets] Table "advance_request_logs" already exists, skipping creation');
    }

    // Extend reimburses with source info (skip if columns already exist)
    const reimburseDefinition = await queryInterface.describeTable('reimburses').catch(() => ({}));

    if (!reimburseDefinition.employee_id) {
      await queryInterface.addColumn('reimburses', 'employee_id', {
        type: Sequelize.STRING(255),
        collate: 'utf8mb4_general_ci',
        allowNull: true
      });
      await queryInterface.addIndex('reimburses', ['employee_id']);
    }

    if (!reimburseDefinition.submitted_by) {
      await queryInterface.addColumn('reimburses', 'submitted_by', {
        type: Sequelize.STRING(255),
        collate: 'utf8mb4_general_ci',
        allowNull: true
      });
      await queryInterface.addIndex('reimburses', ['submitted_by']);
    }
    if (!reimburseDefinition.source_type) {
      await queryInterface.addColumn('reimburses', 'source_type', {
        type: Sequelize.ENUM('personal', 'company_wallet', 'advance'),
        allowNull: false,
        defaultValue: 'personal'
      });
      await queryInterface.addIndex('reimburses', ['source_type']);
    }

    if (!reimburseDefinition.source_reference) {
      await queryInterface.addColumn('reimburses', 'source_reference', {
        type: Sequelize.STRING(255),
        allowNull: true
      });
    }

    if (!reimburseDefinition.wallet_snapshot) {
      await queryInterface.addColumn('reimburses', 'wallet_snapshot', {
        type: Sequelize.JSON,
        allowNull: true
      });
    }
  },

  async down(queryInterface, Sequelize) {
    await queryInterface.removeIndex('reimburses', ['source_type']);
    await queryInterface.removeIndex('reimburses', ['submitted_by']);
    await queryInterface.removeIndex('reimburses', ['employee_id']);
    await queryInterface.removeColumn('reimburses', 'wallet_snapshot');
    await queryInterface.removeColumn('reimburses', 'source_reference');
    await queryInterface.removeColumn('reimburses', 'source_type');
    await queryInterface.removeColumn('reimburses', 'submitted_by');
    await queryInterface.removeColumn('reimburses', 'employee_id');

    await queryInterface.dropTable('advance_request_logs');
    await queryInterface.dropTable('advance_requests');
    await queryInterface.dropTable('employee_wallet_transactions');
    await queryInterface.dropTable('employee_wallets');

    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_employee_wallet_transactions_transaction_type";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_advance_requests_status";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_advance_request_logs_action";');
    await queryInterface.sequelize.query('DROP TYPE IF EXISTS "enum_reimburses_source_type";');
  }
};

