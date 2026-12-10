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

  // Unlock eligible vendor_payment_slabs based on task & discipline progress %
  try {
    const [freshTaskRows]: any = await dbPool.query(
      `SELECT task_id, project_id, wbs_id, vendor_id, vendor_quotation_id, status, progress_percentage
       FROM tasks WHERE task_id = ?`,
      [taskId]
    );
    const ft = freshTaskRows[0];
    if (ft && ft.project_id) {
      const taskPct = ft.status === 'completed' ? 100 : Number(ft.progress_percentage || 0);

      // Compute discipline-level weighted/average progress for this project_wbs_id
      let discPct = taskPct;
      if (ft.wbs_id) {
        const [dRows]: any = await dbPool.query(
          `SELECT AVG(CASE WHEN status = 'completed' THEN 100 ELSE COALESCE(progress_percentage, 0) END) AS disc_pct
           FROM tasks WHERE project_id = ? AND wbs_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
          [ft.project_id, ft.wbs_id]
        );
        discPct = Number(dRows[0]?.disc_pct ?? taskPct);
      }

      const [slabs]: any = await dbPool.query(
        `SELECT id, vendor_quotation_id, project_wbs_id, vendor_id, task_id, slab_type, percentage,
                is_milestone_achieved, status, sort_order
         FROM vendor_payment_slabs
         WHERE project_id = ? AND is_deleted = 0
           AND (project_wbs_id = ? OR vendor_quotation_id = ? OR task_id = ?)
         ORDER BY vendor_quotation_id ASC, sort_order ASC, id ASC`,
        [ft.project_id, ft.wbs_id || 0, ft.vendor_quotation_id || 0, taskId]
      );

      const byQuote = new Map<number, any[]>();
      for (const s of slabs) {
        const qId = Number(s.vendor_quotation_id || 0);
        const list = byQuote.get(qId) || [];
        list.push(s);
        byQuote.set(qId, list);
      }

      for (const [, qSlabs] of byQuote.entries()) {
        let cumulativePct = 0;
        for (const s of qSlabs) {
          const pct = Number(s.percentage || 0);
          if (s.slab_type === 'percentage' && pct > 0) {
            cumulativePct += pct;
          }
          if (s.is_milestone_achieved || s.status !== 'pending') continue;

          // Use vendor/task-specific progress if matched, otherwise discipline progress
          const effectivePct = (s.task_id && Number(s.task_id) === Number(taskId)) ||
            (ft.vendor_id && s.vendor_id && Number(ft.vendor_id) === Number(s.vendor_id))
            ? taskPct
            : discPct;

          const threshold = s.slab_type === 'percentage' && cumulativePct > 0 ? cumulativePct : pct;
          if (threshold > 0 && effectivePct >= threshold) {
            await dbPool.query(
              `UPDATE vendor_payment_slabs
               SET is_milestone_achieved = 1,
                   milestone_achieved_at = COALESCE(milestone_achieved_at, NOW()),
                   status = 'eligible'
               WHERE id = ? AND status = 'pending' AND is_milestone_achieved = 0`,
              [s.id]
            );
          }
        }
      }
    }
  } catch (err) {
    console.warn('Vendor payment slab progress sync note:', (err as any)?.message);
  }
}

