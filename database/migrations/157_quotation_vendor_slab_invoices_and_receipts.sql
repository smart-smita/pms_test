-- Migration 157: Quotation-Wise Vendor Slab Invoices & Payment Receipts (Tab 1 Vendor Execution Side)
-- Reuses existing vendor_invoices, vendor_payments, and payment_slabs tables without duplicating tables.

-- 1. Extend vendor_invoices for Quotation-Slab Vendor Invoicing (po_id & wbs_id nullable for service/discipline/labour slabs)
ALTER TABLE vendor_invoices MODIFY COLUMN po_id INT NULL DEFAULT NULL;
ALTER TABLE vendor_invoices MODIFY COLUMN wbs_id INT NULL DEFAULT NULL;

ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS quotation_id INT NULL AFTER project_id;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS slab_id INT NULL AFTER quotation_id;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS vendor_id INT NULL AFTER slab_id;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS due_date DATE NULL AFTER invoice_date;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS currency VARCHAR(16) NULL DEFAULT 'AED' AFTER vendor_name;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS subtotal_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER invoice_amount;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS taxable_amount DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER subtotal_amount;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS tax_percentage DECIMAL(7,3) NOT NULL DEFAULT 0.000 AFTER taxable_amount;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS other_charges DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER tax_amount;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS notes TEXT NULL AFTER payment_status;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS terms_conditions TEXT NULL AFTER notes;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS tax_snapshot JSON NULL AFTER terms_conditions;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS created_by INT NULL AFTER tax_snapshot;
ALTER TABLE vendor_invoices ADD COLUMN IF NOT EXISTS is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER created_by;

ALTER TABLE vendor_invoices ADD INDEX IF NOT EXISTS idx_vi_quotation_slab (quotation_id, slab_id);
ALTER TABLE vendor_invoices ADD INDEX IF NOT EXISTS idx_vi_vendor (vendor_id);

-- 2. Extend vendor_payments for Receipt Vouchers & Quotation/Slab Traceability
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS receipt_number VARCHAR(60) NULL AFTER vendor_invoice_id;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS quotation_id INT NULL AFTER receipt_number;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS slab_id INT NULL AFTER quotation_id;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS vendor_id INT NULL AFTER slab_id;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS attachment_url VARCHAR(500) NULL AFTER remarks;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS created_by INT NULL AFTER attachment_url;
ALTER TABLE vendor_payments ADD COLUMN IF NOT EXISTS is_cancelled TINYINT(1) NOT NULL DEFAULT 0 AFTER created_by;

ALTER TABLE vendor_payments ADD UNIQUE INDEX IF NOT EXISTS uq_vp_receipt_number (receipt_number);
ALTER TABLE vendor_payments ADD INDEX IF NOT EXISTS idx_vp_quotation_slab (quotation_id, slab_id);

