-- Migration 134: Integrate Site Survey with Completed Work and Customer Demands
-- Forward-only and idempotent

-- 1. Extend discipline_demands.status ENUM to include 'sent' and 'cancelled'
ALTER TABLE discipline_demands 
  MODIFY COLUMN status ENUM(
    'draft',
    'submitted',
    'sent',
    'under_verification',
    'verified',
    'approved',
    'invoiced',
    'partially_paid',
    'paid',
    'cancelled',
    'rejected'
  ) NOT NULL DEFAULT 'draft';

-- 2. Add task_id to site_surveys (idempotent) for direct task-level survey traceability
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'task_id');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE site_surveys ADD COLUMN task_id INT NULL AFTER wbs_id, ADD INDEX idx_survey_task (task_id)', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Add completion_date and survey_id to discipline_demand_items (idempotent)
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discipline_demand_items' AND COLUMN_NAME = 'completion_date');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE discipline_demand_items ADD COLUMN completion_date DATE NULL AFTER completion_percentage', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS 
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'discipline_demand_items' AND COLUMN_NAME = 'survey_id');
SET @sql := IF(@col_exist = 0, 
  'ALTER TABLE discipline_demand_items ADD COLUMN survey_id INT NULL AFTER wbs_id, ADD INDEX idx_ddi_survey (survey_id)', 
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Seed override duplicate demand and demand cancel permissions
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('demands', 'override_duplicate', 'demands_override_duplicate'),
('demands', 'cancel', 'demands_cancel');

-- Grant permissions to Super Admin, Admin, and Manager
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_name IN ('Super Admin', 'Admin', 'Manager')
  AND p.permission_code IN ('demands_override_duplicate', 'demands_cancel');

