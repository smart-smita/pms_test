-- Migration 149: Dynamic Site Survey Templates & Multiple Invoice Designs
-- Forward-only, idempotent migration. Preserves all existing invoice_templates and site_surveys.

SET @dbname = DATABASE();

-- 1. Create site_survey_templates table
CREATE TABLE IF NOT EXISTS site_survey_templates (
  template_id INT(11) NOT NULL AUTO_INCREMENT,
  template_code VARCHAR(60) NOT NULL,
  template_name VARCHAR(150) NOT NULL,
  description TEXT DEFAULT NULL,
  design_style VARCHAR(60) NOT NULL DEFAULT 'corporate',
  color_theme VARCHAR(50) NOT NULL DEFAULT 'blue_white',
  primary_color VARCHAR(20) NOT NULL DEFAULT '#1e3a8a',
  secondary_color VARCHAR(20) NOT NULL DEFAULT '#3b82f6',
  accent_color VARCHAR(20) NOT NULL DEFAULT '#eff6ff',
  header_bg VARCHAR(20) NOT NULL DEFAULT '#1e3a8a',
  table_header_bg VARCHAR(20) NOT NULL DEFAULT '#1e3a8a',
  highlight_color VARCHAR(20) NOT NULL DEFAULT '#eff6ff',
  footer_bg VARCHAR(20) NOT NULL DEFAULT '#f8fafc',
  text_color VARCHAR(20) NOT NULL DEFAULT '#0f172a',
  border_color VARCHAR(20) NOT NULL DEFAULT '#cbd5e1',
  page_size ENUM('A4','Letter') NOT NULL DEFAULT 'A4',
  orientation ENUM('portrait','landscape') NOT NULL DEFAULT 'portrait',
  font_family VARCHAR(60) NOT NULL DEFAULT 'Helvetica',
  font_size INT(11) NOT NULL DEFAULT 9,
  header_config LONGTEXT DEFAULT NULL,
  footer_config LONGTEXT DEFAULT NULL,
  sections_config LONGTEXT DEFAULT NULL,
  fields_config LONGTEXT DEFAULT NULL,
  custom_notes TEXT DEFAULT NULL,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_by INT(11) DEFAULT NULL,
  updated_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (template_id),
  UNIQUE KEY uk_sst_code (template_code),
  KEY idx_sst_style (design_style),
  KEY idx_sst_active (is_active)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Extend site_surveys with template_id, template_snapshot, and additional dynamic fields
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'template_id');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN template_id INT(11) DEFAULT NULL AFTER survey_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'template_snapshot');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN template_snapshot LONGTEXT DEFAULT NULL AFTER template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'equipment_requirements');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN equipment_requirements TEXT DEFAULT NULL AFTER material_requirements", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'challenges');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN challenges TEXT DEFAULT NULL AFTER observations", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'recommendations');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN recommendations TEXT DEFAULT NULL AFTER challenges", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'estimated_duration');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN estimated_duration VARCHAR(100) DEFAULT NULL AFTER recommendations", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'special_instructions');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN special_instructions TEXT DEFAULT NULL AFTER estimated_duration", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'customer_remarks');
SET @sql = IF(@col = 0, "ALTER TABLE site_surveys ADD COLUMN customer_remarks TEXT DEFAULT NULL AFTER special_instructions", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Extend invoice_templates with granular color, page_size, orientation, and typography controls
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'header_bg');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN header_bg VARCHAR(20) DEFAULT NULL AFTER accent_color", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'table_header_bg');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN table_header_bg VARCHAR(20) DEFAULT NULL AFTER header_bg", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'highlight_color');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN highlight_color VARCHAR(20) DEFAULT NULL AFTER table_header_bg", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'footer_bg');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN footer_bg VARCHAR(20) DEFAULT NULL AFTER highlight_color", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'text_color');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN text_color VARCHAR(20) DEFAULT '#0f172a' AFTER footer_bg", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'border_color');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN border_color VARCHAR(20) DEFAULT '#cbd5e1' AFTER text_color", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'page_size');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN page_size ENUM('A4','Letter') NOT NULL DEFAULT 'A4' AFTER border_color", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'orientation');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN orientation ENUM('portrait','landscape') NOT NULL DEFAULT 'portrait' AFTER page_size", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'font_family');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN font_family VARCHAR(60) NOT NULL DEFAULT 'Helvetica' AFTER orientation", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'font_size');
SET @sql = IF(@col = 0, "ALTER TABLE invoice_templates ADD COLUMN font_size INT(11) NOT NULL DEFAULT 9 AFTER font_family", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 4. Track generated documents & email delivery metadata
CREATE TABLE IF NOT EXISTS generated_document_logs (
  doc_log_id INT(11) NOT NULL AUTO_INCREMENT,
  document_category ENUM('site_survey','invoice','demand','receipt') NOT NULL,
  reference_id INT(11) NOT NULL,
  template_id INT(11) DEFAULT NULL,
  design_style VARCHAR(60) DEFAULT NULL,
  color_theme VARCHAR(50) DEFAULT NULL,
  recipient_email VARCHAR(255) DEFAULT NULL,
  cc_emails TEXT DEFAULT NULL,
  email_status ENUM('generated','sent','failed') NOT NULL DEFAULT 'generated',
  generated_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (doc_log_id),
  KEY idx_gdl_cat_ref (document_category, reference_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Seed 8 Ready-Made Site Survey Templates
INSERT IGNORE INTO site_survey_templates (
  template_code, template_name, description, design_style, color_theme,
  primary_color, secondary_color, accent_color, header_bg, table_header_bg, highlight_color, footer_bg, text_color, border_color,
  page_size, orientation, font_family, font_size, header_config, footer_config, sections_config, is_default, is_active
) VALUES
('SST-CORP-01', 'Professional Corporate Survey', 'Structured corporate banner header with 2-column project/client grid and formal sign-off block.', 'corporate', 'blue_white', '#1e3a8a', '#3b82f6', '#eff6ff', '#1e3a8a', '#1e3a8a', '#eff6ff', '#f8fafc', '#0f172a', '#cbd5e1', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"left","report_title":"SITE INSPECTION & SURVEY REPORT"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 1, 1),
('SST-MIN-02', 'Modern Minimal Survey', 'Clean editorial whitespace layout with thin accent rules and modern typography.', 'minimal', 'grey_blue', '#334155', '#2563eb', '#f1f5f9', '#ffffff', '#334155', '#f8fafc', '#ffffff', '#1e293b', '#e2e8f0', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"right","report_title":"SITE SURVEY SUMMARY"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1),
('SST-CONST-03', 'Construction Site Survey', 'Field-ready boxed grid layout emphasizing site conditions, measurements, labour & material needs.', 'construction', 'orange_white', '#c2410c', '#ea580c', '#fff7ed', '#c2410c', '#9a3412', '#ffedd5', '#fff7ed', '#1c1917', '#fdba74', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"left","report_title":"CONSTRUCTION FIELD SURVEY"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1),
('SST-ENG-04', 'Engineering Inspection Survey', 'Precision technical inspection sheet with specification tables and QA verification stamps.', 'engineering', 'navy_gold', '#0f172a', '#b45309', '#fef3c7', '#0f172a', '#1e293b', '#fef3c7', '#f8fafc', '#0f172a', '#94a3b8', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"left","report_title":"ENGINEERING QA INSPECTION REPORT"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1),
('SST-DET-05', 'Detailed Project Survey', 'Comprehensive multi-section dossier covering scope, challenges, recommendations, and resource breakdown.', 'detailed', 'green_white', '#065f46', '#10b981', '#ecfdf5', '#065f46', '#047857', '#d1fae5', '#f0fdf4', '#064e3b', '#a7f3d0', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"left","report_title":"DETAILED PROJECT SITE SURVEY"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1),
('SST-IMG-06', 'Image-Based Site Survey', 'Photo-first visual layout showcasing large high-clarity site photographs with concise captions.', 'image_based', 'purple_white', '#6d28d9', '#8b5cf6', '#f5f3ff', '#6d28d9', '#5b21b6', '#ede9fe', '#faf5ff', '#1e1b4b', '#ddd6fe', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"center","report_title":"PHOTOGRAPHIC SITE SURVEY REPORT"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":false,"photos":true,"approvals":true}', 0, 1),
('SST-TECH-07', 'Technical Assessment Survey', 'Structured assessment matrix for site conditions, challenges, recommendations, and duration.', 'technical', 'red_white', '#991b1b', '#dc2626', '#fef2f2', '#991b1b', '#7f1d1d', '#fee2e2', '#fef2f2', '#1f2937', '#fca5a5', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"left","report_title":"TECHNICAL SITE ASSESSMENT"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1),
('SST-PREM-08', 'Premium Business Survey', 'Executive dark-gold luxury cover & summary layout for client-facing handover reports.', 'premium', 'black_gold', '#18181b', '#ca8a04', '#fefce8', '#18181b', '#27272a', '#fef9c3', '#18181b', '#18181b', '#d4af37', 'A4', 'portrait', 'Helvetica', 9, '{"show_header":true,"show_logo":true,"logo_position":"center","report_title":"EXECUTIVE SITE SURVEY DOSSIER"}', '{"show_footer":true,"show_page_numbers":true,"show_signatures":true}', '{"company":true,"customer":true,"project":true,"survey":true,"technical":true,"photos":true,"approvals":true}', 0, 1);

-- 6. Seed 8 Ready-Made Invoice Designs (preserving all existing invoice_templates)
INSERT INTO invoice_templates (
  template_name, country_id, module_type, document_type, invoice_type,
  design_style, color_theme, primary_color, secondary_color, accent_color,
  header_bg, table_header_bg, highlight_color, footer_bg, text_color, border_color,
  page_size, orientation, font_family, font_size,
  invoice_prefix, numbering_format, is_default, is_active
)
SELECT * FROM (
  SELECT 'Classic Corporate Invoice' AS template_name, 1 AS country_id, 'all' AS module_type, 'invoice' AS document_type, 'tax_invoice' AS invoice_type,
         'classic_corporate' AS design_style, 'blue_white' AS color_theme, '#1e3a8a' AS primary_color, '#3b82f6' AS secondary_color, '#eff6ff' AS accent_color,
         '#1e3a8a' AS header_bg, '#1e3a8a' AS table_header_bg, '#eff6ff' AS highlight_color, '#f8fafc' AS footer_bg, '#0f172a' AS text_color, '#cbd5e1' AS border_color,
         'A4' AS page_size, 'portrait' AS orientation, 'Helvetica' AS font_family, 9 AS font_size,
         'INV' AS invoice_prefix, '{PREFIX}-{YYYY}-{SEQ}' AS numbering_format, 0 AS is_default, 1 AS is_active
  UNION ALL
  SELECT 'Modern Professional Invoice', 1, 'all', 'invoice', 'tax_invoice',
         'modern_professional', 'purple_white', '#6d28d9', '#8b5cf6', '#f5f3ff',
         '#6d28d9', '#5b21b6', '#ede9fe', '#faf5ff', '#0f172a', '#ddd6fe',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Minimal Clean Invoice', 1, 'all', 'invoice', 'commercial_invoice',
         'minimal_clean', 'grey_blue', '#334155', '#2563eb', '#f8fafc',
         '#ffffff', '#334155', '#f1f5f9', '#ffffff', '#1e293b', '#e2e8f0',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Premium Business Invoice', 1, 'all', 'invoice', 'tax_invoice',
         'premium_business', 'black_gold', '#18181b', '#ca8a04', '#fefce8',
         '#18181b', '#27272a', '#fef9c3', '#18181b', '#18181b', '#d4af37',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Construction Invoice', 1, 'discipline', 'invoice', 'tax_invoice',
         'construction', 'orange_white', '#c2410c', '#ea580c', '#fff7ed',
         '#c2410c', '#9a3412', '#ffedd5', '#fff7ed', '#1c1917', '#fdba74',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Tax Invoice (GST)', 1, 'all', 'invoice', 'tax_invoice',
         'tax_gst', 'green_white', '#065f46', '#10b981', '#ecfdf5',
         '#065f46', '#047857', '#d1fae5', '#f0fdf4', '#064e3b', '#a7f3d0',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Detailed Service Invoice', 1, 'labour', 'invoice', 'tax_invoice',
         'detailed_service', 'navy_gold', '#0f172a', '#b45309', '#fef3c7',
         '#0f172a', '#1e293b', '#fef3c7', '#f8fafc', '#0f172a', '#94a3b8',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
  UNION ALL
  SELECT 'Elegant Colored Invoice', 1, 'all', 'invoice', 'commercial_invoice',
         'elegant_colored', 'red_white', '#991b1b', '#dc2626', '#fef2f2',
         '#991b1b', '#7f1d1d', '#fee2e2', '#fef2f2', '#1f2937', '#fca5a5',
         'A4', 'portrait', 'Helvetica', 9, 'INV', '{PREFIX}-{YYYY}-{SEQ}', 0, 1
) AS seed_tbl
WHERE NOT EXISTS (
  SELECT 1 FROM invoice_templates it WHERE it.design_style = seed_tbl.design_style AND it.template_name = seed_tbl.template_name
);

