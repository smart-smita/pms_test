-- Migration 141: Country-Wise Dynamic Invoice Templates and Numbering Rules
-- Forward-only, idempotent schema migration

CREATE TABLE IF NOT EXISTS invoice_templates (
  template_id INT AUTO_INCREMENT PRIMARY KEY,
  template_name VARCHAR(150) NOT NULL,
  country_id INT NOT NULL,
  module_type ENUM('labour', 'materials', 'discipline', 'all') NOT NULL DEFAULT 'all',
  currency_id INT NULL,
  invoice_type ENUM('tax_invoice', 'commercial_invoice', 'standard_invoice') NOT NULL DEFAULT 'tax_invoice',
  invoice_prefix VARCHAR(30) NOT NULL DEFAULT 'INV',
  numbering_format VARCHAR(100) NOT NULL DEFAULT '{PREFIX}-{YYYY}-{SEQ}',
  header_config LONGTEXT NULL,
  customer_config LONGTEXT NULL,
  project_config LONGTEXT NULL,
  item_columns_config LONGTEXT NULL,
  payment_config LONGTEXT NULL,
  footer_config LONGTEXT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_country_module (country_id, module_type, is_active),
  KEY idx_is_default (is_default)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS invoice_numbering_rules (
  rule_id INT AUTO_INCREMENT PRIMARY KEY,
  country_id INT NOT NULL,
  module_type ENUM('labour', 'materials', 'discipline', 'all') NOT NULL DEFAULT 'all',
  prefix VARCHAR(20) NOT NULL,
  `separator` VARCHAR(5) NOT NULL DEFAULT '-',
  include_year TINYINT(1) NOT NULL DEFAULT 1,
  include_month TINYINT(1) NOT NULL DEFAULT 0,
  sequence_digits INT NOT NULL DEFAULT 4,
  current_sequence INT NOT NULL DEFAULT 0,
  sample_output VARCHAR(100) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_country_module (country_id, module_type)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add template_id and template_snapshot to invoices table if not already present
SET @dbname = DATABASE();
SET @tablename = "invoices";
SET @columnname = "template_id";
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE
      TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = @columnname
  ) > 0,
  "SELECT 1",
  "ALTER TABLE invoices ADD COLUMN template_id INT NULL AFTER invoice_type"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

SET @columnname = "template_snapshot";
SET @preparedStatement = (SELECT IF(
  (
    SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
    WHERE
      TABLE_SCHEMA = @dbname
      AND TABLE_NAME = @tablename
      AND COLUMN_NAME = @columnname
  ) > 0,
  "SELECT 1",
  "ALTER TABLE invoices ADD COLUMN template_snapshot LONGTEXT NULL AFTER template_id"
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;

-- Seed Default Numbering Rules (India, UAE, US, UK)
INSERT IGNORE INTO invoice_numbering_rules (country_id, module_type, prefix, `separator`, include_year, sequence_digits, current_sequence, sample_output, is_active)
VALUES
(1, 'labour', 'INV-IN-LAB', '-', 1, 4, 0, 'INV-IN-LAB-2026-0001', 1),
(1, 'materials', 'INV-IN-MAT', '-', 1, 4, 0, 'INV-IN-MAT-2026-0001', 1),
(1, 'discipline', 'INV-IN-DISC', '-', 1, 4, 0, 'INV-IN-DISC-2026-0001', 1),
(1, 'all', 'INV-IN', '-', 1, 4, 0, 'INV-IN-2026-0001', 1),
(2, 'all', 'INV-UAE', '-', 1, 4, 0, 'INV-UAE-2026-0001', 1),
(9, 'all', 'INV-US', '-', 1, 4, 0, 'INV-US-2026-0001', 1),
(8, 'all', 'INV-UK', '-', 1, 4, 0, 'INV-UK-2026-0001', 1);

-- Seed Default Templates
-- 1. India - Labour Tax Invoice (GST compliant)
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'India Tax Invoice - Labour Workforce', 1, 'labour', 2, 'tax_invoice', 'INV-IN-LAB', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Construction & Workforce Pvt Ltd',
    'address', 'Sector 62, Noida, Uttar Pradesh 201309, India',
    'contact', '+91 120 456 7890',
    'email', 'billing@pms-india.com',
    'website', 'www.pmsbuilder.com',
    'tax_id_label', 'GSTIN',
    'tax_id_value', '09AAACP1234D1Z8',
    'pan_number', 'AAACP1234D',
    'invoice_title', 'TAX INVOICE'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', false,
    'show_tax_id', true,
    'tax_id_label', 'Customer GSTIN',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'category', 'label', 'Labour Category / Crew', 'visible', true, 'width', '25%'),
    JSON_OBJECT('key', 'description', 'label', 'Work Description & Scope', 'visible', true, 'width', '30%'),
    JSON_OBJECT('key', 'workers_count', 'label', 'Workers', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'hours_worked', 'label', 'Hours / Days', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'rate', 'label', 'Hourly Rate', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Total Amount', 'visible', true, 'width', '10%')
  ),
  JSON_OBJECT(
    'bank_name', 'HDFC Bank Ltd',
    'account_name', 'PMS Construction Pvt Ltd',
    'account_number', '50200012345678',
    'ifsc_code', 'HDFC0000123',
    'branch', 'Noida Sector 62',
    'payment_terms', 'Net 15 Days. 18% p.a. interest applicable on late payments.'
  ),
  JSON_OBJECT(
    'terms_and_conditions', '1. Payment is due within 15 days of invoice date.\n2. In case of dispute, notify within 7 business days.\n3. Subject to Gautam Buddha Nagar jurisdiction.',
    'signatory_label', 'For PMS Construction & Workforce Pvt Ltd\nAuthorized Signatory',
    'thank_you_message', 'Thank you for partnering with us!'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 1 AND module_type = 'labour'
);

-- 2. India - Materials Tax Invoice
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'India Tax Invoice - Materials & Procurement', 1, 'materials', 2, 'tax_invoice', 'INV-IN-MAT', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Construction & Supplies Pvt Ltd',
    'address', 'Sector 62, Noida, Uttar Pradesh 201309, India',
    'contact', '+91 120 456 7890',
    'email', 'materials@pms-india.com',
    'website', 'www.pmsbuilder.com',
    'tax_id_label', 'GSTIN',
    'tax_id_value', '09AAACP1234D1Z8',
    'pan_number', 'AAACP1234D',
    'invoice_title', 'TAX INVOICE'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', true,
    'show_tax_id', true,
    'tax_id_label', 'Customer GSTIN',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'item_code', 'label', 'Item Code / HSN', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'material_name', 'label', 'Material & Specification', 'visible', true, 'width', '30%'),
    JSON_OBJECT('key', 'quantity', 'label', 'Quantity', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'uom', 'label', 'UOM', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'unit_price', 'label', 'Unit Price', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Total Amount', 'visible', true, 'width', '15%')
  ),
  JSON_OBJECT(
    'bank_name', 'HDFC Bank Ltd',
    'account_name', 'PMS Construction Pvt Ltd',
    'account_number', '50200012345678',
    'ifsc_code', 'HDFC0000123',
    'branch', 'Noida Sector 62',
    'payment_terms', 'Payment against dispatch / delivery verification.'
  ),
  JSON_OBJECT(
    'terms_and_conditions', '1. Goods once sold will not be taken back.\n2. Discrepancies must be recorded on GRN upon receipt.',
    'signatory_label', 'For PMS Construction & Supplies Pvt Ltd\nAuthorized Signatory',
    'thank_you_message', 'Thank you for your business!'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 1 AND module_type = 'materials'
);

-- 3. India - Discipline Tax Invoice
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'India Tax Invoice - Discipline & Milestones', 1, 'discipline', 2, 'tax_invoice', 'INV-IN-DISC', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Engineering & Infrastructure Pvt Ltd',
    'address', 'Sector 62, Noida, Uttar Pradesh 201309, India',
    'contact', '+91 120 456 7890',
    'email', 'contracts@pms-india.com',
    'website', 'www.pmsbuilder.com',
    'tax_id_label', 'GSTIN',
    'tax_id_value', '09AAACP1234D1Z8',
    'pan_number', 'AAACP1234D',
    'invoice_title', 'TAX INVOICE'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', false,
    'show_tax_id', true,
    'tax_id_label', 'Customer GSTIN',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'discipline_name', 'label', 'Discipline / Scope', 'visible', true, 'width', '25%'),
    JSON_OBJECT('key', 'wbs_description', 'label', 'WBS / Completed Task Description', 'visible', true, 'width', '35%'),
    JSON_OBJECT('key', 'completion_pct', 'label', 'Approved % / Qty', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'rate', 'label', 'Scope Rate', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Claim Amount', 'visible', true, 'width', '10%')
  ),
  JSON_OBJECT(
    'bank_name', 'HDFC Bank Ltd',
    'account_name', 'PMS Construction Pvt Ltd',
    'account_number', '50200012345678',
    'ifsc_code', 'HDFC0000123',
    'branch', 'Noida Sector 62',
    'payment_terms', 'Payable upon certified site survey sign-off.'
  ),
  JSON_OBJECT(
    'terms_and_conditions', '1. Milestone billing verified against certified survey reports.\n2. Payment terms 30 days.',
    'signatory_label', 'For PMS Engineering & Infrastructure Pvt Ltd\nAuthorized Signatory',
    'thank_you_message', 'Thank you for your partnership!'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 1 AND module_type = 'discipline'
);

-- 4. UAE - VAT Tax Invoice (Bilingual English/Arabic TRN)
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'UAE Tax Invoice (VAT Standard)', 2, 'all', 1, 'tax_invoice', 'INV-UAE', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Engineering & Contracting LLC',
    'address', 'Level 14, Business Bay Tower, P.O. Box 48512, Dubai, UAE',
    'contact', '+971 4 234 5678',
    'email', 'billing@pmserp.com',
    'website', 'www.pmserp.com',
    'tax_id_label', 'TRN / Tax Registration Number',
    'tax_id_value', '100234567800003',
    'invoice_title', 'TAX INVOICE / فاتورة ضريبية'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', false,
    'show_tax_id', true,
    'tax_id_label', 'Customer TRN',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'description', 'label', 'Description / الوصف', 'visible', true, 'width', '45%'),
    JSON_OBJECT('key', 'quantity', 'label', 'Qty / الكمية', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'unit_price', 'label', 'Unit Price / السعر', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'vat_amount', 'label', 'VAT (5%)', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Total (AED) / الإجمالي', 'visible', true, 'width', '15%')
  ),
  JSON_OBJECT(
    'bank_name', 'Emirates NBD',
    'account_name', 'PMS Engineering & Contracting LLC',
    'account_number', '1012345678901',
    'iban', 'AE070260001012345678901',
    'swift_code', 'EBITAEEA',
    'branch', 'Business Bay Dubai',
    'payment_terms', 'Net 30 Days'
  ),
  JSON_OBJECT(
    'terms_and_conditions', '1. Valid UAE Federal Tax Authority compliant tax invoice.\n2. Please remit funds to designated IBAN quoting invoice number.',
    'signatory_label', 'For PMS Engineering & Contracting LLC\nAuthorized Signatory / المفوض بالتوقيع',
    'thank_you_message', 'Thank you for your business / شكراً لتعاملكم معنا'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 2 AND module_type = 'all'
);

-- 5. USA - Commercial Standard Invoice
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'US Commercial Standard Invoice', 9, 'all', 3, 'standard_invoice', 'INV-US', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Builder America Corp',
    'address', '100 Wall Street, Suite 1200, New York, NY 10005, USA',
    'contact', '+1 (212) 555-0199',
    'email', 'invoices@pmsbuilder.us',
    'website', 'www.pmsbuilder.us',
    'tax_id_label', 'EIN / Federal Tax ID',
    'tax_id_value', '12-3456789',
    'invoice_title', 'COMMERCIAL INVOICE'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', true,
    'show_tax_id', true,
    'tax_id_label', 'Customer Tax ID / Resale #',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'description', 'label', 'Description of Services / Goods', 'visible', true, 'width', '50%'),
    JSON_OBJECT('key', 'quantity', 'label', 'Quantity', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'unit_price', 'label', 'Unit Price', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Amount ($)', 'visible', true, 'width', '20%')
  ),
  JSON_OBJECT(
    'bank_name', 'JPMorgan Chase Bank, N.A.',
    'account_name', 'PMS Builder America Corp',
    'account_number', '987654321',
    'routing_number', '021000021',
    'payment_terms', 'Net 30. Wire / ACH accepted.'
  ),
  JSON_OBJECT(
    'terms_and_conditions', 'Payment due within 30 calendar days. Late payments accrue interest at 1.5% per month.',
    'signatory_label', 'PMS Builder America Corp\nAuthorized Finance Officer',
    'thank_you_message', 'We appreciate your business!'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 9 AND module_type = 'all'
);

-- 6. UK - VAT Invoice
INSERT INTO invoice_templates (
  template_name, country_id, module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config,
  is_default, is_active
) SELECT
  'UK VAT Invoice (HMRC Compliant)', 8, 'all', 278, 'tax_invoice', 'INV-UK', '{PREFIX}-{YYYY}-{SEQ}',
  JSON_OBJECT(
    'show_logo', true,
    'company_name', 'PMS Construction UK Ltd',
    'address', '30 St Mary Axe, London, EC3A 8EP, United Kingdom',
    'contact', '+44 20 7946 0912',
    'email', 'accounts@pmsbuilder.co.uk',
    'website', 'www.pmsbuilder.co.uk',
    'tax_id_label', 'VAT Reg No',
    'tax_id_value', 'GB 987 6543 21',
    'company_reg_number', '12345678',
    'invoice_title', 'VAT INVOICE'
  ),
  JSON_OBJECT(
    'show_customer_name', true,
    'show_billing_address', true,
    'show_shipping_address', false,
    'show_tax_id', true,
    'tax_id_label', 'Customer VAT Number',
    'show_contact', true
  ),
  JSON_OBJECT(
    'show_project_name', true,
    'show_project_code', true,
    'show_project_address', true,
    'show_work_order_ref', true,
    'show_billing_period', true
  ),
  JSON_ARRAY(
    JSON_OBJECT('key', 'index', 'label', '#', 'visible', true, 'width', '5%'),
    JSON_OBJECT('key', 'description', 'label', 'Description of Work / Supply', 'visible', true, 'width', '45%'),
    JSON_OBJECT('key', 'quantity', 'label', 'Qty', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'unit_price', 'label', 'Rate (£)', 'visible', true, 'width', '15%'),
    JSON_OBJECT('key', 'vat_rate', 'label', 'VAT Rate', 'visible', true, 'width', '10%'),
    JSON_OBJECT('key', 'total_amount', 'label', 'Total (£)', 'visible', true, 'width', '15%')
  ),
  JSON_OBJECT(
    'bank_name', 'Barclays Bank UK PLC',
    'account_name', 'PMS Construction UK Ltd',
    'sort_code', '20-04-15',
    'account_number', '12345678',
    'iban', 'GB29BARC20041512345678',
    'payment_terms', 'Net 30 Days from date of invoice.'
  ),
  JSON_OBJECT(
    'terms_and_conditions', '1. Registered in England & Wales No. 12345678.\n2. Payment terms 30 days strictly.',
    'signatory_label', 'For PMS Construction UK Ltd\nDirector / Finance Officer',
    'thank_you_message', 'Thank you for your prompt payment.'
  ),
  1, 1
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates WHERE country_id = 8 AND module_type = 'all'
);
