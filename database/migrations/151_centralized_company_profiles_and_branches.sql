-- Migration 151: Centralized Company Profile, Locations/Branches, Bank Accounts & Document Snapshots
-- Forward-only, idempotent

CREATE TABLE IF NOT EXISTS `company_profiles` (
  `profile_id` INT NOT NULL AUTO_INCREMENT,
  `company_name` VARCHAR(255) NOT NULL,
  `legal_name` VARCHAR(255) NULL,
  `display_name` VARCHAR(255) NULL,
  `short_name` VARCHAR(80) NULL,
  `registration_number` VARCHAR(120) NULL,
  `company_type` VARCHAR(100) NULL,
  `business_description` TEXT NULL,
  `website_url` VARCHAR(255) NULL,
  `established_date` DATE NULL,
  `primary_email` VARCHAR(180) NULL,
  `secondary_email` VARCHAR(180) NULL,
  `phone` VARCHAR(60) NULL,
  `alternate_phone` VARCHAR(60) NULL,
  `whatsapp_number` VARCHAR(60) NULL,
  `fax_number` VARCHAR(60) NULL,
  `support_email` VARCHAR(180) NULL,
  `contact_person` VARCHAR(150) NULL,
  `contact_designation` VARCHAR(150) NULL,
  `country` VARCHAR(120) NULL DEFAULT 'India',
  `country_code` VARCHAR(10) NULL DEFAULT 'IN',
  `state` VARCHAR(120) NULL,
  `state_code` VARCHAR(20) NULL,
  `city` VARCHAR(120) NULL,
  `area` VARCHAR(150) NULL,
  `street_address` VARCHAR(255) NULL,
  `building_name` VARCHAR(255) NULL,
  `postal_code` VARCHAR(30) NULL,
  `tax_details` JSON NULL,
  `branding_settings` JSON NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 1,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_by` INT NULL,
  `updated_by` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_locations` (
  `location_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `location_name` VARCHAR(200) NOT NULL,
  `location_code` VARCHAR(60) NOT NULL,
  `email` VARCHAR(180) NULL,
  `phone` VARCHAR(60) NULL,
  `contact_person` VARCHAR(150) NULL,
  `address` TEXT NULL,
  `country` VARCHAR(120) NULL,
  `country_code` VARCHAR(10) NULL,
  `state` VARCHAR(120) NULL,
  `city` VARCHAR(120) NULL,
  `postal_code` VARCHAR(30) NULL,
  `tax_details` JSON NULL,
  `bank_details` JSON NULL,
  `branding_overrides` JSON NULL,
  `currency_code` VARCHAR(10) NULL DEFAULT 'INR',
  `timezone` VARCHAR(80) NULL DEFAULT 'Asia/Kolkata',
  `assigned_user_ids` JSON NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_by` INT NULL,
  `updated_by` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`location_id`),
  INDEX `idx_company_locations_company` (`company_id`),
  CONSTRAINT `fk_company_locations_company` FOREIGN KEY (`company_id`) REFERENCES `company_profiles`(`profile_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `company_bank_accounts` (
  `bank_account_id` INT NOT NULL AUTO_INCREMENT,
  `company_id` INT NOT NULL,
  `location_id` INT NULL,
  `bank_name` VARCHAR(200) NOT NULL,
  `account_holder` VARCHAR(200) NOT NULL,
  `account_number` VARCHAR(100) NOT NULL,
  `ifsc_code` VARCHAR(40) NULL,
  `swift_code` VARCHAR(40) NULL,
  `iban` VARCHAR(80) NULL,
  `branch_name` VARCHAR(180) NULL,
  `bank_address` TEXT NULL,
  `payment_instructions` TEXT NULL,
  `is_default` TINYINT(1) NOT NULL DEFAULT 0,
  `status` ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  `created_by` INT NULL,
  `updated_by` INT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`bank_account_id`),
  INDEX `idx_company_bank_company` (`company_id`),
  INDEX `idx_company_bank_location` (`location_id`),
  CONSTRAINT `fk_company_bank_company` FOREIGN KEY (`company_id`) REFERENCES `company_profiles`(`profile_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `document_company_snapshots` (
  `snapshot_id` INT NOT NULL AUTO_INCREMENT,
  `document_type` VARCHAR(50) NOT NULL,
  `document_id` INT NOT NULL,
  `company_profile_snapshot` JSON NOT NULL,
  `location_snapshot` JSON NULL,
  `bank_snapshot` JSON NULL,
  `branding_snapshot` JSON NULL,
  `template_snapshot` JSON NULL,
  `pdf_reference` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`snapshot_id`),
  UNIQUE KEY `uq_doc_company_snapshot` (`document_type`, `document_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add company_location_id to projects if not exists
SET @col_exists = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'projects' AND COLUMN_NAME = 'company_location_id'
);
SET @sql = IF(@col_exists = 0,
  'ALTER TABLE `projects` ADD COLUMN `company_location_id` INT NULL AFTER `project_type_id`, ADD INDEX `idx_projects_company_location` (`company_location_id`)',
  'SELECT 1'
);
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- Seed initial company_profiles from system_settings if empty
INSERT INTO `company_profiles` (
  `company_name`, `legal_name`, `display_name`, `primary_email`, `phone`,
  `country`, `country_code`, `state`, `city`, `street_address`, `postal_code`,
  `tax_details`, `branding_settings`, `is_default`, `status`
)
SELECT
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'company_name' LIMIT 1), 'PMS Construction & Engineering'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'legal_name' LIMIT 1), 'PMS Construction Private Limited'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'company_name' LIMIT 1), 'PMS Construction & Engineering'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'email' LIMIT 1), 'corporate@pms-erp.com'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'phone' LIMIT 1), '+91 22 2876 5432'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'country' LIMIT 1), 'India'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'company_country_code' LIMIT 1), 'IN'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'state' LIMIT 1), 'Maharashtra'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'city' LIMIT 1), 'Mumbai'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'address' LIMIT 1), 'Business District'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'pincode' LIMIT 1), '400051'),
  JSON_OBJECT(
    'gstin', COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'gst_number' LIMIT 1), ''),
    'pan', COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'pan_number' LIMIT 1), ''),
    'cin', COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'cin_number' LIMIT 1), '')
  ),
  JSON_OBJECT(
    'primary_color', '#1e3a8a',
    'secondary_color', '#3b82f6',
    'accent_color', '#eff6ff',
    'header_color', '#1e3a8a',
    'footer_color', '#f8fafc',
    'default_font', 'Helvetica'
  ),
  1,
  'active'
FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `company_profiles` LIMIT 1);

-- Seed default Head Office location if empty
INSERT INTO `company_locations` (
  `company_id`, `location_name`, `location_code`, `email`, `phone`, `address`,
  `country`, `country_code`, `state`, `city`, `postal_code`, `currency_code`, `timezone`, `is_default`, `status`
)
SELECT
  cp.profile_id,
  CONCAT(COALESCE(cp.city, 'Head'), ' Head Office'),
  'HO-01',
  cp.primary_email,
  cp.phone,
  cp.street_address,
  cp.country,
  cp.country_code,
  cp.state,
  cp.city,
  cp.postal_code,
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'currency_code' LIMIT 1), 'INR'),
  COALESCE((SELECT setting_value FROM system_settings WHERE setting_key = 'timezone' LIMIT 1), 'Asia/Kolkata'),
  1,
  'active'
FROM `company_profiles` cp
WHERE cp.is_default = 1
  AND NOT EXISTS (SELECT 1 FROM `company_locations` LIMIT 1)
LIMIT 1;

-- Seed permissions for company_profile
INSERT IGNORE INTO `permissions` (`module`, `action`, `permission_code`) VALUES
  ('company_profile', 'view', 'company_profile_view'),
  ('company_profile', 'manage', 'company_profile_manage'),
  ('company_profile', 'manage_branches', 'company_profile_manage_branches'),
  ('company_profile', 'view_banking', 'company_profile_view_banking'),
  ('company_profile', 'manage_banking', 'company_profile_manage_banking');

INSERT IGNORE INTO `role_permissions` (`role_id`, `permission_id`)
SELECT r.role_id, p.id
FROM `roles` r
JOIN `permissions` p ON p.module = 'company_profile'
WHERE r.role_name IN ('Super Admin', 'Admin');
