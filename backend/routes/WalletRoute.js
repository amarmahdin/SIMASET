import express from 'express';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { dirname } from 'path';
import { verifyUser } from '../middleware/AuthUser.js';
import {
  getMyWallet,
  getFinanceWalletOverview,
  updateWalletSettings,
  adjustWalletBalance,
  getAdvanceRequests,
  getAdvanceDetail,
  createAdvanceRequest,
  approveAdvanceRequest,
  rejectAdvanceRequest,
  resubmitAdvanceRequest,
  getMyAdvanceRequests,
  transferDana,
  getTransactionDetail,
  getAllWalletTransactions,
  createGeneralExpense,
  getMyGeneralExpenses,
  getFinanceGeneralExpenses,
  getGeneralExpenseDetail
} from '../controller/EmployeeWalletController.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// Configure multer for wallet transfer proof uploads
const walletStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadPath = path.join(__dirname, '../uploads/wallet');
    // Ensure directory exists
    if (!fs.existsSync(uploadPath)) {
      fs.mkdirSync(uploadPath, { recursive: true });
    }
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
    
    cb(null, 'transfer-' + uniqueSuffix + extension);
  }
});

const walletFileFilter = (req, file, cb) => {
  if (file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed'), false);
  }
};

const walletUpload = multer({
  storage: walletStorage,
  fileFilter: walletFileFilter,
  limits: {
    fileSize: 2 * 1024 * 1024
  }
});

const router = express.Router();

// Employee endpoints
router.get('/wallet', verifyUser, getMyWallet);
router.get('/wallet/transaction/:id', verifyUser, getTransactionDetail);
router.get('/wallet/expenses', verifyUser, getMyGeneralExpenses);
router.get('/wallet/expense/:uuid', verifyUser, getGeneralExpenseDetail);
router.post('/wallet/expense',
  verifyUser,
  walletUpload.fields([
    { name: 'attachments', maxCount: 5 },
    { name: 'notaFiles', maxCount: 3 }
  ]),
  createGeneralExpense
);
router.get('/advances', verifyUser, getMyAdvanceRequests);
router.post('/advance', verifyUser, createAdvanceRequest);
router.put('/advance/:uuid/resubmit', verifyUser, resubmitAdvanceRequest);

// Finance endpoints
router.get('/finance/wallets', verifyUser, getFinanceWalletOverview);
router.get('/finance/wallet/transactions', verifyUser, getAllWalletTransactions);
router.get('/finance/wallet/expenses', verifyUser, getFinanceGeneralExpenses);
router.put('/finance/wallet/settings', verifyUser, updateWalletSettings);
router.post('/finance/wallet/adjust', verifyUser, adjustWalletBalance);
router.post('/finance/wallet/transfer', 
  verifyUser,
  walletUpload.fields([{ name: 'transferProof', maxCount: 5 }]),
  transferDana
);
router.get('/finance/advances', verifyUser, getAdvanceRequests);
router.get('/finance/advance/:uuid', verifyUser, getAdvanceDetail);
router.put('/finance/advance/:uuid/approve', 
  verifyUser,
  walletUpload.fields([{ name: 'transferProof', maxCount: 5 }]),
  approveAdvanceRequest
);
router.put('/finance/advance/:uuid/reject', verifyUser, rejectAdvanceRequest);

export default router;
