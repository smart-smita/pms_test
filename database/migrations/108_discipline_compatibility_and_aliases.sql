-- =====================================================================
-- Migration 108: Discipline Compatibility Views & Additive Aliases
-- Non-breaking backward compatibility for WBS -> Discipline transition
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Add additive columns to project_wbs
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'discipline_name');
SET @sql = IF(@col = 0, "ALTER TABLE project_wbs ADD COLUMN discipline_name VARCHAR(255) DEFAULT NULL AFTER wbs_name", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'discipline_code');
SET @sql = IF(@col = 0, "ALTER TABLE project_wbs ADD COLUMN discipline_code VARCHAR(100) DEFAULT NULL AFTER wbs_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill project_wbs discipline fields
UPDATE project_wbs SET discipline_name = wbs_name WHERE discipline_name IS NULL AND wbs_name IS NOT NULL;
UPDATE project_wbs SET discipline_code = wbs_code WHERE discipline_code IS NULL AND wbs_code IS NOT NULL;

-- 2. Add additive columns to planning_wbs
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs' AND COLUMN_NAME = 'discipline_name');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs ADD COLUMN discipline_name VARCHAR(255) DEFAULT NULL AFTER wbs_name", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'planning_wbs' AND COLUMN_NAME = 'discipline_code');
SET @sql = IF(@col = 0, "ALTER TABLE planning_wbs ADD COLUMN discipline_code VARCHAR(100) DEFAULT NULL AFTER wbs_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill planning_wbs discipline fields
UPDATE planning_wbs SET discipline_name = wbs_name WHERE discipline_name IS NULL AND wbs_name IS NOT NULL;
UPDATE planning_wbs SET discipline_code = wbs_code WHERE discipline_code IS NULL AND wbs_code IS NOT NULL;

-- 3. Create compatibility views (if tables do not conflict)
CREATE OR REPLACE VIEW project_disciplines AS 
  SELECT pw.*, pw.wbs_name AS name, pw.wbs_code AS code 
  FROM project_wbs pw;

CREATE OR REPLACE VIEW planning_disciplines AS 
  SELECT plw.*, plw.wbs_name AS name, plw.wbs_code AS code 
  FROM planning_wbs plw;

-- 4. Ensure permissions for disciplines
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('disciplines', 'view', 'disciplines_view'),
('disciplines', 'create', 'disciplines_create'),
('disciplines', 'update', 'disciplines_update'),
('disciplines', 'delete', 'disciplines_delete'),
('disciplines', 'manage', 'disciplines_manage');

