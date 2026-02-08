import { DataTypes } from "sequelize";
import db from "../config/Database.js";

const DriverStatus = db.define('DriverStatus', {
  id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
    autoIncrement: true
  },
  userId: {
    type: DataTypes.STRING,
    allowNull: false,
    field: 'user_id',
    references: {
      model: 'users',
      key: 'uuid'
    }
  },
  status: {
    type: DataTypes.ENUM('available', 'on_trip', 'busy', 'off_duty'),
    defaultValue: 'available',
    allowNull: false
  },
  currentTripId: {
    type: DataTypes.STRING,
    allowNull: true,
    field: 'current_trip_id',
    references: {
      model: 'pengajuan',
      key: 'uuid'
    }
  },
  lastUpdate: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'last_update'
  },
  notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'driver_status',
  timestamps: false,
  indexes: [
    {
      unique: true,
      fields: ['user_id']
    },
    {
      fields: ['status']
    },
    {
      fields: ['current_trip_id']
    }
  ]
});

export default DriverStatus;
