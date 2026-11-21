-- =====================================================================
-- Migration 111: Payment Terms & Slabs Engine
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `payment_terms` table
CREATE TABLE IF NOT EXISTS `payment_terms` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `term_name` VARCHAR(150) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `customer_id` INT DEFAULT NULL,
  `project_id` INT DEFAULT NULL,
  `type` ENUM('slab', 'monthly', 'yearly') NOT NULL DEFAULT 'slab',
  `status` ENUM('active', 'inactive') DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_customer` (`customer_id`),
  KEY `idx_project` (`project_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create `payment_slabs` table
CREATE TABLE IF NOT EXISTS `payment_slabs` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `term_id` INT DEFAULT NULL,
  `quotation_id` INT DEFAULT NULL,
  `project_id` INT DEFAULT NULL,
  `module_type` ENUM('all', 'labour', 'materials', 'discipline') DEFAULT 'all',
  `discipline_id` INT DEFAULT NULL,
  `slab_name` VARCHAR(150) NOT NULL,
  `percentage` DECIMAL(5,2) DEFAULT NULL,
  `fixed_amount` DECIMAL(15,2) DEFAULT NULL,
  `calculated_amount` DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  `due_date` DATE DEFAULT NULL,
  `milestone_name` VARCHAR(255) DEFAULT NULL,
  `invoice_rule` VARCHAR(50) DEFAULT 'milestone_completed',
  `sort_order` INT NOT NULL DEFAULT 1,
  `is_invoiced` TINYINT(1) DEFAULT 0,
  `invoiced_at` DATETIME DEFAULT NULL,
  `status` ENUM('pending', 'ready_to_bill', 'billed', 'paid') DEFAULT 'pending',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_quotation_slab` (`quotation_id`),
  KEY `idx_project_slab` (`project_id`),
  KEY `idx_term_slab` (`term_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Seed Standard Payment Terms (5-stage standard slab)
INSERT IGNORE INTO `payment_terms` (`id`, `term_name`, `description`, `type`, `status`) VALUES
(1, 'Standard 5-Stage Construction Milestone Slabs', 'Advance 10%, Plinth 25%, Structure 30%, Finishing 25%, Handover 10%', 'slab', 'active'),
(2, 'Standard Monthly Milestone Progress Billing', 'Monthly recurring progress claim invoices', 'monthly', 'active'),
(3, 'Turnkey Annual Multi-Period Term', 'Yearly milestone contract billing', 'yearly', 'active');

-- 4. Seed Standard 5 Slabs for Term 1
INSERT IGNORE INTO `payment_slabs` (`term_id`, `slab_name`, `percentage`, `milestone_name`, `sort_order`, `status`) VALUES
(1, 'Advance / Booking Amount', 10.00, 'Project Kick-off & Site Handover', 1, 'pending'),
(1, 'Plinth & Foundation Completion', 25.00, 'Substructure and Plinth Beams Cast', 2, 'pending'),
(1, 'Structural Shell Completion', 30.00, 'All Slabs and Roof Shell Finished', 3, 'pending'),
(1, 'Finishing & Services Stage', 25.00, 'Masonry, Plaster, MEP and Tiling Done', 4, 'pending'),
(1, 'Final Handover & Retention', 10.00, 'Snagging Cleared & Occupancy Certificate', 5, 'pending');

-- 5. Add permissions for payment terms and slabs
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('payment_terms', 'view', 'payment_terms_view'),
('payment_terms', 'create', 'payment_terms_create'),
('payment_terms', 'update', 'payment_terms_update'),
('payment_terms', 'delete', 'payment_terms_delete');

