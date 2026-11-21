-- =====================================================================
-- Migration 116: Allow NULL for invoice_id in customer_receipt_vouchers
-- Forward-only, idempotent migration
-- =====================================================================

ALTER TABLE `customer_receipt_vouchers` MODIFY COLUMN `invoice_id` INT DEFAULT NULL;

