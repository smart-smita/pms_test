-- =====================================================================
-- Migration 118: Add partially_paid to payment_slabs status enum
-- Forward-only, idempotent migration
-- =====================================================================

ALTER TABLE `payment_slabs` MODIFY COLUMN `status` ENUM('pending', 'ready_to_bill', 'billed', 'partially_paid', 'paid') DEFAULT 'pending';

