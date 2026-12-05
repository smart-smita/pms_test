-- Migration 166: Align material_indents and material_indent_items columns with ProcurementRepository
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

-- 1. material_indents missing columns
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indents' AND COLUMN_NAME = 'indent_number');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indents ADD COLUMN indent_number VARCHAR(60) NULL AFTER indent_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indents' AND COLUMN_NAME = 'task_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indents ADD COLUMN task_id INT NULL DEFAULT NULL AFTER wbs_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indents' AND COLUMN_NAME = 'requested_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indents ADD COLUMN requested_by INT NULL DEFAULT NULL AFTER remarks', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indents' AND COLUMN_NAME = 'approved_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indents ADD COLUMN approved_by INT NULL DEFAULT NULL AFTER status', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indents' AND COLUMN_NAME = 'approved_at');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indents ADD COLUMN approved_at DATETIME NULL DEFAULT NULL AFTER approved_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE material_indents MODIFY COLUMN indent_code VARCHAR(60) NULL DEFAULT NULL;

-- 2. material_indent_items missing columns
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indent_items' AND COLUMN_NAME = 'requested_quantity');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indent_items ADD COLUMN requested_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000 AFTER material_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'material_indent_items' AND COLUMN_NAME = 'approved_quantity');
SET @sql := IF(@exist = 0, 'ALTER TABLE material_indent_items ADD COLUMN approved_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000 AFTER requested_quantity', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

ALTER TABLE material_indent_items MODIFY COLUMN material_name VARCHAR(255) NULL DEFAULT NULL;

