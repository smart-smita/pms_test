-- ============================================================================
-- Migration 126: Project Modules Mapping & Multi-Module Project Support
-- Forward-only, idempotent migration
-- ============================================================================

CREATE TABLE IF NOT EXISTS project_modules (
  id INT AUTO_INCREMENT PRIMARY KEY,
  project_id INT NOT NULL,
  module_type ENUM('labour', 'materials', 'discipline') NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_project_module (project_id, module_type),
  INDEX idx_pm_module (module_type),
  INDEX idx_pm_project (project_id),
  CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(project_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Backfill project_modules from existing quotations, WBS, materials, and logs
-- 1. From source quotations with explicit quotation_type
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, q.quotation_type
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type IN ('labour', 'materials', 'discipline')
  AND p.is_deleted = 0;

-- 2. From source quotations with combined quotation_type (both labour and materials)
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'labour'
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type = 'combined' AND p.is_deleted = 0;

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'materials'
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type = 'combined' AND p.is_deleted = 0;

-- 3. From quotation_modules child table
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, qm.module_type
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
JOIN quotation_modules qm ON q.quotation_id = qm.quotation_id
WHERE p.is_deleted = 0;

-- 4. From direct project quotations (q.project_id = p.project_id)
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT q.project_id, q.quotation_type
FROM quotations q
WHERE q.project_id IS NOT NULL AND q.project_id > 0
  AND q.quotation_type IN ('labour', 'materials', 'discipline')
  AND q.is_deleted = 0;

-- 5. Detect projects with discipline WBS
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT pw.project_id, 'discipline'
FROM project_wbs pw
WHERE (pw.wbs_type = 'discipline' OR pw.wbs_name LIKE '%Discipline%' OR pw.wbs_code LIKE 'DISC%')
  AND pw.deleted_at IS NULL;

-- 6. Detect projects with project materials
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT pm.project_id, 'materials'
FROM project_materials pm
WHERE pm.project_id IS NOT NULL;

-- 7. Detect projects with labour logs or timesheets
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT lwl.project_id, 'labour'
FROM labour_work_logs lwl
WHERE lwl.is_deleted = 0;

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT ts.project_id, 'labour'
FROM timesheets ts
WHERE (ts.is_deleted = 0 OR ts.is_deleted IS NULL);

-- 8. Any remaining active project without any module mapped defaults to 'labour' and 'materials'
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'labour'
FROM projects p
LEFT JOIN project_modules pm ON p.project_id = pm.project_id
WHERE pm.id IS NULL AND p.is_deleted = 0;

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'materials'
FROM projects p
LEFT JOIN project_modules pm ON p.project_id = pm.project_id AND pm.module_type = 'materials'
WHERE p.is_deleted = 0 AND NOT EXISTS (
  SELECT 1 FROM project_modules pm2 WHERE pm2.project_id = p.project_id AND pm2.module_type = 'discipline'
);

