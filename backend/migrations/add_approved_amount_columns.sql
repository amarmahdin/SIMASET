-- Migration: Add approved_amount and partial_approval_reason columns to reimburses table
-- Run this SQL script in your MySQL database

-- Check if columns exist before adding (MySQL doesn't support IF NOT EXISTS for ALTER TABLE)
-- If columns already exist, these statements will fail but that's okay

ALTER TABLE reimburses 
ADD COLUMN approved_amount DECIMAL(10, 2) NULL COMMENT 'Jumlah yang disetujui oleh Finance (bisa berbeda dari amount yang diajukan)';

ALTER TABLE reimburses 
ADD COLUMN partial_approval_reason TEXT NULL COMMENT 'Alasan jika approved_amount berbeda dari amount yang diajukan';

-- Verify columns were added
SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE, COLUMN_COMMENT
FROM INFORMATION_SCHEMA.COLUMNS 
WHERE TABLE_SCHEMA = DATABASE() 
AND TABLE_NAME = 'reimburses' 
AND COLUMN_NAME IN ('approved_amount', 'partial_approval_reason');

