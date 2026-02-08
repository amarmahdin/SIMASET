import express from "express";
import {
    getLetterheadSettings,
    updateLetterheadSettings
} from "../controller/LetterheadSettings.js";
import { verifyUser } from "../middleware/AuthUser.js";
import { checkPermission } from "../middleware/AuthUser.js";

const router = express.Router();

// Get letterhead settings (any authenticated user can view)
router.get('/letterhead-settings', verifyUser, getLetterheadSettings);

// Update letterhead settings (only Admin can update: Superadmin, HRD, Administrator)
router.put('/letterhead-settings', verifyUser, checkPermission('edit letterhead settings'), updateLetterheadSettings);

export default router;
