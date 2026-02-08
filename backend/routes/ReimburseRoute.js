import express from 'express';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { 
  submitReimburse, 
  getReimburseStats, 
  getReimburseYearStats,
  getAllReimburses, 
  getReimburseDetail, 
  approveReimburse, 
  rejectReimburse,
  getApprovedReimburses,
  getEmployeeReimburseStats,
  getEmployeeReimburses,
  getDriverReimburses,
  getTripReimburseTotal
} from '../controller/ReimburseController.js';
import { verifyUser } from '../middleware/AuthUser.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const router = express.Router();

// Configure multer for file uploads
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '../uploads/reimburse');
    cb(null, uploadPath);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    
    // Get extension from originalname, or determine from mimetype
    let extension = path.extname(file.originalname).toLowerCase();
    
    // If no extension found, determine from mimetype
    if (!extension || extension === '') {
      if (file.mimetype.startsWith('image/')) {
        // Determine image extension from mimetype
        if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/jpg') {
          extension = '.jpg';
        } else if (file.mimetype === 'image/png') {
          extension = '.png';
        } else if (file.mimetype === 'image/gif') {
          extension = '.gif';
        } else if (file.mimetype === 'image/webp') {
          extension = '.webp';
        } else {
          // Default to jpg for images
          extension = '.jpg';
        }
      } else {
        // Default extension if unknown
        extension = '';
      }
    }
    
    cb(null, 'reimburse-' + uniqueSuffix + extension);
  }
});

const fileFilter = (req, file, cb) => {
  // Allow only image files
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const upload = multer({
  storage: storage,
  fileFilter: fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024 // 5MB limit
  }
});

// Middleware to ensure amount is always treated as string
const ensureAmountAsString = (req, res, next) => {
  // Multer might convert FormData fields that look like numbers to actual numbers
  // We need to ensure amount is always a string to preserve the original value
  if (req.body && req.body.amount !== undefined) {
    const originalAmount = req.body.amount;
    const originalType = typeof req.body.amount;
    
    console.log('🔍 [ensureAmountAsString] Raw amount received:', originalAmount, '(type:', originalType, ')');
    
    // Convert to string if it's a number (this happens when "50.000" is parsed as 50)
    if (typeof req.body.amount === 'number') {
      console.log('⚠️ [ensureAmountAsString] Amount was parsed as number:', req.body.amount);
      console.log('⚠️ [ensureAmountAsString] This might indicate incorrect parsing. Original value cannot be recovered.');
      console.log('⚠️ [ensureAmountAsString] If input was "50.000", it was incorrectly parsed as', req.body.amount);
      
      // If it's a very small number (< 100), it's likely incorrectly parsed
      if (req.body.amount < 100) {
        console.log('❌ [ensureAmountAsString] Amount too small, likely incorrectly parsed');
        return res.status(400).json({
          success: false,
          message: 'Format amount tidak valid. Nilai terlalu kecil. Pastikan mengirim sebagai string tanpa titik (contoh: "50000" bukan "50.000").'
        });
      }
      
      // If number is suspiciously large (e.g., 5000000 for input "50.000"), warn
      if (req.body.amount >= 1000000) {
        console.log('⚠️ [ensureAmountAsString] Amount is very large:', req.body.amount);
        console.log('⚠️ [ensureAmountAsString] This might indicate incorrect parsing (e.g., "50.000" -> 5000000)');
      }
      
      // Convert back to string (but we've already lost precision if it was "50.000" -> 50)
      req.body.amount = String(req.body.amount);
    } else {
      // Already a string, ensure it's trimmed
      req.body.amount = String(req.body.amount).trim();
      console.log('✅ [ensureAmountAsString] Amount is string, trimmed:', req.body.amount);
      
      // Check if string contains dots (thousands separator)
      if (req.body.amount.includes('.')) {
        console.log('⚠️ [ensureAmountAsString] Amount string contains dots (thousands separator):', req.body.amount);
        console.log('⚠️ [ensureAmountAsString] This should be normalized in controller');
      }
    }
    console.log('✅ [ensureAmountAsString] Amount normalized in middleware:', req.body.amount, '(type:', typeof req.body.amount, ')');
  }
  next();
};

// Driver routes
router.post('/driver/reimburse', 
  verifyUser,
  (req, res, next) => {
    upload.fields([
      { name: 'receiptPhotos', maxCount: 5 },
      { name: 'fuelPhotos', maxCount: 5 }
    ])(req, res, (err) => {
      if (err) {
        console.error('Multer error:', err);
        return res.status(400).json({
          success: false,
          message: 'File upload error: ' + err.message
        });
      }
      next();
    });
  },
  ensureAmountAsString,
  submitReimburse
);

// Employee routes
router.post('/employee/reimburse', 
  verifyUser,
  (req, res, next) => {
    upload.fields([
      { name: 'receiptPhotos', maxCount: 5 },
      { name: 'fuelPhotos', maxCount: 5 }
    ])(req, res, (err) => {
      if (err) {
        console.error('Multer error:', err);
        return res.status(400).json({
          success: false,
          message: 'File upload error: ' + err.message
        });
      }
      next();
    });
  },
  ensureAmountAsString,
  submitReimburse
);

router.get('/driver/reimburses', 
  verifyUser,
  getDriverReimburses
);

router.get('/employee/reimburse-stats', 
  verifyUser,
  getEmployeeReimburseStats
);

router.get('/employee/reimburses', 
  verifyUser,
  getEmployeeReimburses
);

// Get total reimburse for a specific trip (for detail pages)
router.get('/trip/:tripId/reimburse-total', 
  verifyUser,
  getTripReimburseTotal
);

// Finance routes
router.get('/finance/reimburse-stats', 
  verifyUser,
  getReimburseStats
);

// Get reimburse statistics for year (for dashboard chart)
router.get('/reimburse/year-stats', 
  verifyUser,
  getReimburseYearStats
);

router.get('/finance/reimburses', 
  verifyUser,
  getAllReimburses
);

router.get('/finance/reimburses/approved', 
  verifyUser,
  getApprovedReimburses
);

router.get('/finance/reimburse/:id', 
  verifyUser,
  getReimburseDetail
);

router.put('/finance/reimburse/:id/approve', 
  verifyUser,
  async (req, res, next) => {
    try {
      console.log('🔵 ========== APPROVE ROUTE HIT ==========');
      console.log('🔵 Request method:', req.method);
      console.log('🔵 Request URL:', req.url);
      console.log('🔵 Request path:', req.path);
      console.log('🔵 Request params:', req.params);
      console.log('🔵 Request query:', req.query);
      console.log('🔵 Multer middleware - Request received');
      console.log('🔵 Multer middleware - Body before multer:', req.body);
      console.log('🔵 Multer middleware - Headers:', req.headers['content-type']);
      
    upload.fields([
      { name: 'transferProof', maxCount: 5 }
    ])(req, res, (err) => {
      if (err) {
          console.error('❌ Multer error:', err);
          console.error('❌ Multer error message:', err.message);
          console.error('❌ Multer error stack:', err.stack);
        return res.status(400).json({
          success: false,
          message: 'File upload error: ' + err.message
        });
      }
        console.log('🔵 Multer middleware - Body after multer:', req.body);
        console.log('🔵 Multer middleware - Files:', req.files ? Object.keys(req.files) : 'No files');
        if (req.files && req.files.transferProof) {
          console.log('🔵 Transfer proof files count:', Array.isArray(req.files.transferProof) ? req.files.transferProof.length : 1);
        }
        console.log('🔵 Multer middleware - Body keys:', Object.keys(req.body || {}));
        console.log('🔵 Multer middleware - approved_amount:', req.body?.approved_amount);
        console.log('🔵 Multer middleware - approved_amount type:', typeof req.body?.approved_amount);
        console.log('🔵 Multer middleware - partial_approval_reason:', req.body?.partial_approval_reason);
        console.log('🔵 Multer middleware - partial_approval_reason type:', typeof req.body?.partial_approval_reason);
        console.log('🔵 Multer middleware - Calling next() to approveReimburse');
      next();
    });
    } catch (routeErr) {
      console.error('❌ Error in approve route middleware:', routeErr);
      console.error('❌ Route error message:', routeErr.message);
      console.error('❌ Route error stack:', routeErr.stack);
      return res.status(500).json({
        success: false,
        message: 'Internal server error in route middleware: ' + routeErr.message
      });
    }
  },
  approveReimburse
);

router.put('/finance/reimburse/:id/reject', 
  verifyUser,
  rejectReimburse
);

export default router;
