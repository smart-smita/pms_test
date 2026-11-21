-- =====================================================================
-- Migration 112: Module-Wise Billing Master, Ledger & Idempotent Invoicing
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `billing_master` table
CREATE TABLE IF NOT EXISTS `billing_master` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `project_id` INT NOT NULL UNIQUE,
  `customer_id` INT NOT NULL,
  `total_contract_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_invoiced_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_received_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_outstanding_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `currency_id` INT DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create `module_billing_details` table
CREATE TABLE IF NOT EXISTS `module_billing_details` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `billing_master_id` INT NOT NULL,
  `project_id` INT NOT NULL,
  `module_type` ENUM('labour', 'materials', 'discipline') NOT NULL,
  `discipline_id` INT DEFAULT NULL,
  `contract_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `invoiced_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `received_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `outstanding_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_master` (`billing_master_id`),
  KEY `idx_project` (`project_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Extend `invoices` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'module_type');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN module_type ENUM('all', 'labour', 'materials', 'discipline') DEFAULT 'all' AFTER invoice_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'slab_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN slab_id INT DEFAULT NULL AFTER schedule_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'billing_period');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN billing_period VARCHAR(50) DEFAULT NULL AFTER due_date", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'billing_event_key');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN billing_event_key VARCHAR(150) DEFAULT NULL AFTER billing_period", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Unique constraint for idempotent slab / event generation
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'uq_slab_billing_event');
SET @sql = IF(@idx = 0, "ALTER TABLE invoices ADD UNIQUE KEY uq_slab_billing_event (slab_id, billing_event_key)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Extend `invoice_items` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_items' AND COLUMN_NAME = 'module_type');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_items ADD COLUMN module_type ENUM('labour', 'materials', 'discipline', 'other') DEFAULT 'other' AFTER item_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_items' AND COLUMN_NAME = 'discipline_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_items ADD COLUMN discipline_id INT DEFAULT NULL AFTER project_wbs_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_items' AND COLUMN_NAME = 'unit');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_items ADD COLUMN unit VARCHAR(50) DEFAULT NULL AFTER quantity", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_items' AND COLUMN_NAME = 'unit_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_items ADD COLUMN unit_id INT DEFAULT NULL AFTER unit", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

