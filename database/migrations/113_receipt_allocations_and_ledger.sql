-- =====================================================================
-- Migration 113: Receipt Allocations Ledger & Financial Transaction History
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `receipt_allocations` table
CREATE TABLE IF NOT EXISTS `receipt_allocations` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `receipt_id` INT NOT NULL,
  `invoice_id` INT DEFAULT NULL,
  `slab_id` INT DEFAULT NULL,
  `module_type` ENUM('all', 'labour', 'materials', 'discipline') DEFAULT 'all',
  `allocated_amount` DECIMAL(15,2) NOT NULL,
  `method` ENUM('fifo', 'manual_slab', 'direct_invoice') NOT NULL DEFAULT 'fifo',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_receipt` (`receipt_id`),
  KEY `idx_invoice` (`invoice_id`),
  KEY `idx_slab` (`slab_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create `financial_transaction_history` table
CREATE TABLE IF NOT EXISTS `financial_transaction_history` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `transaction_type` ENUM('receipt_created', 'receipt_allocated', 'receipt_cancelled', 'invoice_created', 'reversal') NOT NULL,
  `entity_type` VARCHAR(50) NOT NULL,
  `entity_id` INT NOT NULL,
  `project_id` INT DEFAULT NULL,
  `customer_id` INT DEFAULT NULL,
  `amount` DECIMAL(15,2) NOT NULL,
  `reference_id` INT DEFAULT NULL,
  `remarks` TEXT DEFAULT NULL,
  `created_by` INT DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_entity` (`entity_type`, `entity_id`),
  KEY `idx_proj_cust` (`project_id`, `customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Extend `customer_receipt_vouchers`
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'project_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN project_id INT DEFAULT NULL AFTER invoice_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'slab_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN slab_id INT DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'payment_mode_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN payment_mode_id INT DEFAULT NULL AFTER payment_mode", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'allocated_amount');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN allocated_amount DECIMAL(15,2) DEFAULT 0.00 AFTER total_amount_received", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'unallocated_amount');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN unallocated_amount DECIMAL(15,2) DEFAULT 0.00 AFTER allocated_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'is_cancelled');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN is_cancelled TINYINT(1) DEFAULT 0 AFTER clearance_status", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'cancelled_at');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN cancelled_at DATETIME DEFAULT NULL AFTER is_cancelled", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'cancellation_reason');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN cancellation_reason TEXT DEFAULT NULL AFTER cancelled_at", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill project_id into customer_receipt_vouchers from invoices where missing
UPDATE customer_receipt_vouchers crv
JOIN invoices inv ON crv.invoice_id = inv.invoice_id
SET crv.project_id = inv.project_id
WHERE crv.project_id IS NULL;

-- Initialise allocated_amount and unallocated_amount for historical receipts
UPDATE customer_receipt_vouchers
SET allocated_amount = total_amount_received, unallocated_amount = 0.00
WHERE allocated_amount = 0.00 AND total_amount_received > 0;

