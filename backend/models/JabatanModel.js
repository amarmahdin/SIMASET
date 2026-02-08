import { Sequelize } from "sequelize";
import db from "../config/Database.js";

const { DataTypes } = Sequelize;

const Jabatan = db.define('jabatan',{
    uuid:{
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    name:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,100]
        }
    },
    atasan:{
        type: DataTypes.STRING,
        allowNull: true,
        validate: {
            len: [0,100]
        }
    }
}, {
    freezeTableName: true
});

export default Jabatan;
