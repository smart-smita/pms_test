-- =====================================================================
-- Migration 107: Comprehensive International Country Configurations & Multi-Country Support
-- Forward-only, idempotent migration
-- =====================================================================

SET @dbname = DATABASE();

-- 1. Create `states` table for provinces, regions, and states
CREATE TABLE IF NOT EXISTS `states` (
  `state_id` int(11) NOT NULL AUTO_INCREMENT,
  `country_id` int(11) NOT NULL,
  `state_code` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL,
  `state_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL,
  `tin_code` varchar(10) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'GST State Code / Tax Code',
  `status` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`state_id`),
  KEY `country_id` (`country_id`),
  UNIQUE KEY `uq_country_state` (`country_id`, `state_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Extend `countries` table with international metadata columns
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'currency_code');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN currency_code VARCHAR(10) DEFAULT 'USD' AFTER phone_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'currency_symbol');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN currency_symbol VARCHAR(10) DEFAULT '$' AFTER currency_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'flag_emoji');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN flag_emoji VARCHAR(10) DEFAULT '🌐' AFTER currency_symbol", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'tax_id_label');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN tax_id_label VARCHAR(50) DEFAULT 'Tax ID / VAT' AFTER flag_emoji", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'tax_id_placeholder');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN tax_id_placeholder VARCHAR(100) DEFAULT 'Enter tax identifier' AFTER tax_id_label", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'business_reg_label');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN business_reg_label VARCHAR(50) DEFAULT 'Business Reg No' AFTER tax_id_placeholder", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'postal_code_label');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN postal_code_label VARCHAR(50) DEFAULT 'Postal Code' AFTER business_reg_label", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'postal_code_regex');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN postal_code_regex VARCHAR(100) DEFAULT NULL AFTER postal_code_label", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'phone_regex');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN phone_regex VARCHAR(100) DEFAULT NULL AFTER postal_code_regex", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'countries' AND COLUMN_NAME = 'address_format');
SET @sql = IF(@col = 0, "ALTER TABLE countries ADD COLUMN address_format VARCHAR(50) DEFAULT 'standard' AFTER phone_regex", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Update existing countries and insert top global countries if missing
INSERT INTO `countries` (`country_id`, `country_code`, `country_name`, `phone_code`, `currency_code`, `currency_symbol`, `flag_emoji`, `tax_id_label`, `tax_id_placeholder`, `business_reg_label`, `postal_code_label`, `postal_code_regex`, `address_format`, `status`)
VALUES
(1, 'IN', 'India', '+91', 'INR', '₹', '🇮🇳', 'GSTIN Number', '15-digit GSTIN (e.g. 27AAACH1234F1Z5)', 'PAN Number', 'PIN Code', '^[1-9][0-9]{5}$', 'india', 1),
(2, 'AE', 'United Arab Emirates', '+971', 'AED', 'AED', '🇦🇪', 'TRN (Tax Reg No)', '15-digit TRN (e.g. 100123456700003)', 'Trade License No', 'P.O. Box / Postal Code', '^[0-9]{4,6}$', 'uae', 1),
(3, 'SA', 'Saudi Arabia', '+966', 'SAR', 'SAR', '🇸🇦', 'VAT Account No', '15-digit VAT (e.g. 300123456700003)', 'CR Number', 'Postal Code', '^[0-9]{5}$', 'gulf', 1),
(4, 'QA', 'Qatar', '+974', 'QAR', 'QAR', '🇶🇦', 'Tax ID (TIN)', 'Tax Identification Number', 'CR Number', 'P.O. Box', NULL, 'gulf', 1),
(5, 'KW', 'Kuwait', '+965', 'KWD', 'KD', '🇰🇼', 'Tax Card No', 'Civil / Tax Identification No', 'Commercial License', 'Postal Code', '^[0-9]{5}$', 'gulf', 1),
(6, 'BH', 'Bahrain', '+973', 'BHD', 'BD', '🇧🇭', 'VAT Account No', '15-digit VAT Account', 'CR Number', 'Postal Code', '^[0-9]{3,4}$', 'gulf', 1),
(7, 'OM', 'Oman', '+968', 'OMR', 'OMR', '🇴🇲', 'VAT Identification No', 'VAT Identification Number', 'CR Number', 'Postal Code', '^[0-9]{3}$', 'gulf', 1),
(8, 'GB', 'United Kingdom', '+44', 'GBP', '£', '🇬🇧', 'VAT Registration No', 'e.g. GB123456789 or 9 digits', 'Company Reg No (CRN)', 'Postcode', '^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$', 'uk', 1),
(9, 'US', 'United States', '+1', 'USD', '$', '🇺🇸', 'EIN / Federal Tax ID', '9-digit EIN (e.g. 12-3456789)', 'State Business ID', 'ZIP Code', '^[0-9]{5}(-[0-9]{4})?$', 'usa', 1),
(10, 'SG', 'Singapore', '+65', 'SGD', 'S$', '🇸🇬', 'GST Reg No', 'e.g. M99999999X', 'UEN Number', 'Postal Code', '^[0-9]{6}$', 'standard', 1),
(11, 'AU', 'Australia', '+61', 'AUD', 'A$', '🇦🇺', 'ABN / ACN', '11-digit ABN or 9-digit ACN', 'Business Number', 'Postcode', '^[0-9]{4}$', 'standard', 1),
(12, 'NZ', 'New Zealand', '+64', 'NZD', 'NZ$', '🇳🇿', 'GST Number', '8 or 9 digit GST number', 'NZBN Number', 'Postcode', '^[0-9]{4}$', 'standard', 1),
(13, 'PK', 'Pakistan', '+92', 'PKR', 'Rs', '🇵🇰', 'NTN / STRN', 'National Tax Number', 'SECP Reg No', 'Postal Code', '^[0-9]{5}$', 'standard', 1),
(14, 'BD', 'Bangladesh', '+880', 'BDT', 'Tk', '🇧🇩', 'BIN / TIN', 'Business Identification Number', 'Trade License No', 'Postal Code', '^[0-9]{4}$', 'standard', 1),
(15, 'NP', 'Nepal', '+977', 'NPR', 'Rs', '🇳🇵', 'PAN / VAT No', '9-digit Permanent Account No', 'Company Reg No', 'Postal Code', '^[0-9]{5}$', 'standard', 1),
(16, 'LK', 'Sri Lanka', '+94', 'LKR', 'Rs', '🇱🇰', 'TIN / VAT No', 'Taxpayer Identification Number', 'BR Number', 'Postal Code', '^[0-9]{5}$', 'standard', 1),
(17, 'CA', 'Canada', '+1', 'CAD', 'C$', '🇨🇦', 'GST/HST Number', '9-digit BN + RT0001', 'Corporation Number', 'Postal Code', '^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$', 'canada', 1),
(18, 'DE', 'Germany', '+49', 'EUR', '€', '🇩🇪', 'USt-IdNr (VAT ID)', 'e.g. DE123456789', 'Handelsregister No', 'Postleitzahl', '^[0-9]{5}$', 'europe', 1),
(19, 'FR', 'France', '+33', 'EUR', '€', '🇫🇷', 'Numéro de TVA', 'e.g. FR12345678901', 'SIRET / SIREN No', 'Code Postal', '^[0-9]{5}$', 'europe', 1),
(20, 'JP', 'Japan', '+81', 'JPY', '¥', '🇯🇵', 'Corporate Number', '13-digit Corporate Number', 'Business Reg No', 'Postal Code', '^[0-9]{3}-?[0-9]{4}$', 'standard', 1)
ON DUPLICATE KEY UPDATE
  `country_code` = VALUES(`country_code`),
  `country_name` = VALUES(`country_name`),
  `phone_code` = VALUES(`phone_code`),
  `currency_code` = VALUES(`currency_code`),
  `currency_symbol` = VALUES(`currency_symbol`),
  `flag_emoji` = VALUES(`flag_emoji`),
  `tax_id_label` = VALUES(`tax_id_label`),
  `tax_id_placeholder` = VALUES(`tax_id_placeholder`),
  `business_reg_label` = VALUES(`business_reg_label`),
  `postal_code_label` = VALUES(`postal_code_label`),
  `postal_code_regex` = VALUES(`postal_code_regex`),
  `address_format` = VALUES(`address_format`),
  `status` = 1;

-- 4. Seed States for India (country_id = 1) with official GST TIN codes
INSERT INTO `states` (`country_id`, `state_code`, `state_name`, `tin_code`) VALUES
(1, 'JK', 'Jammu and Kashmir', '01'),
(1, 'HP', 'Himachal Pradesh', '02'),
(1, 'PB', 'Punjab', '03'),
(1, 'CH', 'Chandigarh', '04'),
(1, 'UK', 'Uttarakhand', '05'),
(1, 'HR', 'Haryana', '06'),
(1, 'DL', 'Delhi', '07'),
(1, 'RJ', 'Rajasthan', '08'),
(1, 'UP', 'Uttar Pradesh', '09'),
(1, 'BR', 'Bihar', '10'),
(1, 'SK', 'Sikkim', '11'),
(1, 'AR', 'Arunachal Pradesh', '12'),
(1, 'NL', 'Nagaland', '13'),
(1, 'MN', 'Manipur', '14'),
(1, 'MZ', 'Mizoram', '15'),
(1, 'TR', 'Tripura', '16'),
(1, 'ML', 'Meghalaya', '17'),
(1, 'AS', 'Assam', '18'),
(1, 'WB', 'West Bengal', '19'),
(1, 'JH', 'Jharkhand', '20'),
(1, 'OD', 'Odisha', '21'),
(1, 'CG', 'Chhattisgarh', '22'),
(1, 'MP', 'Madhya Pradesh', '23'),
(1, 'GJ', 'Gujarat', '24'),
(1, 'DH', 'Dadra & Nagar Haveli and Daman & Diu', '26'),
(1, 'MH', 'Maharashtra', '27'),
(1, 'AP', 'Andhra Pradesh', '37'),
(1, 'KA', 'Karnataka', '29'),
(1, 'GA', 'Goa', '30'),
(1, 'LD', 'Lakshadweep', '31'),
(1, 'KL', 'Kerala', '32'),
(1, 'TN', 'Tamil Nadu', '33'),
(1, 'PY', 'Puducherry', '34'),
(1, 'AN', 'Andaman and Nicobar Islands', '35'),
(1, 'TS', 'Telangana', '36'),
(1, 'LA', 'Ladakh', '38')
ON DUPLICATE KEY UPDATE `state_name` = VALUES(`state_name`), `tin_code` = VALUES(`tin_code`);

-- 5. Seed States for United States (country_id = 9)
INSERT INTO `states` (`country_id`, `state_code`, `state_name`, `tin_code`) VALUES
(9, 'AL', 'Alabama', 'AL'),
(9, 'AK', 'Alaska', 'AK'),
(9, 'AZ', 'Arizona', 'AZ'),
(9, 'AR', 'Arkansas', 'AR'),
(9, 'CA', 'California', 'CA'),
(9, 'CO', 'Colorado', 'CO'),
(9, 'CT', 'Connecticut', 'CT'),
(9, 'DE', 'Delaware', 'DE'),
(9, 'FL', 'Florida', 'FL'),
(9, 'GA', 'Georgia', 'GA'),
(9, 'HI', 'Hawaii', 'HI'),
(9, 'ID', 'Idaho', 'ID'),
(9, 'IL', 'Illinois', 'IL'),
(9, 'IN', 'Indiana', 'IN'),
(9, 'IA', 'Iowa', 'IA'),
(9, 'KS', 'Kansas', 'KS'),
(9, 'KY', 'Kentucky', 'KY'),
(9, 'LA', 'Louisiana', 'LA'),
(9, 'ME', 'Maine', 'ME'),
(9, 'MD', 'Maryland', 'MD'),
(9, 'MA', 'Massachusetts', 'MA'),
(9, 'MI', 'Michigan', 'MI'),
(9, 'MN', 'Minnesota', 'MN'),
(9, 'MS', 'Mississippi', 'MS'),
(9, 'MO', 'Missouri', 'MO'),
(9, 'MT', 'Montana', 'MT'),
(9, 'NE', 'Nebraska', 'NE'),
(9, 'NV', 'Nevada', 'NV'),
(9, 'NH', 'New Hampshire', 'NH'),
(9, 'NJ', 'New Jersey', 'NJ'),
(9, 'NM', 'New Mexico', 'NM'),
(9, 'NY', 'New York', 'NY'),
(9, 'NC', 'North Carolina', 'NC'),
(9, 'ND', 'North Dakota', 'ND'),
(9, 'OH', 'Ohio', 'OH'),
(9, 'OK', 'Oklahoma', 'OK'),
(9, 'OR', 'Oregon', 'OR'),
(9, 'PA', 'Pennsylvania', 'PA'),
(9, 'RI', 'Rhode Island', 'RI'),
(9, 'SC', 'South Carolina', 'SC'),
(9, 'SD', 'South Dakota', 'SD'),
(9, 'TN', 'Tennessee', 'TN'),
(9, 'TX', 'Texas', 'TX'),
(9, 'UT', 'Utah', 'UT'),
(9, 'VT', 'Vermont', 'VT'),
(9, 'VA', 'Virginia', 'VA'),
(9, 'WA', 'Washington', 'WA'),
(9, 'WV', 'West Virginia', 'WV'),
(9, 'WI', 'Wisconsin', 'WI'),
(9, 'WY', 'Wyoming', 'WY'),
(9, 'DC', 'District of Columbia', 'DC')
ON DUPLICATE KEY UPDATE `state_name` = VALUES(`state_name`);

-- 6. Seed Emirates for UAE (country_id = 2)
INSERT INTO `states` (`country_id`, `state_code`, `state_name`, `tin_code`) VALUES
(2, 'DXB', 'Dubai', 'DXB'),
(2, 'AUH', 'Abu Dhabi', 'AUH'),
(2, 'SHJ', 'Sharjah', 'SHJ'),
(2, 'AJM', 'Ajman', 'AJM'),
(2, 'RAK', 'Ras Al Khaimah', 'RAK'),
(2, 'FUJ', 'Fujairah', 'FUJ'),
(2, 'UAQ', 'Umm Al Quwain', 'UAQ')
ON DUPLICATE KEY UPDATE `state_name` = VALUES(`state_name`);

-- 7. Seed Regions for UK (country_id = 8)
INSERT INTO `states` (`country_id`, `state_code`, `state_name`, `tin_code`) VALUES
(8, 'ENG', 'England', 'ENG'),
(8, 'SCT', 'Scotland', 'SCT'),
(8, 'WLS', 'Wales', 'WLS'),
(8, 'NIR', 'Northern Ireland', 'NIR'),
(8, 'GLN', 'Greater London', 'GLN'),
(8, 'GMC', 'Greater Manchester', 'GMC'),
(8, 'WMD', 'West Midlands', 'WMD')
ON DUPLICATE KEY UPDATE `state_name` = VALUES(`state_name`);

-- 8. Extend `vendors` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'country_id');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN country_id INT DEFAULT 1 AFTER vendor_name", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'state');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN state VARCHAR(100) DEFAULT NULL AFTER address", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'city');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN city VARCHAR(100) DEFAULT NULL AFTER state", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'postal_code');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN postal_code VARCHAR(20) DEFAULT NULL AFTER city", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'phone_country_code');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN phone_country_code VARCHAR(10) DEFAULT '+91' AFTER phone", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'tax_identifier_type');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN tax_identifier_type VARCHAR(50) DEFAULT 'GSTIN' AFTER postal_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'tax_identifier_value');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN tax_identifier_value VARCHAR(50) DEFAULT NULL AFTER tax_identifier_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'business_reg_type');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN business_reg_type VARCHAR(50) DEFAULT 'PAN' AFTER tax_identifier_value", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'business_reg_value');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN business_reg_value VARCHAR(50) DEFAULT NULL AFTER business_reg_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'swift_bic');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN swift_bic VARCHAR(30) DEFAULT NULL AFTER ifsc_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'iban');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN iban VARCHAR(50) DEFAULT NULL AFTER swift_bic", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'routing_number');
SET @sql = IF(@col = 0, "ALTER TABLE vendors ADD COLUMN routing_number VARCHAR(30) DEFAULT NULL AFTER iban", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backward compatible data backfill for existing vendors
UPDATE vendors SET country_id = 1 WHERE country_id IS NULL;
UPDATE vendors SET tax_identifier_value = gst_number WHERE tax_identifier_value IS NULL AND gst_number IS NOT NULL;
UPDATE vendors SET business_reg_value = pan_number WHERE business_reg_value IS NULL AND pan_number IS NOT NULL;

-- 9. Extend `customers` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'postal_code');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN postal_code VARCHAR(20) DEFAULT NULL AFTER city", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'phone_country_code');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN phone_country_code VARCHAR(10) DEFAULT '+91' AFTER contact_number", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'tax_identifier_type');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN tax_identifier_type VARCHAR(50) DEFAULT 'GSTIN' AFTER postal_code", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'tax_identifier_value');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN tax_identifier_value VARCHAR(50) DEFAULT NULL AFTER tax_identifier_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'business_reg_type');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN business_reg_type VARCHAR(50) DEFAULT 'PAN' AFTER tax_identifier_value", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'customers' AND COLUMN_NAME = 'business_reg_value');
SET @sql = IF(@col = 0, "ALTER TABLE customers ADD COLUMN business_reg_value VARCHAR(50) DEFAULT NULL AFTER business_reg_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Backward compatible data backfill for existing customers
UPDATE customers SET country_id = 1 WHERE country_id IS NULL;
UPDATE customers SET tax_identifier_value = gst_number WHERE tax_identifier_value IS NULL AND gst_number IS NOT NULL;
UPDATE customers SET business_reg_value = pan_number WHERE business_reg_value IS NULL AND pan_number IS NOT NULL;

-- 10. Extend `labours` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labours' AND COLUMN_NAME = 'national_id_type');
SET @sql = IF(@col = 0, "ALTER TABLE labours ADD COLUMN national_id_type VARCHAR(50) DEFAULT 'Aadhaar' AFTER aadhar_id", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labours' AND COLUMN_NAME = 'national_id_value');
SET @sql = IF(@col = 0, "ALTER TABLE labours ADD COLUMN national_id_value VARCHAR(50) DEFAULT NULL AFTER national_id_type", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labours' AND COLUMN_NAME = 'phone_country_code');
SET @sql = IF(@col = 0, "ALTER TABLE labours ADD COLUMN phone_country_code VARCHAR(10) DEFAULT '+91' AFTER contact_number", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

UPDATE labours SET national_id_value = aadhar_id WHERE national_id_value IS NULL AND aadhar_id IS NOT NULL;

-- 11. Extend `employees` table
SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'address');
SET @sql = IF(@col = 0, "ALTER TABLE employees ADD COLUMN address TEXT DEFAULT NULL AFTER contact_number", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'city');
SET @sql = IF(@col = 0, "ALTER TABLE employees ADD COLUMN city VARCHAR(100) DEFAULT NULL AFTER address", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'state');
SET @sql = IF(@col = 0, "ALTER TABLE employees ADD COLUMN state VARCHAR(100) DEFAULT NULL AFTER city", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'postal_code');
SET @sql = IF(@col = 0, "ALTER TABLE employees ADD COLUMN postal_code VARCHAR(20) DEFAULT NULL AFTER state", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'employees' AND COLUMN_NAME = 'phone_country_code');
SET @sql = IF(@col = 0, "ALTER TABLE employees ADD COLUMN phone_country_code VARCHAR(10) DEFAULT '+91' AFTER contact_number", "SELECT 1");
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 12. Extend `system_settings` with default international configurations if missing
INSERT IGNORE INTO system_settings (setting_key, setting_value, setting_group, description, updated_by)
VALUES
  ('company_country_id', '1', 'company_profile', 'Country of Corporate HQ', 1),
  ('company_country_code', 'IN', 'company_profile', 'ISO Country Code', 1),
  ('company_tax_id_label', 'GSTIN', 'company_profile', 'Primary Tax Identification Label', 1),
  ('company_business_reg_label', 'CIN / Corporate ID', 'company_profile', 'Business Registration Label', 1),
  ('company_swift_bic', '', 'company_profile', 'SWIFT / BIC Banking Code', 1),
  ('company_iban', '', 'company_profile', 'International Bank Account Number (IBAN)', 1),
  ('company_routing_number', '', 'company_profile', 'Bank Clearing / Routing Number', 1);

-- 13. Add international permissions if needed
INSERT IGNORE INTO permissions (module, action, permission_code) VALUES
('masters', 'manage_countries', 'masters_manage_countries'),
('masters', 'manage_states', 'masters_manage_states');

