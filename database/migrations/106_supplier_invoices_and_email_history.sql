-- =====================================================================
-- Migration 106: Supplier Invoices Extension, Line Items & Email History
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Extend vendor_invoices table with supplier invoice metadata and tax fields
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'vendor_id');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN vendor_id INT(11) NULL AFTER vendor_name', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'due_date');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN due_date DATE NULL AFTER invoice_date', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'reference_number');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN reference_number VARCHAR(100) NULL AFTER invoice_number', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'payment_terms');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN payment_terms VARCHAR(255) NULL AFTER due_date', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'currency');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN currency VARCHAR(10) NOT NULL DEFAULT \'INR\' AFTER payment_terms', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'subtotal_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN subtotal_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER invoice_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'discount_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'taxable_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN taxable_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER discount_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'cgst_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN cgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER tax_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'sgst_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN sgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER cgst_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'igst_amount');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN igst_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER sgst_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'other_charges');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN other_charges DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER igst_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'amount_in_words');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN amount_in_words TEXT NULL AFTER payable_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'notes');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN notes TEXT NULL AFTER amount_in_words', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'terms_conditions');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN terms_conditions TEXT NULL AFTER notes', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'pdf_path');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN pdf_path VARCHAR(255) NULL AFTER terms_conditions', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'created_by');
SET @sql = IF(@col_exists = 0, 'ALTER TABLE vendor_invoices ADD COLUMN created_by INT(11) NULL AFTER pdf_path', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Add foreign key constraint to vendors if not exists
SET @fk_exists = (
  SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS 
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND CONSTRAINT_NAME = 'fk_vendor_invoices_vendor'
);
SET @sql = IF(@fk_exists = 0, 'ALTER TABLE vendor_invoices ADD CONSTRAINT fk_vendor_invoices_vendor FOREIGN KEY (vendor_id) REFERENCES vendors (vendor_id) ON DELETE SET NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Create vendor_invoice_items table for line item details
CREATE TABLE IF NOT EXISTS `vendor_invoice_items` (
  `id` INT(11) NOT NULL AUTO_INCREMENT,
  `vendor_invoice_id` INT(11) NOT NULL,
  `material_id` INT(11) DEFAULT NULL,
  `material_code` VARCHAR(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `material_name` VARCHAR(150) COLLATE utf8mb4_unicode_ci NOT NULL,
  `hsn_sac_code` VARCHAR(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `description` TEXT COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `quantity` DECIMAL(12,2) NOT NULL DEFAULT 1.00,
  `unit` VARCHAR(50) COLLATE utf8mb4_unicode_ci DEFAULT 'Nos',
  `rate` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `discount_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `taxable_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tax_percentage` DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  `cgst_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `sgst_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `igst_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `tax_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `total_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `created_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_vii_invoice` (`vendor_invoice_id`),
  KEY `idx_vii_material` (`material_id`),
  CONSTRAINT `fk_vii_invoice` FOREIGN KEY (`vendor_invoice_id`) REFERENCES `vendor_invoices` (`vendor_invoice_id`) ON DELETE CASCADE,
  CONSTRAINT `fk_vii_material` FOREIGN KEY (`material_id`) REFERENCES `materials` (`material_id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create vendor_invoice_emails table for email dispatch history
CREATE TABLE IF NOT EXISTS `vendor_invoice_emails` (
  `email_id` INT(11) NOT NULL AUTO_INCREMENT,
  `vendor_invoice_id` INT(11) NOT NULL,
  `recipient_email` VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `subject` VARCHAR(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email_body` TEXT COLLATE utf8mb4_unicode_ci NOT NULL,
  `attachment_path` VARCHAR(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sent_by` INT(11) DEFAULT NULL,
  `sent_at` TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  `delivery_status` ENUM('queued', 'sent_to_smtp', 'failed', 'delivered') COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'sent_to_smtp',
  `smtp_response` TEXT COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `failure_reason` TEXT COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ip_address` VARCHAR(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`email_id`),
  KEY `idx_vie_invoice` (`vendor_invoice_id`),
  CONSTRAINT `fk_vie_invoice` FOREIGN KEY (`vendor_invoice_id`) REFERENCES `vendor_invoices` (`vendor_invoice_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Register permissions for vendor_invoices if missing
INSERT IGNORE INTO `permissions` (`module`, `action`, `permission_code`) VALUES
  ('vendor_invoices', 'view', 'vendor_invoices_view'),
  ('vendor_invoices', 'create', 'vendor_invoices_create'),
  ('vendor_invoices', 'update', 'vendor_invoices_update'),
  ('vendor_invoices', 'send_email', 'vendor_invoices_send_email'),
  ('vendor_invoices', 'cancel', 'vendor_invoices_cancel');

-- Grant all vendor_invoices permissions to Admin (role_id = 1)
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT 1, id FROM `permissions` WHERE `module` = 'vendor_invoices';

-- Also grant to Super Admin (role_id = 2) if it exists
INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.role_id, p.id 
FROM `roles` r 
CROSS JOIN `permissions` p 
WHERE r.role_name = 'Super Admin' AND p.module = 'vendor_invoices';
