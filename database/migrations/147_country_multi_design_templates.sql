-- ============================================================================
-- Migration 147: Multi-Design & Color Country Templates for Invoices, Demands & Receipts
-- Conforms strictly to AGENTS.md: forward-only, idempotent, no DROP TABLE.
-- ============================================================================

-- 1. Add document_type column if not exists
SET @exist_doc_type := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'document_type'
);
SET @sql_doc_type := IF(@exist_doc_type = 0,
  "ALTER TABLE invoice_templates ADD COLUMN document_type ENUM('invoice', 'demand', 'receipt') NOT NULL DEFAULT 'invoice' AFTER module_type",
  "SELECT 1"
);
PREPARE stmt_doc_type FROM @sql_doc_type;
EXECUTE stmt_doc_type;
DEALLOCATE PREPARE stmt_doc_type;

-- 2. Add design_style column if not exists ('classic', 'modern', 'minimalist', 'compact')
SET @exist_design_style := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'design_style'
);
SET @sql_design_style := IF(@exist_design_style = 0,
  "ALTER TABLE invoice_templates ADD COLUMN design_style VARCHAR(50) NOT NULL DEFAULT 'classic' AFTER invoice_type",
  "SELECT 1"
);
PREPARE stmt_design_style FROM @sql_design_style;
EXECUTE stmt_design_style;
DEALLOCATE PREPARE stmt_design_style;

-- 3. Add color_theme column if not exists ('navy', 'emerald', 'crimson', 'slate', 'indigo', 'amber', 'custom')
SET @exist_color_theme := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'color_theme'
);
SET @sql_color_theme := IF(@exist_color_theme = 0,
  "ALTER TABLE invoice_templates ADD COLUMN color_theme VARCHAR(50) NOT NULL DEFAULT 'navy' AFTER design_style",
  "SELECT 1"
);
PREPARE stmt_color_theme FROM @sql_color_theme;
EXECUTE stmt_color_theme;
DEALLOCATE PREPARE stmt_color_theme;

-- 4. Add primary_color column if not exists
SET @exist_primary_color := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'primary_color'
);
SET @sql_primary_color := IF(@exist_primary_color = 0,
  "ALTER TABLE invoice_templates ADD COLUMN primary_color VARCHAR(20) NOT NULL DEFAULT '#1e3a8a' AFTER color_theme",
  "SELECT 1"
);
PREPARE stmt_primary_color FROM @sql_primary_color;
EXECUTE stmt_primary_color;
DEALLOCATE PREPARE stmt_primary_color;

-- 5. Add secondary_color column if not exists
SET @exist_secondary_color := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'secondary_color'
);
SET @sql_secondary_color := IF(@exist_secondary_color = 0,
  "ALTER TABLE invoice_templates ADD COLUMN secondary_color VARCHAR(20) NOT NULL DEFAULT '#3b82f6' AFTER primary_color",
  "SELECT 1"
);
PREPARE stmt_secondary_color FROM @sql_secondary_color;
EXECUTE stmt_secondary_color;
DEALLOCATE PREPARE stmt_secondary_color;

-- 6. Add accent_color column if not exists
SET @exist_accent_color := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'accent_color'
);
SET @sql_accent_color := IF(@exist_accent_color = 0,
  "ALTER TABLE invoice_templates ADD COLUMN accent_color VARCHAR(20) NOT NULL DEFAULT '#eff6ff' AFTER secondary_color",
  "SELECT 1"
);
PREPARE stmt_accent_color FROM @sql_accent_color;
EXECUTE stmt_accent_color;
DEALLOCATE PREPARE stmt_accent_color;

-- 7. Update existing templates with distinct design styles & color themes
UPDATE invoice_templates SET document_type = 'invoice' WHERE document_type IS NULL OR document_type = '';

UPDATE invoice_templates SET design_style = 'classic', color_theme = 'navy', primary_color = '#1e3a8a', secondary_color = '#3b82f6', accent_color = '#eff6ff' WHERE template_id = 3; -- India Discipline
UPDATE invoice_templates SET design_style = 'modern', color_theme = 'indigo', primary_color = '#3730a3', secondary_color = '#6366f1', accent_color = '#eef2ff' WHERE template_id = 1; -- India Labour
UPDATE invoice_templates SET design_style = 'compact', color_theme = 'amber', primary_color = '#78350f', secondary_color = '#d97706', accent_color = '#fffbeb' WHERE template_id = 2; -- India Materials
UPDATE invoice_templates SET design_style = 'modern', color_theme = 'emerald', primary_color = '#065f46', secondary_color = '#059669', accent_color = '#ecfdf5' WHERE template_id = 4; -- UAE VAT
UPDATE invoice_templates SET design_style = 'minimalist', color_theme = 'slate', primary_color = '#0f172a', secondary_color = '#475569', accent_color = '#f8fafc' WHERE template_id = 5; -- US Commercial
UPDATE invoice_templates SET design_style = 'classic', color_theme = 'navy', primary_color = '#1e3a8a', secondary_color = '#2563eb', accent_color = '#eff6ff' WHERE template_id = 6; -- UK HMRC
UPDATE invoice_templates SET design_style = 'modern', color_theme = 'emerald', primary_color = '#065f46', secondary_color = '#059669', accent_color = '#ecfdf5' WHERE template_id = 16; -- Saudi ZATCA
UPDATE invoice_templates SET design_style = 'minimalist', color_theme = 'crimson', primary_color = '#831843', secondary_color = '#be185d', accent_color = '#fdf2f8' WHERE template_id = 17; -- Singapore IRAS
UPDATE invoice_templates SET design_style = 'compact', color_theme = 'slate', primary_color = '#0f172a', secondary_color = '#334155', accent_color = '#f1f5f9' WHERE template_id = 18; -- Germany EU
UPDATE invoice_templates SET design_style = 'classic', color_theme = 'navy', primary_color = '#1e3a8a', secondary_color = '#3b82f6', accent_color = '#eff6ff' WHERE template_id = 19; -- Australia ATO

-- 8. Seed Additional Invoicing Design Styles for India & UAE
INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, currency_id, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
  is_default, is_active, created_by, created_at, updated_at
)
SELECT 
  'India Modern Architectural Invoice', 1, 'discipline', 'invoice', 1, 'tax_invoice',
  'modern', 'indigo', '#3730a3', '#6366f1', '#eef2ff',
  'INV-IN', '{PREFIX}/{YYYY}/{SEQ:4}',
  '{"show_logo":true,"company_name":"PMS Engineering & Infrastructure Pvt Ltd","address":"Sector 62, Noida, Uttar Pradesh 201309, India","tax_id_label":"GSTIN","tax_id_value":"09AAACP1234D1Z8","pan_number":"AAACP1234D","invoice_title":"TAX INVOICE"}',
  '{"show_customer_name":true,"show_address":true,"show_tax_id":true,"show_contact":true,"tax_id_label":"GSTIN"}',
  '{"show_project_name":true,"show_project_code":true,"show_quotation_ref":true,"show_wbs_discipline":true}',
  '[{"id":"sno","label":"#","visible":true,"width":"6%"},{"id":"description","label":"Description of Scope / Execution","visible":true,"width":"48%"},{"id":"quantity","label":"Qty","visible":true,"width":"12%"},{"id":"rate","label":"Rate","visible":true,"width":"16%"},{"id":"amount","label":"Amount","visible":true,"width":"18%"}]',
  '{"show_bank_details":true,"bank_name":"HDFC Bank Ltd","account_name":"PMS Engineering & Infrastructure Pvt Ltd","account_number":"50200012345678","ifsc_code":"HDFC0001234","payment_terms":"Payment due within 30 days."}',
  '{"terms_and_conditions":"1. Computer generated tax invoice. 2. Subject to Noida jurisdiction.","thank_you_message":"Thank you for your business!","show_signatory":true,"signatory_label":"Authorized Signatory"}',
  '[{"id":"header","name":"Header & Document Title","visible":true,"locked":true,"order":1},{"id":"customer_project","name":"Customer & Project Details","visible":true,"locked":false,"order":2},{"id":"items_table","name":"Line Items Table","visible":true,"locked":false,"order":3},{"id":"bank_calculations","name":"Financial Calculations & Bank Details","visible":true,"locked":false,"order":4},{"id":"footer","name":"Footer Terms & Signatures","visible":true,"locked":true,"order":5}]',
  0, 1, 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE template_name = 'India Modern Architectural Invoice');

-- 9. Seed Country Demand Note Templates (document_type = 'demand')
INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, currency_id, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
  is_default, is_active, created_by, created_at, updated_at
)
SELECT 
  'India Milestone Payment Demand Note (Classic Navy)', 1, 'discipline', 'demand', 1, 'standard_invoice',
  'classic', 'navy', '#1e3a8a', '#2563eb', '#eff6ff',
  'DMD-IN', 'DMD/{YYYY}/{SEQ:4}',
  '{"show_logo":true,"company_name":"PMS Engineering & Infrastructure Pvt Ltd","address":"Sector 62, Noida, Uttar Pradesh 201309, India","tax_id_label":"GSTIN","tax_id_value":"09AAACP1234D1Z8","pan_number":"AAACP1234D","invoice_title":"PAYMENT DEMAND NOTE"}',
  '{"show_customer_name":true,"show_address":true,"show_tax_id":true,"show_contact":true,"tax_id_label":"GSTIN"}',
  '{"show_project_name":true,"show_project_code":true,"show_quotation_ref":true,"show_wbs_discipline":true}',
  '[{"id":"sno","label":"#","visible":true,"width":"6%"},{"id":"description","label":"Milestone & Scope Description","visible":true,"width":"50%"},{"id":"percentage","label":"Completion %","visible":true,"width":"14%"},{"id":"milestone_value","label":"Milestone Value","visible":true,"width":"15%"},{"id":"net_demand","label":"Net Demand","visible":true,"width":"15%"}]',
  '{"show_bank_details":true,"bank_name":"HDFC Bank Ltd","account_name":"PMS Engineering & Infrastructure Pvt Ltd","account_number":"50200012345678","ifsc_code":"HDFC0001234","payment_terms":"Payment due upon site survey certification within 15 calendar days."}',
  '{"terms_and_conditions":"1. This demand note is generated upon physical site inspection verification. 2. Please remit as per bank coordinates below.","thank_you_message":"Thank you for partnering with PMS.","show_signatory":true,"signatory_label":"For PMS Engineering & Infrastructure Pvt Ltd"}',
  '[{"id":"header","name":"Header & Document Title","visible":true,"locked":true,"order":1},{"id":"customer_project","name":"Customer & Project Details","visible":true,"locked":false,"order":2},{"id":"items_table","name":"Milestone Scope Breakdown","visible":true,"locked":false,"order":3},{"id":"bank_calculations","name":"Payable Net & Bank Coordinates","visible":true,"locked":false,"order":4},{"id":"footer","name":"Site Certification & Signatures","visible":true,"locked":true,"order":5}]',
  1, 1, 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE template_name = 'India Milestone Payment Demand Note (Classic Navy)');

INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, currency_id, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
  is_default, is_active, created_by, created_at, updated_at
)
SELECT 
  'UAE Milestone Payment Demand Note (Modern Emerald)', 2, 'discipline', 'demand', 2, 'standard_invoice',
  'modern', 'emerald', '#065f46', '#059669', '#ecfdf5',
  'DMD-UAE', 'DMD-UAE-{YYYY}-{SEQ:4}',
  '{"show_logo":true,"company_name":"PMS Contracting & Fitout LLC","address":"Office 402, Al Manara Tower, Business Bay, Dubai, UAE","tax_id_label":"TRN","tax_id_value":"100234567800003","invoice_title":"PAYMENT DEMAND NOTICE"}',
  '{"show_customer_name":true,"show_address":true,"show_tax_id":true,"show_contact":true,"tax_id_label":"TRN"}',
  '{"show_project_name":true,"show_project_code":true,"show_quotation_ref":true,"show_wbs_discipline":true}',
  '[{"id":"sno","label":"#","visible":true,"width":"6%"},{"id":"description","label":"Contract Milestone Description","visible":true,"width":"50%"},{"id":"percentage","label":"Certified %","visible":true,"width":"14%"},{"id":"milestone_value","label":"Milestone Value","visible":true,"width":"15%"},{"id":"net_demand","label":"Net Demand (AED)","visible":true,"width":"15%"}]',
  '{"show_bank_details":true,"bank_name":"Emirates NBD","account_name":"PMS Contracting & Fitout LLC","account_number":"1012345678901","iban":"AE290260001012345678901","swift_code":"EBILAEADXXX","payment_terms":"Payment due within 14 calendar days of demand issue."}',
  '{"terms_and_conditions":"1. Progress demand verified against certified site survey. 2. All disputes subject to Dubai Courts jurisdiction.","thank_you_message":"We appreciate your prompt remittance.","show_signatory":true,"signatory_label":"For PMS Contracting & Fitout LLC"}',
  '[{"id":"header","name":"Header & Document Title","visible":true,"locked":true,"order":1},{"id":"customer_project","name":"Customer & Project Details","visible":true,"locked":false,"order":2},{"id":"items_table","name":"Milestone Scope Breakdown","visible":true,"locked":false,"order":3},{"id":"bank_calculations","name":"Payable Net & Bank Coordinates","visible":true,"locked":false,"order":4},{"id":"footer","name":"Site Certification & Signatures","visible":true,"locked":true,"order":5}]',
  1, 1, 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE template_name = 'UAE Milestone Payment Demand Note (Modern Emerald)');

-- 10. Seed Country Payment Receipt Templates (document_type = 'receipt')
INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, currency_id, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
  is_default, is_active, created_by, created_at, updated_at
)
SELECT 
  'India Official Payment Receipt Voucher (Classic Navy)', 1, 'all', 'receipt', 1, 'standard_invoice',
  'classic', 'navy', '#1e3a8a', '#2563eb', '#eff6ff',
  'RCP-IN', 'RCP/{YYYY}/{SEQ:4}',
  '{"show_logo":true,"company_name":"PMS Engineering & Infrastructure Pvt Ltd","address":"Sector 62, Noida, Uttar Pradesh 201309, India","tax_id_label":"GSTIN","tax_id_value":"09AAACP1234D1Z8","pan_number":"AAACP1234D","invoice_title":"PAYMENT RECEIPT VOUCHER"}',
  '{"show_customer_name":true,"show_address":true,"show_tax_id":true,"show_contact":true,"tax_id_label":"GSTIN"}',
  '{"show_project_name":true,"show_project_code":true,"show_quotation_ref":true}',
  '[{"id":"sno","label":"#","visible":true,"width":"6%"},{"id":"invoice_number","label":"Settled Invoice / Demand #","visible":true,"width":"34%"},{"id":"invoice_date","label":"Invoice Date","visible":true,"width":"20%"},{"id":"total_amount","label":"Invoice Amount","visible":true,"width":"20%"},{"id":"allocated_amount","label":"Paid / Settled","visible":true,"width":"20%"}]',
  '{"show_bank_details":false}',
  '{"terms_and_conditions":"1. This is a computer generated official payment receipt voucher. 2. Subject to clearance of bank instruments.","thank_you_message":"Received with thanks.","show_signatory":true,"signatory_label":"Cashier / Finance Controller"}',
  '[{"id":"header","name":"Header & Document Title","visible":true,"locked":true,"order":1},{"id":"customer_project","name":"Customer & Project Details","visible":true,"locked":false,"order":2},{"id":"receipt_details","name":"Transaction & Instrument Details","visible":true,"locked":false,"order":3},{"id":"items_table","name":"Invoices Settled Breakdown","visible":true,"locked":false,"order":4},{"id":"footer","name":"Receipt Signatory & Seal","visible":true,"locked":true,"order":5}]',
  1, 1, 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE template_name = 'India Official Payment Receipt Voucher (Classic Navy)');

INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, currency_id, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  invoice_prefix, numbering_format,
  header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
  is_default, is_active, created_by, created_at, updated_at
)
SELECT 
  'UAE Official Payment Receipt Voucher (Modern Emerald)', 2, 'all', 'receipt', 2, 'standard_invoice',
  'modern', 'emerald', '#065f46', '#059669', '#ecfdf5',
  'RCP-UAE', 'RCP-UAE-{YYYY}-{SEQ:4}',
  '{"show_logo":true,"company_name":"PMS Contracting & Fitout LLC","address":"Office 402, Al Manara Tower, Business Bay, Dubai, UAE","tax_id_label":"TRN","tax_id_value":"100234567800003","invoice_title":"OFFICIAL RECEIPT VOUCHER"}',
  '{"show_customer_name":true,"show_address":true,"show_tax_id":true,"show_contact":true,"tax_id_label":"TRN"}',
  '{"show_project_name":true,"show_project_code":true,"show_quotation_ref":true}',
  '[{"id":"sno","label":"#","visible":true,"width":"6%"},{"id":"invoice_number","label":"Settled Invoice / Demand #","visible":true,"width":"34%"},{"id":"invoice_date","label":"Invoice Date","visible":true,"width":"20%"},{"id":"total_amount","label":"Invoice Amount (AED)","visible":true,"width":"20%"},{"id":"allocated_amount","label":"Paid / Settled (AED)","visible":true,"width":"20%"}]',
  '{"show_bank_details":false}',
  '{"terms_and_conditions":"1. Valid acknowledgment of payment receipt. 2. Cheque payments are subject to realization.","thank_you_message":"Received with thanks.","show_signatory":true,"signatory_label":"Authorized Finance Officer"}',
  '[{"id":"header","name":"Header & Document Title","visible":true,"locked":true,"order":1},{"id":"customer_project","name":"Customer & Project Details","visible":true,"locked":false,"order":2},{"id":"receipt_details","name":"Transaction & Instrument Details","visible":true,"locked":false,"order":3},{"id":"items_table","name":"Invoices Settled Breakdown","visible":true,"locked":false,"order":4},{"id":"footer","name":"Receipt Signatory & Seal","visible":true,"locked":true,"order":5}]',
  1, 1, 1, NOW(), NOW()
WHERE NOT EXISTS (SELECT 1 FROM invoice_templates WHERE template_name = 'UAE Official Payment Receipt Voucher (Modern Emerald)');

-- 11. Register migration in schema_migrations
INSERT IGNORE INTO schema_migrations (version, applied_at)
VALUES ('147_country_multi_design_templates.sql', CURRENT_TIMESTAMP);

