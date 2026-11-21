-- =====================================================================
-- Migration 115: Allow NULL for project_customer_id in customer_receipt_vouchers
-- Forward-only, idempotent migration
-- =====================================================================

ALTER TABLE `customer_receipt_vouchers` MODIFY COLUMN `project_customer_id` INT DEFAULT NULL;

