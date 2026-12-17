-- 192_dc_inventory_and_einvoice_scaffold.sql
-- Organization-scoped Delivery Challan (DC) inventory & Country-wise E-Invoice ledger

CREATE TABLE IF NOT EXISTS delivery_challans (
  dc_id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id INT NOT NULL,
  dc_number VARCHAR(60) NOT NULL,
  project_id INT DEFAULT NULL,
  store_id INT DEFAULT NULL,
  dc_type ENUM('in', 'out', 'transfer', 'return') NOT NULL DEFAULT 'out',
  dc_date DATE NOT NULL,
  status ENUM('draft', 'posted', 'cancelled') NOT NULL DEFAULT 'draft',
  remarks TEXT DEFAULT NULL,
  created_by INT DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_dc_company_num (company_id, dc_number),
  KEY idx_dc_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS e_invoice_logs (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  company_id INT NOT NULL,
  invoice_id INT NOT NULL,
  country_code VARCHAR(10) NOT NULL,
  provider_code VARCHAR(50) NOT NULL,
  irn_reference VARCHAR(128) DEFAULT NULL,
  qr_payload TEXT DEFAULT NULL,
  status ENUM('pending', 'submitted', 'accepted', 'rejected', 'cancelled') NOT NULL DEFAULT 'pending',
  error_message TEXT DEFAULT NULL,
  created_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_einv_company_invoice (company_id, invoice_id),
  KEY idx_einv_company (company_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

