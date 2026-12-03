import { dbPool } from '../config/db';

/**
 * Recalculates a task's progress_percentage from logged hours (when requested)
 * and immediately rolls up task progress -> discipline progress.
 */
export async function syncTaskAndDisciplineProgress(
  taskId: number,
  options: { recalculateTaskFromLogs?: boolean } = {}
): Promise<void> {
  if (!taskId) return;

  const [tRows]: any = await dbPool.query(
    `SELECT task_id, estimated_hours, status, progress_percentage, quotation_discipline_id, wbs_id, project_id
     FROM tasks WHERE task_id = ?`,
    [taskId]
  );
  if (!tRows || tRows.length === 0) return;
  const task = tRows[0];

  if (options.recalculateTaskFromLogs) {
    const [hrRows]: any = await dbPool.query(
      `SELECT
         COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE task_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
         COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE task_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS total_hours`,
      [taskId, taskId]
    );
    const totalHours = Number(hrRows[0]?.total_hours || 0);
    const estHours = Number(task.estimated_hours || 0);

    if (estHours > 0) {
      const pct = Math.min(100, Math.round((totalHours / estHours) * 100));
      let nextStatus = task.status;
      if (pct >= 100) {
        nextStatus = 'completed';
      } else if (pct > 0 && task.status === 'pending') {
        nextStatus = 'in-progress';
      } else if (pct < 100 && task.status === 'completed') {
        nextStatus = 'in-progress';
      }
      await dbPool.query(
        `UPDATE tasks SET progress_percentage = ?, status = ? WHERE task_id = ?`,
        [pct, nextStatus, taskId]
      );
    }
  }

  // Resolve parent quotation_discipline_id
  let qdId: number | null = task.quotation_discipline_id ? Number(task.quotation_discipline_id) : null;
  if (!qdId && task.wbs_id) {
    const [pwRows]: any = await dbPool.query(
      `SELECT quotation_discipline_id FROM project_wbs WHERE id = ? LIMIT 1`,
      [task.wbs_id]
    );
    if (pwRows.length > 0 && pwRows[0].quotation_discipline_id) {
      qdId = Number(pwRows[0].quotation_discipline_id);
    }
  }

  if (qdId) {
    const [avgRows]: any = await dbPool.query(
      `SELECT AVG(CASE WHEN t.status = 'completed' THEN 100 ELSE COALESCE(t.progress_percentage, 0) END) AS avg_pct
       FROM tasks t
       LEFT JOIN project_wbs pw ON t.wbs_id = pw.id
       WHERE (t.quotation_discipline_id = ? OR pw.quotation_discipline_id = ?)
         AND (t.is_deleted = 0 OR t.is_deleted IS NULL)`,
      [qdId, qdId]
    );
    const avgPct = Math.round(Number(avgRows[0]?.avg_pct || 0) * 100) / 100;
    await dbPool
      .query(`UPDATE quotation_disciplines SET progress_percentage = ? WHERE id = ?`, [avgPct, qdId])
      .catch(() => {});
  }
}

