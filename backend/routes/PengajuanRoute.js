import express from "express";
import {
    getPermintaan,
    getPermintaanById,
    createPermintaan,
    updatePermintaan,
    deletePermintaan,
    approvePermintaan,
    rejectPermintaan,
    getPendingCount,
    getTotalCount,
    getOTPNotifications,
    getHRDNotifications,
    verifyOTP,
    resendOTP,
    returnRequest,
    approveReturn,
    simpleDeleteNotifications,
    cleanupNotifications,
    verifyPengajuan
} from "../controller/Pengajuan.js";
import { verifyUser } from "../middleware/AuthUser.js";
import upload from "../middleware/upload.js";
import { uploadReturnFiles } from "../middleware/returnUpload.js";

const router = express.Router();

// Routes for /pengajuan
router.get('/pengajuan', verifyUser, getPermintaan);
router.get('/pengajuan/:id', verifyUser, getPermintaanById);
router.post('/pengajuan', verifyUser, createPermintaan);
router.patch('/pengajuan/:id', verifyUser, updatePermintaan);
router.put('/pengajuan/:id', verifyUser, updatePermintaan);
router.delete('/pengajuan/:id', verifyUser, deletePermintaan);
router.patch('/pengajuan/:id/approve', verifyUser, approvePermintaan);
router.patch('/pengajuan/:id/reject', verifyUser, rejectPermintaan);

// Routes for /permintaan (alias for pengajuan)
router.get('/permintaan', verifyUser, getPermintaan);
router.get('/permintaan/count/pending', verifyUser, getPendingCount);
router.get('/permintaan/count/total', verifyUser, getTotalCount);
router.get('/permintaan/otp-notifications', verifyUser, getOTPNotifications);
router.get('/permintaan/hrd-notifications', verifyUser, getHRDNotifications);
router.post('/permintaan', verifyUser, createPermintaan);
// Specific routes must come before general routes - ORDER IS CRITICAL!
router.patch('/permintaan/:id/approve-return', verifyUser, approveReturn);
router.post('/permintaan/simple-delete-notifications', verifyUser, simpleDeleteNotifications);
router.patch('/permintaan/:id/approve', verifyUser, approvePermintaan);
router.patch('/permintaan/:id/reject', verifyUser, rejectPermintaan);
router.post('/permintaan/:id/verify-otp', verifyUser, verifyOTP);
router.post('/permintaan/:id/resend-otp', verifyUser, resendOTP);
router.post('/permintaan/:id/return', verifyUser, uploadReturnFiles, returnRequest);
router.post('/permintaan/cleanup-notifications', verifyUser, cleanupNotifications);
// General routes come after specific routes
router.get('/permintaan/:id', verifyUser, (req, res, next) => {
    console.log('🛣️ [ROUTE] /permintaan/:id matched!', {
        id: req.params.id,
        url: req.url,
        originalUrl: req.originalUrl,
        path: req.path
    });
    getPermintaanById(req, res, next);
});
router.patch('/permintaan/:id', verifyUser, updatePermintaan);
router.put('/permintaan/:id', verifyUser, updatePermintaan);
router.delete('/permintaan/:id', verifyUser, deletePermintaan);

export default router;
