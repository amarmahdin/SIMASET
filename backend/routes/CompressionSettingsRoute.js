import express from "express";
import {
    getCompressionSettings,
    updateCompressionSettings
} from "../controller/CompressionSettings.js";
import { verifyUser, adminOnly } from "../middleware/AuthUser.js";

const router = express.Router();

// Get compression settings (any authenticated user can view)
router.get('/compression-settings', verifyUser, getCompressionSettings);

// Update compression settings (only Admin can update)
router.put('/compression-settings', verifyUser, adminOnly, updateCompressionSettings);

export default router;

