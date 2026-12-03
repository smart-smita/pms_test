-- Migration 153: Strict Quotation -> Discipline -> Task Ownership
-- Forward-only, idempotent

-- 1. Add quotation_discipline_id to tasks if not exists
SET @col_qd = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'tasks' AND COLUMN_NAME = 'quotation_discipline_id'
);
SET @sql_qd = IF(@col_qd = 0,
  'ALTER TABLE `tasks` ADD COLUMN `quotation_discipline_id` INT(11) DEFAULT NULL AFTER `quotation_id`, ADD INDEX `idx_tasks_q_disc` (`quotation_id`, `quotation_discipline_id`)',
  'SELECT 1'
);
PREPARE stmt_qd FROM @sql_qd;
EXECUTE stmt_qd;
DEALLOCATE PREPARE stmt_qd;

-- 2. Add progress_percentage to quotation_disciplines if not exists
SET @col_prog = (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'quotation_disciplines' AND COLUMN_NAME = 'progress_percentage'
);
SET @sql_prog = IF(@col_prog = 0,
  'ALTER TABLE `quotation_disciplines` ADD COLUMN `progress_percentage` DECIMAL(5,2) NOT NULL DEFAULT 0.00 AFTER `planned_hours`',
  'SELECT 1'
);
PREPARE stmt_prog FROM @sql_prog;
EXECUTE stmt_prog;
DEALLOCATE PREPARE stmt_prog;

-- 3. Safe backfill: for projects with exactly 1 non-deleted quotation, assign remaining tasks
UPDATE `tasks` t
JOIN (
  SELECT project_id, MIN(quotation_id) AS only_quotation_id
  FROM `quotations`
  WHERE is_deleted = 0
  GROUP BY project_id
  HAVING COUNT(*) = 1
) q1 ON t.project_id = q1.project_id
SET t.quotation_id = q1.only_quotation_id
WHERE t.quotation_id IS NULL;

-- 5. Safe backfill: link tasks to quotation_discipline_id where quotation_id + discipline_id/wbs_id match unambiguously
UPDATE `tasks` t
JOIN `quotation_disciplines` qd
  ON t.quotation_id = qd.quotation_id
 AND qd.status = 'active'
 AND (
   (t.discipline_id IS NOT NULL AND t.discipline_id = qd.discipline_id)
   OR (t.wbs_id IS NOT NULL AND t.wbs_id = qd.wbs_id)
 )
SET t.quotation_discipline_id = qd.id
WHERE t.quotation_discipline_id IS NULL;
