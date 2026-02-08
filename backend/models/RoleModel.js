import { Sequelize } from "sequelize";
import db from "../config/Database.js";
import Permissions from "./PermissionModel.js";
import RolePermissions from "./RolePermissionModel.js";

const { DataTypes } = Sequelize;

const Roles = db.define('roles',{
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
        unique: true,
        validate: {
            notEmpty: true
        }
    },
    description:{
        type: DataTypes.STRING,
        allowNull: true
    },
    parent_id:{
        type: DataTypes.STRING,
        allowNull: true,
        validate: {
            notEmpty: false
        }
    }
}, {
    freezeTableName: true
});

// Relasi dengan Users akan didefinisikan di UserModel.js untuk menghindari circular dependency

export default Roles;
export { RolePermissions };
