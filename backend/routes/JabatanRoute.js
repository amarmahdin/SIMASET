import express from "express";
import {
    getJabatan,
    getJabatanById,
    createJabatan,
    updateJabatan,
    deleteJabatan

} from "../controller/Jabatan.js"
import { verifyUser, adminOnly } from "../middleware/AuthUser.js";

const router = express.Router();

router.get('/jabatan', verifyUser, getJabatan)
router.get('/jabatan/:id', verifyUser, getJabatanById)
router.post('/jabatan', verifyUser, adminOnly, createJabatan)
router.patch('/jabatan/:id', verifyUser, adminOnly, updateJabatan)
router.delete('/jabatan/:id', verifyUser, adminOnly, deleteJabatan)

export default router;
