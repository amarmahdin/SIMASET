import Roles from "./RoleModel.js";
import Permissions from "./PermissionModel.js";
import RolePermissions from "./RolePermissionModel.js";
import UserPermissions from "./UserPermissionModel.js";
import Users from "./UserModel.js";
import Mobils from "./MobilModels.js";
import Pengajuan from "./PengajuanModel.js";
import Notifications from "./NotificationModel.js";
import Messages from "./MessageModel.js";
import DriverStatus from "./DriverStatusModel.js";
import ReimburseModel from "./ReimburseModel.js";
import EmployeeWalletModel from "./EmployeeWalletModel.js";
import EmployeeWalletTransactionModel from "./EmployeeWalletTransactionModel.js";
import AdvanceRequestModel from "./AdvanceRequestModel.js";
import AdvanceRequestLogModel from "./AdvanceRequestLogModel.js";
import WalletGeneralExpenseModel from "./WalletGeneralExpenseModel.js";
import CompressionSettings from "./CompressionSettingsModel.js";
import db from "../config/Database.js";

// Initialize Reimburse model
const Reimburse = ReimburseModel(db);
const EmployeeWallet = EmployeeWalletModel(db);
const EmployeeWalletTransaction = EmployeeWalletTransactionModel(db);
const AdvanceRequest = AdvanceRequestModel(db);
const AdvanceRequestLog = AdvanceRequestLogModel(db);
const WalletGeneralExpense = WalletGeneralExpenseModel(db);

// Define associations
Roles.belongsToMany(Permissions, { through: RolePermissions, foreignKey: 'roleId', otherKey: 'permissionId', as: 'permissions' });
Permissions.belongsToMany(Roles, { through: RolePermissions, foreignKey: 'permissionId', otherKey: 'roleId' });

// User-Permissions associations (for custom user permissions)
Users.belongsToMany(Permissions, { through: UserPermissions, foreignKey: 'userId', otherKey: 'permissionId', as: 'userPermissions' });
Permissions.belongsToMany(Users, { through: UserPermissions, foreignKey: 'permissionId', otherKey: 'userId' });

RolePermissions.belongsTo(Roles, { foreignKey: 'roleId', as: 'role' });
RolePermissions.belongsTo(Permissions, { foreignKey: 'permissionId', as: 'Permission' });

UserPermissions.belongsTo(Users, { foreignKey: 'userId', as: 'user' });
UserPermissions.belongsTo(Permissions, { foreignKey: 'permissionId', as: 'Permission' });

// User and Role associations (already defined in UserModel.js)
// Users.belongsTo(Roles, { foreignKey: 'roleId', targetKey: 'uuid' });
Roles.hasMany(Users, { foreignKey: 'roleId', sourceKey: 'uuid', as: 'Users' });

// Mobil and User associations (already defined in MobilModels.js)
// Users.hasMany(Mobils, { foreignKey: 'userId', sourceKey: 'uuid' });
// Mobils.belongsTo(Users, { foreignKey: 'userId', targetKey: 'uuid' });

// Pengajuan associations
Mobils.hasMany(Pengajuan, { foreignKey: 'car_id', sourceKey: 'uuid' });
Pengajuan.belongsTo(Mobils, { foreignKey: 'car_id', targetKey: 'uuid', as: 'mobil' });

Users.hasMany(Pengajuan, { foreignKey: 'user_id', sourceKey: 'uuid' });
Pengajuan.belongsTo(Users, { foreignKey: 'user_id', targetKey: 'uuid', as: 'user' });

Users.hasMany(Pengajuan, { foreignKey: 'driver_id', sourceKey: 'uuid' });
Pengajuan.belongsTo(Users, { foreignKey: 'driver_id', targetKey: 'uuid', as: 'driver' });

Users.hasMany(Pengajuan, { foreignKey: 'approved_by', sourceKey: 'uuid' });
Pengajuan.belongsTo(Users, { foreignKey: 'approved_by', targetKey: 'uuid', as: 'approver' });

// Universal Notifications associations
Users.hasMany(Notifications, { foreignKey: 'from_user_id', sourceKey: 'uuid' });
Notifications.belongsTo(Users, { foreignKey: 'from_user_id', targetKey: 'uuid', as: 'fromUser' });

Users.hasMany(Notifications, { foreignKey: 'to_user_id', sourceKey: 'uuid' });
Notifications.belongsTo(Users, { foreignKey: 'to_user_id', targetKey: 'uuid', as: 'toUser' });

// Universal Messages associations
Users.hasMany(Messages, { foreignKey: 'from_user_id', sourceKey: 'uuid' });
Messages.belongsTo(Users, { foreignKey: 'from_user_id', targetKey: 'uuid', as: 'fromUser' });

Users.hasMany(Messages, { foreignKey: 'to_user_id', sourceKey: 'uuid' });
Messages.belongsTo(Users, { foreignKey: 'to_user_id', targetKey: 'uuid', as: 'toUser' });

// Reimburse associations
Reimburse.belongsTo(Users, { foreignKey: 'driver_id', targetKey: 'uuid', as: 'driver' });
Users.hasMany(Reimburse, { foreignKey: 'driver_id', sourceKey: 'uuid', as: 'reimburses' });

Reimburse.belongsTo(Pengajuan, { foreignKey: 'trip_id', targetKey: 'uuid', as: 'trip' });
Pengajuan.hasMany(Reimburse, { foreignKey: 'trip_id', sourceKey: 'uuid', as: 'reimburses' });

Reimburse.belongsTo(Users, { foreignKey: 'employee_id', targetKey: 'uuid', as: 'employee' });
Reimburse.belongsTo(Users, { foreignKey: 'submitted_by', targetKey: 'uuid', as: 'submitter' });

// Employee wallet associations
Users.hasOne(EmployeeWallet, { foreignKey: 'user_id', sourceKey: 'uuid', as: 'wallet' });
EmployeeWallet.belongsTo(Users, { foreignKey: 'user_id', targetKey: 'uuid', as: 'user' });
EmployeeWallet.hasMany(EmployeeWalletTransaction, { foreignKey: 'wallet_id', as: 'transactions' });
EmployeeWalletTransaction.belongsTo(EmployeeWallet, { foreignKey: 'wallet_id', as: 'wallet' });
EmployeeWalletTransaction.belongsTo(Users, { foreignKey: 'created_by', targetKey: 'uuid', as: 'creator' });
Users.hasMany(EmployeeWalletTransaction, { foreignKey: 'created_by', sourceKey: 'uuid', as: 'createdTransactions' });

Users.hasMany(WalletGeneralExpense, { foreignKey: 'user_id', sourceKey: 'uuid', as: 'generalExpenses' });
WalletGeneralExpense.belongsTo(Users, { foreignKey: 'user_id', targetKey: 'uuid', as: 'user' });
WalletGeneralExpense.belongsTo(AdvanceRequest, { foreignKey: 'advance_id', targetKey: 'uuid', as: 'advance' });
WalletGeneralExpense.belongsTo(EmployeeWalletTransaction, { foreignKey: 'transaction_id', as: 'transaction' });
EmployeeWalletTransaction.hasOne(WalletGeneralExpense, { foreignKey: 'transaction_id', as: 'generalExpense' });

// Advance request associations
Users.hasMany(AdvanceRequest, { foreignKey: 'user_id', sourceKey: 'uuid', as: 'advanceRequests' });
AdvanceRequest.belongsTo(Users, { foreignKey: 'user_id', targetKey: 'uuid', as: 'requester' });
AdvanceRequest.belongsTo(Users, { foreignKey: 'approved_by', targetKey: 'uuid', as: 'approver' });
AdvanceRequest.hasMany(AdvanceRequestLog, { foreignKey: 'advance_id', as: 'logs' });
AdvanceRequestLog.belongsTo(AdvanceRequest, { foreignKey: 'advance_id', as: 'advance' });
AdvanceRequestLog.belongsTo(Users, { foreignKey: 'actor_id', targetKey: 'uuid', as: 'actor' });

// Driver Status associations
Users.hasOne(DriverStatus, { foreignKey: 'userId', sourceKey: 'uuid', as: 'driverStatus' });
DriverStatus.belongsTo(Users, { foreignKey: 'userId', targetKey: 'uuid', as: 'user' });

DriverStatus.belongsTo(Pengajuan, { foreignKey: 'currentTripId', targetKey: 'uuid', as: 'currentTrip' });
Pengajuan.hasOne(DriverStatus, { foreignKey: 'currentTripId', sourceKey: 'uuid', as: 'driverStatus' });

// Compression Settings associations
Users.hasOne(CompressionSettings, { foreignKey: 'updated_by', sourceKey: 'uuid', as: 'compressionSettings' });
CompressionSettings.belongsTo(Users, { foreignKey: 'updated_by', targetKey: 'uuid', as: 'updater' });

// Export all models
export {
  Roles,
  Permissions,
  RolePermissions,
  UserPermissions,
  Users,
  Mobils,
  Pengajuan,
  Notifications,
  Messages,
  DriverStatus,
  Reimburse,
  EmployeeWallet,
  EmployeeWalletTransaction,
  AdvanceRequest,
  AdvanceRequestLog,
  WalletGeneralExpense,
  CompressionSettings
};
