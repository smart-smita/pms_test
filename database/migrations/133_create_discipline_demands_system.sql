-- Migration 133: Create Discipline Demands System with Two Demand Modes (Demand Receipt Note & Site Survey Completion Demand)
-- Forward-only and idempotent

-- 1. Create discipline_demands table
CREATE TABLE IF NOT EXISTS discipline_demands (
  demand_id INT AUTO_INCREMENT PRIMARY KEY,
  demand_number VARCHAR(50) NOT NULL UNIQUE,
  project_id INT NOT NULL,
  customer_id INT NOT NULL,
  quotation_id INT NOT NULL,
  discipline_id INT NULL,
  survey_id INT NULL,
  invoice_id INT NULL,
  slab_id INT NULL,
  demand_type ENUM('receipt_demand', 'survey_completion_demand') NOT NULL DEFAULT 'survey_completion_demand',
  unit_number VARCHAR(50) NULL,
  floor_number VARCHAR(50) NULL,
  unit_type VARCHAR(50) DEFAULT 'Commercial / Office',
  carpet_area_sqft DECIMAL(12, 2) NULL,
  basic_value DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  other_charges DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  agreement_value DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  stamp_duty DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  registration_fee DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  gst_tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  total_tax_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  grand_total DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  previously_paid_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  now_pay_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  pending_balance_amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  currency_id INT NOT NULL DEFAULT 1,
  exchange_rate DECIMAL(15, 6) DEFAULT 1.000000,
  reporting_period_from DATE NULL,
  reporting_period_to DATE NULL,
  work_description TEXT NULL,
  remarks TEXT NULL,
  status ENUM(
    'draft',
    'submitted',
    'under_verification',
    'verified',
    'approved',
    'invoiced',
    'partially_paid',
    'paid',
    'rejected'
  ) NOT NULL DEFAULT 'draft',
  created_by INT NULL,
  verified_by INT NULL,
  verified_at DATETIME NULL,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  deleted_at DATETIME NULL,
  INDEX idx_demand_project (project_id),
  INDEX idx_demand_customer (customer_id),
  INDEX idx_demand_quotation (quotation_id),
  INDEX idx_demand_survey (survey_id),
  INDEX idx_demand_invoice (invoice_id),
  INDEX idx_demand_status (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create discipline_demand_items table
CREATE TABLE IF NOT EXISTS discipline_demand_items (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  demand_id INT NOT NULL,
  task_id INT NULL,
  wbs_id INT NULL,
  item_name VARCHAR(255) NOT NULL,
  description TEXT NULL,
  unit VARCHAR(50) NOT NULL DEFAULT 'Lot',
  approved_quantity DECIMAL(12, 2) NOT NULL DEFAULT 1.00,
  approved_rate DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  amount DECIMAL(15, 2) NOT NULL DEFAULT 0.00,
  completion_percentage DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_ddi_demand (demand_id),
  INDEX idx_ddi_task (task_id),
  FOREIGN KEY (demand_id) REFERENCES discipline_demands(demand_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Idempotently add demand_id to invoices if not present
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'demand_id');
SET @sql := IF(@col_exist = 0, 'ALTER TABLE invoices ADD COLUMN demand_id INT NULL AFTER slab_id, ADD INDEX idx_inv_demand (demand_id)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Idempotently add demand_id to site_surveys if not present
SET @col_exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'demand_id');
SET @sql := IF(@col_exist = 0, 'ALTER TABLE site_surveys ADD COLUMN demand_id INT NULL AFTER project_id, ADD INDEX idx_survey_demand (demand_id)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Seed permissions for demands module
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('demands', 'view', 'demands_view'),
('demands', 'create', 'demands_create'),
('demands', 'update', 'demands_update'),
('demands', 'delete', 'demands_delete'),
('demands', 'approve', 'demands_approve'),
('demands', 'verify', 'demands_verify'),
('demands', 'email', 'demands_email');

-- Grant demands permissions to Super Admin, Admin, and Manager
INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
CROSS JOIN permissions p
WHERE r.role_name IN ('Super Admin', 'Admin', 'Manager')
  AND p.module = 'demands';

