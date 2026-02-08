import express from "express";
import {
    getUsers,
    getDrivers,
    getDriverById,
    getDriverTrips,
    getDriversForRequest,
    getEmployeesForRequest,
    getUserById,
    createUser,
    updateUser,
    deleteUser,
    getUserCount,
    saveFCMToken,
    removeFCMToken

} from "../controller/Users.js"
import { verifyUser, adminOnly, checkPermission } from "../middleware/AuthUser.js";
import upload from '../middleware/upload.js';

const router = express.Router();

router.get('/users', verifyUser, getUsers)
router.get('/users/drivers', verifyUser, checkPermission('view drivers'), getDrivers)
router.get('/users/drivers/for-request', verifyUser, getDriversForRequest)
router.get('/users/employees/for-request', verifyUser, getEmployeesForRequest)
router.get('/users/drivers/:id/trips', verifyUser, checkPermission('view drivers'), getDriverTrips)
router.get('/users/drivers/:id', verifyUser, checkPermission('view drivers'), getDriverById)
router.get('/users/count', verifyUser, getUserCount)
router.get('/users/:id', verifyUser, getUserById)
router.post('/users', (req, res, next) => {
    console.log('🚀 [Route] POST /users - BEFORE verifyUser');
    console.log('🚀 [Route] URL:', req.url);
    console.log('🚀 [Route] Method:', req.method);
    next();
}, verifyUser, (req, res, next) => {
    console.log('🚀 [Route] POST /users - AFTER verifyUser, BEFORE adminOnly');
    next();
}, adminOnly, (req, res, next) => {
    console.log('🚀 [Route] POST /users - AFTER adminOnly, BEFORE upload');
    next();
}, upload.single('image'), (req, res, next) => {
    console.log('🚀 [Route] POST /users endpoint hit');
    console.log('🚀 [Route] Request body:', {
        email: req.body.email,
        name: req.body.name,
        role: req.body.role
    });
    console.log('🚀 [Route] File uploaded:', !!req.file);
    next();
}, createUser)
router.patch('/users/:id', verifyUser, adminOnly, upload.single('image'), (req, res, next) => {
    console.log('=== UPDATE USER ROUTE HIT ===');
    console.log('Params ID:', req.params.id);
    console.log('User ID from session:', req.session.userId);
    console.log('User Role:', req.userRole);
    next();
}, updateUser)
router.delete('/users/:id', verifyUser, adminOnly, deleteUser)
// Save FCM token (untuk push notifications saat app closed)
router.post('/users/fcm-token', verifyUser, saveFCMToken)
// Remove FCM token (saat logout)
router.delete('/users/fcm-token', verifyUser, removeFCMToken)

export default router;
