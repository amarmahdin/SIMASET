import { Sequelize } from "sequelize";
import db from "../config/Database.js";
import Users from "./UserModel.js";

const { DataTypes } = Sequelize;

const Mobils = db.define('mobil',{
    uuid:{
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    nama:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,100]
        }
    },
    merk:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,100]
        }
    },
    tipe:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,100]
        }
    },
    no_polisi:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    tahun:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    warna:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,50]
        }
    },
    kapasitas_kursi:{
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
            notEmpty: true,
            min: 1
        }
    },
    status:{
        type: DataTypes.ENUM('Available', 'In Use', 'Maintenance'),
        allowNull: false,
        defaultValue: 'Available',
        validate: {
            notEmpty: true,
        }
    },
    masa_berlaku_asuransi:{
        type: DataTypes.DATEONLY,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    masa_berlaku_stnk:{
        type: DataTypes.DATEONLY,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    url:{
        type: DataTypes.STRING,
        allowNull: true,
    },
    deskripsi:{
        type: DataTypes.TEXT,
        allowNull: true,
    },
    barang:{
        type: DataTypes.JSON,
        allowNull: true,
        defaultValue: [],
    },
}, {
    freezeTableName: true
});

// Removed userId association as per user request to remove owner field

export default Mobils;