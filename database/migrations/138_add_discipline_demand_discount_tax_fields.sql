-- Migration 138: Add Discount and Detailed Tax Breakdown fields to discipline_demands
-- Forward-only, idempotent migration according to Rule 9

SET @dbname = DATABASE();

-- 1. Add discount_amount
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'discount_amount');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN discount_amount DECIMAL(15,2) DEFAULT 0.00 AFTER basic_value", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Add discount_percentage
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'discount_percentage');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN discount_percentage DECIMAL(5,2) DEFAULT 0.00 AFTER discount_amount", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Add taxable_amount
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'taxable_amount');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN taxable_amount DECIMAL(15,2) DEFAULT 0.00 AFTER discount_percentage", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. Add tax_percentage
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'tax_percentage');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN tax_percentage DECIMAL(5,2) DEFAULT 0.00 AFTER total_tax_amount", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. Add tax_name
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'tax_name');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN tax_name VARCHAR(100) DEFAULT NULL AFTER tax_percentage", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6. Add tax_type
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'tax_type');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN tax_type VARCHAR(50) DEFAULT NULL AFTER tax_name", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7. Add foreign_tax_amount
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'foreign_tax_amount');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN foreign_tax_amount DECIMAL(15,2) DEFAULT 0.00 AFTER tax_type", "SELECT 1");
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 8. Backfill taxable_amount for existing demands where taxable_amount = 0
UPDATE discipline_demands
SET taxable_amount = basic_value
WHERE taxable_amount = 0.00 AND basic_value > 0.00;

