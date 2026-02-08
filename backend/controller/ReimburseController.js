// Import associations first to ensure they are loaded
import { Users, Pengajuan, Reimburse, EmployeeWallet, AdvanceRequest, AdvanceRequestLog } from '../models/associations.js';
import Roles from '../models/RoleModel.js';
import Mobils from '../models/MobilModels.js';
import Notifications from '../models/NotificationModel.js';
import Messages from '../models/MessageModel.js';
import { attachHelpers } from './EmployeeWalletController.js';

import { Op, QueryTypes } from 'sequelize';
import path from 'path';
import fs from 'fs';
import Sequelize from 'sequelize';
import * as fcmService from '../services/fcmService.js';
import * as emailService from '../services/emailService.js';

const { createOrGetWallet, recordWalletTransaction } = attachHelpers;

// Submit reimburse by driver (create or resubmit rejected)
const submitReimburse = async (req, res) => {
  try {
    // Debug: Log raw request data
    console.log('🔍 [submitReimburse] Raw request body:');
    console.log('  - amount:', req.body.amount, '(type:', typeof req.body.amount, ')');
    console.log('  - tripId:', req.body.tripId);
    console.log('  - userId:', req.body.userId);
    console.log('  - driverId:', req.body.driverId);
    
    const { tripId, amount, description, fuelStation, date, driverId, userId, reimburseId, sourceType, advanceId, accountNumber, bankName, accountOwnerName } = req.body;
    const submitterId = driverId || userId; // Support both Driver and Employee
    
    // Determine if this is Employee or Driver submission
    const isEmployeeSubmission = !!userId && !driverId;
    const isDriverSubmission = !!driverId;

    let normalizedSourceType = 'personal';
    // Driver dan Employee sekarang bisa pilih semua source type
    if (isEmployeeSubmission || isDriverSubmission) {
      if (sourceType && typeof sourceType === 'string') {
        const lowered = sourceType.toLowerCase();
        if (['personal', 'company_wallet', 'advance'].includes(lowered)) {
          normalizedSourceType = lowered;
        }
      }
    }
    
    
    // Normalize amount: remove thousands separators (dots) and commas, then parse
    // IMPORTANT: In Indonesian format, dot (.) is thousands separator, NOT decimal separator
    // So "50.000" means 50000, not 50.000
    // Frontend should send "50000" (already normalized), but we normalize again as safety
    
    // CRITICAL: Handle both string and number types from FormData
    // FormData should send as string, but if it's already a number, we need to handle it
    // If amount is a number and very small (< 100), it's likely incorrectly parsed (e.g., "50.000" -> 50)
    let amountStr;
    if (typeof amount === 'number') {
      // If it's already a number and very small, it's likely incorrectly parsed
      if (amount < 100) {
        return res.status(400).json({
          success: false,
          message: 'Format amount tidak valid. Nilai terlalu kecil. Pastikan mengirim sebagai string tanpa titik (contoh: "50000" bukan "50.000"). Silakan coba lagi.'
        });
      }
      // If number is >= 100, convert to string (might be valid)
      amountStr = amount.toString();
    } else {
      // Amount is string, which is correct
      amountStr = String(amount || '').trim();
    }
    
    // Remove ALL non-digit characters (dots, commas, spaces, etc.)
    // This handles cases like "50.000", "50,000", "50 000", etc.
    let normalizedAmount = amountStr.replace(/[^\d]/g, '');
    
    // Trim whitespace
    normalizedAmount = normalizedAmount.trim();
    
    console.log('🔍 [submitReimburse] Amount normalization:');
    console.log('  - Original amountStr:', amountStr, '(length:', amountStr.length, ')');
    console.log('  - After remove non-digits:', normalizedAmount, '(length:', normalizedAmount.length, ')');
    
    // CRITICAL CHECK: If normalized amount is suspiciously large, warn
    if (normalizedAmount.length > 6) {
      console.log('⚠️ [submitReimburse] WARNING: Normalized amount is very long:', normalizedAmount);
      console.log('⚠️ [submitReimburse] This might indicate incorrect parsing (e.g., "50.000" -> "50000" but should be "50000")');
      console.log('⚠️ [submitReimburse] Original amountStr was:', amountStr);
    }
    
    // Final validation: ensure it's a valid number string (only digits)
    if (!/^\d+$/.test(normalizedAmount)) {
      console.log('❌ [submitReimburse] Invalid normalized amount format:', normalizedAmount);
      return res.status(400).json({
        success: false,
        message: 'Format amount tidak valid'
      });
    }
    
    // Validate that we have a valid number string
    if (!normalizedAmount || normalizedAmount === '') {
      console.log('❌ [submitReimburse] Empty normalized amount');
      return res.status(400).json({
        success: false,
        message: 'Amount tidak boleh kosong'
      });
    }
    
    // Parse as integer (no decimals for currency in Indonesian format)
    const parsedAmount = parseInt(normalizedAmount, 10);
    
    console.log('🔍 [submitReimburse] Final parsed amount:', parsedAmount);
    console.log('  - normalizedAmount:', normalizedAmount);
    console.log('  - parsedAmount:', parsedAmount);
    console.log('  - Expected: If input was "10000", should be 10000');
    console.log('  - Actual result:', parsedAmount === 10000 ? '✅ CORRECT' : '❌ INCORRECT (got ' + parsedAmount + ')');
    
    
    // Validate required fields
    if (!tripId || !amount || !date || !submitterId) {
      return res.status(400).json({
        success: false,
        message: 'Trip ID, amount, date, and user ID are required'
      });
    }
    
    // Validate amount is a valid number
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Amount must be a valid positive number'
      });
    }

    // Check if trip exists
    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: Users, as: 'user' },
        { model: Mobils, as: 'mobil' },
        { model: Users, as: 'driver' }
      ]
    });

    if (!trip) {
      return res.status(404).json({
        success: false,
        message: 'Trip not found'
      });
    }

    // Check if submitter is driver (for driver reimburse) or employee (for employee reimburse)
    const isDriver = trip.driver_id === submitterId;
    const isEmployee = trip.user_id === submitterId;
    
    
    if (!isDriver && !isEmployee) {
      return res.status(403).json({
        success: false,
        message: 'You can only submit reimburse for your own trips'
      });
    }

    // Check if trip status is 'borrowed' (active trip)
    if (trip.status !== 'borrowed') {
      return res.status(400).json({
        success: false,
        message: 'Can only submit reimburse for active trips (borrowed status)'
      });
    }

    // Handle file uploads
    const receiptPhotos = [];
    const fuelPhotos = [];

    if (req.files) {
      // Process receipt photos
      if (req.files.receiptPhotos) {
        const receiptFiles = Array.isArray(req.files.receiptPhotos) 
          ? req.files.receiptPhotos 
          : [req.files.receiptPhotos];
        
        receiptFiles.forEach(file => {
          receiptPhotos.push({
            filename: file.filename,
            originalname: file.originalname,
            path: file.path,
            size: file.size
          });
        });
      }

      // Process fuel photos
      if (req.files.fuelPhotos) {
        const fuelFiles = Array.isArray(req.files.fuelPhotos) 
          ? req.files.fuelPhotos 
          : [req.files.fuelPhotos];
        
        fuelFiles.forEach(file => {
          fuelPhotos.push({
            filename: file.filename,
            originalname: file.originalname,
            path: file.path,
            size: file.size
          });
        });
      }
    }

    // Determine submitter: use driver_id if driver, or create a record with driver_id from trip if employee
    const reimburseDriverId = isDriver ? submitterId : trip.driver_id; // Employee submit uses trip's driver_id
    
    // Check for duplicate submission: same trip_id, driver_id, description, fuel_station, date within last 5 seconds
    // NOTE: We don't check amount because it might be incorrectly parsed (e.g., 20 vs 20000)
    // This prevents accidental double submissions (same data) but allows different reimburses for same trip
    const sequelizeInstance = req.app.get('sequelize');
    const fiveSecondsAgo = new Date(Date.now() - 5000);
    
    // Use raw query to check for duplicates within last 5 seconds (more reliable)
    let duplicateReimburse = null;
    if (sequelizeInstance) {
      try {
        const duplicateResult = await sequelizeInstance.query(
          `SELECT * FROM reimburses 
           WHERE trip_id = :tripId 
           AND driver_id = :driverId 
           AND description = :description 
           AND fuel_station = :fuelStation 
           AND date = :date 
           AND status = 'pending'
           AND created_at >= :fiveSecondsAgo
           ORDER BY created_at DESC 
           LIMIT 1`,
          {
            replacements: {
              tripId,
              driverId: reimburseDriverId,
              description: description || '',
              fuelStation: fuelStation || null,
              date: new Date(date).toISOString().slice(0, 19).replace('T', ' '),
              fiveSecondsAgo: fiveSecondsAgo.toISOString().slice(0, 19).replace('T', ' ')
            },
            type: QueryTypes.SELECT
          }
        );
        
        if (duplicateResult && duplicateResult.length > 0) {
          // Found duplicate, get full record
          duplicateReimburse = await Reimburse.findByPk(duplicateResult[0].id, {
            attributes: ['id', 'uuid', 'driver_id', 'trip_id', 'amount', 'description', 'fuel_station', 'date', 'status', 'rejection_reason', 'receipt_photos', 'fuel_photos']
          });
        }
      } catch (err) {
      }
    }
    
    let reimburse;
    let advanceRecord = null;
    let previousSourceType = null;
    let previousSourceReference = null;
    let previousWalletSnapshot = null;
    let previousAmount = 0;
    
    if (reimburseId) {
      // Resubmit: find and update existing rejected reimburse
      // For driver: check driver_id
      // For employee: check employee_id or submitted_by
      const whereClause = {
        uuid: reimburseId
      };
      
      if (isDriverSubmission) {
        whereClause.driver_id = reimburseDriverId;
      } else if (isEmployeeSubmission) {
        // Employee submission: check employee_id or submitted_by
        whereClause[Op.or] = [
          { employee_id: submitterId },
          { submitted_by: submitterId }
        ];
      } else {
        // Fallback: check both driver_id and submitted_by
        whereClause[Op.or] = [
          { driver_id: reimburseDriverId },
          { submitted_by: submitterId }
        ];
      }
      
      const existing = await Reimburse.findOne({ 
        where: whereClause,
        attributes: ['id', 'uuid', 'driver_id', 'employee_id', 'submitted_by', 'trip_id', 'amount', 'description', 'fuel_station', 'date', 'status', 'rejection_reason', 'receipt_photos', 'fuel_photos', 'source_type', 'source_reference', 'wallet_snapshot']
      });
      
      if (!existing) {
        return res.status(404).json({
          success: false,
          message: 'Reimburse tidak ditemukan atau Anda tidak memiliki akses untuk meresubmit reimburse ini'
        });
      }
      
      if (existing.status !== 'rejected') {
        return res.status(400).json({
          success: false,
          message: `Reimburse tidak dapat di-resubmit. Status saat ini: ${existing.status}`
        });
      }
      
      // Check if previous submission used wallet/advance
      // If resubmitting with same source_type, we need to handle refund first
      previousSourceType = existing.source_type;
      previousSourceReference = existing.source_reference;
      previousWalletSnapshot = existing.wallet_snapshot;
      
      // Store previous amount before update (for refund calculation)
      previousAmount = parseFloat(existing.amount || 0);
      
      // If previous submission used wallet/advance and we're resubmitting with same source,
      // we need to refund the previous deduction first
      if (previousSourceType && previousSourceType !== 'personal' && previousSourceType === normalizedSourceType) {
        // Same source type - we'll handle refund in wallet processing section
        // For now, just log it
        console.log(`[submitReimburse] Resubmitting with same source_type (${normalizedSourceType}). Previous deduction will be refunded.`);
      } else if (previousSourceType && previousSourceType !== 'personal' && normalizedSourceType !== previousSourceType) {
        // Different source type - need to refund previous and deduct new
        console.log(`[submitReimburse] Resubmitting with different source_type. Previous: ${previousSourceType}, New: ${normalizedSourceType}. Will refund previous and process new.`);
      }
      
      // Update reimburse
      console.log('🔍 [submitReimburse] Updating existing reimburse with amount:', parsedAmount, '(type:', typeof parsedAmount, ')');
        await existing.update({
        amount: parsedAmount,
          description: description || '',
          fuel_station: fuelStation || '',
          date: new Date(date),
          status: 'pending',
          rejection_reason: null,
          account_number: accountNumber || null,
          bank_name: bankName || null,
          account_owner_name: accountOwnerName || null,
          ...(receiptPhotos.length ? { receipt_photos: receiptPhotos } : {}),
          ...(fuelPhotos.length ? { fuel_photos: fuelPhotos } : {})
        });
        await existing.reload();
        console.log('🔍 [submitReimburse] Reimburse updated. Saved amount:', existing.amount, '(type:', typeof existing.amount, ')');
        reimburse = existing;
    } else if (duplicateReimburse) {
      // If there's a duplicate submission (same data within 5 seconds), UPDATE it instead of creating new
      reimburse = duplicateReimburse;
      
      // Update existing duplicate with latest data (including photos and correct amount)
      await reimburse.update({
        amount: parsedAmount, // Update with correct normalized amount
        description: description || '',
        fuel_station: fuelStation || '',
        date: new Date(date),
        receipt_photos: receiptPhotos,
        fuel_photos: fuelPhotos,
        account_number: accountNumber || null,
        bank_name: bankName || null,
        account_owner_name: accountOwnerName || null
      });
      
      
      // IMPORTANT: Skip notification creation for duplicates - we already have one
      // Just return success without creating new notification
      
      return res.json({
        success: true,
        message: 'Reimburse berhasil diupdate (duplicate detected and merged)',
        data: {
          reimburse: {
            uuid: reimburse.uuid,
            amount: reimburse.amount,
            status: reimburse.status
          }
        }
      });
      } else {
      // No duplicate found, create new reimburse
      // Multiple reimburses are allowed for same trip as long as they are different (amount/description/fuel_station/date)
      
      try {
        // Use transaction to prevent race condition duplicates
        if (sequelizeInstance) {
          reimburse = await sequelizeInstance.transaction(async (transaction) => {
            // Double-check for duplicate within transaction (prevent race condition)
            // Use raw query with FOR UPDATE lock to prevent concurrent creation
            // NOTE: Don't check amount because it might be incorrectly parsed (e.g., 20 vs 20000)
            const lockResult = await sequelizeInstance.query(
              `SELECT * FROM reimburses 
               WHERE trip_id = :tripId 
               AND driver_id = :driverId 
               AND description = :description 
               AND fuel_station = :fuelStation 
               AND date = :date 
               AND status = 'pending'
               AND created_at >= :fiveSecondsAgo
               ORDER BY created_at DESC 
               LIMIT 1
               FOR UPDATE`,
              {
                replacements: {
                  tripId,
                  driverId: reimburseDriverId,
                  description: description || '',
                  fuelStation: fuelStation || null,
                  date: new Date(date).toISOString().slice(0, 19).replace('T', ' '),
                  fiveSecondsAgo: fiveSecondsAgo.toISOString().slice(0, 19).replace('T', ' ')
                },
                type: QueryTypes.SELECT,
                transaction
              }
            );
            
            if (lockResult && lockResult.length > 0) {
              // Found duplicate within 5 seconds, update it with correct amount
              const existingDuplicate = await Reimburse.findByPk(lockResult[0].id, { transaction });
              await existingDuplicate.update({
                amount: parsedAmount, // Update with correct normalized amount
                description: description || '',
                fuel_station: fuelStation || '',
                date: new Date(date),
                receipt_photos: receiptPhotos,
                fuel_photos: fuelPhotos,
                account_number: accountNumber || null,
                bank_name: bankName || null,
                account_owner_name: accountOwnerName || null
              }, { transaction });
              return existingDuplicate;
            }
            
            // Create new reimburse within transaction
            console.log('🔍 [submitReimburse] Creating reimburse with amount:', parsedAmount, '(type:', typeof parsedAmount, ')');
            const newReimburse = await Reimburse.create({
              driver_id: reimburseDriverId,
          trip_id: tripId,
              amount: parsedAmount,  // Use parsedAmount, not parseFloat(amount)
          description: description || '',
          fuel_station: fuelStation || '',
          date: new Date(date),
          status: 'pending',
          receipt_photos: receiptPhotos,
          fuel_photos: fuelPhotos,
          account_number: accountNumber || null,
          bank_name: bankName || null,
          account_owner_name: accountOwnerName || null
            }, { transaction });
            console.log('🔍 [submitReimburse] Reimburse created. Saved amount:', newReimburse.amount, '(type:', typeof newReimburse.amount, ')');
            return newReimburse;
        });
    } else {
          // Fallback: create without transaction
      console.log('🔍 [submitReimburse] Creating reimburse (no transaction) with amount:', parsedAmount, '(type:', typeof parsedAmount, ')');
      reimburse = await Reimburse.create({
            driver_id: reimburseDriverId,
        trip_id: tripId,
            amount: parsedAmount,  // Use parsedAmount, not parseFloat(amount)
        description: description || '',
        fuel_station: fuelStation || '',
        date: new Date(date),
        status: 'pending',
        receipt_photos: receiptPhotos,
        fuel_photos: fuelPhotos,
        account_number: accountNumber || null,
        bank_name: bankName || null,
        account_owner_name: accountOwnerName || null
      });
      console.log('🔍 [submitReimburse] Reimburse created. Saved amount:', reimburse.amount, '(type:', typeof reimburse.amount, ')');
        }
      } catch (error) {
        
        // If it's a duplicate key error, try to find and return existing
        if (error.name === 'SequelizeUniqueConstraintError' || error.message.includes('Duplicate')) {
          // Don't check amount because it might be incorrectly parsed
          const existing = await Reimburse.findOne({
            where: {
              trip_id: tripId,
              driver_id: reimburseDriverId,
              description: description || '',
              fuel_station: fuelStation || null,
              date: new Date(date),
              status: 'pending'
            },
            order: [['created_at', 'DESC']]
          });
          if (existing) {
            // Update with correct amount
            await existing.update({
              amount: parsedAmount,
              receipt_photos: receiptPhotos,
              fuel_photos: fuelPhotos,
              account_number: accountNumber || null,
              bank_name: bankName || null,
              account_owner_name: accountOwnerName || null
            });
            reimburse = existing;
          } else {
            throw error;
          }
        } else {
          throw error;
        }
      }
    }

    // Get total reimburse count for this trip
    const totalReimburses = await Reimburse.count({
      where: { trip_id: tripId }
    });

    // Advance tidak perlu dipilih lagi, langsung gunakan dari balance

    // Validasi dan persiapan wallet untuk Driver dan Employee
    if (normalizedSourceType === 'company_wallet' && (isEmployeeSubmission || isDriverSubmission)) {
      await createOrGetWallet(submitterId);
    }

    let walletSnapshot = null;

    if (isEmployeeSubmission) {
      if (!reimburse.employee_id || !reimburse.submitted_by) {
        await reimburse.update({
          employee_id: submitterId,
          submitted_by: submitterId
        });
      }
    } else if (isDriverSubmission && !reimburse.submitted_by) {
      await reimburse.update({
        submitted_by: submitterId
      });
    }

    // Validasi wallet/advance untuk Driver dan Employee
    if (normalizedSourceType !== 'personal' && (isEmployeeSubmission || isDriverSubmission)) {
      const walletTransaction = await sequelizeInstance.transaction();
      try {
        const wallet = await createOrGetWallet(submitterId, walletTransaction);
        let currentBalance = parseFloat(wallet.balance);
        
        // If this is a resubmit and previous submission used wallet/advance, refund first
        // NOTE: For company_wallet, we don't need to refund because balance was never deducted on submit
        // Balance is only deducted on approve, so if rejected, balance was never changed
        if (reimburseId && previousSourceType && previousSourceType !== 'personal' && previousAmount > 0) {
          
          if (previousSourceType === 'company_wallet') {
            // NO REFUND NEEDED: Balance was never deducted on submit, only validated
            // Balance will only be deducted on approve, so if rejected, balance remains unchanged
            console.log(`[submitReimburse] Previous submission used company_wallet, but no refund needed because balance was never deducted (only validated on submit). Current balance: ${currentBalance}`);
            // currentBalance remains unchanged
          } else if (previousSourceType === 'advance') {
            // NO REFUND NEEDED: remaining_amount was never deducted on submit, only validated
            // remaining_amount will only be deducted on approve, so if rejected, remaining_amount remains unchanged
            console.log(`[submitReimburse] Previous submission used advance, but no refund needed because remaining_amount was never deducted (only validated on submit). Current advance balance unchanged.`);
            // currentBalance remains unchanged
          }
        }
        
        let newBalance = currentBalance;

        if (normalizedSourceType === 'company_wallet') {
          // Hanya validasi saldo cukup, TIDAK mengurangi saldo saat submit
          // Saldo akan dikurangi saat approve oleh Finance
          newBalance = currentBalance - parsedAmount;

          if (!wallet.allow_overdraft && newBalance < 0) {
            throw new Error('Saldo kas perusahaan tidak mencukupi');
          }

          // TIDAK mengupdate balance di sini - hanya validasi
          // Balance akan dikurangi saat approveReimburse
          console.log(`[submitReimburse] Validated company_wallet balance: ${currentBalance} - ${parsedAmount} = ${newBalance} (not deducted yet, will deduct on approve)`);

          walletSnapshot = {
            balance_before: currentBalance,
            balance_after: currentBalance // Balance belum berubah
          };
        } else if (normalizedSourceType === 'advance') {
          // Hanya validasi saldo advance cukup, TIDAK mengurangi remaining_amount saat submit
          // remaining_amount akan dikurangi saat approve oleh Finance
          const approvedAdvances = await AdvanceRequest.findAll({
            where: {
              user_id: submitterId,
              status: 'approved'
            },
            transaction: walletTransaction,
            lock: walletTransaction.LOCK.UPDATE
          });

          let totalAdvanceBalance = 0;
          approvedAdvances.forEach(adv => {
            const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
            totalAdvanceBalance += remaining;
          });

          if (totalAdvanceBalance < parsedAmount) {
            throw new Error('Saldo advance tidak mencukupi');
          }

          // TIDAK mengupdate remaining_amount di sini - hanya validasi
          // remaining_amount akan dikurangi saat approveReimburse
          console.log(`[submitReimburse] Validated advance balance: ${totalAdvanceBalance} >= ${parsedAmount} (not deducted yet, will deduct on approve)`);

          // Untuk advance, balanceAfter tetap menggunakan currentBalance (tidak mengubah wallet balance)
          newBalance = currentBalance;

          walletSnapshot = {
            balance_before: currentBalance,
            balance_after: newBalance // Wallet balance tidak berubah untuk advance
          };
        }

        await reimburse.update({
          source_type: normalizedSourceType,
          source_reference: null, // Tidak perlu track advance tertentu lagi
          wallet_snapshot: walletSnapshot
        }, { transaction: walletTransaction });

        await walletTransaction.commit();
      } catch (walletError) {
        await walletTransaction.rollback();
        console.error('Wallet operation error:', walletError);
        return res.status(400).json({
          success: false,
          message: walletError.message || 'Gagal memproses saldo kas perusahaan'
        });
      }
    } else {
      await reimburse.update({
        source_type: normalizedSourceType,
        source_reference: null // Tidak perlu track advance tertentu lagi
      });
    }

    // If this is a resubmission (reimburseId provided), delete old rejected notifications
    if (reimburseId) {
      try {
        if (sequelizeInstance) {
          // Use raw query to find notifications
          const oldNotifications = await sequelizeInstance.query(
            `SELECT * FROM notifications 
             WHERE type = 'reimburse_rejected' 
             AND to_user_id = :userId
             AND data LIKE :searchPattern`,
            {
              replacements: { 
                userId: submitterId,
                searchPattern: `%"reimburse_id":"${reimburseId}"%` 
              },
              type: QueryTypes.SELECT
            }
          );
          
          if (oldNotifications && oldNotifications.length > 0) {
            const notificationUuids = oldNotifications.map(n => n.uuid);
            await Notifications.destroy({
          where: {
                uuid: {
                  [Op.in]: notificationUuids
            }
          }
        });
        
            // Emit notification-deleted events to submitter
            const io = req.app.get('io');
        if (io) {
              oldNotifications.forEach(notif => {
                io.to(`user-${submitterId}`).emit('notification-deleted', { uuid: notif.uuid });
              });
            }
          }
        }
      } catch (error) {
      }

      try {
        const possibleRecipients = [submitterId];
        if (trip.user_id && !possibleRecipients.includes(trip.user_id)) {
          possibleRecipients.push(trip.user_id);
        }
        if (trip.driver_id && !possibleRecipients.includes(trip.driver_id)) {
          possibleRecipients.push(trip.driver_id);
        }

        const messagesToDelete = await Messages.findAll({
            where: {
            type: 'reject_feedback',
            to_user_id: {
              [Op.in]: possibleRecipients
            },
              data: {
                [Op.like]: `%"reimburse_id":"${reimburseId}"%`
              }
            }
          });
          
        if (messagesToDelete.length > 0) {
          const messageUuids = messagesToDelete.map(msg => msg.uuid);
          // Mark messages as read instead of deleting (don't delete, only remove badge)
          await Messages.update(
            { is_read: true },
            {
              where: {
                uuid: {
                  [Op.in]: messageUuids
                }
              }
            }
          );

          const io = req.app.get('io');
          if (io) {
            for (const message of messagesToDelete) {
              // Parse message data to get reimburse_id
              let messageData = {};
              try {
                messageData = typeof message.data === 'string' ? JSON.parse(message.data) : (message.data || {});
              } catch (e) {
                console.warn('[submitReimburse] Failed to parse message data:', e);
              }
              
              const updateEventData = { 
                uuid: message.uuid,
                reimburse_id: messageData.reimburse_id || reimburseId,
                type: message.type,
                is_read: true
              };
              
              console.log(`[submitReimburse] Emitting message-updated to user-${message.to_user_id}:`, updateEventData);
              
              io.to(`user-${message.to_user_id}`).emit('message-updated', updateEventData);
              
              // Also emit to role-based room
              try {
                // Determine role
                let recipientRole = 'Employee'; // Default
                const userWithRole = await Users.findOne({
                  where: { uuid: message.to_user_id },
                  include: [{
                    model: require('../models/RoleModels.js').default,
                    as: 'Role',
                    attributes: ['name']
                  }],
                  attributes: ['uuid']
                });
                if (userWithRole?.Role) {
                  recipientRole = userWithRole.Role.name;
                }
                
                io.to(recipientRole).emit('message-updated', updateEventData);
                console.log(`[submitReimburse] Also emitted message-updated to role ${recipientRole}`);
              } catch (roleErr) {
                console.warn('[submitReimburse] Failed to emit to role-based room:', roleErr?.message || roleErr);
              }
            }
          }
        }
      } catch (error) {
      }
    }

    // Determine submitter role and name
    const submitterRole = isDriver ? 'Driver' : 'Employee';
    // Get actual names, avoid "Unknown" if possible
    const driverName = trip.driver?.name || null;
    const employeeName = trip.user?.name || null;
    const submitterName = isDriver ? (driverName || 'Driver') : (employeeName || 'Employee');
    
    // Check if notification already exists for this reimburse to prevent duplicates
    const sequelize = req.app.get('sequelize');
    
    if (!sequelize) {
      return res.status(500).json({
        success: false,
        message: 'Database connection error'
      });
    }
    
    // Delete any existing notifications for this reimburse to prevent duplicates
    // This must happen BEFORE creating new notification to prevent race conditions
    try {
      // Find all existing reimburse_submitted notifications for this reimburse
      // Use multiple query patterns to catch all possible formats
      const existingNotifications = await Notifications.findAll({
        where: {
      type: 'reimburse_submitted',
      to_role: 'Finance',
          [Op.or]: [
            {
              data: {
                [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%reimburse_id":"${reimburse.uuid}"%`
              }
            },
            {
              data: {
                [Op.like]: `%"reimburse_id": "${reimburse.uuid}"%`
              }
            }
          ]
        }
      });
          
      if (existingNotifications && existingNotifications.length > 0) {
        const notificationUuids = existingNotifications.map(n => n.uuid);
        
        // Mark old notifications as read (don't delete, only remove badge)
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
        const io = req.app.get('io');
        if (io) {
          existingNotifications.forEach(notif => {
            io.to('Finance').emit('notification-updated', { 
              uuid: notif.uuid,
              is_read: true
            });
          });
          io.to('Finance').emit('refresh-notifications');
        }
        
        console.log(`[submitReimburse] Marked ${updatedCount} existing reimburse_submitted notifications as read for reimburse ${reimburse.uuid}`);
      }
    } catch (error) {
      console.warn('[submitReimburse] Failed to delete existing notifications:', error?.message || error);
      // Continue anyway, don't block notification creation
    }

    // Create new notification
    // CRITICAL: Ensure type is always set and not null/empty
    let notification;
    const notificationData = {
      type: 'reimburse_submitted', // MUST be set - required field
      title: 'Pengajuan Reimburse Baru',
      content: `${submitterRole} ${submitterName} mengajukan reimburse ke-${totalReimburses} sebesar Rp ${parsedAmount.toLocaleString('id-ID')} untuk perjalanan ${trip.mobil?.no_polisi || 'Unknown'}`,
      from_role: submitterRole || null,
      to_role: 'Finance', // MUST be set for role-based notification
      from_user_id: submitterId || null,
      to_user_id: null, // For role-based notification
      is_read: false, // Explicitly set as unread for new notification
      data: {
        reimburse_id: reimburse.uuid,
        trip_id: tripId,
        amount: parsedAmount,
        submitter_name: submitterName,
        submitter_role: submitterRole,
        driver_name: driverName,
        employee_name: employeeName,
        reimburse_count: totalReimburses,
        description: description || 'Tidak ada keterangan'
      }
    };
    
    // Validate notification data before creating
    if (!notificationData.type || notificationData.type.trim() === '') {
      console.error('[submitReimburse] ❌ CRITICAL: Notification type is empty!');
      throw new Error('Notification type cannot be empty');
    }
    
    if (!notificationData.to_role || notificationData.to_role.trim() === '') {
      console.error('[submitReimburse] ❌ CRITICAL: Notification to_role is empty!');
      throw new Error('Notification to_role cannot be empty');
    }
    
    // Create notification (following pattern from new_request and return_approved)
    // Notifications.create() already saves to database automatically
    // Moved outside try-catch to ensure it's always executed
    console.log(`[submitReimburse] Creating notification with data:`, {
      type: notificationData.type,
      to_role: notificationData.to_role,
      to_user_id: notificationData.to_user_id,
      title: notificationData.title
    });
    
    try {
      notification = await Notifications.create(notificationData);
      console.log(`[submitReimburse] ✅ Notification.create() completed, UUID: ${notification.uuid}`);
    } catch (createError) {
      console.error('[submitReimburse] ❌ ERROR creating notification:', {
        name: createError.name,
        message: createError.message,
        stack: createError.stack
      });
      if (createError.name === 'SequelizeValidationError') {
        console.error('[submitReimburse] Validation errors:', createError.errors);
      }
      // Don't throw - continue without notification rather than failing entire request
      notification = null;
    }
    
    // Convert notification to JSON format for easier access
    let savedNotification = null;
    if (notification) {
      savedNotification = notification.toJSON ? notification.toJSON() : notification;
      
      console.log(`[submitReimburse] ✅ Created reimburse_submitted notification ${savedNotification.uuid} for reimburse ${reimburse?.uuid || 'unknown'}`);
      console.log(`[submitReimburse] Notification details (saved):`, {
        uuid: savedNotification.uuid,
        type: savedNotification.type,
        to_role: savedNotification.to_role,
        to_user_id: savedNotification.to_user_id,
        title: savedNotification.title,
        from_role: savedNotification.from_role,
        from_user_id: savedNotification.from_user_id
      });

      // Send email notification to submitter
      try {
        const submitterUser = await Users.findOne({
          where: { uuid: submitterId },
          attributes: ['email', 'name']
        });
        if (submitterUser && submitterUser.email) {
          const tripInfo = trip?.mobil ? `${trip.mobil.tipe || trip.mobil.nama || ''} - ${trip.mobil.no_polisi || ''}`.trim() : 'Tidak ada informasi';
          await emailService.sendReimburseSubmittedEmail(
            submitterUser.email,
            submitterUser.name || 'Pengguna',
            {
              amount: parsedAmount,
              tripInfo: tripInfo,
              description: description || 'Tidak ada deskripsi'
            }
          );
        }
      } catch (emailError) {
        console.error('[submitReimburse] Error sending email:', emailError);
        // Don't fail the request if email fails
      }
      
      // Immediately verify it was saved correctly by querying database
      try {
        const verifyNotification = await Notifications.findOne({
          where: { uuid: savedNotification.uuid },
          raw: true // Get raw data to see exactly what's in database
        });
        if (verifyNotification) {
          console.log(`[submitReimburse] ✅ Verified in DB (immediate):`, {
            uuid: verifyNotification.uuid,
            type: verifyNotification.type,
            to_role: verifyNotification.to_role,
            to_user_id: verifyNotification.to_user_id,
            title: verifyNotification.title
          });
        } else {
          console.error(`[submitReimburse] ❌ CRITICAL ERROR: Notification ${savedNotification.uuid} NOT FOUND in database immediately after create!`);
        }
      } catch (verifyErr) {
        console.error('[submitReimburse] Failed to verify notification:', verifyErr?.message || verifyErr);
      }
    } else {
      console.error('[submitReimburse] ❌ Notification was not created!');
    }
    
    // Only proceed with safety net and emit if notification was created
    if (notification && savedNotification) {

      // Safety net: remove any duplicate reimburse_submitted notifications that might exist
      // This is a backup check in case duplicates were created due to race conditions
      // IMPORTANT: Only delete OLDER notifications, never the one we just created
      try {
        const duplicateNotifications = await Notifications.findAll({
          where: {
            type: 'reimburse_submitted',
            to_role: 'Finance',
            uuid: {
              [Op.ne]: notification.uuid  // Exclude the notification we just created
            },
            [Op.or]: [
              {
                data: {
                  [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
                }
              },
              {
                data: {
                  [Op.like]: `%reimburse_id":"${reimburse.uuid}"%`
                }
              },
              {
                data: {
                  [Op.like]: `%"reimburse_id": "${reimburse.uuid}"%`
                }
              }
            ]
          }
        });

        if (duplicateNotifications && duplicateNotifications.length > 0) {
          const duplicateUuids = duplicateNotifications.map(n => n.uuid);
          // Mark duplicates as read instead of deleting (don't delete, only remove badge)
          const updatedCount = await Notifications.update(
            { is_read: true },
            {
              where: {
                uuid: {
                  [Op.in]: duplicateUuids
                }
              }
            }
          );

          const io = req.app.get('io');
          if (io) {
            duplicateUuids.forEach(uuid => {
              io.to('Finance').emit('notification-updated', { 
                uuid,
                is_read: true
              });
            });
            io.to('Finance').emit('refresh-notifications');
          }
          
          console.log(`[submitReimburse] Safety net: Marked ${updatedCount} duplicate reimburse_submitted notifications as read for reimburse ${reimburse.uuid}`);
          console.log(`[submitReimburse] ✅ Kept notification ${notification.uuid} (newest) as unread`);
        } else {
          console.log(`[submitReimburse] ✅ No duplicate notifications found, keeping ${notification.uuid}`);
        }
      } catch (dupErr) {
        console.warn('[submitReimburse] Failed to clean duplicate reimburse_submitted notifications:', dupErr?.message || dupErr);
      }
      
      // Verify notification exists in database (using raw query to see exact DB values)
      try {
        const verifyNotification = await Notifications.findOne({
          where: { uuid: savedNotification.uuid },
          raw: true // Get raw data to see exactly what's in database
        });
        if (verifyNotification) {
          console.log(`[submitReimburse] ✅ Verified in DB (raw):`, {
            uuid: verifyNotification.uuid,
            type: verifyNotification.type,
            to_role: verifyNotification.to_role,
            to_user_id: verifyNotification.to_user_id,
            title: verifyNotification.title
          });
        } else {
          console.error(`[submitReimburse] ❌ ERROR: Notification ${savedNotification.uuid} NOT FOUND in database!`);
        }
      } catch (verifyErr) {
        console.error('[submitReimburse] Failed to verify notification:', verifyErr?.message || verifyErr);
      }
      
      // Emit real-time notification to Finance (only if notification was created)
      // Following pattern from new_request: create fresh payload from notificationData
      const io = req.app.get('io');
      if (io && savedNotification) {
        // Create payload from original notificationData (following new_request pattern)
        const notificationPayload = {
          uuid: savedNotification.uuid,
          type: savedNotification.type,
          title: savedNotification.title,
          content: savedNotification.content,
          from_role: savedNotification.from_role,
          to_role: savedNotification.to_role,
          from_user_id: savedNotification.from_user_id,
          to_user_id: savedNotification.to_user_id,
          data: notificationData.data, // Use original data object
          createdAt: savedNotification.createdAt || savedNotification.created_at || new Date().toISOString()
        };
        
        console.log(`[submitReimburse] Emitting notification to Finance:`, {
          uuid: notificationPayload.uuid,
          type: notificationPayload.type,
          to_role: notificationPayload.to_role,
          to_user_id: notificationPayload.to_user_id
        });
        
        io.to('Finance').emit('new-notification', notificationPayload);
      }
      
      // Send FCM notification untuk Finance (untuk saat app closed/background)
      // Karena reimburse_submitted adalah role-based (to_role: 'Finance'), kita perlu kirim ke semua Finance users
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
          
          // Build payload untuk navigation ke reimburse_detail
          const payload = `target=reimburse_detail;id=${reimburse.uuid};notificationId=${savedNotification.uuid}`;
          console.log(`📱 [FCM] Sending reimburse_submitted FCM to Finance with payload: ${payload}`);
          
          const userIds = financeUsers.map(u => u.uuid).filter(Boolean);
          if (userIds.length > 0) {
            await fcmService.sendNotificationToMultiple(
              userIds,
              savedNotification.title,
              savedNotification.content,
              {
                payload: payload,
                type: 'reimburse_submitted',
                to_role: 'Finance', // Tambahkan to_role untuk filtering
              }
            );
          }
        }
      } catch (fcmError) {
        console.error('FCM error for reimburse_submitted (non-blocking):', fcmError.message);
      }
    } else {
      console.error('[submitReimburse] ⚠️ WARNING: Cannot emit notification - notification was not created!');
    }

    // Send real-time notification to Driver (no database storage)
    const driverNotificationData = {
      uuid: `driver-confirm-${Date.now()}`,
      type: 'reimburse_confirmed',
      title: 'Reimburse Terkirim',
      content: `Pengajuan reimburse ke-${totalReimburses} sebesar Rp ${parsedAmount.toLocaleString('id-ID')} berhasil dikirim ke Finance untuk review.`,
      from_role: 'System',
      to_role: submitterRole,
      from_user_id: null,
      to_user_id: submitterId,
      data: {
        reimburse_id: reimburse.uuid,
        trip_id: tripId,
          amount: parsedAmount,
        reimburse_count: totalReimburses
      }
    };

    // Emit moved inside if (notification) block above - removed duplicate

    // Also emit reimburse update to Finance dashboard (independent of notification)
    try {
    const io = req.app.get('io');
    if (io) {
        // Emit reimburse update to Finance
        if (reimburse) {
      io.to('Finance').emit('new-reimburse', {
        reimburse: {
              uuid: reimburse?.uuid || null,
              amount: reimburse?.amount || parsedAmount,
              status: reimburse?.status || 'pending',
              date: reimburse?.date || date,
          driver: {
                name: trip?.driver?.name || driverName || 'Unknown'
          },
          trip: {
                uuid: trip?.uuid || tripId,
            mobil: {
                  no_polisi: trip?.mobil?.no_polisi || 'Unknown'
            }
          }
        }
      });

      // Emit reimburse-submitted event for real-time updates
      io.to('Finance').emit('reimburse-submitted', {
            reimburse_id: reimburse?.uuid || null,
            status: reimburse?.status || 'pending',
            amount: reimburse?.amount || parsedAmount
          });
        }

        // Send confirmation notification to submitter (Driver or Employee)
        io.to(submitterId).emit('new-notification', driverNotificationData);
      }
    } catch (emitError) {
      console.warn('[submitReimburse] Failed to emit WebSocket events:', emitError?.message || emitError);
      // Don't throw - WebSocket emit failures shouldn't break the request
    }

      // Send info notification to Employee (peminjam mobil) if exists
      // Only send if trip exists and user_id is different from submitter
      try {
        if (trip && trip.user_id && trip.user_id !== submitterId && !isEmployeeSubmission && reimburse) {
          const io = req.app.get('io');
          if (io) {
        io.to(trip.user_id).emit('new-notification', {
          uuid: `employee-info-${Date.now()}`,
          type: 'reimburse_info',
          title: 'Info Reimburse Perjalanan',
              content: `${submitterRole === 'Driver' ? 'Driver' : submitterName} mengajukan reimburse ke-${totalReimburses} sebesar Rp ${parsedAmount.toLocaleString('id-ID')} untuk perjalanan Anda dengan mobil ${trip?.mobil?.no_polisi || 'Unknown'}`,
          from_role: 'System',
          to_role: 'Employee',
          from_user_id: null,
          to_user_id: trip.user_id,
          data: {
                reimburse_id: reimburse?.uuid || null,
            trip_id: tripId,
                amount: parsedAmount,  // Use parsedAmount (already normalized)
                driver_name: driverName || trip?.driver?.name || null,
                submitter_name: submitterName,
                submitter_role: submitterRole,
            reimburse_count: totalReimburses
          },
          createdAt: new Date().toISOString()
        });
      }
        }
      } catch (tripError) {
        console.warn('[submitReimburse] Failed to send info notification to employee:', tripError?.message || tripError);
        // Don't throw - this is optional notification
      }

    // Send success response
    try {
      // Ensure reimburse object exists and is loaded
      if (!reimburse) {
        console.error('[submitReimburse] ERROR: reimburse object is null/undefined before sending response');
        return res.status(500).json({
          success: false,
          message: 'Reimburse berhasil dibuat tapi terjadi error saat mengambil data',
          error: 'Reimburse object is null'
        });
      }
      
      // Reload reimburse to ensure we have latest data (especially after update)
      try {
        await reimburse.reload();
      } catch (reloadError) {
        console.warn('[submitReimburse] Failed to reload reimburse, using existing data:', reloadError?.message);
        // Continue with existing data
      }
      
      // Ensure all required fields exist before sending response
      const responseData = {
      success: true,
      message: 'Reimburse submitted successfully',
      data: {
          uuid: reimburse?.uuid || null,
          amount: reimburse?.amount || parsedAmount,
          status: reimburse?.status || 'pending',
          date: reimburse?.date || date
        }
      };
      
      console.log('[submitReimburse] Sending success response:', responseData);
      
      // Check if response already sent
      if (res.headersSent) {
        console.warn('[submitReimburse] Response already sent, skipping');
        return;
      }
      
      res.status(201).json(responseData);
    } catch (responseError) {
      console.error('[submitReimburse] Failed to send response:', responseError?.message || responseError);
      console.error('[submitReimburse] Response error stack:', responseError?.stack);
      // If response already sent, don't try to send error response
      if (!res.headersSent) {
        res.status(500).json({
          success: false,
          message: 'Reimburse berhasil dibuat tapi terjadi error saat mengirim response',
          error: process.env.NODE_ENV === 'development' ? responseError.message : 'Internal server error'
        });
      } else {
        console.warn('[submitReimburse] Cannot send error response - headers already sent');
      }
    }

  } catch (error) {
    
    // Handle specific database errors
    if (error.name === 'SequelizeValidationError') {
      return res.status(400).json({
        success: false,
        message: 'Validation error: ' + error.errors.map(e => e.message).join(', ')
      });
    }
    
    if (error.name === 'SequelizeForeignKeyConstraintError') {
      return res.status(400).json({
        success: false,
        message: 'Invalid trip or driver reference'
      });
    }
    
    if (error.name === 'SequelizeDatabaseError') {
      return res.status(500).json({
        success: false,
        message: 'Database error: ' + (process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'),
        error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
      });
    }
    
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengirim reimburse',
      error: process.env.NODE_ENV === 'development' ? error.message : 'Internal server error'
    });
  }
};

// Get reimburse statistics for Finance dashboard
const getReimburseStats = async (req, res) => {
  try {
    const pendingReimburse = await Reimburse.count({ where: { status: 'pending' } });
    const approvedReimburse = await Reimburse.count({ where: { status: 'approved' } });
    const totalReimburse = approvedReimburse;
    
    // Calculate total using approved_amount if available, otherwise use amount
    const sequelize = req.app.get('sequelize');
    let totalAmount = 0;
    
    if (sequelize) {
      try {
        // Try to get approved_amount column
        const results = await sequelize.query(
          `SELECT 
            SUM(COALESCE(approved_amount, amount)) as total
           FROM reimburses 
           WHERE status = 'approved'`,
          {
            type: QueryTypes.SELECT
          }
        );
        
        if (results && results.length > 0 && results[0].total) {
          totalAmount = parseFloat(results[0].total);
        } else {
          // Fallback: use amount
    const totalAmountResult = await Reimburse.findOne({
      attributes: [
        [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
      ],
      where: { status: 'approved' }
    });
          totalAmount = totalAmountResult?.dataValues?.total || 0;
        }
      } catch (err) {
        // Column doesn't exist, use amount
        const totalAmountResult = await Reimburse.findOne({
          attributes: [
            [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
          ],
          where: { status: 'approved' }
        });
        totalAmount = totalAmountResult?.dataValues?.total || 0;
      }
    } else {
      // Fallback: use amount
      const totalAmountResult = await Reimburse.findOne({
        attributes: [
          [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
        ],
        where: { status: 'approved' }
      });
      totalAmount = totalAmountResult?.dataValues?.total || 0;
    }

    res.json({
      success: true,
      data: {
      totalReimburse,
      pendingReimburse,
      approvedReimburse,
      totalAmount: parseFloat(totalAmount)
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get reimburse statistics for year with monthly/period data for chart
const getReimburseYearStats = async (req, res) => {
  try {
    const sequelize = req.app.get('sequelize');
    
    // Get current year
    const currentYear = new Date().getFullYear();
    const startOfYear = new Date(currentYear, 0, 1);
    const endOfYear = new Date(currentYear, 11, 31, 23, 59, 59);
    
    // Calculate total amount for current year (all approved reimburses)
    let totalAmount = 0;
    let chartData = [];
    
    if (sequelize) {
      try {
        // Get total amount for current year (all approved reimburses, regardless of when they were created)
        // Use updated_at to get when they were approved
        const totalResults = await sequelize.query(
          `SELECT 
            SUM(COALESCE(approved_amount, amount)) as total
           FROM reimburses 
           WHERE status = 'approved'`,
          {
            type: QueryTypes.SELECT
          }
        );
        
        if (totalResults && totalResults.length > 0 && totalResults[0].total) {
          totalAmount = parseFloat(totalResults[0].total);
        }
        
        // Get monthly data for chart (based on when reimburse was approved - updated_at)
        const monthlyResults = await sequelize.query(
          `SELECT 
            DATE_FORMAT(updated_at, '%Y-%m') as month,
            SUM(COALESCE(approved_amount, amount)) as total
           FROM reimburses 
           WHERE status = 'approved'
           AND DATE(updated_at) >= :startDate
           AND DATE(updated_at) <= :endDate
           GROUP BY DATE_FORMAT(updated_at, '%Y-%m')
           ORDER BY month ASC`,
          {
            replacements: { 
              startDate: startOfYear.toISOString().split('T')[0],
              endDate: endOfYear.toISOString().split('T')[0]
            },
            type: QueryTypes.SELECT
          }
        );
        
        // Format chart data
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const monthMap = {};
        
        // Initialize all months with 0
        for (let i = 0; i < 12; i++) {
          const monthKey = `${currentYear}-${String(i + 1).padStart(2, '0')}`;
          monthMap[monthKey] = {
            month: monthNames[i],
            total: 0
          };
        }
        
        // Fill in actual data
        monthlyResults.forEach(row => {
          if (monthMap[row.month]) {
            monthMap[row.month].total = parseFloat(row.total) || 0;
          }
        });
        
        // Convert to array format for chart
        chartData = Object.values(monthMap);
        
        // If no data, return empty array with current month structure
        if (chartData.length === 0 || chartData.every(d => d.total === 0)) {
          const currentMonth = new Date().getMonth();
          chartData = monthNames.map((name, index) => ({
            month: name,
            total: index <= currentMonth ? 0 : 0
          }));
        }
        
      } catch (err) {
        // Fallback: use amount column (all approved reimburses)
        const totalAmountResult = await Reimburse.findOne({
          attributes: [
            [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
          ],
          where: { 
            status: 'approved'
          }
        });
        totalAmount = totalAmountResult?.dataValues?.total || 0;
        
        // Get monthly data using Sequelize (based on updated_at when approved)
        const monthlyData = await Reimburse.findAll({
          attributes: [
            [Reimburse.sequelize.fn('DATE_FORMAT', Reimburse.sequelize.col('updated_at'), '%Y-%m'), 'month'],
            [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
          ],
          where: { 
            status: 'approved',
            updated_at: {
              [Op.gte]: startOfYear,
              [Op.lte]: endOfYear
            }
          },
          group: [Reimburse.sequelize.fn('DATE_FORMAT', Reimburse.sequelize.col('updated_at'), '%Y-%m')],
          order: [[Reimburse.sequelize.fn('DATE_FORMAT', Reimburse.sequelize.col('updated_at'), '%Y-%m'), 'ASC']],
          raw: true
        });
        
        const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        const monthMap = {};
        
        for (let i = 0; i < 12; i++) {
          const monthKey = `${currentYear}-${String(i + 1).padStart(2, '0')}`;
          monthMap[monthKey] = {
            month: monthNames[i],
            total: 0
          };
        }
        
        monthlyData.forEach(row => {
          if (monthMap[row.month]) {
            monthMap[row.month].total = parseFloat(row.total) || 0;
          }
        });
        
        chartData = Object.values(monthMap);
      }
    } else {
      // Fallback without sequelize
      totalAmount = 0;
      chartData = [];
    }
    
    // Get date range for display (first and last approved reimburse this year)
    let dateRange = '';
    if (sequelize) {
      try {
        const dateResults = await sequelize.query(
          `SELECT 
            MIN(DATE(updated_at)) as firstDate,
            MAX(DATE(updated_at)) as lastDate
           FROM reimburses 
           WHERE status = 'approved'
           AND DATE(updated_at) >= :startDate
           AND DATE(updated_at) <= :endDate`,
          {
            replacements: { 
              startDate: startOfYear.toISOString().split('T')[0],
              endDate: endOfYear.toISOString().split('T')[0]
            },
            type: QueryTypes.SELECT
          }
        );
        
        if (dateResults && dateResults.length > 0 && dateResults[0].firstDate) {
          const firstDate = new Date(dateResults[0].firstDate);
          const lastDate = new Date(dateResults[0].lastDate);
          const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
          const firstMonth = monthNames[firstDate.getMonth()];
          const lastMonth = monthNames[lastDate.getMonth()];
          const firstDay = firstDate.getDate();
          const lastDay = lastDate.getDate();
          dateRange = `${firstMonth} ${firstDay} - ${lastMonth} ${lastDay}`;
        } else {
          dateRange = `${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })} - ${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })}`;
        }
      } catch (err) {
        dateRange = `${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })} - ${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })}`;
      }
    }

    res.json({
      success: true,
      data: {
        totalAmount: parseFloat(totalAmount),
        chartData: chartData,
        dateRange: dateRange || `${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })} - ${new Date().toLocaleDateString('id-ID', { month: 'long', day: 'numeric' })}`,
        year: currentYear
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get reimburse detail by ID
const getReimburseDetail = async (req, res) => {
  try {
    const { id } = req.params;
    
    const reimburse = await Reimburse.findOne({
      where: { uuid: id },
      attributes: [
        'id',
        'uuid',
        'driver_id',
        'employee_id',
        'submitted_by',
        'trip_id',
        'amount',
        'description',
        'fuel_station',
        'date',
        'status',
        'rejection_reason',
        'receipt_photos',
        'fuel_photos',
        'source_type',
        'source_reference',
        'wallet_snapshot',
        'account_number',
        'bank_name',
        'account_owner_name',
        'created_at',
        'updated_at'
      ]
    });
    
    if (!reimburse) {
      return res.status(404).json({
        success: false,
        message: 'Reimburse tidak ditemukan'
      });
    }
    
    // Get driver info
    const driver = await Users.findOne({
      where: { uuid: reimburse.driver_id },
      attributes: ['uuid', 'name', 'email']
    });

    // Get trip info with employee info
    let trip = null;
    if (reimburse.trip_id) {
      try {
        trip = await Pengajuan.findOne({
          where: { uuid: reimburse.trip_id },
          include: [
            { 
              model: Users, 
              as: 'user',
              attributes: ['uuid', 'name', 'email']
            },
            {
              model: Mobils,
              as: 'mobil',
              attributes: ['no_polisi', 'merk', 'nama', 'tipe']
            },
            {
              model: Users,
              as: 'driver',
              attributes: ['uuid', 'name', 'email']
            }
          ]
        });
      } catch (tripError) {
        console.error('❌ [getReimburseDetail] Error fetching trip:', tripError);
        // Continue without trip data if there's an error
        trip = null;
      }
    }

    // Determine who submitted this reimburse (check from notification data)
    let submitterName = null;
    let submitterRole = null;
    try {
      const notification = await Notifications.findOne({
        where: {
          type: 'reimburse_submitted',
          data: {
            [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
          }
        },
        order: [['createdAt', 'DESC']],
        limit: 1
      });
      
      if (notification && notification.data) {
        const data = typeof notification.data === 'string' ? JSON.parse(notification.data) : notification.data;
        submitterName = data.submitter_name || null;
        submitterRole = data.submitter_role || null;
      }
    } catch (err) {
    }

    // Fallback: if no submitter info, determine from source_type, employee_id, submitted_by, or driver_id
    if (!submitterName && trip) {
      // Priority 1: Check source_type - if company_wallet or advance, it's Employee
      if (reimburse.source_type === 'company_wallet' || reimburse.source_type === 'advance') {
        submitterRole = 'Employee';
        submitterName = trip.user?.name || null;
      }
      // Priority 2: Check employee_id or submitted_by - if exists, it's Employee
      else if (reimburse.employee_id || reimburse.submitted_by) {
        const submitterId = reimburse.employee_id || reimburse.submitted_by;
        // Check if submitter is the employee (trip.user_id)
        if (submitterId === trip.user_id) {
          submitterRole = 'Employee';
          submitterName = trip.user?.name || null;
        } else {
          // Check if submitter is the driver
          if (submitterId === trip.driver_id || submitterId === reimburse.driver_id) {
        submitterRole = 'Driver';
        submitterName = driver?.name || trip.driver?.name || null;
          } else {
            // Try to get submitter info from Users table
            const submitter = await Users.findOne({
              where: { uuid: submitterId },
              attributes: ['uuid', 'name', 'email']
            });
            if (submitter) {
              // Determine role by checking if it's the employee or driver
              if (submitterId === trip.user_id) {
                submitterRole = 'Employee';
              } else if (submitterId === trip.driver_id || submitterId === reimburse.driver_id) {
                submitterRole = 'Driver';
              } else {
                submitterRole = 'Employee'; // Default to Employee if can't determine
              }
              submitterName = submitter.name;
            }
          }
        }
      }
      // Priority 3: Check if driver_id matches trip driver_id (Driver submitted)
      else if (reimburse.driver_id === trip.driver_id) {
        submitterRole = 'Driver';
        submitterName = driver?.name || trip.driver?.name || null;
      }
      // Priority 4: Default to Employee (trip.user_id)
      else if (trip.user_id) {
        submitterRole = 'Employee';
        submitterName = trip.user?.name || null;
      }
    }

    // Try to get approved_amount, partial_approval_reason, and transfer_proof if columns exist
    let approvedAmount = null;
    let partialApprovalReason = null;
    let transferProof = null;
    let transferProofUploadedAt = null;
    try {
      const sequelize = req.app.get('sequelize');
      if (sequelize) {
        const results = await sequelize.query(
          `SELECT approved_amount, partial_approval_reason, transfer_proof, transfer_proof_uploaded_at FROM reimburses WHERE uuid = :uuid LIMIT 1`,
          {
            replacements: { uuid: id },
            type: QueryTypes.SELECT
          }
        );
        if (results && results.length > 0) {
          approvedAmount = results[0].approved_amount;
          partialApprovalReason = results[0].partial_approval_reason;
          transferProof = results[0].transfer_proof;
          transferProofUploadedAt = results[0].transfer_proof_uploaded_at;
        }
      }
    } catch (err) {
      // Columns don't exist yet, try to get from notification data
      try {
        const approvedNotification = await Notifications.findOne({
          where: {
            type: 'reimburse_approved_with_proof',
            data: {
              [Op.like]: `%"reimburse_id":"${id}"%`
            }
          },
          order: [['createdAt', 'DESC']],
          limit: 1
        });
        
        if (approvedNotification && approvedNotification.data) {
          const notificationData = typeof approvedNotification.data === 'string' 
            ? JSON.parse(approvedNotification.data) 
            : approvedNotification.data;
          if (notificationData.approved_amount) {
            approvedAmount = notificationData.approved_amount;
          }
          if (notificationData.partial_approval_reason) {
            partialApprovalReason = notificationData.partial_approval_reason;
          }
          if (notificationData.transfer_proof) {
            transferProof = notificationData.transfer_proof;
          }
        }
      } catch (notificationErr) {
      }
    }

    // Ensure amount is a proper number, not a formatted string
    // CRITICAL: Database returns DECIMAL(10,2) as string like "30000.00"
    // We need to parse it correctly as a number, not remove the decimal point
    const rawAmount = reimburse.amount;
    console.log('🔍 [getReimburseDetail] Raw amount from database:', rawAmount, '(type:', typeof rawAmount, ')');
    
    let normalizedAmount = 0;
    if (typeof rawAmount === 'string') {
      // For DECIMAL strings like "30000.00", parse directly as float then convert to int
      // DO NOT remove the decimal point - it's part of the number!
      const parsedFloat = parseFloat(rawAmount);
      if (!isNaN(parsedFloat)) {
        // Convert to integer (no decimals in Indonesian currency)
        normalizedAmount = Math.round(parsedFloat);
        console.log('🔍 [getReimburseDetail] Amount (string):', rawAmount, '-> parseFloat:', parsedFloat, '-> rounded:', normalizedAmount);
      } else {
        // Fallback: if parseFloat fails, try removing non-digits (but this should not happen)
        const cleanAmount = rawAmount.replace(/[^\d.]/g, ''); // Keep decimal point
        const fallbackFloat = parseFloat(cleanAmount);
        normalizedAmount = !isNaN(fallbackFloat) ? Math.round(fallbackFloat) : 0;
        console.log('⚠️ [getReimburseDetail] Fallback parsing:', rawAmount, '-> clean:', cleanAmount, '-> parsed:', normalizedAmount);
      }
    } else if (typeof rawAmount === 'number') {
      // Already a number, round to integer
      normalizedAmount = Math.round(rawAmount);
      console.log('🔍 [getReimburseDetail] Amount (number):', rawAmount, '-> rounded:', normalizedAmount);
    } else {
      // Other type, try to convert
      const parsedFloat = parseFloat(rawAmount);
      normalizedAmount = !isNaN(parsedFloat) ? Math.round(parsedFloat) : 0;
      console.log('🔍 [getReimburseDetail] Amount (other):', rawAmount, '-> parsed:', normalizedAmount);
    }
    
    console.log('🔍 [getReimburseDetail] Final normalized amount:', normalizedAmount);
    
    const reimburseData = {
      ...reimburse.toJSON(),
      amount: parseFloat(normalizedAmount), // Ensure amount is always a number (not DECIMAL string)
      approved_amount: approvedAmount,
      partial_approval_reason: partialApprovalReason,
      transfer_proof: transferProof,
      transfer_proof_uploaded_at: transferProofUploadedAt,
      driver: driver ? {
        uuid: driver.uuid,
        name: driver.name,
        email: driver.email
      } : null,
      submitter_name: submitterName,
      submitter_role: submitterRole,
      employee_name: trip?.user?.name || null,
      trip: trip ? {
        uuid: trip.uuid || null,
        purpose: trip.purpose || null,
        destination: trip.destination || null,
        borrowed_at_plan: trip.borrowed_at_plan || null,
        returned_at_plan: trip.returned_at_plan || null,
        user: trip.user ? {
          uuid: trip.user.uuid,
          name: trip.user.name,
          email: trip.user.email
        } : null,
        mobil: trip.mobil ? {
          no_polisi: trip.mobil.no_polisi,
          merk: trip.mobil.merk,
          nama: trip.mobil.nama,
          tipe: trip.mobil.tipe
        } : null,
        driver: trip.driver ? {
          uuid: trip.driver.uuid,
          name: trip.driver.name,
          email: trip.driver.email
        } : null
      } : null
    };
    
    
    res.json({
      success: true,
      data: reimburseData
    });
    
  } catch (error) {
    console.error('❌ [getReimburseDetail] Error:', error);
    console.error('❌ [getReimburseDetail] Error stack:', error.stack);
    res.status(500).json({
      success: false,
      message: 'Terjadi kesalahan saat mengambil detail reimburse',
      error: error.message
    });
  }
};

// Get all reimburses for Finance dashboard
const getAllReimburses = async (req, res) => {
  try {
    
    // Check if requesting history (only approved) or recent (all statuses)
    const historyOnly = req.query.history === 'true';
    
    // Build where clause: if history, only approved; otherwise all statuses
    const whereClause = historyOnly 
      ? { status: 'approved' }
      : {}; // All statuses for recent view
    
    // Get reimburses - for recent view: all statuses, for history: only approved
    const reimburses = await Reimburse.findAll({
      where: whereClause,
      attributes: [
        'id', 'uuid', 'driver_id', 'trip_id', 'amount', 'description', 
        'fuel_station', 'date', 'status', 'rejection_reason', 
        'receipt_photos', 'fuel_photos', 'created_at', 'updated_at',
        'source_type', 'source_reference', 'wallet_snapshot'
        // Note: transfer_proof and transfer_proof_uploaded_at excluded to avoid error if columns don't exist
        // Include created_at and updated_at explicitly for ordering
        // Include source_type and source_reference to show advance data
      ],
      order: [['created_at', 'DESC']],
      limit: 50, // Increased limit to show more data
      raw: false // Keep as Sequelize instance
    });
    
    // Now safely check for transfer_proof columns by querying schema
    const reimbursesWithDetails = await Promise.all(
      reimburses.map(async (reimburse) => {
        // Get driver info
        const driver = await Users.findOne({
          where: { uuid: reimburse.driver_id },
          attributes: ['uuid', 'name', 'email']
        });

        // Get trip info with employee info
        const trip = await Pengajuan.findOne({
          where: { uuid: reimburse.trip_id },
          include: [
            { 
              model: Users, 
              as: 'user',
              attributes: ['uuid', 'name', 'email']
            },
            {
              model: Mobils,
              as: 'mobil',
              attributes: ['no_polisi', 'merk', 'nama']
            },
            {
              model: Users,
              as: 'driver',
              attributes: ['uuid', 'name', 'email']
            }
          ]
        });

        // Determine who submitted this reimburse (check from notification data)
        let submitterName = null;
        let submitterRole = null;
        try {
          const notification = await Notifications.findOne({
            where: {
              type: 'reimburse_submitted',
              data: {
                [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
              }
            },
            order: [['createdAt', 'DESC']],
            limit: 1
          });
          
          if (notification && notification.data) {
            const data = typeof notification.data === 'string' ? JSON.parse(notification.data) : notification.data;
            submitterName = data.submitter_name || null;
            submitterRole = data.submitter_role || null;
          }
        } catch (err) {
        }

        // Fallback: if no submitter info, determine from driver_id vs trip.user_id
        if (!submitterName && trip) {
          // Check if driver_id matches trip driver_id (Driver submitted)
          // or if we need to check trip.user_id (Employee submitted)
          if (reimburse.driver_id === trip.driver_id) {
            submitterRole = 'Driver';
            submitterName = driver?.name || trip.driver?.name || 'Unknown Driver';
          } else if (trip.user_id) {
            submitterRole = 'Employee';
            submitterName = trip.user?.name || 'Unknown Employee';
          }
        }

        // Check if transfer_proof, approved_amount, and partial_approval_reason exist (safely query separately if columns might not exist)
        let transferProof = null;
        let transferProofUploadedAt = null;
        let approvedAmount = parseFloat(reimburse.amount || 0);
        let partialApprovalReason = null;
        
        try {
          // Try to get transfer_proof, approved_amount, and partial_approval_reason columns separately using raw query
          const sequelize = req.app.get('sequelize');
          if (sequelize) {
            const results = await sequelize.query(
              `SELECT transfer_proof, transfer_proof_uploaded_at, approved_amount, partial_approval_reason FROM reimburses WHERE uuid = :uuid LIMIT 1`,
              {
                replacements: { uuid: reimburse.uuid },
                type: sequelize.QueryTypes.SELECT
              }
            );
            
            if (results && Array.isArray(results) && results.length > 0) {
              transferProof = results[0]?.transfer_proof || null;
              transferProofUploadedAt = results[0]?.transfer_proof_uploaded_at || null;
              if (results[0]?.approved_amount) {
                approvedAmount = parseFloat(results[0].approved_amount);
              }
              if (results[0]?.partial_approval_reason) {
                partialApprovalReason = results[0].partial_approval_reason;
              }
            }
          }
        } catch (err) {
          // Column doesn't exist, try to get from notification
          try {
            const notification = await Notifications.findOne({
              where: {
                type: 'reimburse_approved_with_proof',
                data: {
                  [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
                }
              },
              order: [['createdAt', 'DESC']],
              limit: 1
            });
            
            if (notification && notification.data) {
              const notifData = typeof notification.data === 'string' 
                ? JSON.parse(notification.data) 
                : notification.data;
              if (notifData.approved_amount) {
                approvedAmount = parseFloat(notifData.approved_amount);
              }
              if (notifData.partial_approval_reason) {
                partialApprovalReason = notifData.partial_approval_reason;
              }
            }
          } catch (notifErr) {
          }
        }

        // Get advance info if source_type is 'advance'
        let advanceInfo = null;
        if (reimburse.source_type === 'advance' && reimburse.source_reference) {
          try {
            const advance = await AdvanceRequest.findOne({
              where: { uuid: reimburse.source_reference },
              attributes: ['uuid', 'title', 'requested_amount', 'approved_amount', 'remaining_amount', 'status']
            });
            if (advance) {
              advanceInfo = {
                uuid: advance.uuid,
                title: advance.title,
                approved_amount: Number(advance.approved_amount ?? 0),
                remaining_amount: Number(advance.remaining_amount ?? 0),
                status: advance.status
              };
            }
          } catch (err) {
            console.error('Error fetching advance info:', err);
          }
        }

        return {
          ...reimburse.toJSON(),
          driver_name: driver?.name || (trip?.driver?.name || 'Unknown Driver'),
          driver_id: driver?.uuid || reimburse.driver_id,
          submitter_name: submitterName,
          submitter_role: submitterRole,
          employee_name: trip?.user?.name || null,
          trip: trip ? {
            user: trip.user ? {
              uuid: trip.user.uuid,
              name: trip.user.name,
              email: trip.user.email
            } : null,
            mobil: trip.mobil ? {
              no_polisi: trip.mobil.no_polisi,
              merk: trip.mobil.merk,
              nama: trip.mobil.nama
            } : null,
            driver: trip.driver ? {
              uuid: trip.driver.uuid,
              name: trip.driver.name,
              email: trip.driver.email
            } : null
          } : null,
          transfer_proof: transferProof,
          transfer_proof_uploaded_at: transferProofUploadedAt,
          approved_amount: approvedAmount,
          partial_approval_reason: partialApprovalReason,
          source_type: reimburse.source_type || 'personal',
          source_reference: reimburse.source_reference || null,
          wallet_snapshot: reimburse.wallet_snapshot || null,
          advance: advanceInfo
        };
      })
    );
    

    res.json({
      success: true,
      reimburses: reimbursesWithDetails.map(reimburse => ({
          uuid: reimburse.uuid,
          amount: reimburse.amount,
        approved_amount: reimburse.approved_amount || reimburse.amount,
        partial_approval_reason: reimburse.partial_approval_reason || null,
          description: reimburse.description,
          fuel_station: reimburse.fuel_station,
          date: reimburse.date,
          status: reimburse.status,
          rejection_reason: reimburse.rejection_reason,
          receipt_photos: reimburse.receipt_photos,
          fuel_photos: reimburse.fuel_photos,
        transfer_proof: reimburse.transfer_proof,
        transfer_proof_uploaded_at: reimburse.transfer_proof_uploaded_at,
          created_at: reimburse.created_at,
          driver_id: reimburse.driver_id,
          trip_id: reimburse.trip_id,
        driver_name: reimburse.driver_name,
        submitter_name: reimburse.submitter_name,
        submitter_role: reimburse.submitter_role,
        employee_name: reimburse.employee_name || reimburse.trip?.user?.name || null,
        employee_email: reimburse.trip?.user?.email || null,
        trip_info: reimburse.trip,
        source_type: reimburse.source_type || 'personal',
        source_reference: reimburse.source_reference || null,
        wallet_snapshot: reimburse.wallet_snapshot || null,
        advance: reimburse.advance || null
        }))
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};


// Approve reimburse
const approveReimburse = async (req, res) => {
  try {
    const { id } = req.params;
    
    // Get reimburse with only existing columns (exclude columns that may not exist yet)
    const reimburse = await Reimburse.findOne({
      where: { uuid: id },
      attributes: ['id', 'uuid', 'driver_id', 'trip_id', 'amount', 'description', 'fuel_station', 'date', 'status', 'rejection_reason', 'receipt_photos', 'fuel_photos', 'source_type', 'created_at', 'updated_at']
    });

    if (!reimburse) {
      return res.status(404).json({
        success: false,
        message: 'Reimburse not found'
      });
    }

    if (reimburse.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Reimburse is not in pending status'
      });
    }

    // Handle transfer proof upload (required for approval)
    let transferProofPhotos = [];
    if (req.files && req.files.transferProof) {
      const transferFiles = Array.isArray(req.files.transferProof) 
        ? req.files.transferProof 
        : [req.files.transferProof];
      
      transferFiles.forEach(file => {
        transferProofPhotos.push({
          filename: file.filename,
          originalname: file.originalname,
          path: file.path,
          size: file.size,
          url: `${req.protocol}://${req.get('host')}/uploads/reimburse/${file.filename}`
        });
      });
    }

    // Validate transfer proof is required ONLY for personal source
    // Check if this is a non-personal source (company_wallet or advance)
    const sourceType = reimburse.source_type || req.body.sourceType || req.body.source_type || 'personal';
    const isNonPersonal = sourceType !== 'personal' && 
                          (sourceType === 'company_wallet' || sourceType === 'advance');
    const skipTransferProof = req.body.no_transfer_proof === 'true' || 
                             req.body.skipTransferProof === 'true' ||
                             req.body.transferProofOptional === 'true' ||
                             req.body.isNonPersonal === 'true' ||
                             isNonPersonal;
    
    // Only require transfer proof for personal source
    if (!skipTransferProof && (!transferProofPhotos || transferProofPhotos.length === 0)) {
      return res.status(400).json({
        success: false,
        message: 'Bukti transfer wajib diupload saat approve reimburse dengan sumber dana pribadi'
      });
    }

    // Get approved amount and partial approval reason from request body
    const { approved_amount, partial_approval_reason } = req.body;
    
    const originalAmount = parseFloat(reimburse.amount);
    
    // Normalize approved_amount - handle string with dots (Indonesian format)
    // If approved_amount is not provided, use originalAmount (full approval)
    let approvedAmountValue = approved_amount;
    if (!approvedAmountValue || approvedAmountValue === '' || approvedAmountValue === null || approvedAmountValue === undefined) {
      // No approved_amount provided, use originalAmount (full approval)
      approvedAmountValue = originalAmount;
    } else {
      if (typeof approvedAmountValue === 'string') {
        approvedAmountValue = approvedAmountValue.replace(/\./g, ''); // Remove dots
      }
    }
    const approvedAmount = approvedAmountValue ? parseFloat(approvedAmountValue) : originalAmount;
    const isPartialApproval = approvedAmount !== originalAmount;

    // Validate approved amount is not negative
    if (approvedAmount < 0) {
      return res.status(400).json({
        success: false,
        message: 'Jumlah yang disetujui tidak boleh negatif'
      });
    }

    // If partial approval, validate reason is provided
    if (isPartialApproval && (!partial_approval_reason || partial_approval_reason.trim() === '')) {
      return res.status(400).json({
        success: false,
        message: 'Alasan wajib diisi jika jumlah yang disetujui berbeda dari yang diajukan'
      });
    }

    // Get trip info to send notification to Employee
    const trip = await Pengajuan.findOne({
      where: { uuid: reimburse.trip_id },
      include: [
        { model: Users, as: 'user' },
        { model: Mobils, as: 'mobil' }
      ]
    });

    // Update reimburse status with transfer proof and approved amount
    const updateData = {
      status: 'approved',
      transfer_proof: transferProofPhotos,
      transfer_proof_uploaded_at: new Date()
    };

    // Add approved_amount and partial_approval_reason
    // ALWAYS set approved_amount, even for full approval
      updateData.approved_amount = approvedAmount;
    if (isPartialApproval && partial_approval_reason && partial_approval_reason.trim()) {
      updateData.partial_approval_reason = partial_approval_reason.trim();
    } else {
      updateData.partial_approval_reason = null;
    }

    // Try to update with approved_amount and partial_approval_reason
    // Use raw query to ensure columns are updated even if they don't exist in Sequelize model
    try {
      const sequelize = req.app.get('sequelize');
      if (sequelize) {
        // First, ensure columns exist
        try {
          await sequelize.query(`
            SELECT approved_amount, partial_approval_reason 
            FROM reimburses 
            LIMIT 1
          `, { type: QueryTypes.SELECT });
        } catch (colCheckErr) {
          if (colCheckErr.message && (colCheckErr.message.includes('Unknown column') || colCheckErr.message.includes('ER_BAD_FIELD_ERROR'))) {
            try {
              await sequelize.query(`ALTER TABLE reimburses ADD COLUMN approved_amount DECIMAL(10, 2) NULL`);
            } catch (e) {
            }
            try {
              await sequelize.query(`ALTER TABLE reimburses ADD COLUMN partial_approval_reason TEXT NULL`);
            } catch (e) {
            }
          } else {
            throw colCheckErr;
          }
        }
        
        // Use raw query to update with approved_amount and partial_approval_reason
        const updateQuery = `
          UPDATE reimburses 
          SET 
            status = :status,
            transfer_proof = :transfer_proof,
            transfer_proof_uploaded_at = :transfer_proof_uploaded_at,
            approved_amount = :approved_amount,
            partial_approval_reason = :partial_approval_reason,
            updated_at = NOW()
          WHERE uuid = :uuid
        `;
        
        const [updateResult] = await sequelize.query(updateQuery, {
          replacements: {
            status: 'approved',
            transfer_proof: JSON.stringify(transferProofPhotos),
            transfer_proof_uploaded_at: new Date(),
            approved_amount: approvedAmount,
            partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null,
            uuid: reimburse.uuid
          },
          type: QueryTypes.UPDATE
        });
        
        
        // Verify the update was successful - use a small delay to ensure DB commit
        await new Promise(resolve => setTimeout(resolve, 100));
        
        const [verifyResult] = await sequelize.query(`
          SELECT approved_amount, partial_approval_reason, status 
          FROM reimburses 
          WHERE uuid = :uuid
        `, {
          replacements: { uuid: reimburse.uuid },
          type: QueryTypes.SELECT
        });
        
        
        if (!verifyResult || !verifyResult[0] || verifyResult[0].approved_amount === null) {
          
          // Try to update again using Sequelize model as fallback
          try {
            // Reload the model first to get latest instance
            await reimburse.reload();
            await reimburse.update({
              approved_amount: approvedAmount,
              partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null
            });
            // Reload again to verify
            await reimburse.reload();
          } catch (fallbackErr) {
          }
        } else {
        }
        
        if (isPartialApproval) {
        }
      } else {
        // Fallback: use Sequelize update
      await reimburse.update(updateData);
        await reimburse.reload();
      }
    } catch (err) {
      
      // If columns don't exist, try to add them first, then update
      if (err.message && (err.message.includes('Unknown column') || err.message.includes('ER_BAD_FIELD_ERROR'))) {
        try {
          const sequelize = req.app.get('sequelize');
          if (sequelize) {
            // Try to add columns if they don't exist (MySQL doesn't support IF NOT EXISTS, so check first)
            try {
              // Check if columns exist
              const columnCheck = await sequelize.query(`
                SELECT COLUMN_NAME 
                FROM INFORMATION_SCHEMA.COLUMNS 
                WHERE TABLE_SCHEMA = DATABASE() 
                AND TABLE_NAME = 'reimburses' 
                AND COLUMN_NAME IN ('approved_amount', 'partial_approval_reason')
              `, { type: QueryTypes.SELECT });
              
              const existingColumns = columnCheck.map(c => c.COLUMN_NAME);
              
              // Add columns that don't exist
              if (!existingColumns.includes('approved_amount')) {
                await sequelize.query(`ALTER TABLE reimburses ADD COLUMN approved_amount DECIMAL(10, 2) NULL`);
              }
              if (!existingColumns.includes('partial_approval_reason')) {
                await sequelize.query(`ALTER TABLE reimburses ADD COLUMN partial_approval_reason TEXT NULL`);
              }
            } catch (alterErr) {
              // Try direct ALTER TABLE (might fail if columns exist, but that's okay)
              try {
                await sequelize.query(`ALTER TABLE reimburses ADD COLUMN approved_amount DECIMAL(10, 2) NULL`);
              } catch (e) {
              }
              try {
                await sequelize.query(`ALTER TABLE reimburses ADD COLUMN partial_approval_reason TEXT NULL`);
              } catch (e) {
              }
            }
            
            // Retry update after adding columns
            const updateQuery = `
              UPDATE reimburses 
              SET 
                status = :status,
                transfer_proof = :transfer_proof,
                transfer_proof_uploaded_at = :transfer_proof_uploaded_at,
                approved_amount = :approved_amount,
                partial_approval_reason = :partial_approval_reason,
                updated_at = NOW()
              WHERE uuid = :uuid
            `;
            
            await sequelize.query(updateQuery, {
              replacements: {
                status: 'approved',
                transfer_proof: JSON.stringify(transferProofPhotos),
                transfer_proof_uploaded_at: new Date(),
                approved_amount: approvedAmount,
                partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null,
                uuid: reimburse.uuid
              },
              type: QueryTypes.UPDATE
            });
            
          } else {
            // Fallback: update status only
    await reimburse.update({ status: 'approved' });
          }
        } catch (alterErr) {
          // Final fallback: update status only
          await reimburse.update({ status: 'approved' });
        }
      } else {
        throw err;
      }
    }

    // Deduct company_wallet balance if source is company_wallet
    // This should happen AFTER status is updated to 'approved'
    if (sourceType === 'company_wallet') {
      try {
        // Get submitter (bisa Employee atau Driver)
        const submitterId = reimburse.submitted_by || reimburse.employee_id || reimburse.driver_id;
        
        if (submitterId) {
          const submitterUserId = submitterId;
          
          // Get or create wallet for the submitter (Employee atau Driver)
          const wallet = await createOrGetWallet(submitterUserId);
          
          // Get current balance
          const currentBalance = parseFloat(wallet.balance) || 0;
          
          // Calculate new balance after deduction
          const newBalance = currentBalance - approvedAmount;
          
          // Check if balance is sufficient (unless overdraft is allowed)
          if (!wallet.allow_overdraft && newBalance < 0) {
            // Rollback the approval if balance is insufficient
            await reimburse.update({ status: 'pending' });
            return res.status(400).json({
              success: false,
              message: `Saldo kas perusahaan tidak mencukupi. Saldo saat ini: Rp ${currentBalance.toLocaleString('id-ID')}, diperlukan: Rp ${approvedAmount.toLocaleString('id-ID')}`
            });
          }
          
          // Update wallet balance
          await wallet.update({ balance: newBalance });
          
          // Record wallet transaction
          await recordWalletTransaction({
            wallet,
            type: 'spend',
            amount: approvedAmount * -1,
            balanceAfter: newBalance,
            description: `Reimburse trip ${reimburse.trip_id} (approved)`,
            referenceType: 'reimburse',
            referenceId: reimburse.uuid,
            metadata: { 
              tripId: reimburse.trip_id, 
              amount: approvedAmount,
              approved_amount: approvedAmount,
              is_partial_approval: isPartialApproval
            },
            actorId: req.userId || null
          });
          
          console.log(`[approveReimburse] Deducted ${approvedAmount} from company_wallet. Balance: ${currentBalance} -> ${newBalance}`);
          
          // Emit wallet-updated event untuk refresh wallet balance di dashboard
          const io = req.app.get('io');
          if (io) {
            io.to(`user-${submitterUserId}`).emit('wallet-updated', {
              totalWalletBalance: newBalance
            });
            // Also emit to role-based room
            const submitter = await Users.findOne({
              where: { uuid: submitterUserId },
              include: [{ model: Roles, as: 'Role', attributes: ['name'] }]
            });
            const submitterRole = submitter?.Role?.name || 'Employee';
            if (submitterRole) {
              io.to(submitterRole).emit('wallet-updated', {
                totalWalletBalance: newBalance
              });
            }
            console.log(`[approveReimburse] 📡 Emitted wallet-updated event with balance: ${newBalance}`);
          }
        }
      } catch (walletError) {
        console.error('[approveReimburse] Error deducting company_wallet balance:', walletError);
        // Don't fail the approval if wallet deduction fails, but log it
        // The reimburse is already approved, so we continue
      }
    }

    // Deduct advance remaining_amount if source is advance
    // This should happen AFTER status is updated to 'approved'
    if (sourceType === 'advance') {
      try {
        // Get submitter (bisa Employee atau Driver)
        const submitterId = reimburse.submitted_by || reimburse.employee_id || reimburse.driver_id;
        
        if (submitterId) {
          const submitterUserId = submitterId;
          
          // Get all approved advances for this submitter (Employee atau Driver)
          const approvedAdvances = await AdvanceRequest.findAll({
            where: {
              user_id: submitterUserId,
              status: 'approved'
            },
            order: [['created_at', 'ASC']] // Deduct from oldest advance first
          });

          // Calculate total advance balance
          let totalAdvanceBalance = 0;
          approvedAdvances.forEach(adv => {
            const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
            totalAdvanceBalance += remaining;
          });

          // Check if balance is sufficient
          if (totalAdvanceBalance < approvedAmount) {
            // Rollback the approval if balance is insufficient
            await reimburse.update({ status: 'pending' });
            return res.status(400).json({
              success: false,
              message: `Saldo advance tidak mencukupi. Saldo saat ini: Rp ${totalAdvanceBalance.toLocaleString('id-ID')}, diperlukan: Rp ${approvedAmount.toLocaleString('id-ID')}`
            });
          }

          // Deduct from advance (use remaining_amount)
          let remainingToDeduct = approvedAmount;
          for (const advance of approvedAdvances) {
            if (remainingToDeduct <= 0) break;
            
            const currentRemaining = advance.remaining_amount !== null 
              ? Number(advance.remaining_amount) 
              : Number(advance.approved_amount);
            
            if (currentRemaining > 0) {
              const deductAmount = Math.min(remainingToDeduct, currentRemaining);
              const newRemaining = currentRemaining - deductAmount;
              await advance.update({ remaining_amount: newRemaining });
              remainingToDeduct -= deductAmount;
            }
          }

          // Recalculate total advance balance after deduction
          const allApprovedAdvancesAfter = await AdvanceRequest.findAll({
            where: {
              user_id: submitterUserId,
              status: 'approved'
            }
          });
          
          let totalAdvanceBalanceAfter = 0;
          allApprovedAdvancesAfter.forEach(adv => {
            const remaining = adv.remaining_amount !== null ? Number(adv.remaining_amount) : Number(adv.approved_amount);
            totalAdvanceBalanceAfter += remaining;
          });
          
          // Emit advance-updated event untuk refresh advance balance di dashboard
          const io = req.app.get('io');
          if (io) {
            io.to(`user-${submitterUserId}`).emit('advance-updated', {
              reimburse_id: reimburse.uuid,
              total_advance_balance: totalAdvanceBalanceAfter
            });
            // Also emit to role-based room
            const submitter = await Users.findOne({
              where: { uuid: submitterUserId },
              include: [{ model: Roles, as: 'Role', attributes: ['name'] }]
            });
            const submitterRole = submitter?.Role?.name || 'Employee';
            if (submitterRole) {
              io.to(submitterRole).emit('advance-updated', {
                reimburse_id: reimburse.uuid,
                total_advance_balance: totalAdvanceBalanceAfter
              });
            }
            console.log(`[approveReimburse] 📡 Emitted advance-updated event with total balance: ${totalAdvanceBalanceAfter}`);
          }

          // Get or create wallet for recording transaction (wallet balance doesn't change for advance)
          const wallet = await createOrGetWallet(submitterUserId);
          const walletBalance = parseFloat(wallet.balance) || 0;

          // Record wallet transaction (for tracking, wallet balance doesn't change)
          await recordWalletTransaction({
            wallet,
            type: 'advance_settlement',
            amount: approvedAmount * -1,
            balanceAfter: walletBalance, // Wallet balance tidak berubah untuk advance
            description: `Reimburse trip ${reimburse.trip_id} (approved, dari advance)`,
            referenceType: 'reimburse',
            referenceId: reimburse.uuid,
            metadata: { 
              tripId: reimburse.trip_id, 
              amount: approvedAmount,
              approved_amount: approvedAmount,
              is_partial_approval: isPartialApproval,
              sourceType: 'advance',
              advance_balance: totalAdvanceBalanceAfter // Total saldo advance setelah deduction
            },
            actorId: req.userId || null
          });
          
          console.log(`[approveReimburse] Deducted ${approvedAmount} from advance. Advance balance: ${totalAdvanceBalance} -> ${totalAdvanceBalanceAfter}`);
        }
      } catch (advanceError) {
        console.error('[approveReimburse] Error deducting advance remaining_amount:', advanceError);
        // Don't fail the approval if advance deduction fails, but log it
        // The reimburse is already approved, so we continue
      }
    }

    // Parse receipt and fuel photos
    let receiptPhotos = [];
    let fuelPhotos = [];
    try {
      receiptPhotos = typeof reimburse.receipt_photos === 'string' 
        ? JSON.parse(reimburse.receipt_photos) 
        : reimburse.receipt_photos || [];
      fuelPhotos = typeof reimburse.fuel_photos === 'string' 
        ? JSON.parse(reimburse.fuel_photos) 
        : reimburse.fuel_photos || [];
    } catch (err) {
    }

    // Create notification for driver with transfer proof
    // Different notification format for Driver vs Employee
    const driverNotificationTitle = isPartialApproval 
      ? 'Reimburse Disetujui Sebagian'
      : 'Reimburse Disetujui';
    
    const driverNotificationContent = isPartialApproval
      ? `Reimburse yang diajukan sebesar Rp ${originalAmount.toLocaleString('id-ID')} untuk perjalanan ${trip?.mobil?.no_polisi || 'Unknown'} telah disetujui sebesar Rp ${approvedAmount.toLocaleString('id-ID')}. Alasan: ${partial_approval_reason.trim()}.`
      : `Reimburse sebesar Rp ${approvedAmount.toLocaleString('id-ID')} untuk perjalanan ${trip?.mobil?.no_polisi || 'Unknown'} telah disetujui.`;

    const driverNotification = await Notifications.create({
      type: 'reimburse_approved_with_proof',
      title: driverNotificationTitle,
      content: driverNotificationContent,
      from_role: 'Finance',
      to_role: 'Driver',
      from_user_id: null,
      to_user_id: reimburse.driver_id,
      data: {
        reimburse_id: reimburse.uuid,
        trip_id: reimburse.trip_id,
        amount: reimburse.amount,
        approved_amount: approvedAmount,
        is_partial_approval: isPartialApproval,
        partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null,
        status: 'approved',
        transfer_proof: transferProofPhotos,
        transfer_proof_uploaded_at: new Date().toISOString(),
        receipt_photos: receiptPhotos,
        fuel_photos: fuelPhotos,
        description: reimburse.description,
        fuel_station: reimburse.fuel_station,
        date: reimburse.date
      }
    });

    // Send email to driver
    try {
      const driverUser = await Users.findOne({
        where: { uuid: reimburse.driver_id },
        attributes: ['email', 'name']
      });
      if (driverUser && driverUser.email) {
        const tripInfo = trip?.mobil ? `${trip.mobil.tipe || trip.mobil.nama || ''} - ${trip.mobil.no_polisi || ''}`.trim() : 'Tidak ada informasi';
        await emailService.sendReimburseApprovedEmail(
          driverUser.email,
          driverUser.name || 'Pengguna',
          {
            amount: originalAmount,
            approvedAmount: approvedAmount,
            isPartial: isPartialApproval,
            partialReason: isPartialApproval ? partial_approval_reason.trim() : null,
            tripInfo: tripInfo
          }
        );
      }
    } catch (emailError) {
      console.error('[approveReimburse] Error sending email to driver:', emailError);
    }

    // Create notification for employee (peminjam mobil) if exists
    let employeeNotification = null;
    if (trip && trip.user_id) {
      const employeeNotificationTitle = isPartialApproval 
        ? 'Reimburse Disetujui Sebagian'
        : 'Reimburse Disetujui';
      
      const employeeNotificationContent = isPartialApproval
        ? `Reimburse yang diajukan sebesar Rp ${originalAmount.toLocaleString('id-ID')} untuk perjalanan Anda dengan mobil ${trip?.mobil?.no_polisi || 'Unknown'} telah disetujui sebesar Rp ${approvedAmount.toLocaleString('id-ID')}. Alasan: ${partial_approval_reason.trim()}.`
        : `Reimburse sebesar Rp ${approvedAmount.toLocaleString('id-ID')} untuk perjalanan Anda dengan mobil ${trip?.mobil?.no_polisi || 'Unknown'} telah disetujui.`;

      employeeNotification = await Notifications.create({
        type: 'reimburse_approved_with_proof',
        title: employeeNotificationTitle,
        content: employeeNotificationContent,
        from_role: 'Finance',
        to_role: 'Employee',
        from_user_id: null,
        to_user_id: trip.user_id,
        data: {
          reimburse_id: reimburse.uuid,
          trip_id: reimburse.trip_id,
          amount: reimburse.amount,
          approved_amount: approvedAmount,
          is_partial_approval: isPartialApproval,
          partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null,
          status: 'approved',
          transfer_proof: transferProofPhotos,
          transfer_proof_uploaded_at: new Date().toISOString(),
          receipt_photos: receiptPhotos,
          fuel_photos: fuelPhotos,
          description: reimburse.description,
          fuel_station: reimburse.fuel_station,
          date: reimburse.date
        }
      });

      // Send email to employee
      try {
        const employeeUser = await Users.findOne({
          where: { uuid: trip.user_id },
          attributes: ['email', 'name']
        });
        if (employeeUser && employeeUser.email) {
          const tripInfo = trip?.mobil ? `${trip.mobil.tipe || trip.mobil.nama || ''} - ${trip.mobil.no_polisi || ''}`.trim() : 'Tidak ada informasi';
          await emailService.sendReimburseApprovedEmail(
            employeeUser.email,
            employeeUser.name || 'Pengguna',
            {
              amount: originalAmount,
              approvedAmount: approvedAmount,
              isPartial: isPartialApproval,
              partialReason: isPartialApproval ? partial_approval_reason.trim() : null,
              tripInfo: tripInfo
            }
          );
        }
      } catch (emailError) {
        console.error('[approveReimburse] Error sending email to employee:', emailError);
      }
    }

    // Delete reimburse_submitted notification after approval
    // Use multiple query patterns to catch all possible formats
    const deletedNotifications = await Notifications.findAll({
      where: {
        type: 'reimburse_submitted',
        to_role: 'Finance',
        [Op.or]: [
          {
        data: {
          [Op.like]: `%"reimburse_id":"${id}"%`
        }
          },
          {
            data: {
              [Op.like]: `%reimburse_id":"${id}"%`
            }
          },
          {
            data: {
              [Op.like]: `%"reimburse_id": "${id}"%`
            }
          },
          {
            data: {
              [Op.like]: `%${id}%`
            }
          }
        ]
      }
    });
    
    if (deletedNotifications.length > 0) {
      const notificationUuids = deletedNotifications.map(n => n.uuid);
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
      
      // Emit notification-updated events to Finance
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
    
      console.log(`[approveReimburse] Marked ${updatedResult} reimburse_submitted notifications as read for reimburse ${id}`);
    }
    

    // Emit real-time notifications
    const io = req.app.get('io');
    if (io) {
      // Get notification data - use toJSON() to ensure proper format
      const driverNotificationObj = driverNotification.toJSON ? driverNotification.toJSON() : driverNotification;
      
      // Parse notification data to ensure it's an object
      let driverNotificationData = driverNotificationObj.data;
      if (typeof driverNotificationData === 'string') {
        try {
          driverNotificationData = JSON.parse(driverNotificationData);
        } catch (e) {
          driverNotificationData = {};
        }
      }

      // Notify driver - emit to both user-specific room and role-based room
      const driverNotificationPayload = {
        uuid: driverNotificationObj.uuid,
        type: driverNotificationObj.type,
        title: driverNotificationObj.title,
        content: driverNotificationObj.content,
        from_role: driverNotificationObj.from_role,
        to_role: driverNotificationObj.to_role,
        from_user_id: driverNotificationObj.from_user_id,
        to_user_id: driverNotificationObj.to_user_id,
        data: driverNotificationData,
        createdAt: driverNotificationObj.created_at || driverNotificationObj.createdAt,
        is_read: driverNotificationObj.is_read || false
      };

      
      // Emit to user-specific room only (to prevent duplicates)
      io.to(`user-${reimburse.driver_id}`).emit('new-notification', driverNotificationPayload);
      

      // Notify employee if exists
      if (employeeNotification && trip && trip.user_id) {
        // Get notification data - use toJSON() to ensure proper format
        const employeeNotificationObj = employeeNotification.toJSON ? employeeNotification.toJSON() : employeeNotification;
        
        // Parse notification data to ensure it's an object
        let employeeNotificationData = employeeNotificationObj.data;
        if (typeof employeeNotificationData === 'string') {
          try {
            employeeNotificationData = JSON.parse(employeeNotificationData);
          } catch (e) {
            employeeNotificationData = {};
          }
        }

        const employeeNotificationPayload = {
          uuid: employeeNotificationObj.uuid,
          type: employeeNotificationObj.type,
          title: employeeNotificationObj.title,
          content: employeeNotificationObj.content,
          from_role: employeeNotificationObj.from_role,
          to_role: employeeNotificationObj.to_role,
          from_user_id: employeeNotificationObj.from_user_id,
          to_user_id: employeeNotificationObj.to_user_id,
          data: employeeNotificationData,
          createdAt: employeeNotificationObj.created_at || employeeNotificationObj.createdAt,
          is_read: employeeNotificationObj.is_read || false
        };

        
        // Emit to user-specific room only (to prevent duplicates)
        io.to(`user-${trip.user_id}`).emit('new-notification', employeeNotificationPayload);
        
        // Send FCM notification untuk Employee (untuk saat app closed/background)
        try {
          const payload = `target=reimburse_detail;id=${reimburse.uuid};notificationId=${employeeNotification.uuid}`;
          console.log(`📱 [FCM] Sending reimburse_approved_with_proof FCM to Employee with payload: ${payload}`);
          
          await fcmService.sendNotification(
            trip.user_id,
            employeeNotification.title,
            employeeNotification.content,
            {
              payload: payload,
              type: 'reimburse_approved_with_proof',
              to_role: 'Employee', // Tambahkan to_role untuk filtering
            }
          );
        } catch (fcmError) {
          console.error('FCM error for employee reimburse_approved_with_proof (non-blocking):', fcmError.message);
        }
      }
      
      // Send FCM notification untuk Driver (untuk saat app closed/background)
      if (reimburse.driver_id) {
        try {
          const payload = `target=reimburse_detail;id=${reimburse.uuid};notificationId=${driverNotification.uuid}`;
          console.log(`📱 [FCM] Sending reimburse_approved_with_proof FCM to Driver with payload: ${payload}`);
          
          await fcmService.sendNotification(
            reimburse.driver_id,
            driverNotification.title,
            driverNotification.content,
            {
              payload: payload,
              type: 'reimburse_approved_with_proof',
              to_role: 'Driver', // Tambahkan to_role untuk filtering
            }
          );
        } catch (fcmError) {
          console.error('FCM error for driver reimburse_approved_with_proof (non-blocking):', fcmError.message);
        }
      }

      // Emit notification-deleted event to Finance for reimburse_submitted notifications
      if (deletedNotifications.length > 0) {
        deletedNotifications.forEach(notif => {
          io.to('Finance').emit('notification-deleted', { uuid: notif.uuid });
        });
      }

      // Update Finance dashboard
      io.to('Finance').emit('reimburse-updated', {
        reimburse: {
          uuid: reimburse.uuid,
          status: 'approved',
          amount: reimburse.amount
        }
      });

      // Refresh notifications for driver and employee to ensure they see the new notification
      
      // Emit refresh signal with a small delay to ensure database is updated
      setTimeout(() => {
      io.to(`user-${reimburse.driver_id}`).emit('refresh-notifications');
      io.to('Driver').emit('refresh-notifications');
        
      if (trip && trip.user_id) {
        io.to(`user-${trip.user_id}`).emit('refresh-notifications');
        io.to('Employee').emit('refresh-notifications');
      }
      }, 500); // 500ms delay to ensure database commit
    }

    // Send response AFTER all updates are complete
    res.json({
      success: true,
      message: 'Reimburse approved successfully',
      data: {
        uuid: reimburse.uuid,
        status: 'approved',
        approved_amount: approvedAmount,
        partial_approval_reason: isPartialApproval ? partial_approval_reason.trim() : null
      }
    });
    
    // Final verification after response (for logging only)
    setTimeout(async () => {
      try {
        const sequelize = req.app.get('sequelize');
        if (sequelize) {
          const [finalCheck] = await sequelize.query(`
            SELECT approved_amount, partial_approval_reason, status 
            FROM reimburses 
            WHERE uuid = :uuid
          `, {
            replacements: { uuid: reimburse.uuid },
            type: QueryTypes.SELECT
          });
          
          if (finalCheck[0]?.approved_amount === null) {
          } else {
          }
        }
      } catch (finalErr) {
      }
    }, 1000);

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Reject reimburse
const rejectReimburse = async (req, res) => {
  try {
    const { id } = req.params;
    const { rejection_reason } = req.body;

    if (!rejection_reason) {
      return res.status(400).json({
        success: false,
        message: 'Rejection reason is required'
      });
    }

    // Ambil reimburse tanpa eager-loading untuk menghindari EagerLoadingError
    const reimburse = await Reimburse.findOne({
      where: { uuid: id },
      attributes: ['id', 'uuid', 'driver_id', 'trip_id', 'amount', 'description', 'fuel_station', 'date', 'status', 'rejection_reason', 'receipt_photos', 'fuel_photos', 'source_type', 'account_number', 'bank_name', 'account_owner_name', 'created_at', 'updated_at']
    });

    if (!reimburse) {
      return res.status(404).json({
        success: false,
        message: 'Reimburse not found'
      });
    }

    if (reimburse.status !== 'pending') {
      return res.status(400).json({
        success: false,
        message: 'Reimburse is not in pending status'
      });
    }

    // Update reimburse status
    await reimburse.update({ 
      status: 'rejected',
      rejection_reason: rejection_reason
    });

    // Ambil info trip (termasuk mobil) secara terpisah (opsional, aman)
    let carPlate = 'Unknown';
    let employeeId = null;
    try {
      const trip = await Pengajuan.findOne({
        where: { uuid: reimburse.trip_id },
        include: [
          { model: Mobils, as: 'mobil' },
          { model: Users, as: 'user', attributes: ['uuid', 'name'] }
        ]
      });
      carPlate = trip?.mobil?.no_polisi || 'Unknown';
      employeeId = trip?.user?.uuid || trip?.user_id || null;
    } catch (e) {
      // Abaikan jika gagal ambil data tambahan
    }

    const io = req.app.get('io');
    // Remove duplicates - ensure each user only gets one message
    const messageRecipients = Array.from(
      new Set(
        [employeeId, reimburse.driver_id].filter(Boolean)
      )
    );

    // Check if message already exists for this reimburse to prevent duplicates
    const existingMessages = await Messages.findAll({
      where: {
        type: 'reject_feedback',
        data: {
          [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
        }
      }
    });

    // Mark existing messages as read to prevent showing duplicate badges (don't delete, only remove badge)
    if (existingMessages.length > 0) {
      console.log(`[rejectReimburse] Found ${existingMessages.length} existing reject_feedback messages, marking them as read to prevent duplicate badges`);
      await Messages.update(
        { is_read: true },
        {
          where: {
            uuid: existingMessages.map(m => m.uuid)
          }
        }
      );
      
      // Emit message-updated events for existing messages
      if (io) {
        existingMessages.forEach(msg => {
          messageRecipients.forEach(recipientId => {
            io.to(`user-${recipientId}`).emit('message-updated', {
              uuid: msg.uuid,
              reimburse_id: reimburse.uuid,
              type: 'reject_feedback',
              is_read: true
            });
          });
        });
        // Emit refresh-messages to ensure UI updates
        messageRecipients.forEach(recipientId => {
          io.to(`user-${recipientId}`).emit('refresh-messages');
        });
      }
    }

    for (const recipientId of messageRecipients) {
      const messageData = {
        type: 'reject_feedback',
      from_role: 'Finance',
        from_user_id: req.userId || null,
        to_user_id: recipientId,
        title: 'Reimburse Ditolak',
        content: `Reimburse perjalanan ${carPlate} ditolak oleh Finance`,
      data: {
        reimburse_id: reimburse.uuid,
          trip_id: reimburse.trip_id,
          feedback: rejection_reason,
        amount: reimburse.amount,
          car_plate: carPlate,
          account_number: reimburse.account_number || null,
          bank_name: reimburse.bank_name || null,
          account_owner_name: reimburse.account_owner_name || null
        }
      };

      const createdMessage = await Messages.create(messageData);

      // Send email notification
      try {
        const recipientUser = await Users.findOne({
          where: { uuid: recipientId },
          attributes: ['email', 'name']
        });
        if (recipientUser && recipientUser.email) {
          await emailService.sendReimburseRejectedEmail(
            recipientUser.email,
            recipientUser.name || 'Pengguna',
            {
              amount: reimburse.amount,
              rejectionReason: rejection_reason,
              tripInfo: carPlate
            }
          );
        }
      } catch (emailError) {
        console.error('[rejectReimburse] Error sending email:', emailError);
      }

      // Send FCM notification untuk reject_feedback message (untuk saat app closed/background)
      try {
        // Determine recipient role (Employee or Driver)
        const recipientUser = await Users.findByPk(recipientId);
        const recipientRole = recipientUser?.role?.name || (recipientUser?.roleId ? (await Roles.findByPk(recipientUser.roleId))?.name : null) || 'Employee';
        
        // Build payload untuk navigation ke reimburse_resubmit
        const payload = `target=reimburse_resubmit;reimburseId=${reimburse.uuid};messageId=${createdMessage.uuid}`;
        console.log(`📱 [FCM] Sending reject_feedback FCM to ${recipientRole} ${recipientId} with payload: ${payload}`);
        
        await fcmService.sendNotification(
          recipientId,
          createdMessage.title,
          createdMessage.content,
          {
            payload: payload,
            type: 'reject_feedback',
            to_role: recipientRole, // Tambahkan to_role untuk filtering
          }
        );
      } catch (fcmError) {
        console.error('FCM error for reject_feedback message (non-blocking):', fcmError.message);
        // Jangan block jika FCM gagal, Socket.IO sudah handle real-time
      }

      if (io) {
        const messagePayload = {
          ...messageData,
          uuid: createdMessage.uuid,
          created_at: createdMessage.created_at || createdMessage.createdAt,
          createdAt: createdMessage.created_at || createdMessage.createdAt
        };

        console.log(`[rejectReimburse] Emitting new-message to user-${recipientId}:`, {
          uuid: messagePayload.uuid,
          type: messagePayload.type,
          reimburse_id: messagePayload.data?.reimburse_id
        });

        // Emit to user-specific room only (to prevent duplicates)
        io.to(`user-${recipientId}`).emit('new-message', messagePayload);
        
        // Also emit reject-feedback event for compatibility (only to user-specific room)
        io.to(`user-${recipientId}`).emit('reject-feedback', messagePayload);
      }
    }

    // Delete reimburse_submitted notification after rejection
    // Use multiple query patterns to catch all possible formats
    console.log(`[rejectReimburse] Attempting to delete reimburse_submitted notifications for reimburse ${id}`);
    
    const deletedNotifications = await Notifications.findAll({
      where: {
        type: 'reimburse_submitted',
        to_role: 'Finance',
        [Op.or]: [
          {
        data: {
          [Op.like]: `%"reimburse_id":"${id}"%`
        }
          },
          {
            data: {
              [Op.like]: `%reimburse_id":"${id}"%`
            }
          },
          {
            data: {
              [Op.like]: `%"reimburse_id": "${id}"%`
            }
          },
          {
            data: {
              [Op.like]: `%"reimburse_id":"${reimburse.uuid}"%`
            }
          },
          {
            data: {
              [Op.like]: `%reimburse_id":"${reimburse.uuid}"%`
            }
          },
          {
            data: {
              [Op.like]: `%"reimburse_id": "${reimburse.uuid}"%`
            }
          },
          {
            data: {
              [Op.like]: `%${id}%`
            }
          },
          {
            data: {
              [Op.like]: `%${reimburse.uuid}%`
            }
          }
        ]
      }
    });
    
    console.log(`[rejectReimburse] Found ${deletedNotifications.length} reimburse_submitted notifications to delete`);
    
    if (deletedNotifications.length > 0) {
      const notificationUuids = deletedNotifications.map(n => n.uuid);
      console.log(`[rejectReimburse] Notification UUIDs to mark as read:`, notificationUuids);
    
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
      
      // Emit notification-updated events to Finance
      if (io) {
        deletedNotifications.forEach(notif => {
          io.to('Finance').emit('notification-updated', { 
            uuid: notif.uuid,
            is_read: true
          });
        });
        io.to('Finance').emit('refresh-notifications');
      }
      
      console.log(`[rejectReimburse] Successfully marked ${updatedResult} reimburse_submitted notifications as read for reimburse ${id}`);
    } else {
      console.warn(`[rejectReimburse] No reimburse_submitted notifications found to mark as read for reimburse ${id}`);
    }
    

    // Emit real-time updates
    if (io) {
      // notification-updated events are already emitted above

      io.to('Finance').emit('reimburse-updated', {
        reimburse: {
          uuid: reimburse.uuid,
          status: 'rejected',
          amount: reimburse.amount
        }
      });
    }

    res.json({
      success: true,
      message: 'Reimburse rejected successfully',
      data: {
        uuid: reimburse.uuid,
        status: reimburse.status,
        rejection_reason: rejection_reason
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get approved reimburses for history
const getApprovedReimburses = async (req, res) => {
  try {
    
    const reimburses = await Reimburse.findAll({
      where: {
        status: 'approved'
      },
      attributes: [
        'id', 'uuid', 'driver_id', 'employee_id', 'submitted_by', 'trip_id', 'amount', 'description', 
        'fuel_station', 'date', 'status', 'rejection_reason', 
        'receipt_photos', 'fuel_photos', 'created_at', 'updated_at',
        'source_type', 'source_reference', 'wallet_snapshot', 'approved_amount', 'partial_approval_reason'
      ],
      order: [['created_at', 'DESC']],
      limit: 50
    });

    // Get driver names, employee info, and trip details separately to avoid collation issues
    const reimbursesWithDetails = await Promise.all(reimburses.map(async (reimburse) => {
      const driver = await Users.findByPk(reimburse.driver_id, {
        attributes: ['name', 'email']
      });
      
      // Get employee info if available
      let employee = null;
      if (reimburse.employee_id) {
        employee = await Users.findByPk(reimburse.employee_id, {
          attributes: ['name', 'email']
        });
      }
      
      // Get submitter info if available
      let submitter = null;
      if (reimburse.submitted_by) {
        submitter = await Users.findByPk(reimburse.submitted_by, {
          attributes: ['name', 'email']
        });
      }
      
      // Get trip info if available
      let trip = null;
      if (reimburse.trip_id) {
        trip = await Pengajuan.findOne({
          where: { uuid: reimburse.trip_id },
          include: [
            { model: Mobils, as: 'mobil' },
            { model: Users, as: 'user' }
          ]
        });
      }
      
      const reimburseData = reimburse.toJSON();
      
      return {
        ...reimburseData,
        // Ensure source_type is always present (default to 'personal' if null)
        source_type: reimburseData.source_type || 'personal',
        driver_name: driver?.name || 'Unknown Driver',
        driver: driver ? {
          name: driver.name,
          email: driver.email
        } : null,
        employee: employee ? {
          name: employee.name,
          email: employee.email
        } : null,
        employee_name: employee?.name || null,
        submitter: submitter ? {
          name: submitter.name,
          email: submitter.email
        } : null,
        trip: trip ? {
          user: trip.user ? {
            uuid: trip.user.uuid,
            name: trip.user.name
          } : null,
          mobil: trip.mobil ? {
            no_polisi: trip.mobil.no_polisi,
            nama: trip.mobil.nama
          } : null
        } : null
      };
    }));


    res.json({
      success: true,
      data: {
        reimburses: reimbursesWithDetails
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get reimburse statistics for Employee (based on their trips - only active trips)
const getEmployeeReimburseStats = async (req, res) => {
  try {
    const userId = req.session.userId;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    // Get all trips for this employee that are NOT returned (active trips)
    const employeeTrips = await Pengajuan.findAll({
      where: { 
        user_id: userId,
        status: { [Op.not]: 'returned' } // Only active trips
      },
      attributes: ['uuid']
    });

    const tripIds = employeeTrips.map(trip => trip.uuid);

    if (tripIds.length === 0) {
      return res.json({
        success: true,
        data: {
          totalReimburse: 0,
          pendingReimburse: 0,
          approvedReimburse: 0,
          totalAmount: 0
        }
      });
    }

    // Get reimburses for employee active trips only
    const totalReimburse = await Reimburse.count({
      where: { trip_id: { [Op.in]: tripIds } }
    });

    const pendingReimburse = await Reimburse.count({
      where: {
        trip_id: { [Op.in]: tripIds },
        status: 'pending'
      }
    });

    const approvedReimburse = await Reimburse.count({
      where: {
        trip_id: { [Op.in]: tripIds },
        status: 'approved'
      }
    });

    // Calculate total using approved_amount if available, otherwise use amount
    const sequelize = req.app.get('sequelize');
    let totalAmount = 0;
    
    if (sequelize) {
      try {
        // Try to get approved_amount column
        const results = await sequelize.query(
          `SELECT 
            SUM(COALESCE(approved_amount, amount)) as total
           FROM reimburses 
           WHERE trip_id IN (:tripIds) AND status = 'approved'`,
          {
            replacements: { tripIds },
            type: QueryTypes.SELECT
          }
        );
        
        if (results && results.length > 0 && results[0].total) {
          totalAmount = parseFloat(results[0].total);
        } else {
          // Fallback: use amount
          const totalAmountResult = await Reimburse.findOne({
            attributes: [
              [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
            ],
            where: {
              trip_id: { [Op.in]: tripIds },
              status: 'approved'
            }
          });
          totalAmount = totalAmountResult?.dataValues?.total || 0;
        }
      } catch (err) {
        // Column doesn't exist, use amount
        const totalAmountResult = await Reimburse.findOne({
          attributes: [
            [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
          ],
          where: {
            trip_id: { [Op.in]: tripIds },
            status: 'approved'
          }
        });
        totalAmount = totalAmountResult?.dataValues?.total || 0;
      }
    } else {
      // Fallback: use amount
      const totalAmountResult = await Reimburse.findOne({
        attributes: [
          [Reimburse.sequelize.fn('SUM', Reimburse.sequelize.col('amount')), 'total']
        ],
        where: {
          trip_id: { [Op.in]: tripIds },
          status: 'approved'
        }
      });
      totalAmount = totalAmountResult?.dataValues?.total || 0;
    }

    // Ensure totalAmount is a proper number, not a formatted string
    const finalTotalAmount = typeof totalAmount === 'string' 
      ? parseFloat(totalAmount.replace(/[^\d.]/g, '')) || 0
      : (typeof totalAmount === 'number' ? totalAmount : parseFloat(totalAmount) || 0);

    res.json({
      success: true,
      data: {
        totalReimburse,
        pendingReimburse,
        approvedReimburse,
        totalAmount: finalTotalAmount
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get reimburse history for Driver (based on their driver_id)
const getDriverReimburses = async (req, res) => {
  try {
    const userId = req.session.userId;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    // Get reimburses for this driver - use raw query to include approved_amount and transfer_proof
    const sequelize = req.app.get('sequelize');
    let reimbursesData = [];
    
    if (sequelize) {
      try {
        // Use raw query to get all columns including approved_amount, partial_approval_reason, and transfer_proof
        const results = await sequelize.query(
          `SELECT id, uuid, driver_id, employee_id, submitted_by, trip_id, amount, description, fuel_station, date, status, rejection_reason, receipt_photos, fuel_photos, created_at, updated_at,
           COALESCE(approved_amount, amount) as approved_amount, partial_approval_reason, transfer_proof, transfer_proof_uploaded_at,
           source_type, source_reference, wallet_snapshot
           FROM reimburses 
           WHERE driver_id = :driverId
           ORDER BY created_at DESC`,
          {
            replacements: { driverId: userId },
            type: QueryTypes.SELECT
          }
        );
        reimbursesData = results;
      } catch (err) {
        // Fallback: use Sequelize
        const reimburses = await Reimburse.findAll({
          where: { driver_id: userId },
          order: [['createdAt', 'DESC']],
          raw: true
        });
        reimbursesData = reimburses;
      }
    } else {
      // Fallback: use Sequelize
      const reimburses = await Reimburse.findAll({
        where: { driver_id: userId },
        order: [['createdAt', 'DESC']],
        raw: true
      });
      reimbursesData = reimburses;
    }

    const advanceMap = {};
    const advanceUuids = reimbursesData
      .filter(item => item.source_type === 'advance' && item.source_reference)
      .map(item => item.source_reference);

    if (advanceUuids.length > 0) {
      const advances = await AdvanceRequest.findAll({
        where: { uuid: { [Op.in]: advanceUuids } },
        attributes: ['uuid', 'title', 'requested_amount', 'approved_amount', 'remaining_amount', 'status']
      });
      advances.forEach(adv => {
        advanceMap[adv.uuid] = {
          uuid: adv.uuid,
          title: adv.title,
          approved_amount: Number(adv.approved_amount ?? 0),
          remaining_amount: Number(adv.remaining_amount ?? 0),
          status: adv.status
        };
      });
    }

    // Get trip and employee info for each reimburse
    const reimbursesWithDetails = await Promise.all(
      reimbursesData.map(async (reimburse) => {
        const trip = await Pengajuan.findOne({
          where: { uuid: reimburse.trip_id },
          include: [
            { model: Mobils, as: 'mobil' },
            { model: Users, as: 'user' },
            { model: Users, as: 'driver', attributes: ['uuid', 'name', 'email'] }
          ]
        });

        // Determine who submitted this reimburse
        let submitterName = null;
        let submitterRole = null;
        
        // Priority 1: Check source_type - if company_wallet or advance, it's Employee
        if (reimburse.source_type === 'company_wallet' || reimburse.source_type === 'advance') {
          submitterRole = 'Employee';
          submitterName = trip?.user?.name || null;
        }
        // Priority 2: Check employee_id or submitted_by
        else if (reimburse.employee_id || reimburse.submitted_by) {
          const submitterId = reimburse.employee_id || reimburse.submitted_by;
          if (submitterId === trip?.user_id) {
            submitterRole = 'Employee';
            submitterName = trip?.user?.name || null;
          } else if (submitterId === trip?.driver_id || submitterId === reimburse.driver_id) {
            submitterRole = 'Driver';
            submitterName = trip?.driver?.name || null;
          }
        }
        // Priority 3: Check if driver_id matches trip driver_id (Driver submitted)
        else if (reimburse.driver_id === trip?.driver_id) {
          submitterRole = 'Driver';
          submitterName = trip?.driver?.name || null;
        }
        // Priority 4: Default to Employee (trip.user_id)
        else if (trip?.user_id) {
          submitterRole = 'Employee';
          submitterName = trip?.user?.name || null;
        }

        return {
          ...reimburse,
          approved_amount: reimburse.approved_amount || parseFloat(reimburse.amount || 0),
          partial_approval_reason: reimburse.partial_approval_reason || null,
          transfer_proof: reimburse.transfer_proof || null,
          transfer_proof_uploaded_at: reimburse.transfer_proof_uploaded_at || null,
          source_type: reimburse.source_type || 'personal',
          source_reference: reimburse.source_reference || null,
          wallet_snapshot: reimburse.wallet_snapshot || null,
          submitter_name: submitterName,
          submitter_role: submitterRole,
          advance: reimburse.source_type === 'advance' && reimburse.source_reference
            ? (advanceMap[reimburse.source_reference] || null)
            : null,
          trip: trip ? {
            mobil: trip.mobil ? {
              no_polisi: trip.mobil.no_polisi,
              merk: trip.mobil.merk,
              nama: trip.mobil.nama
            } : null,
            user: trip.user ? {
              name: trip.user.name,
              email: trip.user.email
            } : null,
            driver: trip.driver ? {
              name: trip.driver.name,
              email: trip.driver.email
            } : null
          } : null
        };
      })
    );

    res.json({
      success: true,
      reimburses: reimbursesWithDetails
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get reimburse history for Employee (based on their trips)
const getEmployeeReimburses = async (req, res) => {
  try {
    const userId = req.session.userId;
    
    if (!userId) {
      return res.status(401).json({
        success: false,
        message: 'Unauthorized'
      });
    }

    // Get all trips for this employee
    const employeeTrips = await Pengajuan.findAll({
      where: { user_id: userId },
      attributes: ['uuid']
    });

    const tripIds = employeeTrips.map(trip => trip.uuid);

    if (tripIds.length === 0) {
      return res.json({
        success: true,
        reimburses: []
      });
    }

    // Get reimburses for employee trips - use raw query to include approved_amount
    const sequelize = req.app.get('sequelize');
    let reimbursesData = [];
    
    if (sequelize) {
      try {
        // Use raw query to get all columns including approved_amount
        const results = await sequelize.query(
          `SELECT id, uuid, driver_id, employee_id, submitted_by, trip_id, amount, description, fuel_station, date, status, rejection_reason, receipt_photos, fuel_photos, created_at, updated_at,
           COALESCE(approved_amount, amount) as approved_amount, partial_approval_reason,
           source_type, source_reference, wallet_snapshot
           FROM reimburses 
           WHERE trip_id IN (:tripIds)
           ORDER BY created_at DESC`,
          {
            replacements: { tripIds },
            type: QueryTypes.SELECT
          }
        );
        reimbursesData = results;
      } catch (err) {
        // Fallback: use Sequelize
    const reimburses = await Reimburse.findAll({
      where: { trip_id: { [Op.in]: tripIds } },
          order: [['createdAt', 'DESC']],
          raw: true
        });
        reimbursesData = reimburses;
      }
    } else {
      // Fallback: use Sequelize
      const reimburses = await Reimburse.findAll({
        where: { trip_id: { [Op.in]: tripIds } },
        order: [['createdAt', 'DESC']],
        raw: true
      });
      reimbursesData = reimburses;
    }

    const advanceMap = {};
    const advanceUuids = reimbursesData
      .filter(item => item.source_type === 'advance' && item.source_reference)
      .map(item => item.source_reference);

    if (advanceUuids.length > 0) {
      const advances = await AdvanceRequest.findAll({
        where: { uuid: { [Op.in]: advanceUuids } },
        attributes: ['uuid', 'title', 'approved_amount', 'remaining_amount', 'status']
      });
      advances.forEach(adv => {
        advanceMap[adv.uuid] = {
          uuid: adv.uuid,
          title: adv.title,
          approved_amount: Number(adv.approved_amount ?? 0),
          remaining_amount: Number(adv.remaining_amount ?? 0),
          status: adv.status
        };
      });
    }

    // Get trip and driver info for each reimburse
    const reimbursesWithDetails = await Promise.all(
      reimbursesData.map(async (reimburse) => {
        const trip = await Pengajuan.findOne({
          where: { uuid: reimburse.trip_id },
          include: [
            { model: Mobils, as: 'mobil' },
            { model: Users, as: 'driver' },
            { model: Users, as: 'user', attributes: ['uuid', 'name', 'email'] }
          ]
        });

        // Determine who submitted this reimburse
        let submitterName = null;
        let submitterRole = null;
        
        // Priority 1: Check source_type - if company_wallet or advance, it's Employee
        if (reimburse.source_type === 'company_wallet' || reimburse.source_type === 'advance') {
          submitterRole = 'Employee';
          submitterName = trip?.user?.name || null;
        }
        // Priority 2: Check employee_id or submitted_by
        else if (reimburse.employee_id || reimburse.submitted_by) {
          const submitterId = reimburse.employee_id || reimburse.submitted_by;
          if (submitterId === trip?.user_id) {
            submitterRole = 'Employee';
            submitterName = trip?.user?.name || null;
          } else if (submitterId === trip?.driver_id || submitterId === reimburse.driver_id) {
            submitterRole = 'Driver';
            submitterName = trip?.driver?.name || null;
          }
        }
        // Priority 3: Check if driver_id matches trip driver_id (Driver submitted)
        else if (reimburse.driver_id === trip?.driver_id) {
          submitterRole = 'Driver';
          submitterName = trip?.driver?.name || null;
        }
        // Priority 4: Default to Employee (trip.user_id)
        else if (trip?.user_id) {
          submitterRole = 'Employee';
          submitterName = trip?.user?.name || null;
        }

        return {
          ...reimburse,
          approved_amount: reimburse.approved_amount || parseFloat(reimburse.amount || 0),
          partial_approval_reason: reimburse.partial_approval_reason || null,
          source_type: reimburse.source_type || 'personal',
          source_reference: reimburse.source_reference || null,
          wallet_snapshot: reimburse.wallet_snapshot || null,
          submitter_name: submitterName,
          submitter_role: submitterRole,
          advance: reimburse.source_type === 'advance' && reimburse.source_reference
            ? (advanceMap[reimburse.source_reference] || null)
            : null,
          trip: trip ? {
            mobil: trip.mobil ? {
              no_polisi: trip.mobil.no_polisi,
              merk: trip.mobil.merk,
              nama: trip.mobil.nama
            } : null,
            driver: trip.driver ? {
              name: trip.driver.name
            } : null,
            user: trip.user ? {
              name: trip.user.name
            } : null
          } : null
        };
      })
    );

    res.json({
      success: true,
      reimburses: reimbursesWithDetails
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

// Get total reimburse for a specific trip
const getTripReimburseTotal = async (req, res) => {
  try {
    const { tripId } = req.params;
    
    if (!tripId) {
      return res.status(400).json({
        success: false,
        message: 'Trip ID is required'
      });
    }

    // Get all approved reimburses for this trip
    // Try to include approved_amount and partial_approval_reason if columns exist
    const sequelize = req.app.get('sequelize');
    let approvedReimburses;
    
    try {
      // Try to query with approved_amount and partial_approval_reason
      approvedReimburses = await sequelize.query(
        `SELECT id, uuid, driver_id, employee_id, submitted_by, trip_id, amount, description, fuel_station, date, status, rejection_reason, receipt_photos, fuel_photos, created_at, updated_at, 
         COALESCE(approved_amount, amount) as approved_amount, partial_approval_reason
         FROM reimburses 
         WHERE trip_id = :tripId AND status = 'approved'
         ORDER BY updated_at DESC`,
        {
          replacements: { tripId },
          type: QueryTypes.SELECT
        }
      );
    } catch (err) {
      // Fallback: use Sequelize findAll if columns don't exist
      approvedReimburses = await Reimburse.findAll({
      where: {
        trip_id: tripId,
        status: 'approved'
      },
      attributes: ['id', 'uuid', 'driver_id', 'employee_id', 'submitted_by', 'trip_id', 'amount', 'description', 'fuel_station', 'date', 'status', 'rejection_reason', 'receipt_photos', 'fuel_photos', 'created_at', 'updated_at', 'approved_amount', 'partial_approval_reason'],
        order: [['updated_at', 'DESC']],
        raw: true
    });
    }

    // Get all approved reimburses for location list (only approved ones)
    const allApprovedReimburses = await Reimburse.findAll({
      where: {
        trip_id: tripId,
        status: 'approved'
      },
      attributes: ['fuel_station', 'status', 'updated_at'],
      order: [['updated_at', 'ASC']]
    });

    // Calculate total amount from approved reimburses (use approved_amount if available, otherwise use amount)
    let totalAmount = 0;
    let latestApprovalDate = null;
    
    if (approvedReimburses.length > 0) {
      // Use approved_amount if available, otherwise use amount
          totalAmount = approvedReimburses.reduce((sum, reimburse) => {
        // approved_amount is already included in query result (or fallback to amount)
        const approvedAmount = reimburse.approved_amount !== undefined 
          ? parseFloat(reimburse.approved_amount || 0)
          : parseFloat(reimburse.amount || 0);
        return sum + approvedAmount;
          }, 0);
      
      // Get the latest approval date (from updated_at)
      latestApprovalDate = approvedReimburses[0].updated_at || approvedReimburses[0].updatedAt;
    }

    // Extract unique locations from approved reimburses only (excluding empty/null)
    const locations = [...new Set(
      allApprovedReimburses
        .map(r => r.fuel_station)
        .filter(loc => loc && loc.trim() !== '')
    )];

    // Get trip info with user, driver, and mobil
    const trip = await Pengajuan.findOne({
      where: { uuid: tripId },
      include: [
        { model: Users, as: 'user', attributes: ['uuid', 'name', 'nip'] },
        { model: Mobils, as: 'mobil', attributes: ['no_polisi', 'merk', 'nama'] },
        { model: Users, as: 'driver', attributes: ['uuid', 'name', 'nip'] }
      ]
    });

    // Get approved_amount and partial_approval_reason for each reimburse
    // Include all necessary fields for export
    const reimbursesWithDetails = await Promise.all(approvedReimburses.map(async (r) => {
      const approvedAmount = r.approved_amount !== undefined 
        ? parseFloat(r.approved_amount || 0)
        : parseFloat(r.amount || 0);
      
      // Determine borrower (submitter) - check if it's employee or driver
      let borrowerName = null;
      let borrowerRole = null;
      
      // Check if reimburse has employee_id or driver_id to determine submitter
      // For company_wallet or advance, it's always Employee
      // Otherwise, check if driver_id matches trip driver_id
      // Check submitted_by first (most reliable)
      if (r.submitted_by && trip) {
        if (r.submitted_by === trip.user_id) {
          borrowerName = trip?.user?.name || null;
          borrowerRole = 'Employee';
        } else if (r.submitted_by === trip.driver_id) {
          borrowerName = trip?.driver?.name || null;
          borrowerRole = 'Driver';
        }
      }
      // Fallback: check employee_id or driver_id
      if (!borrowerName) {
        if (r.employee_id || (trip && r.driver_id && r.driver_id !== trip.driver_id)) {
          borrowerName = trip?.user?.name || null;
          borrowerRole = 'Employee';
        } else if (r.driver_id && trip && r.driver_id === trip.driver_id) {
          borrowerName = trip?.driver?.name || null;
          borrowerRole = 'Driver';
        } else if (trip?.user) {
          borrowerName = trip.user.name;
          borrowerRole = 'Employee';
        }
      }
        
      return {
        uuid: r.uuid,
        amount: parseFloat(r.amount || 0),
        approved_amount: approvedAmount,
        partial_approval_reason: r.partial_approval_reason || null,
        approvedAt: r.updated_at || r.updatedAt,
        description: r.description || null,
        fuel_station: r.fuel_station || null,
        date: r.date || r.created_at || r.updated_at,
        borrower_name: borrowerName,
        borrower_role: borrowerRole,
        driver_name: trip?.driver?.name || null,
        car_plate: trip?.mobil?.no_polisi || null,
      };
    }));

    res.json({
      success: true,
      data: {
        totalAmount: totalAmount,
        count: approvedReimburses.length,
        latestApprovalDate: latestApprovalDate,
        locations: locations, // List of unique expense locations
        reimburses: reimbursesWithDetails
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Internal server error',
      error: error.message
    });
  }
};

export {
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
};
