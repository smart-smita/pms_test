import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { ProjectRow } from '../types';

export class ProjectRepository {
  async findAll(status?: string, search?: string, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number, companyId?: number | null): Promise<ProjectRow[]> {
    let sql = `
      SELECT 
        p.project_id, p.project_code, p.project_name, p.project_address, p.client_name, p.client_code,
        p.project_manager_id,
        COALESCE(pm.name, '') AS project_manager_name,
        p.customer_id, cust.customer_name,
        COALESCE(p.customer_management_type, 'single_customer') AS customer_management_type,
        p.project_type_id, pt.type_name AS project_type_name,
        p.company_location_id, cl.location_name AS company_location_name, cl.location_code AS company_location_code,
        p.start_date, p.end_date, 
        COALESCE(p.currency_id, q.currency_id, q_plan.currency_id) AS currency_id, 
        COALESCE(cur.currency_code, cur_q.currency_code, cur_qp.currency_code, 'AED') AS currency_code, 
        COALESCE(cur.symbol, cur_q.symbol, cur_qp.symbol, 'AED') AS currency_symbol,
        COALESCE(
          NULLIF((SELECT SUM(qt.tax_percentage) FROM quotation_taxes qt WHERE qt.quotation_id = COALESCE(q.quotation_id, q_plan.quotation_id)), 0.00),
          NULLIF(q.tax_percentage, 0.00),
          NULLIF(q_plan.tax_percentage, 0.00),
          5.00
        ) AS tax_percentage,
        COALESCE(
          (SELECT GROUP_CONCAT(qt.tax_name SEPARATOR ', ') FROM quotation_taxes qt WHERE qt.quotation_id = COALESCE(q.quotation_id, q_plan.quotation_id)),
          q.tax_type,
          q_plan.tax_type,
          'UAE VAT 5%'
        ) AS tax_name,
        COALESCE(q.tax_type, q_plan.tax_type, 'VAT') AS tax_type,
        COALESCE(q.discount_amount, q_plan.discount_amount, 0.00) AS discount_amount,
        COALESCE(q.discount_percentage, q_plan.discount_percentage, 0.00) AS discount_percentage,
        COALESCE(q.discount_type, q_plan.discount_type, 'none') AS discount_type,
        COALESCE(q.subtotal_amount, q_plan.subtotal_amount, 0.00) AS quotation_subtotal,
        COALESCE(q.quotation_id, q_plan.quotation_id, p.source_quotation_id) AS source_quotation_id,
        p.emreads_id, p.contact_email, p.community_id, cm.community_name,
        p.nationality_id, n.nationality_name, p.country_id, co.country_name,
        p.latitude, p.longitude, p.radius_meters, p.project_date, p.status, p.note, p.budget_amount, p.created_at, p.updated_at, p.is_deleted,
        (SELECT GROUP_CONCAT(DISTINCT module_type) FROM project_modules WHERE project_id = p.project_id) AS module_types,
        COALESCE((SELECT COUNT(*) FROM quotations qm WHERE qm.project_id = p.project_id AND qm.is_deleted = 0 AND qm.status = 'approved' AND NOT EXISTS (SELECT 1 FROM planning pl WHERE pl.quotation_id = qm.quotation_id AND pl.id = (SELECT MAX(p2.id) FROM planning p2 WHERE p2.quotation_id = qm.quotation_id) AND pl.status != 'approved')), 0) AS quotations_count,
        COALESCE((SELECT SUM(qm.total_amount) FROM quotations qm WHERE qm.project_id = p.project_id AND qm.is_deleted = 0 AND qm.status = 'approved' AND NOT EXISTS (SELECT 1 FROM planning pl WHERE pl.quotation_id = qm.quotation_id AND pl.id = (SELECT MAX(p2.id) FROM planning p2 WHERE p2.quotation_id = qm.quotation_id) AND pl.status != 'approved')), 0) AS total_quotation_value,
        COALESCE((SELECT SUM(inv.total_amount) FROM invoices inv WHERE inv.project_id = p.project_id AND inv.status != 'cancelled' AND (inv.is_credit_note = 0 OR inv.is_credit_note IS NULL)), 0) AS invoiced_amount,
        COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip JOIN invoices inv ON ip.invoice_id = inv.invoice_id WHERE inv.project_id = p.project_id AND inv.status != 'cancelled'), 0) AS received_amount,
        COALESCE(wbs_stats.total_wbs, 0) AS task_count,
        COALESCE(wbs_stats.completed_wbs, 0) AS completed_task_count,
        COALESCE(wbs_stats.discipline_progress_sum, 0) AS discipline_progress_sum,
        COALESCE(wbs_stats.total_planned_hours, 0) AS total_planned_hours,
        COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
        COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS total_actual_hours,
        COALESCE((SELECT SUM(cost) FROM timesheets WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = p.project_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
        COALESCE((SELECT SUM(total_amount) FROM labour_payments WHERE project_id = p.project_id AND status = 'paid'), 0) AS paid_amount
      FROM projects p
      LEFT JOIN employees     pm   ON p.project_manager_id  = pm.employee_id
      LEFT JOIN customers     cust ON p.customer_id         = cust.customer_id
      LEFT JOIN project_types pt   ON p.project_type_id = pt.type_id
      LEFT JOIN company_locations cl ON p.company_location_id = cl.location_id
      LEFT JOIN countries     co   ON p.country_id      = co.country_id
      LEFT JOIN communities   cm   ON p.community_id    = cm.community_id
      LEFT JOIN nationalities n    ON p.nationality_id  = n.nationality_id
      LEFT JOIN currencies    cur  ON p.currency_id     = cur.currency_id
      LEFT JOIN quotations    q    ON p.source_quotation_id = q.quotation_id
      LEFT JOIN planning      pln  ON p.planning_id     = pln.id
      LEFT JOIN quotations    q_plan ON pln.quotation_id = q_plan.quotation_id
      LEFT JOIN currencies    cur_q  ON q.currency_id   = cur_q.currency_id
      LEFT JOIN currencies    cur_qp ON q_plan.currency_id = cur_qp.currency_id
      LEFT JOIN (
        SELECT pw.project_id,
          COUNT(pw.id) AS total_wbs,
          SUM(pw.total_hours) AS total_planned_hours,
          SUM(
            COALESCE(
              (SELECT AVG(CASE WHEN t_sub.status = 'completed' THEN 100 ELSE COALESCE(t_sub.progress_percentage, 0) END)
               FROM tasks t_sub
               WHERE t_sub.wbs_id = pw.id AND (t_sub.is_deleted = 0 OR t_sub.is_deleted IS NULL)),
              0
            )
          ) AS discipline_progress_sum,
          SUM(CASE WHEN 
            GREATEST(
              COALESCE(pw.actual_hours, 0),
              (
                COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
                COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0)
              )
            ) >= pw.total_hours AND pw.total_hours > 0
          THEN 1 ELSE 0 END) AS completed_wbs
        FROM project_wbs pw
        WHERE pw.deleted_at IS NULL
        GROUP BY pw.project_id
      ) wbs_stats ON p.project_id = wbs_stats.project_id
      WHERE p.is_deleted = 0
    `;
    const params: any[] = [];

    if (companyId) {
      sql += ` AND p.company_id = ?`;
      params.push(companyId);
    }

    if (managerId) {
      sql += ` AND (
        p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR 
        p.project_manager_id = ?
      )`;
      params.push(managerId, managerId);
    }
    
    if (employeeId) {
      sql += ` AND (
        p.project_id IN (SELECT t2.project_id FROM tasks t2 JOIN task_assignments ta ON t2.task_id = ta.task_id WHERE ta.employee_id = ?) OR
        p.project_id IN (SELECT assigned_project_id FROM employees WHERE employee_id = ? AND assigned_project_id IS NOT NULL) OR
        p.project_id IN (SELECT project_id FROM timesheets WHERE employee_id = ?) OR
        p.project_id IN (SELECT DISTINCT t3.project_id FROM tasks t3 JOIN attendance_logs al ON t3.task_id = al.task_id WHERE al.employee_id = ?)
      )`;
      params.push(employeeId, employeeId, employeeId, employeeId);
    }

    if (status) {
      sql += ` AND p.status = ?`;
      params.push(status);
    }
    if (customerPortalId) {
      sql += ` AND (p.customer_id = ? OR EXISTS (SELECT 1 FROM project_customers pc WHERE pc.project_id = p.project_id AND pc.customer_id = ? AND pc.is_deleted = 0))`;
      params.push(customerPortalId, customerPortalId);
    }
    if (search) {
      sql += ` AND (p.project_name LIKE ? OR p.project_code LIKE ? OR p.client_name LIKE ? OR cust.customer_name LIKE ?)`;
      const term = `%${search}%`;
      params.push(term, term, term, term);
    }

    if (moduleType && moduleType !== 'all') {
      sql += ` AND (
        EXISTS (SELECT 1 FROM project_modules pm WHERE pm.project_id = p.project_id AND pm.module_type = ?)
        OR (? = 'discipline' AND (
          EXISTS (SELECT 1 FROM quotations q WHERE q.quotation_id = p.source_quotation_id AND (q.quotation_type = 'discipline' OR EXISTS (SELECT 1 FROM quotation_modules qm WHERE qm.quotation_id = q.quotation_id AND qm.module_type = 'discipline')))
          OR EXISTS (SELECT 1 FROM project_wbs pw WHERE pw.project_id = p.project_id AND pw.wbs_type = 'discipline')
        ))
        OR (? = 'labour' AND (
          EXISTS (SELECT 1 FROM quotations q WHERE q.quotation_id = p.source_quotation_id AND (q.quotation_type IN ('labour', 'combined') OR EXISTS (SELECT 1 FROM quotation_modules qm WHERE qm.quotation_id = q.quotation_id AND qm.module_type = 'labour')))
          OR EXISTS (SELECT 1 FROM project_wbs pw WHERE pw.project_id = p.project_id AND pw.wbs_type IN ('labour', 'both'))
        ))
        OR (? = 'materials' AND (
          EXISTS (SELECT 1 FROM quotations q WHERE q.quotation_id = p.source_quotation_id AND (q.quotation_type IN ('materials', 'combined') OR EXISTS (SELECT 1 FROM quotation_modules qm WHERE qm.quotation_id = q.quotation_id AND qm.module_type = 'materials')))
          OR EXISTS (SELECT 1 FROM project_wbs pw WHERE pw.project_id = p.project_id AND pw.wbs_type IN ('material', 'both'))
        ))
      )`;
      params.push(moduleType, moduleType, moduleType, moduleType);
    }

    sql += ` ORDER BY p.project_id DESC`;

    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    return rows.map((r: any) => {
      const moduleTypesStr = r.module_types || '';
      const modules = moduleTypesStr ? moduleTypesStr.split(',') : [];
      const taskCount = Number(r.task_count || 0);
      const completedCount = Number(r.completed_task_count || 0);
      const progress = taskCount > 0 ? Math.round((Number(r.discipline_progress_sum || 0) / taskCount) * 100) / 100 : 0;
      
      const plannedHrs = Number(r.total_planned_hours || 0);
      const actualHrs = Number(r.total_actual_hours || 0);
      const remainingHrs = Math.max(plannedHrs - actualHrs, 0);
      const varianceHrs = actualHrs - plannedHrs;
      const compPct = plannedHrs > 0 ? Math.min(Math.round((actualHrs / plannedHrs) * 10000) / 100, 100) : progress;
      
      const budgetAmt = Number(r.budget_amount || 0);
      const actualCostAmt = Number(r.actual_cost || 0);
      const paidAmt = Number(r.paid_amount || 0);
      const pendingAmt = Math.max(actualCostAmt - paidAmt, 0);
      const remainingBudgetAmt = budgetAmt - actualCostAmt;
      const budgetVarAmt = budgetAmt - actualCostAmt;

      return {
        ...r,
        modules,
        module_types: moduleTypesStr,
        progress_percentage: progress,
        task_count: taskCount,
        completed_task_count: completedCount,
        total_planned_hours: Math.round(plannedHrs * 100) / 100,
        total_actual_hours: Math.round(actualHrs * 100) / 100,
        total_remaining_hours: Math.round(remainingHrs * 100) / 100,
        completion_percentage: compPct,
        total_variance: Math.round(varianceHrs * 100) / 100,
        budget_amount: budgetAmt,
        actual_cost: actualCostAmt,
        paid_amount: paidAmt,
        pending_amount: pendingAmt,
        remaining_budget: remainingBudgetAmt,
        budget_variance: budgetVarAmt,
      } as ProjectRow;
    });
  }

  async findById(id: number, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number): Promise<ProjectRow | null> {
    const projects = await this.findAll(undefined, undefined, managerId, employeeId, moduleType, customerPortalId);
    return projects.find(p => p.project_id === id) || null;
  }

  async findByCode(code: string): Promise<ProjectRow | null> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT * FROM projects WHERE project_code = ? AND is_deleted = 0`,
      [code]
    );
    return (rows[0] as ProjectRow) || null;
  }

  async create(data: {
    project_code: string;
    project_name: string;
    customer_id?: number | null;
    project_type_id?: number | null;
    company_location_id?: number | null;
    emreads_id?: string | null;
    contact_email?: string | null;
    community_id?: number | null;
    nationality_id?: number | null;
    country_id?: number | null;
    currency_id?: number | null;
    project_address?: string;
    client_name?: string;
    client_code?: string;
    latitude?: number;
    longitude?: number;
    radius_meters?: number;
    project_date?: string;
    start_date?: string | null;
    end_date?: string | null;
    status: string;
    note?: string;
    budget_amount?: number;
    planning_required?: number | boolean;
    planning_id?: number | null;
    modules?: string[];
  }): Promise<number> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `INSERT INTO projects (
        project_code, project_name, customer_id, project_type_id, company_location_id, emreads_id, contact_email,
        community_id, nationality_id, country_id, currency_id, project_address, client_name, client_code,
        latitude, longitude, radius_meters, project_date, start_date, end_date, status, note, budget_amount, planning_required, planning_id
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.project_code,
        data.project_name,
        data.customer_id || null,
        data.project_type_id || null,
        data.company_location_id || null,
        data.emreads_id || null,
        data.contact_email || null,
        data.community_id || null,
        data.nationality_id || null,
        data.country_id || null,
        data.currency_id || null,
        data.project_address || null,
        data.client_name || null,
        data.client_code || null,
        data.latitude || null,
        data.longitude || null,
        data.radius_meters || 500,
        data.project_date || null,
        data.start_date || null,
        data.end_date || null,
        data.status,
        data.note || null,
        data.budget_amount || 0,
        data.planning_required !== undefined ? (data.planning_required ? 1 : 0) : 1,
        data.planning_id || null,
      ]
    );

    const newProjectId = result.insertId;
    if (data.modules && Array.isArray(data.modules) && data.modules.length > 0) {
      for (const m of data.modules) {
        if (['labour', 'materials', 'discipline'].includes(m)) {
          await dbPool.execute(
            'INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, ?)',
            [newProjectId, m]
          );
        }
      }
    }

    return newProjectId;
  }

  async update(id: number, data: Partial<ProjectRow>): Promise<boolean> {
    const fields: string[] = [];
    const params: any[] = [];

    if (data.project_name !== undefined) { fields.push('project_name = ?'); params.push(data.project_name); }
    if (data.customer_id !== undefined) { fields.push('customer_id = ?'); params.push(data.customer_id); }
    if (data.project_type_id !== undefined) { fields.push('project_type_id = ?'); params.push(data.project_type_id || null); }
    if ((data as any).company_location_id !== undefined) { fields.push('company_location_id = ?'); params.push((data as any).company_location_id || null); }
    if (data.emreads_id !== undefined) { fields.push('emreads_id = ?'); params.push(data.emreads_id); }
    if (data.contact_email !== undefined) { fields.push('contact_email = ?'); params.push(data.contact_email); }
    if (data.community_id !== undefined) { fields.push('community_id = ?'); params.push(data.community_id); }
    if (data.nationality_id !== undefined) { fields.push('nationality_id = ?'); params.push(data.nationality_id); }
    if (data.country_id !== undefined) { fields.push('country_id = ?'); params.push(data.country_id); }
    if ((data as any).currency_id !== undefined) { fields.push('currency_id = ?'); params.push((data as any).currency_id || null); }
    if (data.project_address !== undefined) { fields.push('project_address = ?'); params.push(data.project_address); }
    if (data.client_name !== undefined) { fields.push('client_name = ?'); params.push(data.client_name); }
    if (data.client_code !== undefined) { fields.push('client_code = ?'); params.push(data.client_code); }
    if (data.latitude !== undefined) { fields.push('latitude = ?'); params.push(data.latitude); }
    if (data.longitude !== undefined) { fields.push('longitude = ?'); params.push(data.longitude); }
    if (data.radius_meters !== undefined) { fields.push('radius_meters = ?'); params.push(data.radius_meters); }
    if (data.project_date !== undefined) { fields.push('project_date = ?'); params.push(data.project_date); }
    if ((data as any).start_date !== undefined) { fields.push('start_date = ?'); params.push((data as any).start_date || null); }
    if ((data as any).end_date !== undefined) { fields.push('end_date = ?'); params.push((data as any).end_date || null); }
    if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }
    if (data.note !== undefined) { fields.push('note = ?'); params.push(data.note); }
    if ((data as any).budget_amount !== undefined) { fields.push('budget_amount = ?'); params.push((data as any).budget_amount || 0); }
    if ((data as any).planning_required !== undefined) { fields.push('planning_required = ?'); params.push((data as any).planning_required ? 1 : 0); }
    if ((data as any).planning_id !== undefined) { fields.push('planning_id = ?'); params.push((data as any).planning_id || null); }

    let updated = false;
    if (fields.length > 0) {
      params.push(id);
      const [result] = await dbPool.execute<ResultSetHeader>(
        `UPDATE projects SET ${fields.join(', ')} WHERE project_id = ?`,
        params
      );
      updated = result.affectedRows > 0;
    }

    if (data.modules !== undefined && Array.isArray(data.modules)) {
      await dbPool.execute('DELETE FROM project_modules WHERE project_id = ?', [id]);
      for (const m of data.modules) {
        if (['labour', 'materials', 'discipline'].includes(m)) {
          await dbPool.execute(
            'INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, ?)',
            [id, m]
          );
        }
      }
      updated = true;
    }

    return updated;
  }


  async softDelete(id: number, deleted_by: number): Promise<boolean> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE projects SET is_deleted = 1, deleted_at = NOW() WHERE project_id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  async getProject360Details(projectId: number, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number): Promise<any> {
    const project = await this.findById(projectId, managerId, employeeId, moduleType, customerPortalId);
    if (!project) return null;

    // 1. Fetch Customer Details
    let customer = null;
    if (project.customer_id) {
      const [cRows]: any = await dbPool.query(
        `SELECT c.*, co.country_name, cm.community_name, n.nationality_name 
         FROM customers c 
         LEFT JOIN countries co ON c.country_id = co.country_id 
         LEFT JOIN communities cm ON c.community_id = cm.community_id 
         LEFT JOIN nationalities n ON c.nationality_id = n.nationality_id 
         WHERE c.customer_id = ?`,
        [project.customer_id]
      );
      if (cRows.length > 0) customer = cRows[0];
    }

    // 2. Fetch Latest Approved Quotation & Line Item Disciplines (scoped if customerPortalId)
    let qSql = `SELECT * FROM quotations WHERE project_id = ? AND is_deleted = 0`;
    const qParams: any[] = [projectId];
    if (customerPortalId) {
      qSql += ` AND customer_id = ?`;
      qParams.push(customerPortalId);
    }
    if (moduleType && moduleType !== 'all') {
      qSql += ` AND (quotation_type = ? OR EXISTS (SELECT 1 FROM quotation_modules qm WHERE qm.quotation_id = quotations.quotation_id AND qm.module_type = ?) OR (quotation_type = 'combined' AND ? IN ('labour', 'materials')))`;
      qParams.push(moduleType, moduleType, moduleType);
    }
    qSql += ` ORDER BY quotation_id DESC LIMIT 1`;
    const [qRows]: any = await dbPool.query(qSql, qParams);
    let quotation: any = null;
    let quotationDisciplines: any[] = [];
    if (qRows.length > 0) {
      quotation = qRows[0];
      const [dRows]: any = await dbPool.query(
        `SELECT qd.*, d.discipline_code 
         FROM quotation_disciplines qd 
         JOIN disciplines d ON qd.discipline_id = d.discipline_id 
         WHERE qd.quotation_id = ? AND qd.status = 'active'`,
        [quotation.quotation_id]
      );
      quotationDisciplines = dRows;
      quotation.disciplines = quotationDisciplines;
    }

    // 3. Fetch Entity Documents (Project & Quotation documents)
    const [docRows]: any = await dbPool.query(
      `SELECT d.*, dt.type_name AS doc_type_name, DATEDIFF(d.expiry_date, CURRENT_DATE()) AS days_remaining 
       FROM entity_documents d 
       LEFT JOIN document_types dt ON d.doc_type_id = dt.doc_type_id 
       WHERE (d.entity_type = 'project' AND d.entity_id = ?) OR (d.entity_type = 'quotation' AND d.entity_id = ?) 
       ORDER BY d.document_id DESC`,
      [projectId, quotation ? quotation.quotation_id : 0]
    );

    // 4. Fetch Tasks & Work Status Summary (hidden from customer portal users for internal execution privacy)
    const [taskRows]: any = customerPortalId
      ? [[]]
      : await dbPool.query(
          `SELECT t.*, w.wbs_name, w.wbs_code 
           FROM tasks t 
           LEFT JOIN project_wbs pw ON t.wbs_id = pw.id 
           LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
           WHERE t.project_id = ? AND (t.is_deleted = 0 OR t.is_deleted IS NULL)
           ORDER BY t.task_id DESC`,
          [projectId]
        );

    // 5. Fetch Invoices & Payments (excluding cancelled invoices in financial totals, including receipt_allocations)
    const invParams: any[] = [projectId];
    let invWhere = `i.project_id = ?`;
    if (customerPortalId) {
      invWhere += ` AND i.customer_id = ?`;
      invParams.push(customerPortalId);
    }
    const [invRows]: any = await dbPool.query(
      `SELECT i.*, cur.symbol AS currency_symbol, cur.currency_code, c.customer_name
       FROM invoices i 
       LEFT JOIN currencies cur ON i.currency_id = cur.currency_id 
       LEFT JOIN customers c ON i.customer_id = c.customer_id
       WHERE ${invWhere}
       ORDER BY i.invoice_id DESC`,
      invParams
    );

    const pmtParams: any[] = [projectId];
    let pmtExtraWhere = '';
    if (customerPortalId) {
      pmtExtraWhere = ` AND inv.customer_id = ?`;
      pmtParams.push(customerPortalId);
    }
    const [pmtRows]: any = await dbPool.query(
      `SELECT ip.*, inv.invoice_number 
       FROM invoice_payments ip 
       JOIN invoices inv ON ip.invoice_id = inv.invoice_id 
       WHERE inv.project_id = ? AND ip.status = 'completed' ${pmtExtraWhere}
       ORDER BY ip.payment_id DESC`,
      pmtParams
    );

    const crvParams: any[] = [projectId];
    let crvExtraWhere = '';
    if (customerPortalId) {
      crvExtraWhere = ` AND crv.customer_id = ?`;
      crvParams.push(customerPortalId);
    }
    const [crvRows]: any = await dbPool.query(
      `SELECT COALESCE(SUM(ra.allocated_amount), 0) AS total_allocated
       FROM receipt_allocations ra
       JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
       WHERE crv.project_id = ? AND COALESCE(crv.is_cancelled, 0) = 0 ${crvExtraWhere}`,
      crvParams
    );

    // 6. Fetch Site Surveys
    const [surveyRows]: any = customerPortalId
      ? [[]]
      : await dbPool.query(
          `SELECT s.*, e.name AS inspector_name, d.discipline_name 
           FROM site_surveys s 
           LEFT JOIN employees e ON s.conducted_by = e.employee_id 
           LEFT JOIN disciplines d ON s.discipline_id = d.discipline_id 
           WHERE s.project_id = ?
           ORDER BY s.survey_id DESC`,
          [projectId]
        );

    // Calculate Financial Aggregation
    const isMulti = (project as any).customer_management_type === 'multiple_customers';
    const budgetAmount = Number(project.budget_amount || (quotation ? quotation.total_amount : 0));
    let totalInvoiced = 0;
    let totalCreditNotes = 0;
    for (const inv of invRows) {
      if (inv.status === 'cancelled') continue;
      if (Number(inv.is_credit_note) === 1) {
        totalCreditNotes += Math.abs(Number(inv.total_amount || 0));
      } else {
        totalInvoiced += Number(inv.total_amount || 0);
      }
    }
    const legacyPaid = pmtRows.reduce((s: number, pmt: any) => s + Number(pmt.amount || 0), 0);
    const allocatedReceiptsPaid = Number(crvRows[0]?.total_allocated || 0);
    const totalPaid = legacyPaid + allocatedReceiptsPaid;

    const netInvoiced = Math.max(0, totalInvoiced - totalCreditNotes);
    const balanceDue = Math.max(netInvoiced - totalPaid, 0);

    // 7. Fetch Project Terms Templates and Terms Snapshots
    const [termsTemplates]: any = await dbPool.query(
      `SELECT * FROM project_terms_templates WHERE project_id = ? ORDER BY sort_order ASC, id ASC`,
      [projectId]
    );
    const [termsSnapshots]: any = await dbPool.query(
      `SELECT * FROM project_terms_snapshots WHERE project_id = ? ORDER BY sort_order ASC, snapshot_id ASC`,
      [projectId]
    );

    // 8. Multi-Customer Consolidated Rollup (when multiple_customers mode)
    let multiCustomerSummary: any = null;
    if (isMulti) {
      const [allocRows]: any = await dbPool.query(
        `SELECT status, COUNT(*) AS cnt FROM project_allocations WHERE project_id = ? AND is_deleted = 0 GROUP BY status`,
        [projectId]
      );
      const allocCounts: Record<string, number> = { available: 0, reserved: 0, booked: 0, agreement_pending: 0, allocated: 0, cancelled: 0, transferred: 0 };
      let totalAllocs = 0;
      for (const ar of allocRows) {
        allocCounts[ar.status] = Number(ar.cnt || 0);
        totalAllocs += Number(ar.cnt || 0);
      }

      const custSummaryParams: any[] = [projectId];
      let custScopeSql = '';
      if (customerPortalId) {
        custScopeSql = ' AND pc.customer_id = ?';
        custSummaryParams.push(customerPortalId);
      }
      const [custSumRows]: any = await dbPool.query(
        `SELECT pc.id AS project_customer_id, pc.customer_id, pc.allocation_id, pc.status, pc.agreement_value
         FROM project_customers pc
         WHERE pc.project_id = ? AND pc.is_deleted = 0 ${custScopeSql}`,
        custSummaryParams
      );
      const activeAgreements = custSumRows.filter((r: any) => ['reserved', 'booked', 'agreement_pending', 'active'].includes(r.status));
      const consolidatedAgreedValue = activeAgreements.reduce((s: number, r: any) => s + Number(r.agreement_value || 0), 0);

      multiCustomerSummary = {
        total_allocations: totalAllocs,
        allocation_counts: allocCounts,
        available_allocations: allocCounts.available || 0,
        allocated_allocations: (allocCounts.allocated || 0) + (allocCounts.reserved || 0) + (allocCounts.booked || 0) + (allocCounts.agreement_pending || 0),
        active_customers_count: activeAgreements.length,
        total_agreed_value: consolidatedAgreedValue,
        consolidated_agreed_value: consolidatedAgreedValue,
        consolidated_invoiced: netInvoiced,
        consolidated_paid: totalPaid,
        consolidated_outstanding: balanceDue,
        consolidated_unbilled: Math.max(0, consolidatedAgreedValue - netInvoiced),
      };
    }

    return {
      project,
      customer,
      quotation,
      disciplines: quotationDisciplines,
      documents: docRows,
      tasks: taskRows,
      surveys: surveyRows,
      invoices: invRows,
      payments: pmtRows,
      terms_templates: termsTemplates,
      selected_templates: termsTemplates,
      terms_snapshots: termsSnapshots,
      multi_customer_summary: multiCustomerSummary,
      financials: {
        budget_amount: budgetAmount,
        agreed_contract_value: multiCustomerSummary ? multiCustomerSummary.consolidated_agreed_value : Number((project as any).approved_quotation_value || budgetAmount),
        total_invoiced: netInvoiced,
        total_paid: totalPaid,
        balance_due: balanceDue,
      },
    };
  }
}
