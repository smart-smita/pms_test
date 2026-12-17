-- Migration 185: Social Login Settings & Linked User Accounts
-- Forward-only, idempotent migration.

CREATE TABLE IF NOT EXISTS social_login_settings (
  id INT(11) NOT NULL AUTO_INCREMENT,
  provider ENUM('google','facebook','linkedin','openai') NOT NULL,
  is_enabled TINYINT(1) NOT NULL DEFAULT 0,
  is_supported TINYINT(1) NOT NULL DEFAULT 1,
  client_id VARCHAR(255) DEFAULT NULL,
  client_secret VARCHAR(500) DEFAULT NULL,
  redirect_uri VARCHAR(500) DEFAULT NULL,
  updated_by INT(11) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_social_provider (provider)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO social_login_settings (provider, is_enabled, is_supported) VALUES
  ('google', 0, 1),
  ('facebook', 0, 1),
  ('linkedin', 0, 1),
  ('openai', 0, 0);

CREATE TABLE IF NOT EXISTS user_social_accounts (
  id INT(11) NOT NULL AUTO_INCREMENT,
  employee_id INT(11) NOT NULL,
  company_id INT(11) DEFAULT NULL,
  provider ENUM('google','facebook','linkedin') NOT NULL,
  provider_user_id VARCHAR(255) NOT NULL,
  verified_email VARCHAR(180) DEFAULT NULL,
  status ENUM('active','revoked') NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_provider_user (provider, provider_user_id),
  KEY idx_usa_employee (employee_id),
  KEY idx_usa_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

