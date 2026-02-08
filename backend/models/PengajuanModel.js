import { Sequelize } from "sequelize";
import db from "../config/Database.js";
import Users from "./UserModel.js";
import Mobils from "./MobilModels.js";

const { DataTypes } = Sequelize;

const Pengajuan = db.define('pengajuan', {
    uuid: {
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    car_id: {
        type: DataTypes.STRING,
        allowNull: true
    },
    driver_id: {
        type: DataTypes.STRING,
        allowNull: true
    },
    user_id: {
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    borrowed_at_plan: {
        type: DataTypes.DATE,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    returned_at_plan: {
        type: DataTypes.DATE,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    borrowed_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    returned_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    status: {
        type: DataTypes.ENUM('pending', 'approved', 'borrowed', 'returned', 'rejected', 'return_pending'),
        allowNull: false,
        defaultValue: 'pending',
        validate: {
            notEmpty: true,
            isIn: [['pending', 'approved', 'borrowed', 'returned', 'rejected', 'return_pending']]
        }
    },
    destination: {
        type: DataTypes.STRING,
        allowNull: true
    },
    purpose: {
        type: DataTypes.TEXT,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    passengers: {
        type: DataTypes.TEXT,
        allowNull: true,
        defaultValue: '[]'
    },
    otp_code: {
        type: DataTypes.STRING,
        allowNull: true
    },
    otp_expired_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    approved_by: {
        type: DataTypes.STRING,
        allowNull: true
    },
    approved_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    return_reason: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    return_photo: {
        type: DataTypes.STRING,
        allowNull: true
    },
    return_requested_at: {
        type: DataTypes.DATE,
        allowNull: true
    },
    return_requested_by: {
        type: DataTypes.STRING,
        allowNull: true
    },
    is_late_return: {
        type: DataTypes.BOOLEAN,
        allowNull: true,
        defaultValue: false
    },
    inspection_data: {
        type: DataTypes.TEXT,
        allowNull: true
    },
    return_data: {
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'JSON data untuk return dengan foto dan video'
    }
}, {
    freezeTableName: true
});



export default Pengajuan;
