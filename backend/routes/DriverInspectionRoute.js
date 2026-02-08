import express from 'express';
import { 
  submitInspection, 
  getInspectionData, 
  uploadInspectionFiles,
  getPendingInspections,
  approveInspection,
  rejectInspection,
  getAllInspections,
  getDriverInspectionsHistory
} from '../controller/DriverInspection.js';
import { verifyUser } from '../middleware/AuthUser.js';

const router = express.Router();

// Submit driver inspection
router.post('/inspection', verifyUser, uploadInspectionFiles, submitInspection);

// Get inspection data for a trip
router.get('/inspection/:tripId', verifyUser, getInspectionData);

// Driver inspection history
router.get('/inspections/history', verifyUser, getDriverInspectionsHistory);

// Coordinator routes for inspection review
router.get('/coordinator/inspections/pending', verifyUser, getPendingInspections);
router.get('/coordinator/inspections/all', verifyUser, getAllInspections);
router.post('/coordinator/inspection/:tripId/approve', verifyUser, approveInspection);
router.post('/coordinator/inspection/:tripId/reject', verifyUser, rejectInspection);

export default router;
