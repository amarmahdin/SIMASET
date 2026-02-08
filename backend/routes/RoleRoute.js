import express from "express";
import {
    getRoles,
    getRoleById,
    createRole,
    updateRole,
    deleteRole,
    getRolePermissions,
    updateRolePermissions

} from "../controller/Role.js"
import { verifyUser, adminOnly } from "../middleware/AuthUser.js";

const router = express.Router();

router.get('/roles', verifyUser, getRoles)
router.get('/roles/:id', verifyUser, getRoleById)
router.post('/roles', verifyUser, adminOnly, createRole)
router.patch('/roles/:id', verifyUser, adminOnly, updateRole)
router.delete('/roles/:id', verifyUser, adminOnly, deleteRole)
router.get('/roles/:id/permissions', verifyUser, adminOnly, getRolePermissions)
router.put('/roles/:id/permissions', verifyUser, adminOnly, updateRolePermissions)

export default router;
