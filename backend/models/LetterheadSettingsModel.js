import { DataTypes } from "sequelize";
import db from "../config/Database.js";

const LetterheadSettings = db.define('letterhead_settings', {
    uuid: {
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        unique: true
    },
    company_name: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: 'PT MALAKA UTAMA'
    },
    address: {
        type: DataTypes.STRING(500),
        allowNull: false,
        defaultValue: 'Alamat Perusahaan'
    },
    phone: {
        type: DataTypes.STRING(50),
        allowNull: false,
        defaultValue: '+00 0000 0000'
    },
    email: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: 'email@contoh.com'
    },
    website: {
        type: DataTypes.STRING(255),
        allowNull: false,
        defaultValue: 'www.contoh.com'
    },
    logo_url: {
        type: DataTypes.STRING(500),
        allowNull: true
    },
    updated_by: {
        type: DataTypes.STRING(36),
        allowNull: true
    }
}, {
    freezeTableName: true,
    timestamps: true
});

export default LetterheadSettings;
