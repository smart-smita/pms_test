-- 191_parties_master.sql
-- Unified organization-scoped parties master with capability tags (customer, vendor, contractor, builder, supplier)

CREATE TABLE IF NOT EXISTS parties (
  party_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id INT NOT NULL,
  party_code VARCHAR(60) NOT NULL,
  party_name VARCHAR(200) NOT NULL,
  email VARCHAR(150) DEFAULT NULL,
  phone VARCHAR(40) DEFAULT NULL,
  country VARCHAR(100) DEFAULT NULL,
  state VARCHAR(100) DEFAULT NULL,
  city VARCHAR(100) DEFAULT NULL,
  address TEXT DEFAULT NULL,
  tax_id VARCHAR(80) DEFAULT NULL,
  status ENUM('active', 'inactive') NOT NULL DEFAULT 'active',
  legacy_customer_id INT DEFAULT NULL,
  legacy_vendor_id INT DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_party_company_code (company_id, party_code),
  KEY idx_party_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS party_tags (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  party_id INT NOT NULL,
  tag VARCHAR(50) NOT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_party_tag (party_id, tag),
  CONSTRAINT fk_party_tags_party FOREIGN KEY (party_id) REFERENCES parties(party_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Safe non-destructive backfill of existing customers into parties
INSERT IGNORE INTO parties (company_id, party_code, party_name, email, status, legacy_customer_id)
SELECT COALESCE(company_id, 1), customer_code, customer_name, email,
       CASE WHEN status = 'inactive' THEN 'inactive' ELSE 'active' END,
       customer_id
FROM customers
WHERE customer_code IS NOT NULL AND customer_code <> '';

INSERT IGNORE INTO party_tags (party_id, tag)
SELECT party_id, 'customer' FROM parties WHERE legacy_customer_id IS NOT NULL;

