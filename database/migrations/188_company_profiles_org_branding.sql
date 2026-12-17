-- 188_company_profiles_org_branding.sql
-- Add organization branding & login URL columns to company_profiles

SET @db := DATABASE();
SET @cp_exists := (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles');

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='org_code')=0,
  'ALTER TABLE company_profiles ADD COLUMN org_code VARCHAR(50) DEFAULT NULL AFTER short_name', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='org_slug')=0,
  'ALTER TABLE company_profiles ADD COLUMN org_slug VARCHAR(100) DEFAULT NULL AFTER org_code', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='category_id')=0,
  'ALTER TABLE company_profiles ADD COLUMN category_id INT DEFAULT NULL AFTER org_slug', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='tagline')=0,
  'ALTER TABLE company_profiles ADD COLUMN tagline VARCHAR(255) DEFAULT NULL AFTER company_name', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='login_bg_url')=0,
  'ALTER TABLE company_profiles ADD COLUMN login_bg_url VARCHAR(500) DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='primary_color')=0,
  'ALTER TABLE company_profiles ADD COLUMN primary_color VARCHAR(20) DEFAULT ''#1d4ed8''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='secondary_color')=0,
  'ALTER TABLE company_profiles ADD COLUMN secondary_color VARCHAR(20) DEFAULT ''#0f172a''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='login_message')=0,
  'ALTER TABLE company_profiles ADD COLUMN login_message VARCHAR(255) DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='enabled_modules')=0,
  'ALTER TABLE company_profiles ADD COLUMN enabled_modules JSON DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='timezone')=0,
  'ALTER TABLE company_profiles ADD COLUMN timezone VARCHAR(64) DEFAULT ''Asia/Kolkata''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profiles' AND COLUMN_NAME='currency')=0,
  'ALTER TABLE company_profiles ADD COLUMN currency VARCHAR(16) DEFAULT ''INR''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0,
  'UPDATE company_profiles SET org_code = CONCAT(''ORG'', LPAD(profile_id, 3, ''0'')), org_slug = LOWER(CONCAT(''org'', LPAD(profile_id, 3, ''0''))) WHERE org_code IS NULL OR org_slug IS NULL',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

