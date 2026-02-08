import UserModel from './UserModel.js';
import RoleModel from './RoleModel.js';
import PermissionModel from './PermissionModel.js';
import RolePermissionModel from './RolePermissionModel.js';
import UserPermissionModel from './UserPermissionModel.js';
import JabatanModel from './JabatanModel.js';
import MobilModels from './MobilModels.js';
import PengajuanModel from './PengajuanModel.js';
import NotificationModel from './NotificationModel.js';
import MessageModel from './MessageModel.js';
import DriverStatusModel from './DriverStatusModel.js';
import ReimburseModel from './ReimburseModel.js';
import EmployeeWalletModel from './EmployeeWalletModel.js';
import EmployeeWalletTransactionModel from './EmployeeWalletTransactionModel.js';
import AdvanceRequestModel from './AdvanceRequestModel.js';
import AdvanceRequestLogModel from './AdvanceRequestLogModel.js';
import db from '../config/Database.js';

const Users = UserModel(db);
const Roles = RoleModel(db);
const Permissions = PermissionModel(db);
const RolePermissions = RolePermissionModel(db);
const UserPermissions = UserPermissionModel(db);
const Jabatan = JabatanModel(db);
const Mobils = MobilModels(db);
const Pengajuan = PengajuanModel(db);
const Notifications = NotificationModel(db);
const Messages = MessageModel(db);
const DriverStatus = DriverStatusModel(db);
const Reimburse = ReimburseModel(db);
const EmployeeWallet = EmployeeWalletModel(db);
const EmployeeWalletTransaction = EmployeeWalletTransactionModel(db);
const AdvanceRequest = AdvanceRequestModel(db);
const AdvanceRequestLog = AdvanceRequestLogModel(db);

export {
  Users,
  Roles,
  Permissions,
  RolePermissions,
  UserPermissions,
  Jabatan,
  Mobils,
  Pengajuan,
  Notifications,
  Messages,
  DriverStatus,
  Reimburse,
  EmployeeWallet,
  EmployeeWalletTransaction,
  AdvanceRequest,
  AdvanceRequestLog
};
