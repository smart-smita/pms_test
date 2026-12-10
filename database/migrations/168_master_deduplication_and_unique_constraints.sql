-- Migration 168: Master Data Deduplication & Database-Level Unique Constraints
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

-- ============================================================================
-- 1. NORMALIZE & DEDUPLICATE EXISTING MASTER RECORDS
-- ============================================================================

-- 1a. terms_templates (remove ~2,994 duplicate boot-seed rows, keeping lowest template_id)
UPDATE terms_templates SET template_name = TRIM(template_name) WHERE template_name IS NOT NULL;
DELETE t1 FROM terms_templates t1
JOIN terms_templates t2
  ON LOWER(TRIM(t1.template_name)) = LOWER(TRIM(t2.template_name))
 AND t1.template_id > t2.template_id;

-- 1b. taxes (remove ~2,756 duplicate boot-seed rows, keeping lowest tax_id per name+country)
UPDATE taxes SET tax_name = TRIM(tax_name) WHERE tax_name IS NOT NULL;
DELETE tx1 FROM taxes tx1
JOIN taxes tx2
  ON LOWER(TRIM(tx1.tax_name)) = LOWER(TRIM(tx2.tax_name))
 AND COALESCE(tx1.country_id, 0) = COALESCE(tx2.country_id, 0)
 AND tx1.tax_id > tx2.tax_id;

-- 1c. disciplines (remove duplicate discipline rows, keeping lowest discipline_id)
UPDATE disciplines SET discipline_name = TRIM(discipline_name) WHERE discipline_name IS NOT NULL;
DELETE d1 FROM disciplines d1
JOIN disciplines d2
  ON LOWER(TRIM(d1.discipline_name)) = LOWER(TRIM(d2.discipline_name))
 AND d1.discipline_id > d2.discipline_id;

-- 1d. quotation_format_templates (remove duplicate format templates)
UPDATE quotation_format_templates SET template_name = TRIM(template_name) WHERE template_name IS NOT NULL;
DELETE q1 FROM quotation_format_templates q1
JOIN quotation_format_templates q2
  ON LOWER(TRIM(q1.template_name)) = LOWER(TRIM(q2.template_name))
 AND q1.module_context = q2.module_context
 AND q1.template_scope = q2.template_scope
 AND q1.id > q2.id;

-- 1e. work_breakdown_structures, labour_categories, materials, project_types, vendors
UPDATE work_breakdown_structures SET wbs_name = TRIM(wbs_name) WHERE wbs_name IS NOT NULL;
DELETE w1 FROM work_breakdown_structures w1
JOIN work_breakdown_structures w2
  ON LOWER(TRIM(w1.wbs_name)) = LOWER(TRIM(w2.wbs_name))
 AND w1.id > w2.id;

UPDATE labour_categories SET category_name = TRIM(category_name) WHERE category_name IS NOT NULL;
DELETE lc1 FROM labour_categories lc1
JOIN labour_categories lc2
  ON LOWER(TRIM(lc1.category_name)) = LOWER(TRIM(lc2.category_name))
 AND lc1.category_id > lc2.category_id;

UPDATE materials SET material_name = TRIM(material_name) WHERE material_name IS NOT NULL;
DELETE m1 FROM materials m1
JOIN materials m2
  ON LOWER(TRIM(m1.material_name)) = LOWER(TRIM(m2.material_name))
 AND m1.material_id > m2.material_id;

UPDATE project_types SET type_name = TRIM(type_name) WHERE type_name IS NOT NULL;
DELETE pt1 FROM project_types pt1
JOIN project_types pt2
  ON LOWER(TRIM(pt1.type_name)) = LOWER(TRIM(pt2.type_name))
 AND pt1.type_id > pt2.type_id;

UPDATE vendors SET vendor_name = TRIM(vendor_name) WHERE vendor_name IS NOT NULL;

-- ============================================================================
-- 2. ADD GENERATED NORMALIZED COLUMNS & UNIQUE CONSTRAINTS
-- ============================================================================

-- disciplines.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'disciplines' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE disciplines ADD COLUMN normalized_name VARCHAR(255) AS (LOWER(TRIM(discipline_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'disciplines' AND INDEX_NAME = 'uq_disc_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE disciplines ADD UNIQUE KEY uq_disc_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- work_breakdown_structures.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'work_breakdown_structures' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE work_breakdown_structures ADD COLUMN normalized_name VARCHAR(255) AS (LOWER(TRIM(wbs_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'work_breakdown_structures' AND INDEX_NAME = 'uq_wbs_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE work_breakdown_structures ADD UNIQUE KEY uq_wbs_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- taxes.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'taxes' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE taxes ADD COLUMN normalized_name VARCHAR(150) AS (LOWER(TRIM(tax_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'taxes' AND INDEX_NAME = 'uq_tax_norm_name_country');
SET @sql := IF(@idx = 0, 'ALTER TABLE taxes ADD UNIQUE KEY uq_tax_norm_name_country (normalized_name, country_id)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- terms_templates.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'terms_templates' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE terms_templates ADD COLUMN normalized_name VARCHAR(255) AS (LOWER(TRIM(template_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'terms_templates' AND INDEX_NAME = 'uq_terms_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE terms_templates ADD UNIQUE KEY uq_terms_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- labour_categories.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_categories' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE labour_categories ADD COLUMN normalized_name VARCHAR(150) AS (LOWER(TRIM(category_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'labour_categories' AND INDEX_NAME = 'uq_labcat_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE labour_categories ADD UNIQUE KEY uq_labcat_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- materials.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE materials ADD COLUMN normalized_name VARCHAR(255) AS (LOWER(TRIM(material_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'materials' AND INDEX_NAME = 'uq_mat_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE materials ADD UNIQUE KEY uq_mat_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- project_types.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_types' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE project_types ADD COLUMN normalized_name VARCHAR(150) AS (LOWER(TRIM(type_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'project_types' AND INDEX_NAME = 'uq_pt_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE project_types ADD UNIQUE KEY uq_pt_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- vendors.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE vendors ADD COLUMN normalized_name VARCHAR(255) AS (LOWER(TRIM(vendor_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'vendors' AND INDEX_NAME = 'uq_vendor_norm_name');
SET @sql := IF(@idx = 0, 'ALTER TABLE vendors ADD UNIQUE KEY uq_vendor_norm_name (normalized_name)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- currencies.currency_code
SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'currencies' AND INDEX_NAME = 'uq_cur_code');
SET @sql := IF(@idx = 0, 'ALTER TABLE currencies ADD UNIQUE KEY uq_cur_code (currency_code)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- quotation_format_templates.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE quotation_format_templates ADD COLUMN normalized_name VARCHAR(200) AS (LOWER(TRIM(template_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'quotation_format_templates' AND INDEX_NAME = 'uq_qft_norm_scope');
SET @sql := IF(@idx = 0, 'ALTER TABLE quotation_format_templates ADD UNIQUE KEY uq_qft_norm_scope (normalized_name, module_context, template_scope)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- invoice_templates.normalized_name
SET @exist := (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND COLUMN_NAME = 'normalized_name');
SET @sql := IF(@exist = 0, 'ALTER TABLE invoice_templates ADD COLUMN normalized_name VARCHAR(200) AS (LOWER(TRIM(template_name))) PERSISTENT', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx := (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'invoice_templates' AND INDEX_NAME = 'uq_it_norm_scope');
SET @sql := IF(@idx = 0, 'ALTER TABLE invoice_templates ADD UNIQUE KEY uq_it_norm_scope (normalized_name, document_type, party_scope, country_id)', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

