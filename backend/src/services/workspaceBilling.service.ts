import { dbPool } from '../config/db';
import { roundDecimal } from './calculation.service';
import { InvoiceService } from './invoice.service';
import { DemandService } from './demand.service';

export class WorkspaceBillingService {
  /**
   * Computes cost-weighted reported_% from tasks and certified_% from verified site surveys.
   */
  static async getProjectCompletionMetrics(projectId: number, customerId?: number | null, quotationId?: number | null) {
    const [projRows]: any = await dbPool.query(
      `SELECT project_id, completion_basis, allow_prorata_billing, require_survey_before_invoice, require_customer_approval
       FROM projects WHERE project_id = ?`,
      [projectId]
    );
    const project = projRows[0] || {};
    const basis = project.completion_basis || 'project';

    let taskRows: any[] = [];
    if (quotationId) {
      const [qTasks]: any = await dbPool.query(
        `SELECT task_id, status, progress_percentage, budget_amount, estimated_hours, quotation_discipline_id, wbs_id
         FROM tasks WHERE project_id = ? AND quotation_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
        [projectId, quotationId]
      );
      if (qTasks.length > 0) {
        taskRows = qTasks;
      } else {
        const [fallbackTasks]: any = await dbPool.query(
          `SELECT task_id, status, progress_percentage, budget_amount, estimated_hours, quotation_discipline_id, wbs_id
           FROM tasks WHERE project_id = ? AND quotation_id IS NULL AND (is_deleted = 0 OR is_deleted IS NULL)`,
          [projectId]
        );
        taskRows = fallbackTasks;
      }
    } else {
      const [allTasks]: any = await dbPool.query(
        `SELECT task_id, status, progress_percentage, budget_amount, estimated_hours, quotation_discipline_id, wbs_id
         FROM tasks WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
        [projectId]
      );
      taskRows = allTasks;
    }

    // Roll up: Task Progress -> Discipline Progress -> Project Progress
    let discRows: any[] = [];
    if (quotationId) {
      const [qDiscs]: any = await dbPool.query(
        `SELECT id FROM quotation_disciplines WHERE quotation_id = ? AND status = 'active'`,
        [quotationId]
      );
      discRows = qDiscs || [];
    } else {
      const [pDiscs]: any = await dbPool.query(
        `SELECT id FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`,
        [projectId]
      );
      discRows = pDiscs || [];
    }

    let reportedPercent = 0;
    if (discRows.length > 0) {
      let discSum = 0;
      for (const d of discRows) {
        const dTasks = quotationId
          ? taskRows.filter((t: any) => Number(t.quotation_discipline_id) === Number(d.id))
          : taskRows.filter((t: any) => Number(t.wbs_id) === Number(d.id));
        if (dTasks.length > 0) {
          const tSum = dTasks.reduce(
            (s: number, t: any) => s + (t.status === 'completed' ? 100 : Math.min(100, Math.max(0, Number(t.progress_percentage || 0)))),
            0
          );
          discSum += tSum / dTasks.length;
        }
      }
      reportedPercent = roundDecimal(discSum / discRows.length, 2);
    } else if (taskRows.length > 0) {
      const sumProgress = taskRows.reduce(
        (s: number, t: any) => s + (t.status === 'completed' ? 100 : Math.min(100, Math.max(0, Number(t.progress_percentage || 0)))),
        0
      );
      reportedPercent = roundDecimal(sumProgress / taskRows.length, 2);
    }

    let surveySql = `SELECT certified_percent, survey_id, survey_code, survey_date, status, quotation_id
                     FROM site_surveys
                     WHERE project_id = ? AND status = 'verified' AND certified_percent IS NOT NULL`;
    const surveyParams: any[] = [projectId];
    if (quotationId) {
      surveySql += ` AND (quotation_id = ? OR quotation_id IS NULL)`;
      surveyParams.push(quotationId);
    }
    if (basis === 'per_customer_unit' && customerId) {
      surveySql += ` AND (customer_id = ? OR customer_id IS NULL)`;
      surveyParams.push(customerId);
    }
    surveySql += quotationId
      ? ` ORDER BY (quotation_id = ?) DESC, verified_at DESC, survey_id DESC LIMIT 1`
      : ` ORDER BY verified_at DESC, survey_id DESC LIMIT 1`;
    if (quotationId) surveyParams.push(quotationId);

    const [surveyRows]: any = await dbPool.query(surveySql, surveyParams);
    const certifiedPercent = surveyRows.length > 0 ? Number(surveyRows[0].certified_percent || 0) : 0;

    // Calculate already-paid completed work % from paid slab invoices so already-paid work doesn't require re-survey
    const [paidSlabRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(ps.percentage), 0) AS paid_pct
       FROM payment_slabs ps
       WHERE ps.project_id = ? AND ps.is_deleted = 0
         ${quotationId ? 'AND ps.quotation_id = ?' : ''}
         AND EXISTS (
           SELECT 1 FROM invoices inv
           WHERE (inv.slab_id = ps.id OR inv.demand_id IN (SELECT dd.demand_id FROM discipline_demands dd WHERE dd.slab_id = ps.id AND dd.is_deleted = 0))
             AND inv.status != 'cancelled'
             AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)
             ${customerId ? 'AND inv.customer_id = ?' : ''}
             AND COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) >= COALESCE(inv.total_amount, 0) - 0.01
             AND COALESCE(inv.total_amount, 0) > 0
         )`,
      [
        projectId,
        ...(quotationId ? [quotationId] : []),
        ...(customerId ? [customerId] : []),
      ]
    );
    const paidPercent = Math.min(100, roundDecimal(Number(paidSlabRows[0]?.paid_pct || 0), 2));

    return {
      reported_percent: reportedPercent,
      certified_percent: certifiedPercent,
      paid_percent: paidPercent,
      latest_verified_survey: surveyRows[0] || null,
      settings: {
        completion_basis: basis,
        allow_prorata_billing: Boolean(project.allow_prorata_billing),
        require_survey_before_invoice: project.require_survey_before_invoice !== 0,
        require_customer_approval: Boolean(project.require_customer_approval),
      },
    };
  }

  /**
   * Returns all quotations for a project (Original + Extras) with non-double-counted rollups.
   * Only quotations with status = 'approved' AND (no planning or latest planning.status = 'approved')
   * are included in approved_quotations & approved contract totals.
   */
  static async getProjectQuotationsSummary(projectId: number) {
    const [quotations]: any = await dbPool.query(
      `SELECT q.*, c.customer_name, cur.currency_code, cur.symbol AS currency_symbol,
              (SELECT pl.id FROM planning pl WHERE pl.quotation_id = q.quotation_id ORDER BY pl.id DESC LIMIT 1) AS planning_id,
              (SELECT pl.status FROM planning pl WHERE pl.quotation_id = q.quotation_id ORDER BY pl.id DESC LIMIT 1) AS planning_status
       FROM quotations q
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.project_id = ? AND q.is_deleted = 0
       ORDER BY q.is_extra ASC, q.quotation_id ASC`,
      [projectId]
    );

    const [invRows]: any = await dbPool.query(
      `SELECT inv.invoice_id, inv.quotation_id, inv.total_amount, inv.status,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoices inv
       WHERE inv.project_id = ? AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)`,
      [projectId]
    );

    const metrics = await this.getProjectCompletionMetrics(projectId);

    const enriched = quotations.map((q: any) => {
      const qInvs = invRows.filter((i: any) => Number(i.quotation_id) === Number(q.quotation_id));
      const invoiced = qInvs.reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
      const received = qInvs.reduce((s: number, i: any) => s + Number(i.paid_amount || 0), 0);
      const totalAmt = Number(q.total_amount || 0);
      const quoteApproved = q.status === 'approved';
      const planningApproved = !q.planning_status || q.planning_status === 'approved';
      const isBillingEligible = quoteApproved && planningApproved;
      return {
        ...q,
        is_billing_eligible: isBillingEligible,
        approval_block_reason: !quoteApproved
          ? `Quotation status is "${q.status}" (must be approved)`
          : !planningApproved
          ? `Planning status is "${q.planning_status}" (must be approved)`
          : null,
        invoiced_amount: roundDecimal(invoiced, 2),
        received_amount: roundDecimal(received, 2),
        outstanding_amount: roundDecimal(Math.max(0, invoiced - received), 2),
        unbilled_amount: roundDecimal(Math.max(0, totalAmt - invoiced), 2),
      };
    });

    const approvedQuotations = enriched.filter((q: any) => q.is_billing_eligible);
    const pendingQuotations = enriched.filter((q: any) => !q.is_billing_eligible);

    const originalTotal = approvedQuotations.filter((q: any) => !q.is_extra).reduce((s: number, q: any) => s + Number(q.total_amount || 0), 0);
    const extrasTotal = approvedQuotations.filter((q: any) => q.is_extra).reduce((s: number, q: any) => s + Number(q.total_amount || 0), 0);

    return {
      metrics,
      quotations: enriched,
      approved_quotations: approvedQuotations,
      pending_quotations: pendingQuotations,
      totals: {
        original_total: roundDecimal(originalTotal, 2),
        extras_total: roundDecimal(extrasTotal, 2),
        combined_total: roundDecimal(originalTotal + extrasTotal, 2),
      },
    };
  }

  /**
   * Returns discipline-wise progress, planned vs actual hours/cost, tasks, employees, and invoices for a quotation.
   */
  static async getQuotationDisciplinesProgress(quotationId: number) {
    const [qRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [quotationId]);
    if (!qRows.length) throw new Error('Quotation not found');
    const quotation = qRows[0];
    const projectId = quotation.project_id;

    let [disciplines]: any = await dbPool.query(
      `SELECT qd.*, d.discipline_code
       FROM quotation_disciplines qd
       LEFT JOIN disciplines d ON qd.discipline_id = d.discipline_id
       WHERE qd.quotation_id = ? AND qd.status = 'active'
       ORDER BY qd.id ASC`,
      [quotationId]
    );

    if (disciplines.length === 0) {
      const [qwRows]: any = await dbPool.query(
        `SELECT qw.id, qw.quotation_id, qw.discipline_id,
                COALESCE(qw.discipline_name, d.discipline_name, qw.wbs_name) AS discipline_name,
                d.discipline_code,
                COALESCE(qw.total_amount, qw.amount, 0) AS amount,
                COALESCE(qw.planned_hours, 0) AS planned_hours,
                NULL AS wbs_id
         FROM quotation_wbs qw
         LEFT JOIN disciplines d ON qw.discipline_id = d.discipline_id
         WHERE qw.quotation_id = ?
         ORDER BY qw.id ASC`,
        [quotationId]
      ).catch(() => [[]]);
      disciplines = qwRows || [];
    }

    const [tasks]: any = await dbPool.query(
      `SELECT t.*,
              COALESCE(t.quotation_discipline_id, pw.quotation_discipline_id) AS resolved_qd_id,
              COALESCE(t.quotation_id, qd_pw.quotation_id) AS resolved_quotation_id,
              COALESCE((SELECT SUM(ts.working_hours) FROM timesheets ts WHERE ts.task_id = t.task_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)), 0)
                + COALESCE((SELECT SUM(wl.total_working_hours) FROM labour_work_logs wl WHERE wl.task_id = t.task_id AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)), 0) AS actual_hours,
              COALESCE((SELECT SUM(ts.cost) FROM timesheets ts WHERE ts.task_id = t.task_id AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)), 0)
                + COALESCE((SELECT SUM(wl.amount) FROM labour_work_logs wl WHERE wl.task_id = t.task_id AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)), 0) AS actual_cost
       FROM tasks t
       LEFT JOIN project_wbs pw ON t.wbs_id = pw.id
       LEFT JOIN quotation_disciplines qd_pw ON pw.quotation_discipline_id = qd_pw.id
       WHERE t.project_id = ? AND (t.is_deleted = 0 OR t.is_deleted IS NULL)
         AND (t.quotation_id = ? OR (t.quotation_id IS NULL AND qd_pw.quotation_id = ?))`,
      [projectId, quotationId, quotationId]
    );

    const [assignments]: any = await dbPool.query(
      `SELECT ta.task_id, e.employee_id, e.name, e.employee_code
       FROM task_assignments ta
       JOIN employees e ON ta.employee_id = e.employee_id
       JOIN tasks t ON ta.task_id = t.task_id
       WHERE t.project_id = ? AND (t.is_deleted = 0 OR t.is_deleted IS NULL) AND t.quotation_id = ?`,
      [projectId, quotationId]
    );

    const [invoices]: any = await dbPool.query(
      `SELECT inv.*,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoices inv
       WHERE inv.quotation_id = ? AND inv.status != 'cancelled'`,
      [quotationId]
    );

    const [taskInvoiceItems]: any = await dbPool.query(
      `SELECT ii.task_id, ii.total_amount AS item_amount, inv.invoice_id, inv.invoice_number, inv.invoice_date,
              inv.total_amount AS invoice_total, inv.status AS invoice_status,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoice_items ii
       JOIN invoices inv ON ii.invoice_id = inv.invoice_id
       WHERE ii.task_id IS NOT NULL AND inv.status != 'cancelled' AND (inv.project_id = ? OR inv.quotation_id = ?)`,
      [projectId, quotationId]
    ).catch(() => [[]]);

    const [labours]: any = await dbPool.query(
      `SELECT qwl.*, COALESCE(l.name, v.vendor_name) AS contractor_name, COALESCE(CONCAT('LAB-', l.labour_id), v.vendor_code) AS contractor_code
       FROM quotation_wbs_labour qwl
       LEFT JOIN labours l ON qwl.contractor_id = l.labour_id
       LEFT JOIN vendors v ON qwl.contractor_id = v.vendor_id
       WHERE qwl.quotation_id = ?
       ORDER BY qwl.id ASC`,
      [quotationId]
    ).catch(() => [[]]);

    const [materials]: any = await dbPool.query(
      `SELECT * FROM quotation_wbs_material WHERE quotation_id = ? ORDER BY id ASC`,
      [quotationId]
    ).catch(() => [[]]);

    const [contractorWorkLogs]: any = await dbPool.query(
      `SELECT wl.*, t.task_name, t.task_code, l.name AS labour_name, l.labour_type,
              COALESCE(c_l.name, l.company_name, l.name) AS contractor_name
       FROM labour_work_logs wl
       LEFT JOIN tasks t ON wl.task_id = t.task_id
       LEFT JOIN labours l ON wl.labour_id = l.labour_id
       LEFT JOIN labours c_l ON l.contractor_id = c_l.labour_id
       WHERE wl.project_id = ? AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
         AND (t.quotation_id = ? OR t.quotation_id IS NULL)
       ORDER BY wl.work_date DESC, wl.work_log_id DESC
       LIMIT 50`,
      [projectId, quotationId]
    ).catch(() => [[]]);

    const result = disciplines.map((d: any) => {
      const discTasks = tasks.filter((t: any) => {
        const qdId = t.resolved_qd_id || t.quotation_discipline_id;
        if (qdId) {
          return Number(qdId) === Number(d.id);
        }
        return (
          Number(t.resolved_quotation_id || t.quotation_id) === Number(quotationId) &&
          ((d.discipline_id && Number(t.discipline_id) === Number(d.discipline_id)) ||
            (d.wbs_id && t.wbs_id && Number(t.wbs_id) === Number(d.wbs_id)))
        );
      });
      const plannedHours = Number(d.planned_hours || 0) || discTasks.reduce((s: number, t: any) => s + Number(t.estimated_hours || 0), 0);
      const actualHours = discTasks.reduce((s: number, t: any) => s + Number(t.actual_hours || 0), 0);
      const plannedCost = Number(d.amount || 0);
      const actualCost = discTasks.reduce((s: number, t: any) => s + Number(t.actual_cost || 0), 0);
      const avgProgress = discTasks.length > 0
        ? roundDecimal(discTasks.reduce((s: number, t: any) => s + (t.status === 'completed' ? 100 : Number(t.progress_percentage || 0)), 0) / discTasks.length, 2)
        : Number(d.progress_percentage || 0);

      // Collect unique assigned employees across tasks in this discipline
      const empMap = new Map<number, any>();
      discTasks.forEach((t: any) => {
        assignments
          .filter((a: any) => Number(a.task_id) === Number(t.task_id))
          .forEach((a: any) => empMap.set(Number(a.employee_id), a));
      });

      return {
        ...d,
        progress_percentage: avgProgress,
        planned_hours: roundDecimal(plannedHours, 2),
        actual_hours: roundDecimal(actualHours, 2),
        planned_cost: roundDecimal(plannedCost, 2),
        actual_cost: roundDecimal(actualCost, 2),
        assigned_employees: Array.from(empMap.values()),
        tasks: discTasks.map((t: any) => ({
          ...t,
          assigned_employees: assignments.filter((a: any) => Number(a.task_id) === Number(t.task_id)),
          invoices: taskInvoiceItems
            .filter((ti: any) => Number(ti.task_id) === Number(t.task_id))
            .map((ti: any) => {
              const tot = Number(ti.invoice_total || 0);
              const paid = Number(ti.paid_amount || 0);
              return {
                ...ti,
                payment_status: paid >= tot && tot > 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid',
              };
            }),
        })),
      };
    });

    return {
      quotation,
      disciplines: result,
      invoices,
      labours,
      materials,
      contractor_work_logs: contractorWorkLogs,
    };
  }

  static async addQuotationDiscipline(quotationId: number, data: any) {
    const [qRows]: any = await dbPool.query(`SELECT quotation_id, project_id FROM quotations WHERE quotation_id = ? AND is_deleted = 0`, [quotationId]);
    if (!qRows.length) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });
    const quotation = qRows[0];
    if (!quotation.project_id) throw Object.assign(new Error('Quotation must be linked to a project'), { statusCode: 400 });
    if (!data.discipline_name?.trim()) throw Object.assign(new Error('Discipline name is required'), { statusCode: 400 });

    const qty = Number(data.quantity ?? 1);
    const rate = Number(data.rate ?? data.amount ?? 0);
    const amount = data.amount !== undefined && data.amount !== '' ? Number(data.amount) : roundDecimal(qty * rate, 2);
    const plannedHours = Number(data.planned_hours || 0);

    // Create linked project_wbs row so tasks.wbs_id FK and Gantt/Timesheets remain 100% compatible
    let wbsId: number | null = null;
    try {
      const [wbsRes]: any = await dbPool.query(
        `INSERT INTO project_wbs (project_id, wbs_name, wbs_code, start_date, end_date, total_hours, budget_amount, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'active')`,
        [
          quotation.project_id,
          data.discipline_name.trim(),
          data.wbs_code || `QD-${quotationId}-${Date.now().toString().slice(-4)}`,
          data.start_date || null,
          data.end_date || null,
          plannedHours,
          amount,
        ]
      );
      wbsId = wbsRes.insertId;
    } catch {
      wbsId = null;
    }

    const [res]: any = await dbPool.query(
      `INSERT INTO quotation_disciplines (
        quotation_id, project_id, discipline_id, discipline_name, description,
        unit, quantity, rate, amount, planned_hours, start_date, end_date, wbs_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')`,
      [
        quotationId,
        quotation.project_id,
        data.discipline_id ? Number(data.discipline_id) : null,
        data.discipline_name.trim(),
        data.description || null,
        data.unit || 'lump_sum',
        qty,
        rate,
        amount,
        plannedHours,
        data.start_date || null,
        data.end_date || null,
        wbsId,
      ]
    );

    const [created]: any = await dbPool.query(`SELECT * FROM quotation_disciplines WHERE id = ?`, [res.insertId]);
    return created[0];
  }

  static async updateQuotationDiscipline(quotationId: number, qdId: number, data: any) {
    const [rows]: any = await dbPool.query(`SELECT * FROM quotation_disciplines WHERE id = ? AND quotation_id = ?`, [qdId, quotationId]);
    if (!rows.length) throw Object.assign(new Error('Discipline not found under this quotation'), { statusCode: 404 });
    const existing = rows[0];

    const qty = data.quantity !== undefined ? Number(data.quantity) : Number(existing.quantity || 1);
    const rate = data.rate !== undefined ? Number(data.rate) : Number(existing.rate || 0);
    const amount = data.amount !== undefined ? Number(data.amount) : roundDecimal(qty * rate, 2);

    await dbPool.query(
      `UPDATE quotation_disciplines SET
        discipline_id = COALESCE(?, discipline_id),
        discipline_name = COALESCE(?, discipline_name),
        description = ?,
        unit = COALESCE(?, unit),
        quantity = ?, rate = ?, amount = ?,
        planned_hours = COALESCE(?, planned_hours),
        start_date = ?, end_date = ?,
        progress_percentage = COALESCE(?, progress_percentage)
      WHERE id = ? AND quotation_id = ?`,
      [
        data.discipline_id !== undefined ? (data.discipline_id ? Number(data.discipline_id) : null) : existing.discipline_id,
        data.discipline_name?.trim() || existing.discipline_name,
        data.description !== undefined ? data.description : existing.description,
        data.unit || existing.unit,
        qty,
        rate,
        amount,
        data.planned_hours !== undefined ? Number(data.planned_hours) : existing.planned_hours,
        data.start_date !== undefined ? (data.start_date || null) : existing.start_date,
        data.end_date !== undefined ? (data.end_date || null) : existing.end_date,
        data.progress_percentage !== undefined ? Number(data.progress_percentage) : existing.progress_percentage,
        qdId,
        quotationId,
      ]
    );

    if (existing.wbs_id) {
      await dbPool.query(
        `UPDATE project_wbs SET wbs_name = COALESCE(?, wbs_name), total_hours = COALESCE(?, total_hours), budget_amount = ? WHERE id = ?`,
        [data.discipline_name?.trim() || existing.discipline_name, data.planned_hours !== undefined ? Number(data.planned_hours) : existing.planned_hours, amount, existing.wbs_id]
      ).catch(() => {});
    }

    const [updated]: any = await dbPool.query(`SELECT * FROM quotation_disciplines WHERE id = ?`, [qdId]);
    return updated[0];
  }

  static async deleteQuotationDiscipline(quotationId: number, qdId: number) {
    const [rows]: any = await dbPool.query(`SELECT * FROM quotation_disciplines WHERE id = ? AND quotation_id = ?`, [qdId, quotationId]);
    if (!rows.length) throw Object.assign(new Error('Discipline not found under this quotation'), { statusCode: 404 });
    await dbPool.query(`UPDATE quotation_disciplines SET status = 'inactive' WHERE id = ? AND quotation_id = ?`, [qdId, quotationId]);
    return { deleted: true, id: qdId };
  }

  static async addTaskToQuotationDiscipline(quotationId: number, qdId: number, data: any) {
    const [qdRows]: any = await dbPool.query(
      `SELECT qd.*, q.project_id AS quot_project_id
       FROM quotation_disciplines qd
       JOIN quotations q ON qd.quotation_id = q.quotation_id
       WHERE qd.id = ? AND qd.quotation_id = ? AND qd.status = 'active'`,
      [qdId, quotationId]
    );
    if (!qdRows.length) throw Object.assign(new Error('Discipline does not belong to this quotation'), { statusCode: 404 });
    const qd = qdRows[0];
    if (!data.task_name?.trim()) throw Object.assign(new Error('Task name is required'), { statusCode: 400 });

    const [maxRow]: any = await dbPool.query(`SELECT COALESCE(MAX(task_id), 0) AS maxId FROM tasks`);
    const nextCode = `TSK-${String((maxRow[0]?.maxId || 0) + 1).padStart(4, '0')}`;

    const [res]: any = await dbPool.query(
      `INSERT INTO tasks (
        project_id, quotation_id, quotation_discipline_id, discipline_id, wbs_id,
        task_code, task_name, description, estimated_hours, budget_amount,
        start_date, target_date, priority, progress_percentage, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        qd.quot_project_id || qd.project_id,
        quotationId,
        qdId,
        qd.discipline_id || null,
        qd.wbs_id || null,
        data.task_code?.trim() || nextCode,
        data.task_name.trim(),
        data.description || null,
        Number(data.estimated_hours || 0),
        Number(data.budget_amount || 0),
        data.start_date || null,
        data.target_date || null,
        data.priority || 'medium',
        Number(data.progress_percentage || 0),
        data.status || 'pending',
      ]
    );
    const taskId = res.insertId;

    if (Array.isArray(data.employee_ids) && data.employee_ids.length > 0) {
      for (const empId of data.employee_ids) {
        await dbPool.query(
          `INSERT IGNORE INTO task_assignments (task_id, employee_id) VALUES (?, ?)`,
          [taskId, Number(empId)]
        ).catch(() => {});
      }
    }

    const [created]: any = await dbPool.query(`SELECT * FROM tasks WHERE task_id = ?`, [taskId]);
    return created[0];
  }

  static async getQuotationWorkspaceFinancials(quotationId: number) {
    const [qRows]: any = await dbPool.query(
      `SELECT q.*, c.customer_name, cur.currency_code, cur.symbol AS currency_symbol
       FROM quotations q
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.quotation_id = ?`,
      [quotationId]
    );
    if (!qRows.length) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });
    const q = qRows[0];
    const projectId = q.project_id;

    const metrics = await this.getProjectCompletionMetrics(projectId, null, quotationId);

    // Internal work costs (Timesheets = employee cost; labour_work_logs = labour/contractor cost)
    const [empCostRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(ts.cost), 0) AS total_cost, COALESCE(SUM(ts.working_hours), 0) AS total_hours
       FROM timesheets ts
       JOIN tasks t ON ts.task_id = t.task_id
       WHERE t.project_id = ? AND t.quotation_id = ? AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)`,
      [projectId, quotationId]
    ).catch(() => [[{ total_cost: 0, total_hours: 0 }]]);

    const [labCostRows]: any = await dbPool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN COALESCE(l.labour_type, 'direct') != 'contractor' AND l.contractor_id IS NULL THEN wl.amount ELSE 0 END), 0) AS labour_cost,
         COALESCE(SUM(CASE WHEN l.labour_type = 'contractor' OR l.contractor_id IS NOT NULL THEN wl.amount ELSE 0 END), 0) AS contractor_cost,
         COALESCE(SUM(CASE WHEN (l.labour_type = 'contractor' OR l.contractor_id IS NOT NULL) AND wl.payment_status = 'paid' THEN wl.amount ELSE 0 END), 0) AS contractor_paid
       FROM labour_work_logs wl
       LEFT JOIN labours l ON wl.labour_id = l.labour_id
       LEFT JOIN tasks t ON wl.task_id = t.task_id
       WHERE wl.project_id = ? AND (t.quotation_id = ? OR t.quotation_id IS NULL) AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)`,
      [projectId, quotationId]
    ).catch(() => [[{ labour_cost: 0, contractor_cost: 0, contractor_paid: 0 }]]);

    const [matCostRows]: any = await dbPool.query(
      `SELECT
         COALESCE(SUM(sl.qty_out * sl.rate), 0) AS consumed_cost
       FROM stock_ledger sl
       LEFT JOIN tasks t ON sl.task_id = t.task_id
       WHERE sl.project_id = ? AND (t.quotation_id = ? OR t.quotation_id IS NULL)`,
      [projectId, quotationId]
    ).catch(() => [[{ consumed_cost: 0 }]]);

    const [poRows]: any = await dbPool.query(
      `SELECT po.*, v.vendor_name
       FROM purchase_orders po
       LEFT JOIN vendors v ON po.vendor_id = v.vendor_id
       WHERE po.project_id = ? AND (po.is_deleted = 0 OR po.is_deleted IS NULL)
       ORDER BY po.po_id DESC LIMIT 30`,
      [projectId]
    ).catch(() => [[]]);

    const [supInvRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(si.total_amount), 0) AS billed, COALESCE(SUM(si.paid_amount), 0) AS paid
       FROM supplier_invoices si
       WHERE si.project_id = ? AND (si.is_deleted = 0 OR si.is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ billed: 0, paid: 0 }]]);

    const [surveys]: any = await dbPool.query(
      `SELECT ss.*, e.name AS conducted_by_name
       FROM site_surveys ss
       LEFT JOIN employees e ON ss.conducted_by = e.employee_id
       WHERE ss.project_id = ? AND (ss.quotation_id = ? OR ss.quotation_id IS NULL) AND (ss.is_deleted = 0 OR ss.is_deleted IS NULL)
       ORDER BY ss.survey_id DESC`,
      [projectId, quotationId]
    ).catch(() => [[]]);

    const [demands]: any = await dbPool.query(
      `SELECT d.*, c.customer_name, inv.invoice_number
       FROM discipline_demands d
       LEFT JOIN customers c ON d.customer_id = c.customer_id
       LEFT JOIN invoices inv ON d.invoice_id = inv.invoice_id
       WHERE d.quotation_id = ? AND d.is_deleted = 0
       ORDER BY d.demand_id DESC`,
      [quotationId]
    ).catch(() => [[]]);

    const [invoices]: any = await dbPool.query(
      `SELECT inv.*, c.customer_name,
              (
                COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) +
                COALESCE((SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id WHERE ra.invoice_id = inv.invoice_id AND COALESCE(crv.is_cancelled, 0) = 0), 0)
              ) AS paid_amount
       FROM invoices inv
       LEFT JOIN customers c ON inv.customer_id = c.customer_id
       WHERE inv.quotation_id = ? AND inv.status != 'cancelled'
       ORDER BY inv.invoice_id DESC`,
      [quotationId]
    ).catch(() => [[]]);

    const [voucherReceipts]: any = await dbPool.query(
      `SELECT crv.receipt_id, crv.receipt_number, crv.receipt_date AS payment_date,
              crv.payment_mode AS payment_method, crv.reference_number,
              COALESCE(ra.allocated_amount, crv.total_amount_received) AS amount,
              inv.invoice_id, inv.invoice_number, c.customer_name
       FROM customer_receipt_vouchers crv
       LEFT JOIN receipt_allocations ra ON ra.receipt_id = crv.receipt_id
       JOIN invoices inv ON COALESCE(ra.invoice_id, crv.invoice_id) = inv.invoice_id
       LEFT JOIN customers c ON inv.customer_id = c.customer_id
       WHERE inv.quotation_id = ? AND COALESCE(crv.is_cancelled, 0) = 0
       ORDER BY crv.receipt_date DESC, crv.receipt_id DESC`,
      [quotationId]
    ).catch(() => [[]]);

    const [legacyReceipts]: any = await dbPool.query(
      `SELECT ip.*, NULL AS receipt_id, NULL AS receipt_number, inv.invoice_number, c.customer_name
       FROM invoice_payments ip
       JOIN invoices inv ON ip.invoice_id = inv.invoice_id
       LEFT JOIN customers c ON inv.customer_id = c.customer_id
       WHERE inv.quotation_id = ?
       ORDER BY ip.payment_date DESC, ip.payment_id DESC`,
      [quotationId]
    ).catch(() => [[]]);

    const receipts = [...voucherReceipts, ...legacyReceipts];

    const quotationAmount = Number(q.subtotal_amount || 0);
    const discountAmount = Number(q.discount_amount || 0);
    const taxAmount = Number(q.tax_amount || 0);
    const grandTotal = Number(q.total_amount || 0);

    const empCost = Number(empCostRows[0]?.total_cost || 0);
    const labourCost = Number(labCostRows[0]?.labour_cost || 0);
    const contractorCost = Number(labCostRows[0]?.contractor_cost || 0);
    const contractorPaid = Number(labCostRows[0]?.contractor_paid || 0);
    const materialCost = Number(matCostRows[0]?.consumed_cost || 0) || Number(supInvRows[0]?.billed || 0);
    const supplierPaid = Number(supInvRows[0]?.paid || 0);
    const totalDirectCost = roundDecimal(empCost + labourCost + contractorCost + materialCost, 2);

    const demandedAmount = demands.filter((d: any) => d.status !== 'cancelled').reduce((s: number, d: any) => s + Number(d.grand_total || 0), 0);
    const invoicedAmount = invoices.filter((i: any) => !i.is_credit_note).reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
    const receivedAmount = invoices.filter((i: any) => !i.is_credit_note).reduce((s: number, i: any) => s + Number(i.paid_amount || 0), 0);
    const outstandingAmount = roundDecimal(Math.max(0, invoicedAmount - receivedAmount), 2);
    const unbilledAmount = roundDecimal(Math.max(0, grandTotal - invoicedAmount), 2);
    const completedWorkValue = roundDecimal((grandTotal * Number(metrics.certified_percent || metrics.reported_percent || 0)) / 100, 2);
    // Exact Vendor-Side P&L: Approved Contract Value - Actual Execution Cost
    const grossProfitLoss = roundDecimal(grandTotal - totalDirectCost, 2);
    const profitMarginPercent = grandTotal > 0 ? roundDecimal((grossProfitLoss / grandTotal) * 100, 2) : 0;

    // Vendor Slab Billing & Reconciliation (strictly from vendor_invoices & vendor_payments)
    const { QuotationVendorBillingRepository } = await import('../repositories/quotationVendorBilling.repository');
    const vendorBilling = await QuotationVendorBillingRepository.getQuotationVendorBilling(quotationId).catch(() => null);
    const vendorSlabs = vendorBilling?.slabs || [];
    const vendorSummary = vendorBilling?.summary || {
      approved_quotation_amount: roundDecimal(grandTotal, 2),
      total_slab_amount: 0,
      total_invoices_generated: 0,
      total_invoiced_amount: 0,
      total_vendor_paid: 0,
      total_outstanding: 0,
      paid_slabs_count: 0,
      partial_slabs_count: 0,
      pending_slabs_count: 0,
    };

    // Consolidated Project-Level Vendor P&L (original + extra approved quotations, no double counting)
    const [projQuotes]: any = await dbPool.query(
      `SELECT quotation_id, is_extra, total_amount, status
       FROM quotations
       WHERE project_id = ? AND is_deleted = 0 AND status != 'cancelled'`,
      [projectId]
    ).catch(() => [[]]);
    const approvedProjQuotes = (projQuotes || []).filter((pq: any) => pq.status === 'approved');
    const activeProjQuotes = approvedProjQuotes.length > 0 ? approvedProjQuotes : (projQuotes || []);
    const projOriginalVal = roundDecimal(
      activeProjQuotes.filter((pq: any) => !pq.is_extra).reduce((s: number, pq: any) => s + Number(pq.total_amount || 0), 0),
      2
    );
    const projExtraVal = roundDecimal(
      activeProjQuotes.filter((pq: any) => Boolean(pq.is_extra)).reduce((s: number, pq: any) => s + Number(pq.total_amount || 0), 0),
      2
    );
    const projTotalContractVal = roundDecimal(projOriginalVal + projExtraVal, 2);

    const [projEmpRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(cost), 0) AS c FROM timesheets WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ c: 0 }]]);
    const [projLabRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(amount), 0) AS c FROM labour_work_logs WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ c: 0 }]]);
    const [projMatRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(qty_out * rate), 0) AS c FROM stock_ledger WHERE project_id = ?`,
      [projectId]
    ).catch(() => [[{ c: 0 }]]);
    const projTotalActualCost = roundDecimal(
      Number(projEmpRows[0]?.c || 0) + Number(projLabRows[0]?.c || 0) + Number(projMatRows[0]?.c || 0),
      2
    );
    const projGrossProfit = roundDecimal(projTotalContractVal - projTotalActualCost, 2);
    const projMarginPct = projTotalContractVal > 0 ? roundDecimal((projGrossProfit / projTotalContractVal) * 100, 2) : 0;

    return {
      quotation: q,
      metrics,
      summary: {
        quotation_amount: roundDecimal(quotationAmount, 2),
        discount_amount: roundDecimal(discountAmount, 2),
        tax_amount: roundDecimal(taxAmount, 2),
        grand_total: roundDecimal(grandTotal, 2),
        planned_work_cost: roundDecimal(quotationAmount, 2),
        actual_employee_cost: roundDecimal(empCost, 2),
        actual_labour_cost: roundDecimal(labourCost, 2),
        actual_contractor_cost: roundDecimal(contractorCost, 2),
        contractor_paid: roundDecimal(contractorPaid, 2),
        contractor_pending: roundDecimal(Math.max(0, contractorCost - contractorPaid), 2),
        actual_material_cost: roundDecimal(materialCost, 2),
        supplier_paid: roundDecimal(supplierPaid, 2),
        total_direct_cost: totalDirectCost,
        completed_work_value: completedWorkValue,
        demanded_amount: roundDecimal(demandedAmount, 2),
        invoiced_amount: roundDecimal(invoicedAmount, 2),
        received_amount: roundDecimal(receivedAmount, 2),
        outstanding_amount: outstandingAmount,
        unbilled_amount: unbilledAmount,
        gross_profit_loss: grossProfitLoss,
        profit_margin_percent: profitMarginPercent,
      },
      vendor_pnl: {
        original_approved_amount: q.is_extra ? 0 : roundDecimal(grandTotal, 2),
        extra_approved_amount: q.is_extra ? roundDecimal(grandTotal, 2) : 0,
        total_approved_contract_value: roundDecimal(grandTotal, 2),
        actual_labour_and_contractor_cost: roundDecimal(labourCost + contractorCost, 2),
        actual_employee_cost: roundDecimal(empCost, 2),
        actual_material_cost: roundDecimal(materialCost, 2),
        total_actual_execution_cost: totalDirectCost,
        gross_profit: grossProfitLoss,
        profit_margin_percent: profitMarginPercent,
      },
      consolidated_project_pnl: {
        original_approved_amount: projOriginalVal,
        extra_approved_amount: projExtraVal,
        total_approved_contract_value: projTotalContractVal,
        total_actual_execution_cost: projTotalActualCost,
        gross_profit: projGrossProfit,
        profit_margin_percent: projMarginPct,
      },
      vendor_reconciliation: {
        approved_contract_value: roundDecimal(grandTotal, 2),
        vendor_invoiced_amount: vendorSummary.total_invoiced_amount,
        vendor_payments_recorded: vendorSummary.total_vendor_paid,
        vendor_outstanding: vendorSummary.total_outstanding,
        unbilled_contract_value: roundDecimal(Math.max(0, grandTotal - vendorSummary.total_invoiced_amount), 2),
      },
      vendor_slabs: vendorSlabs,
      vendor_invoices: vendorBilling?.vendor_invoices || [],
      vendor_payments: vendorBilling?.vendor_payments || [],
      vendor_summary: vendorSummary,
      surveys,
      demands,
      invoices,
      receipts,
      purchase_orders: poRows,
    };
  }

  /**
   * Returns slab schedule with cumulative threshold, eligibility, and payment status.
   */
  static async getQuotationSlabsStatus(quotationId: number, customerId?: number | null) {
    const [qRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [quotationId]);
    if (!qRows.length) throw new Error('Quotation not found');
    const quotation = qRows[0];
    const projectId = quotation.project_id;

    const metrics = await this.getProjectCompletionMetrics(projectId, customerId, quotationId);

    const [slabs]: any = await dbPool.query(
      `SELECT * FROM payment_slabs
       WHERE quotation_id = ? AND is_deleted = 0
       ORDER BY sort_order ASC, id ASC`,
      [quotationId]
    );

    let customerAgreement: any = null;
    if (customerId) {
      const [pcRows]: any = await dbPool.query(
        `SELECT pc.*, pa.allocation_code, pa.allocation_name
         FROM project_customers pc
         LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
         WHERE pc.project_id = ? AND pc.customer_id = ? AND pc.is_deleted = 0
         LIMIT 1`,
        [projectId, customerId]
      );
      if (pcRows.length) customerAgreement = pcRows[0];
    }

    const [demands]: any = await dbPool.query(
      `SELECT * FROM discipline_demands
       WHERE quotation_id = ? AND is_deleted = 0 AND status != 'cancelled'
       ${customerId ? 'AND customer_id = ?' : ''}`,
      customerId ? [quotationId, customerId] : [quotationId]
    );

    const [invoices]: any = await dbPool.query(
      `SELECT inv.*,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoices inv
       WHERE inv.quotation_id = ? AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)
       ${customerId ? 'AND inv.customer_id = ?' : ''}`,
      customerId ? [quotationId, customerId] : [quotationId]
    );

    let runningCum = 0;
    const today = new Date().toISOString().slice(0, 10);
    const baseTotal = customerAgreement ? Number(customerAgreement.agreement_value || 0) : Number(quotation.total_amount || 0);

    const enriched = slabs.map((s: any, idx: number) => {
      const pct = Number(s.percentage || 0);
      runningCum = roundDecimal(runningCum + pct, 2);
      const cumThreshold = s.cumulative_percent != null ? Number(s.cumulative_percent) : runningCum;
      const slabAmount = customerAgreement
        ? roundDecimal((baseTotal * pct) / 100, 2)
        : Number(s.calculated_amount || roundDecimal((baseTotal * pct) / 100, 2));

      const linkedDemand = demands.find((d: any) => Number(d.slab_id) === Number(s.id));
      const linkedInvoice = invoices.find((i: any) => Number(i.slab_id) === Number(s.id)) ||
        (linkedDemand?.invoice_id ? invoices.find((i: any) => Number(i.invoice_id) === Number(linkedDemand.invoice_id)) : null);

      const paidAmt = linkedInvoice ? Number(linkedInvoice.paid_amount || 0) : Number(s.paid_amount || 0);
      const invAmt = linkedInvoice ? Number(linkedInvoice.total_amount || 0) : slabAmount;

      const isAdvance = s.trigger_type === 'on_acceptance' || pct === 0;
      const effectiveCertified = Math.max(metrics.certified_percent, metrics.paid_percent || 0);
      const effectiveReported = Math.max(effectiveCertified, metrics.reported_percent || 0);
      const meetsThreshold = isAdvance || effectiveCertified >= cumThreshold - 0.01;
      const meetsWithoutSurvey = isAdvance || effectiveReported >= cumThreshold - 0.01;

      let computedStatus = 'Not due';
      let reason = isAdvance
        ? 'Advance / Acceptance slab'
        : meetsWithoutSurvey
          ? `Reported ${metrics.reported_percent}% >= ${cumThreshold}% (Verify survey or generate without survey)`
          : `Needs ${cumThreshold}% completion (Reported: ${metrics.reported_percent}%, Certified: ${metrics.certified_percent}%)`;

      if (linkedInvoice) {
        if (paidAmt >= invAmt - 0.01 && invAmt > 0) computedStatus = 'Paid';
        else if (paidAmt > 0) computedStatus = 'Partially paid';
        else if (linkedInvoice.due_date && String(linkedInvoice.due_date).slice(0, 10) < today) computedStatus = 'Overdue';
        else computedStatus = 'Invoiced';
        reason = `Invoice ${linkedInvoice.invoice_number}`;
      } else if (linkedDemand) {
        computedStatus = linkedDemand.survey_id ? 'Survey verified' : 'Demand raised';
        reason = `Demand ${linkedDemand.demand_number}`;
      } else if (meetsThreshold) {
        computedStatus = 'Eligible';
        reason = isAdvance ? 'Eligible on acceptance' : `Certified ${effectiveCertified}% >= ${cumThreshold}%`;
      }

      return {
        ...s,
        index: idx + 1,
        cumulative_percent: cumThreshold,
        computed_amount: slabAmount,
        paid_amount: roundDecimal(paidAmt, 2),
        is_eligible: !linkedDemand && !linkedInvoice && meetsThreshold,
        is_eligible_without_survey: !linkedDemand && !linkedInvoice && meetsWithoutSurvey,
        needs_survey: computedStatus !== 'Paid' && !linkedDemand && !linkedInvoice && !meetsThreshold,
        computed_status: computedStatus,
        eligibility_reason: reason,
        demand: linkedDemand || null,
        invoice: linkedInvoice || null,
      };
    });

    return {
      quotation,
      customer_agreement: customerAgreement,
      metrics,
      slabs: enriched,
    };
  }

  /**
   * Idempotent, transaction-locked demand creation from an eligible slab.
   */
  static async createDemandFromSlab(
    params: { quotation_id: number; slab_id: number; customer_id?: number | null; survey_id?: number | null; without_survey?: boolean },
    userId?: number
  ) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // Lock the slab row
      const [slabRows]: any = await conn.query(
        `SELECT * FROM payment_slabs WHERE id = ? AND quotation_id = ? FOR UPDATE`,
        [params.slab_id, params.quotation_id]
      );
      if (!slabRows.length) throw new Error('Payment slab not found for this quotation');
      const slab = slabRows[0];

      const [qRows]: any = await conn.query(
        `SELECT q.*, (SELECT pl.status FROM planning pl WHERE pl.quotation_id = q.quotation_id ORDER BY pl.id DESC LIMIT 1) AS planning_status
         FROM quotations q WHERE q.quotation_id = ?`,
        [params.quotation_id]
      );
      if (!qRows.length) throw new Error('Quotation not found');
      const quotation = qRows[0];
      if (quotation.status !== 'approved') {
        throw Object.assign(new Error(`Quotation ${quotation.quotation_code} is "${quotation.status}" and must be approved before raising demands.`), { statusCode: 400 });
      }
      if (quotation.planning_status && quotation.planning_status !== 'approved') {
        throw Object.assign(new Error(`Planning for quotation ${quotation.quotation_code} is "${quotation.planning_status}" and must be approved before raising demands.`), { statusCode: 400 });
      }
      const projectId = quotation.project_id;
      const targetCustomerId = params.customer_id || slab.customer_id || quotation.customer_id;

      // Idempotency check: return existing active demand if already raised for (quotation_id, slab_id, customer_id)
      const [existingDemands]: any = await conn.query(
        `SELECT * FROM discipline_demands
         WHERE quotation_id = ? AND slab_id = ? AND customer_id = ? AND is_deleted = 0 AND status != 'cancelled'
         LIMIT 1`,
        [params.quotation_id, params.slab_id, targetCustomerId]
      );
      if (existingDemands.length > 0) {
        await conn.commit();
        return { demand: existingDemands[0], idempotent: true };
      }

      // Compute cumulative threshold & verify certified completion
      const [allSlabs]: any = await conn.query(
        `SELECT id, percentage, sort_order FROM payment_slabs WHERE quotation_id = ? AND is_deleted = 0 ORDER BY sort_order ASC, id ASC`,
        [params.quotation_id]
      );
      let cumThreshold = 0;
      for (const s of allSlabs) {
        cumThreshold = roundDecimal(cumThreshold + Number(s.percentage || 0), 2);
        if (Number(s.id) === Number(params.slab_id)) break;
      }

      const metrics = await this.getProjectCompletionMetrics(projectId, targetCustomerId);
      const isAdvance = slab.trigger_type === 'on_acceptance' || Number(slab.percentage || 0) === 0;
      const allowReported = Boolean(params.without_survey) || !metrics.settings.require_survey_before_invoice;
      const effectivePct = allowReported
        ? Math.max(metrics.certified_percent, metrics.reported_percent, metrics.paid_percent || 0)
        : Math.max(metrics.certified_percent, metrics.paid_percent || 0);
      if (!isAdvance && effectivePct < cumThreshold - 0.01) {
        throw Object.assign(
          new Error(`Slab "${slab.slab_name}" is not yet eligible. Needs ${cumThreshold}% ${allowReported ? 'completed' : 'certified'} progress, currently ${effectivePct}%.`),
          { statusCode: 400 }
        );
      }

      // Determine slab gross base amount (single vs multi-customer)
      let baseGross = 0;
      let pcId: number | null = null;
      let allocId: number | null = null;
      if (params.customer_id) {
        const [pcRows]: any = await conn.query(
          `SELECT id, allocation_id, agreement_value, base_amount FROM project_customers
           WHERE project_id = ? AND customer_id = ? AND is_deleted = 0 LIMIT 1`,
          [projectId, params.customer_id]
        );
        if (pcRows.length > 0) {
          pcId = pcRows[0].id;
          allocId = pcRows[0].allocation_id;
          const agreedBase = Number(pcRows[0].base_amount || pcRows[0].agreement_value || 0);
          baseGross = roundDecimal((agreedBase * Number(slab.percentage || 0)) / 100, 2);
        }
      }
      if (baseGross <= 0) {
        const qSub = Number(quotation.subtotal_amount || quotation.total_amount || 0);
        baseGross = slab.base_amount != null
          ? Number(slab.base_amount)
          : roundDecimal((qSub * Number(slab.percentage || 0)) / 100, 2);
      }

      const [qTaxes]: any = await conn.query(
        `SELECT qt.*, t.cgst_percentage, t.sgst_percentage, t.is_split, t.country_id
         FROM quotation_taxes qt LEFT JOIN taxes t ON qt.tax_id = t.tax_id WHERE qt.quotation_id = ?`,
        [params.quotation_id]
      );
      const [custRows]: any = await conn.query(`SELECT * FROM customers WHERE customer_id = ?`, [targetCustomerId]);
      const [curRows]: any = await conn.query(`SELECT currency_code FROM currencies WHERE currency_id = ?`, [quotation.currency_id || 1]);
      const curCode = curRows[0]?.currency_code || 'AED';

      const calc = InvoiceService.resolveQuotationFinancials({
        quotation,
        qTaxes,
        customer: custRows[0] || {},
        eligibleGrossAmount: baseGross,
        currency: curCode,
      });

      const demandNumber = `DMD-${new Date().toISOString().slice(0, 7).replace('-', '')}-${Date.now().toString().slice(-4)}`;
      const surveyId = params.without_survey ? null : (params.survey_id || metrics.latest_verified_survey?.survey_id || null);
      const demandTypeVal = params.without_survey ? 'receipt_demand' : 'survey_completion_demand';

      const [ins]: any = await conn.query(
        `INSERT INTO discipline_demands (
          demand_number, project_id, project_customer_id, allocation_id, customer_id, quotation_id,
          slab_id, certified_percent, survey_id, demand_type, is_extra, extra_reason,
          basic_value, discount_amount, discount_percentage, taxable_amount,
          tax_percentage, tax_name, tax_type, gst_tax_amount, foreign_tax_amount, total_tax_amount,
          grand_total, now_pay_amount, pending_balance_amount, currency_id,
          work_description, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
        [
          demandNumber, projectId, pcId, allocId, targetCustomerId, params.quotation_id,
          params.slab_id, effectivePct, surveyId, demandTypeVal,
          quotation.is_extra ? 1 : 0, quotation.extra_reason || null,
          calc.gross_amount, calc.discount_amount, calc.discount_percentage, calc.taxable_amount,
          calc.tax_rate, calc.tax_name, calc.tax_type,
          (calc.cgst_amount || 0) + (calc.sgst_amount || 0) + (calc.igst_amount || 0),
          calc.foreign_tax_amount || 0, calc.tax_amount,
          calc.grand_total, calc.grand_total, calc.grand_total, quotation.currency_id || 1,
          `${slab.slab_name} (${slab.percentage}% @ ${effectivePct}% ${params.without_survey ? 'reported' : 'certified'})`,
          userId || null,
        ]
      );
      const demandId = ins.insertId;

      await conn.query(
        `INSERT INTO discipline_demand_items (demand_id, item_name, description, unit, approved_quantity, approved_rate, amount, completion_percentage)
         VALUES (?, ?, ?, 'Milestone', 1, ?, ?, ?)`,
        [demandId, slab.slab_name, `${slab.percentage}% Milestone`, calc.gross_amount, calc.gross_amount, metrics.certified_percent]
      );

      await conn.query(
        `INSERT INTO project_billing_events (project_id, quotation_id, slab_id, customer_id, event_type, certified_percent, reported_percent, amount, details, created_by)
         VALUES (?, ?, ?, ?, 'DEMAND_CREATED', ?, ?, ?, ?, ?)`,
        [projectId, params.quotation_id, params.slab_id, targetCustomerId, metrics.certified_percent, metrics.reported_percent, calc.grand_total, `Demand ${demandNumber} raised for slab ${slab.slab_name}`, userId || null]
      );

      await conn.commit();
      return { demand: { demand_id: demandId, demand_number: demandNumber, grand_total: calc.grand_total }, idempotent: false };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Generates individual demands for all currently eligible slabs of a quotation (or all approved quotations in a project when quotationId is 0/omitted).
   */
  static async generateAllEligibleDemands(projectId: number, quotationId?: number | null, customerId?: number | null, userId?: number) {
    const targetQuotationIds: number[] = [];
    if (quotationId && Number(quotationId) > 0) {
      targetQuotationIds.push(Number(quotationId));
    } else {
      const summary = await this.getProjectQuotationsSummary(projectId);
      for (const q of summary.approved_quotations || []) {
        targetQuotationIds.push(Number(q.quotation_id));
      }
    }

    const created: any[] = [];
    for (const qId of targetQuotationIds) {
      const statusData = await this.getQuotationSlabsStatus(qId, customerId);
      const eligible = statusData.slabs.filter((s: any) => s.is_eligible);
      for (const s of eligible) {
        const res = await this.createDemandFromSlab({ quotation_id: qId, slab_id: s.id, customer_id: customerId }, userId);
        created.push(res);
      }
    }
    return { generated_count: created.length, results: created };
  }

  /**
   * Returns consolidated Payment Slabs across ALL approved (and planning-approved) quotations for a project.
   * Pending/unapproved quotations or unapproved planning quotations are excluded from billing slabs and returned separately.
   */
  static async getProjectAllSlabsStatus(projectId: number, customerId?: number | null) {
    const summary = await this.getProjectQuotationsSummary(projectId);
    const approvedQuotations = summary.approved_quotations || [];
    const pendingQuotations = summary.pending_quotations || [];

    const quotationGroups: any[] = [];
    const allSlabs: any[] = [];

    for (const q of approvedQuotations) {
      const statusData = await this.getQuotationSlabsStatus(q.quotation_id, customerId);
      const taggedSlabs = (statusData.slabs || []).map((s: any) => ({
        ...s,
        quotation_id: q.quotation_id,
        quotation_code: q.quotation_code,
        is_extra: Boolean(q.is_extra),
        extra_reason: q.extra_reason || null,
        quotation_total: Number(q.total_amount || 0),
      }));

      quotationGroups.push({
        quotation_id: q.quotation_id,
        quotation_code: q.quotation_code,
        is_extra: Boolean(q.is_extra),
        extra_reason: q.extra_reason || null,
        total_amount: Number(q.total_amount || 0),
        status: q.status,
        planning_status: q.planning_status || null,
        slabs: taggedSlabs,
      });

      allSlabs.push(...taggedSlabs);
    }

    return {
      metrics: summary.metrics,
      totals: summary.totals,
      approved_quotations: approvedQuotations,
      pending_quotations: pendingQuotations,
      quotation_groups: quotationGroups,
      slabs: allSlabs,
    };
  }

  /**
   * Verifies a site survey and records the certified completion percentage.
   */
  static async verifySiteSurvey(surveyId: number, certifiedPercent: number, userId?: number) {
    if (certifiedPercent < 0 || certifiedPercent > 100) {
      throw new Error('Certified percentage must be between 0 and 100');
    }
    const [rows]: any = await dbPool.query(`SELECT * FROM site_surveys WHERE survey_id = ?`, [surveyId]);
    if (!rows.length) throw new Error('Site survey not found');
    const survey = rows[0];

    const metrics = await this.getProjectCompletionMetrics(survey.project_id, survey.customer_id, survey.quotation_id);
    if (certifiedPercent < (metrics.paid_percent || 0) - 0.01) {
      throw Object.assign(
        new Error(`Certified completion (${certifiedPercent}%) cannot be less than already-paid completed work (${metrics.paid_percent}%).`),
        { statusCode: 400 }
      );
    }

    await dbPool.query(
      `UPDATE site_surveys SET status = 'verified', certified_percent = ?, verified_by = ?, verified_at = NOW() WHERE survey_id = ?`,
      [roundDecimal(certifiedPercent, 2), userId || null, surveyId]
    );

    await dbPool.query(
      `INSERT INTO project_billing_events (project_id, event_type, certified_percent, details, created_by)
       VALUES (?, 'SURVEY_VERIFIED', ?, ?, ?)`,
      [survey.project_id, roundDecimal(certifiedPercent, 2), `Survey ${survey.survey_code} verified at ${certifiedPercent}%`, userId || null]
    );

    return { survey_id: surveyId, certified_percent: roundDecimal(certifiedPercent, 2), status: 'verified' };
  }

  /**
   * Creates an invoice from a demand with optional invoice_template_id and survey_template_id.
   */
  static async createInvoiceFromDemandWithTemplates(
    demandId: number,
    opts: { invoice_template_id?: number; survey_template_id?: number; survey_template_ids?: number[]; with_survey?: boolean },
    userId?: number
  ) {
    const demandSvc = new DemandService();
    const demand: any = await demandSvc.getDemandById(demandId);
    if (!demand) throw new Error('Demand not found');

    const [projRows]: any = await dbPool.query(`SELECT require_survey_before_invoice FROM projects WHERE project_id = ?`, [demand.project_id]);
    const reqSurvey = projRows[0]?.require_survey_before_invoice !== 0 && opts.with_survey !== false && demand.demand_type !== 'receipt_demand';
    if (reqSurvey && !demand.survey_id) {
      const metrics = await this.getProjectCompletionMetrics(demand.project_id, demand.customer_id);
      if (!metrics.latest_verified_survey && (metrics.paid_percent || 0) <= 0) {
        throw Object.assign(new Error('A verified site survey is required before generating an invoice with survey for this project.'), { statusCode: 400 });
      }
      if (metrics.latest_verified_survey) {
        await dbPool.query(`UPDATE discipline_demands SET survey_id = ? WHERE demand_id = ?`, [metrics.latest_verified_survey.survey_id, demandId]);
      }
    }

    const invRes = await demandSvc.generateInvoiceForDemand(demandId, userId);
    const invoiceId = invRes.invoice_id;
    const srvIdsJson = Array.isArray(opts.survey_template_ids) && opts.survey_template_ids.length > 0
      ? JSON.stringify(opts.survey_template_ids)
      : opts.survey_template_id ? JSON.stringify([opts.survey_template_id]) : null;
    const primarySrvTplId = opts.survey_template_id || (Array.isArray(opts.survey_template_ids) && opts.survey_template_ids[0]) || null;

    // Check if project/quotation is Materials module for mandatory template enforcement
    const [modRows]: any = await dbPool.query(
      `SELECT (SELECT quotation_type FROM quotations WHERE quotation_id = ? LIMIT 1) AS q_type,
              (SELECT module_type FROM project_modules WHERE project_id = ? AND module_type = 'materials' LIMIT 1) AS pm_type`,
      [demand.quotation_id || 0, demand.project_id]
    );
    const isMaterialsProj = modRows[0]?.q_type === 'materials' || modRows[0]?.pm_type === 'materials';

    let resolvedInvTpl: any = null;
    if (opts.invoice_template_id) {
      const [tplRows]: any = await dbPool.query(
        `SELECT * FROM invoice_templates WHERE template_id = ? AND is_active = 1 LIMIT 1`,
        [opts.invoice_template_id]
      );
      resolvedInvTpl = tplRows[0] || null;
      if (isMaterialsProj && !resolvedInvTpl) {
        throw Object.assign(new Error('Selected Invoice Template is missing or inactive. Please select an active Invoice Template.'), { statusCode: 400 });
      }
    } else if (isMaterialsProj) {
      const [tplRows]: any = await dbPool.query(
        `SELECT * FROM invoice_templates
         WHERE is_active = 1 AND document_type = 'invoice' AND (module_type = 'materials' OR module_type = 'all')
         ORDER BY (module_type = 'materials') DESC, is_default DESC, template_id ASC LIMIT 1`
      );
      resolvedInvTpl = tplRows[0] || null;
      if (!resolvedInvTpl) {
        throw Object.assign(new Error('No active Customer Invoice Template found for Materials. Please configure one first.'), { statusCode: 400 });
      }
    }

    if (resolvedInvTpl) {
      await dbPool.query(
        `UPDATE invoices SET template_id = ?, template_version = ?, template_snapshot = ?, survey_template_id = ?, survey_template_ids = COALESCE(?, survey_template_ids), slab_id = COALESCE(slab_id, ?), is_extra = ?, extra_reason = ? WHERE invoice_id = ?`,
        [resolvedInvTpl.template_id, resolvedInvTpl.template_version || 1, JSON.stringify(resolvedInvTpl), primarySrvTplId, srvIdsJson, demand.slab_id || null, demand.is_extra ? 1 : 0, demand.extra_reason || null, invoiceId]
      );
    } else if (primarySrvTplId || srvIdsJson || demand.slab_id || demand.is_extra) {
      await dbPool.query(
        `UPDATE invoices SET survey_template_id = COALESCE(?, survey_template_id), survey_template_ids = COALESCE(?, survey_template_ids), slab_id = COALESCE(slab_id, ?), is_extra = ?, extra_reason = ? WHERE invoice_id = ?`,
        [primarySrvTplId, srvIdsJson, demand.slab_id || null, demand.is_extra ? 1 : 0, demand.extra_reason || null, invoiceId]
      );
    }

    if (demand.slab_id) {
      await dbPool.query(
        `UPDATE payment_slabs SET is_invoiced = 1, invoiced_at = NOW(), status = 'billed' WHERE id = ?`,
        [demand.slab_id]
      );
    }

    await dbPool.query(
      `INSERT INTO project_billing_events (project_id, quotation_id, slab_id, customer_id, event_type, amount, details, created_by)
       VALUES (?, ?, ?, ?, 'INVOICE_GENERATED', ?, ?, ?)`,
      [demand.project_id, demand.quotation_id || null, demand.slab_id || null, demand.customer_id, invRes.total_amount || demand.grand_total, `Invoice #${invRes.invoice_number} generated from demand ${demand.demand_number}`, userId || null]
    );

    return invRes;
  }

  /**
   * Creates an Extra Quotation (variation / additional work) linked to parent quotation.
   */
  static async createExtraQuotation(
    parentQuotationId: number,
    data: { extra_reason: string; subtotal_amount: number; tax_percentage?: number; slab_name?: string; disciplines?: any[] },
    userId?: number
  ) {
    if (!data.extra_reason || !data.extra_reason.trim()) {
      throw new Error('Mandatory extra_reason is required for an extra quotation');
    }
    const [pRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [parentQuotationId]);
    if (!pRows.length) throw new Error('Parent quotation not found');
    const parent = pRows[0];

    const sub = roundDecimal(Number(data.subtotal_amount || 0), 2);
    if (sub <= 0) throw new Error('Extra quotation amount must be greater than 0');
    const taxPct = data.tax_percentage !== undefined ? Number(data.tax_percentage) : Number(parent.tax_percentage || 0);
    const taxAmt = roundDecimal((sub * taxPct) / 100, 2);
    const total = roundDecimal(sub + taxAmt, 2);
    const code = `${parent.quotation_code}-EXT-${Date.now().toString().slice(-4)}`;

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [ins]: any = await conn.query(
        `INSERT INTO quotations (
          quotation_code, customer_id, project_id, quotation_date, currency_id,
          quotation_type, costing_type, subtotal_amount, discount_amount, tax_percentage, tax_amount, total_amount,
          status, is_extra, parent_quotation_id, extra_reason, created_by
        ) VALUES (?, ?, ?, CURDATE(), ?, ?, ?, ?, 0, ?, ?, ?, 'approved', 1, ?, ?, ?)`,
        [code, parent.customer_id, parent.project_id, parent.currency_id, parent.quotation_type, parent.costing_type, sub, taxPct, taxAmt, total, parentQuotationId, data.extra_reason.trim(), userId || null]
      );
      const extraQId = ins.insertId;

      await conn.query(
        `INSERT INTO payment_slabs (quotation_id, project_id, customer_id, slab_name, percentage, cumulative_percent, calculated_amount, trigger_type, sort_order, status)
         VALUES (?, ?, ?, ?, 100.00, 100.00, ?, 'on_acceptance', 1, 'pending')`,
        [extraQId, parent.project_id, parent.customer_id, data.slab_name || `Extra Work: ${data.extra_reason.trim().slice(0, 60)}`, total]
      );

      await conn.commit();
      return { quotation_id: extraQId, quotation_code: code, total_amount: total, is_extra: true, extra_reason: data.extra_reason.trim() };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Creates an Extra Work Invoice directly for an Extra Quotation (requires extra_reason).
   */
  static async createExtraInvoice(
    data: { quotation_id: number; amount: number; extra_reason: string; invoice_template_id?: number; customer_id?: number },
    userId?: number
  ) {
    if (!data.extra_reason || !data.extra_reason.trim()) {
      throw new Error('Reason is required for Extra Work invoices');
    }
    const [qRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [data.quotation_id]);
    if (!qRows.length) throw new Error('Extra quotation not found');
    const q = qRows[0];

    const sub = roundDecimal(Number(data.amount || q.subtotal_amount || 0), 2);
    const taxPct = Number(q.tax_percentage || 0);
    const taxAmt = roundDecimal((sub * taxPct) / 100, 2);
    const total = roundDecimal(sub + taxAmt, 2);
    const invNum = `INV-EXT-${Date.now().toString().slice(-6)}`;

    let tplSnapshot: any = null;
    if (data.invoice_template_id) {
      const [tRows]: any = await dbPool.query(`SELECT * FROM invoice_templates WHERE template_id = ?`, [data.invoice_template_id]);
      if (tRows.length) tplSnapshot = JSON.stringify(tRows[0]);
    }

    const [ins]: any = await dbPool.query(
      `INSERT INTO invoices (
        invoice_number, customer_id, project_id, quotation_id, currency_id,
        invoice_date, due_date, gross_amount, taxable_amount, subtotal_amount, tax_rate, tax_amount, total_amount,
        invoice_type, is_extra, extra_reason, template_id, template_snapshot, status, created_by
      ) VALUES (?, ?, ?, ?, ?, CURDATE(), DATE_ADD(CURDATE(), INTERVAL 30 DAY), ?, ?, ?, ?, ?, ?, 'combined', 1, ?, ?, ?, 'approved', ?)`,
      [invNum, data.customer_id || q.customer_id, q.project_id, q.quotation_id, q.currency_id || 1, sub, sub, sub, taxPct, taxAmt, total, data.extra_reason.trim(), data.invoice_template_id || null, tplSnapshot, userId || null]
    );

    return { invoice_id: ins.insertId, invoice_number: invNum, total_amount: total, is_extra: true, extra_reason: data.extra_reason.trim() };
  }

  /**
   * Consolidated Project Overview Summary (Quotations + Disciplines + Labour/Contractor + Materials + P&L)
   */
  static async getProjectOverviewSummary(projectId: number) {
    const baseSummary = await this.getProjectQuotationsSummary(projectId);

    // Consolidated Disciplines across approved (and planning-approved) project quotations
    const [disciplines]: any = await dbPool.query(
      `SELECT qd.*, q.quotation_code,
              (SELECT COUNT(*) FROM tasks t WHERE (t.quotation_discipline_id = qd.id OR (t.quotation_id = qd.quotation_id AND t.discipline_id = qd.discipline_id)) AND (t.is_deleted = 0 OR t.is_deleted IS NULL)) AS task_count,
              COALESCE((SELECT AVG(t.progress_percentage) FROM tasks t WHERE (t.quotation_discipline_id = qd.id OR (t.quotation_id = qd.quotation_id AND t.discipline_id = qd.discipline_id)) AND (t.is_deleted = 0 OR t.is_deleted IS NULL)), qd.progress_percentage, 0) AS reported_progress,
              COALESCE((SELECT SUM(ts.working_hours) FROM timesheets ts JOIN tasks t ON ts.task_id = t.task_id WHERE (t.quotation_discipline_id = qd.id OR (t.quotation_id = qd.quotation_id AND t.discipline_id = qd.discipline_id)) AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)), 0) AS actual_hours,
              COALESCE((SELECT SUM(ts.cost) FROM timesheets ts JOIN tasks t ON ts.task_id = t.task_id WHERE (t.quotation_discipline_id = qd.id OR (t.quotation_id = qd.quotation_id AND t.discipline_id = qd.discipline_id)) AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)), 0) AS actual_cost
       FROM quotation_disciplines qd
       JOIN quotations q ON qd.quotation_id = q.quotation_id
       WHERE q.project_id = ? AND q.is_deleted = 0 AND q.status = 'approved'
         AND NOT EXISTS (SELECT 1 FROM planning pl WHERE pl.quotation_id = q.quotation_id AND pl.id = (SELECT MAX(p2.id) FROM planning p2 WHERE p2.quotation_id = q.quotation_id) AND pl.status != 'approved')
         AND qd.status = 'active'
       ORDER BY q.quotation_id ASC, qd.id ASC`,
      [projectId]
    ).catch(() => [[]]);

    // Consolidated Labour & Contractors across approved project quotations
    const [labours]: any = await dbPool.query(
      `SELECT qwl.*, q.quotation_code, COALESCE(l.name, v.vendor_name) AS contractor_name
       FROM quotation_wbs_labour qwl
       JOIN quotations q ON qwl.quotation_id = q.quotation_id
       LEFT JOIN labours l ON qwl.contractor_id = l.labour_id
       LEFT JOIN vendors v ON qwl.contractor_id = v.vendor_id
       WHERE q.project_id = ? AND q.is_deleted = 0 AND q.status = 'approved'
         AND NOT EXISTS (SELECT 1 FROM planning pl WHERE pl.quotation_id = q.quotation_id AND pl.id = (SELECT MAX(p2.id) FROM planning p2 WHERE p2.quotation_id = q.quotation_id) AND pl.status != 'approved')
       ORDER BY q.quotation_id ASC, qwl.id ASC`,
      [projectId]
    ).catch(() => [[]]);

    // Consolidated Materials across approved project quotations
    const [materials]: any = await dbPool.query(
      `SELECT qwm.*, q.quotation_code,
              COALESCE((SELECT SUM(pm.received_quantity) FROM project_materials pm WHERE pm.project_id = q.project_id AND pm.material_id = qwm.material_id), 0) AS received_qty,
              COALESCE((SELECT SUM(pm.used_quantity) FROM project_materials pm WHERE pm.project_id = q.project_id AND pm.material_id = qwm.material_id), 0) AS consumed_qty
       FROM quotation_wbs_material qwm
       JOIN quotations q ON qwm.quotation_id = q.quotation_id
       WHERE q.project_id = ? AND q.is_deleted = 0 AND q.status = 'approved'
         AND NOT EXISTS (SELECT 1 FROM planning pl WHERE pl.quotation_id = q.quotation_id AND pl.id = (SELECT MAX(p2.id) FROM planning p2 WHERE p2.quotation_id = q.quotation_id) AND pl.status != 'approved')
       ORDER BY q.quotation_id ASC, qwm.id ASC`,
      [projectId]
    ).catch(() => [[]]);

    // Financial aggregates
    const [demRows]: any = await dbPool.query(
      `SELECT COUNT(*) AS cnt, COALESCE(SUM(grand_total), 0) AS total_demanded FROM discipline_demands WHERE project_id = ? AND is_deleted = 0 AND status != 'cancelled'`,
      [projectId]
    ).catch(() => [[{ cnt: 0, total_demanded: 0 }]]);

    const [invRows]: any = await dbPool.query(
      `SELECT COUNT(*) AS cnt,
              COALESCE(SUM(total_amount), 0) AS total_invoiced,
              COALESCE(SUM((SELECT COALESCE(SUM(ip.amount), 0) FROM invoice_payments ip WHERE ip.invoice_id = invoices.invoice_id)), 0) AS total_received
       FROM invoices WHERE project_id = ? AND status != 'cancelled' AND (is_credit_note = 0 OR is_credit_note IS NULL)`,
      [projectId]
    ).catch(() => [[{ cnt: 0, total_invoiced: 0, total_received: 0 }]]);

    const [empRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(cost), 0) AS emp_cost FROM timesheets WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ emp_cost: 0 }]]);

    const [wlRows]: any = await dbPool.query(
      `SELECT
         COALESCE(SUM(CASE WHEN COALESCE(l.labour_type, 'direct') != 'contractor' AND l.contractor_id IS NULL THEN wl.amount ELSE 0 END), 0) AS labour_cost,
         COALESCE(SUM(CASE WHEN l.labour_type = 'contractor' OR l.contractor_id IS NOT NULL THEN wl.amount ELSE 0 END), 0) AS contractor_cost,
         COALESCE(SUM(CASE WHEN (l.labour_type = 'contractor' OR l.contractor_id IS NOT NULL) AND wl.payment_status = 'paid' THEN wl.amount ELSE 0 END), 0) AS contractor_paid
       FROM labour_work_logs wl
       LEFT JOIN labours l ON wl.labour_id = l.labour_id
       WHERE wl.project_id = ? AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ labour_cost: 0, contractor_cost: 0, contractor_paid: 0 }]]);

    const [supRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(total_amount), 0) AS sup_billed, COALESCE(SUM(paid_amount), 0) AS sup_paid
       FROM supplier_invoices WHERE project_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [projectId]
    ).catch(() => [[{ sup_billed: 0, sup_paid: 0 }]]);

    const origVal = Number(baseSummary.totals.original_total || 0);
    const extraVal = Number(baseSummary.totals.extras_total || 0);
    const grandVal = Number(baseSummary.totals.combined_total || 0);
    const totalInvoiced = Number(invRows[0]?.total_invoiced || 0);
    const totalReceived = Number(invRows[0]?.total_received || 0);
    const empCost = Number(empRows[0]?.emp_cost || 0);
    const labourCost = Number(wlRows[0]?.labour_cost || 0);
    const contractorCost = Number(wlRows[0]?.contractor_cost || 0);
    const contractorPaid = Number(wlRows[0]?.contractor_paid || 0);
    const supBilled = Number(supRows[0]?.sup_billed || 0);
    const supPaid = Number(supRows[0]?.sup_paid || 0);
    const totalActualCost = roundDecimal(empCost + labourCost + contractorCost + supBilled, 2);
    const certPct = Number(baseSummary.metrics.certified_percent || 0);

    return {
      ...baseSummary,
      disciplines,
      labours,
      materials,
      financials: {
        total_quotations: (baseSummary.approved_quotations || []).length,
        original_quotations: (baseSummary.approved_quotations || []).filter((q: any) => !q.is_extra).length,
        extra_quotations: (baseSummary.approved_quotations || []).filter((q: any) => q.is_extra).length,
        original_contract_value: origVal,
        approved_extra_value: extraVal,
        grand_total_value: grandVal,
        completed_work_value: roundDecimal((grandVal * certPct) / 100, 2),
        total_demands_count: Number(demRows[0]?.cnt || 0),
        total_demanded: roundDecimal(Number(demRows[0]?.total_demanded || 0), 2),
        total_invoices_count: Number(invRows[0]?.cnt || 0),
        total_invoiced: roundDecimal(totalInvoiced, 2),
        total_received: roundDecimal(totalReceived, 2),
        total_outstanding: roundDecimal(Math.max(0, totalInvoiced - totalReceived), 2),
        unbilled_eligible: roundDecimal(Math.max(0, ((grandVal * certPct) / 100) - totalInvoiced), 2),
        employee_cost: roundDecimal(empCost, 2),
        labour_cost: roundDecimal(labourCost, 2),
        contractor_cost: roundDecimal(contractorCost, 2),
        contractor_payables: roundDecimal(Math.max(0, contractorCost - contractorPaid), 2),
        material_cost: roundDecimal(supBilled, 2),
        supplier_payables: roundDecimal(Math.max(0, supBilled - supPaid), 2),
        total_actual_cost: totalActualCost,
        internal_paid: roundDecimal(contractorPaid + supPaid, 2),
        gross_profit_loss: roundDecimal((totalInvoiced > 0 ? totalInvoiced : grandVal) - totalActualCost, 2),
      },
    };
  }

  /**
   * Configure/Update Payment Slabs for a quotation (must sum to 100%; protects already-billed slabs)
   */
  static async saveQuotationSlabs(quotationId: number, slabsInput: Array<{ id?: number; slab_name: string; percentage: number; cumulative_percent?: number; trigger_type?: string; description?: string }>) {
    if (!Array.isArray(slabsInput) || slabsInput.length === 0) {
      throw Object.assign(new Error('At least one payment slab is required'), { statusCode: 400 });
    }
    const totalPct = roundDecimal(slabsInput.reduce((s, x) => s + Number(x.percentage || 0), 0), 2);
    if (Math.abs(totalPct - 100) > 0.01) {
      throw Object.assign(new Error(`Payment slab percentages must total exactly 100% (currently ${totalPct}%)`), { statusCode: 400 });
    }

    const [qRows]: any = await dbPool.query(`SELECT quotation_id, project_id, total_amount FROM quotations WHERE quotation_id = ?`, [quotationId]);
    if (!qRows.length) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });
    const quotation = qRows[0];

    const [billedSlabs]: any = await dbPool.query(
      `SELECT DISTINCT slab_id FROM discipline_demands WHERE quotation_id = ? AND is_deleted = 0 AND status != 'cancelled' AND slab_id IS NOT NULL`,
      [quotationId]
    );
    if (billedSlabs.length > 0) {
      throw Object.assign(new Error('Cannot overwrite slabs after demands/invoices have been generated. Use an Extra Quotation or Amendment.'), { statusCode: 409 });
    }

    await dbPool.query(`UPDATE payment_slabs SET is_deleted = 1 WHERE quotation_id = ?`, [quotationId]);
    let cum = 0;
    for (let i = 0; i < slabsInput.length; i++) {
      const s = slabsInput[i];
      const pct = roundDecimal(Number(s.percentage || 0), 2);
      cum = roundDecimal(cum + pct, 2);
      const cumThresh = s.cumulative_percent != null ? Number(s.cumulative_percent) : cum;
      const calcAmt = roundDecimal((Number(quotation.total_amount || 0) * pct) / 100, 2);
      await dbPool.query(
        `INSERT INTO payment_slabs (project_id, quotation_id, slab_name, percentage, cumulative_percent, calculated_amount, trigger_type, sort_order, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`,
        [quotation.project_id, quotationId, s.slab_name?.trim() || `Milestone ${i + 1}`, pct, cumThresh, calcAmt, s.trigger_type || 'completion_percent', i + 1]
      );
    }

    return this.getQuotationSlabsStatus(quotationId);
  }

  /**
   * Record Vendor/Contractor payout against a Vendor Quotation Payment Slab (Tab 1: Vendor Execution Side)
   */
  static async recordVendorSlabPayment(
    quotationId: number,
    slabId: number,
    data: { amount: number; payment_ref?: string; remarks?: string },
    userId?: number
  ) {
    const payAmt = roundDecimal(Number(data.amount || 0), 2);
    if (payAmt <= 0) throw Object.assign(new Error('Vendor payment amount must be greater than 0'), { statusCode: 400 });

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [rows]: any = await conn.query(
        `SELECT * FROM payment_slabs WHERE id = ? AND quotation_id = ? AND is_deleted = 0 FOR UPDATE`,
        [slabId, quotationId]
      );
      if (!rows.length) throw Object.assign(new Error('Vendor quotation slab not found'), { statusCode: 404 });
      const slab = rows[0];
      const slabTotal = Number(slab.calculated_amount || slab.fixed_amount || 0);
      const currentPaid = Number(slab.vendor_paid_amount || 0);
      const nextPaid = roundDecimal(currentPaid + payAmt, 2);
      if (slabTotal > 0 && nextPaid > slabTotal + 0.01) {
        throw Object.assign(new Error(`Payment exceeds slab amount (${slabTotal}). Remaining: ${roundDecimal(slabTotal - currentPaid, 2)}`), { statusCode: 400 });
      }

      await conn.query(
        `UPDATE payment_slabs
         SET vendor_paid_amount = ?, vendor_paid_at = NOW(), vendor_payment_ref = ?, vendor_payment_remarks = ?
         WHERE id = ?`,
        [nextPaid, data.payment_ref || null, data.remarks || null, slabId]
      );

      await conn.query(
        `INSERT INTO project_billing_events (project_id, quotation_id, slab_id, customer_id, event_type, amount, details, created_by)
         VALUES (?, ?, ?, ?, 'VENDOR_SLAB_PAID', ?, ?, ?)`,
        [slab.project_id, quotationId, slabId, slab.customer_id || null, payAmt, `Vendor payout on slab "${slab.slab_name}" (${data.payment_ref || 'No Ref'})`, userId || null]
      ).catch(() => {});

      await conn.commit();
      return { slab_id: slabId, vendor_paid_amount: nextPaid, slab_total: slabTotal };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Customer-Side Project-Level Payment Terms (100% schedule, independent of vendor quotation slabs)
   */
  static async getProjectCustomerSlabsStatus(projectId: number, customerId?: number | null) {
    const metrics = await this.getProjectCompletionMetrics(projectId, customerId);
    const summary = await this.getProjectQuotationsSummary(projectId);
    const [projRows]: any = await dbPool.query(`SELECT project_id, customer_id, budget_amount, country_id, customer_management_type FROM projects WHERE project_id = ?`, [projectId]);
    const project = projRows[0] || {};

    let customerAgreement: any = null;
    if (customerId) {
      const [pcRows]: any = await dbPool.query(
        `SELECT pc.*, c.customer_name, c.country_id
         FROM project_customers pc
         JOIN customers c ON pc.customer_id = c.customer_id
         WHERE pc.project_id = ? AND pc.customer_id = ? AND pc.is_deleted = 0
         LIMIT 1`,
        [projectId, customerId]
      );
      if (pcRows.length) customerAgreement = pcRows[0];
    }

    const baseTotal = customerAgreement
      ? Number(customerAgreement.agreement_value || 0)
      : Number(summary.totals.combined_total || project.budget_amount || 0);

    const [slabs]: any = await dbPool.query(
      `SELECT * FROM payment_slabs
       WHERE project_id = ? AND scope_type = 'customer_project' AND is_deleted = 0
       ORDER BY sort_order ASC, id ASC`,
      [projectId]
    );

    const [demands]: any = await dbPool.query(
      `SELECT * FROM discipline_demands WHERE project_id = ? AND is_deleted = 0 AND status != 'cancelled' ${customerId ? 'AND customer_id = ?' : ''}`,
      customerId ? [projectId, customerId] : [projectId]
    );

    const [invoices]: any = await dbPool.query(
      `SELECT inv.*,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoices inv
       WHERE inv.project_id = ? AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)
       ${customerId ? 'AND inv.customer_id = ?' : ''}`,
      customerId ? [projectId, customerId] : [projectId]
    );

    let cumPct = 0;
    const enriched = slabs.map((s: any, idx: number) => {
      const pct = Number(s.percentage || 0);
      cumPct = roundDecimal(cumPct + pct, 2);
      const cumThresh = Number(s.cumulative_percent || cumPct);
      const computedAmount = roundDecimal((baseTotal * pct) / 100, 2);

      const relDemand = demands.find((d: any) => Number(d.slab_id) === Number(s.id));
      const relInvoice = invoices.find((i: any) => Number(i.slab_id) === Number(s.id) || (relDemand && Number(i.demand_id) === Number(relDemand.demand_id)));
      const paidAmt = relInvoice ? Number(relInvoice.paid_amount || 0) : 0;
      const invAmt = relInvoice ? Number(relInvoice.total_amount || computedAmount) : 0;

      const isAdvance = s.trigger_type === 'on_acceptance' || pct === 0;
      const effectiveCertified = Math.max(metrics.certified_percent, metrics.paid_percent || 0);
      const effectiveReported = Math.max(effectiveCertified, metrics.reported_percent || 0);
      const progressMet = isAdvance || effectiveCertified >= cumThresh - 0.01;
      const reportedMet = isAdvance || effectiveReported >= cumThresh - 0.01;
      let computedStatus = 'Pending';
      let reason = reportedMet
        ? `Reported ${metrics.reported_percent}% >= ${cumThresh}% (Verify survey or generate without survey)`
        : `Requires ${cumThresh}% completion (Reported: ${metrics.reported_percent}%, Certified: ${metrics.certified_percent}%)`;

      if (relInvoice) {
        if (paidAmt >= invAmt - 0.01 && invAmt > 0) {
          computedStatus = 'Paid';
          reason = `Invoice #${relInvoice.invoice_number} fully paid`;
        } else {
          computedStatus = 'Invoiced';
          reason = `Invoice #${relInvoice.invoice_number} raised (Paid: ${paidAmt})`;
        }
      } else if (relDemand) {
        computedStatus = 'Demanded';
        reason = `Demand #${relDemand.demand_number} raised`;
      } else if (progressMet) {
        computedStatus = 'Eligible';
        reason = isAdvance ? 'Eligible on acceptance' : `Eligible (${effectiveCertified}% >= ${cumThresh}%)`;
      }

      return {
        ...s,
        index: idx + 1,
        cumulative_percent: cumThresh,
        computed_amount: computedAmount,
        paid_amount: roundDecimal(paidAmt, 2),
        computed_status: computedStatus,
        is_eligible: computedStatus === 'Eligible',
        is_eligible_without_survey: !relInvoice && !relDemand && reportedMet,
        needs_survey: computedStatus !== 'Paid' && !relInvoice && !relDemand && !progressMet,
        eligibility_reason: reason,
        demand: relDemand || null,
        invoice: relInvoice || null,
      };
    });

    return {
      metrics,
      base_total: roundDecimal(baseTotal, 2),
      project_country_id: project.country_id || null,
      customer_management_type: project.customer_management_type || 'single',
      slabs: enriched,
    };
  }

  static async saveProjectCustomerSlabs(
    projectId: number,
    slabsInput: Array<{ slab_name: string; percentage: number; cumulative_percent?: number; trigger_type?: string }>
  ) {
    if (!Array.isArray(slabsInput) || slabsInput.length === 0) {
      throw Object.assign(new Error('At least one customer payment slab is required'), { statusCode: 400 });
    }
    const totalPct = roundDecimal(slabsInput.reduce((s, x) => s + Number(x.percentage || 0), 0), 2);
    if (Math.abs(totalPct - 100) > 0.01) {
      throw Object.assign(new Error(`Customer payment slabs must total exactly 100% (currently ${totalPct}%)`), { statusCode: 400 });
    }

    const [billed]: any = await dbPool.query(
      `SELECT dd.demand_id FROM discipline_demands dd
       JOIN payment_slabs ps ON dd.slab_id = ps.id
       WHERE ps.project_id = ? AND ps.scope_type = 'customer_project' AND dd.is_deleted = 0 AND dd.status != 'cancelled'
       LIMIT 1`,
      [projectId]
    );
    if (billed.length > 0) {
      throw Object.assign(new Error('Cannot overwrite customer payment terms after demands/invoices have been raised. Use Extra Payment instead.'), { statusCode: 409 });
    }

    const summary = await this.getProjectQuotationsSummary(projectId);
    const [projRows]: any = await dbPool.query(`SELECT budget_amount FROM projects WHERE project_id = ?`, [projectId]);
    const baseTotal = Number(summary.totals.combined_total || projRows[0]?.budget_amount || 0);

    await dbPool.query(`UPDATE payment_slabs SET is_deleted = 1 WHERE project_id = ? AND scope_type = 'customer_project'`, [projectId]);
    let cum = 0;
    for (let i = 0; i < slabsInput.length; i++) {
      const s = slabsInput[i];
      const pct = roundDecimal(Number(s.percentage || 0), 2);
      cum = roundDecimal(cum + pct, 2);
      const cumThresh = s.cumulative_percent != null ? Number(s.cumulative_percent) : cum;
      const calcAmt = roundDecimal((baseTotal * pct) / 100, 2);
      await dbPool.query(
        `INSERT INTO payment_slabs (project_id, quotation_id, scope_type, slab_name, percentage, cumulative_percent, calculated_amount, trigger_type, sort_order, is_deleted)
         VALUES (?, NULL, 'customer_project', ?, ?, ?, ?, ?, ?, 0)`,
        [projectId, s.slab_name?.trim() || `Term ${i + 1}`, pct, cumThresh, calcAmt, s.trigger_type || 'completion_percent', i + 1]
      );
    }

    return this.getProjectCustomerSlabsStatus(projectId);
  }

  static async createDemandFromCustomerSlab(
    params: { project_id: number; slab_id: number; customer_id?: number | null; billing_frequency?: 'milestone' | 'monthly' | 'yearly'; billing_period?: string; without_survey?: boolean },
    userId?: number
  ) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [slabRows]: any = await conn.query(
        `SELECT * FROM payment_slabs WHERE id = ? AND project_id = ? AND scope_type = 'customer_project' AND is_deleted = 0 FOR UPDATE`,
        [params.slab_id, params.project_id]
      );
      if (!slabRows.length) throw Object.assign(new Error('Customer project slab not found'), { statusCode: 404 });
      const slab = slabRows[0];

      const [projRows]: any = await conn.query(`SELECT * FROM projects WHERE project_id = ?`, [params.project_id]);
      if (!projRows.length) throw new Error('Project not found');
      const project = projRows[0];
      const targetCustomerId = params.customer_id || project.customer_id;

      const [existing]: any = await conn.query(
        `SELECT * FROM discipline_demands
         WHERE project_id = ? AND slab_id = ? AND customer_id = ? AND is_deleted = 0 AND status != 'cancelled'
         LIMIT 1`,
        [params.project_id, params.slab_id, targetCustomerId]
      );
      if (existing.length > 0) {
        await conn.commit();
        return { demand: existing[0], idempotent: true };
      }

      const statusData = await this.getProjectCustomerSlabsStatus(params.project_id, targetCustomerId);
      const targetSlab = statusData.slabs.find((s: any) => Number(s.id) === Number(params.slab_id));
      if (!targetSlab) throw new Error('Slab not found');
      const allowWithoutSurvey = Boolean(params.without_survey) || !statusData.metrics?.settings?.require_survey_before_invoice;
      const canRaise = targetSlab.is_eligible || (allowWithoutSurvey && targetSlab.is_eligible_without_survey);
      if (!canRaise) {
        throw Object.assign(new Error(targetSlab.eligibility_reason || 'Customer slab is not yet eligible'), { statusCode: 400 });
      }

      const [pqRows]: any = await conn.query(`SELECT quotation_id FROM quotations WHERE project_id = ? AND is_deleted = 0 ORDER BY is_extra ASC, quotation_id ASC LIMIT 1`, [params.project_id]);
      const fallbackQId = pqRows[0]?.quotation_id || 0;
      const freqLabel = params.billing_frequency && params.billing_frequency !== 'milestone'
        ? ` [${params.billing_frequency.toUpperCase()}${params.billing_period ? `: ${params.billing_period}` : ''}]`
        : '';
      const demandTypeVal = params.without_survey ? 'receipt_demand' : 'survey_completion_demand';
      const certPctVal = params.without_survey
        ? Math.max(statusData.metrics?.certified_percent || 0, statusData.metrics?.reported_percent || 0)
        : (statusData.metrics?.certified_percent || 0);

      // If no specific customer_id passed and project has multiple active project_customers, generate percentage-wise for ALL active customers in one shot!
      let customerTargets: Array<{ customer_id: number; project_customer_id: number | null; allocation_id: number | null; base_amount: number }> = [];
      if (!params.customer_id) {
        const [pcList]: any = await conn.query(
          `SELECT id, customer_id, allocation_id, COALESCE(NULLIF(agreement_value, 0), base_amount, 0) AS agreed_val
           FROM project_customers
           WHERE project_id = ? AND is_deleted = 0 AND status != 'cancelled'`,
          [params.project_id]
        );
        if (pcList.length > 0) {
          customerTargets = pcList.map((pc: any) => ({
            customer_id: Number(pc.customer_id),
            project_customer_id: Number(pc.id),
            allocation_id: pc.allocation_id ? Number(pc.allocation_id) : null,
            base_amount: roundDecimal((Number(pc.agreed_val || 0) * Number(slab.percentage || 0)) / 100, 2),
          }));
        }
      }

      if (customerTargets.length === 0) {
        customerTargets = [{
          customer_id: Number(targetCustomerId),
          project_customer_id: null,
          allocation_id: null,
          base_amount: roundDecimal(Number(targetSlab.computed_amount || 0), 2),
        }];
      }

      const createdDemands: any[] = [];
      for (let i = 0; i < customerTargets.length; i++) {
        const ct = customerTargets[i];
        const [dupCheck]: any = await conn.query(
          `SELECT * FROM discipline_demands
           WHERE project_id = ? AND slab_id = ? AND customer_id = ? AND is_deleted = 0 AND status != 'cancelled'
           LIMIT 1`,
          [params.project_id, params.slab_id, ct.customer_id]
        );
        if (dupCheck.length > 0) {
          createdDemands.push(dupCheck[0]);
          continue;
        }
        const amt = ct.base_amount > 0 ? ct.base_amount : roundDecimal(Number(targetSlab.computed_amount || 0), 2);
        const demandNum = `DEM-CUST-${params.project_id}-${params.slab_id}-${ct.customer_id}-${Date.now().toString().slice(-4)}`;
        const [ins]: any = await conn.query(
          `INSERT INTO discipline_demands (
            demand_number, project_id, project_customer_id, allocation_id, quotation_id, slab_id, customer_id,
            certified_percent, demand_type, basic_value, taxable_amount, grand_total,
            now_pay_amount, pending_balance_amount, currency_id,
            status, is_extra, work_description, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', 0, ?, ?)`,
          [demandNum, params.project_id, ct.project_customer_id, ct.allocation_id, fallbackQId, params.slab_id, ct.customer_id, certPctVal, demandTypeVal, amt, amt, amt, amt, amt, project.currency_id || 1, `Customer Slab: ${slab.slab_name} (${slab.percentage}%)${freqLabel}`, userId || null]
        );
        createdDemands.push({ demand_id: ins.insertId, demand_number: demandNum, customer_id: ct.customer_id, grand_total: amt });
      }

      await conn.commit();
      return {
        demand: createdDemands[0],
        demands: createdDemands,
        generated_count: createdDemands.length,
        idempotent: false,
      };
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  /**
   * Project Customers with Catch-Up & Party-Role / Vendor-as-Customer Support
   */
  static async getProjectCustomersWithCatchup(projectId: number) {
    const [rows]: any = await dbPool.query(
      `SELECT pc.*, c.customer_name, c.customer_code, c.country_id, co.country_name, c.party_role, c.linked_vendor_id,
              COALESCE((SELECT SUM(inv.total_amount) FROM invoices inv WHERE inv.project_id = pc.project_id AND inv.customer_id = pc.customer_id AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)), 0) AS invoiced_amount,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = pc.project_id AND inv.customer_id = pc.customer_id AND inv.status != 'cancelled'), 0) AS received_amount
       FROM project_customers pc
       JOIN customers c ON pc.customer_id = c.customer_id
       LEFT JOIN countries co ON c.country_id = co.country_id
       WHERE pc.project_id = ? AND pc.is_deleted = 0
       ORDER BY pc.id ASC`,
      [projectId]
    );
    if (rows.length > 0) return rows;

    // Single Customer project fallback: show project.customer_id with slab-wise payment mode
    const [singleRows]: any = await dbPool.query(
      `SELECT p.project_id, p.customer_id, p.customer_management_type,
              c.customer_name, c.customer_code, c.country_id, co.country_name, c.party_role, c.linked_vendor_id,
              c.email, c.contact_number,
              COALESCE(
                NULLIF(p.budget_amount, 0),
                (SELECT SUM(q.total_amount) FROM quotations q WHERE q.project_id = p.project_id AND q.status = 'approved' AND q.is_deleted = 0),
                0
              ) AS agreement_value,
              COALESCE((SELECT SUM(inv.total_amount) FROM invoices inv WHERE inv.project_id = p.project_id AND inv.customer_id = p.customer_id AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)), 0) AS invoiced_amount,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = p.project_id AND inv.customer_id = p.customer_id AND inv.status != 'cancelled'), 0) AS received_amount
       FROM projects p
       JOIN customers c ON p.customer_id = c.customer_id
       LEFT JOIN countries co ON c.country_id = co.country_id
       WHERE p.project_id = ? AND p.is_deleted = 0 AND p.customer_id IS NOT NULL
         AND (p.customer_management_type = 'single_customer' OR p.customer_management_type IS NULL)
       LIMIT 1`,
      [projectId]
    );
    if (singleRows.length > 0) {
      return [{
        id: `single-${singleRows[0].customer_id}`,
        ...singleRows[0],
        unit_number: 'Single Project Customer',
        is_single_project_customer: true,
        billing_mode: 'slab_wise_only',
        status: 'active',
      }];
    }
    return [];
  }

  static async addProjectCustomerWithCatchup(
    projectId: number,
    data: {
      customer_id?: number;
      vendor_id?: number;
      party_role?: 'customer' | 'builder' | 'contractor' | 'vendor_customer';
      agreement_value: number;
      unit_number?: string;
      catchup_mode?: 'immediate_lump_sum' | 'scheduled_installments';
      generate_catchup_demand?: boolean;
    },
    userId?: number
  ) {
    let customerId = Number(data.customer_id || 0);

    // Allow adding an existing Vendor/Builder/Contractor directly as a Customer (no separate duplicate role)
    if (!customerId && data.vendor_id) {
      const [existingLinked]: any = await dbPool.query(`SELECT customer_id FROM customers WHERE linked_vendor_id = ? LIMIT 1`, [data.vendor_id]);
      if (existingLinked.length > 0) {
        customerId = existingLinked[0].customer_id;
      } else {
        const [vRows]: any = await dbPool.query(`SELECT * FROM vendors WHERE vendor_id = ?`, [data.vendor_id]);
        if (!vRows.length) throw Object.assign(new Error('Vendor not found'), { statusCode: 404 });
        const v = vRows[0];
        const [projRows]: any = await dbPool.query(`SELECT country_id, currency_id FROM projects WHERE project_id = ?`, [projectId]);
        const [cIns]: any = await dbPool.query(
          `INSERT INTO customers (linked_vendor_id, party_role, customer_code, customer_name, contact_person, contact_number, email, country_id, currency_id, address, status, created_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
          [
            v.vendor_id,
            data.party_role || 'vendor_customer',
            `VC-${v.vendor_code || v.vendor_id}`,
            v.vendor_name,
            v.contact_person || v.vendor_name,
            v.phone || v.contact_number || '',
            v.email || '',
            v.country_id || projRows[0]?.country_id || 1,
            projRows[0]?.currency_id || 1,
            v.address || '',
            userId || null,
          ]
        );
        customerId = cIns.insertId;
      }
    }

    if (!customerId) throw Object.assign(new Error('Customer or Vendor is required'), { statusCode: 400 });
    const agreementVal = roundDecimal(Number(data.agreement_value || 0), 2);
    if (agreementVal <= 0) throw Object.assign(new Error('Agreement value must be greater than 0'), { statusCode: 400 });

    // Compute mandatory catch-up for any already-completed/eligible customer payment terms
    const slabStatus = await this.getProjectCustomerSlabsStatus(projectId);
    const completedSlabs = (slabStatus.slabs || []).filter(
      (s: any) => s.is_eligible || s.computed_status === 'Demanded' || s.computed_status === 'Invoiced' || s.computed_status === 'Paid'
    );
    const completedPct = roundDecimal(completedSlabs.reduce((sum: number, s: any) => sum + Number(s.percentage || 0), 0), 2);
    const catchupAmount = roundDecimal((agreementVal * completedPct) / 100, 2);
    const catchupMode = data.catchup_mode || 'immediate_lump_sum';

    const [ins]: any = await dbPool.query(
      `INSERT INTO project_customers (
        project_id, customer_id, unit_number, base_amount, agreement_value,
        catchup_mode, completed_catchup_amount, status, booking_date, created_by, is_deleted
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', CURDATE(), ?, 0)`,
      [projectId, customerId, data.unit_number || null, agreementVal, agreementVal, catchupMode, catchupAmount, userId || null]
    );

    let catchupDemand: any = null;
    if (catchupAmount > 0 && catchupMode === 'immediate_lump_sum' && data.generate_catchup_demand !== false) {
      const [pqRows]: any = await dbPool.query(`SELECT quotation_id FROM quotations WHERE project_id = ? AND is_deleted = 0 ORDER BY is_extra ASC, quotation_id ASC LIMIT 1`, [projectId]);
      const fallbackQId = pqRows[0]?.quotation_id || 0;
      const demNum = `DEM-CU-${projectId}-${customerId}-${Date.now().toString().slice(-5)}`;
      const [dIns]: any = await dbPool.query(
        `INSERT INTO discipline_demands (
          demand_number, project_id, quotation_id, customer_id,
          certified_percent, demand_type, basic_value, taxable_amount, grand_total,
          now_pay_amount, pending_balance_amount,
          status, is_extra, work_description, created_by
        ) VALUES (?, ?, ?, ?, ?, 'survey_completion_demand', ?, ?, ?, ?, ?, 'approved', 0, ?, ?)`,
        [demNum, projectId, fallbackQId, customerId, completedPct, catchupAmount, catchupAmount, catchupAmount, catchupAmount, catchupAmount, `Mandatory Catch-Up (${completedPct}% completed terms on joining)`, userId || null]
      );
      catchupDemand = { demand_id: dIns.insertId, demand_number: demNum, grand_total: catchupAmount };
    }

    return {
      project_customer_id: ins.insertId,
      customer_id: customerId,
      completed_terms_percent: completedPct,
      completed_catchup_amount: catchupAmount,
      catchup_mode: catchupMode,
      catchup_demand: catchupDemand,
    };
  }

  /**
   * Customer Extra Payment with Mandatory Reason & Single/Multi-Customer Distribution
   */
  static async createCustomerExtraPayment(
    projectId: number,
    data: {
      extra_reason: string;
      amount: number;
      customer_ids?: number[];
      split_mode?: 'equal' | 'agreement_ratio' | 'custom';
      custom_amounts?: Record<string, number>;
    },
    userId?: number
  ) {
    if (!data.extra_reason || !data.extra_reason.trim()) {
      throw Object.assign(new Error('Reason is mandatory for customer extra payment'), { statusCode: 400 });
    }
    const totalAmt = roundDecimal(Number(data.amount || 0), 2);
    if (totalAmt <= 0) throw Object.assign(new Error('Extra payment amount must be greater than 0'), { statusCode: 400 });

    const [projRows]: any = await dbPool.query(`SELECT customer_id FROM projects WHERE project_id = ?`, [projectId]);
    const projectCustomers = await this.getProjectCustomersWithCatchup(projectId);

    let targets: Array<{ customer_id: number; agreement_value: number }> = [];
    if (Array.isArray(data.customer_ids) && data.customer_ids.length > 0) {
      targets = data.customer_ids.map((cid) => {
        const found = projectCustomers.find((pc: any) => Number(pc.customer_id) === Number(cid));
        return { customer_id: Number(cid), agreement_value: Number(found?.agreement_value || 1) };
      });
    } else if (projectCustomers.length > 0) {
      targets = projectCustomers.map((pc: any) => ({ customer_id: Number(pc.customer_id), agreement_value: Number(pc.agreement_value || 1) }));
    } else if (projRows[0]?.customer_id) {
      targets = [{ customer_id: Number(projRows[0].customer_id), agreement_value: 1 }];
    }

    if (targets.length === 0) throw Object.assign(new Error('No customers found on this project to distribute extra payment'), { statusCode: 400 });

    const splitMode = data.split_mode || 'agreement_ratio';
    const totalAgreement = targets.reduce((s, t) => s + Number(t.agreement_value || 0), 0);
    const createdDemands: any[] = [];

    for (let i = 0; i < targets.length; i++) {
      const t = targets[i];
      let share = 0;
      if (splitMode === 'custom' && data.custom_amounts) {
        share = roundDecimal(Number(data.custom_amounts[String(t.customer_id)] || 0), 2);
      } else if (splitMode === 'equal' || totalAgreement <= 0) {
        share = roundDecimal(totalAmt / targets.length, 2);
      } else {
        share = roundDecimal((totalAmt * t.agreement_value) / totalAgreement, 2);
      }
      if (share <= 0) continue;

      const [pqRows]: any = await dbPool.query(`SELECT quotation_id FROM quotations WHERE project_id = ? AND is_deleted = 0 ORDER BY is_extra ASC, quotation_id ASC LIMIT 1`, [projectId]);
      const fallbackQId = pqRows[0]?.quotation_id || 0;
      const demNum = `DEM-EXT-${projectId}-${t.customer_id}-${Date.now().toString().slice(-4)}${i}`;
      const [ins]: any = await dbPool.query(
        `INSERT INTO discipline_demands (
          demand_number, project_id, quotation_id, customer_id,
          demand_type, basic_value, taxable_amount, grand_total,
          now_pay_amount, pending_balance_amount,
          status, is_extra, extra_reason, work_description, created_by
        ) VALUES (?, ?, ?, ?, 'survey_completion_demand', ?, ?, ?, ?, ?, 'approved', 1, ?, ?, ?)`,
        [demNum, projectId, fallbackQId, t.customer_id, share, share, share, share, share, data.extra_reason.trim(), `Extra Payment: ${data.extra_reason.trim()}`, userId || null]
      );
      createdDemands.push({ demand_id: ins.insertId, demand_number: demNum, customer_id: t.customer_id, amount: share });
    }

    return { created_count: createdDemands.length, extra_reason: data.extra_reason.trim(), demands: createdDemands };
  }

  /**
   * Generates a pending-balance Demand for the remaining unpaid amount of a partially paid invoice.
   */
  static async createPendingBalanceDemand(projectId: number, invoiceId: number, userId?: number) {
    const [invRows]: any = await dbPool.query(
      `SELECT inv.*,
              COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = inv.invoice_id), 0) AS paid_amount
       FROM invoices inv WHERE inv.invoice_id = ? AND inv.project_id = ?`,
      [invoiceId, projectId]
    );
    if (!invRows.length) throw Object.assign(new Error('Invoice not found for this project'), { statusCode: 404 });
    const inv = invRows[0];
    const total = Number(inv.total_amount || 0);
    const paid = Number(inv.paid_amount || 0);
    const pending = roundDecimal(total - paid, 2);
    if (pending <= 0.01) {
      throw Object.assign(new Error('Invoice is already fully paid — no pending balance.'), { statusCode: 400 });
    }

    const [pqRows]: any = await dbPool.query(`SELECT quotation_id FROM quotations WHERE project_id = ? AND is_deleted = 0 ORDER BY is_extra ASC, quotation_id ASC LIMIT 1`, [projectId]);
    const fallbackQId = inv.quotation_id || pqRows[0]?.quotation_id || 0;
    const demNum = `DEM-BAL-${projectId}-${invoiceId}-${Date.now().toString().slice(-4)}`;
    const [ins]: any = await dbPool.query(
      `INSERT INTO discipline_demands (
        demand_number, project_id, quotation_id, slab_id, customer_id,
        demand_type, basic_value, taxable_amount, grand_total,
        now_pay_amount, pending_balance_amount, currency_id,
        status, is_extra, work_description, created_by
      ) VALUES (?, ?, ?, ?, ?, 'survey_completion_demand', ?, ?, ?, ?, ?, ?, 'approved', 0, ?, ?)`,
      [demNum, projectId, fallbackQId, inv.slab_id || null, inv.customer_id, pending, pending, pending, pending, pending, inv.currency_id || 1, `Pending Balance for Invoice #${inv.invoice_number} (Paid: ${paid} of ${total})`, userId || null]
    );

    return { demand_id: ins.insertId, demand_number: demNum, pending_amount: pending, source_invoice_number: inv.invoice_number };
  }

  /**
   * Ensures a Vendor/Builder/Contractor has a linked Customer record (no separate role needed).
   */
  static async ensureVendorAsCustomer(vendorId: number, userId?: number) {
    const [existing]: any = await dbPool.query(`SELECT * FROM customers WHERE linked_vendor_id = ? LIMIT 1`, [vendorId]);
    if (existing.length > 0) return existing[0];

    const [vRows]: any = await dbPool.query(`SELECT * FROM vendors WHERE vendor_id = ?`, [vendorId]);
    if (!vRows.length) throw Object.assign(new Error('Vendor not found'), { statusCode: 404 });
    const v = vRows[0];
    const [ins]: any = await dbPool.query(
      `INSERT INTO customers (linked_vendor_id, party_role, customer_code, customer_name, contact_person, contact_number, email, country_id, currency_id, address, status, created_by)
       VALUES (?, 'vendor_customer', ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`,
      [
        v.vendor_id,
        `VC-${v.vendor_code || v.vendor_id}`,
        v.vendor_name,
        v.contact_person || v.vendor_name,
        v.phone || v.contact_number || '',
        v.email || '',
        v.country_id || 1,
        v.currency_id || 1,
        v.address || '',
        userId || null,
      ]
    );
    const [created]: any = await dbPool.query(`SELECT * FROM customers WHERE customer_id = ?`, [ins.insertId]);
    return created[0];
  }

  /**
   * Quotation-Wise Execution Dashboard:
   * Strictly filtered by quotationId. Computes weighted approved progress,
   * planned vs actual hours/cost, task counts, and slab payment metrics.
   */
  static async getQuotationExecutionDashboard(quotationId: number) {
    const [qRows]: any = await dbPool.query(
      `SELECT q.*, c.customer_name, c.customer_code, cur.currency_code, cur.symbol AS currency_symbol
       FROM quotations q
       LEFT JOIN customers c ON q.customer_id = c.customer_id
       LEFT JOIN currencies cur ON q.currency_id = cur.currency_id
       WHERE q.quotation_id = ? AND q.is_deleted = 0 LIMIT 1`,
      [quotationId]
    );
    if (!qRows.length) throw Object.assign(new Error('Quotation not found'), { statusCode: 404 });
    const q = qRows[0];

    const [tasks]: any = await dbPool.query(
      `SELECT task_id, status, estimated_hours, budget_amount,
              progress_percentage, approved_progress_percentage, progress_approval_status
       FROM tasks
       WHERE quotation_id = ? AND is_deleted = 0`,
      [quotationId]
    );

    let totalWeight = 0;
    let weightedApprovedSum = 0;
    let plannedHours = 0;
    let actualHours = 0;
    let plannedCost = 0;
    let actualCost = 0;
    let completedTasks = 0;
    let inProgressTasks = 0;
    let pendingApprovalTasks = 0;

    for (const t of tasks) {
      const w = Number(t.budget_amount || 0) > 0
        ? Number(t.budget_amount)
        : (Number(t.estimated_hours || 0) > 0 ? Number(t.estimated_hours) : 1);
      const appPct = t.progress_approval_status === 'approved'
        ? Number(t.approved_progress_percentage ?? t.progress_percentage ?? 0)
        : Number(t.approved_progress_percentage || 0);
      totalWeight += w;
      weightedApprovedSum += w * (appPct / 100);
      plannedHours += Number(t.estimated_hours || 0);
      actualHours += Number(t.actual_hours || 0);
      plannedCost += Number(t.budget_amount || 0);
      actualCost += Number(t.actual_cost || 0);
      if (t.status === 'completed' || appPct >= 100) completedTasks++;
      else if (t.status === 'in-progress' || Number(t.progress_percentage || 0) > 0) inProgressTasks++;
      if (t.progress_approval_status === 'submitted') pendingApprovalTasks++;
    }

    const approvedProgress = totalWeight > 0 ? roundDecimal((weightedApprovedSum / totalWeight) * 100, 2) : 0;

    const slabsData = await this.getQuotationSlabsStatus(quotationId);
    const slabs = (slabsData.slabs || []).map((s: any, idx: number) => {
      const reqPct = Number(s.required_progress_percentage ?? s.cumulative_percent ?? 0);
      const amt = Number(s.amount || s.slab_amount || s.computed_amount || 0);
      const invoicedAmt = Number(s.invoiced_amount || 0);
      const paidAmt = Number(s.paid_amount || 0);
      let computedStatus = 'Pending';
      if (paidAmt >= amt && amt > 0) computedStatus = 'Paid';
      else if (paidAmt > 0) computedStatus = 'Partially Paid';
      else if (invoicedAmt >= amt && amt > 0) computedStatus = 'Invoiced';
      else if (invoicedAmt > 0) computedStatus = 'Partially Invoiced';
      else if (approvedProgress >= reqPct && reqPct > 0) computedStatus = 'Eligible';
      return {
        ...s,
        required_progress_percentage: reqPct,
        slab_status: computedStatus,
        sort_order: s.sort_order ?? idx + 1,
      };
    });

    const quotationAmount = Number(q.total_amount || 0);
    const eligibleAmount = roundDecimal(
      slabs.filter((s: any) => s.slab_status === 'Eligible').reduce((sum: number, s: any) => sum + Number(s.amount || s.slab_amount || s.computed_amount || 0), 0),
      2
    );
    const invoicedAmount = roundDecimal(
      slabs.reduce((sum: number, s: any) => sum + Number(s.invoiced_amount || 0), 0),
      2
    );
    const paidAmount = roundDecimal(
      slabs.reduce((sum: number, s: any) => sum + Number(s.paid_amount || 0), 0),
      2
    );
    const outstandingAmount = roundDecimal(Math.max(invoicedAmount - paidAmount, 0), 2);
    const nextMilestone = slabs.find((s: any) => s.slab_status === 'Pending' || s.slab_status === 'Eligible') || null;
    const paidPct = quotationAmount > 0 ? roundDecimal((paidAmount / quotationAmount) * 100, 2) : 0;

    return {
      quotation: q,
      quotation_amount: quotationAmount,
      approved_progress_percentage: approvedProgress,
      planned_hours: roundDecimal(plannedHours, 2),
      actual_hours: roundDecimal(actualHours, 2),
      planned_cost: roundDecimal(plannedCost, 2),
      actual_cost: roundDecimal(actualCost, 2),
      total_tasks: tasks.length,
      completed_tasks: completedTasks,
      in_progress_tasks: inProgressTasks,
      pending_approval_tasks: pendingApprovalTasks,
      slabs,
      eligible_amount: eligibleAmount,
      invoiced_amount: invoicedAmount,
      paid_amount: paidAmount,
      outstanding_amount: outstandingAmount,
      remaining_work_percentage: roundDecimal(Math.max(100 - approvedProgress, 0), 2),
      remaining_payment_percentage: roundDecimal(Math.max(100 - paidPct, 0), 2),
      next_milestone: nextMilestone,
    };
  }
}
