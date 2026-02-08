import express from "express";
import { 
  getDriverStatus, 
  updateDriverStatus, 
  getAvailableDrivers, 
  getAllDriverStatuses,
  initializeDriverStatus,
  getDriverStats,
  getDriverHistory,
  getAllDriverTrips
} from "../controller/DriverStatus.js";
import { verifyUser } from "../middleware/AuthUser.js";
import { checkPermission } from "../middleware/AuthUser.js";

const router = express.Router();

// Get driver status by user ID
router.get('/driver/status/:userId', verifyUser, checkPermission('view drivers'), getDriverStatus);

// Update driver status
router.put('/driver/status/:userId', verifyUser, checkPermission('edit user'), updateDriverStatus);

// Get all available drivers
router.get('/drivers/available', verifyUser, checkPermission('view drivers'), getAvailableDrivers);

// Get all driver statuses (for admin/coordinator)
router.get('/drivers/statuses', verifyUser, checkPermission('view drivers'), getAllDriverStatuses);

// Initialize driver status for new driver
router.post('/driver/status/initialize/:userId', verifyUser, checkPermission('create user'), initializeDriverStatus);

// Get driver statistics (status, trips, reimburse, etc.)
router.get('/driver/stats/:userId', verifyUser, checkPermission('view drivers'), getDriverStats);

// Get driver history (completed trips)
router.get('/driver/history/:userId', verifyUser, checkPermission('view drivers'), getDriverHistory);

// Get all driver trips for admin view (including returned trips)
router.get('/driver/trips/:userId', verifyUser, checkPermission('view drivers'), getAllDriverTrips);

export default router;
