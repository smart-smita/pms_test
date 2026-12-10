-- Pre-Deployment Diagnostics for Migration 139 (Read-Only)
-- Run this against the target database before applying 139_multi_customer_architecture.sql

SHOW CREATE TABLE billing_master;

SELECT
    COLUMN_NAME,
    COLUMN_TYPE,
    IS_NULLABLE,
    COLUMN_DEFAULT
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME = 'billing_master'
  AND COLUMN_NAME = 'customer_id';

SELECT
    k.CONSTRAINT_NAME,
    k.COLUMN_NAME,
    k.REFERENCED_TABLE_NAME,
    k.REFERENCED_COLUMN_NAME,
    r.UPDATE_RULE,
    r.DELETE_RULE
FROM information_schema.KEY_COLUMN_USAGE k
JOIN information_schema.REFERENTIAL_CONSTRAINTS r
  ON r.CONSTRAINT_SCHEMA = k.CONSTRAINT_SCHEMA
 AND r.TABLE_NAME = k.TABLE_NAME
 AND r.CONSTRAINT_NAME = k.CONSTRAINT_NAME
WHERE k.TABLE_SCHEMA = DATABASE()
  AND k.TABLE_NAME = 'billing_master'
  AND k.COLUMN_NAME = 'customer_id'
  AND k.REFERENCED_TABLE_NAME IS NOT NULL;

-- Check for duplicate (project_id, COALESCE(project_customer_id, 0)) in billing_master
SELECT project_id, COALESCE(project_customer_id, 0) AS customer_scope_id, COUNT(*) AS dup_count
FROM billing_master
GROUP BY project_id, COALESCE(project_customer_id, 0)
HAVING COUNT(*) > 1;

