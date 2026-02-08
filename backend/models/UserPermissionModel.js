import { Sequelize } from "sequelize";
import db from "../config/Database.js";
import Permissions from "./PermissionModel.js";

const { DataTypes } = Sequelize;

const UserPermissions = db.define('user_has_permissions',{
    uuid:{
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    userId:{
        type: DataTypes.STRING,
        allowNull: false
    },
    permissionId:{
        type: DataTypes.STRING,
        allowNull: false
    }
}, {
    freezeTableName: true
});

// Associations akan di-setup di associations.js

export default UserPermissions;

