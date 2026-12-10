import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { AuditService } from './audit.service';

export class DisciplinePlanService {
  static async listPlans(projectId: number) {
    const [plans] = await dbPool.query<RowDataPacket[]>(
      `SELECT dp.*,
              COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
              COALESCE(pw.discipline_code, pw.wbs_code) AS discipline_code,
              v.vendor_name, v.vendor_code,
              vq.quotation_number, vq.grand_total AS quotation_total, vq.status AS quotation_status,
              e.name AS manager_name
       FROM discipline_plans dp
       LEFT JOIN project_wbs pw ON dp.project_wbs_id = pw.id
       LEFT JOIN vendors v ON dp.vendor_id = v.vendor_id
       LEFT JOIN vendor_quotations vq ON dp.vendor_quotation_id = vq.id
       LEFT JOIN employees e ON dp.assigned_manager_id = e.employee_id
       WHERE dp.project_id = ? AND dp.is_deleted = 0
       ORDER BY dp.id DESC`,
      [projectId]
    );

    const [slabs] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM vendor_payment_slabs
       WHERE project_id = ? AND is_deleted = 0
       ORDER BY sort_order ASC, id ASC`,
      [projectId]
    );

    const slabMap = new Map<number, any[]>();
    for (const s of slabs) {
      const key = s.plan_id || 0;
      const list = slabMap.get(key) || [];
      list.push(s);
      slabMap.set(key, list);
    }

    return (plans as any[]).map((p) => ({
      ...p,
      slabs: slabMap.get(p.id) || [],
    }));
  }

  static async createPlan(data: any, userId?: number, companyId?: number | null, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      let plannedCost = Number(data.planned_cost || 0);

      if (data.ownership_type === 'vendor') {
        if (!data.vendor_id) throw new Error('Vendor is required for vendor-managed planning');
        if (!data.vendor_quotation_id) throw new Error('Approved vendor quotation is required for vendor planning');

        const [vqRows] = await conn.query<RowDataPacket[]>(
          `SELECT id, status, grand_total FROM vendor_quotations WHERE id = ? AND is_deleted = 0`,
          [data.vendor_quotation_id]
        );
        if (!vqRows.length) throw new Error('Vendor quotation not found');
        if (vqRows[0].status !== 'approved') {
          throw new Error('Vendor quotation must be approved before planning');
        }
        if (plannedCost <= 0) plannedCost = Number(vqRows[0].grand_total || 0);
      }

      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO discipline_plans (
           company_id, project_id, project_wbs_id, discipline_allocation_id,
           ownership_type, vendor_id, vendor_quotation_id, plan_name,
           planned_start_date, planned_end_date, estimated_hours, estimated_quantity,
           unit, planned_cost, assigned_manager_id, work_scope, milestone_summary,
           status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          companyId || null,
          Number(data.project_id),
          Number(data.project_wbs_id),
          data.discipline_allocation_id ? Number(data.discipline_allocation_id) : null,
          data.ownership_type,
          data.ownership_type === 'vendor' ? Number(data.vendor_id) : null,
          data.ownership_type === 'vendor' ? Number(data.vendor_quotation_id) : null,
          data.plan_name,
          data.planned_start_date || null,
          data.planned_end_date || null,
          Number(data.estimated_hours || 0),
          Number(data.estimated_quantity || 0),
          data.unit || null,
          plannedCost,
          data.assigned_manager_id ? Number(data.assigned_manager_id) : null,
          data.work_scope || null,
          data.milestone_summary || null,
          data.status || 'active',
          userId || null,
        ]
      );

      if (data.ownership_type === 'vendor' && Array.isArray(data.slabs) && data.slabs.length > 0) {
        await this.insertSlabs(conn, {
          planId: res.insertId,
          projectId: Number(data.project_id),
          projectWbsId: Number(data.project_wbs_id),
          vendorId: Number(data.vendor_id),
          vendorQuotationId: Number(data.vendor_quotation_id),
          contractAmount: plannedCost,
          slabs: data.slabs,
        });
      }

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CREATE_DISCIPLINE_PLAN',
        module: 'vendor_planning',
        description: `Created ${data.ownership_type} plan '${data.plan_name}' on project #${data.project_id}`,
        record_id: res.insertId,
        new_value: data,
        ip_address: ip,
      });

      const list = await this.listPlans(Number(data.project_id));
      return list.find((p) => p.id === res.insertId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async saveSlabsForQuotation(
    vendorQuotationId: number,
    slabs: any[],
    planId?: number | null,
    userId?: number,
    ip?: string
  ) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [vqRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM vendor_quotations WHERE id = ? AND is_deleted = 0`,
        [vendorQuotationId]
      );
      if (!vqRows.length) throw new Error('Vendor quotation not found');
      const vq = vqRows[0];

      const [paidCheck] = await conn.query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt FROM vendor_payment_slabs
         WHERE vendor_quotation_id = ? AND is_deleted = 0 AND (paid_amount > 0 OR invoiced_amount > 0)`,
        [vendorQuotationId]
      );
      if (Number(paidCheck[0]?.cnt || 0) > 0) {
        throw new Error('Cannot replace vendor payment slabs after invoices or payments have been recorded');
      }

      await conn.query(
        `UPDATE vendor_payment_slabs SET is_deleted = 1 WHERE vendor_quotation_id = ?`,
        [vendorQuotationId]
      );

      await this.insertSlabs(conn, {
        planId: planId || null,
        projectId: vq.project_id,
        projectWbsId: vq.project_wbs_id,
        vendorId: vq.vendor_id,
        vendorQuotationId,
        contractAmount: Number(vq.grand_total || 0),
        slabs,
      });

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'SAVE_VENDOR_PAYMENT_SLABS',
        module: 'vendor_planning',
        description: `Configured ${slabs.length} payment slabs for vendor quotation ${vq.quotation_number}`,
        record_id: vendorQuotationId,
        new_value: slabs,
        ip_address: ip,
      });

      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM vendor_payment_slabs WHERE vendor_quotation_id = ? AND is_deleted = 0 ORDER BY sort_order ASC`,
        [vendorQuotationId]
      );
      return rows;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  private static async insertSlabs(
    conn: any,
    ctx: {
      planId: number | null;
      projectId: number;
      projectWbsId: number | null;
      vendorId: number;
      vendorQuotationId: number;
      contractAmount: number;
      slabs: any[];
    }
  ) {
    const pctSlabs = ctx.slabs.filter((s) => (s.slab_type || 'percentage') === 'percentage');
    if (pctSlabs.length > 0 && pctSlabs.length === ctx.slabs.length) {
      const totalPct = pctSlabs.reduce((sum, s) => sum + Number(s.percentage || 0), 0);
      if (Math.abs(totalPct - 100) > 0.01) {
        throw new Error(`Percentage-based vendor payment slabs must total 100% (currently ${totalPct.toFixed(2)}%)`);
      }
    }

    for (let i = 0; i < ctx.slabs.length; i++) {
      const s = ctx.slabs[i];
      const slabType = s.slab_type === 'fixed' ? 'fixed' : 'percentage';
      const pct = slabType === 'percentage' ? Number(s.percentage || 0) : 0;
      const fixedAmt = slabType === 'fixed' ? Number(s.fixed_amount || 0) : 0;
      const calcAmt = slabType === 'percentage'
        ? Number(((ctx.contractAmount * pct) / 100).toFixed(2))
        : Number(fixedAmt.toFixed(2));

      await conn.query(
        `INSERT INTO vendor_payment_slabs (
           plan_id, vendor_quotation_id, project_id, project_wbs_id, vendor_id,
           task_id, task_vendor_allocation_id,
           slab_name, slab_type, percentage, fixed_amount, calculated_amount,
           milestone_name, status, sort_order, remarks
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)`,
        [
          ctx.planId,
          ctx.vendorQuotationId,
          ctx.projectId,
          ctx.projectWbsId,
          ctx.vendorId,
          s.task_id ? Number(s.task_id) : null,
          s.task_vendor_allocation_id ? Number(s.task_vendor_allocation_id) : null,
          s.slab_name,
          slabType,
          pct,
          fixedAmt,
          calcAmt,
          s.milestone_name || s.slab_name,
          i,
          s.remarks || null,
        ]
      );
    }
  }

  static async achieveMilestone(slabId: number, userId?: number, ip?: string) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM vendor_payment_slabs WHERE id = ? AND is_deleted = 0`,
      [slabId]
    );
    if (!rows.length) throw new Error('Vendor payment slab not found');

    await dbPool.query(
      `UPDATE vendor_payment_slabs
       SET is_milestone_achieved = 1, milestone_achieved_at = NOW(), milestone_achieved_by = ?,
           status = CASE WHEN status = 'pending' THEN 'eligible' ELSE status END
       WHERE id = ?`,
      [userId || null, slabId]
    );

    await AuditService.log({
      user_id: userId,
      action: 'ACHIEVE_VENDOR_MILESTONE',
      module: 'vendor_planning',
      description: `Marked vendor milestone achieved for slab #${slabId}`,
      record_id: slabId,
      ip_address: ip,
    });

    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM vendor_payment_slabs WHERE id = ?`, [slabId]);
    return updated[0];
  }

  static async approveSlabForPayment(slabId: number, userId?: number, ip?: string) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM vendor_payment_slabs WHERE id = ? AND is_deleted = 0`,
      [slabId]
    );
    if (!rows.length) throw new Error('Vendor payment slab not found');
    if (!rows[0].is_milestone_achieved) {
      throw new Error('Milestone must be achieved before approving vendor slab for payment');
    }

    await dbPool.query(
      `UPDATE vendor_payment_slabs
       SET approved_for_payment = 1, approved_by = ?, approved_at = NOW(),
           status = CASE WHEN status IN ('pending', 'eligible') THEN 'approved' ELSE status END
       WHERE id = ?`,
      [userId || null, slabId]
    );

    await AuditService.log({
      user_id: userId,
      action: 'APPROVE_VENDOR_SLAB_PAYMENT',
      module: 'vendor_payments',
      description: `Approved vendor payment slab #${slabId} for invoicing/payment`,
      record_id: slabId,
      ip_address: ip,
    });

    const [updated] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM vendor_payment_slabs WHERE id = ?`, [slabId]);
    return updated[0];
  }

  /**
   * 3-Level Progress Management: Project, Discipline, and Vendor/Task Progress.
   */
  static async getProjectProgress(projectId: number) {
    const [tasks] = await dbPool.query<RowDataPacket[]>(
      `SELECT t.task_id, t.task_code, t.task_name, t.wbs_id, t.module_type, t.ownership_type,
              t.vendor_id, t.status, t.progress_percentage, t.estimated_hours, t.budget_amount,
              t.actual_cost, t.start_date, t.target_date, t.actual_start_date, t.actual_end_date,
              COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
              v.vendor_name,
              COALESCE((SELECT SUM(ts.working_hours) FROM timesheets ts WHERE ts.task_id = t.task_id AND ts.is_deleted = 0), 0) AS actual_hours
       FROM tasks t
       LEFT JOIN project_wbs pw ON t.wbs_id = pw.id
       LEFT JOIN vendors v ON t.vendor_id = v.vendor_id
       WHERE t.project_id = ? AND t.is_deleted = 0
       ORDER BY t.start_date ASC, t.task_id ASC`,
      [projectId]
    );

    const [disciplines] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, COALESCE(discipline_name, wbs_name) AS discipline_name, work_ownership,
              budget_amount, total_hours, start_date, end_date, status
       FROM project_wbs
       WHERE project_id = ? AND deleted_at IS NULL`,
      [projectId]
    );

    const [slabs] = await dbPool.query<RowDataPacket[]>(
      `SELECT vps.*, v.vendor_name, vq.quotation_number
       FROM vendor_payment_slabs vps
       LEFT JOIN vendors v ON vps.vendor_id = v.vendor_id
       LEFT JOIN vendor_quotations vq ON vps.vendor_quotation_id = vq.id
       WHERE vps.project_id = ? AND vps.is_deleted = 0`,
      [projectId]
    );

    const now = new Date();
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter((t) => t.status === 'completed').length;
    const delayedTasks = tasks.filter(
      (t) => t.status !== 'completed' && t.target_date && new Date(t.target_date) < now
    ).length;
    const pendingTasks = totalTasks - completedTasks;

    const totalPlannedHours = tasks.reduce((s, t) => s + Number(t.estimated_hours || 0), 0);
    const totalActualHours = tasks.reduce((s, t) => s + Number(t.actual_hours || 0), 0);
    const totalBudget = tasks.reduce((s, t) => s + Number(t.budget_amount || 0), 0);
    const totalActualCost = tasks.reduce((s, t) => s + Number(t.actual_cost || 0), 0);

    const calcWeightedProgress = (list: any[]) => {
      if (!list.length) return 0;
      let weightedSum = 0;
      let totalWeight = 0;
      for (const t of list) {
        const w = Number(t.budget_amount) > 0
          ? Number(t.budget_amount)
          : (Number(t.estimated_hours) > 0 ? Number(t.estimated_hours) : 1);
        weightedSum += Number(t.progress_percentage || 0) * w;
        totalWeight += w;
      }
      return totalWeight > 0 ? Number((weightedSum / totalWeight).toFixed(2)) : 0;
    };

    const actualProgress = calcWeightedProgress(tasks);

    // Planned progress based on elapsed schedule
    const plannedProgress = totalTasks > 0
      ? Number(
          (
            tasks.reduce((s, t) => {
              if (!t.start_date || !t.target_date) return s;
              const start = new Date(t.start_date).getTime();
              const end = new Date(t.target_date).getTime();
              if (now.getTime() <= start) return s;
              if (now.getTime() >= end || end <= start) return s + 100;
              return s + ((now.getTime() - start) / (end - start)) * 100;
            }, 0) / totalTasks
          ).toFixed(2)
        )
      : 0;

    const disciplineProgress = disciplines.map((d) => {
      const dTasks = tasks.filter((t) => t.wbs_id === d.id);
      const avg = calcWeightedProgress(dTasks);
      return {
        ...d,
        task_count: dTasks.length,
        completed_tasks: dTasks.filter((t) => t.status === 'completed').length,
        delayed_tasks: dTasks.filter((t) => t.status !== 'completed' && t.target_date && new Date(t.target_date) < now).length,
        actual_progress: avg,
        planned_hours: dTasks.reduce((s, t) => s + Number(t.estimated_hours || 0), 0),
        actual_hours: dTasks.reduce((s, t) => s + Number(t.actual_hours || 0), 0),
        actual_cost: dTasks.reduce((s, t) => s + Number(t.actual_cost || 0), 0),
      };
    });

    const vendorMap = new Map<number, any>();
    for (const t of tasks) {
      if (!t.vendor_id) continue;
      const w = Number(t.budget_amount) > 0
        ? Number(t.budget_amount)
        : (Number(t.estimated_hours) > 0 ? Number(t.estimated_hours) : 1);
      const cur = vendorMap.get(t.vendor_id) || {
        vendor_id: t.vendor_id,
        vendor_name: t.vendor_name,
        task_count: 0,
        completed_tasks: 0,
        weighted_progress_sum: 0,
        total_weight: 0,
        actual_cost: 0,
      };
      cur.task_count += 1;
      if (t.status === 'completed') cur.completed_tasks += 1;
      cur.weighted_progress_sum += Number(t.progress_percentage || 0) * w;
      cur.total_weight += w;
      cur.actual_cost += Number(t.actual_cost || 0);
      vendorMap.set(t.vendor_id, cur);
    }

    const vendorProgress = Array.from(vendorMap.values()).map((v) => ({
      ...v,
      actual_progress: v.total_weight > 0 ? Number((v.weighted_progress_sum / v.total_weight).toFixed(2)) : 0,
    }));

    return {
      project_summary: {
        planned_progress: plannedProgress,
        actual_progress: actualProgress,
        total_tasks: totalTasks,
        completed_tasks: completedTasks,
        pending_tasks: pendingTasks,
        delayed_tasks: delayedTasks,
        planned_hours: totalPlannedHours,
        actual_hours: totalActualHours,
        budget_cost: totalBudget,
        actual_cost: totalActualCost,
      },
      discipline_progress: disciplineProgress,
      vendor_progress: vendorProgress,
      milestones: slabs,
      tasks,
    };
  }
}
