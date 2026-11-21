-- ============================================================================
-- Migration 128: Convert remaining MyISAM tables to InnoDB
-- Forward-only, idempotent migration
-- ============================================================================

ALTER TABLE manager_employees ENGINE = InnoDB;
ALTER TABLE manager_projects ENGINE = InnoDB;
ALTER TABLE task_dependencies ENGINE = InnoDB;
ALTER TABLE task_labour_assignments ENGINE = InnoDB;
ALTER TABLE timesheets ENGINE = InnoDB;

