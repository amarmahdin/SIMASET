import express from "express";
import {
    getUserPermissions,
    updateUserPermissions
} from "../controller/UserPermissions.js"
import { verifyUser, adminOnly } from "../middleware/AuthUser.js";

const router = express.Router();

// Hanya Superadmin dan Administrator yang bisa manage user permissions
router.get('/users/:id/permissions', verifyUser, adminOnly, getUserPermissions)
router.put('/users/:id/permissions', verifyUser, adminOnly, updateUserPermissions)

export default router;

