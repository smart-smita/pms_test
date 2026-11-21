-- Migration 124: Add cancellation_reason to invoices table
SET @col_exists = (
    SELECT COUNT(*) 
    FROM information_schema.COLUMNS 
    WHERE TABLE_SCHEMA = DATABASE() 
      AND TABLE_NAME = 'invoices' 
      AND COLUMN_NAME = 'cancellation_reason'
);

SET @sql = IF(@col_exists = 0, 
    'ALTER TABLE invoices ADD COLUMN cancellation_reason TEXT NULL AFTER credit_note_reason', 
    'SELECT 1'
);

PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

