import Roles from "../models/RoleModel.js";
import Permissions from "../models/PermissionModel.js";
import RolePermissions from "../models/RolePermissionModel.js";
import db from "../config/Database.js";

const seedRolesAndPermissions = async () => {
    try {
        // Create permissions
        const permissions = [
            // Dashboard Management
            { uuid: 'perm-001', name: 'view count users', description: 'Can view count users on dashboard' },
            { uuid: 'perm-002', name: 'view count total request', description: 'Can view count total request on dashboard' },
            { uuid: 'perm-003', name: 'view count cars', description: 'Can view count cars on dashboard' },
            { uuid: 'perm-004', name: 'view count pending request', description: 'Can view count pending request on dashboard' },

            // User Management
            { uuid: 'perm-005', name: 'users menu', description: 'Can access users menu' },
            { uuid: 'perm-006', name: 'edit user', description: 'Can edit user' },
            { uuid: 'perm-007', name: 'view users', description: 'Can view users' },
            { uuid: 'perm-008', name: 'show user', description: 'Can show user details' },
            { uuid: 'perm-009', name: 'create user', description: 'Can create user' },
            { uuid: 'perm-010', name: 'delete user', description: 'Can delete user' },

            // Roles Management
            { uuid: 'perm-011', name: 'roles menu', description: 'Can access roles menu' },
            { uuid: 'perm-012', name: 'edit role', description: 'Can edit role' },
            { uuid: 'perm-013', name: 'view roles', description: 'Can view roles' },
            { uuid: 'perm-014', name: 'show role', description: 'Can show role details' },
            { uuid: 'perm-015', name: 'create role', description: 'Can create role' },
            { uuid: 'perm-016', name: 'delete role', description: 'Can delete role' },

            // Cars Management
            { uuid: 'perm-017', name: 'cars menu', description: 'Can access cars menu' },
            { uuid: 'perm-018', name: 'edit car', description: 'Can edit car' },
            { uuid: 'perm-019', name: 'view cars', description: 'Can view cars' },
            { uuid: 'perm-020', name: 'show car', description: 'Can show car details' },
            { uuid: 'perm-021', name: 'create car', description: 'Can create car' },
            { uuid: 'perm-022', name: 'delete car', description: 'Can delete car' },

            // Car Request Management
            { uuid: 'perm-024', name: 'edit request', description: 'Can edit request' },
            { uuid: 'perm-025', name: 'view request', description: 'Can view request' },
            { uuid: 'perm-026', name: 'detail request', description: 'Can view request details' },
            { uuid: 'perm-027', name: 'create request', description: 'Can create request' },
            { uuid: 'perm-028', name: 'delete request', description: 'Can delete request' },

            // My Car Request Management - Menu Access
            { uuid: 'perm-029', name: 'my request menu', description: 'Can access my request menu' },
            
            // My Car Request Management - CRUD Operations
            { uuid: 'perm-030', name: 'my create request', description: 'Can create my own car request' },
            { uuid: 'perm-031', name: 'my delete request', description: 'Can delete my own car request' },
            { uuid: 'perm-032', name: 'my view request', description: 'Can view my own car requests' },
            { uuid: 'perm-033', name: 'my edit request', description: 'Can edit my own car request' },
            { uuid: 'perm-034', name: 'my request history', description: 'Can view my request history' },
            { uuid: 'perm-035', name: 'my detail request', description: 'Can view details of my own request' },
            
            // My Car Request Management - Additional Features
            { uuid: 'perm-042', name: 'view pengajuan', description: 'Can view pengajuan data' },
            { uuid: 'perm-043', name: 'my request export', description: 'Can export my own requests' },
            { uuid: 'perm-044', name: 'my request print', description: 'Can print my own requests' },
            { uuid: 'perm-045', name: 'my request status update', description: 'Can update status of my own requests' },

            // Car Coordinators Management
            { uuid: 'perm-036', name: 'car coordinators menu', description: 'Can access car coordinators menu' },
            { uuid: 'perm-037', name: 'view drivers', description: 'Can view drivers' },

            // Drivers Management
            { uuid: 'perm-038', name: 'drivers menu', description: 'Can access drivers menu' },
            { uuid: 'perm-039', name: 'view drivers dashboard', description: 'Can view drivers dashboard' },

            // Admin Panel
            { uuid: 'perm-040', name: 'admin panel', description: 'Can access admin panel' },
            { uuid: 'perm-041', name: 'system settings', description: 'Can access system settings' },
        ];

        for (const perm of permissions) {
            await Permissions.findOrCreate({
                where: { uuid: perm.uuid },
                defaults: perm
            });
        }

        // Create roles
        const roles = [
            { uuid: 'role-001', name: 'Superadmin', description: 'Super administrator with full access' },
            { uuid: 'role-007', name: 'Administrator', description: 'Administrator with full access' },
            { uuid: 'role-002', name: 'Human Resource Development', description: 'HR Department' },
            { uuid: 'role-003', name: 'Finance', description: 'Finance Department' },
            { uuid: 'role-004', name: 'Cars Coordinator', description: 'Cars Coordinator' },
            { uuid: 'role-005', name: 'Driver', description: 'Driver' },
            { uuid: 'role-006', name: 'Employee', description: 'Regular Employee' },
        ];

        for (const role of roles) {
            await Roles.findOrCreate({
                where: { uuid: role.uuid },
                defaults: role
            });
        }

        // Assign permissions to Superadmin and Administrator (full access)
        const fullAccessRoles = await Roles.findAll({
            where: { name: ['Superadmin', 'Administrator'] }
        });
        const allPermissions = await Permissions.findAll();

        for (const role of fullAccessRoles) {
            for (const perm of allPermissions) {
                await RolePermissions.findOrCreate({
                    where: {
                        roleId: role.uuid,
                        permissionId: perm.uuid
                    },
                    defaults: {
                        uuid: `rp-${role.uuid}-${perm.uuid}`,
                        roleId: role.uuid,
                        permissionId: perm.uuid
                    }
                });
            }
        }

        // Assign permissions to other roles
        const rolePermissionsMap = {
            // Administrator: Dashboard All, User All, Mobil All, Pengajuan All, Koordinator Mobil All, Pengemudi All
            'Administrator': [
                // Dashboard All
                'view count users', 'view count total request', 'view count cars', 'view count pending request',
                // User All
                'users menu', 'view users', 'create user', 'edit user', 'delete user', 'show user',
                // Mobil All
                'cars menu', 'view cars', 'create car', 'edit car', 'delete car', 'show car',
                // Pengajuan All
                'my request menu', 'view pengajuan', 'my create request', 'my view request', 'my edit request', 'my delete request', 'my detail request', 'my request history',
                // Permintaan All
                'view request', 'create request', 'edit request', 'delete request', 'detail request',
                // Koordinator Mobil All
                'car coordinators menu', 'view drivers',
                // Pengemudi All
                'drivers menu', 'view drivers dashboard'
            ],
            
            // HRD: Dashboard All, User All, Mobil All, Permintaan All, Pengajuan All, Koordinator All, Pengemudi All
            'Human Resource Development': [
                // Dashboard All
                'view count users', 'view count total request', 'view count cars', 'view count pending request',
                // User All
                'users menu', 'view users', 'create user', 'edit user', 'delete user', 'show user',
                // Mobil All
                'cars menu', 'view cars', 'create car', 'edit car', 'delete car', 'show car',
                // Permintaan All
                'view request', 'create request', 'edit request', 'delete request', 'detail request',
                // Pengajuan All
                'my request menu', 'view pengajuan', 'my create request', 'my view request', 'my edit request', 'my delete request', 'my detail request', 'my request history',
                // Koordinator All
                'car coordinators menu', 'view drivers',
                // Pengemudi All
                'drivers menu', 'view drivers dashboard'
            ],
            
            // Cars Coordinator: Dashboard All, Mobil All
            'Cars Coordinator': [
                // Dashboard All
                'view count users', 'view count total request', 'view count cars', 'view count pending request',
                // Mobil All
                'cars menu', 'view cars', 'create car', 'edit car', 'delete car', 'show car'
            ],
            
            // Driver: Dashboard All, Pengemudi (hanya melihat data mengemudinya sendiri)
            'Driver': [
                // Dashboard All
                'view count users', 'view count total request', 'view count cars', 'view count pending request',
                // Pengemudi (hanya melihat data mengemudinya sendiri)
                'drivers menu', 'view drivers dashboard'
            ],
            
            // Employee: Dashboard All, Pengajuan (hanya pengajuannya sendiri), View Cars (untuk melihat mobil saat membuat pengajuan)
            'Employee': [
                // Dashboard All
                'view count users', 'view count total request', 'view count cars', 'view count pending request',
                // View Cars (untuk melihat mobil saat membuat pengajuan, bukan akses menu mobil)
                'view cars',
                // Pengajuan (hanya pengajuannya sendiri)
                'my request menu', 'view pengajuan', 'my create request', 'my view request', 'my edit request', 'my delete request', 'my detail request', 'my request history'
            ]
        };

        for (const [roleName, permNames] of Object.entries(rolePermissionsMap)) {
            const role = await Roles.findOne({ where: { name: roleName } });
            for (const permName of permNames) {
                const perm = await Permissions.findOne({ where: { name: permName } });
                if (role && perm) {
                    await RolePermissions.findOrCreate({
                        where: {
                            roleId: role.uuid,
                            permissionId: perm.uuid
                        },
                        defaults: {
                            uuid: `rp-${role.uuid}-${perm.uuid}`,
                            roleId: role.uuid,
                            permissionId: perm.uuid
                        }
                    });
                }
            }
        }

        console.log('Roles and permissions seeded successfully');
    } catch (error) {
        console.error('Error seeding roles and permissions:', error);
    }
};

// Call the function to run the seeder
seedRolesAndPermissions();

export default seedRolesAndPermissions;
