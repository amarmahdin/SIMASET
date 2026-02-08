import Permissions from "../models/PermissionModel.js";

// MENDAPATKAN SEMUA DATA PERMISSIONS
export const getPermissions = async (req, res) => {
    try {
        const response = await Permissions.findAll({
            attributes:['uuid', 'name', 'description', 'active']
        });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN PERMISSION BERDASARKAN ID (UUID)
export const getPermissionById = async (req, res) => {
    try {
        const response = await Permissions.findOne({
            attributes:['uuid', 'name', 'description', 'active'],
            where:{
                uuid: req.params.id
            }
        });
        if (!response) return res.status(404).json({ msg: "Permission tidak ditemukan" });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MEMPERBARUI STATUS ACTIVE PERMISSION
export const updatePermission = async (req, res) => {
    try {
        const permission = await Permissions.findOne({
            where:{
                uuid: req.params.id
            }
        });
        if (!permission) return res.status(404).json({ msg: "Permission tidak ditemukan" });

        const { active } = req.body;

        await Permissions.update({
            active: active
        }, {
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "Permission Berhasil Diperbarui" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}
