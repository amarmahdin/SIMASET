import User from "../models/UserModel.js";
import Roles from "../models/RoleModel.js";
import Permissions from "../models/PermissionModel.js";
import RolePermissions from "../models/RolePermissionModel.js";
import UserPermissions from "../models/UserPermissionModel.js";

export const verifyUser = async (req, res, next) => {
    console.log('🔐 MIDDLEWARE: verifyUser called for:', req.method, req.url);
    console.log('🔐 MIDDLEWARE: Session userId:', req.session?.userId);
    console.log('🔐 MIDDLEWARE: Original URL:', req.originalUrl);
    console.log('🔐 MIDDLEWARE: Path:', req.path);
    console.log('🔐 MIDDLEWARE: Base URL:', req.baseUrl);
    
    // Special logging for permintaan detail requests
    if ((req.url.includes('/permintaan/') || req.path.includes('/permintaan/')) && req.method === 'GET') {
        console.log('🚨 PERMINTAAN DETAIL REQUEST:', {
            url: req.url,
            originalUrl: req.originalUrl,
            path: req.path,
            method: req.method,
            sessionUserId: req.session?.userId,
            params: req.params,
            query: req.query
        });
    }
    
    if(!req.session.userId){
        console.log('🔐 MIDDLEWARE: No session userId, returning 401');
        return res.status(401).json({msg: "Mohon login ke akun Anda"});
    }
    
    const user = await User.findOne({
        where:{
            uuid: req.session.userId
        },
        include: [{
            model: Roles,
            as: 'Role'
        }]
    });
    
    if(!user) {
        return res.status(404).json({msg: "User tidak ditemukan"});
    }
    
    req.userId = user.uuid;
    req.role = user.Role ? user.Role.name : null;
    req.userRoleId = user.roleId;
    
    console.log('🔐 MIDDLEWARE: User verified:', { userId: req.userId, role: req.role });
    next();
}

export const adminOnly = async (req, res, next) => {
    console.log('🔐 MIDDLEWARE: adminOnly called for:', req.method, req.url);
    const user = await User.findOne({
        where:{
            uuid: req.session.userId
        },
        include: [{
            model: Roles,
            as: 'Role',
            include: [{
                model: Permissions,
                as: 'permissions',
                through: { attributes: [] }
            }]
        }]
    });
    if(!user) return res.status(404).json({msg: "User tidak ditemukan"});

    // Allow full access for Superadmin, Administrator, Human Resource Development, and Cars Coordinator
    if (user.Role && (user.Role.name === 'Superadmin' || user.Role.name === 'Administrator' || user.Role.name === 'Human Resource Development' || user.Role.name === 'Cars Coordinator')) {
        return next();
    }

    // Check if user has admin permission
    const hasAdminPermission = user.Role && user.Role.permissions &&
        user.Role.permissions.some(permission => permission.name === 'users menu');

    if(!hasAdminPermission) return res.status(403).json({msg: "Akses terlarang"});
    next();
}

export const checkPermission = (permissionName) => {
    return async (req, res, next) => {
        const user = await User.findOne({
            where:{
                uuid: req.session.userId
            },
            include: [
                {
                    model: Roles,
                    as: 'Role',
                    include: [{
                        model: Permissions,
                        as: 'permissions',
                        through: { attributes: [] }
                    }]
                },
                {
                    model: Permissions,
                    as: 'userPermissions',
                    through: { attributes: [] }
                }
            ]
        });
        if(!user) return res.status(404).json({msg: "User tidak ditemukan"});

        // Allow full access for Superadmin, Administrator, and Human Resource Development
        if (user.Role && (user.Role.name === 'Superadmin' || user.Role.name === 'Administrator' || user.Role.name === 'Human Resource Development')) {
            return next();
        }

        // Get permissions from role (base permissions)
        let rolePermissions = [];
        if (user.Role && user.Role.permissions) {
            rolePermissions = user.Role.permissions.map(p => p.name);
        }

        // Get custom permissions from user (additional permissions)
        let userPermissions = [];
        if (user.userPermissions) {
            userPermissions = user.userPermissions.map(p => p.name);
        }

        // Merge permissions: Role permissions + User custom permissions (additive)
        const allPermissions = [...new Set([...rolePermissions, ...userPermissions])];

        const hasPermission = allPermissions.includes(permissionName);

        if(!hasPermission) return res.status(403).json({msg: "Akses terlarang"});
        next();
    }
}

/**
 * Helper function to check if user has admin role (Superadmin, Administrator)
 * Can be used in controllers to allow admin access to finance endpoints
 */
export const isAdminRole = (roleName) => {
    return roleName === 'Superadmin' || roleName === 'Administrator';
}

/**
 * Helper function to check if user has finance access (Finance, Superadmin, Administrator, HRD)
 * Can be used in controllers to allow admin and finance access
 */
export const hasFinanceAccess = (roleName) => {
    return roleName === 'Finance' || 
           roleName === 'Superadmin' || 
           roleName === 'Administrator' || 
           roleName === 'Human Resource Development';
}