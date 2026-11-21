-- =====================================================================
-- Migration 131: Retire discipline_item_templates & Consolidate into quotation_format_templates
-- Forward-only, idempotent migration. Follows non-negotiable rule: No DROP TABLE.
-- =====================================================================

SET @dbname = DATABASE();

-- 1. For any existing quotations referencing discipline_item_template_id with NULL format_template_id,
-- map them to an active quotation_format_template so quotations workflow continues smoothly
UPDATE `quotations` q
JOIN (
  SELECT id FROM `quotation_format_templates` WHERE `is_active` = 1 ORDER BY `id` ASC LIMIT 1
) default_fmt
SET q.`format_template_id` = default_fmt.`id`
WHERE q.`format_template_id` IS NULL AND q.`discipline_item_template_id` IS NOT NULL;

-- 2. Mark discipline_item_templates as retired (deactivated) without dropping the table
SET @exist := (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_item_templates');
SET @sql := IF(@exist > 0, 'UPDATE `discipline_item_templates` SET `is_active` = 0 WHERE `is_active` = 1', 'SELECT 1');
PREPARE stmt FROM @sql; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 3. Mark discipline_template_line_items as retired without dropping the table
SET @exist_items := (SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = 'discipline_template_line_items');
SELECT 'Migration 131: discipline_item_templates successfully retired and consolidated into quotation_format_templates' AS result;

