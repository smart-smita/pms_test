-- Migration 121: Allow 'discipline' in wbs_type for quotation_disciplines, planning_wbs, project_wbs
-- Forward-only and idempotent

ALTER TABLE quotation_disciplines MODIFY COLUMN wbs_type ENUM('labour','material','both','discipline') NOT NULL DEFAULT 'labour';
ALTER TABLE planning_wbs MODIFY COLUMN wbs_type ENUM('labour','material','both','discipline') NOT NULL DEFAULT 'labour';
ALTER TABLE project_wbs MODIFY COLUMN wbs_type ENUM('labour','material','both','discipline') NOT NULL DEFAULT 'labour';

