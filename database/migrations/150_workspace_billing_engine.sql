-- Migration 150: Project Workspace Billing Engine, Cumulative Slabs, Certified %, Extra Quotations & Audit Events
-- Forward-only, idempotent migration.

SET @dbname = DATABASE();

-- 1. Extend quotations for Extra Quotations (Variation / Additional Work)
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'is_extra');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN is_extra TINYINT(1) NOT NULL DEFAULT 0 AFTER status", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'parent_quotation_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN parent_quotation_id INT(11) DEFAULT NULL AFTER is_extra", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'extra_reason');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN extra_reason TEXT DEFAULT NULL AFTER parent_quotation_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Extend payment_slabs with cumulative_percent, trigger_type variants, retention & advance adjustment
ALTER TABLE payment_slabs MODIFY COLUMN trigger_type ENUM('date','milestone','manual','completion','on_acceptance','completion_percent','milestone_manual','delivery') NOT NULL DEFAULT 'completion_percent';

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'cumulative_percent');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN cumulative_percent DECIMAL(5,2) DEFAULT NULL AFTER percentage", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'retention_percent');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN retention_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER tax_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'advance_deduction');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN advance_deduction DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER retention_percent", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Extend discipline_demands for slab linkage, certified_percent, template selection & extra work
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'certified_percent');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN certified_percent DECIMAL(5,2) DEFAULT NULL AFTER slab_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'invoice_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN invoice_template_id INT(11) DEFAULT NULL AFTER certified_percent", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'survey_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN survey_template_id INT(11) DEFAULT NULL AFTER invoice_template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'is_extra');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN is_extra TINYINT(1) NOT NULL DEFAULT 0 AFTER survey_template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'extra_reason');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN extra_reason TEXT DEFAULT NULL AFTER is_extra", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Extend site_surveys with certified_percent, verified_by, verified_at
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'certified_percent');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN certified_percent DECIMAL(5,2) DEFAULT NULL AFTER status", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'verified_by');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN verified_by INT(11) DEFAULT NULL AFTER certified_percent", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'verified_at');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN verified_at DATETIME DEFAULT NULL AFTER verified_by", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Extend invoices with is_extra, extra_reason, survey_template_id
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'is_extra');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN is_extra TINYINT(1) NOT NULL DEFAULT 0 AFTER status", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'extra_reason');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN extra_reason TEXT DEFAULT NULL AFTER is_extra", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'survey_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN survey_template_id INT(11) DEFAULT NULL AFTER template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Extend projects with configurable workspace billing rules
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'completion_basis');
SET @sql = IF(@col = 0, "ALTER TABLE projects ADD COLUMN completion_basis ENUM('project','per_customer_unit') NOT NULL DEFAULT 'project'", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'allow_prorata_billing');
SET @sql = IF(@col = 0, "ALTER TABLE projects ADD COLUMN allow_prorata_billing TINYINT(1) NOT NULL DEFAULT 0", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'require_survey_before_invoice');
SET @sql = IF(@col = 0, "ALTER TABLE projects ADD COLUMN require_survey_before_invoice TINYINT(1) NOT NULL DEFAULT 1", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'require_customer_approval');
SET @sql = IF(@col = 0, "ALTER TABLE projects ADD COLUMN require_customer_approval TINYINT(1) NOT NULL DEFAULT 0", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 7. Create project_billing_events audit/ledger table
CREATE TABLE IF NOT EXISTS project_billing_events (
  event_id INT(11) NOT NULL AUTO_INCREMENT,
  project_id INT(11) NOT NULL,
  quotation_id INT(11) DEFAULT NULL,
  slab_id INT(11) DEFAULT NULL,
  customer_id INT(11) DEFAULT NULL,
  event_type VARCHAR(60) NOT NULL,
  certified_percent DECIMAL(5,2) DEFAULT NULL,
  reported_percent DECIMAL(5,2) DEFAULT NULL,
  amount DECIMAL(15,2) DEFAULT NULL,
  details TEXT DEFAULT NULL,
  created_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (event_id),
  KEY idx_pbe_proj (project_id),
  KEY idx_pbe_quot_slab (quotation_id, slab_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

