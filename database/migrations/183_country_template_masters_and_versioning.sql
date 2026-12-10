-- Migration 183: Country-Wise Invoice, Receipt & Survey Template Masters + Versioning + 18 Demo Templates
-- Forward-only, idempotent

SET @db = DATABASE();

-- 1. Independent Receipt Templates Master Table
CREATE TABLE IF NOT EXISTS receipt_templates (
  template_id INT AUTO_INCREMENT PRIMARY KEY,
  template_code VARCHAR(60) NOT NULL,
  template_name VARCHAR(150) NOT NULL,
  country_id INT NULL,
  receipt_type ENUM('customer_receipt', 'vendor_voucher') NOT NULL DEFAULT 'customer_receipt',
  design_style VARCHAR(60) NOT NULL DEFAULT 'professional',
  page_size ENUM('A4', 'Letter') NOT NULL DEFAULT 'A4',
  orientation ENUM('portrait', 'landscape') NOT NULL DEFAULT 'portrait',
  layout_json JSON NULL,
  version INT NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_receipt_tpl_code (template_code),
  INDEX idx_receipt_tpl_country (country_id, receipt_type, is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Add version column to invoice_templates & site_survey_templates if missing
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'version');
SET @sql = IF(@col_exists = 0, "ALTER TABLE invoice_templates ADD COLUMN version INT NOT NULL DEFAULT 1", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'site_survey_templates' AND COLUMN_NAME = 'version');
SET @sql = IF(@col_exists = 0, "ALTER TABLE site_survey_templates ADD COLUMN version INT NOT NULL DEFAULT 1", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Add receipt_template_id & template_version to invoice_payments and vendor_payments
SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'invoice_payments' AND COLUMN_NAME = 'receipt_template_id');
SET @sql = IF(@col_exists = 0, "ALTER TABLE invoice_payments ADD COLUMN receipt_template_id INT NULL, ADD COLUMN template_version INT NOT NULL DEFAULT 1", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @db AND TABLE_NAME = 'vendor_payments' AND COLUMN_NAME = 'receipt_template_id');
SET @sql = IF(@col_exists = 0, "ALTER TABLE vendor_payments ADD COLUMN receipt_template_id INT NULL, ADD COLUMN template_version INT NOT NULL DEFAULT 1", 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Seed 18+ Country-Wise Demo Templates (India, UAE, UK — 2 Invoice, 2 Receipt, 2 Survey each)
SET @in_id = (SELECT country_id FROM countries WHERE UPPER(country_code) = 'IN' OR LOWER(country_name) LIKE '%india%' LIMIT 1);
SET @ae_id = (SELECT country_id FROM countries WHERE UPPER(country_code) = 'AE' OR LOWER(country_name) LIKE '%uae%' OR LOWER(country_name) LIKE '%emirates%' LIMIT 1);
SET @gb_id = (SELECT country_id FROM countries WHERE UPPER(country_code) IN ('GB','UK') OR LOWER(country_name) LIKE '%united kingdom%' LIMIT 1);

-- 4A. Invoice Templates (6 demo: 2 per country)
INSERT IGNORE INTO invoice_templates (template_name, country_id, document_type, design_style, is_default, is_active, version)
VALUES
('India Modern Corporate GST Invoice', @in_id, 'invoice', 'modern_corporate', 1, 1, 1),
('India Classic Business Tax Invoice', @in_id, 'invoice', 'classic_business', 0, 1, 1),
('UAE Modern Corporate VAT Invoice', @ae_id, 'invoice', 'modern_corporate', 1, 1, 1),
('UAE Classic Business TRN Invoice', @ae_id, 'invoice', 'classic_business', 0, 1, 1),
('UK Modern Corporate VAT Invoice', @gb_id, 'invoice', 'modern_corporate', 1, 1, 1),
('UK Classic Business Invoice', @gb_id, 'invoice', 'classic_business', 0, 1, 1);

-- 4B. Receipt Templates (6 demo: 2 per country — Professional Payment Receipt & Compact Receipt)
INSERT IGNORE INTO receipt_templates (template_code, template_name, country_id, receipt_type, design_style, page_size, orientation, is_default, is_active, version)
VALUES
('RCP-IN-PRO', 'India Professional GST Payment Receipt', @in_id, 'customer_receipt', 'professional', 'A4', 'portrait', 1, 1, 1),
('RCP-IN-CMP', 'India Compact Vendor Payment Voucher', @in_id, 'vendor_voucher', 'compact', 'A4', 'portrait', 1, 1, 1),
('RCP-AE-PRO', 'UAE Professional Payment Receipt', @ae_id, 'customer_receipt', 'professional', 'A4', 'portrait', 1, 1, 1),
('RCP-AE-CMP', 'UAE Compact Vendor Payment Voucher', @ae_id, 'vendor_voucher', 'compact', 'A4', 'portrait', 1, 1, 1),
('RCP-UK-PRO', 'UK Professional Payment Receipt', @gb_id, 'customer_receipt', 'professional', 'A4', 'portrait', 1, 1, 1),
('RCP-UK-CMP', 'UK Compact Vendor Payment Voucher', @gb_id, 'vendor_voucher', 'compact', 'A4', 'portrait', 1, 1, 1);

-- 4C. Survey Templates (6 demo: 2 per country — Structured Site Survey & Detailed Inspection Report)
INSERT IGNORE INTO site_survey_templates (template_name, country_id, is_default, is_active, version)
VALUES
('India Structured Site Survey', @in_id, 1, 1, 1),
('India Detailed Inspection Report', @in_id, 0, 1, 1),
('UAE Structured Site Survey', @ae_id, 1, 1, 1),
('UAE Detailed Inspection Report', @ae_id, 0, 1, 1),
('UK Structured Site Survey', @gb_id, 1, 1, 1),
('UK Detailed Inspection Report', @gb_id, 0, 1, 1);

