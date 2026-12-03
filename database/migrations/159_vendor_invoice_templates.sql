-- Migration 159: Add Invoice Template & Site Survey Template support to vendor_invoices
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS invoice_template_id INT NULL AFTER terms_conditions;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS survey_template_id INT NULL AFTER invoice_template_id;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS template_snapshot JSON NULL AFTER survey_template_id;

