-- Migration 170: Discipline Budget Revisions, Multi-Vendor Task Splits, Template Row Notes/Status, & Slab Task Linkage
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

-- 1. Discipline Budget Revisions table
CREATE TABLE IF NOT EXISTS discipline_budget_revisions (
  revision_id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  project_wbs_id INT NOT NULL,
  previous_budget DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  revision_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  new_budget DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  reason TEXT NOT NULL,
  status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  requested_by INT NULL,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dbr_project (project_id),
  INDEX idx_dbr_wbs (project_wbs_id),
  INDEX idx_dbr_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Task Vendor Allocations (supports splitting one task across multiple vendors & own work)
CREATE TABLE IF NOT EXISTS task_vendor_allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  project_id INT NOT NULL,
  project_wbs_id INT NULL,
  ownership_type ENUM('vendor','self') NOT NULL DEFAULT 'vendor',
  vendor_id INT NULL,
  vendor_quotation_id INT NULL,
  discipline_allocation_id INT NULL,
  scope_name VARCHAR(255) NULL,
  planned_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  actual_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  estimated_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  completed_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  unit VARCHAR(50) NULL DEFAULT 'L.S',
  allocated_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  actual_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  progress_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00,
  status ENUM('pending','in_progress','completed','delayed') NOT NULL DEFAULT 'pending',
  notes TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tva_task (task_id),
  INDEX idx_tva_project (project_id),
  INDEX idx_tva_wbs (project_wbs_id),
  INDEX idx_tva_vendor (vendor_id),
  INDEX idx_tva_deleted (is_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Template detail notes & row-level status
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'notes');
SET @sql := IF(@exist = 0, 'ALTER TABLE wbs_template_details ADD COLUMN notes TEXT NULL AFTER amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'wbs_template_details' AND COLUMN_NAME = 'status');
SET @sql := IF(@exist = 0, "ALTER TABLE wbs_template_details ADD COLUMN status ENUM('active','inactive') NOT NULL DEFAULT 'active' AFTER notes", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Project WBS template reference & budget revision tracking
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'wbs_template_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN wbs_template_id INT NULL AFTER project_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'original_budget_amount');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN original_budget_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER budget_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'approved_revision_amount');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN approved_revision_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER original_budget_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE project_wbs
SET original_budget_amount = budget_amount
WHERE original_budget_amount = 0 AND budget_amount > 0;

-- 5. Vendor Payment Slabs linkage to task & task_vendor_allocation
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payment_slabs' AND COLUMN_NAME = 'task_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payment_slabs ADD COLUMN task_id INT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payment_slabs' AND COLUMN_NAME = 'task_vendor_allocation_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payment_slabs ADD COLUMN task_vendor_allocation_id INT NULL', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Store ID on task_used_materials for warehouse-aware stock consumption
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'task_used_materials' AND COLUMN_NAME = 'store_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE task_used_materials ADD COLUMN store_id INT NULL AFTER material_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
