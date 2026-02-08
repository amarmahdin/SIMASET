import { Sequelize, Op, QueryTypes } from 'sequelize';
import {
  Users,
  EmployeeWallet,
  EmployeeWalletTransaction,
  AdvanceRequest,
  AdvanceRequestLog,
  WalletGeneralExpense,
  Roles
} from '../models/associations.js';
import Notifications from '../models/NotificationModel.js';
import Messages from '../models/MessageModel.js';
import * as fcmService from '../services/fcmService.js';
import * as emailService from '../services/emailService.js';
// Users sudah di-import dari associations.js di line 3

// Helper to get user info (for transferDana)
const getUserInfo = async (userId, transaction = null) => {
  return await Users.findOne({
    where: { uuid: userId },
    attributes: ['uuid', 'name', 'email', 'nip'],
    transaction
  });
};

const createOrGetWallet = async (userId, transaction = null) => {
  let wallet = await EmployeeWallet.findOne({
    where: { user_id: userId },
    transaction
  });

  if (!wallet) {
    wallet = await EmployeeWallet.create({
      user_id: userId,
      balance: 0,
      allow_overdraft: false,
      overdraft_limit: 0
    }, { transaction });
  }

  return wallet;
};

const recordWalletTransaction = async ({
  wallet,
  type,
  amount,
  balanceAfter,
  description,
  referenceType,
  referenceId,
  metadata,
  actorId,
  transaction
}) => {
  return EmployeeWalletTransaction.create({
    wallet_id: wallet.id,
    transaction_type: type,
    amount,
    balance_after: balanceAfter,
    description,
    reference_type: referenceType,
    reference_id: referenceId,
    metadata,
    created_by: actorId
  }, { transaction });
};

const sanitizeAmountInput = (value) => {
  if (typeof value === 'number') return value;
  if (typeof value === 'string') {
    const normalized = value
      .replace(/[^\d,-]/g, '')
      .replace(/\./g, '')
      .replace(',', '.');
    const parsed = Number(normalized);
    return Number.isNaN(parsed) ? NaN : parsed;
  }
  return NaN;
};

// Helper to get consistent base URL for file serving
// Always use localhost:5000 for file URLs so they're accessible from web
const getFileBaseUrl = (req) => {
  const host = req.get('host') || 'localhost:5000';
  // If request comes from mobile emulator (10.0.2.2), use localhost instead
  if (host.includes('10.0.2.2') || host.includes('127.0.0.1')) {
    return `${req.protocol}://localhost:5000`;
  }
  // Otherwise use the host from request, but ensure it's accessible
  return `${req.protocol}://${host}`;
};

const serializeWalletFiles = (files = [], req) => {
  const baseUrl = getFileBaseUrl(req);
  return files.map((file) => ({
    filename: file.filename,
    originalname: file.originalname,
    mimetype: file.mimetype,
    size: file.size,
    url: `${baseUrl}/uploads/wallet/${file.filename}`
  }));
};

export const getMyWallet = async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const wallet = await createOrGetWallet(userId);
    const transactions = await EmployeeWalletTransaction.findAll({
      where: { 
        wallet_id: wallet.id,
        // Exclude reimburse transactions - mereka sudah ada di riwayat reimburse
        reference_type: { [Op.ne]: 'reimburse' }
      },
      include: [
        {
          model: WalletGeneralExpense,
          as: 'generalExpense',
          required: false,
          attributes: ['uuid', 'source_type', 'category', 'description', 'amount']
        }
      ],
      order: [['created_at', 'DESC']],
      limit: 50
    });

    // Get advance status for advance_release transactions
    const advanceUuids = transactions
      .filter(t => t.reference_type === 'advance' && t.reference_id)
      .map(t => t.reference_id);

    const advanceMap = {};
    if (advanceUuids.length > 0) {
      const advances = await AdvanceRequest.findAll({
        where: { uuid: { [Op.in]: advanceUuids } },
        attributes: ['uuid', 'status']
      });
      advances.forEach(adv => {
        advanceMap[adv.uuid] = adv.status;
      });
    }

    // Add status to transactions and parse metadata
    const transactionsWithStatus = transactions.map(transaction => {
      const transactionData = transaction.toJSON();
      if (transaction.reference_type === 'advance' && transaction.reference_id) {
        transactionData.status = advanceMap[transaction.reference_id] || null;
      }
      
      // Parse metadata if it's a string
      if (transactionData.metadata && typeof transactionData.metadata === 'string') {
        try {
          transactionData.metadata = JSON.parse(transactionData.metadata);
        } catch (e) {
          console.warn('Failed to parse metadata JSON in getMyWallet:', e);
          transactionData.metadata = {};
        }
      }
      
      // For general_expense transactions, ensure sourceType is available from WalletGeneralExpense or metadata
      if (transaction.reference_type === 'general_expense' && transaction.generalExpense) {
        const expense = transaction.generalExpense;
        if (!transactionData.metadata) {
          transactionData.metadata = {};
        }
        // Override or set sourceType from WalletGeneralExpense if not in metadata
        if (!transactionData.metadata.sourceType && expense.source_type) {
          transactionData.metadata.sourceType = expense.source_type;
        }
        // Also include category and description from WalletGeneralExpense if not in metadata
        if (!transactionData.metadata.category && expense.category) {
          transactionData.metadata.category = expense.category;
        }
        if (!transactionData.metadata.description && expense.description) {
          transactionData.metadata.description = expense.description;
        }
      }
      
      return transactionData;
    });
    
    // For transactions with advance_settlement or general_expense with advance sourceType,
    // if advance_balance is missing, calculate it from current advance balance
    // This is a fallback for old transactions that don't have advance_balance in metadata
    const transactionsWithAdvanceBalance = await Promise.all(transactionsWithStatus.map(async (transaction) => {
      const needsAdvanceBalance = 
        (transaction.transaction_type === 'advance_settlement' || 
         (transaction.reference_type === 'general_expense' && transaction.metadata?.sourceType === 'advance')) &&
        (!transaction.metadata?.advance_balance || transaction.metadata.advance_balance === 0);
      
      if (needsAdvanceBalance) {
        // Calculate current advance balance for this user
        const userApprovedAdvances = await AdvanceRequest.findAll({
          where: {
            user_id: userId,
            status: 'approved'
          },
          attributes: ['uuid', 'approved_amount', 'remaining_amount']
        });
        
        let currentAdvanceBalance = 0;
        userApprovedAdvances.forEach(adv => {
          const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
          currentAdvanceBalance += remaining;
        });
        
        // For old transactions, we can't know the exact balance at that time
        // So we'll use current balance as approximation
        if (!transaction.metadata) {
          transaction.metadata = {};
        }
        // Only set if we have a valid calculation and it's missing or 0
        if (currentAdvanceBalance >= 0 && (!transaction.metadata.advance_balance || transaction.metadata.advance_balance === 0)) {
          transaction.metadata.advance_balance = currentAdvanceBalance;
        }
      }
      
      return transaction;
    }));

    // Calculate advance balance from approved advances
    const approvedAdvances = await AdvanceRequest.findAll({
      where: {
        user_id: userId,
        status: 'approved'
      },
      attributes: ['uuid', 'approved_amount', 'remaining_amount']
    });

    // Calculate total advance balance
    // If remaining_amount exists, use it; otherwise use approved_amount
    let advanceBalance = 0;
    approvedAdvances.forEach(adv => {
      const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
      advanceBalance += remaining;
    });

    res.json({
      success: true,
      data: {
        balance: Number(wallet.balance),
        advanceBalance: advanceBalance, // Saldo advance terpisah
        allowOverdraft: wallet.allow_overdraft,
        overdraftLimit: Number(wallet.overdraft_limit),
        transactions: transactionsWithAdvanceBalance
      }
    });
  } catch (error) {
    console.error('getMyWallet error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createGeneralExpense = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const userId = req.userId;
    if (!userId) {
      throw new Error('Unauthorized');
    }

    const { amount, sourceType, category, description } = req.body;
    const numericAmount = sanitizeAmountInput(amount);

    if (!numericAmount || Number.isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Jumlah pengeluaran tidak valid');
    }

    if (!sourceType || !['company_wallet', 'advance'].includes(sourceType)) {
      throw new Error('Sumber dana tidak valid');
    }

    const generalAttachmentFiles = serializeWalletFiles(req.files?.attachments || [], req);
    const notaAttachmentFiles = serializeWalletFiles(req.files?.notaFiles || [], req);

    const wallet = await createOrGetWallet(userId, t);
    let walletBalance = parseFloat(wallet.balance);
    let transactionType;
    let transactionDescription;
    let totalAdvanceBalanceAfter = 0; // Initialize variable

    if (sourceType === 'company_wallet') {
      // Validasi saldo kas perusahaan
      if (!wallet.allow_overdraft && walletBalance < numericAmount) {
        throw new Error('Saldo kas perusahaan tidak mencukupi');
      }

      // Kurangi saldo kas perusahaan
      walletBalance -= numericAmount;
      await wallet.update({ balance: walletBalance }, { transaction: t });

      transactionType = 'spend';
      transactionDescription = description || `Pengeluaran saldo kas${category ? ` (${category})` : ''}`;
    } else if (sourceType === 'advance') {
      // Validasi saldo advance
      const approvedAdvances = await AdvanceRequest.findAll({
        where: {
          user_id: userId,
          status: 'approved'
        },
        transaction: t,
        lock: t.LOCK.UPDATE
      });

      let totalAdvanceBalance = 0;
      approvedAdvances.forEach(adv => {
        const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
        totalAdvanceBalance += remaining;
      });

      if (totalAdvanceBalance < numericAmount) {
        throw new Error('Saldo advance tidak mencukupi');
      }

      // Kurangi dari advance (gunakan remaining_amount)
      let remainingToDeduct = numericAmount;
      for (const advance of approvedAdvances) {
        if (remainingToDeduct <= 0) break;
        
        const currentRemaining = advance.remaining_amount !== null 
          ? Number(advance.remaining_amount) 
          : Number(advance.approved_amount);
        
        if (currentRemaining > 0) {
          const deductAmount = Math.min(remainingToDeduct, currentRemaining);
          const newRemaining = currentRemaining - deductAmount;
          await advance.update({ remaining_amount: newRemaining }, { transaction: t });
          remainingToDeduct -= deductAmount;
        }
      }
      
      // Recalculate total advance balance after deduction
      // Reload advances to get updated remaining_amount
      const allApprovedAdvancesAfter = await AdvanceRequest.findAll({
        where: {
          user_id: userId,
          status: 'approved'
        },
        transaction: t
      });
      
      let totalAdvanceBalanceAfter = 0;
      allApprovedAdvancesAfter.forEach(adv => {
        // Reload to get fresh remaining_amount
        const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
        totalAdvanceBalanceAfter += remaining;
      });

      transactionType = 'advance_settlement';
      transactionDescription = description || `Pengeluaran advance${category ? ` (${category})` : ''}`;
    }

    const metadata = {
      category: category || null,
      description: description || null,
      source: 'general_expense',
      sourceType: sourceType,
      attachments: {
        general: generalAttachmentFiles.length,
        nota: notaAttachmentFiles.length
      }
    };
    
    // Add advance_balance to metadata if sourceType is advance
    if (sourceType === 'advance') {
      metadata.advance_balance = totalAdvanceBalanceAfter;
    }

    // Untuk advance, balanceAfter tetap menggunakan wallet balance (tidak mengubah wallet balance)
    const balanceAfter = sourceType === 'advance' ? walletBalance : walletBalance;
    
    const transactionEntry = await recordWalletTransaction({
      wallet,
      type: transactionType,
      amount: numericAmount * -1,
      balanceAfter: balanceAfter,
      description: transactionDescription,
      referenceType: 'general_expense',
      referenceId: null,
      metadata,
      actorId: userId,
      transaction: t
    });

    const expense = await WalletGeneralExpense.create({
      user_id: userId,
      source_type: sourceType,
      advance_id: null, // Tidak perlu track advance tertentu lagi
      amount: numericAmount,
      category: category || null,
      description: description || null,
      attachments: {
        general: generalAttachmentFiles,
        nota: notaAttachmentFiles
      },
      metadata,
      transaction_id: transactionEntry.id
    }, { transaction: t });

    await transactionEntry.update({ reference_id: expense.uuid }, { transaction: t });

    await t.commit();
    
    // Emit wallet-updated event untuk refresh wallet balance di dashboard (jika sourceType adalah company_wallet)
    if (sourceType === 'company_wallet') {
      const io = req.app.get('io');
      if (io) {
        io.to(`user-${userId}`).emit('wallet-updated', {
          totalWalletBalance: walletBalance
        });
        // Also emit to role-based room
        const user = await Users.findOne({
          where: { uuid: userId },
          include: [{ model: Roles, as: 'Role', attributes: ['name'] }]
        });
        const userRole = user?.Role?.name || 'Employee';
        if (userRole) {
          io.to(userRole).emit('wallet-updated', {
            totalWalletBalance: walletBalance
          });
        }
        console.log(`[createGeneralExpense] 📡 Emitted wallet-updated event with balance: ${walletBalance}`);
      }
    }

    // Emit advance-updated event untuk refresh advance balance di dashboard (jika sourceType adalah advance)
    if (sourceType === 'advance') {
      const io = req.app.get('io');
      if (io) {
        io.to(`user-${userId}`).emit('advance-updated', {
          expense_id: expense.uuid,
          total_advance_balance: totalAdvanceBalanceAfter
        });
        // Also emit to role-based room
        const user = await Users.findOne({
          where: { uuid: userId },
          include: [{ model: Roles, as: 'Role', attributes: ['name'] }]
        });
        const userRole = user?.Role?.name || 'Employee';
        if (userRole) {
          io.to(userRole).emit('advance-updated', {
            expense_id: expense.uuid,
            total_advance_balance: totalAdvanceBalanceAfter
          });
        }
        console.log(`[createGeneralExpense] 📡 Emitted advance-updated event with total balance: ${totalAdvanceBalanceAfter}`);
      }
    }

    res.json({
      success: true,
      data: expense
    });
  } catch (error) {
    await t.rollback();
    console.error('createGeneralExpense error:', error);
    res.status(400).json({ success: false, message: error.message });
  }
};

export const getMyGeneralExpenses = async (req, res) => {
  try {
    const userId = req.userId;
    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const expenses = await WalletGeneralExpense.findAll({
      where: { user_id: userId },
      order: [['created_at', 'DESC']],
      include: [
        {
          model: AdvanceRequest,
          as: 'advance',
          attributes: ['uuid', 'title', 'status']
        },
        {
          model: EmployeeWalletTransaction,
          as: 'transaction',
          attributes: ['id', 'transaction_type', 'amount', 'balance_after', 'created_at']
        }
      ]
    });

    res.json({
      success: true,
      data: expenses
    });
  } catch (error) {
    console.error('getMyGeneralExpenses error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getFinanceGeneralExpenses = async (req, res) => {
  try {
    // Allow Finance, HRD, Superadmin, and Administrator
    if (req.role !== 'Finance' && req.role !== 'Human Resource Development' && req.role !== 'Superadmin' && req.role !== 'Administrator') {
      return res.status(403).json({ success: false, message: 'Akses ditolak. Hanya Finance, HRD, Superadmin, dan Administrator yang dapat mengakses' });
    }

    const expenses = await WalletGeneralExpense.findAll({
      order: [['created_at', 'DESC']],
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['uuid', 'name', 'email', 'nip']
        },
        {
          model: AdvanceRequest,
          as: 'advance',
          attributes: ['uuid', 'title', 'status']
        },
        {
          model: EmployeeWalletTransaction,
          as: 'transaction',
          attributes: ['id', 'transaction_type', 'amount', 'balance_after', 'created_at']
        }
      ]
    });

    res.json({
      success: true,
      data: expenses
    });
  } catch (error) {
    console.error('getFinanceGeneralExpenses error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getGeneralExpenseDetail = async (req, res) => {
  try {
    const { uuid } = req.params;
    const userId = req.userId;
    const userRole = req.role;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    const expense = await WalletGeneralExpense.findOne({
      where: { uuid },
      include: [
        {
          model: Users,
          as: 'user',
          attributes: ['uuid', 'name', 'email', 'nip'],
          include: [{
            model: Roles,
            as: 'Role',
            attributes: ['name']
          }]
        },
        {
          model: AdvanceRequest,
          as: 'advance',
          attributes: ['uuid', 'title', 'status', 'approved_amount', 'remaining_amount']
        },
        {
          model: EmployeeWalletTransaction,
          as: 'transaction',
          attributes: ['id', 'transaction_type', 'amount', 'balance_after', 'metadata', 'created_at']
        }
      ]
    });

    if (!expense) {
      return res.status(404).json({ success: false, message: 'Pengeluaran saldo tidak ditemukan' });
    }

    // Only finance, HRD, admin (Superadmin/Administrator), or owner can view the detail
    if (userRole !== 'Finance' && userRole !== 'Human Resource Development' && userRole !== 'Superadmin' && userRole !== 'Administrator' && expense.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    const parseJsonField = (value, defaultValue) => {
      if (!value) return defaultValue;
      if (typeof value === 'string') {
        try {
          const parsed = JSON.parse(value);
          return parsed ?? defaultValue;
        } catch (error) {
          console.warn('Failed to parse JSON field in getGeneralExpenseDetail:', error);
          return defaultValue;
        }
      }
      return value;
    };

    const normalizeFileArray = (value) => {
      const parsed = parseJsonField(value, []);
      if (Array.isArray(parsed)) {
        return parsed;
      }
      return [];
    };

    const normalizeAttachmentGroups = (value) => {
      const parsed = parseJsonField(value, {});
      return {
        general: Array.isArray(parsed.general) ? parsed.general : [],
        nota: Array.isArray(parsed.nota) ? parsed.nota : []
      };
    };

    const expenseData = expense.toJSON();
    expenseData.attachments = normalizeAttachmentGroups(expenseData.attachments);
    expenseData.nota_files = normalizeFileArray(expenseData.nota_files);
    expenseData.metadata = parseJsonField(expenseData.metadata, {});
    
    // Ensure user.Role is properly formatted
    if (expenseData.user && expenseData.user.Role) {
      expenseData.user.role = expenseData.user.Role.name;
    }

    // Ensure file URLs are properly formatted
    // Use consistent base URL that's accessible from web
    const baseUrl = getFileBaseUrl(req);
    
    // Normalize attachment URLs
    if (expenseData.attachments && expenseData.attachments.general) {
      expenseData.attachments.general = expenseData.attachments.general.map(file => {
        if (typeof file === 'string') {
          return {
            filename: file,
            originalname: file,
            url: `${baseUrl}/uploads/wallet/${file}`
          };
        }
        // If URL already exists but uses emulator IP, replace it
        if (file.url && (file.url.includes('10.0.2.2') || file.url.includes('127.0.0.1'))) {
          file.url = `${baseUrl}/uploads/wallet/${file.filename || file.originalname || ''}`;
        } else if (!file.url && file.filename) {
          file.url = `${baseUrl}/uploads/wallet/${file.filename}`;
        }
        return file;
      });
    }
    
    if (expenseData.attachments && expenseData.attachments.nota) {
      expenseData.attachments.nota = expenseData.attachments.nota.map(file => {
        if (typeof file === 'string') {
          return {
            filename: file,
            originalname: file,
            url: `${baseUrl}/uploads/wallet/${file}`
          };
        }
        // If URL already exists but uses emulator IP, replace it
        if (file.url && (file.url.includes('10.0.2.2') || file.url.includes('127.0.0.1'))) {
          file.url = `${baseUrl}/uploads/wallet/${file.filename || file.originalname || ''}`;
        } else if (!file.url && file.filename) {
          file.url = `${baseUrl}/uploads/wallet/${file.filename}`;
        }
        return file;
      });
    }

    if (expenseData.transaction) {
      expenseData.transaction.metadata = parseJsonField(expenseData.transaction.metadata, {});
    }

    res.json({
      success: true,
      data: expenseData
    });
  } catch (error) {
    console.error('getGeneralExpenseDetail error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getFinanceWalletOverview = async (req, res) => {
  try {
    const wallets = await EmployeeWallet.findAll({
      include: [{
        model: Users,
        as: 'user',
        attributes: ['uuid', 'name', 'email', 'nip', 'roleId']
      }]
    });

    res.json({
      success: true,
      data: wallets.map(wallet => ({
        id: wallet.id,
        userId: wallet.user?.uuid,
        name: wallet.user?.name,
        email: wallet.user?.email,
        nip: wallet.user?.nip,
        balance: Number(wallet.balance),
        allowOverdraft: wallet.allow_overdraft,
        overdraftLimit: Number(wallet.overdraft_limit)
      }))
    });
  } catch (error) {
    console.error('getFinanceWalletOverview error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const updateWalletSettings = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const { userId, allowOverdraft, overdraftLimit } = req.body;

    if (!userId) {
      throw new Error('userId is required');
    }

    const wallet = await createOrGetWallet(userId, t);

    await wallet.update({
      allow_overdraft: !!allowOverdraft,
      overdraft_limit: overdraftLimit !== undefined ? overdraftLimit : wallet.overdraft_limit
    }, { transaction: t });

    await t.commit();

    res.json({
      success: true,
      data: {
        balance: Number(wallet.balance),
        allowOverdraft: wallet.allow_overdraft,
        overdraftLimit: Number(wallet.overdraft_limit)
      }
    });
  } catch (error) {
    await t.rollback();
    console.error('updateWalletSettings error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const adjustWalletBalance = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const { userId, amount, description } = req.body;

    if (!userId || amount === undefined) {
      throw new Error('userId and amount are required');
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount)) {
      throw new Error('Amount must be a number');
    }

    const wallet = await createOrGetWallet(userId, t);

    const newBalance = parseFloat(wallet.balance) + numericAmount;
    await wallet.update({ balance: newBalance }, { transaction: t });

    await recordWalletTransaction({
      wallet,
      type: numericAmount >= 0 ? 'topup' : 'adjustment',
      amount: numericAmount,
      balanceAfter: newBalance,
      description: description || (numericAmount >= 0 ? 'Top up saldo' : 'Penyesuaian saldo'),
      referenceType: null,
      referenceId: null,
      metadata: null,
      actorId: req.userId,
      transaction: t
    });

    await t.commit();

    res.json({
      success: true,
      data: {
        balance: Number(newBalance)
      }
    });
  } catch (error) {
    await t.rollback();
    console.error('adjustWalletBalance error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdvanceRequests = async (req, res) => {
  try {
    const { status } = req.query;

    const whereClause = {};
    if (status) {
      whereClause.status = status;
    }

    const advances = await AdvanceRequest.findAll({
      where: whereClause,
      include: [
        { model: Users, as: 'requester', attributes: ['uuid', 'name', 'email', 'nip'] },
        { model: Users, as: 'approver', attributes: ['uuid', 'name'] },
        { model: AdvanceRequestLog, as: 'logs', include: [{ model: Users, as: 'actor', attributes: ['uuid', 'name'] }] }
      ],
      order: [['created_at', 'DESC']]
    });

    // Parse metadata for each advance if it's a string
    const advancesWithParsedMetadata = advances.map(advance => {
      const advanceData = advance.toJSON();
      let metadata = advanceData.metadata;
      if (metadata && typeof metadata === 'string') {
        try {
          metadata = JSON.parse(metadata);
        } catch (e) {
          console.warn('Failed to parse metadata JSON in getAdvanceRequests:', e);
          metadata = null;
        }
      }
      advanceData.metadata = metadata;
      return advanceData;
    });

    res.json({ success: true, data: advancesWithParsedMetadata });
  } catch (error) {
    console.error('getAdvanceRequests error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAdvanceDetail = async (req, res) => {
  try {
    const { uuid } = req.params;

    const advance = await AdvanceRequest.findOne({
      where: { uuid },
      include: [
        { 
          model: Users, 
          as: 'requester', 
          attributes: ['uuid', 'name', 'email', 'nip'],
          include: [{
            model: Roles,
            as: 'Role',
            attributes: ['name']
          }]
        },
        { model: Users, as: 'approver', attributes: ['uuid', 'name'] },
        { 
          model: AdvanceRequestLog, 
          as: 'logs', 
          include: [{ model: Users, as: 'actor', attributes: ['uuid', 'name'] }],
          order: [['created_at', 'DESC']]
        }
      ]
    });

    if (!advance) {
      return res.status(404).json({ success: false, message: 'Advance request tidak ditemukan' });
    }

    // Parse metadata if it's a string (JSON field from database)
    let metadata = advance.metadata;
    if (metadata && typeof metadata === 'string') {
      try {
        metadata = JSON.parse(metadata);
      } catch (e) {
        console.warn('Failed to parse metadata JSON in getAdvanceDetail:', e);
        metadata = null;
      }
    }

    const advanceData = advance.toJSON();
    advanceData.metadata = metadata;
    
    // Ensure requester data is always available
    if (!advanceData.requester && advanceData.user_id) {
      const requesterUser = await Users.findOne({
        where: { uuid: advanceData.user_id },
        attributes: ['uuid', 'name', 'email', 'nip'],
        include: [{
          model: Roles,
          as: 'Role',
          attributes: ['name']
        }]
      });
      if (requesterUser) {
        const requesterData = requesterUser.toJSON();
        requesterData.Role = requesterUser.Role ? { name: requesterUser.Role.name } : null;
        advanceData.requester = requesterData;
      }
    }
    
    // Ensure requester.Role is properly formatted
    if (advanceData.requester && advanceData.requester.Role) {
      advanceData.requester.role = advanceData.requester.Role.name;
    }
    
    // Convert requested_amount to integer to avoid .00 in frontend
    if (advanceData.requested_amount != null) {
      advanceData.requested_amount = Math.floor(Number(advanceData.requested_amount));
    }
    if (advanceData.approved_amount != null) {
      advanceData.approved_amount = Math.floor(Number(advanceData.approved_amount));
    }
    if (advanceData.remaining_amount != null) {
      advanceData.remaining_amount = Math.floor(Number(advanceData.remaining_amount));
    }

    // Ensure partial_approval_reason is included in response
    // Check if it's in metadata (fallback) and move to root if needed
    if (!advanceData.partial_approval_reason && metadata && typeof metadata === 'object') {
      if (metadata.partial_approval_reason) {
        advanceData.partial_approval_reason = metadata.partial_approval_reason;
      }
    }

    console.log('getAdvanceDetail - metadata:', metadata);
    console.log('getAdvanceDetail - transferProof:', metadata?.transferProof);
    console.log('getAdvanceDetail - bank account data:', {
      account_number: advanceData.account_number,
      bank_name: advanceData.bank_name,
      account_owner_name: advanceData.account_owner_name
    });
    console.log('getAdvanceDetail - requester data:', advanceData.requester);

    res.json({ success: true, data: advanceData });
  } catch (error) {
    console.error('getAdvanceDetail error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const createAdvanceRequest = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const userId = req.userId;
    const { title, description, amount, account_number, bank_name, account_owner_name } = req.body;

    console.log('[createAdvanceRequest] Received data:', {
      title,
      amount,
      description,
      account_number,
      bank_name,
      account_owner_name,
      account_number_type: typeof account_number,
      bank_name_type: typeof bank_name,
      account_owner_name_type: typeof account_owner_name
    });

    if (!title || !amount) {
      throw new Error('Judul dan jumlah dibutuhkan');
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Jumlah harus lebih besar dari 0');
    }

    // Handle bank account data - preserve empty strings as null, but keep non-empty values
    const accountNumberValue = (account_number && typeof account_number === 'string' && account_number.trim()) 
      ? account_number.trim() 
      : null;
    const bankNameValue = (bank_name && typeof bank_name === 'string' && bank_name.trim()) 
      ? bank_name.trim() 
      : null;
    const accountOwnerNameValue = (account_owner_name && typeof account_owner_name === 'string' && account_owner_name.trim()) 
      ? account_owner_name.trim() 
      : null;

    console.log('[createAdvanceRequest] Bank account values to save:', {
      account_number: accountNumberValue,
      bank_name: bankNameValue,
      account_owner_name: accountOwnerNameValue
    });

    console.log('[createAdvanceRequest] Creating advance with data:', {
      user_id: userId,
      title,
      description,
      requested_amount: numericAmount,
      account_number: accountNumberValue,
      bank_name: bankNameValue,
      account_owner_name: accountOwnerNameValue,
      status: 'pending'
    });

    const advance = await AdvanceRequest.create({
      user_id: userId,
      title,
      description,
      requested_amount: numericAmount,
      account_number: accountNumberValue,
      bank_name: bankNameValue,
      account_owner_name: accountOwnerNameValue,
      status: 'pending'
    }, { transaction: t });

    console.log('[createAdvanceRequest] Advance created, raw data:', {
      id: advance.id,
      uuid: advance.uuid,
      account_number: advance.account_number,
      bank_name: advance.bank_name,
      account_owner_name: advance.account_owner_name,
      dataValues: advance.dataValues
    });

    // Reload to get fresh data from database
    await advance.reload({ transaction: t });

    console.log('[createAdvanceRequest] After reload:', {
      uuid: advance.uuid,
      account_number: advance.account_number,
      bank_name: advance.bank_name,
      account_owner_name: advance.account_owner_name
    });

    // Verify data was saved correctly by querying directly from database
    const sequelize = req.app.get('sequelize');
    const [verifyResult] = await sequelize.query(
      `SELECT id, uuid, account_number, bank_name, account_owner_name FROM advance_requests WHERE id = ?`,
      {
        replacements: [advance.id],
        type: QueryTypes.SELECT,
        transaction: t
      }
    );
    console.log('[createAdvanceRequest] Direct database query result:', verifyResult);

    await AdvanceRequestLog.create({
      advance_id: advance.id,
      action: 'submitted',
      actor_id: userId,
      note: description || null
    }, { transaction: t });

    // Get user info for notification (including role)
    const user = await Users.findOne({
      where: { uuid: userId },
      attributes: ['uuid', 'name', 'nip'],
      include: [{
        model: Roles,
        as: 'Role',
        attributes: ['name']
      }],
      transaction: t
    });

    // Determine user role (Employee or Driver)
    const userRole = user?.Role?.name || req.role || 'Employee';

    await t.commit();

    // Create notification for Finance (after commit)
    try {
      const notificationData = {
        type: 'advance_submitted', // MUST be set - required field
        from_role: userRole, // Dinamis: 'Employee' atau 'Driver'
        from_user_id: userId,
        to_role: 'Finance', // MUST be set for role-based notification
        title: 'Pengajuan Dana Advance Baru',
        content: `${user?.name || (userRole === 'Driver' ? 'Driver' : 'Employee')} mengajukan dana advance sebesar Rp ${numericAmount.toLocaleString('id-ID')} untuk: ${title}`,
        data: {
          advance_id: advance.uuid,
          title: title,
          amount: numericAmount,
          description: description || null,
          user_name: user?.name || 'Unknown',
          user_nip: user?.nip || null,
          user_role: userRole // Tambahkan role untuk ditampilkan di frontend
        }
      };

      // CRITICAL: Validate notification data before creating
      if (!notificationData.type || notificationData.type.trim() === '') {
        console.error('[createAdvanceRequest] ❌ CRITICAL: Notification type is empty!');
        throw new Error('Notification type cannot be empty');
      }
      if (!notificationData.to_role || notificationData.to_role.trim() === '') {
        console.error('[createAdvanceRequest] ❌ CRITICAL: Notification to_role is empty!');
        throw new Error('Notification to_role cannot be empty');
      }

      console.log('[createAdvanceRequest] Creating advance_submitted notification:', {
        type: notificationData.type,
        to_role: notificationData.to_role,
        advance_id: advance.uuid,
        user_name: user?.name
      });

      const notification = await Notifications.create(notificationData);
      
      // Verify notification was created correctly
      const savedNotification = notification.toJSON ? notification.toJSON() : notification;
      console.log(`[createAdvanceRequest] ✅ Created advance_submitted notification ${savedNotification.uuid} for advance ${advance.uuid}`);
      
      // Double-check type is not null/empty
      if (!savedNotification.type || savedNotification.type.trim() === '') {
        console.error(`[createAdvanceRequest] ❌ CRITICAL: Notification ${savedNotification.uuid} has empty type after creation!`);
        // Try to fix it
        await Notifications.update(
          { type: 'advance_submitted' },
          { where: { uuid: savedNotification.uuid } }
        );
        console.log(`[createAdvanceRequest] 🔧 Fixed notification ${savedNotification.uuid} type to 'advance_submitted'`);
      }

      // Emit WebSocket notification (only if notification was created successfully)
      const io = req.app.get('io');
      if (io) {
        const notificationPayload = {
          uuid: savedNotification.uuid,
          type: savedNotification.type || 'advance_submitted', // Fallback to ensure type is set
          title: savedNotification.title,
          content: savedNotification.content,
          from_role: savedNotification.from_role,
          to_role: savedNotification.to_role,
          from_user_id: savedNotification.from_user_id,
          to_user_id: savedNotification.to_user_id,
          data: notificationData.data, // Use original data object
          createdAt: savedNotification.createdAt || savedNotification.created_at || new Date().toISOString()
        };
        io.to('Finance').emit('new-notification', notificationPayload);
        console.log(`[createAdvanceRequest] 📡 Emitted WebSocket notification to Finance for advance ${advance.uuid}`);
      }
      
      // Send FCM notification untuk Finance (untuk saat app closed/background)
      // Karena advance_submitted adalah role-based (to_role: 'Finance'), kita perlu kirim ke semua Finance users
      try {
        const financeRole = await Roles.findOne({
          where: { name: 'Finance' }
        });
        if (financeRole) {
          const financeUsers = await Users.findAll({
            where: { 
              roleId: financeRole.uuid,
              fcm_token: { [Op.ne]: null }
            },
            attributes: ['uuid', 'fcm_token']
          });
          
          // Build payload untuk navigation ke advance_detail
          const payload = `target=advance_detail;id=${advance.uuid};notificationId=${savedNotification.uuid}`;
          console.log(`📱 [FCM] Sending advance_submitted FCM to Finance with payload: ${payload}`);
          
          const userIds = financeUsers.map(u => u.uuid).filter(Boolean);
          if (userIds.length > 0) {
            await fcmService.sendNotificationToMultiple(
              userIds,
              savedNotification.title,
              savedNotification.content,
              {
                payload: payload,
                type: 'advance_submitted',
                to_role: 'Finance', // Tambahkan to_role untuk filtering
              }
            );
          }
        }
      } catch (fcmError) {
        console.error('FCM error for advance_submitted (non-blocking):', fcmError.message);
      }

      // Send email notification to submitter
      try {
        if (user && user.email) {
          await emailService.sendAdvanceSubmittedEmail(
            user.email,
            user.name || 'Pengguna',
            {
              amount: numericAmount,
              title: title.trim(),
              description: description?.trim() || 'Tidak ada deskripsi'
            }
          );
        }
      } catch (emailError) {
        console.error('[createAdvanceRequest] Error sending email:', emailError);
      }
    } catch (notifError) {
      console.error('[createAdvanceRequest] ❌ ERROR creating notification:', notifError);
      console.error('[createAdvanceRequest] Error details:', {
        message: notifError.message,
        stack: notifError.stack,
        name: notifError.name,
        advance_uuid: advance.uuid
      });
      // Don't fail the request if notification fails, but log it
    }

    res.json({ success: true, data: advance });
  } catch (error) {
    await t.rollback();
    console.error('createAdvanceRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const approveAdvanceRequest = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const advanceUuid = req.params.uuid;
    const { approvedAmount, partial_approval_reason } = req.body;
    
    // Handle transfer proof files
    let transferProofFiles = [];
    if (req.files && req.files.transferProof) {
      const transferFiles = Array.isArray(req.files.transferProof) 
        ? req.files.transferProof 
        : [req.files.transferProof];
      
      const baseUrl = getFileBaseUrl(req);
      transferFiles.forEach(file => {
        transferProofFiles.push({
          filename: file.filename,
          originalname: file.originalname,
          path: file.path,
          size: file.size,
          mimetype: file.mimetype,
          url: `${baseUrl}/uploads/wallet/${file.filename}`
        });
      });
    }
    const financeId = req.userId;

    const advance = await AdvanceRequest.findOne({
      where: { uuid: advanceUuid },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!advance) {
      throw new Error('Advance request tidak ditemukan');
    }

    if (advance.status !== 'pending') {
      throw new Error('Advance request sudah diproses');
    }

    const amountToApprove = approvedAmount !== undefined ? Number(approvedAmount) : Number(advance.requested_amount);
    if (Number.isNaN(amountToApprove) || amountToApprove <= 0) {
      throw new Error('Jumlah approval tidak valid');
    }

    // Validate partial approval reason if amount differs
    const originalAmount = Number(advance.requested_amount);
    const isPartialApproval = amountToApprove !== originalAmount;
    if (isPartialApproval && (!partial_approval_reason || partial_approval_reason.trim() === '')) {
      throw new Error('Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan');
    }

    const wallet = await createOrGetWallet(advance.user_id, t);
    const currentBalance = parseFloat(wallet.balance);
    
    // Calculate total advance balance after approval (including this new advance)
    const allApprovedAdvances = await AdvanceRequest.findAll({
      where: {
        user_id: advance.user_id,
        status: 'approved'
      },
      transaction: t
    });

    // Calculate total advance balance (including the one being approved)
    let totalAdvanceBalance = amountToApprove; // This new advance
    allApprovedAdvances.forEach(adv => {
      if (adv.uuid !== advance.uuid) { // Exclude current advance (not yet approved)
        const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
        totalAdvanceBalance += remaining;
      }
    });

    // Store transfer proof in metadata if available
    const advanceMetadata = transferProofFiles.length > 0 ? { transferProof: transferProofFiles } : null;
    
    // Prepare update data
    const updateData = {
      status: 'approved',
      approved_amount: amountToApprove,
      remaining_amount: amountToApprove,
      approved_by: financeId,
      issued_at: new Date(),
      metadata: advanceMetadata ? JSON.stringify(advanceMetadata) : null
    };

    // Add partial_approval_reason if partial approval
    if (isPartialApproval && partial_approval_reason && partial_approval_reason.trim()) {
      updateData.partial_approval_reason = partial_approval_reason.trim();
    } else {
      updateData.partial_approval_reason = null;
    }

    // Try to update with partial_approval_reason using raw query (in case column doesn't exist in model)
    try {
      await advance.update(updateData, { transaction: t });
    } catch (updateErr) {
      // If column doesn't exist, try to add it first
      if (updateErr.message && (updateErr.message.includes('Unknown column') || updateErr.message.includes('ER_BAD_FIELD_ERROR'))) {
        try {
          await sequelize.query(`ALTER TABLE advance_requests ADD COLUMN partial_approval_reason TEXT NULL`, { transaction: t });
          await advance.update(updateData, { transaction: t });
        } catch (alterErr) {
          // Column might already exist, try update without partial_approval_reason
          const { partial_approval_reason: _, ...updateDataWithoutReason } = updateData;
          await advance.update(updateDataWithoutReason, { transaction: t });
          // Store in metadata as fallback
          const metadataWithReason = {
            ...(advanceMetadata || {}),
            partial_approval_reason: isPartialApproval && partial_approval_reason ? partial_approval_reason.trim() : null
          };
          await advance.update({ metadata: JSON.stringify(metadataWithReason) }, { transaction: t });
        }
      } else {
        throw updateErr;
      }
    }

    // Reload advance to get updated data
    await advance.reload({ transaction: t });

    // Record transaction dengan balanceAfter yang sama (wallet balance tidak berubah)
    // Tapi simpan advance balance di metadata untuk ditampilkan di frontend
    await recordWalletTransaction({
      wallet,
      type: 'advance_release',
      amount: amountToApprove,
      balanceAfter: currentBalance, // Wallet balance tidak berubah untuk advance
      description: `Advance disetujui: ${advance.title}`,
      referenceType: 'advance',
      referenceId: advance.uuid,
      metadata: { 
        advance_balance: totalAdvanceBalance, // Total saldo advance setelah approval
        approved_amount: amountToApprove,
        partial_approval_reason: isPartialApproval && partial_approval_reason ? partial_approval_reason.trim() : null
      },
      actorId: financeId,
      transaction: t
    });

    await AdvanceRequestLog.create({
      advance_id: advance.id,
      action: 'approved',
      actor_id: financeId,
      note: note || null
    }, { transaction: t });

    // Get user info for notification (including role)
    const requester = await Users.findOne({
      where: { uuid: advance.user_id },
      attributes: ['uuid', 'name', 'nip'],
      include: [{
        model: Roles,
        as: 'Role',
        attributes: ['name']
      }],
      transaction: t
    });

    // Determine requester role (Employee or Driver)
    const requesterRole = requester?.Role?.name || 'Employee';

    // Get finance user info
    const financeUser = await Users.findOne({
      where: { uuid: financeId },
      attributes: ['uuid', 'name', 'nip'],
      transaction: t
    });

    await t.commit();

    // Create notification for requester (Employee or Driver) (after commit)
    try {
      const notification = await Notifications.create({
        type: 'advance_approved',
        from_role: 'Finance',
        from_user_id: financeId,
        to_role: requesterRole, // Dinamis: 'Employee' atau 'Driver'
        to_user_id: advance.user_id,
        is_read: false, // Explicitly set as unread for new notification
        title: 'Pengajuan Dana Advance Disetujui',
        content: `Pengajuan dana advance "${advance.title}" sebesar Rp ${amountToApprove.toLocaleString('id-ID')} telah disetujui oleh ${financeUser?.name || 'Finance'}.`,
        data: {
          advance_id: advance.uuid,
          title: advance.title,
          requested_amount: Number(advance.requested_amount),
          approved_amount: amountToApprove,
          note: note || null,
          finance_name: financeUser?.name || 'Finance'
        }
      });
      
      console.log(`[approveAdvanceRequest] ✅ Created advance_approved notification ${notification.uuid} for advance ${advance.uuid}`);
      console.log(`[approveAdvanceRequest] Notification details:`, {
        type: notification.type,
        to_user_id: notification.to_user_id,
        to_role: notification.to_role,
        advance_id: advance.uuid
      });

      // Send FCM notification (untuk saat app closed/background)
      if (advance.user_id) {
        try {
          const payload = `target=advance_detail;id=${advance.uuid};notificationId=${notification.uuid}`;
          console.log(`📱 [FCM] Sending advance_approved FCM to ${requesterRole} with payload: ${payload}`);
          
          await fcmService.sendNotification(
            advance.user_id,
            notification.title,
            notification.content,
            {
              payload: payload,
              type: 'advance_approved',
              to_role: requesterRole, // Tambahkan to_role untuk filtering
            }
          );
        } catch (fcmError) {
          console.error('FCM error for advance_approved (non-blocking):', fcmError.message);
        }
      }

      // Emit WebSocket notification
      const io = req.app.get('io');
      if (io) {
        const notificationPayload = {
          uuid: notification.uuid,
          type: notification.type,
          title: notification.title,
          content: notification.content,
          from_role: notification.from_role,
          to_role: notification.to_role,
          from_user_id: notification.from_user_id,
          to_user_id: notification.to_user_id,
          data: notification.data,
          createdAt: notification.createdAt || notification.created_at || new Date().toISOString()
        };
        console.log(`[approveAdvanceRequest] 📡 Emitting WebSocket notification to user-${advance.user_id}`);
        io.to(`user-${advance.user_id}`).emit('new-notification', notificationPayload);
        // Emit to role-based room (Employee or Driver)
        io.to(requesterRole).emit('refresh-notifications');
        
        // Emit advance-updated event untuk refresh advance balance di dashboard
        io.to(`user-${advance.user_id}`).emit('advance-updated', {
          advance_id: advance.uuid,
          status: 'approved',
          approved_amount: amountToApprove,
          remaining_amount: amountToApprove,
          total_advance_balance: totalAdvanceBalance
        });
        io.to(requesterRole).emit('advance-updated', {
          advance_id: advance.uuid,
          status: 'approved',
          approved_amount: amountToApprove,
          remaining_amount: amountToApprove,
          total_advance_balance: totalAdvanceBalance
        });
        console.log(`[approveAdvanceRequest] 📡 Emitted advance-updated event with total balance: ${totalAdvanceBalance}`);
      } else {
        console.warn(`[approveAdvanceRequest] ⚠️  WebSocket io not available`);
      }

      // Send email notification to requester
      try {
        if (requester && requester.email) {
          await emailService.sendAdvanceApprovedEmail(
            requester.email,
            requester.name || 'Pengguna',
            {
              amount: Number(advance.requested_amount),
              approvedAmount: amountToApprove,
              title: advance.title
            }
          );
        }
      } catch (emailError) {
        console.error('[approveAdvanceRequest] Error sending email:', emailError);
      }
    } catch (notifError) {
      console.error('approveAdvanceRequest - Failed to create notification:', notifError);
      console.error('approveAdvanceRequest - Notification error details:', {
        message: notifError.message,
        stack: notifError.stack,
        advance_id: advance.uuid,
        to_user_id: advance.user_id
      });
      // Don't fail the request if notification fails
    }

    // Dismiss advance_submitted notification for Finance after approval
    try {
      const deletedNotifications = await Notifications.findAll({
        where: {
          type: 'advance_submitted',
          to_role: 'Finance',
          [Op.or]: [
            {
              data: {
                [Op.like]: `%"advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%"advance_id": "${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%${advance.uuid}%`
              }
            }
          ]
        }
      });

      if (deletedNotifications.length > 0) {
        const notificationUuids = deletedNotifications.map(n => n.uuid);
        // Mark notifications as read instead of deleting (don't delete, only remove badge)
        const updatedResult = await Notifications.update(
          { is_read: true },
          {
            where: {
              uuid: {
                [Op.in]: notificationUuids
              }
            }
          }
        );

        console.log(`[approveAdvanceRequest] Marked ${updatedResult} advance_submitted notifications as read for advance ${advance.uuid}`);

        // Emit WebSocket event
        const io = req.app.get('io');
        if (io) {
          deletedNotifications.forEach(notif => {
            io.to('Finance').emit('notification-updated', { 
              uuid: notif.uuid,
              is_read: true
            });
          });
          io.to('Finance').emit('refresh-notifications');
        }
      }
    } catch (dismissError) {
      console.warn('Failed to dismiss advance_submitted notification after approve:', dismissError);
    }

    res.json({ success: true, data: advance });
  } catch (error) {
    await t.rollback();
    console.error('approveAdvanceRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const resubmitAdvanceRequest = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const advanceUuid = req.params.uuid;
    const { title, amount, description, account_number, bank_name, account_owner_name } = req.body;
    const userId = req.userId;

    if (!title || !title.trim()) {
      throw new Error('Judul pengajuan harus diisi');
    }

    const numericAmount = parseFloat(amount);
    if (isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Jumlah dana harus lebih dari 0');
    }

    const advance = await AdvanceRequest.findOne({
      where: { uuid: advanceUuid },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!advance) {
      throw new Error('Advance request tidak ditemukan');
    }

    // Verify that this advance belongs to the current user
    if (advance.user_id !== userId) {
      throw new Error('Anda tidak memiliki akses untuk mengubah advance request ini');
    }

    // Only allow resubmit if status is rejected
    if (advance.status !== 'rejected') {
      throw new Error('Hanya advance yang ditolak yang dapat diajukan ulang');
    }

    // Handle bank account data - preserve empty strings as null, but keep non-empty values
    const accountNumberValue = account_number && account_number.trim() ? account_number.trim() : null;
    const bankNameValue = bank_name && bank_name.trim() ? bank_name.trim() : null;
    const accountOwnerNameValue = account_owner_name && account_owner_name.trim() ? account_owner_name.trim() : null;

    console.log('[resubmitAdvanceRequest] Bank account values to save:', {
      account_number: accountNumberValue,
      bank_name: bankNameValue,
      account_owner_name: accountOwnerNameValue
    });

    // Update advance request
    await advance.update({
      title: title.trim(),
      requested_amount: numericAmount,
      description: description?.trim() || null,
      account_number: accountNumberValue,
      bank_name: bankNameValue,
      account_owner_name: accountOwnerNameValue,
      status: 'pending',
      rejection_reason: null,
      approved_by: null,
      approved_at: null,
      approved_amount: null
    }, { transaction: t });

    // Create log entry
    await AdvanceRequestLog.create({
      advance_id: advance.id,
      action: 'resubmitted',
      actor_id: userId,
      note: 'Pengajuan ulang setelah ditolak',
      metadata: {
        previous_status: 'rejected',
        new_status: 'pending'
      }
    }, { transaction: t });

    await t.commit();

    // Get io instance early for WebSocket events
    const io = req.app.get('io');

    // Mark old advance_submitted notifications as read (don't delete, only remove badge)
    // This prevents duplicate notifications when resubmitting
    try {
      const oldNotifications = await Notifications.findAll({
        where: {
          type: 'advance_submitted',
          to_role: 'Finance',
          [Op.or]: [
            {
              data: {
                [Op.like]: `%"advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%"advance_id": "${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%${advance.uuid}%`
              }
            }
          ]
        }
      });

      if (oldNotifications.length > 0) {
        const notificationUuids = oldNotifications.map(n => n.uuid);
        // Mark old notifications as read instead of deleting (don't delete, only remove badge)
        const updatedCount = await Notifications.update(
          { is_read: true },
          {
            where: {
              uuid: {
                [Op.in]: notificationUuids
              }
            }
          }
        );

        // Emit notification-updated events to Finance
        if (io) {
          oldNotifications.forEach(notif => {
            io.to('Finance').emit('notification-updated', { 
              uuid: notif.uuid,
              is_read: true
            });
          });
          io.to('Finance').emit('refresh-notifications');
        }

        console.log(`[resubmitAdvanceRequest] Marked ${updatedCount} existing advance_submitted notifications as read for advance ${advance.uuid}`);
      }
    } catch (notifError) {
      console.warn('resubmitAdvanceRequest - Failed to mark old advance_submitted notifications as read:', notifError);
      // Don't fail the request if notification update fails
    }

    // Mark reject_feedback messages as read (don't delete, only remove badge)
    try {
      const rejectFeedbackMessages = await Messages.findAll({
        where: {
          to_user_id: userId,
          type: 'reject_feedback',
          data: {
            [Op.like]: `%"advance_id":"${advance.uuid}"%`
          }
        }
      });

      if (rejectFeedbackMessages.length > 0) {
        await Messages.update(
          { is_read: true },
          {
            where: {
              to_user_id: userId,
              type: 'reject_feedback',
              data: {
                [Op.like]: `%"advance_id":"${advance.uuid}"%`
              }
            }
          }
        );

        // Emit WebSocket event to notify frontend that messages are updated (badge removed)
        if (io) {
          rejectFeedbackMessages.forEach(message => {
            io.to(`user-${userId}`).emit('message-updated', {
              uuid: message.uuid,
              advance_id: advance.uuid,
              type: 'reject_feedback',
              is_read: true
            });
          });
          io.to(`user-${userId}`).emit('refresh-messages');
          // Also emit to role-based room
          const requester = await Users.findOne({
            where: { uuid: userId },
            include: [{
              model: Roles,
              as: 'Role',
              attributes: ['name']
            }]
          });
          const requesterRole = requester?.Role?.name || req.role || 'Employee';
          if (requesterRole) {
            io.to(requesterRole).emit('refresh-messages');
          }
        }

        console.log(`[resubmitAdvanceRequest] Marked ${rejectFeedbackMessages.length} reject_feedback messages as read for advance ${advance.uuid}`);
      }
    } catch (messageError) {
      console.warn('resubmitAdvanceRequest - Failed to mark reject_feedback messages as read:', messageError);
      // Don't fail the request if message update fails
    }

    // Create notification for Finance
    try {
      const requester = await Users.findOne({
        where: { uuid: userId },
        attributes: ['uuid', 'name', 'nip'],
        include: [{
          model: Roles,
          as: 'Role',
          attributes: ['name']
        }]
      });

      // Determine requester role (Employee or Driver)
      const requesterRole = requester?.Role?.name || req.role || 'Employee';

      const notification = await Notifications.create({
        type: 'advance_submitted',
        from_role: requesterRole, // Dinamis: 'Employee' atau 'Driver'
        from_user_id: userId,
        to_role: 'Finance',
        to_user_id: null,
        is_read: false, // Explicitly set as unread for new notification
        title: 'Pengajuan Dana Advance Baru',
        content: `${requester?.name || (requesterRole === 'Driver' ? 'Driver' : 'Employee')} mengajukan dana advance "${title.trim()}" sebesar Rp ${numericAmount.toLocaleString('id-ID')}`,
        data: {
          advance_id: advance.uuid,
          title: title.trim(),
          amount: numericAmount,
          requested_amount: numericAmount,
          description: description?.trim() || null,
          employee_name: requester?.name || 'Employee',
          employee_nip: requester?.nip || null,
          user_name: requester?.name || 'Employee', // Untuk kompatibilitas
          user_nip: requester?.nip || null, // Untuk kompatibilitas
          user_role: requesterRole // Tambahkan role untuk ditampilkan di frontend
        }
      });

      // Emit WebSocket notification (io already defined above)
      if (io) {
        const notificationPayload = {
          uuid: notification.uuid,
          type: notification.type,
          title: notification.title,
          content: notification.content,
          from_role: notification.from_role,
          to_role: notification.to_role,
          from_user_id: notification.from_user_id,
          to_user_id: notification.to_user_id,
          data: notification.data,
          createdAt: notification.createdAt || notification.created_at || new Date().toISOString()
        };
        io.to('Finance').emit('new-notification', notificationPayload);
        io.to('Finance').emit('refresh-notifications');
      }

      // Send FCM notification untuk Finance (untuk saat app closed/background)
      // Karena advance_submitted adalah role-based (to_role: 'Finance'), kita perlu kirim ke semua Finance users
      try {
        const financeRole = await Roles.findOne({
          where: { name: 'Finance' }
        });
        if (financeRole) {
          const financeUsers = await Users.findAll({
            where: { 
              roleId: financeRole.uuid,
              fcm_token: { [Op.ne]: null }
            },
            attributes: ['uuid', 'fcm_token']
          });
          
          // Build payload untuk navigation ke advance_detail
          const payload = `target=advance_detail;id=${advance.uuid};notificationId=${notification.uuid}`;
          console.log(`📱 [FCM] Sending advance_submitted FCM (resubmit) to Finance with payload: ${payload}`);
          
          const userIds = financeUsers.map(u => u.uuid).filter(Boolean);
          if (userIds.length > 0) {
            await fcmService.sendNotificationToMultiple(
              userIds,
              notification.title,
              notification.content,
              {
                payload: payload,
                type: 'advance_submitted',
                to_role: 'Finance', // Tambahkan to_role untuk filtering
              }
            );
          }
        }
      } catch (fcmError) {
        console.error('FCM error for advance_submitted (resubmit) (non-blocking):', fcmError.message);
      }
    } catch (notifError) {
      console.error('resubmitAdvanceRequest - Failed to create notification:', notifError);
      // Don't fail the request if notification fails
    }

    res.json({ 
      success: true, 
      message: 'Pengajuan advance berhasil diajukan ulang',
      data: {
        uuid: advance.uuid,
        title: title.trim(),
        requested_amount: numericAmount,
        description: description?.trim() || null,
        status: 'pending'
      }
    });
  } catch (error) {
    await t.rollback();
    console.error('resubmitAdvanceRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const rejectAdvanceRequest = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const advanceUuid = req.params.uuid;
    const { reason } = req.body;

    const advance = await AdvanceRequest.findOne({
      where: { uuid: advanceUuid },
      transaction: t,
      lock: t.LOCK.UPDATE
    });

    if (!advance) {
      throw new Error('Advance request tidak ditemukan');
    }

    if (advance.status !== 'pending') {
      throw new Error('Advance request sudah diproses');
    }

    await advance.update({
      status: 'rejected',
      rejection_reason: reason || null,
      approved_by: req.userId
    }, { transaction: t });

    await AdvanceRequestLog.create({
      advance_id: advance.id,
      action: 'rejected',
      actor_id: req.userId,
      note: reason || null
    }, { transaction: t });

    // Get user info for notification (including role)
    const requester = await Users.findOne({
      where: { uuid: advance.user_id },
      attributes: ['uuid', 'name', 'nip'],
      include: [{
        model: Roles,
        as: 'Role',
        attributes: ['name']
      }],
      transaction: t
    });

    // Determine requester role (Employee or Driver)
    const requesterRole = requester?.Role?.name || 'Employee';

    // Get finance user info
    const financeUser = await Users.findOne({
      where: { uuid: req.userId },
      attributes: ['uuid', 'name', 'nip'],
      transaction: t
    });

    await t.commit();

    const io = req.app.get('io');

    // Create message for requester (Employee or Driver) (for message icon - like reimburse)
    // Only use message, not notification (same as reimburse_rejected)
    try {
      const messageData = {
        type: 'reject_feedback',
        from_role: 'Finance',
        from_user_id: req.userId || null,
        to_user_id: advance.user_id,
        title: 'Pengajuan Dana Advance Ditolak',
        content: `Pengajuan dana advance "${advance.title}" sebesar Rp ${Number(advance.requested_amount).toLocaleString('id-ID')} telah ditolak oleh ${financeUser?.name || 'Finance'}.${reason ? ` Alasan: ${reason}` : ''}`,
        is_read: false, // Explicitly set as unread for new message
        data: {
          advance_id: advance.uuid,
          title: advance.title,
          requested_amount: Number(advance.requested_amount),
          feedback: reason || null,
          finance_name: financeUser?.name || 'Finance'
        }
      };

      const createdMessage = await Messages.create(messageData);

      // Send FCM notification untuk reject_feedback message (untuk saat app closed/background)
      try {
        // Build payload untuk navigation ke advance_resubmit
        // Payload ini akan digunakan oleh NavigationService untuk navigasi ke DriverAdvanceScreen atau EmployeeAdvanceScreen
        const payload = `target=advance_resubmit;advanceId=${advance.uuid};messageId=${createdMessage.uuid}`;
        console.log(`📱 [FCM] Sending reject_feedback (advance) FCM to ${requesterRole} ${advance.user_id} with payload: ${payload}`);
        
        await fcmService.sendNotification(
          advance.user_id,
          createdMessage.title,
          createdMessage.content,
          {
            payload: payload,
            type: 'reject_feedback',
            to_role: requesterRole, // Tambahkan to_role untuk filtering
          }
        );
      } catch (fcmError) {
        console.error('FCM error for reject_feedback message (non-blocking):', fcmError.message);
        // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
      }

      if (io) {
        io.to(`user-${advance.user_id}`).emit('new-message', {
          ...messageData,
          uuid: createdMessage.uuid,
          created_at: createdMessage.created_at
        });
      }

      // Send email notification
      try {
        if (requester && requester.email) {
          await emailService.sendAdvanceRejectedEmail(
            requester.email,
            requester.name || 'Pengguna',
            {
              amount: Number(advance.requested_amount),
              rejectionReason: reason || 'Tidak ada alasan yang diberikan',
              title: advance.title
            }
          );
        }
      } catch (emailError) {
        console.error('[rejectAdvanceRequest] Error sending email:', emailError);
      }
    } catch (messageError) {
      console.error('rejectAdvanceRequest - Failed to create message:', messageError);
      // Don't fail the request if message fails
    }

    // Dismiss advance_submitted notification for Finance after rejection
    try {
      const deletedNotifications = await Notifications.findAll({
        where: {
          type: 'advance_submitted',
          to_role: 'Finance',
          [Op.or]: [
            {
              data: {
                [Op.like]: `%"advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%advance_id":"${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%"advance_id": "${advance.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%${advance.uuid}%`
              }
            }
          ]
        }
      });

      if (deletedNotifications.length > 0) {
        const notificationUuids = deletedNotifications.map(n => n.uuid);
        // Mark notifications as read instead of deleting (don't delete, only remove badge)
        const updatedResult = await Notifications.update(
          { is_read: true },
          {
            where: {
              uuid: {
                [Op.in]: notificationUuids
              }
            }
          }
        );

        console.log(`[rejectAdvanceRequest] Marked ${updatedResult} advance_submitted notifications as read for advance ${advance.uuid}`);

        // Emit WebSocket event
        const io = req.app.get('io');
        if (io) {
          deletedNotifications.forEach(notif => {
            io.to('Finance').emit('notification-updated', { 
              uuid: notif.uuid,
              is_read: true
            });
          });
          io.to('Finance').emit('refresh-notifications');
        }
      }
    } catch (dismissError) {
      console.warn('Failed to dismiss advance_submitted notification after reject:', dismissError);
    }

    res.json({ success: true });
  } catch (error) {
    await t.rollback();
    console.error('rejectAdvanceRequest error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getMyAdvanceRequests = async (req, res) => {
  try {
    const userId = req.userId;

    const advances = await AdvanceRequest.findAll({
      where: { user_id: userId },
      include: [
        { model: Users, as: 'approver', attributes: ['uuid', 'name'] },
        { model: AdvanceRequestLog, as: 'logs', include: [{ model: Users, as: 'actor', attributes: ['uuid', 'name'] }] }
      ],
      order: [['created_at', 'DESC']]
    });

    // Parse metadata for each advance if it's a string
    const advancesWithParsedMetadata = advances.map(advance => {
      const advanceData = advance.toJSON();
      let metadata = advanceData.metadata;
      if (metadata && typeof metadata === 'string') {
        try {
          metadata = JSON.parse(metadata);
        } catch (e) {
          console.warn('Failed to parse metadata JSON in getMyAdvanceRequests:', e);
          metadata = null;
        }
      }
      advanceData.metadata = metadata;
      return advanceData;
    });

    res.json({ success: true, data: advancesWithParsedMetadata });
  } catch (error) {
    console.error('getMyAdvanceRequests error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

// Transfer dana langsung ke employee dengan bukti transfer
export const transferDana = async (req, res) => {
  const sequelize = req.app.get('sequelize');
  const t = await sequelize.transaction();

  try {
    const { userId, amount, description, transferDate, bankName, accountNumber, transferReference, recipientName } = req.body;
    const financeId = req.userId;

    // Validasi required fields
    if (!userId || !amount) {
      throw new Error('userId dan amount wajib diisi');
    }

    // Validasi bukti transfer
    let transferProofFiles = [];
    if (req.files && req.files.transferProof) {
      const transferFiles = Array.isArray(req.files.transferProof) 
        ? req.files.transferProof 
        : [req.files.transferProof];
      
      const baseUrl = getFileBaseUrl(req);
      transferFiles.forEach(file => {
        transferProofFiles.push({
          filename: file.filename,
          originalname: file.originalname,
          path: file.path,
          size: file.size,
          url: `${baseUrl}/uploads/wallet/${file.filename}`
        });
      });
    }

    if (!transferProofFiles || transferProofFiles.length === 0) {
      throw new Error('Bukti transfer wajib diupload');
    }

    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      throw new Error('Jumlah dana harus lebih besar dari 0');
    }

    // Validasi user exists (bisa Employee atau Driver)
    const recipient = await Users.findOne({
      where: { uuid: userId },
      attributes: ['uuid', 'name', 'email', 'nip'],
      include: [{
        model: Roles,
        as: 'Role',
        attributes: ['name']
      }],
      transaction: t
    });

    if (!recipient) {
      throw new Error('User tidak ditemukan');
    }

    // Determine recipient role (Employee or Driver)
    const recipientRole = recipient?.Role?.name || 'Employee';

    // Get finance user info
    const financeUser = await getUserInfo(financeId, t);

    // Get or create wallet
    const wallet = await createOrGetWallet(userId, t);

    // Store balance before update
    const balanceBefore = parseFloat(wallet.balance);

    // Update balance
    const newBalance = balanceBefore + numericAmount;
    await wallet.update({ balance: newBalance }, { transaction: t });

    // Prepare metadata
    const metadata = {
      transferDate: transferDate || new Date().toISOString(),
      bankName: bankName || null,
      accountNumber: accountNumber || null,
      transferReference: transferReference || null,
      recipientName: recipientName || recipient.name,
      transferProof: transferProofFiles,
      financeId: financeId,
      financeName: financeUser?.name || null
    };

    // Record transaction
    const walletTransaction = await recordWalletTransaction({
      wallet,
      type: 'topup',
      amount: numericAmount,
      balanceAfter: newBalance,
      description: description || `Transfer dana dari Finance`,
      referenceType: 'manual_transfer',
      referenceId: null,
      metadata: metadata,
      actorId: financeId,
      transaction: t
    });

    await t.commit();

    console.log('✅ transferDana - Transaction committed successfully');
    console.log('✅ transferDana - Wallet transaction ID:', walletTransaction?.id);
    console.log('✅ transferDana - Creating notification for userId:', userId, 'financeId:', financeId);

    // Create notification for recipient (Employee or Driver) (after commit)
    try {
      const notification = await Notifications.create({
        type: 'wallet_topup',
        from_role: 'Finance',
        from_user_id: financeId,
        to_role: recipientRole, // Dinamis: 'Employee' atau 'Driver'
        to_user_id: userId,
        is_read: false, // Explicitly set as unread for new notification
        title: 'Top Up Saldo Kas Perusahaan',
        content: `Saldo kas perusahaan Anda telah ditambahkan sebesar Rp ${numericAmount.toLocaleString('id-ID')} oleh ${financeUser?.name || 'Finance'}.`,
        data: {
          transaction_id: walletTransaction?.id || null,
          amount: numericAmount,
          balance_before: balanceBefore,
          balance_after: newBalance,
          description: description || null,
          finance_name: financeUser?.name || 'Finance',
          transfer_date: transferDate || new Date().toISOString(),
          transfer_proof: transferProofFiles
        }
      });

      // Send FCM notification (untuk saat app closed/background)
      if (userId) {
        try {
          const transactionId = walletTransaction?.id || notification.data?.transaction_id || '';
          const payload = `target=wallet_topup_detail;id=${transactionId};notificationId=${notification.uuid}`;
          console.log(`📱 [FCM] Sending wallet_topup FCM to ${recipientRole} with payload: ${payload}`);
          
          await fcmService.sendNotification(
            userId,
            notification.title,
            notification.content,
            {
              payload: payload,
              type: 'wallet_topup',
              to_role: recipientRole, // Tambahkan to_role untuk filtering
            }
          );
        } catch (fcmError) {
          console.error('FCM error for wallet_topup (non-blocking):', fcmError.message);
        }
      }

      console.log('✅ transferDana - Notification created successfully:', {
        uuid: notification.uuid,
        type: notification.type,
        to_user_id: notification.to_user_id,
        to_role: notification.to_role,
        from_user_id: notification.from_user_id,
        userId: userId,
        notificationId: notification.id,
        content: notification.content,
        description: description || null
      });
      
      // Verify notification was saved by querying it back
      const verifyNotification = await Notifications.findByPk(notification.id);
      if (verifyNotification) {
        console.log('✅ transferDana - Notification verified in database:', {
          id: verifyNotification.id,
          uuid: verifyNotification.uuid,
          to_user_id: verifyNotification.to_user_id,
          to_role: verifyNotification.to_role
        });
      } else {
        console.error('❌ transferDana - Notification NOT found in database after creation!');
      }

      // Emit WebSocket notification
      const io = req.app.get('io');
      if (io) {
        const notificationPayload = {
          uuid: notification.uuid,
          type: notification.type,
          title: notification.title,
          content: notification.content,
          from_role: notification.from_role,
          to_role: notification.to_role,
          from_user_id: notification.from_user_id,
          to_user_id: notification.to_user_id,
          data: notification.data,
          createdAt: notification.createdAt || notification.created_at || new Date().toISOString()
        };
        console.log('📡 transferDana - Emitting WebSocket notification to:', {
          userRoom: `user-${userId}`,
          roleRoom: 'Employee',
          payload: notificationPayload
        });
        
        // Check room sizes for debugging
        const userRoomSize = io.sockets.adapter.rooms.get(`user-${userId}`)?.size || 0;
        const roleRoomSize = io.sockets.adapter.rooms.get(recipientRole)?.size || 0;
        console.log('📡 transferDana - Room sizes:', {
          [`user-${userId}`]: userRoomSize,
          [recipientRole]: roleRoomSize
        });
        
        // Emit to specific user and role for real-time updates
        io.to(`user-${userId}`).emit('new-notification', notificationPayload);
        // Emit to role-based room (Employee or Driver)
        io.to(recipientRole).emit('new-notification', notificationPayload);
        // Also emit refresh-notifications for better real-time delivery
        io.to(`user-${userId}`).emit('refresh-notifications');
        io.to(recipientRole).emit('refresh-notifications');
        
        // Emit wallet-updated event untuk refresh wallet balance di dashboard
        io.to(`user-${userId}`).emit('wallet-updated', {
          totalWalletBalance: newBalance
        });
        io.to(recipientRole).emit('wallet-updated', {
          totalWalletBalance: newBalance
        });
        console.log(`📡 transferDana - Emitted wallet-updated event with balance: ${newBalance}`);
        
        console.log('✅ transferDana - WebSocket events emitted successfully');
      } else {
        console.warn('⚠️ transferDana - WebSocket io not available');
      }

      // Send email notification to recipient
      try {
        if (recipient && recipient.email) {
          await emailService.sendWalletTopupEmail(
            recipient.email,
            recipient.name || 'Pengguna',
            {
              amount: numericAmount,
              balanceAfter: newBalance
            }
          );
        }
      } catch (emailError) {
        console.error('[transferDana] Error sending email:', emailError);
      }
    } catch (notifError) {
      console.error('❌ transferDana - Failed to create notification:', notifError);
      // Don't fail the request if notification fails
    }

    res.json({
      success: true,
      data: {
        balance: Number(newBalance),
        transaction: {
          amount: numericAmount,
          transferProof: transferProofFiles
        }
      }
    });
  } catch (error) {
    await t.rollback();
    console.error('transferDana error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getAllWalletTransactions = async (req, res) => {
  try {
    const userRole = req.role;

    // Allow Finance, HRD, Superadmin, and Administrator
    if (userRole !== 'Finance' && userRole !== 'Human Resource Development' && userRole !== 'Superadmin' && userRole !== 'Administrator') {
      return res.status(403).json({ success: false, message: 'Akses ditolak. Hanya Finance, HRD, Superadmin, dan Administrator yang dapat mengakses' });
    }

    const transactions = await EmployeeWalletTransaction.findAll({
      where: {
        // Exclude reimburse transactions - mereka sudah ada di riwayat reimburse
        reference_type: { [Op.ne]: 'reimburse' }
      },
      include: [
        {
          model: EmployeeWallet,
          as: 'wallet',
          required: false,
          include: [
            {
              model: Users,
              as: 'user',
              required: false,
              attributes: ['uuid', 'name', 'email', 'nip']
            }
          ]
        },
        {
          model: Users,
          as: 'creator',
          required: false,
          attributes: ['uuid', 'name', 'email', 'nip']
        },
        {
          model: WalletGeneralExpense,
          as: 'generalExpense',
          required: false,
          attributes: ['uuid', 'source_type', 'category', 'description', 'amount']
        }
      ],
      order: [['created_at', 'DESC']]
    });

    // Get advance status for advance_release transactions
    const advanceUuids = transactions
      .filter(t => t.reference_type === 'advance' && t.reference_id)
      .map(t => t.reference_id);

    const advanceMap = {};
    if (advanceUuids.length > 0) {
      const advances = await AdvanceRequest.findAll({
        where: { uuid: { [Op.in]: advanceUuids } },
        attributes: ['uuid', 'status']
      });
      advances.forEach(adv => {
        advanceMap[adv.uuid] = adv.status;
      });
    }

    // Add status to transactions and parse metadata
    const transactionsWithStatus = transactions.map(transaction => {
      const transactionData = transaction.toJSON();
      if (transaction.reference_type === 'advance' && transaction.reference_id) {
        transactionData.status = advanceMap[transaction.reference_id] || null;
      }
      
      // Parse metadata if it's a string
      if (transactionData.metadata && typeof transactionData.metadata === 'string') {
        try {
          transactionData.metadata = JSON.parse(transactionData.metadata);
        } catch (e) {
          console.warn('Failed to parse metadata JSON in getAllWalletTransactions:', e);
          transactionData.metadata = {};
        }
      }
      
      // For general_expense transactions, ensure sourceType is available from WalletGeneralExpense or metadata
      if (transaction.reference_type === 'general_expense' && transaction.generalExpense) {
        const expense = transaction.generalExpense;
        if (!transactionData.metadata) {
          transactionData.metadata = {};
        }
        // Override or set sourceType from WalletGeneralExpense if not in metadata
        if (!transactionData.metadata.sourceType && expense.source_type) {
          transactionData.metadata.sourceType = expense.source_type;
        }
        // Also include category and description from WalletGeneralExpense if not in metadata
        if (!transactionData.metadata.category && expense.category) {
          transactionData.metadata.category = expense.category;
        }
        if (!transactionData.metadata.description && expense.description) {
          transactionData.metadata.description = expense.description;
        }
      }
      
      return transactionData;
    });
    
    // For transactions with advance_settlement or general_expense with advance sourceType,
    // if advance_balance is missing, calculate it from current advance balance
    // This is a fallback for old transactions that don't have advance_balance in metadata
    const transactionsWithAdvanceBalance = await Promise.all(transactionsWithStatus.map(async (transaction) => {
      const needsAdvanceBalance = 
        (transaction.transaction_type === 'advance_settlement' || 
         (transaction.reference_type === 'general_expense' && transaction.metadata?.sourceType === 'advance')) &&
        (!transaction.metadata?.advance_balance || transaction.metadata.advance_balance === 0);
      
      if (needsAdvanceBalance && transaction.wallet?.user_id) {
        // Calculate current advance balance for this user
        const userApprovedAdvances = await AdvanceRequest.findAll({
          where: {
            user_id: transaction.wallet.user_id,
            status: 'approved'
          },
          attributes: ['uuid', 'approved_amount', 'remaining_amount']
        });
        
        let currentAdvanceBalance = 0;
        userApprovedAdvances.forEach(adv => {
          const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
          currentAdvanceBalance += remaining;
        });
        
        // For old transactions, we can't know the exact balance at that time
        // So we'll use current balance as approximation
        if (!transaction.metadata) {
          transaction.metadata = {};
        }
        // Only set if we have a valid calculation and it's missing or 0
        if (currentAdvanceBalance >= 0 && (!transaction.metadata.advance_balance || transaction.metadata.advance_balance === 0)) {
          transaction.metadata.advance_balance = currentAdvanceBalance;
        }
      }
      
      return transaction;
    }));

    res.json({
      success: true,
      data: transactionsWithAdvanceBalance
    });
  } catch (error) {
    console.error('getAllWalletTransactions error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const getTransactionDetail = async (req, res) => {
  try {
    const transactionId = req.params.id;
    const userId = req.userId;
    const userRole = req.role;

    if (!userId) {
      return res.status(401).json({ success: false, message: 'Unauthorized' });
    }

    // Get transaction with wallet and user info
    const transaction = await EmployeeWalletTransaction.findByPk(transactionId, {
      include: [
        {
          model: EmployeeWallet,
          as: 'wallet',
          required: false,
          include: [
            {
              model: Users,
              as: 'user',
              required: false,
              attributes: ['uuid', 'name', 'email', 'nip'],
              include: [{
                model: Roles,
                as: 'Role',
                attributes: ['name']
              }]
            }
          ]
        }
      ]
    });

    if (!transaction) {
      return res.status(404).json({ success: false, message: 'Transaction tidak ditemukan' });
    }

    // Check access: Employee and Driver can only see their own transactions, Finance/HRD/Admin can see all
    // Use hasFinanceAccess helper if available, otherwise check manually
    const hasFinanceAccess = 
      userRole === 'Finance' || 
      userRole === 'Human Resource Development' || 
      userRole === 'Superadmin' || 
      userRole === 'Administrator';
    
    if (!hasFinanceAccess && transaction.wallet?.user_id !== userId) {
      return res.status(403).json({ success: false, message: 'Akses ditolak' });
    }

    // Only show detail for topup transactions
    if (transaction.transaction_type !== 'topup') {
      return res.status(400).json({ success: false, message: 'Detail hanya tersedia untuk transaksi top up' });
    }

    // Get finance user info from created_by
    let financeUser = null;
    if (transaction.created_by) {
      financeUser = await Users.findOne({
        where: { uuid: transaction.created_by },
        attributes: ['uuid', 'name', 'email', 'nip']
      });
    }

    // Calculate balance_before from balance_after - amount
    const balanceBefore = parseFloat(transaction.balance_after || 0) - parseFloat(transaction.amount || 0);

    // Parse metadata if it's a string (JSON field from database)
    let metadata = transaction.metadata;
    if (metadata && typeof metadata === 'string') {
      try {
        metadata = JSON.parse(metadata);
      } catch (e) {
        console.warn('Failed to parse metadata JSON:', e);
        metadata = {};
      }
    }

    const transactionData = transaction.toJSON();
    
    // Ensure user.Role is properly formatted
    if (transactionData.wallet?.user && transactionData.wallet.user.Role) {
      transactionData.wallet.user.role = transactionData.wallet.user.Role.name;
    }
    
    res.json({
      success: true,
      data: {
        ...transactionData,
        metadata: metadata || transactionData.metadata || {},
        balance_before: balanceBefore,
        finance_user: financeUser
      }
    });
  } catch (error) {
    console.error('getTransactionDetail error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
};

export const attachHelpers = {
  createOrGetWallet,
  recordWalletTransaction
};

