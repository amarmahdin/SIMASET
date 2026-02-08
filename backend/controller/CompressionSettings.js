import CompressionSettings from '../models/CompressionSettingsModel.js';
import { clearCompressionSettingsCache } from '../utils/getCompressionSettings.js';
import { Op } from 'sequelize';

// Get compression settings (only one record, singleton pattern)
export const getCompressionSettings = async (req, res) => {
    try {
        // Try to sync table if it doesn't exist (first time setup)
        try {
            await CompressionSettings.sync({ alter: false });
        } catch (syncError) {
            console.warn('[getCompressionSettings] Table sync warning (may already exist):', syncError.message);
        }

        // Get the first (and only) compression settings record
        // If none exists, return default values (both enabled)
        let settings = await CompressionSettings.findOne({
            order: [['createdAt', 'DESC']]
        });

        if (!settings) {
            // Return default settings if none exist
            return res.status(200).json({
                success: true,
                data: {
                    compress_video: true,
                    compress_photo: true
                }
            });
        }

        res.status(200).json({
            success: true,
            data: {
                compress_video: settings.compress_video,
                compress_photo: settings.compress_photo
            }
        });
    } catch (error) {
        console.error('[getCompressionSettings] Error:', error);
        console.error('[getCompressionSettings] Error stack:', error.stack);
        // Return default values on error instead of 500
        res.status(200).json({
            success: true,
            data: {
                compress_video: true,
                compress_photo: true
            }
        });
    }
};

// Update compression settings (only Admin can update)
export const updateCompressionSettings = async (req, res) => {
    try {
        const { compress_video, compress_photo } = req.body;

        // Validate input
        if (typeof compress_video !== 'boolean' || typeof compress_photo !== 'boolean') {
            return res.status(400).json({
                success: false,
                msg: 'compress_video dan compress_photo harus boolean (true/false)'
            });
        }

        // Get or create settings (singleton pattern - only one record)
        let settings = await CompressionSettings.findOne({
            order: [['createdAt', 'DESC']]
        });

        if (!settings) {
            // Create new settings if none exist
            settings = await CompressionSettings.create({
                compress_video,
                compress_photo,
                updated_by: req.userId
            });
        } else {
            // Update existing settings
            await settings.update({
                compress_video,
                compress_photo,
                updated_by: req.userId
            });
        }

        // Clear cache after update
        clearCompressionSettingsCache();

        res.status(200).json({
            success: true,
            msg: 'Pengaturan kompresi berhasil diperbarui',
            data: {
                compress_video: settings.compress_video,
                compress_photo: settings.compress_photo
            }
        });
    } catch (error) {
        console.error('[updateCompressionSettings] Error:', error);
        res.status(500).json({
            success: false,
            msg: error.message
        });
    }
};

