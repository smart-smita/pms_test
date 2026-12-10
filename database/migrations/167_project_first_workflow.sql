-- Migration 167: Project-First Workflow, Discipline Allocations, Vendor Quotations,
-- Vendor Planning & Slabs, Module-Wise Tasks & Activity Logs, Vendor Invoice/Receipt Templates
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

-- ============================================================================
-- 1. EXTEND PROJECTS FOR PROJECT-FIRST CONFIGURATION
-- ============================================================================
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'project_category');
SET @sql := IF(@exist = 0, 'ALTER TABLE projects ADD COLUMN project_category VARCHAR(120) NULL AFTER project_type_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'tax_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE projects ADD COLUMN tax_id INT NULL AFTER exchange_rate', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'tax_inclusive');
SET @sql := IF(@exist = 0, 'ALTER TABLE projects ADD COLUMN tax_inclusive TINYINT(1) NOT NULL DEFAULT 0 AFTER tax_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'billing_address');
SET @sql := IF(@exist = 0, 'ALTER TABLE projects ADD COLUMN billing_address TEXT NULL AFTER project_address', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ============================================================================
-- 2. EXTEND VENDORS & MULTI-CATEGORY SUPPORT
-- ============================================================================
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'currency_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendors ADD COLUMN currency_id INT NULL AFTER country_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'opening_balance');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendors ADD COLUMN opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER payment_terms_days', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'notes');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendors ADD COLUMN notes TEXT NULL AFTER opening_balance', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'documents_json');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendors ADD COLUMN documents_json JSON NULL AFTER notes', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS vendor_category_mappings (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_id INT NOT NULL,
  category ENUM('labour', 'materials', 'discipline') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vendor_category (vendor_id, category),
  INDEX idx_vcm_category (category),
  CONSTRAINT fk_vcm_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill existing vendors into vendor_category_mappings
INSERT IGNORE INTO vendor_category_mappings (vendor_id, category)
SELECT vendor_id, 'materials' FROM vendors WHERE vendor_type = 'material';

INSERT IGNORE INTO vendor_category_mappings (vendor_id, category)
SELECT vendor_id, 'discipline' FROM vendors WHERE vendor_type IN ('contractor', 'general', 'equipment');

INSERT IGNORE INTO vendor_category_mappings (vendor_id, category)
SELECT vendor_id, 'labour' FROM vendors WHERE vendor_type = 'contractor';

-- ============================================================================
-- 3. EXTEND PROJECT_WBS (DISCIPLINES) & ADD WORK OWNERSHIP ALLOCATIONS
-- ============================================================================
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'discipline_category');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN discipline_category VARCHAR(120) NULL AFTER discipline_name', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'work_type');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN work_type VARCHAR(120) NULL AFTER discipline_category', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'work_ownership');
SET @sql := IF(@exist = 0, "ALTER TABLE project_wbs ADD COLUMN work_ownership ENUM('vendor','self','split') NOT NULL DEFAULT 'self' AFTER work_type", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_wbs' AND COLUMN_NAME = 'attachments_json');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_wbs ADD COLUMN attachments_json JSON NULL AFTER note', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS project_discipline_allocations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  project_wbs_id INT NOT NULL,
  ownership_type ENUM('vendor', 'self') NOT NULL DEFAULT 'vendor',
  vendor_id INT NULL,
  scope_description TEXT NULL,
  budget_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  estimated_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  estimated_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  unit VARCHAR(50) NULL,
  start_date DATE NULL,
  end_date DATE NULL,
  status ENUM('draft', 'active', 'in_progress', 'completed', 'cancelled') NOT NULL DEFAULT 'active',
  notes TEXT NULL,
  created_by INT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_pda_project (project_id),
  INDEX idx_pda_wbs (project_wbs_id),
  INDEX idx_pda_vendor (vendor_id),
  CONSTRAINT fk_pda_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
  CONSTRAINT fk_pda_wbs FOREIGN KEY (project_wbs_id) REFERENCES project_wbs(id) ON DELETE CASCADE,
  CONSTRAINT fk_pda_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 4. DEDICATED VENDOR QUOTATIONS (ISOLATED FROM CUSTOMER QUOTATIONS)
-- ============================================================================
CREATE TABLE IF NOT EXISTS vendor_quotations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  project_id INT NOT NULL,
  project_wbs_id INT NULL,
  discipline_allocation_id INT NULL,
  vendor_id INT NOT NULL,
  quotation_number VARCHAR(80) NOT NULL,
  revision_number INT NOT NULL DEFAULT 1,
  parent_quotation_id INT NULL,
  quotation_scope ENUM('single_discipline', 'multi_discipline') NOT NULL DEFAULT 'single_discipline',
  quotation_date DATE NOT NULL,
  valid_until DATE NULL,
  work_description TEXT NULL,
  scope_of_work TEXT NULL,
  estimated_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  unit VARCHAR(50) NULL,
  rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  labour_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  other_charges DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  discount_type ENUM('none', 'percentage', 'fixed') NOT NULL DEFAULT 'none',
  discount_value DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  tax_id INT NULL,
  tax_percentage DECIMAL(7,3) NOT NULL DEFAULT 0.000,
  tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  currency_id INT NULL,
  exchange_rate DECIMAL(14,6) NOT NULL DEFAULT 1.000000,
  subtotal_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  grand_total DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  payment_terms TEXT NULL,
  terms_conditions TEXT NULL,
  notes TEXT NULL,
  attachments_json JSON NULL,
  template_id INT NULL,
  template_snapshot JSON NULL,
  status ENUM('draft', 'pending_approval', 'approved', 'rejected', 'revised', 'cancelled') NOT NULL DEFAULT 'draft',
  approved_by INT NULL,
  approved_at DATETIME NULL,
  rejection_reason TEXT NULL,
  created_by INT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vq_number (quotation_number),
  INDEX idx_vq_project (project_id),
  INDEX idx_vq_wbs (project_wbs_id),
  INDEX idx_vq_vendor (vendor_id),
  INDEX idx_vq_status (status),
  CONSTRAINT fk_vq_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
  CONSTRAINT fk_vq_wbs FOREIGN KEY (project_wbs_id) REFERENCES project_wbs(id) ON DELETE SET NULL,
  CONSTRAINT fk_vq_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendor_quotation_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vendor_quotation_id INT NOT NULL,
  project_wbs_id INT NULL,
  discipline_name VARCHAR(255) NULL,
  item_description VARCHAR(500) NOT NULL,
  scope_of_work TEXT NULL,
  estimated_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  quantity DECIMAL(14,3) NOT NULL DEFAULT 1.000,
  unit VARCHAR(50) NULL,
  rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  labour_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  other_charges DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  tax_percentage DECIMAL(7,3) NOT NULL DEFAULT 0.000,
  tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  line_total DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_vqi_vq (vendor_quotation_id),
  INDEX idx_vqi_wbs (project_wbs_id),
  CONSTRAINT fk_vqi_vq FOREIGN KEY (vendor_quotation_id) REFERENCES vendor_quotations(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 5. DISCIPLINE PLANNING & INDEPENDENT VENDOR PAYMENT SLABS
-- ============================================================================
CREATE TABLE IF NOT EXISTS discipline_plans (
  id INT AUTO_INCREMENT PRIMARY KEY,
  company_id INT NULL,
  project_id INT NOT NULL,
  project_wbs_id INT NOT NULL,
  discipline_allocation_id INT NULL,
  ownership_type ENUM('vendor', 'self') NOT NULL DEFAULT 'vendor',
  vendor_id INT NULL,
  vendor_quotation_id INT NULL,
  plan_name VARCHAR(255) NOT NULL,
  planned_start_date DATE NULL,
  planned_end_date DATE NULL,
  estimated_hours DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  estimated_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  unit VARCHAR(50) NULL,
  planned_cost DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  assigned_manager_id INT NULL,
  work_scope TEXT NULL,
  milestone_summary TEXT NULL,
  status ENUM('draft', 'active', 'in_progress', 'completed', 'on_hold', 'cancelled') NOT NULL DEFAULT 'active',
  created_by INT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_dp_project (project_id),
  INDEX idx_dp_wbs (project_wbs_id),
  INDEX idx_dp_vendor (vendor_id),
  INDEX idx_dp_vq (vendor_quotation_id),
  CONSTRAINT fk_dp_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
  CONSTRAINT fk_dp_wbs FOREIGN KEY (project_wbs_id) REFERENCES project_wbs(id) ON DELETE CASCADE,
  CONSTRAINT fk_dp_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE SET NULL,
  CONSTRAINT fk_dp_vq FOREIGN KEY (vendor_quotation_id) REFERENCES vendor_quotations(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS vendor_payment_slabs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  plan_id INT NULL,
  vendor_quotation_id INT NOT NULL,
  project_id INT NOT NULL,
  project_wbs_id INT NULL,
  vendor_id INT NOT NULL,
  slab_name VARCHAR(255) NOT NULL,
  slab_type ENUM('percentage', 'fixed') NOT NULL DEFAULT 'percentage',
  percentage DECIMAL(7,3) NOT NULL DEFAULT 0.000,
  fixed_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  calculated_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  milestone_name VARCHAR(255) NULL,
  is_milestone_achieved TINYINT(1) NOT NULL DEFAULT 0,
  milestone_achieved_at DATETIME NULL,
  milestone_achieved_by INT NULL,
  approved_for_payment TINYINT(1) NOT NULL DEFAULT 0,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  invoiced_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  status ENUM('pending', 'eligible', 'approved', 'partially_paid', 'paid') NOT NULL DEFAULT 'pending',
  sort_order INT NOT NULL DEFAULT 0,
  remarks TEXT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_vps_vq (vendor_quotation_id),
  INDEX idx_vps_plan (plan_id),
  INDEX idx_vps_project (project_id),
  INDEX idx_vps_vendor (vendor_id),
  CONSTRAINT fk_vps_vq FOREIGN KEY (vendor_quotation_id) REFERENCES vendor_quotations(id) ON DELETE CASCADE,
  CONSTRAINT fk_vps_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
  CONSTRAINT fk_vps_vendor FOREIGN KEY (vendor_id) REFERENCES vendors(vendor_id) ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6. MODULE-WISE TASKS & TASK ACTIVITY LOGS
-- ============================================================================
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'module_type');
SET @sql := IF(@exist = 0, "ALTER TABLE tasks ADD COLUMN module_type ENUM('discipline','labour','materials') NOT NULL DEFAULT 'discipline' AFTER wbs_id", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'ownership_type');
SET @sql := IF(@exist = 0, "ALTER TABLE tasks ADD COLUMN ownership_type ENUM('vendor','self') NOT NULL DEFAULT 'self' AFTER module_type", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'vendor_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN vendor_id INT NULL AFTER ownership_type', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'vendor_quotation_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN vendor_quotation_id INT NULL AFTER vendor_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'discipline_allocation_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN discipline_allocation_id INT NULL AFTER vendor_quotation_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'discipline_plan_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN discipline_plan_id INT NULL AFTER discipline_allocation_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'estimated_quantity');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN estimated_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000 AFTER estimated_hours', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'completed_quantity');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN completed_quantity DECIMAL(14,3) NOT NULL DEFAULT 0.000 AFTER estimated_quantity', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'unit');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN unit VARCHAR(50) NULL AFTER completed_quantity', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'assigned_manager_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN assigned_manager_id INT NULL AFTER unit', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'attachments_json');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN attachments_json JSON NULL AFTER description', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'approved_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN approved_by INT NULL AFTER status', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'approved_at');
SET @sql := IF(@exist = 0, 'ALTER TABLE tasks ADD COLUMN approved_at DATETIME NULL AFTER approved_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

CREATE TABLE IF NOT EXISTS task_activity_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  task_id INT NOT NULL,
  project_id INT NOT NULL,
  action_type VARCHAR(60) NOT NULL,
  user_id INT NULL,
  old_value TEXT NULL,
  new_value TEXT NULL,
  description TEXT NULL,
  attachments_json JSON NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tal_task (task_id),
  INDEX idx_tal_project (project_id),
  INDEX idx_tal_action (action_type),
  CONSTRAINT fk_tal_task FOREIGN KEY (task_id) REFERENCES tasks(task_id) ON DELETE CASCADE,
  CONSTRAINT fk_tal_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 7. EXTEND VENDOR INVOICES, VENDOR PAYMENTS & TEMPLATES
-- ============================================================================
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'vendor_quotation_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN vendor_quotation_id INT NULL AFTER quotation_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'vendor_slab_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN vendor_slab_id INT NULL AFTER slab_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'discipline_plan_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN discipline_plan_id INT NULL AFTER vendor_slab_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'currency_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN currency_id INT NULL AFTER currency', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'exchange_rate');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN exchange_rate DECIMAL(14,6) NOT NULL DEFAULT 1.000000 AFTER currency_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'advance_adjusted');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN advance_adjusted DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER payable_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'retention_amount');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN retention_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER advance_adjusted', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'adjustment_amount');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN adjustment_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER retention_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'adjustment_reason');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN adjustment_reason VARCHAR(255) NULL AFTER adjustment_amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'verified_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN verified_by INT NULL AFTER payment_status', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'verified_at');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN verified_at DATETIME NULL AFTER verified_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'approved_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN approved_by INT NULL AFTER verified_at', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'approved_at');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN approved_at DATETIME NULL AFTER approved_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'attachments_json');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN attachments_json JSON NULL AFTER notes', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_invoices' AND COLUMN_NAME = 'is_variation_approved');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_invoices ADD COLUMN is_variation_approved TINYINT(1) NOT NULL DEFAULT 0 AFTER attachments_json', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Vendor Payments extensions for Payment Voucher / Receipt templates
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'vendor_quotation_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN vendor_quotation_id INT NULL AFTER quotation_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'vendor_slab_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN vendor_slab_id INT NULL AFTER slab_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'currency_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN currency_id INT NULL AFTER amount', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'previous_balance');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN previous_balance DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER currency_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'remaining_balance');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN remaining_balance DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER previous_balance', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'authorized_by');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN authorized_by INT NULL AFTER created_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'receipt_template_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN receipt_template_id INT NULL AFTER authorized_by', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'template_snapshot');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN template_snapshot JSON NULL AFTER receipt_template_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Template scoping: separate Customer vs Vendor invoice/receipt templates and Quotation template scopes
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'party_scope');
SET @sql := IF(@exist = 0, "ALTER TABLE invoice_templates ADD COLUMN party_scope ENUM('customer','vendor') NOT NULL DEFAULT 'customer' AFTER document_type", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'template_scope');
SET @sql := IF(@exist = 0, "ALTER TABLE quotation_format_templates ADD COLUMN template_scope ENUM('customer','vendor_discipline','multi_discipline','self_estimate') NOT NULL DEFAULT 'customer' AFTER module_context", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ============================================================================
-- 8. SEED DEFAULT VENDOR QUOTATION, INVOICE & PAYMENT VOUCHER TEMPLATES
-- ============================================================================
INSERT INTO quotation_format_templates (
  template_name, description, layout_type, module_context, template_scope,
  print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
  header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
  costing_mode, show_company_profile, show_customer_details, show_project_details,
  show_discipline_summary, show_labour_costing, show_materials_costing, show_cost_summary,
  show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures, is_active
)
SELECT
  'Vendor Discipline Quotation (Standard)',
  'Configurable template for single-discipline vendor quotations',
  'modern_geometric', 'discipline', 'vendor_discipline',
  'with_header_footer', 1, 1, 1, 1, 25, 20, 14, 14,
  'turnkey', 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM quotation_format_templates WHERE template_scope = 'vendor_discipline'
);

INSERT INTO quotation_format_templates (
  template_name, description, layout_type, module_context, template_scope,
  print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
  header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
  costing_mode, show_company_profile, show_customer_details, show_project_details,
  show_discipline_summary, show_labour_costing, show_materials_costing, show_cost_summary,
  show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures, is_active
)
SELECT
  'Multi-Discipline Vendor Quotation',
  'Configurable template for multi-discipline vendor quotations',
  'curved_wave', 'discipline', 'multi_discipline',
  'with_header_footer', 1, 1, 1, 1, 25, 20, 14, 14,
  'turnkey', 1, 0, 1, 1, 0, 0, 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM quotation_format_templates WHERE template_scope = 'multi_discipline'
);

INSERT INTO quotation_format_templates (
  template_name, description, layout_type, module_context, template_scope,
  print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
  header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
  costing_mode, show_company_profile, show_customer_details, show_project_details,
  show_discipline_summary, show_labour_costing, show_materials_costing, show_cost_summary,
  show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures, is_active
)
SELECT
  'Internal / Self Work Estimate',
  'Internal estimate template for self-managed discipline execution',
  'classic_clean', 'discipline', 'self_estimate',
  'with_header_footer', 1, 1, 1, 1, 25, 20, 14, 14,
  'turnkey', 1, 0, 1, 1, 1, 1, 1, 1, 1, 0, 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM quotation_format_templates WHERE template_scope = 'self_estimate'
);

INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, party_scope, invoice_type, design_style,
  color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format, is_default, is_active
)
SELECT
  'Standard Vendor Tax Invoice', COALESCE((SELECT country_id FROM countries ORDER BY country_id LIMIT 1), 1),
  'discipline', 'invoice', 'vendor', 'tax_invoice', 'modern',
  'slate', '#0f172a', '#334155', '#2563eb',
  'VINV-', '{PREFIX}{YYYY}-{SEQ:4}', 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE party_scope = 'vendor' AND document_type = 'invoice'
);

INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, party_scope, invoice_type, design_style,
  color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format, is_default, is_active
)
SELECT
  'Standard Vendor Payment Voucher', COALESCE((SELECT country_id FROM countries ORDER BY country_id LIMIT 1), 1),
  'discipline', 'receipt', 'vendor', 'standard_invoice', 'classic',
  'emerald', '#065f46', '#047857', '#10b981',
  'VPV-', '{PREFIX}{YYYY}-{SEQ:4}', 1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE party_scope = 'vendor' AND document_type = 'receipt'
);

-- ============================================================================
-- 9. SEED RBAC PERMISSIONS FOR NEW PROJECT-FIRST MODULES
-- ============================================================================
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
  ('discipline_management', 'view', 'discipline_management.view'),
  ('discipline_management', 'create', 'discipline_management.create'),
  ('discipline_management', 'update', 'discipline_management.update'),
  ('discipline_management', 'delete', 'discipline_management.delete'),
  ('vendor_quotations', 'view', 'vendor_quotations.view'),
  ('vendor_quotations', 'create', 'vendor_quotations.create'),
  ('vendor_quotations', 'update', 'vendor_quotations.update'),
  ('vendor_quotations', 'approve', 'vendor_quotations.approve'),
  ('vendor_quotations', 'delete', 'vendor_quotations.delete'),
  ('vendor_planning', 'view', 'vendor_planning.view'),
  ('vendor_planning', 'create', 'vendor_planning.create'),
  ('vendor_planning', 'update', 'vendor_planning.update'),
  ('vendor_planning', 'approve', 'vendor_planning.approve'),
  ('vendor_invoices', 'verify', 'vendor_invoices.verify'),
  ('vendor_invoices', 'approve', 'vendor_invoices.approve'),
  ('vendor_payments', 'view', 'vendor_payments.view'),
  ('vendor_payments', 'create', 'vendor_payments.create'),
  ('vendor_payments', 'approve', 'vendor_payments.approve'),
  ('vendor_templates', 'view', 'vendor_templates.view'),
  ('vendor_templates', 'manage', 'vendor_templates.manage'),
  ('task_activity_logs', 'view', 'task_activity_logs.view');

-- Grant new permissions to Admin & Super Admin roles automatically
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('super admin', 'superadmin', 'admin')
  AND p.permission_code IN (
    'discipline_management.view','discipline_management.create','discipline_management.update','discipline_management.delete',
    'vendor_quotations.view','vendor_quotations.create','vendor_quotations.update','vendor_quotations.approve','vendor_quotations.delete',
    'vendor_planning.view','vendor_planning.create','vendor_planning.update','vendor_planning.approve',
    'vendor_invoices.verify','vendor_invoices.approve',
    'vendor_payments.view','vendor_payments.create','vendor_payments.approve',
    'vendor_templates.view','vendor_templates.manage',
    'task_activity_logs.view'
  );

-- Grant operational permissions to Project Manager / Manager
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('manager', 'project manager')
  AND p.permission_code IN (
    'discipline_management.view','discipline_management.create','discipline_management.update',
    'vendor_quotations.view','vendor_quotations.create','vendor_quotations.update',
    'vendor_planning.view','vendor_planning.create','vendor_planning.update',
    'vendor_payments.view',
    'task_activity_logs.view'
  );

-- Grant Accounts Manager financial permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) = 'accounts manager'
  AND p.permission_code IN (
    'vendor_quotations.view','vendor_planning.view',
    'vendor_invoices.verify','vendor_invoices.approve',
    'vendor_payments.view','vendor_payments.create','vendor_payments.approve',
    'vendor_templates.view','task_activity_logs.view'
  );

-- Grant Employee task activity view
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE LOWER(r.role_name) IN ('employee', 'site engineer')
  AND p.permission_code IN ('discipline_management.view', 'task_activity_logs.view');
