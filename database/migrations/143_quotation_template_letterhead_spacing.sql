-- =====================================================================
-- Migration 143: Configurable Header & Footer Spacing for Discipline Quotation Templates
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Extend `quotation_format_templates` with print layout and spacing configuration
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'print_layout_type');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN print_layout_type VARCHAR(50) NOT NULL DEFAULT "with_header_footer" AFTER layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'show_header');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN show_header TINYINT(1) NOT NULL DEFAULT 1 AFTER print_layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'show_footer');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN show_footer TINYINT(1) NOT NULL DEFAULT 1 AFTER show_header', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'reserve_header_space');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN reserve_header_space TINYINT(1) NOT NULL DEFAULT 0 AFTER show_footer', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'reserve_footer_space');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN reserve_footer_space TINYINT(1) NOT NULL DEFAULT 0 AFTER reserve_header_space', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'header_space_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN header_space_mm DECIMAL(6,2) NOT NULL DEFAULT 45.00 AFTER reserve_footer_space', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'footer_space_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN footer_space_mm DECIMAL(6,2) NOT NULL DEFAULT 30.00 AFTER header_space_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'left_margin_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN left_margin_mm DECIMAL(6,2) NOT NULL DEFAULT 15.00 AFTER footer_space_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'right_margin_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN right_margin_mm DECIMAL(6,2) NOT NULL DEFAULT 15.00 AFTER left_margin_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Also extend `quotation_templates` table if it exists for full cross-compatibility
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'print_layout_type');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN print_layout_type VARCHAR(50) NOT NULL DEFAULT "with_header_footer" AFTER layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'show_header');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN show_header TINYINT(1) NOT NULL DEFAULT 1 AFTER print_layout_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'show_footer');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN show_footer TINYINT(1) NOT NULL DEFAULT 1 AFTER show_header', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'reserve_header_space');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN reserve_header_space TINYINT(1) NOT NULL DEFAULT 0 AFTER show_footer', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'reserve_footer_space');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN reserve_footer_space TINYINT(1) NOT NULL DEFAULT 0 AFTER reserve_header_space', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'header_space_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN header_space_mm DECIMAL(6,2) NOT NULL DEFAULT 45.00 AFTER reserve_footer_space', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'footer_space_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN footer_space_mm DECIMAL(6,2) NOT NULL DEFAULT 30.00 AFTER header_space_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'left_margin_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN left_margin_mm DECIMAL(6,2) NOT NULL DEFAULT 15.00 AFTER footer_space_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_templates' AND COLUMN_NAME = 'right_margin_mm');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_templates ADD COLUMN right_margin_mm DECIMAL(6,2) NOT NULL DEFAULT 15.00 AFTER left_margin_mm', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SELECT 'Migration 143 executed successfully: Added print_layout_type and letterhead spacing columns.' AS result;

