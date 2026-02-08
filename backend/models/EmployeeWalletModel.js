import { DataTypes } from 'sequelize';

const EmployeeWalletModel = (sequelize) => {
  const EmployeeWallet = sequelize.define('EmployeeWallet', {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false
    },
    balance: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    allow_overdraft: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false
    },
    overdraft_limit: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false,
      defaultValue: 0
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true
    }
  }, {
    tableName: 'employee_wallets',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return EmployeeWallet;
};

export default EmployeeWalletModel;

