import Users from "../models/UserModel.js";
import Permissions from "../models/PermissionModel.js";
import UserPermissions from "../models/UserPermissionModel.js";
import { v4 as uuidv4 } from 'uuid';
import { Op } from 'sequelize';

// MENDAPATKAN PERMISSIONS UNTUK USER TERTENTU
export const getUserPermissions = async (req, res) => {
    try {
        const user = await Users.findOne({
            where: {
                uuid: req.params.id
            }
        });
        if (!user) return res.status(404).json({ msg: "User tidak ditemukan" });

        const userPerms = await UserPermissions.findAll({
            where: {
                userId: req.params.id
            },
            include: [{
                model: Permissions,
                as: 'Permission',
                attributes: ['uuid', 'name']
            }]
        });

        const permissionNames = userPerms.map(up => up.Permission ? up.Permission.name : null).filter(name => name !== null);
        res.status(200).json(permissionNames);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

// MEMPERBARUI PERMISSIONS UNTUK USER TERTENTU
export const updateUserPermissions = async (req, res) => {
    try {
        const user = await Users.findOne({
            where: {
                uuid: req.params.id
            }
        });
        if (!user) return res.status(404).json({ msg: "User tidak ditemukan" });

        const { permissionNames } = req.body;

        // Hapus semua custom permissions yang ada untuk user ini
        await UserPermissions.destroy({
            where: {
                userId: req.params.id
            }
        });

        // Tambahkan permissions baru
        if (permissionNames && permissionNames.length > 0) {
            // Find all permissions at once
            const existingPerms = await Permissions.findAll({
                where: {
                    name: {
                        [Op.in]: permissionNames
                    }
                }
            });

            const existingPermNames = existingPerms.map(p => p.name);
            const newPermNames = permissionNames.filter(name => !existingPermNames.includes(name));

            // Create missing permissions
            if (newPermNames.length > 0) {
                const newPerms = await Permissions.bulkCreate(
                    newPermNames.map(name => ({
                        uuid: uuidv4(),
                        name: name,
                        description: `Auto created permission: ${name}`
                    }))
                );
                existingPerms.push(...newPerms);
            }


            // Create user permissions
            const userPermissionsToCreate = existingPerms.map(perm => ({
                uuid: uuidv4(),
                userId: req.params.id,
                permissionId: perm.uuid
            }));

            await UserPermissions.bulkCreate(userPermissionsToCreate);
        }

        // Return the updated permissions
        const updatedPermissions = await UserPermissions.findAll({
            where: {
                userId: req.params.id
            },
            include: [{
                model: Permissions,
                as: 'Permission',
                attributes: ['uuid', 'name']
            }]
        });
        const updatedPermissionNames = updatedPermissions.map(up => up.Permission ? up.Permission.name : null).filter(name => name !== null);
        res.status(200).json(updatedPermissionNames);
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

