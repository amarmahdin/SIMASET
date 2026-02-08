import Roles from "../models/RoleModel.js";
import RolePermissions from "../models/RolePermissionModel.js";
import Permissions from "../models/PermissionModel.js";
import Users from "../models/UserModel.js";
import { v4 as uuidv4 } from 'uuid';

// MENDAPATKAN SEMUA DATA ROLES
export const getRoles = async (req, res) => {
    try {
        const roles = await Roles.findAll({
            attributes: ['uuid', 'name', 'description', 'parent_id', 'createdAt'],
            order: [['createdAt', 'DESC']]
        });

        // Get user count for each role
        const rolesWithUserCount = await Promise.all(
            roles.map(async (role) => {
                const userCount = await Users.count({
                    where: {
                        roleId: role.uuid
                    }
                });

                return {
                    ...role.toJSON(),
                    userCount: userCount
                };
            })
        );

        res.status(200).json(rolesWithUserCount);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN ROLE BERDASARKAN ID (UUID)
export const getRoleById = async (req, res) => {
    try {
        const response = await Roles.findOne({
            attributes:['uuid', 'name', 'description', 'parent_id'],
            where:{
                uuid: req.params.id
            }
        });
        if (!response) return res.status(404).json({ msg: "Role tidak ditemukan" });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MEMBUAT ROLE BARU
export const createRole = async (req, res) => {
    const { name, description, parent_id, permissionNames } = req.body;
    try {
        const role = await Roles.create({
            name: name,
            description: description,
            parent_id: parent_id
        });

        if (permissionNames && permissionNames.length > 0) {
            const permissions = await Permissions.findAll({
                where: {
                    name: permissionNames
                }
            });

            const rolePermissions = permissions.map(perm => ({
                uuid: uuidv4(),
                roleId: role.uuid,
                permissionId: perm.uuid
            }));

            await RolePermissions.bulkCreate(rolePermissions);
        }

        res.status(201).json({ msg: "Role Berhasil Dibuat" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MEMPERBARUI DATA ROLE
export const updateRole = async (req, res) => {
    try {
        const role = await Roles.findOne({
            where:{
                uuid: req.params.id
            }
        });
        if (!role) return res.status(404).json({ msg: "Role tidak ditemukan" });

        const { name, description, atasan } = req.body;

        await Roles.update({
            name: name,
            description: description,
            parent_id: atasan || null
        }, {
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "Role Berhasil Diperbarui" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

// MENGHAPUS DATA ROLE
export const deleteRole = async (req, res) => {
    const role = await Roles.findOne({
        where:{
            uuid: req.params.id
        }
    });
    if (!role) return res.status(404).json({ msg: "Role tidak ditemukan" });
    try {
        await Roles.destroy({
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "Role Berhasil Dihapus" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MENDAPATKAN PERMISSIONS UNTUK ROLE TERTENTU
export const getRolePermissions = async (req, res) => {
    try {
        const role = await Roles.findOne({
            where: {
                uuid: req.params.id
            }
        });
        if (!role) return res.status(404).json({ msg: "Role tidak ditemukan" });

        const permissions = await RolePermissions.findAll({
            where: {
                roleId: req.params.id
            },
            include: [{
                model: Permissions,
                as: 'Permission',
                attributes: ['uuid', 'name']
            }]
        });

        const permissionNames = permissions.map(rp => rp.Permission ? rp.Permission.name : null).filter(name => name !== null);
        res.status(200).json(permissionNames);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

// MEMPERBARUI PERMISSIONS UNTUK ROLE TERTENTU
export const updateRolePermissions = async (req, res) => {
    try {
        const role = await Roles.findOne({
            where: {
                uuid: req.params.id
            }
        });
        if (!role) return res.status(404).json({ msg: "Role tidak ditemukan" });

        const { permissionNames } = req.body;

        // Hapus semua permissions yang ada untuk role ini
        await RolePermissions.destroy({
            where: {
                roleId: req.params.id
            }
        });

        // Tambahkan permissions baru
        if (permissionNames && permissionNames.length > 0) {
            const permissions = [];
            for (const permName of permissionNames) {
                let perm = await Permissions.findOne({ where: { name: permName } });
                if (!perm) {
                    perm = await Permissions.create({
                        uuid: uuidv4(),
                        name: permName,
                        description: `Auto created permission: ${permName}`
                    });
                }
                permissions.push(perm);
            }

            const rolePermissions = permissions.map(perm => ({
                uuid: uuidv4(),
                roleId: req.params.id,
                permissionId: perm.uuid
            }));

            await RolePermissions.bulkCreate(rolePermissions);
        }

        // Return the updated permissions
        const updatedPermissions = await RolePermissions.findAll({
            where: {
                roleId: req.params.id
            },
            include: [{
                model: Permissions,
                as: 'Permission',
                attributes: ['uuid', 'name']
            }]
        });
        const updatedPermissionNames = updatedPermissions.map(rp => rp.Permission ? rp.Permission.name : null).filter(name => name !== null);
        res.status(200).json(updatedPermissionNames);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}
