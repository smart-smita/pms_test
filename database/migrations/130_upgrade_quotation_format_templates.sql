-- Migration 130: Upgrade quotation format templates with JSON layouts, multi-page settings, payment cycles, and quotation snapshots
-- Idempotent, forward-only

-- 1. Add columns to quotation_format_templates
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'sections_config');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN sections_config LONGTEXT NULL AFTER layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'page_settings');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN page_settings LONGTEXT NULL AFTER sections_config', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'payment_cycle_config');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN payment_cycle_config LONGTEXT NULL AFTER page_settings', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'default_terms');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN default_terms LONGTEXT NULL AFTER payment_cycle_config', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Add template_snapshot to quotations
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'template_snapshot');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotations ADD COLUMN template_snapshot LONGTEXT NULL AFTER terms_conditions', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

