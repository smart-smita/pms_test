-- =====================================================================
-- Migration 144: Discipline Labour & Materials Quotation Templates
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Extend `quotation_format_templates` with costing_mode and section flags
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'costing_mode');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN costing_mode ENUM("turnkey", "labour_only", "materials_only", "combined") NOT NULL DEFAULT "turnkey" AFTER layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'show_labour_costing');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN show_labour_costing TINYINT(1) NOT NULL DEFAULT 1 AFTER show_discipline_summary', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'show_materials_costing');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN show_materials_costing TINYINT(1) NOT NULL DEFAULT 1 AFTER show_labour_costing', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'show_cost_summary');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN show_cost_summary TINYINT(1) NOT NULL DEFAULT 1 AFTER show_materials_costing', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Extend `quotations` table with costing_type
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'costing_type');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotations ADD COLUMN costing_type ENUM("turnkey", "labour_only", "materials_only", "combined") NOT NULL DEFAULT "turnkey" AFTER quotation_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Extend `quotation_wbs_labour` with task_id, unit, and remarks
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'task_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_labour ADD COLUMN task_id INT DEFAULT NULL AFTER quotation_discipline_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'unit');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_labour ADD COLUMN unit VARCHAR(30) DEFAULT "Days" AFTER hours', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_labour' AND COLUMN_NAME = 'remarks');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_labour ADD COLUMN remarks VARCHAR(255) DEFAULT NULL AFTER amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Extend `quotation_wbs_material` with task_id, material_code, and remarks
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_material' AND COLUMN_NAME = 'task_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_material ADD COLUMN task_id INT DEFAULT NULL AFTER quotation_discipline_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_material' AND COLUMN_NAME = 'material_code');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_material ADD COLUMN material_code VARCHAR(100) DEFAULT NULL AFTER material_name', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_material' AND COLUMN_NAME = 'remarks');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_wbs_material ADD COLUMN remarks VARCHAR(255) DEFAULT NULL AFTER amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Seed Default Costing Format Templates (if not present)
INSERT INTO `quotation_format_templates` 
  (`template_name`, `description`, `layout_type`, `costing_mode`, `show_company_profile`, `show_customer_details`, `show_project_details`, `show_discipline_summary`, `show_labour_costing`, `show_materials_costing`, `show_cost_summary`, `show_itemized_breakdown`, `show_terms_conditions`, `show_payment_slabs`, `show_signatures`, `is_active`)
SELECT 
  'Discipline - Labour Costing Quotation',
  'Commercial Discipline quotation focused on detailed workforce, skill categories, daily/hourly rates, and labour execution costs.',
  'modern_geometric',
  'labour_only',
  1, 1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM `quotation_format_templates` WHERE `template_name` = 'Discipline - Labour Costing Quotation');

INSERT INTO `quotation_format_templates` 
  (`template_name`, `description`, `layout_type`, `costing_mode`, `show_company_profile`, `show_customer_details`, `show_project_details`, `show_discipline_summary`, `show_labour_costing`, `show_materials_costing`, `show_cost_summary`, `show_itemized_breakdown`, `show_terms_conditions`, `show_payment_slabs`, `show_signatures`, `is_active`)
SELECT 
  'Discipline - Materials Costing Quotation',
  'Commercial Discipline quotation focused on bill of materials, engineering specifications, unit supply rates, and delivery costs.',
  'modern_geometric',
  'materials_only',
  1, 1, 1, 1, 0, 1, 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM `quotation_format_templates` WHERE `template_name` = 'Discipline - Materials Costing Quotation');

INSERT INTO `quotation_format_templates` 
  (`template_name`, `description`, `layout_type`, `costing_mode`, `show_company_profile`, `show_customer_details`, `show_project_details`, `show_discipline_summary`, `show_labour_costing`, `show_materials_costing`, `show_cost_summary`, `show_itemized_breakdown`, `show_terms_conditions`, `show_payment_slabs`, `show_signatures`, `is_active`)
SELECT 
  'Discipline - Labour & Materials Combined Quotation',
  'Comprehensive Discipline commercial proposal including both separate Labour Costing and Materials Costing tables with unified Cost Summary.',
  'modern_geometric',
  'combined',
  1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM `quotation_format_templates` WHERE `template_name` = 'Discipline - Labour & Materials Combined Quotation');

SELECT 'Migration 144 executed successfully: Added costing_mode, section flags, and seeded Labour & Materials Discipline templates.' AS result;

