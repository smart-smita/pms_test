-- Migration 164: Add module_context to quotation_format_templates & seed default Labour Quotation Format Template
-- Forward-only, idempotent migration (Rules: AGENTS.md #9)

SET @dbname = DATABASE();

-- 1. Add module_context column if not exists
SET @exist := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'module_context'
);
SET @sql := IF(
  @exist = 0,
  "ALTER TABLE quotation_format_templates ADD COLUMN module_context ENUM('discipline', 'labour', 'materials') NOT NULL DEFAULT 'discipline' AFTER layout_type",
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Add index on module_context if not exists
SET @idx_exist := (
  SELECT COUNT(*) FROM information_schema.STATISTICS
  WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND INDEX_NAME = 'idx_qft_module_context'
);
SET @sql_idx := IF(
  @idx_exist = 0,
  'ALTER TABLE quotation_format_templates ADD INDEX idx_qft_module_context (module_context, is_active)',
  'SELECT 1'
);
PREPARE stmt_idx FROM @sql_idx;
EXECUTE stmt_idx;
DEALLOCATE PREPARE stmt_idx;

-- 3. Backfill any existing labour_only templates
UPDATE quotation_format_templates
SET module_context = 'labour'
WHERE costing_mode = 'labour_only' AND module_context = 'discipline';

-- 4. Seed default Labour Quotation Format Template if none exists for module_context = 'labour'
INSERT INTO quotation_format_templates (
  template_name,
  description,
  layout_type,
  module_context,
  costing_mode,
  print_layout_type,
  show_header,
  show_footer,
  reserve_header_space,
  reserve_footer_space,
  header_space_mm,
  footer_space_mm,
  left_margin_mm,
  right_margin_mm,
  show_company_profile,
  show_customer_details,
  show_project_details,
  show_discipline_summary,
  show_labour_costing,
  show_materials_costing,
  show_itemized_breakdown,
  show_terms_conditions,
  show_payment_slabs,
  show_signatures,
  header_text,
  footer_text,
  payment_cycle_config,
  default_terms,
  is_active
)
SELECT
  'Standard Labour & Contractor Quotation Format',
  'Default labour quotation template supporting hourly/temporary, daily, contractor, and project-basis workforce costing with company header, footer, logo, and payment slabs.',
  'standard',
  'labour',
  'labour_only',
  'with_header_footer',
  1, 1, 1, 1,
  45.00, 30.00, 15.00, 15.00,
  1, 1, 1, 1, 1, 0, 1, 1, 1, 1,
  'LABOUR & WORKFORCE QUOTATION',
  'Thank you for choosing our workforce & contracting services.',
  '[{"id":"ps_1","slab_name":"Mobilization Advance","percentage":20,"description":"Upon quotation approval & crew mobilization"},{"id":"ps_2","slab_name":"Progress Billing Milestone","percentage":50,"description":"Bi-weekly / milestone certified hours & progress"},{"id":"ps_3","slab_name":"Final Completion & Settlement","percentage":30,"description":"Upon completion sign-off and final timesheet reconciliation"}]',
  '[{"title":"Workforce & Hours","description":"Standard working hours are 8 hours/day. Overtime and temporary extensions are billed at agreed hourly/daily rates."},{"title":"Payment Terms","description":"Invoices must be settled within 15 days of certified timesheet/milestone submission."},{"title":"Safety & Compliance","description":"All deployed direct labour and contractor crews adhere to site safety regulations."}]',
  1
FROM DUAL
WHERE NOT EXISTS (
  SELECT 1 FROM quotation_format_templates WHERE module_context = 'labour' AND is_active = 1
);

