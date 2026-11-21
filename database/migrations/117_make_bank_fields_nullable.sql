-- =====================================================================
-- Migration 117: Allow NULL for bank_name and instrument_reference in customer_receipt_vouchers
-- Forward-only, idempotent migration
-- =====================================================================

ALTER TABLE `customer_receipt_vouchers` MODIFY COLUMN `bank_name` VARCHAR(255) DEFAULT NULL;
ALTER TABLE `customer_receipt_vouchers` MODIFY COLUMN `instrument_reference` VARCHAR(255) DEFAULT NULL;

