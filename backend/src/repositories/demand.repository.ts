import { RowDataPacket, ResultSetHeader, Pool, PoolConnection } from 'mysql2/promise';
import { dbPool } from '../config/db';

export interface DisciplineDemandItemRow {
  item_id?: number;
  demand_id?: number;
  task_id?: number | null;
  wbs_id?: number | null;
  survey_id?: number | null;
  item_name: string;
  description?: string | null;
  unit?: string;
  approved_quantity: number;
  approved_rate: number;
  amount: number;
  completion_percentage?: number;
  completion_date?: string | null;
  created_at?: string;
}

export interface DisciplineDemandRow {
  demand_id: number;
  demand_number: string;
  project_id: number;
  project_customer_id?: number | null;
  allocation_id?: number | null;
  customer_id: number;
  quotation_id: number;
  discipline_id?: number | null;
  survey_id?: number | null;
  invoice_id?: number | null;
  slab_id?: number | null;
  demand_type: 'receipt_demand' | 'survey_completion_demand';
  unit_number?: string | null;
  floor_number?: string | null;
  unit_type?: string | null;
  carpet_area_sqft?: number | null;
  basic_value: number;
  discount_amount?: number;
  discount_percentage?: number;
  taxable_amount?: number;
  other_charges: number;
  agreement_value: number;
  stamp_duty: number;
  registration_fee: number;
  gst_tax_amount: number;
  total_tax_amount: number;
  tax_percentage?: number;
  tax_name?: string | null;
  tax_type?: string | null;
  foreign_tax_amount?: number;
  grand_total: number;
  previously_paid_amount: number;
  now_pay_amount: number;
  pending_balance_amount: number;
  currency_id: number;
  exchange_rate: number;
  reporting_period_from?: string | null;
  reporting_period_to?: string | null;
  work_description?: string | null;
  remarks?: string | null;
  status:
    | 'draft'
    | 'submitted'
    | 'sent'
    | 'under_verification'
    | 'verified'
    | 'approved'
    | 'invoiced'
    | 'partially_paid'
    | 'paid'
    | 'cancelled'
    | 'rejected';
  created_by?: number | null;
  verified_by?: number | null;
  verified_at?: string | null;
  approved_by?: number | null;
  approved_at?: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: number;
  deleted_at?: string | null;

  // Joined fields
  project_name?: string;
  project_code?: string;
  allocation_code?: string | null;
  allocation_name?: string | null;
  customer_name?: string;
  customer_email?: string;
  customer_phone?: string;
  customer_address?: string;
  customer_gstin?: string;
  quotation_number?: string;
  discipline_name?: string;
  survey_code?: string;
  report_number?: string;
  invoice_number?: string;
  invoice_status?: string;
  currency_code?: string;
  currency_symbol?: string;
  slab_name?: string;
  items?: DisciplineDemandItemRow[];
  photos?: any[];
}

export class DemandRepository {
  private static instance: DemandRepository;

  public static getInstance(): DemandRepository {
    if (!DemandRepository.instance) {
      DemandRepository.instance = new DemandRepository();
    }
    return DemandRepository.instance;
  }

  public async generateDemandNumber(conn?: PoolConnection): Promise<string> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const yearMonth = new Date().toISOString().slice(0, 7).replace('-', '');
    const prefix = `DMD-${yearMonth}-`;
    const [rows] = await executor.query<RowDataPacket[]>(
      `SELECT demand_number FROM discipline_demands WHERE demand_number LIKE ? ORDER BY demand_id DESC LIMIT 1`,
      [`${prefix}%`]
    );

    let nextNum = 1;
    if (rows.length > 0) {
      const parts = rows[0].demand_number.split('-');
      const lastSeq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastSeq)) {
        nextNum = lastSeq + 1;
      }
    }
    return `${prefix}${String(nextNum).padStart(3, '0')}`;
  }

  public async create(data: Partial<DisciplineDemandRow>, items: DisciplineDemandItemRow[] = [], conn?: PoolConnection): Promise<number> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const demandNumber = data.demand_number || (await this.generateDemandNumber(conn));

    const [res] = await executor.query<ResultSetHeader>(
      `INSERT INTO discipline_demands (
        demand_number, project_id, project_customer_id, allocation_id, customer_id, quotation_id, discipline_id, survey_id, invoice_id, slab_id,
        demand_type, unit_number, floor_number, unit_type, carpet_area_sqft, basic_value, discount_amount, discount_percentage,
        taxable_amount, other_charges, agreement_value, stamp_duty, registration_fee, tax_percentage, tax_name, tax_type,
        gst_tax_amount, foreign_tax_amount, total_tax_amount, grand_total,
        previously_paid_amount, now_pay_amount, pending_balance_amount, currency_id, exchange_rate,
        reporting_period_from, reporting_period_to, work_description, remarks, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        demandNumber,
        data.project_id,
        data.project_customer_id || null,
        data.allocation_id || null,
        data.customer_id,
        data.quotation_id,
        data.discipline_id || null,
        data.survey_id || null,
        data.invoice_id || null,
        data.slab_id || null,
        data.demand_type || 'survey_completion_demand',
        data.unit_number || null,
        data.floor_number || null,
        data.unit_type || null,
        data.carpet_area_sqft || null,
        data.basic_value || 0,
        data.discount_amount || 0,
        data.discount_percentage || 0,
        data.taxable_amount || data.basic_value || 0,
        data.other_charges || 0,
        data.agreement_value || data.basic_value || 0,
        data.stamp_duty || 0,
        data.registration_fee || 0,
        data.tax_percentage || 0,
        data.tax_name || null,
        data.tax_type || null,
        data.gst_tax_amount || 0,
        data.foreign_tax_amount || 0,
        data.total_tax_amount || 0,
        data.grand_total || 0,
        data.previously_paid_amount || 0,
        data.now_pay_amount || 0,
        data.pending_balance_amount || 0,
        data.currency_id || 1,
        data.exchange_rate || 1.0,
        data.reporting_period_from || null,
        data.reporting_period_to || null,
        data.work_description || null,
        data.remarks || null,
        data.status || 'draft',
        data.created_by || null,
      ]
    );

    const demandId = res.insertId;

    if (items && items.length > 0) {
      for (const itm of items) {
        await executor.query(
          `INSERT INTO discipline_demand_items (
            demand_id, task_id, wbs_id, survey_id, item_name, description, unit, approved_quantity, approved_rate, amount, completion_percentage, completion_date
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            demandId,
            itm.task_id || null,
            itm.wbs_id || null,
            itm.survey_id || data.survey_id || null,
            itm.item_name,
            itm.description || null,
            itm.unit || 'Lot',
            itm.approved_quantity || 1,
            itm.approved_rate || 0,
            itm.amount || 0,
            itm.completion_percentage || 100,
            itm.completion_date || null,
          ]
        );
      }
    }

    return demandId;
  }

  public async findById(demandId: number, conn?: PoolConnection): Promise<DisciplineDemandRow | null> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const [rows] = await executor.query<RowDataPacket[]>(
      `SELECT d.*,
              p.project_name, p.project_code,
              pa.allocation_code, pa.allocation_name,
              c.customer_name AS customer_name, c.email AS customer_email, c.contact_number AS customer_phone,
              c.address AS customer_address, c.gst_number AS customer_gstin,
              q.quotation_code AS quotation_number,
              disc.discipline_name,
              s.survey_code, s.report_number, s.document_number, s.revision_number,
              s.prepared_by_name, s.verified_by_name, s.endorsed_by_name, s.observations,
              i.invoice_number, i.status AS invoice_status,
              curr.currency_code AS currency_code, curr.symbol AS currency_symbol
       FROM discipline_demands d
       JOIN projects p ON d.project_id = p.project_id
       JOIN customers c ON d.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON d.allocation_id = pa.id
       LEFT JOIN quotations q ON d.quotation_id = q.quotation_id
       LEFT JOIN disciplines disc ON d.discipline_id = disc.discipline_id
       LEFT JOIN site_surveys s ON d.survey_id = s.survey_id
       LEFT JOIN invoices i ON d.invoice_id = i.invoice_id
       LEFT JOIN currencies curr ON d.currency_id = curr.currency_id
       WHERE d.demand_id = ? AND d.is_deleted = 0`,
      [demandId]
    );

    if (rows.length === 0) return null;
    const demand = rows[0] as DisciplineDemandRow;

    // Fetch items
    const [itemRows] = await executor.query<RowDataPacket[]>(
      `SELECT * FROM discipline_demand_items WHERE demand_id = ? ORDER BY item_id ASC`,
      [demandId]
    );
    demand.items = itemRows as DisciplineDemandItemRow[];

    // If survey is linked, fetch photos
    if (demand.survey_id) {
      const [photoRows] = await executor.query<RowDataPacket[]>(
        `SELECT * FROM site_survey_photos WHERE survey_id = ? ORDER BY display_order ASC, photo_id ASC`,
        [demand.survey_id]
      );
      demand.photos = photoRows;
    }

    return demand;
  }

  public async findAll(filters: {
    project_id?: number;
    project_customer_id?: number;
    allocation_id?: number;
    customer_id?: number;
    demand_type?: string;
    status?: string;
    from_date?: string;
    to_date?: string;
    search?: string;
    manager_id?: number;
  } = {}): Promise<DisciplineDemandRow[]> {
    const conditions: string[] = ['d.is_deleted = 0'];
    const params: any[] = [];

    if (filters.manager_id) {
      conditions.push('(d.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) OR p.project_manager_id = ?)');
      params.push(filters.manager_id, filters.manager_id);
    }
    if (filters.project_id) {
      conditions.push('d.project_id = ?');
      params.push(filters.project_id);
    }
    if (filters.project_customer_id) {
      conditions.push('d.project_customer_id = ?');
      params.push(filters.project_customer_id);
    }
    if (filters.allocation_id) {
      conditions.push('d.allocation_id = ?');
      params.push(filters.allocation_id);
    }
    if (filters.customer_id) {
      conditions.push('d.customer_id = ?');
      params.push(filters.customer_id);
    }
    if (filters.demand_type) {
      conditions.push('d.demand_type = ?');
      params.push(filters.demand_type);
    }
    if (filters.status) {
      conditions.push('d.status = ?');
      params.push(filters.status);
    }
    if (filters.from_date) {
      conditions.push('DATE(d.created_at) >= ?');
      params.push(filters.from_date);
    }
    if (filters.to_date) {
      conditions.push('DATE(d.created_at) <= ?');
      params.push(filters.to_date);
    }
    if (filters.search) {
      conditions.push('(d.demand_number LIKE ? OR p.project_name LIKE ? OR c.customer_name LIKE ?)');
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT d.*,
              p.project_name, p.project_code,
              pa.allocation_code, pa.allocation_name,
              c.customer_name AS customer_name,
              q.quotation_code AS quotation_number,
              disc.discipline_name,
              s.survey_code, s.report_number,
              i.invoice_number, i.status AS invoice_status,
              curr.currency_code AS currency_code, curr.symbol AS currency_symbol
       FROM discipline_demands d
       JOIN projects p ON d.project_id = p.project_id
       JOIN customers c ON d.customer_id = c.customer_id
       LEFT JOIN project_allocations pa ON d.allocation_id = pa.id
       LEFT JOIN quotations q ON d.quotation_id = q.quotation_id
       LEFT JOIN disciplines disc ON d.discipline_id = disc.discipline_id
       LEFT JOIN site_surveys s ON d.survey_id = s.survey_id
       LEFT JOIN invoices i ON d.invoice_id = i.invoice_id
       LEFT JOIN currencies curr ON d.currency_id = curr.currency_id
       ${whereClause}
       ORDER BY d.demand_id DESC`,
      params
    );

    return rows as DisciplineDemandRow[];
  }

  public async updateStatus(
    demandId: number,
    status: string,
    meta: {
      verified_by?: number;
      verified_at?: string;
      approved_by?: number;
      approved_at?: string;
    } = {},
    conn?: PoolConnection
  ): Promise<boolean> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const updates: string[] = ['status = ?'];
    const params: any[] = [status];

    if (meta.verified_by) {
      updates.push('verified_by = ?', 'verified_at = NOW()');
      params.push(meta.verified_by);
    }
    if (meta.approved_by) {
      updates.push('approved_by = ?', 'approved_at = NOW()');
      params.push(meta.approved_by);
    }

    params.push(demandId);

    const [res] = await executor.query<ResultSetHeader>(
      `UPDATE discipline_demands SET ${updates.join(', ')} WHERE demand_id = ?`,
      params
    );
    return res.affectedRows > 0;
  }

  public async linkInvoice(demandId: number, invoiceId: number, conn?: PoolConnection): Promise<boolean> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const [res] = await executor.query<ResultSetHeader>(
      `UPDATE discipline_demands SET invoice_id = ?, status = 'invoiced' WHERE demand_id = ?`,
      [invoiceId, demandId]
    );
    await executor.query(`UPDATE invoices SET demand_id = ? WHERE invoice_id = ?`, [demandId, invoiceId]);
    return res.affectedRows > 0;
  }

  public async linkSurvey(demandId: number, surveyId: number, conn?: PoolConnection): Promise<boolean> {
    const executor: Pool | PoolConnection = conn || dbPool;
    const [res] = await executor.query<ResultSetHeader>(
      `UPDATE discipline_demands SET survey_id = ? WHERE demand_id = ?`,
      [surveyId, demandId]
    );
    await executor.query(`UPDATE site_surveys SET demand_id = ? WHERE survey_id = ?`, [demandId, surveyId]);
    return res.affectedRows > 0;
  }

  /**
   * Retrieves completed tasks that have NOT been demanded yet.
   * Matches task to quotation items or discipline items to obtain approved rates.
   */
  public async getEligibleCompletedTasks(
    projectId: number,
    disciplineId?: number,
    allocationId?: number,
    quotationId?: number
  ): Promise<any[]> {
    const discCondition = disciplineId ? 'AND (t.discipline_id = ? OR pw.quotation_discipline_id = ? OR pw.wbs_id = ? OR pw.id = ?)' : '';
    const allocCondition = allocationId ? 'AND (t.allocation_id = ? OR t.allocation_id IS NULL)' : '';
    const quotationJoin = quotationId
      ? 'LEFT JOIN quotations q ON q.quotation_id = ?'
      : allocationId
        ? `LEFT JOIN quotations q ON (q.project_id = t.project_id AND (q.allocation_id = ? OR q.allocation_id IS NULL) AND q.status = 'approved')`
        : `LEFT JOIN quotations q ON (q.project_id = t.project_id OR q.quotation_id = (SELECT source_quotation_id FROM projects WHERE project_id = t.project_id)) AND q.status = 'approved'`;

    const params: any[] = [];
    if (quotationId) params.push(quotationId);
    else if (allocationId) params.push(allocationId);
    params.push(projectId);
    if (disciplineId) params.push(disciplineId, disciplineId, disciplineId, disciplineId);
    if (allocationId) params.push(allocationId);

    // Exclude tasks already included in an active demand
    const sql = `
      SELECT t.task_id, t.wbs_id, t.task_name, t.description, t.target_date, t.progress_percentage,
             t.status, t.actual_end_date, t.allocation_id,
             COALESCE(t.actual_end_date, DATE(t.updated_at), CURDATE()) AS completion_date,
             t.estimated_hours,
             COALESCE(t.discipline_id, pw.quotation_discipline_id, pw.wbs_id, pw.id) AS discipline_id,
             COALESCE(disc.discipline_name, pw.wbs_name, 'Discipline Scope') AS discipline_name,
             pw.wbs_name, pw.wbs_code,
             COALESCE(NULLIF(pw.rate, 0.00), NULLIF(qd.rate, 0.00), NULLIF(t.budget_amount, 0.00), NULLIF(qd.amount, 0.00), 2500.00) AS approved_rate,
             COALESCE(qd.unit, pw.unit, 'Lot') AS unit,
             COALESCE(NULLIF(pw.actual_quantity, 0.00), NULLIF(pw.planned_quantity, 0.00), qd.quantity, 1.00) AS approved_quantity,
             CASE WHEN (t.progress_percentage >= 100 OR t.status = 'completed') THEN 1 ELSE 0 END AS is_completed
      FROM tasks t
      LEFT JOIN project_wbs pw ON (t.wbs_id = pw.id OR (t.wbs_id = pw.wbs_id AND pw.project_id = t.project_id AND pw.deleted_at IS NULL))
      LEFT JOIN disciplines disc ON COALESCE(t.discipline_id, pw.quotation_discipline_id, pw.wbs_id) = disc.discipline_id
      ${quotationJoin}
      LEFT JOIN quotation_disciplines qd ON qd.quotation_id = q.quotation_id AND (qd.discipline_id = t.discipline_id OR qd.id = pw.quotation_discipline_id OR qd.discipline_id = pw.wbs_id)
      WHERE t.project_id = ?
        ${discCondition}
        ${allocCondition}
        AND t.task_id NOT IN (
          SELECT ddi.task_id 
          FROM discipline_demand_items ddi
          JOIN discipline_demands dd ON ddi.demand_id = dd.demand_id
          WHERE dd.project_id = ? AND dd.is_deleted = 0 AND dd.status NOT IN ('cancelled', 'rejected') AND ddi.task_id IS NOT NULL
        )
      GROUP BY t.task_id
      ORDER BY is_completed DESC, t.task_id ASC
    `;

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, [...params, projectId]);
    return rows;
  }

  /**
   * Checks whether a task is already associated with an active (non-cancelled, non-rejected) demand.
   */
  public async isTaskAlreadyDemanded(taskId: number, excludeDemandId?: number): Promise<{ isDemanded: boolean; demand?: any }> {
    let sql = `
      SELECT dd.demand_id, dd.demand_number, dd.status, dd.created_at, ddi.item_name
      FROM discipline_demand_items ddi
      JOIN discipline_demands dd ON ddi.demand_id = dd.demand_id
      WHERE ddi.task_id = ? AND dd.is_deleted = 0 AND dd.status NOT IN ('cancelled', 'rejected')
    `;
    const params: any[] = [taskId];
    if (excludeDemandId) {
      sql += ` AND dd.demand_id != ?`;
      params.push(excludeDemandId);
    }
    sql += ` LIMIT 1`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    if (rows.length > 0) {
      return { isDemanded: true, demand: rows[0] };
    }
    return { isDemanded: false };
  }

  /**
   * Cancels a demand if not already paid.
   */
  public async cancelDemand(demandId: number, reason: string, userId?: number): Promise<boolean> {
    const [res] = await dbPool.query<ResultSetHeader>(
      `UPDATE discipline_demands 
       SET status = 'cancelled', remarks = CONCAT(COALESCE(remarks, ''), '\n[CANCELLED]: ', ?)
       WHERE demand_id = ? AND status NOT IN ('paid', 'cancelled')`,
      [reason || 'Cancelled by user', demandId]
    );
    return res.affectedRows > 0;
  }

  public async getProjectDemandSummary(projectId: number, projectCustomerId?: number): Promise<{
    total_demanded: number;
    total_invoiced: number;
    total_paid: number;
    pending_balance: number;
    demand_count: number;
  }> {
    const custFilter = projectCustomerId ? ' AND project_customer_id = ?' : '';
    const params = projectCustomerId ? [projectId, projectCustomerId] : [projectId];
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT 
         COUNT(*) AS demand_count,
         COALESCE(SUM(now_pay_amount), 0) AS total_demanded,
         COALESCE(SUM(CASE WHEN invoice_id IS NOT NULL THEN now_pay_amount ELSE 0 END), 0) AS total_invoiced,
         COALESCE(SUM(previously_paid_amount), 0) AS total_paid,
         COALESCE(SUM(pending_balance_amount), 0) AS pending_balance
       FROM discipline_demands
       WHERE project_id = ? AND is_deleted = 0 AND status NOT IN ('cancelled', 'rejected')${custFilter}`,
      params
    );

    return {
      total_demanded: Number(rows[0]?.total_demanded || 0),
      total_invoiced: Number(rows[0]?.total_invoiced || 0),
      total_paid: Number(rows[0]?.total_paid || 0),
      pending_balance: Number(rows[0]?.pending_balance || 0),
      demand_count: Number(rows[0]?.demand_count || 0),
    };
  }
}
