-- 187_multi_org_branding_and_categories.sql
-- Dynamic organization categories + organization branding & login URL fields on company_profile

CREATE TABLE IF NOT EXISTS organization_categories (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category_name VARCHAR(120) NOT NULL,
  category_code VARCHAR(50) NOT NULL,
  description VARCHAR(255) DEFAULT NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_org_cat_code (category_code)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO organization_categories (category_name, category_code, description, status) VALUES
  ('Construction & Civil', 'CONSTRUCTION', 'General contractors and civil engineering firms', 'active'),
  ('Real Estate & Developers', 'DEVELproceedOPERS', 'Property developers and real estate builders', 'active'),
  ('MEP & Engineering', 'MEP', 'Mechanical, Electrical, and Plumbing contractors', 'active'),
  ('Interior & Fit-Out', 'FITOUT', 'Commercial and residential fit-out specialists', 'active');

-- Guarded idempotent column additions on company_profile (only if table exists)
SET @db := DATABASE();
SET @cp_exists := (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile');

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='org_code')=0,
  'ALTER TABLE company_profile ADD COLUMN org_code VARCHAR(50) DEFAULT NULL AFTER short_name', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='org_slug')=0,
  'ALTER TABLE company_profile ADD COLUMN org_slug VARCHAR(100) DEFAULT NULL AFTER org_code', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='category_id')=0,
  'ALTER TABLE company_profile ADD COLUMN category_id INT DEFAULT NULL AFTER org_slug', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='tagline')=0,
  'ALTER TABLE company_profile ADD COLUMN tagline VARCHAR(255) DEFAULT NULL AFTER company_name', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='login_bg_url')=0,
  'ALTER TABLE company_profile ADD COLUMN login_bg_url VARCHAR(500) DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='primary_color')=0,
  'ALTER TABLE company_profile ADD COLUMN primary_color VARCHAR(20) DEFAULT ''#1d4ed8''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='secondary_color')=0,
  'ALTER TABLE company_profile ADD COLUMN secondary_color VARCHAR(20) DEFAULT ''#0f172a''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='login_message')=0,
  'ALTER TABLE company_profile ADD COLUMN login_message VARCHAR(255) DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='enabled_modules')=0,
  'ALTER TABLE company_profile ADD COLUMN enabled_modules JSON DEFAULT NULL', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='timezone')=0,
  'ALTER TABLE company_profile ADD COLUMN timezone VARCHAR(64) DEFAULT ''Asia/Kolkata''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0 AND (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND COLUMN_NAME='currency')=0,
  'ALTER TABLE company_profile ADD COLUMN currency VARCHAR(16) DEFAULT ''INR''', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @sql := IF(@cp_exists > 0,
  'UPDATE company_profile SET org_code = CONCAT(''ORG'', LPAD(profile_id, 3, ''0'')), org_slug = LOWER(CONCAT(''org'', LPAD(profile_id, 3, ''0''))) WHERE org_code IS NULL OR org_slug IS NULL',
  'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;

SET @uq_slug := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=@db AND TABLE_NAME='company_profile' AND INDEX_NAME='uq_company_org_slug');
SET @sql := IF(@cp_exists > 0 AND @uq_slug = 0, 'ALTER TABLE company_profile ADD UNIQUE KEY uq_company_org_slug (org_slug)', 'SELECT 1');
PREPARE s FROM @sql; EXECUTE s; DEALLOCATE PREPARE s;
