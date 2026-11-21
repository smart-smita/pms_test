-- =====================================================================
-- Migration 109: Global Masters, Tax Engine, Multi-Currency & Numbering Configuration
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Extend `measurement_units` & create `unit_master` view
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'measurement_units' AND COLUMN_NAME = 'system_type');
SET @sql = IF(@col = 0, "ALTER TABLE measurement_units ADD COLUMN system_type ENUM('metric', 'imperial', 'custom') DEFAULT 'metric' AFTER is_decimal_allowed", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'measurement_units' AND COLUMN_NAME = 'is_custom');
SET @sql = IF(@col = 0, "ALTER TABLE measurement_units ADD COLUMN is_custom TINYINT(1) DEFAULT 0 AFTER system_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Seed Imperial Units if missing
INSERT IGNORE INTO `measurement_units` (`unit_code`, `unit_name`, `symbol`, `is_decimal_allowed`, `system_type`, `is_custom`, `status`) VALUES
('INCH', 'Inch', 'in', 1, 'imperial', 0, 'active'),
('FT', 'Foot / Feet', 'ft', 1, 'imperial', 0, 'active'),
('YD', 'Yard', 'yd', 1, 'imperial', 0, 'active'),
('SQYD', 'Square Yard', 'sq.yd', 1, 'imperial', 0, 'active'),
('CUYD', 'Cubic Yard', 'cu.yd', 1, 'imperial', 0, 'active'),
('LBS', 'Pounds', 'lbs', 1, 'imperial', 0, 'active'),
('GAL', 'Gallon', 'gal', 1, 'imperial', 0, 'active'),
('DOZEN', 'Dozen (12 Nos)', 'doz', 0, 'custom', 0, 'active');

CREATE OR REPLACE VIEW unit_master AS SELECT * FROM measurement_units;

-- 2. Create `time_zones` master table
CREATE TABLE IF NOT EXISTS `time_zones` (
  `timezone_id` INT AUTO_INCREMENT PRIMARY KEY,
  `country_id` INT DEFAULT NULL,
  `timezone_name` VARCHAR(100) NOT NULL,
  `utc_offset` VARCHAR(20) NOT NULL,
  `standard_name` VARCHAR(100) DEFAULT NULL,
  `status` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `time_zones` (`timezone_id`, `country_id`, `timezone_name`, `utc_offset`, `standard_name`, `status`) VALUES
(1, 1, 'Asia/Kolkata', '+05:30', 'Indian Standard Time (IST)', 1),
(2, 2, 'Asia/Dubai', '+04:00', 'Gulf Standard Time (GST)', 1),
(3, 3, 'Asia/Riyadh', '+03:00', 'Arabia Standard Time (AST)', 1),
(4, 8, 'Europe/London', '+00:00', 'Greenwich Mean Time (GMT/BST)', 1),
(5, 9, 'America/New_York', '-05:00', 'Eastern Standard Time (EST/EDT)', 1),
(6, 9, 'America/Chicago', '-06:00', 'Central Standard Time (CST/CDT)', 1),
(7, 9, 'America/Denver', '-07:00', 'Mountain Standard Time (MST/MDT)', 1),
(8, 9, 'America/Los_Angeles', '-08:00', 'Pacific Standard Time (PST/PDT)', 1),
(9, 10, 'Asia/Singapore', '+08:00', 'Singapore Standard Time (SGT)', 1),
(10, 11, 'Australia/Sydney', '+10:00', 'Australian Eastern Time (AEST/AEDT)', 1),
(11, 18, 'Europe/Berlin', '+01:00', 'Central European Time (CET/CEST)', 1),
(12, 20, 'Asia/Tokyo', '+09:00', 'Japan Standard Time (JST)', 1);

-- 3. Create `payment_modes` master table
CREATE TABLE IF NOT EXISTS `payment_modes` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `mode_code` VARCHAR(50) NOT NULL UNIQUE,
  `mode_name` VARCHAR(100) NOT NULL,
  `description` VARCHAR(255) DEFAULT NULL,
  `is_system` TINYINT(1) DEFAULT 1,
  `status` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO `payment_modes` (`id`, `mode_code`, `mode_name`, `description`, `is_system`, `status`) VALUES
(1, 'CASH', 'Cash', 'Physical Cash payment', 1, 1),
(2, 'CREDIT_CARD', 'Credit Card', 'Credit card transaction', 1, 1),
(3, 'DEBIT_CARD', 'Debit Card', 'Debit card transaction', 1, 1),
(4, 'CHEQUE', 'Cheque', 'Bank Cheque / Draft', 1, 1),
(5, 'BANK_TRANSFER', 'Bank Transfer', 'NEFT / RTGS / IMPS / Wire Transfer', 1, 1),
(6, 'UPI', 'UPI', 'Unified Payments Interface', 1, 1),
(7, 'ONLINE', 'Online Payment Gateway', 'Payment gateway payment (Stripe/PayPal/Razorpay)', 1, 1),
(8, 'DEMAND_DRAFT', 'Demand Draft', 'Bank Demand Draft', 1, 1),
(9, 'CUSTOM', 'Custom Mode', 'Other custom mode of payment', 0, 1);

-- Modify customer_receipt_vouchers payment_mode from enum to varchar(50) for dynamic payment modes
ALTER TABLE customer_receipt_vouchers MODIFY COLUMN payment_mode VARCHAR(50) NOT NULL;

-- 4. Create `exchange_rates` history table
CREATE TABLE IF NOT EXISTS `exchange_rates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `from_currency_id` INT NOT NULL,
  `to_currency_id` INT NOT NULL,
  `rate` DECIMAL(15,6) NOT NULL,
  `effective_date` DATE NOT NULL,
  `created_by` INT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_from_to_date` (`from_currency_id`, `to_currency_id`, `effective_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Create `tax_slabs` table & extend `taxes` table
CREATE TABLE IF NOT EXISTS `tax_slabs` (
  `slab_id` INT AUTO_INCREMENT PRIMARY KEY,
  `tax_id` INT NOT NULL,
  `component_name` VARCHAR(100) NOT NULL,
  `component_code` VARCHAR(50) DEFAULT NULL,
  `percentage` DECIMAL(5,2) NOT NULL,
  `is_compound` TINYINT(1) DEFAULT 0,
  `sort_order` INT DEFAULT 1,
  `status` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_tax_id` (`tax_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'taxes' AND COLUMN_NAME = 'is_inclusive');
SET @sql = IF(@col = 0, "ALTER TABLE taxes ADD COLUMN is_inclusive TINYINT(1) DEFAULT 0 AFTER status", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'taxes' AND COLUMN_NAME = 'is_exemption_allowed');
SET @sql = IF(@col = 0, "ALTER TABLE taxes ADD COLUMN is_exemption_allowed TINYINT(1) DEFAULT 0 AFTER is_inclusive", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'taxes' AND COLUMN_NAME = 'rounding_method');
SET @sql = IF(@col = 0, "ALTER TABLE taxes ADD COLUMN rounding_method ENUM('round_half_up', 'floor', 'ceil') DEFAULT 'round_half_up' AFTER is_exemption_allowed", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Seed default tax slabs for Indian 18% GST (CGST 9% + SGST 9%)
INSERT INTO `tax_slabs` (`tax_id`, `component_name`, `component_code`, `percentage`, `is_compound`, `sort_order`, `status`)
SELECT tax_id, 'Central GST', 'CGST', 9.00, 0, 1, 1
FROM taxes WHERE (tax_name LIKE '%18%' OR tax_percentage = 18.00) AND (is_split = 1 OR tax_type = 'CGST_SGST')
LIMIT 1
ON DUPLICATE KEY UPDATE `component_name` = VALUES(`component_name`);

INSERT INTO `tax_slabs` (`tax_id`, `component_name`, `component_code`, `percentage`, `is_compound`, `sort_order`, `status`)
SELECT tax_id, 'State GST', 'SGST', 9.00, 0, 2, 1
FROM taxes WHERE (tax_name LIKE '%18%' OR tax_percentage = 18.00) AND (is_split = 1 OR tax_type = 'CGST_SGST')
LIMIT 1
ON DUPLICATE KEY UPDATE `component_name` = VALUES(`component_name`);

-- 6. Extend `number_series` table for configurable year type, scope, and delimiter
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'number_series' AND COLUMN_NAME = 'year_type');
SET @sql = IF(@col = 0, "ALTER TABLE number_series ADD COLUMN year_type ENUM('financial', 'calendar', 'none') DEFAULT 'financial' AFTER fiscal_year_enabled", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'number_series' AND COLUMN_NAME = 'scope_type');
SET @sql = IF(@col = 0, "ALTER TABLE number_series ADD COLUMN scope_type ENUM('global', 'country', 'company', 'project') DEFAULT 'global' AFTER year_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'number_series' AND COLUMN_NAME = 'scope_id');
SET @sql = IF(@col = 0, "ALTER TABLE number_series ADD COLUMN scope_id INT DEFAULT NULL AFTER scope_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 7. Extend `countries` table with date_format, number_format, unit_system, default_timezone_id
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'date_format');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN date_format VARCHAR(20) DEFAULT 'DD/MM/YYYY' AFTER address_format", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'number_format');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN number_format VARCHAR(20) DEFAULT 'en-IN' AFTER date_format", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'unit_system');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN unit_system ENUM('metric', 'imperial') DEFAULT 'metric' AFTER number_format", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'default_timezone_id');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN default_timezone_id INT DEFAULT NULL AFTER unit_system", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Update defaults for countries
UPDATE countries SET date_format = 'DD/MM/YYYY', number_format = 'en-IN', unit_system = 'metric', default_timezone_id = 1 WHERE country_code = 'IN';
UPDATE countries SET date_format = 'DD/MM/YYYY', number_format = 'en-AE', unit_system = 'metric', default_timezone_id = 2 WHERE country_code = 'AE';
UPDATE countries SET date_format = 'DD/MM/YYYY', number_format = 'en-SA', unit_system = 'metric', default_timezone_id = 3 WHERE country_code = 'SA';
UPDATE countries SET date_format = 'DD/MM/YYYY', number_format = 'en-GB', unit_system = 'metric', default_timezone_id = 4 WHERE country_code = 'GB';
UPDATE countries SET date_format = 'MM/DD/YYYY', number_format = 'en-US', unit_system = 'imperial', default_timezone_id = 5 WHERE country_code = 'US';

-- 8. Add exchange_rate & base_currency_amount columns to invoices, quotations, customer_receipt_vouchers
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'exchange_rate');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN exchange_rate DECIMAL(15,6) DEFAULT 1.000000 AFTER currency_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'base_currency_amount');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN base_currency_amount DECIMAL(15,2) DEFAULT NULL AFTER total_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'base_currency_amount');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN base_currency_amount DECIMAL(15,2) DEFAULT NULL AFTER total_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'currency_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN currency_id INT DEFAULT 1 AFTER invoice_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'exchange_rate');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN exchange_rate DECIMAL(15,6) DEFAULT 1.000000 AFTER currency_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'base_currency_amount');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN base_currency_amount DECIMAL(15,2) DEFAULT NULL AFTER total_amount_received", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

