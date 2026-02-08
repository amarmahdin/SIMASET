import Jabatan from "../models/JabatanModel.js";

// MENDAPATKAN SEMUA DATA JABATAN
export const getJabatan = async (req, res) => {
    try {
        const response = await Jabatan.findAll({
            attributes:['uuid', 'name', 'atasan']
        });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN JABATAN BERDASARKAN ID (UUID)
export const getJabatanById = async (req, res) => {
    try {
        const response = await Jabatan.findOne({
            attributes:['uuid', 'name', 'atasan'],
            where:{
                uuid: req.params.id
            }
        });
        if (!response) return res.status(404).json({ msg: "Jabatan tidak ditemukan" });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MEMBUAT JABATAN BARU
export const createJabatan = async (req, res) => {
    const { name, atasan } = req.body;
    try {
        await Jabatan.create({
            name: name,
            atasan: atasan
        });
        res.status(201).json({ msg: "Jabatan Berhasil Dibuat" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MEMPERBARUI DATA JABATAN
export const updateJabatan = async (req, res) => {
    try {
        const jabatan = await Jabatan.findOne({
            where:{
                uuid: req.params.id
            }
        });
        if (!jabatan) return res.status(404).json({ msg: "Jabatan tidak ditemukan" });

        const { name, atasan } = req.body;

        await Jabatan.update({
            name: name,
            atasan: atasan
        }, {
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "Jabatan Berhasil Diperbarui" });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

// MENGHAPUS DATA JABATAN
export const deleteJabatan = async (req, res) => {
    const jabatan = await Jabatan.findOne({
        where:{
            uuid: req.params.id
        }
    });
    if (!jabatan) return res.status(404).json({ msg: "Jabatan tidak ditemukan" });
    try {
        await Jabatan.destroy({
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "Jabatan Berhasil Dihapus" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}
