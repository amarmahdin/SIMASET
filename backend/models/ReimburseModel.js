import { DataTypes } from 'sequelize';

const ReimburseModel = (sequelize) => {
  const Reimburse = sequelize.define('Reimburse', {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true
    },
    uuid: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      unique: true,
      allowNull: false
    },
    driver_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'uuid'
      }
    },
    employee_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'uuid'
      }
    },
    submitted_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'uuid'
      }
    },
    trip_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'pengajuan',
        key: 'uuid'
      }
    },
    amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    fuel_station: {
      type: DataTypes.STRING(255),
      allowNull: true
    },
    date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    status: {
      type: DataTypes.ENUM('pending', 'approved', 'rejected'),
      defaultValue: 'pending',
      allowNull: false
    },
    rejection_reason: {
      type: DataTypes.TEXT,
      allowNull: true
    },
    receipt_photos: {
      type: DataTypes.JSON,
      allowNull: true
    },
    fuel_photos: {
      type: DataTypes.JSON,
      allowNull: true
    },
    transfer_proof: {
      type: DataTypes.JSON,
      allowNull: true,
      comment: 'Bukti transfer dari Finance ke Driver (array of file info)'
    },
    transfer_proof_uploaded_at: {
      type: DataTypes.DATE,
      allowNull: true,
      comment: 'Waktu upload bukti transfer oleh Finance'
    },
    approved_amount: {
      type: DataTypes.DECIMAL(10, 2),
      allowNull: true,
      comment: 'Jumlah yang disetujui oleh Finance (bisa berbeda dari amount yang diajukan)'
    },
    partial_approval_reason: {
      type: DataTypes.TEXT,
      allowNull: true,
      comment: 'Alasan jika approved_amount berbeda dari amount yang diajukan'
    },
    source_type: {
      type: DataTypes.ENUM('personal', 'company_wallet', 'advance'),
      allowNull: false,
      defaultValue: 'personal'
    },
    source_reference: {
      type: DataTypes.UUID,
      allowNull: true
    },
    wallet_snapshot: {
      type: DataTypes.JSON,
      allowNull: true
    },
    account_number: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Nomor rekening untuk transfer reimburse'
    },
    bank_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Nama bank untuk transfer reimburse'
    },
    account_owner_name: {
      type: DataTypes.STRING(255),
      allowNull: true,
      comment: 'Nama pemilik rekening untuk transfer reimburse'
    }
  }, {
    tableName: 'reimburses',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at'
  });

  return Reimburse;
};

export default ReimburseModel;
