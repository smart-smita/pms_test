-- Migration 158: Dynamic Labour Category, Skill, Rate Masters & Contractor/Template Extensions
-- Forward-only, idempotent migration reusing existing labours & labour_discipline_templates tables.

-- 1. Labour Category Master
CREATE TABLE IF NOT EXISTS labour_categories (
  category_id INT AUTO_INCREMENT PRIMARY KEY,
  category_code VARCHAR(50) NULL,
  category_name VARCHAR(120) NOT NULL,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_labour_cat_name (category_name)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Labour Skill Master
CREATE TABLE IF NOT EXISTS labour_skills (
  skill_id INT AUTO_INCREMENT PRIMARY KEY,
  skill_code VARCHAR(50) NULL,
  skill_name VARCHAR(120) NOT NULL,
  category_id INT NULL,
  description TEXT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_labour_skill_name (skill_name),
  KEY idx_labour_skill_cat (category_id),
  CONSTRAINT fk_labour_skill_cat FOREIGN KEY (category_id) REFERENCES labour_categories(category_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Labour Rate Master
CREATE TABLE IF NOT EXISTS labour_rates (
  rate_id INT AUTO_INCREMENT PRIMARY KEY,
  country_id INT NULL,
  currency_id INT NULL,
  category_id INT NULL,
  skill_id INT NULL,
  unit_id INT NULL,
  unit_name VARCHAR(40) NULL DEFAULT 'Hours',
  standard_rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  overtime_rate DECIMAL(15,2) NOT NULL DEFAULT 0.00,
  effective_date DATE NULL,
  tax_applicable TINYINT(1) NOT NULL DEFAULT 0,
  tax_id INT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_lr_country_currency (country_id, currency_id),
  KEY idx_lr_cat_skill (category_id, skill_id),
  CONSTRAINT fk_lr_cat FOREIGN KEY (category_id) REFERENCES labour_categories(category_id) ON DELETE SET NULL,
  CONSTRAINT fk_lr_skill FOREIGN KEY (skill_id) REFERENCES labour_skills(skill_id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Extend labours table with dynamic category, skill, unit, rate & contractor fields
ALTER TABLE labours ADD COLUMN IF NOT EXISTS labour_category_id INT NULL AFTER labour_type;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS labour_skill_id INT NULL AFTER labour_category_id;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS unit_id INT NULL AFTER labour_skill_id;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS standard_rate DECIMAL(15,2) NOT NULL DEFAULT 0.00 AFTER unit_id;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS payment_type ENUM('fixed','daily','hourly','unit','contract') NOT NULL DEFAULT 'hourly' AFTER standard_rate;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS company_name VARCHAR(150) NULL AFTER payment_type;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS contractor_type VARCHAR(100) NULL AFTER company_name;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS tax_reg_number VARCHAR(100) NULL AFTER contractor_type;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS payment_terms VARCHAR(255) NULL AFTER tax_reg_number;
ALTER TABLE labours ADD COLUMN IF NOT EXISTS currency_id INT NULL AFTER country_id;

ALTER TABLE labours ADD INDEX IF NOT EXISTS idx_labours_cat (labour_category_id);
ALTER TABLE labours ADD INDEX IF NOT EXISTS idx_labours_skill (labour_skill_id);

-- 5. Extend labour_discipline_template_items with category, skill & pricing_method
ALTER TABLE labour_discipline_template_items ADD COLUMN IF NOT EXISTS labour_category_id INT NULL AFTER labour_type;
ALTER TABLE labour_discipline_template_items ADD COLUMN IF NOT EXISTS labour_skill_id INT NULL AFTER labour_category_id;
ALTER TABLE labour_discipline_template_items ADD COLUMN IF NOT EXISTS pricing_method ENUM('fixed','quantity_rate','daily','hourly','unit','contract') NOT NULL DEFAULT 'quantity_rate' AFTER contract_type;

-- 6. Seed baseline configurable categories & skills if empty
INSERT IGNORE INTO labour_categories (category_code, category_name, description) VALUES
  ('CAT-SKL', 'Skilled Labour', 'Certified or trade-experienced workforce'),
  ('CAT-SSK', 'Semi-Skilled Labour', 'Assistant and support trade workforce'),
  ('CAT-USK', 'Unskilled Labour', 'General helper and manual workforce'),
  ('CAT-SUP', 'Supervisor', 'Site or team supervisory personnel'),
  ('CAT-TEC', 'Technician', 'Technical installation and maintenance specialist'),
  ('CAT-SPC', 'Specialist Labour', 'Specialized project execution expert');

INSERT IGNORE INTO labour_skills (skill_code, skill_name, category_id, description)
SELECT 'SKL-GEN', 'General Technician', category_id, 'General project execution skill'
FROM labour_categories WHERE category_name = 'Skilled Labour' LIMIT 1;

