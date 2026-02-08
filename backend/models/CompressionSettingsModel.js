import { DataTypes } from "sequelize";
import db from "../config/Database.js";

const CompressionSettings = db.define('compression_settings', {
    uuid: {
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        unique: true
    },
    compress_video: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        allowNull: false
    },
    compress_photo: {
        type: DataTypes.BOOLEAN,
        defaultValue: true,
        allowNull: false
    },
    updated_by: {
        type: DataTypes.STRING(36),
        allowNull: true
    }
}, {
    freezeTableName: true,
    timestamps: true
});

export default CompressionSettings;

