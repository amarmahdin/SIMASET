import { Sequelize } from "sequelize";
import db from "../config/Database.js";

const { DataTypes } = Sequelize;

import Roles from "./RoleModel.js";

const Users = db.define('users',{
    uuid:{
        type: DataTypes.STRING,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true,
        allowNull: false,
        validate: {
            notEmpty: true
        }
    },
    nip:{
        type: DataTypes.STRING,
        allowNull: false,
        // unique: true, // Remove unique constraint to avoid too many keys error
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
    email:{
        type: DataTypes.STRING,
        allowNull: false,
        unique: true,
        validate: {
            notEmpty: true,
            isEmail: true,
        }
    },
    password:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    no_hp:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    alamat:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
            len: [3,100]
        }
    },
    status:{
        type: DataTypes.STRING,
        allowNull: false,
        validate: {
            notEmpty: true,
        }
    },
    roleId:{
        type: DataTypes.STRING,
        allowNull: true,
        references: {
            model: Roles,
            key: 'uuid'
        }
    },
    image:{
        type: DataTypes.STRING,
        allowNull: true
    },
    url:{
        type: DataTypes.STRING,
        allowNull: true
    },
    fcm_token:{
        type: DataTypes.TEXT,
        allowNull: true,
        comment: 'Firebase Cloud Messaging token for push notifications'
    },
    email_verified_at:{
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'Tanggal verifikasi email'
    },
    email_verification_token:{
        type: DataTypes.STRING(255),
        allowNull: true,
        comment: 'Token untuk verifikasi email (hashed)'
    },
    email_verification_token_expires_at:{
        type: DataTypes.DATE,
        allowNull: true,
        comment: 'Tanggal kadaluarsa token verifikasi email'
    }
}, {
    freezeTableName: true
});

Users.belongsTo(Roles, { foreignKey: 'roleId', targetKey: 'uuid', as: 'Role' });

export default Users;
