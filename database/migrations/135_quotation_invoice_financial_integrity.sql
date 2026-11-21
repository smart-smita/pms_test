-- Migration 135: Quotation to Invoice Financial Integrity (Discount, Taxes, and Multi-Frequency Billing)
-- Forward-only and idempotent

-- 1. Extend invoices with financial breakdown snapshot columns
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'gross_amount');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN gross_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'discount_amount');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER gross_amount', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'discount_percentage');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN discount_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER discount_amount', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'taxable_amount');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN taxable_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER discount_percentage', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'tax_name');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN tax_name VARCHAR(150) NULL AFTER tax_type', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'tax_rate');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN tax_rate DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER tax_name', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'foreign_tax_amount');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN foreign_tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER tax_rate', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'tax_snapshot');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN tax_snapshot JSON NULL AFTER foreign_tax_amount', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'billing_frequency');
SET @sql := IF(@col_exist = 0, 
  "ALTER TABLE invoices ADD COLUMN billing_frequency ENUM('one_time', 'yearly', 'monthly', 'milestone') NOT NULL DEFAULT 'milestone' AFTER module_type", 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'billing_year');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN billing_year INT NULL AFTER billing_frequency', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'period_start_date');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN period_start_date DATE NULL AFTER billing_year', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'period_end_date');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE invoices ADD COLUMN period_end_date DATE NULL AFTER period_start_date', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Extend quotations with discount configuration and billing frequency
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'discount_type');
SET @sql := IF(@col_exist = 0, 
  "ALTER TABLE quotations ADD COLUMN discount_type ENUM('fixed', 'percentage', 'none') NOT NULL DEFAULT 'none' AFTER discount_amount", 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'discount_percentage');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE quotations ADD COLUMN discount_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER discount_type', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'billing_frequency');
SET @sql := IF(@col_exist = 0, 
  "ALTER TABLE quotations ADD COLUMN billing_frequency ENUM('one_time', 'yearly', 'monthly', 'milestone') NOT NULL DEFAULT 'milestone' AFTER planning_required", 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Backfill existing invoices
UPDATE invoices 
SET gross_amount = subtotal_amount, 
    taxable_amount = subtotal_amount 
WHERE gross_amount = 0.00 AND subtotal_amount > 0.00;

