-- SQL Script untuk membersihkan FCM tokens yang tidak valid
-- 
-- WARNING: Script ini akan menghapus SEMUA FCM tokens dari database
-- Gunakan hanya jika Anda yakin semua tokens sudah tidak valid
-- atau untuk testing/development
--
-- Usage:
--   mysql -u root -p simaset_db < scripts/clean-invalid-fcm-tokens-sql.sql

USE simaset_db;

-- Opsi 1: Hapus semua FCM tokens (untuk reset total)
-- UPDATE users SET fcm_token = NULL WHERE fcm_token IS NOT NULL;

-- Opsi 2: Hapus FCM tokens untuk user tertentu (contoh)
-- UPDATE users SET fcm_token = NULL WHERE uuid = 'USER_UUID_HERE';

-- Opsi 3: Hapus FCM tokens yang lebih dari X hari tidak diupdate (contoh: 30 hari)
-- UPDATE users 
-- SET fcm_token = NULL 
-- WHERE fcm_token IS NOT NULL 
-- AND updated_at < DATE_SUB(NOW(), INTERVAL 30 DAY);

-- Opsi 4: Lihat semua user dengan FCM tokens (untuk review)
SELECT 
    uuid,
    name,
    email,
    fcm_token,
    updated_at,
    CASE 
        WHEN fcm_token IS NOT NULL THEN '✅ Ada Token'
        ELSE '❌ Tidak Ada Token'
    END as token_status
FROM users
WHERE fcm_token IS NOT NULL
ORDER BY updated_at DESC;

-- Opsi 5: Count users dengan FCM tokens
-- SELECT COUNT(*) as total_users_with_fcm_token
-- FROM users
-- WHERE fcm_token IS NOT NULL;

