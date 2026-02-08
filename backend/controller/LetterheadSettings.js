import LetterheadSettings from '../models/LetterheadSettingsModel.js';

// Get letterhead settings (singleton pattern - only one record)
export const getLetterheadSettings = async (req, res) => {
    try {
        // Try to sync table if it doesn't exist (first time setup)
        try {
            await LetterheadSettings.sync({ alter: false });
        } catch (syncError) {
            console.warn('[getLetterheadSettings] Table sync warning (may already exist):', syncError.message);
        }

        // Get the first (and only) letterhead settings record
        let settings = await LetterheadSettings.findOne({
            order: [['createdAt', 'DESC']]
        });

        if (!settings) {
            // Return default settings if none exist
            return res.status(200).json({
                success: true,
                data: {
                    company_name: 'PT MALAKA UTAMA',
                    address: 'Alamat Perusahaan',
                    phone: '+00 0000 0000',
                    email: 'email@contoh.com',
                    website: 'www.contoh.com',
                    logo_url: '/assets/logo.jpg'
                }
            });
        }

        res.status(200).json({
            success: true,
            data: {
                uuid: settings.uuid,
                company_name: settings.company_name,
                address: settings.address,
                phone: settings.phone,
                email: settings.email,
                website: settings.website,
                logo_url: settings.logo_url || '/assets/logo.jpg',
                updated_by: settings.updated_by,
                createdAt: settings.createdAt,
                updatedAt: settings.updatedAt
            }
        });
    } catch (error) {
        console.error('[getLetterheadSettings] Error:', error);
        res.status(500).json({
            success: false,
            msg: error.message
        });
    }
};

// Update letterhead settings (only Admin can update)
export const updateLetterheadSettings = async (req, res) => {
    try {
        const { company_name, address, phone, email, website, logo_url } = req.body;

        // Validate required fields
        if (!company_name || !address || !phone || !email || !website) {
            return res.status(400).json({
                success: false,
                msg: 'Semua field wajib diisi (company_name, address, phone, email, website)'
            });
        }

        // Get or create settings (singleton pattern - only one record)
        let settings = await LetterheadSettings.findOne({
            order: [['createdAt', 'DESC']]
        });

        if (!settings) {
            // Create new settings if none exist
            settings = await LetterheadSettings.create({
                company_name,
                address,
                phone,
                email,
                website,
                logo_url: logo_url || '/assets/logo.jpg',
                updated_by: req.userId
            });
        } else {
            // Update existing settings
            await settings.update({
                company_name,
                address,
                phone,
                email,
                website,
                logo_url: logo_url || settings.logo_url || '/assets/logo.jpg',
                updated_by: req.userId
            });
        }

        res.status(200).json({
            success: true,
            msg: 'Pengaturan kop surat berhasil diperbarui',
            data: {
                uuid: settings.uuid,
                company_name: settings.company_name,
                address: settings.address,
                phone: settings.phone,
                email: settings.email,
                website: settings.website,
                logo_url: settings.logo_url,
                updated_by: settings.updated_by,
                updatedAt: settings.updatedAt
            }
        });
    } catch (error) {
        console.error('[updateLetterheadSettings] Error:', error);
        res.status(500).json({
            success: false,
            msg: error.message
        });
    }
};
