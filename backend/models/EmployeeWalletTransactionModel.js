import { DataTypes } from 'sequelize';

const EmployeeWalletTransactionModel = (sequelize) => {
  const EmployeeWalletTransaction = sequelize.define('EmployeeWalletTransaction', {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true
    },
    wallet_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    transaction_type: {
      type: DataTypes.ENUM('topup', 'spend', 'adjustment', 'advance_release', 'advance_settlement'),
      allowNull: false
    },
    amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    balance_after: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    reference_type: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    reference_id: {
      type: DataTypes.UUID,
      allowNull: true
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: true
    }
  }, {
    tableName: 'employee_wallet_transactions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return EmployeeWalletTransaction;
};

export default EmployeeWalletTransactionModel;

