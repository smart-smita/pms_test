-- Migration 148: Complete Labour & Contractor Workflow Extensions
-- Forward-only, idempotent migration extending existing templates, quotations, planning, and labour_payments.
-- Does NOT affect discipline or materials flows.

SET @dbname = DATABASE();

-- 1. Extend labour_discipline_templates
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'template_mode');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN template_mode ENUM('labour_only','contractor_only','labour_contractor') NOT NULL DEFAULT 'labour_only' AFTER template_name", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'country_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN country_id INT(11) DEFAULT NULL AFTER project_type_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'currency_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN currency_id INT(11) DEFAULT NULL AFTER country_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'tax_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN tax_id INT(11) DEFAULT NULL AFTER currency_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'discount_type');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN discount_type ENUM('none','percentage','fixed') NOT NULL DEFAULT 'none' AFTER tax_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'discount_value');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN discount_value DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER discount_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'payment_terms');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN payment_terms TEXT DEFAULT NULL AFTER description", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'terms_conditions');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN terms_conditions TEXT DEFAULT NULL AFTER payment_terms", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'validity_days');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN validity_days INT(11) NOT NULL DEFAULT 30 AFTER terms_conditions", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'format_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN format_template_id INT(11) DEFAULT NULL AFTER validity_days", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'version');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN version INT(11) NOT NULL DEFAULT 1 AFTER format_template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_templates' AND COLUMN_NAME = 'parent_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_templates ADD COLUMN parent_template_id INT(11) DEFAULT NULL AFTER version", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Extend labour_discipline_template_items
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'item_category');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN item_category ENUM('labour','contractor') NOT NULL DEFAULT 'labour' AFTER template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'contract_type');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN contract_type ENUM('fixed','quantity_rate','milestone','percentage') DEFAULT 'quantity_rate' AFTER labour_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'scope_of_work');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN scope_of_work TEXT DEFAULT NULL AFTER contract_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'milestone_terms');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN milestone_terms TEXT DEFAULT NULL AFTER scope_of_work", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'estimated_days');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN estimated_days DECIMAL(10,2) DEFAULT NULL AFTER default_hours", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_discipline_template_items' AND COLUMN_NAME = 'estimated_hours');
SET @sql = IF(@col = 0, "ALTER TABLE labour_discipline_template_items ADD COLUMN estimated_hours DECIMAL(10,2) DEFAULT NULL AFTER estimated_days", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Extend quotations with labour_sub_mode
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'labour_sub_mode');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN labour_sub_mode ENUM('labour_only','contractor_only','labour_contractor') DEFAULT NULL AFTER costing_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Extend quotation_wbs_labour
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'costing_category');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN costing_category ENUM('labour','contractor') NOT NULL DEFAULT 'labour' AFTER task_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'contractor_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN contractor_id INT(11) DEFAULT NULL AFTER labour_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'contract_type');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN contract_type ENUM('fixed','quantity_rate','milestone','percentage') DEFAULT 'quantity_rate' AFTER labour_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'worker_count');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN worker_count INT(11) NOT NULL DEFAULT 1 AFTER contract_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'estimated_days');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN estimated_days DECIMAL(10,2) DEFAULT NULL AFTER hours", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'milestone_terms');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_labour ADD COLUMN milestone_terms TEXT DEFAULT NULL AFTER remarks", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Extend planning_wbs_labour
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs_labour' AND COLUMN_NAME = 'costing_category');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs_labour ADD COLUMN costing_category ENUM('labour','contractor') NOT NULL DEFAULT 'labour' AFTER quotation_labour_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs_labour' AND COLUMN_NAME = 'contractor_id');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs_labour ADD COLUMN contractor_id INT(11) DEFAULT NULL AFTER labour_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs_labour' AND COLUMN_NAME = 'contract_type');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs_labour ADD COLUMN contract_type ENUM('fixed','quantity_rate','milestone','percentage') DEFAULT 'quantity_rate' AFTER labour_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs_labour' AND COLUMN_NAME = 'estimated_days');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs_labour ADD COLUMN estimated_days DECIMAL(10,2) DEFAULT NULL AFTER hours", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs_labour' AND COLUMN_NAME = 'milestone_terms');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs_labour ADD COLUMN milestone_terms TEXT DEFAULT NULL AFTER notes", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Extend labour_payments for contractor bills, retention, and advances
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'payment_category');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN payment_category ENUM('direct_labour','contractor_bill') NOT NULL DEFAULT 'direct_labour' AFTER payment_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'bill_number');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN bill_number VARCHAR(60) DEFAULT NULL AFTER payment_category", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'gross_amount');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN gross_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER total_hours", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'retention_amount');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN retention_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER gross_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'advance_deduction');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN advance_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER retention_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'other_deduction');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN other_deduction DECIMAL(12,2) NOT NULL DEFAULT 0.00 AFTER advance_deduction", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'measured_qty');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN measured_qty DECIMAL(12,2) DEFAULT NULL AFTER other_deduction", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'contract_rate');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN contract_rate DECIMAL(12,2) DEFAULT NULL AFTER measured_qty", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'wbs_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN wbs_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_payments' AND COLUMN_NAME = 'task_id');
SET @sql = IF(@col = 0, "ALTER TABLE labour_payments ADD COLUMN task_id INT(11) DEFAULT NULL AFTER wbs_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill existing contractor items in quotation_wbs_labour & planning_wbs_labour
UPDATE quotation_wbs_labour SET costing_category = 'contractor' WHERE labour_type = 'contractor' AND costing_category = 'labour';
UPDATE planning_wbs_labour SET costing_category = 'contractor' WHERE labour_type = 'contractor' AND costing_category = 'labour';
UPDATE labour_discipline_template_items SET item_category = 'contractor' WHERE labour_type = 'contractor' AND item_category = 'labour';

