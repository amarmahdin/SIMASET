import Users from "../models/UserModel.js";
import Roles from "../models/RoleModel.js";
import Permissions from "../models/PermissionModel.js";
import Pengajuan from "../models/PengajuanModel.js";
import Mobils from "../models/MobilModels.js";
import { Op } from "sequelize";
import argon2 from 'argon2';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';

// MENDAPATKAN SEMUA DATA USERS
export const getUsers = async (req, res) => {
    try {
        let response;
        if (req.role === "Superadmin" || req.role === "Administrator" || req.role === "Human Resource Development" || req.role === "Cars Coordinator") {
            response = await Users.findAll({
                attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                            'alamat', 'status', 'url', 'createdAt'],
                include: [{
                    model: Roles,
                    as: 'Role',
                    attributes: ['name']
                }],
                order: [['createdAt', 'DESC']]
            });
            // Transform response to include role name
            response = response.map(user => ({
                ...user.toJSON(),
                role: user.Role ? { name: user.Role.name } : null
            }));
        } else {
            response = await Users.findAll({
                attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                            'alamat', 'status', 'url', 'createdAt'],
                where: {
                    uuid: req.session.userId
                },
                include: [{
                    model: Roles,
                    as: 'Role',
                    attributes: ['name']
                }],
                order: [['createdAt', 'DESC']]
            });
            // Transform response to include role name
            response = response.map(user => ({
                ...user.toJSON(),
                role: user.Role ? { name: user.Role.name } : null
            }));
        }
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN SEMUA DATA DRIVERS
export const getDrivers = async (req, res) => {
    try {
        let response;
        const includeTripCount = req.query.includeTripCount === 'true';
        
        // Admin roles can see all drivers
        if (req.role === "Superadmin" || req.role === "Administrator" || req.role === "Human Resource Development" || req.role === "Cars Coordinator") {
            response = await Users.findAll({
                attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                            'alamat', 'status', 'url'],
                include: [{
                    model: Roles,
                    as: 'Role',
                    attributes: ['name'],
                    where: {
                        name: 'Driver'
                    }
                }]
            });
            // Transform response to include role name and trip count if needed
            if (includeTripCount) {
                // Get trip counts for all drivers using Promise.all
                const responseWithCount = await Promise.all(response.map(async (user) => {
                    const tripCount = await Pengajuan.count({
                        where: {
                            driver_id: user.uuid,
                            status: 'returned'
                        }
                    });
                    return {
                        ...user.toJSON(),
                        role: user.Role ? { name: user.Role.name } : null,
                        tripCount: tripCount || 0
                    };
                }));
                response = responseWithCount;
            } else {
                // Transform response to include role name only
                response = response.map(user => ({
                    ...user.toJSON(),
                    role: user.Role ? { name: user.Role.name } : null
                }));
            }
        } 
        // Driver role can only see their own data
        else if (req.role === "Driver") {
            response = await Users.findAll({
                attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                            'alamat', 'status', 'url'],
                where: {
                    uuid: req.userId
                },
                include: [{
                    model: Roles,
                    as: 'Role',
                    attributes: ['name'],
                    where: {
                        name: 'Driver'
                    }
                }]
            });
            // Transform response to include role name
            response = response.map(user => ({
                ...user.toJSON(),
                role: user.Role ? { name: user.Role.name } : null
            }));
        } else {
            return res.status(403).json({msg: "Access denied"});
        }
        res.status(200).json(response);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN SEMUA PERJALANAN PENGEMUDI (UNTUK REKAP PERJALANAN)
export const getDriverTrips = async (req, res) => {
    try {
        const { id } = req.params;
        
        // Check if user is Admin
        if (req.role !== "Superadmin" && req.role !== "Administrator" && req.role !== "Human Resource Development") {
            return res.status(403).json({msg: "Access denied"});
        }
        
        // Get all trips with status 'returned' for this driver
        const trips = await Pengajuan.findAll({
            where: {
                driver_id: id,
                status: 'returned'
            },
            attributes: ['uuid', 'destination', 'purpose', 'borrowed_at', 'returned_at', 'borrowed_at_plan', 'returned_at_plan', 'status', 'createdAt'],
            include: [{
                model: Users,
                as: 'user',
                attributes: ['uuid', 'name', 'nip', 'email']
            }, {
                model: Mobils,
                as: 'mobil',
                attributes: ['uuid', 'nama', 'merk', 'no_polisi']
            }],
            order: [['returned_at', 'DESC'], ['createdAt', 'DESC']]
        });
        
        res.status(200).json(trips);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN DRIVER BERDASARKAN ID (UNTUK PENGEMUDI MELIHAT DATA SENDIRI)
export const getDriverById = async (req, res) => {
    try {
        const driverId = req.params.id;
        
        // Check if user is requesting their own data or is admin
        const isOwnData = req.userId === driverId;
        const isAdmin = req.role === "Superadmin" || req.role === "Administrator" || 
                       req.role === "Human Resource Development" || req.role === "Cars Coordinator";
        const isDriver = req.role === "Driver";
        
        // Allow access if: (Driver accessing own data) OR (Admin accessing any driver data)
        if (!((isDriver && isOwnData) || isAdmin)) {
            return res.status(403).json({msg: "Access denied"});
        }
        
        const response = await Users.findOne({
            attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                        'alamat', 'status', 'url'],
            where: {
                uuid: driverId
            },
            include: [{
                model: Roles,
                as: 'Role',
                attributes: ['name'],
                where: {
                    name: 'Driver'
                }
            }]
        });
        
        if (!response) return res.status(404).json({ msg: "Driver tidak ditemukan" });
        
        // Transform response to include role name
        const driverData = {
            ...response.toJSON(),
            role: response.Role ? { name: response.Role.name } : null
        };
        
        res.status(200).json(driverData);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

export const getDriversForRequest = async (req, res) => {
    try {
        const response = await Users.findAll({
            attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                        'alamat', 'status', 'url'],
            // Removed status filter - show all drivers regardless of status
            // Only filter by role 'Driver'
            include: [{
                model: Roles,
                as: 'Role',
                attributes: ['name'],
                where: {
                    name: 'Driver'
                }
            }]
        });
        
        const transformedResponse = response.map(user => ({
            ...user.toJSON(),
            role: user.Role ? { name: user.Role.name } : null
        }));
        
        res.status(200).json(transformedResponse);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN EMPLOYEES UNTUK FORM PENGAJUAN (PENUMPANG)
export const getEmployeesForRequest = async (req, res) => {
    try {
        const response = await Users.findAll({
            attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                        'alamat', 'status', 'url'],
            where: {
                status: 'active'
            },
            include: [{
                model: Roles,
                as: 'Role',
                attributes: ['name'],
                where: {
                    name: 'Employee'
                }
            }]
        });
        
        // Transform response to include role name
        const transformedResponse = response.map(user => ({
            ...user.toJSON(),
            role: user.Role ? { name: user.Role.name } : null
        }));
        
        res.status(200).json(transformedResponse);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MENDAPATKAN USER BERDASARKAN ID (UUID)
export const getUserById = async (req, res) => {
    try {
        const response = await Users.findOne({
            attributes:['uuid', 'nip', 'name', 'email', 'no_hp',
                        'alamat', 'status', 'url'],
            where:{
                uuid: req.params.id
            },
            include: [
                {
                    model: Roles,
                    as: 'Role',
                    attributes: ['name']
                },
                {
                    model: Permissions,
                    as: 'userPermissions',
                    attributes: ['name'],
                    through: { attributes: [] }
                }
            ]
        });
        if (!response) return res.status(404).json({ msg: "User tidak ditemukan" });
        
        // Get user custom permissions
        const userPermissions = response.userPermissions ? response.userPermissions.map(p => p.name) : [];
        
        // Transform response to include role name and user permissions
        const userData = {
            ...response.toJSON(),
            role: response.Role ? { name: response.Role.name } : null,
            customPermissions: userPermissions
        };
        res.status(200).json(userData);
    } catch (error) {
        res.status(500).json({msg: error.message});
    }
}

// MEMBUAT USER BARU
export const createUser = async (req, res) => {
    console.log('👤 [Create User] ============================================');
    console.log('👤 [Create User] New user creation request received');
    const { nip, name, email, password, confirmPassword, no_hp, alamat, status, role } = req.body;
    console.log('👤 [Create User] Request body:', {
        nip: nip || 'MISSING',
        name: name || 'MISSING',
        email: email || 'MISSING',
        password: password ? '***' : 'MISSING',
        confirmPassword: confirmPassword ? '***' : 'MISSING',
        no_hp: no_hp || 'MISSING',
        alamat: alamat || 'MISSING',
        status: status || 'MISSING',
        role: role || 'MISSING'
    });
    
    if (password !== confirmPassword) return res.status(400).json({ msg: "Password dan Confirm Password tidak sesuai" });
    const hashPassword = await argon2.hash(password);
    try {
        // Find role by name
        const roleData = await Roles.findOne({ where: { name: role } });
        if (!roleData) return res.status(400).json({ msg: "Role tidak ditemukan" });

        // Generate verification token (hash dengan argon2)
        const randomToken = crypto.randomBytes(32).toString('hex');
        const hashedToken = await argon2.hash(randomToken);
        
        // Set expiry 24 jam dari sekarang
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);

        const newUser = await Users.create({
            nip: nip,
            name: name,
            email: email,
            password: hashPassword,
            no_hp: no_hp,
            alamat: alamat,
            status: status,
            roleId: roleData.uuid,
            email_verification_token: hashedToken,
            email_verification_token_expires_at: expiresAt
        });

        console.log('✅ [Create User] User saved to database:', newUser.uuid);
        console.log('✅ [Create User] Token saved:', !!newUser.email_verification_token);

        // Handle image upload if provided
        if (req.file) {
            const imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
            await Users.update({ url: imageUrl }, { where: { uuid: newUser.uuid } });
            console.log('✅ [Create User] Image uploaded');
        }

        // Send verification email - CRITICAL: Must be called
        console.log('📧 [Email Verification] ============================================');
        console.log('📧 [Email Verification] Starting email verification process...');
        console.log('📧 [Email Verification] User email:', email);
        console.log('📧 [Email Verification] User name:', name);
        console.log('📧 [Email Verification] User ID:', newUser.uuid);
        console.log('📧 [Email Verification] Token (first 10 chars):', randomToken.substring(0, 10) + '...');
        console.log('📧 [Email Verification] About to import emailService module...');
        
        try {
            console.log('📧 [Email Verification] Importing emailService module...');
            const emailServiceModule = await import('../services/emailService.js');
            console.log('✅ [Email Verification] Email service module loaded:', !!emailServiceModule);
            console.log('📧 [Email Verification] Checking sendEmailVerification function...');
            console.log('📧 [Email Verification] sendEmailVerification type:', typeof emailServiceModule.sendEmailVerification);
            
            if (!emailServiceModule.sendEmailVerification) {
                console.error('❌ [Email Verification] sendEmailVerification function not found!');
                throw new Error('sendEmailVerification function not found in emailService module');
            }
            
            console.log('✅ [Email Verification] sendEmailVerification function found, calling it...');
            console.log('📧 [Email Verification] Calling with params:', {
                email: email,
                name: name,
                userId: newUser.uuid,
                hasToken: !!randomToken
            });
            
            const emailResult = await emailServiceModule.sendEmailVerification(email, name, {
                userId: newUser.uuid,
                token: randomToken // Kirim token plain, bukan hash
            });
            
            console.log('📧 [Email Verification] Email function returned');
            console.log('📧 [Email Verification] Email result success:', emailResult?.success);
            console.log('📧 [Email Verification] Email result error:', emailResult?.error);
            console.log('📧 [Email Verification] Full email result:', JSON.stringify(emailResult, null, 2));
            
            if (emailResult && emailResult.success) {
                console.log('✅ [Email Verification] ✅✅✅ EMAIL SENT SUCCESSFULLY ✅✅✅');
                console.log('✅ [Email Verification] Email sent to:', email);
                console.log('✅ [Email Verification] Message ID:', emailResult?.data?.body?.messageId || 'N/A');
            } else {
                console.error('❌ [Email Verification] ❌❌❌ FAILED TO SEND EMAIL ❌❌❌');
                console.error('❌ [Email Verification] Error:', emailResult?.error || 'Unknown error');
                console.error('❌ [Email Verification] Full result:', emailResult);
            }
        } catch (emailError) {
            console.error('❌ [Email Verification] ❌❌❌ EXCEPTION IN EMAIL SENDING ❌❌❌');
            console.error('❌ [Email Verification] Error type:', emailError?.constructor?.name);
            console.error('❌ [Email Verification] Error message:', emailError?.message);
            console.error('❌ [Email Verification] Error stack:', emailError?.stack);
            // Jangan gagalkan create user jika email gagal
        }
        
        console.log('📧 [Email Verification] ============================================');

        console.log('✅ [Create User] User created successfully:', newUser.uuid);
        console.log('👤 [Create User] ============================================');
        res.status(201).json({ msg: "Register Berhasil" });
    } catch (error) {
        console.error('❌ [Create User] Error creating user:', error.message);
        console.error('❌ [Create User] Error name:', error.name);
        console.error('❌ [Create User] Error stack:', error.stack);
        
        // Handle Sequelize validation errors
        if (error.name === 'SequelizeValidationError') {
            const validationErrors = error.errors.map(err => ({
                field: err.path,
                message: err.message
            }));
            console.error('❌ [Create User] Validation errors:', JSON.stringify(validationErrors, null, 2));
            return res.status(400).json({ 
                msg: 'Validation error',
                errors: validationErrors 
            });
        }
        
        // Handle Sequelize unique constraint errors
        if (error.name === 'SequelizeUniqueConstraintError') {
            console.error('❌ [Create User] Unique constraint error:', error.errors);
            const field = error.errors[0]?.path || 'field';
            const message = field === 'email' ? 'Email sudah terdaftar' : `${field} sudah digunakan`;
            return res.status(400).json({ msg: message });
        }
        
        // Handle other errors
        console.log('👤 [Create User] ============================================');
        res.status(400).json({ msg: error.message || 'Validation error' });
    }
}

// MEMPERBARUI DATA USER
export const updateUser = async (req, res) => {
    try {

        const user = await Users.findOne({
            where:{
                uuid: req.params.id
            }
        });
        if (!user) {
            return res.status(404).json({ msg: "User tidak ditemukan" });
        }


        const { nip, name, email, password, confirmPassword, no_hp, alamat, status, role, url } = req.body;

        const updateData = {};

        if (nip !== undefined) updateData.nip = nip;
        if (name !== undefined) updateData.name = name;
        if (no_hp !== undefined) updateData.no_hp = no_hp;
        if (alamat !== undefined) updateData.alamat = alamat;
        if (status !== undefined) updateData.status = status;

        if (email !== undefined) {
            if (email !== user.email) {
                const existingUser = await Users.findOne({
                    where: { email: email }
                });
                if (existingUser) {
                    return res.status(400).json({ msg: "Email sudah digunakan oleh pengguna lain" });
                }
            }
            updateData.email = email;
        }

        if (password !== undefined && password !== "") {
            if (confirmPassword === undefined || password !== confirmPassword) {
                return res.status(400).json({ msg: "Password dan Confirm Password tidak sesuai" });
            }
            updateData.password = await argon2.hash(password);
        }

        if (role !== undefined) {
            const roleData = await Roles.findOne({ where: { name: role } });
            if (!roleData) {
                return res.status(400).json({ msg: "Role tidak ditemukan" });
            }
            updateData.roleId = roleData.uuid;
        }

        let imageUrl = user.url;
        if (req.file) {
            // Delete old image if exists
            if (user.url) {
                const oldImagePath = path.join('./uploads', path.basename(user.url));
                if (fs.existsSync(oldImagePath)) {
                    try {
                        fs.unlinkSync(oldImagePath);
                    } catch (err) {
                        // Continue without throwing error
                    }
                }
            }
            imageUrl = `${req.protocol}://${req.get('host')}/uploads/${req.file.filename}`;
        } else if (url === "") {
            // Handle photo deletion - clear the URL
            if (user.url) {
                const oldImagePath = path.join('./uploads', path.basename(user.url));
                if (fs.existsSync(oldImagePath)) {
                    try {
                        fs.unlinkSync(oldImagePath);
                    } catch (err) {
                        // Continue without throwing error
                    }
                }
            }
            imageUrl = "";
        }

        updateData.url = imageUrl;


        const result = await Users.update(updateData, {
            where:{
                uuid: req.params.id
            }
        });

        res.status(200).json({ msg: "User Berhasil Diperbarui", url: imageUrl });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}

// MENYIMPAN FCM TOKEN
export const saveFCMToken = async (req, res) => {
    try {
        const { fcm_token } = req.body;
        const userId = req.session.userId || req.userId;

        if (!userId) {
            return res.status(401).json({ msg: 'Unauthorized' });
        }

        if (!fcm_token) {
            return res.status(400).json({ msg: 'FCM token is required' });
        }

        await Users.update(
            { fcm_token: fcm_token },
            { where: { uuid: userId } }
        );

        res.status(200).json({ msg: 'FCM token saved successfully' });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// MENGHAPUS FCM TOKEN (saat logout)
export const removeFCMToken = async (req, res) => {
    try {
        const userId = req.session.userId || req.userId;

        if (!userId) {
            return res.status(401).json({ msg: 'Unauthorized' });
        }

        await Users.update(
            { fcm_token: null },
            { where: { uuid: userId } }
        );

        console.log(`🗑️ FCM token removed for user ${userId}`);
        res.status(200).json({ msg: 'FCM token removed successfully' });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
};

// MENGHAPUS DATA USER
export const deleteUser = async (req, res) => {
    const user = await Users.findOne({
        where:{
            uuid: req.params.id
        }
    });
    if (!user) return res.status(404).json({ msg: "User tidak ditemukan" });
    try {
        await Users.destroy({
            where:{
                uuid: req.params.id
            }
        });
        res.status(200).json({ msg: "User Berhasil Dihapus" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

// MENDAPATKAN JUMLAH TOTAL USER
export const getUserCount = async (req, res) => {
    try {
        const count = await Users.count();
        res.status(200).json({ count });
    } catch (error) {
        res.status(500).json({ msg: error.message });
    }
}
