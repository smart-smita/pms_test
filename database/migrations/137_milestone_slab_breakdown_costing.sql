-- Migration 137: Milestone Slab Breakdown Costing (Base Amount, Discount Amount, Tax Amount)
-- Forward-only, idempotent migration according to Rule 9

SET @dbname = DATABASE();

-- 1. Add base_amount to payment_slabs if not exists
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'base_amount');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN base_amount DECIMAL(15,2) DEFAULT NULL AFTER fixed_amount", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Add discount_amount to payment_slabs if not exists
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'discount_amount');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN discount_amount DECIMAL(15,2) DEFAULT NULL AFTER base_amount", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Add tax_amount to payment_slabs if not exists
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'tax_amount');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN tax_amount DECIMAL(15,2) DEFAULT NULL AFTER discount_amount", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Reconcile existing payment slabs with their quotation financial values
UPDATE payment_slabs ps
JOIN quotations q ON ps.quotation_id = q.quotation_id
SET 
  ps.base_amount = ROUND((COALESCE(q.subtotal_amount, ps.calculated_amount) * COALESCE(ps.percentage, 100)) / 100, 2),
  ps.discount_amount = ROUND((COALESCE(q.discount_amount, 0.00) * COALESCE(ps.percentage, 100)) / 100, 2),
  ps.tax_amount = ROUND((COALESCE(q.tax_amount, 0.00) * COALESCE(ps.percentage, 100)) / 100, 2),
  ps.calculated_amount = ROUND((COALESCE(q.total_amount, ps.calculated_amount) * COALESCE(ps.percentage, 100)) / 100, 2)
WHERE ps.percentage IS NOT NULL AND ps.percentage > 0;

