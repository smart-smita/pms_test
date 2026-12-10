-- Migration 182: Quotation-Wise Task Progress Approval & Required Progress on Payment Slabs
-- Forward-only, idempotent

SET @db = DATABASE();

-- 1. Add progress approval columns to tasks
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_approval_status');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_approval_status ENUM('draft','submitted','approved','rejected') NOT NULL DEFAULT 'approved' AFTER progress_percentage",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'submitted_progress_percentage');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN submitted_progress_percentage DECIMAL(5,2) NULL AFTER progress_approval_status",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'approved_progress_percentage');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN approved_progress_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER submitted_progress_percentage",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_submitted_by');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_submitted_by INT NULL AFTER approved_progress_percentage",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_submitted_at');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_submitted_at DATETIME NULL AFTER progress_submitted_by",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_approved_by');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_approved_by INT NULL AFTER progress_submitted_at",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_approved_at');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_approved_at DATETIME NULL AFTER progress_approved_by",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'progress_rejection_reason');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE tasks ADD COLUMN progress_rejection_reason VARCHAR(500) NULL AFTER progress_approved_at",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill approved_progress_percentage for existing tasks
UPDATE tasks SET approved_progress_percentage = COALESCE(progress_percentage, 0) WHERE approved_progress_percentage = 0 AND progress_percentage > 0 AND progress_approval_status = 'approved';

-- 2. Add required_progress_percentage to payment_slabs and vendor_payment_slabs
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'required_progress_percentage');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE payment_slabs ADD COLUMN required_progress_percentage DECIMAL(5,2) NULL AFTER percentage",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'vendor_payment_slabs' AND COLUMN_NAME = 'required_progress_percentage');
SET @sql = IF(@col_exists = 0,
  "ALTER TABLE vendor_payment_slabs ADD COLUMN required_progress_percentage DECIMAL(5,2) NULL AFTER percentage",
  'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

