-- Migration 129: Reconcile project_modules for legacy and quotation-derived projects
-- Ensures all projects appear in their correct module views (Discipline, Labour, Materials)

-- 1. Ensure index exists for fast module filtering
ALTER TABLE project_modules ADD INDEX IF NOT EXISTS idx_project_modules_lookup (project_id, module_type);

-- 2. Backfill from quotations.quotation_type for projects created via quotations
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'discipline'
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type = 'discipline';

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'labour'
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type IN ('labour', 'combined');

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'materials'
FROM projects p
JOIN quotations q ON p.source_quotation_id = q.quotation_id
WHERE q.quotation_type IN ('materials', 'combined');

-- 3. Backfill from quotation_modules table if present
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT p.project_id, qm.module_type
FROM projects p
JOIN quotation_modules qm ON p.source_quotation_id = qm.quotation_id;

-- 4. Backfill from project_wbs wbs_type
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT pw.project_id, 'discipline'
FROM project_wbs pw
WHERE pw.wbs_type = 'discipline' AND pw.project_id IS NOT NULL;

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT pw.project_id, 'labour'
FROM project_wbs pw
WHERE pw.wbs_type IN ('labour', 'both') AND pw.project_id IS NOT NULL;

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT DISTINCT pw.project_id, 'materials'
FROM project_wbs pw
WHERE pw.wbs_type IN ('material', 'both') AND pw.project_id IS NOT NULL;

-- 5. Fallback for any orphaned projects with zero module mappings (assign based on project name/code or labour)
INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'discipline'
FROM projects p
LEFT JOIN project_modules pm ON p.project_id = pm.project_id
WHERE pm.id IS NULL AND (LOWER(p.project_name) LIKE '%discipline%' OR LOWER(p.project_code) LIKE '%disc%');

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'materials'
FROM projects p
LEFT JOIN project_modules pm ON p.project_id = pm.project_id
WHERE pm.id IS NULL AND (LOWER(p.project_name) LIKE '%material%' OR LOWER(p.project_code) LIKE '%mat%');

INSERT IGNORE INTO project_modules (project_id, module_type)
SELECT p.project_id, 'labour'
FROM projects p
LEFT JOIN project_modules pm ON p.project_id = pm.project_id
WHERE pm.id IS NULL;

