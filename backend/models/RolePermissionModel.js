import { Sequelize } from "sequelize";
import db from "../config/Database.js";

const { DataTypes } = Sequelize;

const RolePermissions = db.define('role_has_permissions',{
    uuid:{
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    roleId:{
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

export default RolePermissions;
