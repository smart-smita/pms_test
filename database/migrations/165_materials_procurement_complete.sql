-- Migration 165: Complete Materials & Procurement Module Schema, Template Versioning & RBAC
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

-- 1. Soft delete columns on materials
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND COLUMN_NAME = 'is_deleted');
SET @sql := IF(@exist = 0, 'ALTER TABLE materials ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER status', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND COLUMN_NAME = 'deleted_at');
SET @sql := IF(@exist = 0, 'ALTER TABLE materials ADD COLUMN deleted_at DATETIME NULL DEFAULT NULL AFTER is_deleted', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 2. Template versioning on quotation_format_templates, site_survey_templates, invoice_templates
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN template_version INT NOT NULL DEFAULT 1 AFTER is_active', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_survey_templates' AND COLUMN_NAME = 'module_type');
SET @sql := IF(@exist = 0, "ALTER TABLE site_survey_templates ADD COLUMN module_type VARCHAR(32) NOT NULL DEFAULT 'all' AFTER country_id", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_survey_templates' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE site_survey_templates ADD COLUMN template_version INT NOT NULL DEFAULT 1 AFTER is_active', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE invoice_templates ADD COLUMN template_version INT NOT NULL DEFAULT 1 AFTER is_active', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Template version & snapshot columns on site_surveys, invoices, customer_receipt_vouchers
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'module_type');
SET @sql := IF(@exist = 0, "ALTER TABLE site_surveys ADD COLUMN module_type VARCHAR(32) NOT NULL DEFAULT 'discipline' AFTER project_id", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE site_surveys ADD COLUMN template_version INT NULL DEFAULT NULL AFTER template_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoices' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE invoices ADD COLUMN template_version INT NULL DEFAULT NULL AFTER template_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'template_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE customer_receipt_vouchers ADD COLUMN template_id INT NULL DEFAULT NULL AFTER allocation_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'template_version');
SET @sql := IF(@exist = 0, 'ALTER TABLE customer_receipt_vouchers ADD COLUMN template_version INT NULL DEFAULT NULL AFTER template_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customer_receipt_vouchers' AND COLUMN_NAME = 'template_snapshot');
SET @sql := IF(@exist = 0, 'ALTER TABLE customer_receipt_vouchers ADD COLUMN template_snapshot LONGTEXT NULL DEFAULT NULL AFTER template_version', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Procurement vendor_payments PO link
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'po_id');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendor_payments ADD COLUMN po_id INT NULL DEFAULT NULL AFTER vendor_invoice_id', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Structured material-wise site survey items table
CREATE TABLE IF NOT EXISTS site_survey_material_items (
  id INT AUTO_INCREMENT PRIMARY KEY,
  survey_id INT NOT NULL,
  quotation_id INT NULL,
  material_id INT NULL,
  material_name VARCHAR(255) NOT NULL,
  unit VARCHAR(50) DEFAULT 'NOS',
  planned_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  prev_used_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  used_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  remaining_qty DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  amount DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  remarks TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_ssmi_survey (survey_id),
  KEY idx_ssmi_material (material_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Seed default Materials Quotation Format Template if none exists
INSERT INTO quotation_format_templates (
  template_name, description, layout_type, module_context, costing_mode,
  print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
  header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
  show_company_profile, show_customer_details, show_project_details,
  show_discipline_summary, show_labour_costing, show_materials_costing,
  show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures,
  header_text, footer_text, payment_cycle_config, default_terms, is_active
)
SELECT
  'Standard Materials Supply & Costing Format',
  'Default Materials quotation template with itemised material catalog lines, purchase/billing rates, tax, payment slabs, and terms.',
  'standard', 'materials', 'materials_only',
  'with_header_footer', 1, 1, 1, 1,
  45.00, 30.00, 15.00, 15.00,
  1, 1, 1, 0, 0, 1, 1, 1, 1, 1,
  'MATERIALS SUPPLY QUOTATION',
  'Thank you for your business. All materials supplied conform to approved specifications.',
  '[{"id":"ps_1","slab_name":"Advance / Booking","percentage":30,"description":"Upon quotation approval & material procurement initiation"},{"id":"ps_2","slab_name":"Material Delivery & Site Inspection","percentage":40,"description":"Upon verified material delivery & site survey"},{"id":"ps_3","slab_name":"Final Consumption & Handover","percentage":30,"description":"Upon completion and final reconciliation"}]',
  '[{"title":"Material Quality & Warranty","description":"All supplied materials carry manufacturer warranty and comply with approved specs."},{"title":"Delivery & Unloading","description":"Delivery schedule is subject to site readiness and advance settlement."},{"title":"Payment Terms","description":"Payment milestones are strictly linked to approved slabs and verified site surveys."}]',
  1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM quotation_format_templates WHERE module_context = 'materials' AND is_active = 1);

-- 7. Seed default Materials Site Survey Template if none exists for module_type = 'materials'
INSERT INTO site_survey_templates (
  template_code, template_name, description, module_type, design_style, color_theme,
  primary_color, secondary_color, accent_color, is_default, is_active
)
SELECT
  'SRV-MAT-STD', 'Materials Inspection & Consumption Survey',
  'Standard Materials Site Survey tracking planned vs issued vs actual consumed and remaining material quantities.',
  'materials', 'classic', 'blue', '#0284c7', '#0ea5e9', '#e0f2fe', 1, 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM site_survey_templates WHERE module_type = 'materials' AND is_active = 1);

-- 8. Seed default Materials Invoice & Receipt Templates if none exist for module_type = 'materials'
INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, invoice_type, design_style, color_theme,
  primary_color, secondary_color, accent_color, invoice_prefix, is_default, is_active
)
SELECT
  'Materials Customer Tax Invoice (Standard)', 1, 'materials', 'invoice', 'tax_invoice', 'classic', 'blue',
  '#0284c7', '#0ea5e9', '#f0f9ff', 'MAT-INV-', 1, 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE module_type = 'materials' AND document_type = 'invoice' AND is_active = 1);

INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, design_style, color_theme,
  primary_color, secondary_color, accent_color, invoice_prefix, is_default, is_active
)
SELECT
  'Materials Payment Receipt Voucher (Standard)', 1, 'materials', 'receipt', 'classic', 'green',
  '#059669', '#10b981', '#ecfdf5', 'MAT-RCP-', 1, 1
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE module_type = 'materials' AND document_type = 'receipt' AND is_active = 1);

-- 9. Ensure Procurement & Materials permissions are seeded and granted to Admin / Super Admin
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
  ('purchase_orders', 'view', 'purchase_orders_view'),
  ('purchase_orders', 'create', 'purchase_orders_create'),
  ('purchase_orders', 'update', 'purchase_orders_update'),
  ('purchase_orders', 'approve', 'purchase_orders_approve'),
  ('purchase_orders', 'override', 'purchase_orders_override'),
  ('grn', 'view', 'grn_view'),
  ('grn', 'create', 'grn_create'),
  ('grn', 'post', 'grn_post'),
  ('grn', 'reverse', 'grn_reverse'),
  ('grn', 'cancel', 'grn_cancel'),
  ('stock', 'view', 'stock_view'),
  ('stock', 'adjust', 'stock_adjust'),
  ('material_issue', 'view', 'material_issue_view'),
  ('material_issue', 'create', 'material_issue_create'),
  ('material_issue', 'return', 'material_issue_return'),
  ('material_issue', 'consume', 'material_issue_consume'),
  ('material_issue', 'transfer', 'material_issue_transfer');

INSERT IGNORE INTO role_permissions (role_id, permission_id)
SELECT r.role_id, p.id
FROM roles r
JOIN permissions p ON p.module IN ('purchase_orders', 'grn', 'stock', 'material_issue', 'materials')
WHERE r.role_name IN ('Super Admin', 'Admin');

