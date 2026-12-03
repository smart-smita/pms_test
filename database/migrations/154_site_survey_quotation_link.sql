-- Migration 154: Link site_surveys to quotation_id for strict quotation-wise survey certification
-- Forward-only, idempotent

SET @col_ss_q = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'site_surveys' AND COLUMN_NAME = 'quotation_id'
);
SET @sql_ss_q = IF(@col_ss_q = 0,
  'ALTER TABLE `site_surveys` ADD COLUMN `quotation_id` INT(11) DEFAULT NULL AFTER `project_id`, ADD INDEX `idx_site_surveys_quotation` (`quotation_id`)',
  'SELECT 1'
);
PREPARE stmt_ss_q FROM @sql_ss_q;
EXECUTE stmt_ss_q;
DEALLOCATE PREPARE stmt_ss_q;

-- Safe backfill: for projects with exactly 1 non-deleted quotation, link existing surveys
UPDATE `site_surveys` ss
JOIN (
  SELECT project_id, MIN(quotation_id) AS only_quotation_id
  FROM `quotations`
  WHERE is_deleted = 0
  GROUP BY project_id
  HAVING COUNT(*) = 1
) q1 ON ss.project_id = q1.project_id
SET ss.quotation_id = q1.only_quotation_id
WHERE ss.quotation_id IS NULL;

