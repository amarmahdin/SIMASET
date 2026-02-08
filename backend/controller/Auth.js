import Users from "../models/UserModel.js";
import Roles from "../models/RoleModel.js";
import Permissions from "../models/PermissionModel.js";
import UserPermissions from "../models/UserPermissionModel.js";
import argon2 from "argon2";
import db from "../config/Database.js";

export const Login = async(req, res) =>{
    const user = await Users.findOne({
        where:{
            email: req.body.email
        },
        include: [{
            model: Roles,
            as: 'Role',
            attributes: ['name']
        }]
    });
    if(!user) return res.status(404).json({msg: "User tidak ditemukan"});
    const match = await argon2.verify(user.password, req.body.password);
    if(!match) return res.status(400).json({msg: "Wrong Password"});
    req.session.userId = user.uuid;
    const uuid = user.uuid;
    const name = user.name;
    const email = user.email;
    const role = user.Role ? user.Role.name : null;
    const url = user.url;
    res.status(200).json({uuid, name, email, role, url});
}

export const Me = async(req, res) =>{
    if(!req.session.userId){
        return res.status(401).json({msg: "Mohon login ke akun Anda"});
    }
    const user = await Users.findOne({
        attributes:['uuid','name','email','url','nip','no_hp','alamat','status'],
        where:{
            uuid: req.session.userId
        },
        include: [
            {
                model: Roles,
                as: 'Role',
                attributes: ['name'],
                include: [{
                    model: Permissions,
                    as: 'permissions',
                    attributes: ['name'],
                    through: { attributes: [] }
                }]
            },
            {
                model: Permissions,
                as: 'userPermissions',
                attributes: ['name'],
                through: { attributes: [] }
            }
        ]
    });
    if(!user) return res.status(404).json({msg: "User tidak ditemukan"});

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
    // Use Set to remove duplicates
    const allPermissions = [...new Set([...rolePermissions, ...userPermissions])];


    const userData = {
        uuid: user.uuid,
        name: user.name,
        email: user.email,
        url: user.url,
        nip: user.nip,
        no_hp: user.no_hp,
        alamat: user.alamat,
        status: user.status,
        role: user.Role ? user.Role.name : null,
        Role: user.Role ? { name: user.Role.name } : null,
        permissions: allPermissions
    };
    res.status(200).json(userData);
}

export const Register = async (req, res) => {
    const { nip, name, email, password, confirmPassword, no_hp, alamat, status, role } = req.body;
    if (password !== confirmPassword) return res.status(400).json({ msg: "Password dan Confirm Password tidak sesuai" });
    const hashPassword = await argon2.hash(password);
    try {
        // Find role by name
        const roleData = await Roles.findOne({ where: { name: role } });
        if (!roleData) return res.status(400).json({ msg: "Role tidak ditemukan" });

        await Users.create({
            nip: nip,
            name: name,
            email: email,
            password: hashPassword,
            no_hp: no_hp,
            alamat: alamat,
            status: status,
            roleId: roleData.uuid
        });
        res.status(201).json({ msg: "Register Berhasil" });
    } catch (error) {
        res.status(400).json({ msg: error.message });
    }
}

export const Logout = (req, res) =>{
    req.session.destroy((err)=>{
        if(err) return res.status(400).json({msg: "Tidak dapat logout"});
        res.status(200).json({msg: "Anda telah logout"});
    });
}

// VERIFY EMAIL
export const verifyEmail = async (req, res) => {
    const { userId, token } = req.params;
    
    try {
        // Find user by UUID
        const user = await Users.findOne({
            where: { uuid: userId }
        });

        if (!user) {
            return res.status(404).json({ msg: "User tidak ditemukan" });
        }

        // Check if email already verified
        if (user.email_verified_at) {
            return res.status(400).json({ msg: "Email sudah diverifikasi sebelumnya" });
        }

        // Check if token exists
        if (!user.email_verification_token) {
            return res.status(400).json({ msg: "Token verifikasi tidak ditemukan" });
        }

        // Check if token expired
        if (user.email_verification_token_expires_at) {
            const now = new Date();
            const expiresAt = new Date(user.email_verification_token_expires_at);
            if (now > expiresAt) {
                return res.status(400).json({ msg: "Token verifikasi sudah kadaluarsa. Silakan minta token baru." });
            }
        }

        // Verify token dengan argon2
        try {
            const isValid = await argon2.verify(user.email_verification_token, token);
            if (!isValid) {
                return res.status(400).json({ msg: "Token verifikasi tidak valid" });
            }
        } catch (verifyError) {
            return res.status(400).json({ msg: "Token verifikasi tidak valid" });
        }

        // Update email_verified_at
        const verifiedDate = new Date();
        await Users.update(
            {
                email_verified_at: verifiedDate,
                email_verification_token: null, // Clear token setelah digunakan
                email_verification_token_expires_at: null
            },
            {
                where: { uuid: userId }
            }
        );

        // Redirect langsung ke halaman login (frontend)
        const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
        res.redirect(`${frontendUrl}/login?verified=true`);
    } catch (error) {
        console.error('Error verifying email:', error);
        res.status(500).json({ msg: "Terjadi kesalahan saat memverifikasi email" });
    }
}