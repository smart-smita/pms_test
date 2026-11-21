-- =====================================================================
-- Migration 120: Quotation Format Templates & Discipline Item Templates
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `quotation_format_templates` table (Quotation Format Template Master)
CREATE TABLE IF NOT EXISTS `quotation_format_templates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `template_name` VARCHAR(150) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `layout_type` VARCHAR(50) NOT NULL DEFAULT 'standard',
  `show_company_profile` TINYINT(1) NOT NULL DEFAULT 1,
  `show_customer_details` TINYINT(1) NOT NULL DEFAULT 1,
  `show_project_details` TINYINT(1) NOT NULL DEFAULT 1,
  `show_discipline_summary` TINYINT(1) NOT NULL DEFAULT 1,
  `show_itemized_breakdown` TINYINT(1) NOT NULL DEFAULT 1,
  `show_terms_conditions` TINYINT(1) NOT NULL DEFAULT 1,
  `show_payment_slabs` TINYINT(1) NOT NULL DEFAULT 1,
  `show_signatures` TINYINT(1) NOT NULL DEFAULT 1,
  `header_text` TEXT DEFAULT NULL,
  `footer_text` TEXT DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Create `customer_quotation_formats` (Customer to Format Template Mapping)
CREATE TABLE IF NOT EXISTS `customer_quotation_formats` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `customer_id` INT NOT NULL,
  `format_template_id` INT NOT NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY `uniq_cust_format` (`customer_id`, `format_template_id`),
  KEY `idx_cust` (`customer_id`),
  KEY `idx_fmt` (`format_template_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Create `discipline_item_templates` (Discipline Item Template Master)
CREATE TABLE IF NOT EXISTS `discipline_item_templates` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `template_name` VARCHAR(150) NOT NULL,
  `customer_id` INT DEFAULT NULL,
  `description` TEXT DEFAULT NULL,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `idx_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Create `discipline_template_line_items` (Items under Discipline Item Templates)
CREATE TABLE IF NOT EXISTS `discipline_template_line_items` (
  `id` INT AUTO_INCREMENT PRIMARY KEY,
  `template_id` INT NOT NULL,
  `discipline_id` INT DEFAULT NULL,
  `discipline_name` VARCHAR(150) NOT NULL,
  `item_name` VARCHAR(150) NOT NULL,
  `description` TEXT DEFAULT NULL,
  `unit` VARCHAR(50) NOT NULL DEFAULT 'Nos',
  `default_rate` DECIMAL(15,4) NOT NULL DEFAULT 0.0000,
  `default_quantity` DECIMAL(15,2) NOT NULL DEFAULT 1.00,
  `sort_order` INT NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY `idx_template` (`template_id`),
  KEY `idx_discipline` (`discipline_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Extend `quotations` table with format_template_id and discipline_item_template_id
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'format_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN format_template_id INT DEFAULT NULL AFTER template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotations' AND COLUMN_NAME = 'discipline_item_template_id');
SET @sql = IF(@col = 0, "ALTER TABLE quotations ADD COLUMN discipline_item_template_id INT DEFAULT NULL AFTER format_template_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Seed Default Quotation Format Templates
INSERT INTO quotation_format_templates (template_name, description, layout_type, show_company_profile, show_discipline_summary, show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures)
SELECT 'Modern Executive Format', 'Executive summary with company branding, discipline totals, itemized schedules and payment milestones', 'modern_executive', 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM quotation_format_templates WHERE template_name = 'Modern Executive Format');

INSERT INTO quotation_format_templates (template_name, description, layout_type, show_company_profile, show_discipline_summary, show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures)
SELECT 'Detailed Commercial Format', 'Detailed engineering breakdown with measurement units, component tax itemization and terms', 'classic_detailed', 1, 1, 1, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM quotation_format_templates WHERE template_name = 'Detailed Commercial Format');

INSERT INTO quotation_format_templates (template_name, description, layout_type, show_company_profile, show_discipline_summary, show_itemized_breakdown, show_terms_conditions, show_payment_slabs, show_signatures)
SELECT 'Compact Contractor Format', 'Concise single-page format for rapid client sign-off', 'compact_commercial', 1, 1, 0, 1, 1, 1
WHERE NOT EXISTS (SELECT 1 FROM quotation_format_templates WHERE template_name = 'Compact Contractor Format');

-- 7. Seed Reusable Discipline Item Templates
INSERT INTO discipline_item_templates (template_name, description, is_active)
SELECT 'Interior Fit-Out Catalog', 'Commercial & Residential fit-out scopes with standard rates', 1
WHERE NOT EXISTS (SELECT 1 FROM discipline_item_templates WHERE template_name = 'Interior Fit-Out Catalog');

SET @dit_id = (SELECT id FROM discipline_item_templates WHERE template_name = 'Interior Fit-Out Catalog' LIMIT 1);

INSERT INTO discipline_template_line_items (template_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order)
SELECT @dit_id, 'Flooring', 'Floor Tiles', 'Vitrified 600x600 tile installation with adhesive', 'Sq. Ft.', 50.0000, 100.00, 1
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_line_items WHERE template_id = @dit_id AND item_name = 'Floor Tiles');

INSERT INTO discipline_template_line_items (template_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order)
SELECT @dit_id, 'Flooring', 'Floor Preparation', 'Subfloor leveling & screed preparation', 'Sq. Ft.', 20.0000, 100.00, 2
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_line_items WHERE template_id = @dit_id AND item_name = 'Floor Preparation');

INSERT INTO discipline_template_line_items (template_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order)
SELECT @dit_id, 'Plumbing', 'Water Pipeline', 'CPVC hot and cold internal supply lines', 'Running Ft.', 100.0000, 50.00, 3
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_line_items WHERE template_id = @dit_id AND item_name = 'Water Pipeline');

INSERT INTO discipline_template_line_items (template_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order)
SELECT @dit_id, 'Painting', 'Wall Painting', '2 coats acrylic emulsion over 1 coat primer', 'Sq. Ft.', 30.0000, 200.00, 4
WHERE NOT EXISTS (SELECT 1 FROM discipline_template_line_items WHERE template_id = @dit_id AND item_name = 'Wall Painting');

