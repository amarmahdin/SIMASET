import { DataTypes } from 'sequelize';

const AdvanceRequestLogModel = (sequelize) => {
  const AdvanceRequestLog = sequelize.define('AdvanceRequestLog', {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      autoIncrement: true,
      primaryKey: true
    },
    advance_id: {
      type: DataTypes.INTEGER,
      allowNull: false
    },
    action: {
      type: DataTypes.ENUM('submitted', 'approved', 'rejected', 'fund_released', 'fund_used', 'completed', 'adjusted'),
      allowNull: false
    },
    actor_id: {
      type: DataTypes.UUID,
      allowNull: true
    },
    note: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    metadata: {
      type: DataTypes.JSON,
      allowNull: true
    }
  }, {
    tableName: 'advance_request_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return AdvanceRequestLog;
};

export default AdvanceRequestLogModel;

