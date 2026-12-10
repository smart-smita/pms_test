-- Migration 169: Add Discipline Template Costing fields (Scope / Item Name, Unit, Qty, Rate, Amount)
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'scope');
SET @sql := IF(@exist = 0, 'ALTER TABLE wbs_template_details ADD COLUMN scope VARCHAR(255) NULL AFTER wbs_code', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'unit');
SET @sql := IF(@exist = 0, "ALTER TABLE wbs_template_details ADD COLUMN unit VARCHAR(50) NULL DEFAULT 'L.S' AFTER description", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'quantity');
SET @sql := IF(@exist = 0, 'ALTER TABLE wbs_template_details ADD COLUMN quantity DECIMAL(14,3) NOT NULL DEFAULT 1.000 AFTER unit', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'rate');
SET @sql := IF(@exist = 0, 'ALTER TABLE wbs_template_details ADD COLUMN rate DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER quantity', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'amount');
SET @sql := IF(@exist = 0, 'ALTER TABLE wbs_template_details ADD COLUMN amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER rate', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

