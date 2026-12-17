-- Add organization scoping (company_id) to social_login_settings
-- company_id = 0 represents global/platform-level defaults (Super Admin)
-- company_id > 0 represents organization-specific settings (Client Admin)

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'social_login_settings'
    AND COLUMN_NAME = 'company_id'
);
SET @sql_add_col := IF(@col_exists = 0,
  'ALTER TABLE social_login_settings ADD COLUMN company_id INT NOT NULL DEFAULT 0 AFTER id',
  'SELECT 1'
);
PREPARE stmt FROM @sql_add_col;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @old_uq := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'social_login_settings'
    AND INDEX_NAME = 'uq_social_provider'
);
SET @sql_drop_uq := IF(@old_uq > 0,
  'ALTER TABLE social_login_settings DROP INDEX uq_social_provider',
  'SELECT 1'
);
PREPARE stmt FROM @sql_drop_uq;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @new_uq := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'social_login_settings'
    AND INDEX_NAME = 'uq_social_company_provider'
);
SET @sql_add_uq := IF(@new_uq = 0,
  'ALTER TABLE social_login_settings ADD UNIQUE KEY uq_social_company_provider (company_id, provider)',
  'SELECT 1'
);
PREPARE stmt FROM @sql_add_uq;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

