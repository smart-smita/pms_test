-- Migration 123: Add project_type_id to discipline_item_templates & quotation_format_templates
-- Forward-only and idempotent

SET @dbname = DATABASE();

-- 1. Add project_type_id to discipline_item_templates if not exists
SET @query = (
  SELECT IF(
    EXISTS (
      SELECT 1 FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_item_templates' AND COLUMN_NAME = 'project_type_id'
    ),
    'SELECT 1',
    'ALTER TABLE `discipline_item_templates` ADD COLUMN `project_type_id` INT NULL DEFAULT NULL AFTER `customer_id`, ADD KEY `idx_dit_project_type` (`project_type_id`)'
  )
);
PREPARE stmt FROM @query;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Add project_type_id to quotation_format_templates if not exists
SET @query = (
  SELECT IF(
    EXISTS (
      SELECT 1 FROM information_schema.COLUMNS 
      WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'project_type_id'
    ),
    'SELECT 1',
    'ALTER TABLE `quotation_format_templates` ADD COLUMN `project_type_id` INT NULL DEFAULT NULL AFTER `description`, ADD KEY `idx_qft_project_type` (`project_type_id`)'
  )
);
PREPARE stmt FROM @query;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

