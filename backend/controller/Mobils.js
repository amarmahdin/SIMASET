import Mobils from "../models/MobilModels.js";
import Users from "../models/UserModel.js";
import Roles from "../models/RoleModel.js";
import Permissions from "../models/PermissionModel.js";

// MENDAPATKAN JUMLAH TOTAL MOBILS
export const getMobilCount = async (req, res) => {
    try {
        // Check if user has permission to view all mobils
        const user = await Users.findOne({
            where: { uuid: req.session.userId },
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

        if (!user) {
            return res.status(401).json({ msg: "User tidak ditemukan atau session tidak valid" });
        }


        if (!user.Role) {
            return res.status(403).json({ msg: "User role tidak ditemukan" });
        }

        if (!user.Role.permissions) {
            return res.status(403).json({ msg: "User role permissions tidak ditemukan" });
        }

        let count;
        const canViewCountCars = user.Role.permissions.some(permission => permission.name === 'view count cars');

        if (canViewCountCars) {
            count = await Mobils.count();
        } else {
            // Since userId field is removed, all users can see all mobils
            count = await Mobils.count();
        }
        res.status(200).json({ count });
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN SEMUA DATA MOBILS
export const getMobils = async (req, res) => {
    try {
        let response;
        // Check if user has permission to view all mobils
        const user = await Users.findOne({
            where: { uuid: req.session.userId },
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

        if (!user) {
            return res.status(401).json({ msg: "User tidak ditemukan atau session tidak valid" });
        }

        const canViewAllMobils = user.Role && user.Role.permissions &&
            (user.Role.permissions.some(permission => permission.name === 'cars menu') ||
             user.Role.permissions.some(permission => permission.name === 'view cars'));

        // Since userId field is removed, all users can see all mobils
        response = await Mobils.findAll({
            attributes:['uuid', 'nama', 'no_polisi', 'merk', 'tipe', 'tahun', 'warna', 'kapasitas_kursi', 'masa_berlaku_asuransi', 'masa_berlaku_stnk', 'status', 'url', 'deskripsi', 'createdAt'],
            order: [['createdAt', 'DESC']]
        });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN MOBIL BERDASARKAN ID (UUID)
export const getMobilById = async (req, res) => {
    try {
        // Check permissions first
        const user = await Users.findOne({
            where: { uuid: req.session.userId },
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

        if (!user) {
            return res.status(401).json({ msg: "User tidak ditemukan atau session tidak valid" });
        }

        const canManageMobils = user.Role && user.Role.permissions &&
            user.Role.permissions.some(permission => permission.name === 'cars menu');

        // Since userId field is removed, only check if user can manage mobils
        if (!canManageMobils) return res.status(403).json({ msg: "Akses terlarang" });

        // Get mobil with all attributes including barang
        const mobil = await Mobils.findOne({
            attributes:['uuid', 'nama', 'merk', 'tipe', 'no_polisi', 'tahun', 'warna', 'kapasitas_kursi', 'status', 'masa_berlaku_asuransi', 'masa_berlaku_stnk', 'url', 'deskripsi', 'barang'],
            where:{
                uuid: req.params.id
            }
        });
        
        if (!mobil) {
            return res.status(404).json({ msg: "Mobil tidak ditemukan" });
        }
        
        // Ensure barang is properly formatted
        // Sequelize with DataTypes.JSON might return it as object or string depending on database
        let barangData = mobil.barang;
        
        console.log('📦 [getMobilById] Raw mobil.barang from DB:', barangData);
        console.log('📦 [getMobilById] Type of mobil.barang:', typeof barangData);
        
        if (barangData) {
            // If it's already an array, use it directly
            if (Array.isArray(barangData)) {
                console.log('📦 [getMobilById] barangData is already an array');
                // Already correct format
            } 
            // If it's a string, try to parse it
            else if (typeof barangData === 'string') {
                // Handle empty string or whitespace-only string
                const trimmed = barangData.trim();
                if (trimmed === '' || trimmed === 'null' || trimmed === 'undefined' || trimmed === '[]') {
                    console.log('📦 [getMobilById] barangData is empty string or "[]", setting to empty array');
                    barangData = [];
                } else {
                    try {
                        console.log('📦 [getMobilById] Attempting to parse barang string:', trimmed.substring(0, 100));
                        barangData = JSON.parse(trimmed);
                        console.log('📦 [getMobilById] Successfully parsed barang:', Array.isArray(barangData) ? `Array with ${barangData.length} items` : typeof barangData);
                    } catch (e) {
                        console.error('❌ [getMobilById] Error parsing barang JSON string:', e.message);
                        console.error('❌ [getMobilById] Raw string value:', trimmed.substring(0, 200));
                        barangData = [];
                    }
                }
            }
            // If it's an object (but not array), try to convert it
            else if (typeof barangData === 'object' && barangData !== null && !Array.isArray(barangData)) {
                console.log('📦 [getMobilById] barangData is object (not array), converting to array');
                // If it's a single object, wrap it in array
                barangData = [barangData];
            }
            // If it's null or undefined, set to empty array
            else if (barangData === null || barangData === undefined) {
                console.log('📦 [getMobilById] barangData is null/undefined, setting to empty array');
                barangData = [];
            }
        } else {
            console.log('📦 [getMobilById] barangData is falsy, setting to empty array');
            barangData = [];
        }
        
        // Ensure barangData is an array
        if (!Array.isArray(barangData)) {
            console.warn('⚠️ [getMobilById] barangData is still not an array after processing, converting...');
            console.warn('⚠️ [getMobilById] Current type:', typeof barangData);
            console.warn('⚠️ [getMobilById] Current value:', barangData);
            barangData = [];
        }
        
        // Create response with properly formatted barang
        const response = {
            ...mobil.toJSON(),
            barang: barangData // Return as array, frontend will handle it
        };
        
        console.log('📦 [getMobilById] Returning mobil with barang:', JSON.stringify(barangData));
        
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MEMBUAT MOBIL BARU
export const createMobil = async (req, res) => {
    if (!req.body) {
        return res.status(400).json({ msg: "Request body tidak boleh kosong" });
    }
    const { nama, merk, tipe, no_polisi, tahun, warna, kapasitas_kursi, status, masa_berlaku_asuransi, masa_berlaku_stnk, deskripsi, barang } = req.body;
    let imageUrl = null;

    if (req.file) {
        imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    }

    try {
        await Mobils.create({
            nama: nama,
            merk: merk,
            tipe: tipe,
            no_polisi: no_polisi,
            tahun: tahun,
            warna: warna,
            kapasitas_kursi: kapasitas_kursi,
            status: status,
            masa_berlaku_asuransi: masa_berlaku_asuransi,
            masa_berlaku_stnk: masa_berlaku_stnk,
            url: imageUrl,
            deskripsi: deskripsi,
            barang: barang ? JSON.parse(barang) : []
        });
        res.status(201).json({ msg: "Mobil Berhasil Ditambahkan", url: imageUrl });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MEMPERBARUI DATA MOBIL
export const updateMobil = async (req, res) => {
    const mobil = await Mobils.findOne({
        where:{
            uuid: req.params.id
        }
    });
    if (!mobil) return res.status(404).json({ msg: "Mobil tidak ditemukan" });

    // Check permissions
    // Note: adminOnly middleware already checks for Superadmin, Administrator, and HRD
    // But we also allow users with 'cars menu' permission
    const user = await Users.findOne({
        where: { uuid: req.session.userId },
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

    if (!user) {
        return res.status(401).json({ msg: "User tidak ditemukan atau session tidak valid" });
    }

    // Allow Superadmin, Administrator, and HRD (already checked by adminOnly middleware, but double-check here)
    const isAdminRole = user.Role && (
        user.Role.name === 'Superadmin' || 
        user.Role.name === 'Administrator' || 
        user.Role.name === 'Human Resource Development' ||
        user.Role.name === 'Cars Coordinator'
    );

    // Also allow users with 'cars menu' permission
    const hasCarsMenuPermission = user.Role && user.Role.permissions &&
        user.Role.permissions.some(permission => permission.name === 'cars menu');

    // Allow if user is admin role OR has cars menu permission
    if (!isAdminRole && !hasCarsMenuPermission) {
        return res.status(403).json({ msg: "Akses terlarang" });
    }

    const { nama, merk, tipe, no_polisi, tahun, warna, kapasitas_kursi, status, masa_berlaku_asuransi, masa_berlaku_stnk, deskripsi, barang } = req.body;

    // Validation
    if (!nama || nama.length < 3 || nama.length > 100) {
        return res.status(400).json({ msg: "Nama mobil harus antara 3-100 karakter" });
    }
    if (!merk || merk.length < 3 || merk.length > 100) {
        return res.status(400).json({ msg: "Merk harus antara 3-100 karakter" });
    }
    if (!tipe || tipe.length < 3 || tipe.length > 100) {
        return res.status(400).json({ msg: "Tipe harus antara 3-100 karakter" });
    }
    if (!no_polisi) {
        return res.status(400).json({ msg: "Nomor polisi tidak boleh kosong" });
    }
    if (!tahun) {
        return res.status(400).json({ msg: "Tahun tidak boleh kosong" });
    }
    if (!warna || warna.length < 3 || warna.length > 50) {
        return res.status(400).json({ msg: "Warna harus antara 3-50 karakter" });
    }
    const parsedKapasitas = parseInt(kapasitas_kursi, 10);
    if (isNaN(parsedKapasitas) || parsedKapasitas < 1) {
        return res.status(400).json({ msg: "Kapasitas kursi harus angka positif" });
    }
    if (!status || !['Available', 'In Use', 'Maintenance'].includes(status)) {
        return res.status(400).json({ msg: "Status tidak valid" });
    }
    if (!masa_berlaku_asuransi) {
        return res.status(400).json({ msg: "Masa berlaku asuransi tidak boleh kosong" });
    }
    if (!masa_berlaku_stnk) {
        return res.status(400).json({ msg: "Masa berlaku STNK tidak boleh kosong" });
    }

    let imageUrl = mobil.url;

    // Parse barang if it is a string (from form-data)
    let barangParsed = [];
    if (typeof barang === 'string') {
        try {
            barangParsed = JSON.parse(barang);
        } catch (e) {
            return res.status(400).json({ msg: "Format barang tidak valid" });
        }
    } else if (Array.isArray(barang)) {
        barangParsed = barang;
    }

    if (req.file) {
        imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
    }

    try {
        await Mobils.update({
            nama: nama,
            merk: merk,
            tipe: tipe,
            no_polisi: no_polisi,
            tahun: tahun,
            warna: warna,
            kapasitas_kursi: parsedKapasitas,
            status: status,
            masa_berlaku_asuransi: masa_berlaku_asuransi,
            masa_berlaku_stnk: masa_berlaku_stnk,
            url: imageUrl,
            deskripsi: deskripsi,
            barang: barangParsed
        },{
            where:{
                uuid: mobil.uuid
            }
        });
        res.status(200).json({ msg: "Mobil Berhasil Diperbarui", url: imageUrl });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MENGHAPUS DATA MOBIL
export const deleteMobil = async (req, res) => {
    const mobil = await Mobils.findOne({
        where:{
            uuid: req.params.id
        }
    });
    if (!mobil) return res.status(404).json({ msg: "Mobil tidak ditemukan" });

    // Check permissions
    const user = await Users.findOne({
        where: { uuid: req.session.userId },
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

    if (!user) {
        return res.status(401).json({ msg: "User tidak ditemukan atau session tidak valid" });
    }

    const canManageMobils = user.Role && user.Role.permissions &&
        user.Role.permissions.some(permission => permission.name === 'cars menu');

    // Since userId field is removed, only check if user can manage mobils
    if (!canManageMobils) return res.status(403).json({ msg: "Akses terlarang" });

    try {
        await Mobils.destroy({
            where:{
                uuid: mobil.uuid
            }
        });
        res.status(200).json({ msg: "Mobil Berhasil Dihapus" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MENDAPATKAN MOBIL YANG TERSEDIA UNTUK PEMINJAMAN
export const getAvailableMobils = async (req, res) => {
    try {
        const response = await Mobils.findAll({
            where: {
                status: 'Available'
            },
            attributes:['uuid', 'nama', 'no_polisi', 'merk', 'tipe', 'tahun', 'warna', 'kapasitas_kursi', 'masa_berlaku_asuransi', 'masa_berlaku_stnk', 'status', 'url', 'deskripsi']
        });
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}
