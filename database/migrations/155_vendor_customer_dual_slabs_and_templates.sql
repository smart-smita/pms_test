-- Migration 155: Vendor-Side vs Customer-Side Dual Slabs, Party Role Link, Late-Joiner Catch-Up, Country Survey Templates

-- 1. customers: linked_vendor_id & party_role
ALTER TABLE customers ADD COLUMN IF NOT EXISTS linked_vendor_id INT NULL AFTER customer_id;
ALTER TABLE customers ADD COLUMN IF NOT EXISTS party_role ENUM('customer','builder','contractor','vendor_customer') NOT NULL DEFAULT 'customer' AFTER linked_vendor_id;

-- 2. payment_slabs: scope_type + vendor slab payout tracking
ALTER TABLE payment_slabs ADD COLUMN IF NOT EXISTS scope_type ENUM('vendor_quotation','customer_project') NOT NULL DEFAULT 'vendor_quotation' AFTER allocation_id;
UPDATE payment_slabs SET scope_type = 'customer_project' WHERE quotation_id IS NULL AND project_id IS NOT NULL;
ALTER TABLE payment_slabs ADD COLUMN IF NOT EXISTS vendor_paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER paid_amount;
ALTER TABLE payment_slabs ADD COLUMN IF NOT EXISTS vendor_paid_at DATETIME NULL AFTER vendor_paid_amount;
ALTER TABLE payment_slabs ADD COLUMN IF NOT EXISTS vendor_payment_ref VARCHAR(120) NULL AFTER vendor_paid_at;
ALTER TABLE payment_slabs ADD COLUMN IF NOT EXISTS vendor_payment_remarks TEXT NULL AFTER vendor_payment_ref;

-- 3. project_customers: late-joining customer catch-up tracking
ALTER TABLE project_customers ADD COLUMN IF NOT EXISTS catchup_mode ENUM('immediate_lump_sum','scheduled_installments') NOT NULL DEFAULT 'immediate_lump_sum' AFTER agreement_value;
ALTER TABLE project_customers ADD COLUMN IF NOT EXISTS completed_catchup_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER catchup_mode;
ALTER TABLE project_customers ADD COLUMN IF NOT EXISTS catchup_paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER completed_catchup_amount;

-- 4. site_survey_templates: country_id for country-wise filtering
ALTER TABLE site_survey_templates ADD COLUMN IF NOT EXISTS country_id INT NULL AFTER description;

-- 5. site_surveys & invoices: multi-template survey_template_ids JSON array
ALTER TABLE site_surveys ADD COLUMN IF NOT EXISTS survey_template_ids TEXT NULL AFTER template_id;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS survey_template_ids TEXT NULL AFTER survey_template_id;
