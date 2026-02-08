import express from "express";
import {
    getMobils,
    getMobilById,
    createMobil,
    updateMobil,
    deleteMobil,
    getMobilCount,
    getAvailableMobils

} from "../controller/Mobils.js"
import { verifyUser, adminOnly, checkPermission } from "../middleware/AuthUser.js";
import upload from "../middleware/upload.js";

const router = express.Router();

router.get('/mobils', verifyUser, getMobils)
router.get('/mobils/available', verifyUser, getAvailableMobils)
router.get('/mobils/count', verifyUser, getMobilCount)
router.get('/mobils/:id', verifyUser, getMobilById)
router.post('/mobils', verifyUser, adminOnly, upload.single('image'), createMobil)
router.patch('/mobils/:id', verifyUser, adminOnly, upload.single('image'), updateMobil)
router.delete('/mobils/:id', verifyUser, adminOnly, deleteMobil)

export default router;
