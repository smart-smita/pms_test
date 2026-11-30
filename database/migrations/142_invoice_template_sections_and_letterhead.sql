-- Migration 142: Add sections_config to invoice_templates for drag-and-drop divs and letterhead spacing
-- Forward-only idempotent migration

SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'invoice_templates'
    AND COLUMN_NAME = 'sections_config'
);

SET @stmt = IF(@col_exists = 0,
  'ALTER TABLE invoice_templates ADD COLUMN sections_config LONGTEXT NULL AFTER footer_config',
  'SELECT "sections_config column already exists"'
);
PREPARE stmt FROM @stmt;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

