-- =====================================================================
-- Migration 110: Quotation Modules, Quotation Templates & Discipline Template Items
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `quotation_modules` table
CREATE TABLE IF NOT EXISTS `quotation_modules` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `quotation_id` INT NOT NULL,
  `module_type` ENUM('labour', 'materials', 'discipline') NOT NULL,
  `subtotal_amount` DECIMAL(15,2) DEFAULT 0.00,
  `discount_amount` DECIMAL(15,2) DEFAULT 0.00,
  `tax_amount` DECIMAL(15,2) DEFAULT 0.00,
  `total_amount` DECIMAL(15,2) DEFAULT 0.00,
  `status` ENUM('active', 'inactive') DEFAULT 'active',
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uq_quot_mod` (`quotation_id`, `module_type`),
  KEY `idx_quotation_id` (`quotation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create `quotation_templates` table
CREATE TABLE IF NOT EXISTS `quotation_templates` (
  `template_id` INT AUTO_INCREMENT PRIMARY KEY,
  `template_name` VARCHAR(150) NOT NULL,
  `customer_id` INT DEFAULT NULL,
  `layout_type` VARCHAR(50) DEFAULT 'standard',
  `company_profile_section` TINYINT(1) DEFAULT 1,
  `discipline_list_section` TINYINT(1) DEFAULT 1,
  `terms_conditions_section` TINYINT(1) DEFAULT 1,
  `header_text` TEXT DEFAULT NULL,
  `footer_text` TEXT DEFAULT NULL,
  `status` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_customer_id` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create `discipline_template_items` table
CREATE TABLE IF NOT EXISTS `discipline_template_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `template_id` INT NOT NULL,
  `discipline_id` INT DEFAULT NULL,
  `discipline_name` VARCHAR(150) NOT NULL,
  `item_name` VARCHAR(255) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `unit` VARCHAR(50) NOT NULL DEFAULT 'Nos',
  `default_rate` DECIMAL(15,4) DEFAULT 0.0000,
  `default_quantity` DECIMAL(12,2) DEFAULT 1.00,
  `sort_order` INT DEFAULT 1,
  `status` TINYINT(1) DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_template_id` (`template_id`),
  KEY `idx_discipline_id` (`discipline_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Extend `quotations` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'quotation_type');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN quotation_type ENUM('labour', 'materials', 'discipline', 'combined') DEFAULT 'discipline' AFTER quotation_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'template_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN template_id INT DEFAULT NULL AFTER quotation_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Extend `quotation_disciplines` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_disciplines' AND COLUMN_NAME = 'module_type');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_disciplines ADD COLUMN module_type ENUM('labour', 'materials', 'discipline') DEFAULT 'discipline' AFTER wbs_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_disciplines' AND COLUMN_NAME = 'unit_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_disciplines ADD COLUMN unit_id INT DEFAULT NULL AFTER unit", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_disciplines' AND COLUMN_NAME = 'tax_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_disciplines ADD COLUMN tax_id INT DEFAULT NULL AFTER amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Extend `quotation_wbs_items` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_items' AND COLUMN_NAME = 'module_type');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_items ADD COLUMN module_type ENUM('labour', 'materials', 'discipline') DEFAULT 'discipline' AFTER item_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_items' AND COLUMN_NAME = 'unit_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_items ADD COLUMN unit_id INT DEFAULT NULL AFTER unit", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_wbs_items' AND COLUMN_NAME = 'tax_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotation_wbs_items ADD COLUMN tax_id INT DEFAULT NULL AFTER tax_amount", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 7. Seed sample Quotation Templates & Items
INSERT IGNORE INTO `quotation_templates` (`template_id`, `template_name`, `customer_id`, `layout_type`, `header_text`, `footer_text`, `status`) VALUES
(1, 'Standard Civil & MEP Template', NULL, 'standard', 'Comprehensive Civil, Electrical and Mechanical Engineering Scope of Work', 'Thank you for choosing our engineering and contracting services.', 1),
(2, 'Corporate Commercial Template', NULL, 'commercial', 'Commercial Facility Fit-Out and Turnkey Contracting Proposal', 'Valid for 30 calendar days from quotation date.', 1);

INSERT IGNORE INTO `discipline_template_items` (`id`, `template_id`, `discipline_id`, `discipline_name`, `item_name`, `description`, `unit`, `default_rate`, `default_quantity`, `sort_order`, `status`) VALUES
(1, 1, 1, 'Civil Works', 'Site Excavation & Clearing', 'Machine excavation, grading and soil disposal', 'cu.m', 450.0000, 100.00, 1, 1),
(2, 1, 1, 'Civil Works', 'Reinforced Concrete Foundation', 'M25 grade ready mix concrete with curing', 'cu.m', 6200.0000, 50.00, 2, 1),
(3, 1, 2, 'Electrical Works', 'Internal Conduit & Wiring', 'FR PVC conduits with multi-strand copper wires', 'mtr', 85.0000, 500.00, 3, 1),
(4, 1, 2, 'Electrical Works', 'Main Distribution Board Installation', '3-phase 12-way vertical TPN distribution board', 'Nos', 14500.0000, 2.00, 4, 1),
(5, 2, 3, 'Plumbing & Drainage', 'UPVC Soil & Waste Piping', '110mm heavy duty UPVC soil stack pipes', 'mtr', 320.0000, 150.00, 1, 1);

-- 8. Backfill existing quotations into quotation_modules
INSERT IGNORE INTO `quotation_modules` (`quotation_id`, `module_type`, `subtotal_amount`, `discount_amount`, `tax_amount`, `total_amount`, `status`)
SELECT 
  quotation_id,
  'discipline' AS module_type,
  COALESCE(subtotal_amount, 0.00),
  COALESCE(discount_amount, 0.00),
  COALESCE(tax_amount, 0.00),
  COALESCE(total_amount, 0.00),
  'active'
FROM quotations;

-- 9. Add permissions for quotation templates
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('quotation_templates', 'view', 'quotation_templates_view'),
('quotation_templates', 'create', 'quotation_templates_create'),
('quotation_templates', 'update', 'quotation_templates_update'),
('quotation_templates', 'delete', 'quotation_templates_delete');

