-- Migration 184: Multi-Organization (company_id) Isolation on Core Operational Tables
-- Forward-only, idempotent migration.

SET @dbname = DATABASE();
SET @default_company_id = (SELECT profile_id FROM company_profiles ORDER BY is_default DESC, profile_id ASC LIMIT 1);

-- 1. tasks
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE tasks ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'tasks' AND INDEX_NAME = 'idx_tasks_company');
SET @sql = IF(@idx = 0, "ALTER TABLE tasks ADD INDEX idx_tasks_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE tasks t JOIN projects p ON t.project_id = p.project_id SET t.company_id = COALESCE(p.company_id, @default_company_id) WHERE t.company_id IS NULL;

-- 2. timesheets
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'timesheets' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE timesheets ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'timesheets' AND INDEX_NAME = 'idx_timesheets_company');
SET @sql = IF(@idx = 0, "ALTER TABLE timesheets ADD INDEX idx_timesheets_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE timesheets ts LEFT JOIN projects p ON ts.project_id = p.project_id LEFT JOIN employees e ON ts.employee_id = e.employee_id SET ts.company_id = COALESCE(p.company_id, e.company_id, @default_company_id) WHERE ts.company_id IS NULL;

-- 3. invoices
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE invoices ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND INDEX_NAME = 'idx_invoices_company');
SET @sql = IF(@idx = 0, "ALTER TABLE invoices ADD INDEX idx_invoices_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE invoices i LEFT JOIN projects p ON i.project_id = p.project_id SET i.company_id = COALESCE(p.company_id, @default_company_id) WHERE i.company_id IS NULL;

-- 4. payment_slabs
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE payment_slabs ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'payment_slabs' AND INDEX_NAME = 'idx_payment_slabs_company');
SET @sql = IF(@idx = 0, "ALTER TABLE payment_slabs ADD INDEX idx_payment_slabs_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE payment_slabs ps LEFT JOIN projects p ON ps.project_id = p.project_id SET ps.company_id = COALESCE(p.company_id, @default_company_id) WHERE ps.company_id IS NULL;

-- 5. discipline_demands
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE discipline_demands ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_demands' AND INDEX_NAME = 'idx_dd_company');
SET @sql = IF(@idx = 0, "ALTER TABLE discipline_demands ADD INDEX idx_dd_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE discipline_demands dd LEFT JOIN projects p ON dd.project_id = p.project_id SET dd.company_id = COALESCE(p.company_id, @default_company_id) WHERE dd.company_id IS NULL;

-- 6. customer_receipt_vouchers
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE customer_receipt_vouchers ADD COLUMN company_id INT(11) DEFAULT NULL AFTER project_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND INDEX_NAME = 'idx_crv_company');
SET @sql = IF(@idx = 0, "ALTER TABLE customer_receipt_vouchers ADD INDEX idx_crv_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE customer_receipt_vouchers crv LEFT JOIN projects p ON crv.project_id = p.project_id SET crv.company_id = COALESCE(p.company_id, @default_company_id) WHERE crv.company_id IS NULL;

-- 7. labours
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labours' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE labours ADD COLUMN company_id INT(11) DEFAULT NULL AFTER labour_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labours' AND INDEX_NAME = 'idx_labours_company');
SET @sql = IF(@idx = 0, "ALTER TABLE labours ADD INDEX idx_labours_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE labours SET company_id = @default_company_id WHERE company_id IS NULL;

-- 8. materials
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE materials ADD COLUMN company_id INT(11) DEFAULT NULL AFTER material_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND INDEX_NAME = 'idx_materials_company');
SET @sql = IF(@idx = 0, "ALTER TABLE materials ADD INDEX idx_materials_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE materials SET company_id = @default_company_id WHERE company_id IS NULL;

-- 9. purchase_orders
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'purchase_orders' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE purchase_orders ADD COLUMN company_id INT(11) DEFAULT NULL AFTER po_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'purchase_orders' AND INDEX_NAME = 'idx_po_company');
SET @sql = IF(@idx = 0, "ALTER TABLE purchase_orders ADD INDEX idx_po_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE purchase_orders po LEFT JOIN projects p ON po.project_id = p.project_id SET po.company_id = COALESCE(p.company_id, @default_company_id) WHERE po.company_id IS NULL;

-- 10. goods_receipt_notes
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'goods_receipt_notes' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE goods_receipt_notes ADD COLUMN company_id INT(11) DEFAULT NULL AFTER grn_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'goods_receipt_notes' AND INDEX_NAME = 'idx_grn_company');
SET @sql = IF(@idx = 0, "ALTER TABLE goods_receipt_notes ADD INDEX idx_grn_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE goods_receipt_notes grn LEFT JOIN purchase_orders po ON grn.po_id = po.po_id SET grn.company_id = COALESCE(po.company_id, @default_company_id) WHERE grn.company_id IS NULL;

-- 11. site_surveys
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'company_id');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN company_id INT(11) DEFAULT NULL AFTER survey_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
SET @idx = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND INDEX_NAME = 'idx_ss_company');
SET @sql = IF(@idx = 0, "ALTER TABLE site_surveys ADD INDEX idx_ss_company (company_id)", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;
UPDATE site_surveys ss LEFT JOIN projects p ON ss.project_id = p.project_id SET ss.company_id = COALESCE(p.company_id, @default_company_id) WHERE ss.company_id IS NULL;

