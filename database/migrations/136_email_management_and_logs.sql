-- Migration 136: Email Management System, Centralized Email Logs, Customer Email Extensions, and System Email Configuration
-- Forward-only, idempotent migration

-- 1. Create email_logs table
CREATE TABLE IF NOT EXISTS `email_logs` (
  `email_id` INT AUTO_INCREMENT PRIMARY KEY,
  `module_name` VARCHAR(50) NOT NULL, -- 'quotations', 'demands', 'invoices', 'site_surveys', 'system'
  `ref_type` VARCHAR(50) NOT NULL,    -- 'quotation', 'demand', 'invoice', 'survey', 'test'
  `ref_id` INT NULL,
  `customer_id` INT NULL,
  `recipient` VARCHAR(255) NOT NULL,
  `cc_bcc` TEXT NULL,
  `subject` VARCHAR(255) NOT NULL,
  `attachment_reference` TEXT NULL,
  `email_type` VARCHAR(50) NOT NULL,   -- 'customer_dispatch', 'test_email', 'alert'
  `status` ENUM('pending', 'sent', 'failed', 'skipped_disabled') NOT NULL DEFAULT 'pending',
  `error_details` TEXT NULL,
  `sent_at` TIMESTAMP NULL,
  `triggered_by` INT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX `idx_email_logs_ref` (`ref_type`, `ref_id`),
  INDEX `idx_email_logs_status` (`status`),
  INDEX `idx_email_logs_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Extend customers table with billing and additional recipient emails
SET @exist_billing_email = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'billing_email');
SET @sql_billing_email = IF(@exist_billing_email = 0, 'ALTER TABLE `customers` ADD COLUMN `billing_email` VARCHAR(150) NULL AFTER `email`', 'SELECT 1');
PREPARE stmt_billing_email FROM @sql_billing_email;
EXECUTE stmt_billing_email;
DEALLOCATE PREPARE stmt_billing_email;

SET @exist_addl_emails = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'additional_recipients');
SET @sql_addl_emails = IF(@exist_addl_emails = 0, 'ALTER TABLE `customers` ADD COLUMN `additional_recipients` TEXT NULL AFTER `billing_email`', 'SELECT 1');
PREPARE stmt_addl_emails FROM @sql_addl_emails;
EXECUTE stmt_addl_emails;
DEALLOCATE PREPARE stmt_addl_emails;

SET @exist_cc_emails = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'customers' AND column_name = 'cc_recipients');
SET @sql_cc_emails = IF(@exist_cc_emails = 0, 'ALTER TABLE `customers` ADD COLUMN `cc_recipients` TEXT NULL AFTER `additional_recipients`', 'SELECT 1');
PREPARE stmt_cc_emails FROM @sql_cc_emails;
EXECUTE stmt_cc_emails;
DEALLOCATE PREPARE stmt_cc_emails;

-- 3. Seed email_configuration entries in system_settings if not present
INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_value`, `setting_group`, `description`)
VALUES 
  ('email_enabled', '1', 'email_configuration', 'Global email switch (1=ON, 0=OFF)'),
  ('smtp_encryption', 'ssl', 'email_configuration', 'SMTP Encryption (none, ssl, tls)'),
  ('from_name', 'PMS ERP', 'email_configuration', 'From display name for outgoing emails'),
  ('smtp_reply_to', 'api-email@unitglo.com', 'email_configuration', 'Default Reply-To email address');
