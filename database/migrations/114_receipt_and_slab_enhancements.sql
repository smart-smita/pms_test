-- =====================================================================
-- Migration 114: Receipt and Slab Enhancements for Allocation
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Add customer_id to customer_receipt_vouchers
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN customer_id INT DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Add paid_amount to payment_slabs
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'paid_amount');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER calculated_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Backfill customer_id in customer_receipt_vouchers
UPDATE customer_receipt_vouchers crv
JOIN invoices inv ON crv.invoice_id = inv.invoice_id
SET crv.customer_id = inv.customer_id
WHERE crv.customer_id IS NULL AND inv.customer_id IS NOT NULL;

UPDATE customer_receipt_vouchers crv
JOIN project_customers pc ON crv.project_customer_id = pc.id
SET crv.customer_id = pc.customer_id
WHERE crv.customer_id IS NULL AND pc.customer_id IS NOT NULL;

