-- Migration 139: Multi-Customer Support Under One Project (Reusing Existing Core Tables)
-- Forward-only, idempotent migration compliant with AGENTS.md Rules 2, 3, 9, 10, 12.

SET @dbname = DATABASE();

-- ─────────────────────────────────────────────────────────────────────────────
-- 1. Extend projects with customer_management_type
-- ─────────────────────────────────────────────────────────────────────────────
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'customer_management_type');
SET @sql = IF(@col = 0, "ALTER TABLE projects ADD COLUMN customer_management_type ENUM('single_customer', 'multiple_customers') NOT NULL DEFAULT 'single_customer' AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─────────────────────────────────────────────────────────────────────────────
-- 2. Allocation Categories Master (Configurable, Project-Agnostic)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS allocation_categories (
  id INT(11) NOT NULL AUTO_INCREMENT,
  category_code VARCHAR(50) NOT NULL,
  category_name VARCHAR(150) NOT NULL,
  project_type_id INT(11) DEFAULT NULL,
  default_unit_id INT(11) DEFAULT NULL,
  description TEXT DEFAULT NULL,
  attributes_schema LONGTEXT DEFAULT NULL,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME DEFAULT NULL,
  created_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_alloc_cat_code (category_code),
  KEY idx_alloc_cat_ptype (project_type_id),
  KEY idx_alloc_cat_status (status, is_deleted)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed project-agnostic starter categories (generic, customizable from Masters)
INSERT IGNORE INTO allocation_categories (category_code, category_name, default_unit_id, description, status)
SELECT 'UNIT_SPACE', 'Unit / Space', (SELECT unit_id FROM measurement_units WHERE LOWER(unit_code) IN ('sqft','sqm','nos') LIMIT 1), 'Configurable interior/built-up space, unit, shop, or office allocation', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE category_code = 'UNIT_SPACE');

INSERT IGNORE INTO allocation_categories (category_code, category_name, default_unit_id, description, status)
SELECT 'LAND_PLOT', 'Plot / Parcel', (SELECT unit_id FROM measurement_units WHERE LOWER(unit_code) IN ('sqft','sqm','nos') LIMIT 1), 'Land parcel, lot, or open zone allocation', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE category_code = 'LAND_PLOT');

INSERT IGNORE INTO allocation_categories (category_code, category_name, default_unit_id, description, status)
SELECT 'SERVICE_PKG', 'Service Package / Deliverable', (SELECT unit_id FROM measurement_units WHERE LOWER(unit_code) IN ('lot','nos','unit') LIMIT 1), 'Non-real-estate package, retainer, or client deliverable allocation', 'active'
WHERE NOT EXISTS (SELECT 1 FROM allocation_categories WHERE category_code = 'SERVICE_PKG');

-- ─────────────────────────────────────────────────────────────────────────────
-- 3. Project Allocations Inventory (Project-Agnostic Inventory / Deliverables)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS project_allocations (
  id INT(11) NOT NULL AUTO_INCREMENT,
  project_id INT(11) NOT NULL,
  allocation_code VARCHAR(60) NOT NULL,
  allocation_name VARCHAR(150) NOT NULL,
  category_id INT(11) DEFAULT NULL,
  category_label VARCHAR(100) DEFAULT NULL,
  unit_id INT(11) DEFAULT NULL,
  unit_symbol VARCHAR(30) DEFAULT 'Unit',
  quantity_or_size DECIMAL(12,2) NOT NULL DEFAULT 1.00,
  base_rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  base_value DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  attributes_json LONGTEXT DEFAULT NULL,
  status ENUM('available','reserved','booked','agreement_pending','allocated','cancelled','transferred') NOT NULL DEFAULT 'available',
  notes TEXT DEFAULT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME DEFAULT NULL,
  created_by INT(11) DEFAULT NULL,
  updated_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_proj_alloc_code (project_id, allocation_code),
  KEY idx_pa_proj_status (project_id, status, is_deleted),
  KEY idx_pa_category (category_id),
  CONSTRAINT fk_pa_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE,
  CONSTRAINT fk_pa_category FOREIGN KEY (category_id) REFERENCES allocation_categories(id) ON DELETE SET NULL,
  CONSTRAINT fk_pa_unit FOREIGN KEY (unit_id) REFERENCES measurement_units(unit_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────────────────────
-- 4. Extend project_customers (Customer-Allocation Agreement Table)
-- ─────────────────────────────────────────────────────────────────────────────
-- Convert nullable columns & new commercial metadata
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'quotation_id');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN quotation_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'currency_id');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN currency_id INT(11) DEFAULT NULL AFTER quotation_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'tax_id');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN tax_id INT(11) DEFAULT NULL AFTER currency_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'tax_percentage');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN tax_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER tax_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'base_amount');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN base_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER split_rule", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'discount_amount');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER base_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'tax_amount');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER discount_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'booking_date');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN booking_date DATE DEFAULT NULL AFTER is_primary_billing_contact", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'agreement_date');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN agreement_date DATE DEFAULT NULL AFTER booking_date", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'remarks');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN remarks TEXT DEFAULT NULL AFTER transfer_reason", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'is_deleted');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'deleted_at');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN deleted_at DATETIME DEFAULT NULL", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'created_by');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN created_by INT(11) DEFAULT NULL", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Expand status enum to support booking/reservation lifecycle cleanly
ALTER TABLE project_customers
  MODIFY COLUMN status ENUM('reserved','booked','agreement_pending','active','transferred','cancelled') NOT NULL DEFAULT 'active';

-- Drop rigid old unique key on (project_id, customer_id, unit_number) if it exists so transfers/re-allocations keep full audit history
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND INDEX_NAME = 'uq_proj_cust_unit');
SET @sql = IF(@idx > 0, "ALTER TABLE project_customers DROP INDEX uq_proj_cust_unit, ADD INDEX idx_pc_proj_cust_unit (project_id, customer_id, unit_number)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Generated PERSISTENT flag + UNIQUE constraint preventing double-allocation of an active unit/allocation
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'active_allocation_flag');
SET @sql = IF(@col = 0, "ALTER TABLE project_customers ADD COLUMN active_allocation_flag TINYINT(1) AS (CASE WHEN status IN ('reserved','booked','agreement_pending','active') AND is_deleted = 0 AND allocation_id IS NOT NULL THEN 1 ELSE NULL END) STORED", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND INDEX_NAME = 'uq_active_allocation');
SET @sql = IF(@idx = 0, "ALTER TABLE project_customers ADD UNIQUE KEY uq_active_allocation (allocation_id, active_allocation_flag)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Ensure InnoDB & clean orphans before adding fk_pc_allocation
ALTER TABLE project_allocations ENGINE=InnoDB;
ALTER TABLE project_customers ENGINE=InnoDB;
UPDATE project_customers pc LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id SET pc.allocation_id = NULL WHERE pc.allocation_id IS NOT NULL AND pa.id IS NULL;

SET @fk = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND CONSTRAINT_NAME = 'fk_pc_allocation');
SET @pa_id_type = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_allocations' AND COLUMN_NAME = 'id' LIMIT 1);
SET @pc_alloc_type = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'allocation_id' LIMIT 1);
SET @pc_alloc_null = (SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'allocation_id' LIMIT 1);
SET @sql = IF(@fk = 0 AND @pa_id_type = @pc_alloc_type AND @pc_alloc_null = 'YES', "ALTER TABLE project_customers ADD CONSTRAINT fk_pc_allocation FOREIGN KEY (allocation_id) REFERENCES project_allocations(id) ON DELETE SET NULL", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─────────────────────────────────────────────────────────────────────────────
-- 5. Extend customer_co_applicants for international/generic co-buyers
-- ─────────────────────────────────────────────────────────────────────────────
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_co_applicants' AND COLUMN_NAME = 'id_type');
SET @sql = IF(@col = 0, "ALTER TABLE customer_co_applicants ADD COLUMN id_type VARCHAR(50) DEFAULT NULL AFTER relationship", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_co_applicants' AND COLUMN_NAME = 'id_number');
SET @sql = IF(@col = 0, "ALTER TABLE customer_co_applicants ADD COLUMN id_number VARCHAR(50) DEFAULT NULL AFTER id_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_co_applicants' AND COLUMN_NAME = 'share_percentage');
SET @sql = IF(@col = 0, "ALTER TABLE customer_co_applicants ADD COLUMN share_percentage DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER id_number", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_co_applicants' AND COLUMN_NAME = 'is_deleted');
SET @sql = IF(@col = 0, "ALTER TABLE customer_co_applicants ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─────────────────────────────────────────────────────────────────────────────
-- 6. Extend quotations for per-customer / per-allocation quotes
-- ─────────────────────────────────────────────────────────────────────────────
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND INDEX_NAME = 'idx_quot_proj_cust');
SET @sql = IF(@idx = 0, "ALTER TABLE quotations ADD INDEX idx_quot_proj_cust (project_id, project_customer_id, allocation_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─────────────────────────────────────────────────────────────────────────────
-- 7. Unify Milestones in payment_slabs (Retiring customer_payment_schedules)
-- ─────────────────────────────────────────────────────────────────────────────
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN customer_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'trigger_type');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN trigger_type ENUM('date','milestone','manual','completion') NOT NULL DEFAULT 'milestone' AFTER invoice_rule", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'trigger_reference');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN trigger_reference VARCHAR(150) DEFAULT NULL AFTER trigger_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'is_deleted');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND INDEX_NAME = 'idx_ps_proj_cust');
SET @sql = IF(@idx = 0, "ALTER TABLE payment_slabs ADD INDEX idx_ps_proj_cust (project_id, project_customer_id, customer_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backfill existing payment_slabs.customer_id from quotation / project
UPDATE payment_slabs ps
JOIN quotations q ON ps.quotation_id = q.quotation_id
SET ps.customer_id = q.customer_id
WHERE ps.customer_id IS NULL;

-- ─────────────────────────────────────────────────────────────────────────────
-- 8. Extend discipline_demands, invoices, receipt vouchers/allocations, ledger, billing_master
-- ─────────────────────────────────────────────────────────────────────────────
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND INDEX_NAME = 'idx_dd_proj_cust');
SET @sql = IF(@idx = 0, "ALTER TABLE discipline_demands ADD INDEX idx_dd_proj_cust (project_id, project_customer_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- invoices
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'allocation_snapshot');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN allocation_snapshot LONGTEXT DEFAULT NULL AFTER tax_snapshot", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'idx_inv_proj_cust');
SET @sql = IF(@idx = 0, "ALTER TABLE invoices ADD INDEX idx_inv_proj_cust (project_id, project_customer_id, allocation_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Ensure InnoDB & clean up any hypothetically orphaned links before FKs (safe-guard Rule 9)
ALTER TABLE invoices ENGINE=InnoDB;
UPDATE invoices i LEFT JOIN project_customers pc ON i.project_customer_id = pc.id SET i.project_customer_id = NULL WHERE i.project_customer_id IS NOT NULL AND pc.id IS NULL;

SET @fk = (SELECT COUNT(*) FROM information_schema.TABLE_CONSTRAINTS WHERE CONSTRAINT_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND CONSTRAINT_NAME = 'fk_inv_project_customer');
SET @pc_id_type = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_customers' AND COLUMN_NAME = 'id' LIMIT 1);
SET @inv_pc_type = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'project_customer_id' LIMIT 1);
SET @inv_pc_null = (SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'project_customer_id' LIMIT 1);
SET @sql = IF(@fk = 0 AND @pc_id_type = @inv_pc_type AND @inv_pc_null = 'YES', "ALTER TABLE invoices ADD CONSTRAINT fk_inv_project_customer FOREIGN KEY (project_customer_id) REFERENCES project_customers(id) ON DELETE SET NULL", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- customer_receipt_vouchers
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND INDEX_NAME = 'idx_crv_proj_cust_scope');
SET @sql = IF(@idx = 0, "ALTER TABLE customer_receipt_vouchers ADD INDEX idx_crv_proj_cust_scope (project_id, customer_id, project_customer_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- receipt_allocations
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'receipt_allocations' AND COLUMN_NAME = 'customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE receipt_allocations ADD COLUMN customer_id INT(11) DEFAULT NULL AFTER invoice_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'receipt_allocations' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE receipt_allocations ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'receipt_allocations' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE receipt_allocations ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- financial_transaction_history
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'financial_transaction_history' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE financial_transaction_history ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'financial_transaction_history' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE financial_transaction_history ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER project_customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'financial_transaction_history' AND COLUMN_NAME = 'currency_id');
SET @sql = IF(@col = 0, "ALTER TABLE financial_transaction_history ADD COLUMN currency_id INT(11) DEFAULT NULL AFTER amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- billing_master: migrate single-project unique constraint to (project_id, customer_scope_id)
SET @bm_cust_null = (SELECT IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND COLUMN_NAME = 'customer_id' LIMIT 1);
SET @bm_cust_type = (SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND COLUMN_NAME = 'customer_id' LIMIT 1);
SET @sql = IF(@bm_cust_null = 'NO' AND @bm_cust_type IS NOT NULL, CONCAT("ALTER TABLE billing_master MODIFY COLUMN customer_id ", @bm_cust_type, " DEFAULT NULL"), "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND COLUMN_NAME = 'project_customer_id');
SET @sql = IF(@col = 0, "ALTER TABLE billing_master ADD COLUMN project_customer_id INT(11) DEFAULT NULL AFTER customer_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND COLUMN_NAME = 'customer_scope_id');
SET @sql = IF(@col = 0, "ALTER TABLE billing_master ADD COLUMN customer_scope_id INT(11) AS (COALESCE(project_customer_id, 0)) STORED", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND INDEX_NAME = 'project_id');
SET @sql = IF(@idx > 0, "ALTER TABLE billing_master DROP INDEX project_id, ADD INDEX idx_bm_project (project_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'billing_master' AND INDEX_NAME = 'uq_bm_proj_cust');
SET @sql = IF(@idx = 0, "ALTER TABLE billing_master ADD UNIQUE KEY uq_bm_proj_cust (project_id, customer_scope_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Optional execution allocation link on tasks (default NULL = shared execution)
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'allocation_id');
SET @sql = IF(@col = 0, "ALTER TABLE tasks ADD COLUMN allocation_id INT(11) DEFAULT NULL AFTER wbs_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND INDEX_NAME = 'idx_tasks_allocation');
SET @sql = IF(@idx = 0, "ALTER TABLE tasks ADD INDEX idx_tasks_allocation (allocation_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- ─────────────────────────────────────────────────────────────────────────────
-- 9. Customer Portal Accounts Table (Scoped Customer Login)
-- ─────────────────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS customer_portal_accounts (
  id INT(11) NOT NULL AUTO_INCREMENT,
  customer_id INT(11) NOT NULL,
  login_identifier VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role_id INT(11) NOT NULL DEFAULT 2544,
  status ENUM('active','inactive') NOT NULL DEFAULT 'active',
  last_login_at DATETIME DEFAULT NULL,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_cpa_customer (customer_id),
  UNIQUE KEY uq_cpa_login (login_identifier),
  KEY idx_cpa_role (role_id),
  CONSTRAINT fk_cpa_customer FOREIGN KEY (customer_id) REFERENCES customers(customer_id) ON DELETE CASCADE,
  CONSTRAINT fk_cpa_role FOREIGN KEY (role_id) REFERENCES roles(role_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ─────────────────────────────────────────────────────────────────────────────
-- 10. Number Series & RBAC Permissions Seeding
-- ─────────────────────────────────────────────────────────────────────────────
INSERT IGNORE INTO number_series (series_code, prefix, next_number, padding, fiscal_year_enabled, year_type, scope_type, delimiter_char, description)
VALUES ('PROJECT_ALLOCATION', 'ALLOC', 1, 4, 0, 'none', 'project', '-', 'Project Allocation / Deliverable Unit Series');

INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
  ('project_allocations', 'view', 'project_allocations_view'),
  ('project_allocations', 'create', 'project_allocations_create'),
  ('project_allocations', 'update', 'project_allocations_update'),
  ('project_allocations', 'delete', 'project_allocations_delete'),
  ('project_customers', 'view', 'project_customers_view'),
  ('project_customers', 'create', 'project_customers_create'),
  ('project_customers', 'update', 'project_customers_update'),
  ('project_customers', 'transfer', 'project_customers_transfer'),
  ('project_customers', 'cancel', 'project_customers_cancel'),
  ('customer_portal', 'view', 'customer_portal_view');

-- Grant all new permissions to Admin & Super Admin
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
JOIN permissions p ON p.module IN ('project_allocations', 'project_customers', 'customer_portal')
WHERE r.role_name IN ('Admin', 'Super Admin');

-- Grant Project Manager / Manager permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'projects_view', 'projects_update',
  'customers_view', 'quotations_view',
  'project_allocations_view', 'project_allocations_create', 'project_allocations_update',
  'project_customers_view', 'project_customers_create', 'project_customers_update',
  'demands_view', 'demands_create', 'demands_verify', 'demands_approve',
  'invoices_view', 'payments_view', 'reports_view', 'reports_export',
  'tasks_view', 'tasks_create', 'tasks_update', 'tasks_assign',
  'disciplines_view', 'timesheets_view', 'timesheets_create', 'timesheets_update',
  'site_surveys_view', 'site_surveys_create', 'site_surveys_update', 'site_surveys_verify',
  'documents_view', 'documents_upload', 'profile_view', 'profile_update'
)
WHERE r.role_name IN ('Manager', 'Project Manager');

-- Grant Accounts Manager commercial, billing, ledger & export permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'projects_view', 'customers_view', 'customers_create', 'customers_update',
  'quotations_view', 'quotations_create', 'quotations_update', 'quotations_approve',
  'project_allocations_view', 'project_customers_view', 'project_customers_create', 'project_customers_update', 'project_customers_transfer', 'project_customers_cancel',
  'payment_terms_view', 'payment_terms_create', 'payment_terms_update', 'payment_terms_delete',
  'demands_view', 'demands_create', 'demands_update', 'demands_approve', 'demands_email', 'demands_cancel',
  'invoices_view', 'invoices_create', 'invoices_update', 'invoices_approve',
  'payments_view', 'payments_create', 'payments_update',
  'taxes_view', 'currencies_view', 'reports_view', 'reports_export',
  'documents_view', 'profile_view', 'profile_update',
  'vendor_invoices_view', 'labour_payments_view'
)
WHERE r.role_name = 'Accounts Manager';

-- Grant Customer Portal strictly scoped view + own profile permissions
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
JOIN permissions p ON p.permission_code IN (
  'customer_portal_view',
  'projects_view', 'project_allocations_view', 'project_customers_view',
  'quotations_view', 'demands_view', 'invoices_view', 'payments_view',
  'documents_view', 'profile_view', 'profile_update'
)
WHERE r.role_name = 'Customer Portal';

