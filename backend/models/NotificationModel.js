import { DataTypes } from "sequelize";
import db from "../config/Database.js";

const Notifications = db.define('notifications', {
    uuid: {
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        allowNull: false,
        unique: true
    },
    type: {
        type: DataTypes.ENUM('new_request', 'maintenance_alert', 'policy_update', 'urgent_alert', 'payment_received', 'return_request', 'return_approved', 'driver_assigned', 'request_approved', 'request_rejected', 'reimburse_submitted', 'reimburse_approved', 'reimburse_approved_with_proof', 'reimburse_rejected', 'inspection_pending', 'inspection_rejected', 'advance_submitted', 'advance_approved', 'advance_rejected', 'wallet_topup'),
        allowNull: false
    },
    from_role: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    to_role: {
        type: DataTypes.STRING(50),
        allowNull: true
    },
    from_user_id: {
        type: DataTypes.STRING(36),
        allowNull: true
    },
    to_user_id: {
        type: DataTypes.STRING(36),
        allowNull: true
    },
    title: {
        type: DataTypes.STRING(255),
        allowNull: false
    },
    content: {
        type: DataTypes.TEXT,
        allowNull: false
    },
    data: {
        type: DataTypes.TEXT,
        allowNull: true,
        get() {
            const value = this.getDataValue('data');
            if (!value) return null;
            try {
                return JSON.parse(value);
            } catch (e) {
                console.warn('Error parsing notification data:', e);
                return null;
            }
        },
        set(value) {
            this.setDataValue('data', value ? JSON.stringify(value) : null);
        }
    },
    is_read: {
        type: DataTypes.BOOLEAN,
        defaultValue: false
    }
}, {
    freezeTableName: true,
    timestamps: true
});

export default Notifications;
