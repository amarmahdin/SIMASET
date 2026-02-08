import { DataTypes } from 'sequelize';

const WalletGeneralExpenseModel = (sequelize) => {
  const WalletGeneralExpense = sequelize.define('WalletGeneralExpense', {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true
    },
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      allowNull: false,
      unique: true
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false
    },
    source_type: {
      type: DataTypes.ENUM('company_wallet', 'advance'),
      allowNull: false
    },
    advance_id: {
      type: DataTypes.UUID,
      allowNull: true
    },
    amount: {
      type: DataTypes.DECIMAL(14, 2),
      allowNull: false
    },
    category: {
      type: DataTypes.STRING(150),
      allowNull: true
    },
    nota_number: {
      type: DataTypes.STRING(100),
      allowNull: true
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    attachments: {
      type: DataTypes.JSON,
      allowNull: true
    },
    nota_files: {
      type: DataTypes.JSON,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true
    },
    transaction_id: {
      type: DataTypes.INTEGER,
      allowNull: true
    }
  }, {
    tableName: 'wallet_general_expenses',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return WalletGeneralExpense;
};

export default WalletGeneralExpenseModel;
