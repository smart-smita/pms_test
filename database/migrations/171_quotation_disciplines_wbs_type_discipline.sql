-- Migration 171: Allow 'discipline' in quotation_disciplines.wbs_type ENUM
-- Forward-only, idempotent migration (AGENTS.md Rule #9)

SET @dbname = DATABASE();

SET @col_type := (
  SELECT CAST(COLUMN_TYPE AS CHAR)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'quotation_disciplines'
    AND COLUMN_NAME = 'wbs_type'
  LIMIT 1
);

SET @sql := IF(
  @col_type IS NOT NULL AND @col_type NOT LIKE '%discipline%',
  "ALTER TABLE quotation_disciplines MODIFY COLUMN wbs_type ENUM('labour','material','both','discipline') NOT NULL DEFAULT 'labour'",
  'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @wbs_col_type := (
  SELECT CAST(COLUMN_TYPE AS CHAR)
  FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = @dbname
    AND TABLE_NAME = 'work_breakdown_structures'
    AND COLUMN_NAME = 'wbs_type'
  LIMIT 1
);

SET @sql2 := IF(
  @wbs_col_type IS NOT NULL AND @wbs_col_type NOT LIKE '%discipline%',
  "ALTER TABLE work_breakdown_structures MODIFY COLUMN wbs_type ENUM('labour','material','both','discipline') NOT NULL DEFAULT 'labour'",
  'SELECT 1'
);

PREPARE stmt2 FROM @sql2;
EXECUTE stmt2;
DEALLOCATE PREPARE stmt2;

