-- Migration 156: Backfill tasks.quotation_id & quotation_discipline_id from project_wbs, completed task progress, and discipline planned_hours

UPDATE tasks t
JOIN project_wbs pw ON t.wbs_id = pw.id
JOIN quotation_disciplines qd ON pw.quotation_discipline_id = qd.id
SET
  t.quotation_discipline_id = COALESCE(t.quotation_discipline_id, pw.quotation_discipline_id),
  t.quotation_id = COALESCE(t.quotation_id, qd.quotation_id)
WHERE t.quotation_id IS NULL OR t.quotation_discipline_id IS NULL;

UPDATE tasks
SET progress_percentage = 100
WHERE status = 'completed' AND COALESCE(progress_percentage, 0) < 100;

UPDATE quotation_disciplines qd
SET planned_hours = COALESCE((
  SELECT SUM(COALESCE(t.estimated_hours, 0))
  FROM tasks t
  WHERE t.quotation_discipline_id = qd.id AND (t.is_deleted = 0 OR t.is_deleted IS NULL)
), 0)
WHERE COALESCE(qd.planned_hours, 0) = 0;

