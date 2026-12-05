import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export class MaterialRepository {
  // ── 1. Material Master ───────────────────────────────────────────────────
  async getMaterials(filters: { category?: string; status?: string; search?: string } = {}): Promise<any[]> {
    let sql = `
      SELECT m.*,
        COALESCE((SELECT SUM(msb.on_hand_qty - msb.reserved_qty) FROM material_store_balances msb WHERE msb.material_id = m.material_id), 0) AS available_stock,
        COALESCE((SELECT SUM(msb.on_hand_qty) FROM material_store_balances msb WHERE msb.material_id = m.material_id), 0) AS on_hand_stock
      FROM materials m 
      WHERE COALESCE(m.is_deleted, 0) = 0`;
    const params: any[] = [];

    if (filters.category) {
      sql += ` AND m.category = ?`;
      params.push(filters.category);
    }
    if (filters.status) {
      sql += ` AND m.status = ?`;
      params.push(filters.status);
    }
    if (filters.search) {
      sql += ` AND (m.material_name LIKE ? OR m.material_code LIKE ? OR m.category LIKE ?)`;
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }

    sql += ` ORDER BY m.material_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async getMaterialById(id: number): Promise<any | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT m.*,
         COALESCE((SELECT SUM(msb.on_hand_qty - msb.reserved_qty) FROM material_store_balances msb WHERE msb.material_id = m.material_id), 0) AS available_stock,
         COALESCE((SELECT SUM(msb.on_hand_qty) FROM material_store_balances msb WHERE msb.material_id = m.material_id), 0) AS on_hand_stock
       FROM materials m WHERE m.material_id = ? AND COALESCE(m.is_deleted, 0) = 0`,
      [id]
    );
    return rows[0] || null;
  }

  async createMaterial(data: any): Promise<number> {
    const code = data.material_code || `MAT-${Date.now().toString().slice(-4)}`;
    const purchaseRate = data.purchase_rate !== undefined ? Number(data.purchase_rate) : (data.rate !== undefined ? Number(data.rate) : 0);
    const billingRate = data.billing_rate !== undefined ? Number(data.billing_rate) : purchaseRate;

    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO materials (
        material_code, material_name, category, description, unit, brand_spec,
        rate, purchase_rate, billing_rate, hsn_sac_code, tax_percentage,
        min_stock_level, reorder_level, vendor_id, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code, data.material_name, data.category || null, data.description || null,
        data.unit || 'Nos', data.brand_spec || null,
        purchaseRate, purchaseRate, billingRate,
        data.hsn_sac_code || null,
        data.tax_percentage !== undefined ? Number(data.tax_percentage) : 18.00,
        data.min_stock_level !== undefined ? Number(data.min_stock_level) : 0.00,
        data.reorder_level !== undefined ? Number(data.reorder_level) : 0.00,
        data.vendor_id ? Number(data.vendor_id) : null,
        data.status || 'active'
      ]
    );
    return res.insertId;
  }

  async updateMaterial(id: number, data: any): Promise<boolean> {
    const fields: string[] = [];
    const params: any[] = [];
    const editable = [
      'material_name', 'category', 'description', 'unit', 'brand_spec',
      'rate', 'purchase_rate', 'billing_rate', 'hsn_sac_code', 'tax_percentage',
      'min_stock_level', 'reorder_level', 'vendor_id', 'status'
    ];

    for (const key of editable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(data[key]);
      }
    }
    if (!fields.length) return false;
    params.push(id);
    const [res] = await dbPool.query<ResultSetHeader>(`UPDATE materials SET ${fields.join(', ')} WHERE material_id = ?`, params);
    return res.affectedRows > 0;
  }

  async deleteMaterial(id: number): Promise<boolean> {
    const [ledgerRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM stock_ledger WHERE material_id = ?`,
      [id]
    );
    if (Number(ledgerRows[0]?.cnt || 0) > 0) {
      const err: any = new Error('Cannot delete material with existing stock ledger transactions. Deactivate it instead.');
      err.statusCode = 409;
      throw err;
    }
    const [poRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM purchase_order_items WHERE material_id = ?`,
      [id]
    );
    if (Number(poRows[0]?.cnt || 0) > 0) {
      const err: any = new Error('Cannot delete material referenced by purchase orders. Deactivate it instead.');
      err.statusCode = 409;
      throw err;
    }
    const [res] = await dbPool.query<ResultSetHeader>(
      `UPDATE materials SET is_deleted = 1, deleted_at = NOW(), status = 'inactive' WHERE material_id = ?`,
      [id]
    );
    return res.affectedRows > 0;
  }

  // ── 2. Material Quotations ─────────────────────────────────────────────
  async getQuotations(filters: { project_id?: number; wbs_id?: number; status?: string } = {}): Promise<any[]> {
    let sql = `
      SELECT q.*, p.project_name, w.wbs_name,
             (SELECT COUNT(*) FROM material_quotation_items WHERE quotation_id = q.quotation_id) AS item_count,
             (SELECT SUM(total_amount) FROM material_quotation_items WHERE quotation_id = q.quotation_id) AS total_amount
      FROM material_quotations q
      LEFT JOIN projects p ON q.project_id = p.project_id
      LEFT JOIN project_wbs pw ON q.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.project_id) { sql += ` AND q.project_id = ?`; params.push(filters.project_id); }
    if (filters.wbs_id) { sql += ` AND q.wbs_id = ?`; params.push(filters.wbs_id); }
    if (filters.status) { sql += ` AND q.status = ?`; params.push(filters.status); }

    sql += ` ORDER BY q.quotation_date DESC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async getQuotationById(id: number): Promise<any | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT q.*, p.project_name, w.wbs_name
       FROM material_quotations q
       LEFT JOIN projects p ON q.project_id = p.project_id
       LEFT JOIN project_wbs pw ON q.wbs_id = pw.id
       LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
       WHERE q.quotation_id = ?`,
      [id]
    );
    if (!rows.length) return null;
    const quotation = rows[0];

    const [items] = await dbPool.query<RowDataPacket[]>(
      `SELECT qi.*, m.material_name, m.material_code, m.unit
       FROM material_quotation_items qi
       JOIN materials m ON qi.material_id = m.material_id
       WHERE qi.quotation_id = ?`,
      [id]
    );
    quotation.items = items;
    return quotation;
  }

  async createQuotation(data: any, items: any[]): Promise<number> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [res]: any = await conn.query(
        `INSERT INTO material_quotations (
          project_id, wbs_id, quotation_date, status, created_by
        ) VALUES (?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE quotation_date = VALUES(quotation_date), status = VALUES(status)`,
        [
          data.project_id, data.wbs_id, data.quotation_date || new Date().toISOString().split('T')[0],
          data.status || 'draft', data.created_by || null
        ]
      );
      
      const quotationId = res.insertId || (await conn.query<RowDataPacket[]>(`SELECT quotation_id FROM material_quotations WHERE project_id = ? AND wbs_id = ?`, [data.project_id, data.wbs_id]))[0][0].quotation_id;
      
      // Delete existing items if updating
      await conn.query(`DELETE FROM material_quotation_items WHERE quotation_id = ?`, [quotationId]);

      if (items && items.length > 0) {
        for (const item of items) {
          const plannedQty = Number(item.planned_quantity || 0);
          const rate = Number(item.rate || 0);
          const plannedAmt = plannedQty * rate;
          const taxPct = Number(item.tax_percentage || 0);
          const taxAmt = (plannedAmt * taxPct) / 100;
          const totalAmt = plannedAmt + taxAmt;

          await conn.query(
            `INSERT INTO material_quotation_items (quotation_id, material_id, planned_quantity, rate, planned_amount, tax_percentage, tax_amount, total_amount)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [quotationId, item.material_id, plannedQty, rate, plannedAmt, taxPct, taxAmt, totalAmt]
          );
        }
      }
      await conn.commit();
      return quotationId;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async updateQuotationStatus(id: number, status: string): Promise<boolean> {
    const [res] = await dbPool.query<ResultSetHeader>(`UPDATE material_quotations SET status = ? WHERE quotation_id = ?`, [status, id]);
    return res.affectedRows > 0;
  }

  // ── 3. Monthly Material Surveys ─────────────────────────────────────────
  async getSurveys(filters: { project_id?: number; wbs_id?: number; status?: string } = {}): Promise<any[]> {
    let sql = `
      SELECT s.*, p.project_name, w.wbs_name
      FROM material_surveys s
      LEFT JOIN projects p ON s.project_id = p.project_id
      LEFT JOIN project_wbs pw ON s.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (filters.project_id) { sql += ` AND s.project_id = ?`; params.push(filters.project_id); }
    if (filters.wbs_id) { sql += ` AND s.wbs_id = ?`; params.push(filters.wbs_id); }
    if (filters.status) { sql += ` AND s.status = ?`; params.push(filters.status); }

    sql += ` ORDER BY s.survey_date DESC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async getSurveyById(id: number): Promise<any | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT s.*, p.project_name, w.wbs_name
       FROM material_surveys s
       LEFT JOIN projects p ON s.project_id = p.project_id
       LEFT JOIN project_wbs pw ON s.wbs_id = pw.id
       LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
       WHERE s.survey_id = ?`,
      [id]
    );
    if (!rows.length) return null;
    const survey = rows[0];

    const [items] = await dbPool.query<RowDataPacket[]>(
      `SELECT si.*, m.material_name, m.material_code, m.unit
       FROM material_survey_items si
       JOIN materials m ON si.material_id = m.material_id
       WHERE si.survey_id = ?`,
      [id]
    );
    survey.items = items;
    return survey;
  }

  async createSurvey(data: any, items: any[]): Promise<number> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [res]: any = await conn.query(
        `INSERT INTO material_surveys (
          project_id, wbs_id, survey_date, survey_month, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          data.project_id, data.wbs_id, data.survey_date, data.survey_month,
          data.status || 'draft', data.created_by || null
        ]
      );
      const surveyId = res.insertId;

      for (const item of items) {
        const opQty = Number(item.opening_qty || 0);
        const addQty = Number(item.added_qty || 0);
        const usedQty = Number(item.used_qty || 0);
        const wastQty = Number(item.wastage_qty || 0);
        const remQty = opQty + addQty - usedQty - wastQty;

        const rate = Number(item.rate || 0);
        const usedCost = usedQty * rate;
        const remCost = remQty * rate;

        await conn.query(
          `INSERT INTO material_survey_items (survey_id, material_id, opening_qty, added_qty, used_qty, wastage_qty, remaining_qty, rate, used_cost, remaining_cost)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [surveyId, item.material_id, opQty, addQty, usedQty, wastQty, remQty, rate, usedCost, remCost]
        );
      }
      
      await conn.commit();
      return surveyId;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async updateSurveyStatus(id: number, status: string): Promise<boolean> {
    const [res] = await dbPool.query<ResultSetHeader>(`UPDATE material_surveys SET status = ? WHERE survey_id = ?`, [status, id]);
    return res.affectedRows > 0;
  }

  // ── 4. Reports & Cost Summaries ─────────────────────────────────────────
  async getProjectMaterialReport(projectId?: number): Promise<any[]> {
    let sql = `
      SELECT 
        p.project_name,
        w.wbs_name,
        m.material_name,
        m.material_code,
        m.category,
        m.unit,
        COALESCE(ind.planned_qty, 0) AS planned_qty,
        COALESCE(ind.planned_amount, 0) AS planned_cost,
        COALESCE(iss.used_qty, 0) AS used_qty,
        COALESCE(iss.used_cost, 0) AS actual_cost,
        COALESCE(iss.remaining_qty, 0) AS remaining_qty,
        COALESCE(iss.remaining_cost, 0) AS remaining_cost,
        (COALESCE(ind.planned_amount, 0) - COALESCE(iss.used_cost, 0)) AS cost_variance
      FROM materials m
      CROSS JOIN projects p
      CROSS JOIN project_wbs pw ON pw.project_id = p.project_id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      LEFT JOIN (
        SELECT q.project_id, q.wbs_id, qi.material_id, 
               SUM(qi.planned_quantity) AS planned_qty,
               SUM(qi.total_amount) AS planned_amount
        FROM material_quotation_items qi
        JOIN material_quotations q ON qi.quotation_id = q.quotation_id
        WHERE q.status = 'approved'
        GROUP BY q.project_id, q.wbs_id, qi.material_id
      ) ind ON ind.project_id = p.project_id AND ind.wbs_id = pw.id AND ind.material_id = m.material_id
      LEFT JOIN (
        SELECT s.project_id, s.wbs_id, si.material_id, 
               SUM(si.used_qty) AS used_qty,
               SUM(si.used_cost) AS used_cost,
               (SELECT remaining_qty FROM material_survey_items si2 JOIN material_surveys s2 ON si2.survey_id = s2.survey_id WHERE s2.project_id = s.project_id AND s2.wbs_id = s.wbs_id AND si2.material_id = si.material_id ORDER BY s2.survey_date DESC LIMIT 1) AS remaining_qty,
               (SELECT remaining_cost FROM material_survey_items si2 JOIN material_surveys s2 ON si2.survey_id = s2.survey_id WHERE s2.project_id = s.project_id AND s2.wbs_id = s.wbs_id AND si2.material_id = si.material_id ORDER BY s2.survey_date DESC LIMIT 1) AS remaining_cost
        FROM material_survey_items si
        JOIN material_surveys s ON si.survey_id = s.survey_id
        GROUP BY s.project_id, s.wbs_id, si.material_id
      ) iss ON iss.project_id = p.project_id AND iss.wbs_id = pw.id AND iss.material_id = m.material_id
      WHERE (ind.planned_qty > 0 OR iss.used_qty > 0 OR iss.remaining_qty > 0)
    `;
    const params: any[] = [];
    if (projectId) { sql += ` AND p.project_id = ?`; params.push(projectId); }
    sql += ` ORDER BY p.project_name, w.wbs_name, m.material_name`;

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async getProjectCostSummary(projectId: number): Promise<any> {
    const [proj] = await dbPool.query<RowDataPacket[]>(`SELECT project_id, project_name, budget_amount FROM projects WHERE project_id = ?`, [projectId]);
    if (!proj.length) return null;

    // Actual Material Cost (from Surveys)
    const [matCost] = await dbPool.query<RowDataPacket[]>(`
      SELECT COALESCE(SUM(si.used_cost), 0) AS total 
      FROM material_survey_items si 
      JOIN material_surveys s ON si.survey_id = s.survey_id 
      WHERE s.project_id = ?
    `, [projectId]);
    const actualMaterialCost = Number(matCost[0].total || 0);

    // Actual Labour/Employee Cost
    const [labCost] = await dbPool.query<RowDataPacket[]>(`SELECT COALESCE(SUM(total_cost), 0) AS total FROM labour_work_logs WHERE project_id = ?`, [projectId]);
    const actualLabourCost = Number(labCost[0].total || 0);

    const plannedBudget = Number(proj[0].budget_amount || 0);
    const totalActualCost = actualMaterialCost + actualLabourCost;
    const costVariance = plannedBudget - totalActualCost;

    return {
      project_id: projectId,
      project_name: proj[0].project_name,
      planned_budget: plannedBudget,
      actual_material_cost: actualMaterialCost,
      actual_labour_cost: actualLabourCost,
      total_vendor_invoices: 0,
      total_actual_cost: totalActualCost,
      cost_variance: costVariance,
    };
  }

  // ── 5. Project Materials Tracking (Material WBS) ───────────────────────
  async syncTaskUsedMaterialsToProject(projectId?: number, wbsId?: number): Promise<void> {
    try {
      let query = `
        SELECT 
          tum.project_id,
          tum.wbs_id,
          tum.material_id,
          tum.material_name,
          tum.unit,
          AVG(tum.rate) as avg_rate,
          SUM(tum.quantity) as total_used_qty,
          SUM(tum.amount) as total_used_cost
        FROM task_used_materials tum
        WHERE 1=1
      `;
      const params: any[] = [];
      if (projectId) {
        query += ` AND tum.project_id = ?`;
        params.push(projectId);
      }
      if (wbsId) {
        query += ` AND tum.wbs_id = ?`;
        params.push(wbsId);
      }
      query += ` GROUP BY tum.project_id, tum.wbs_id, tum.material_id, tum.material_name, tum.unit`;

      const [taskMats] = await dbPool.query<RowDataPacket[]>(query, params);

      for (const tm of taskMats) {
        if (!tm.wbs_id) continue;
        
        // Check if project_materials row exists for this project + WBS + material
        const [existing] = await dbPool.query<RowDataPacket[]>(
          `SELECT * FROM project_materials 
           WHERE project_id = ? AND wbs_id = ? 
             AND ((material_id IS NOT NULL AND material_id = ?) OR material_name = ?)
           LIMIT 1`,
          [tm.project_id, tm.wbs_id, tm.material_id || 0, tm.material_name]
        );

        const usedQty = Number(tm.total_used_qty || 0);
        const usedCost = Number(tm.total_used_cost || 0);

        if (existing.length > 0) {
          const row = existing[0];
          const plannedQty = Number(row.planned_quantity || 0);
          const rate = Number(row.unit_rate || tm.avg_rate || 0);
          const remQty = Math.max(0, plannedQty - usedQty);
          const remCost = remQty * rate;
          const extraQty = Math.max(0, usedQty - plannedQty);

          await dbPool.query(
            `UPDATE project_materials
             SET used_quantity = ?,
                 actual_cost = ?,
                 remaining_quantity = ?,
                 remaining_cost = ?,
                 extra_quantity = ?
             WHERE id = ?`,
            [usedQty, usedCost, remQty, remCost, extraQty, row.id]
          );
        } else {
          // Auto-insert consumed material under this WBS
          const rate = Number(tm.avg_rate || 0);
          await dbPool.query(
            `INSERT INTO project_materials (
               project_id, wbs_id, material_id, material_name, unit, unit_rate,
               planned_quantity, received_quantity, used_quantity, remaining_quantity, extra_quantity,
               planned_cost, actual_cost, remaining_cost, notes
             ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, 0, ?, 0, 'Used in WBS Task')`,
            [
              tm.project_id,
              tm.wbs_id,
              tm.material_id || null,
              tm.material_name,
              tm.unit || 'Nos',
              rate,
              usedQty,
              usedQty,
              usedCost
            ]
          );
        }
      }
    } catch (err) {
      console.error('Error syncing task used materials to project_materials:', err);
    }
  }

  async getProjectMaterials(filters: { project_id?: number | string; wbs_id?: number | string; project_wbs_id?: number | string; search?: string } = {}): Promise<any[]> {
    const projId = filters.project_id ? Number(filters.project_id) : undefined;
    const targetWbsId = filters.wbs_id !== undefined && filters.wbs_id !== '' 
      ? Number(filters.wbs_id) 
      : (filters.project_wbs_id !== undefined && filters.project_wbs_id !== '' ? Number(filters.project_wbs_id) : undefined);

    // Sync task used materials so used quantities and actual costs are always 100% up-to-date
    if (projId) {
      await this.syncTaskUsedMaterialsToProject(projId, targetWbsId);
    }

    let sql = `
      SELECT 
        pm.*,
        p.project_name,
        p.project_code,
        COALESCE(pw.wbs_name, w.wbs_name, 'WBS') AS wbs_name,
        COALESCE(pw.wbs_code, w.wbs_code, '') AS wbs_code,
        m.material_code,
        m.category
      FROM project_materials pm
      JOIN projects p ON pm.project_id = p.project_id
      JOIN project_wbs pw ON pm.wbs_id = pw.id
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      LEFT JOIN materials m ON pm.material_id = m.material_id
      WHERE 1=1
    `;
    const params: any[] = [];
    if (projId) {
      sql += ` AND pm.project_id = ?`;
      params.push(projId);
    }
    if (targetWbsId) {
      sql += ` AND pm.wbs_id = ?`;
      params.push(targetWbsId);
    }
    if (filters.search) {
      sql += ` AND (pm.material_name LIKE ? OR pw.wbs_name LIKE ? OR p.project_name LIKE ?)`;
      params.push(`%${filters.search}%`, `%${filters.search}%`, `%${filters.search}%`);
    }
    sql += ` ORDER BY pm.id DESC`;

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  async getProjectMaterialById(id: number): Promise<any | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT pm.*, p.project_name, w.wbs_name 
       FROM project_materials pm
       LEFT JOIN projects p ON pm.project_id = p.project_id
       LEFT JOIN project_wbs pw ON pm.wbs_id = pw.id
       LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
       WHERE pm.id = ?`,
      [id]
    );
    return rows[0] || null;
  }

  async createProjectMaterial(data: {
    project_id: number;
    wbs_id: number;
    material_id?: number | null;
    material_name: string;
    unit?: string;
    unit_rate?: number;
    planned_quantity?: number;
    notes?: string;
  }): Promise<number> {
    const rate = Number(data.unit_rate || 0);
    const plannedQty = Number(data.planned_quantity || 0);
    const plannedCost = plannedQty * rate;
    const remainingQty = plannedQty;
    const remainingCost = plannedCost;

    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO project_materials (
         project_id, wbs_id, material_id, material_name, unit, unit_rate,
         planned_quantity, received_quantity, used_quantity, remaining_quantity, extra_quantity,
         planned_cost, actual_cost, remaining_cost, notes
       ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, 0, ?, ?)`,
      [
        data.project_id,
        data.wbs_id,
        data.material_id || null,
        data.material_name,
        data.unit || 'Nos',
        rate,
        plannedQty,
        remainingQty,
        plannedCost,
        remainingCost,
        data.notes || null,
      ]
    );
    return res.insertId;
  }

  async updateProjectMaterial(id: number, data: any): Promise<boolean> {
    const existing = await this.getProjectMaterialById(id);
    if (!existing) return false;

    // RULE: Editable stock fields (received_quantity, used_quantity, remaining_quantity, extra_quantity)
    // are REMOVED from manual PUT edits. They are strictly derived values refreshed by StockService.
    const plannedQty = data.planned_quantity !== undefined ? Number(data.planned_quantity) : Number(existing.planned_quantity);
    const rate = data.unit_rate !== undefined ? Number(data.unit_rate) : Number(existing.unit_rate);
    const receivedQty = Number(existing.received_quantity || 0);
    const usedQty = Number(existing.used_quantity || 0);

    const plannedCost = plannedQty * rate;
    const actualCost = usedQty * rate;
    const extraQty = Math.max(0, usedQty - plannedQty);
    const remainingQty = Math.max(0, receivedQty - usedQty);
    const remainingCost = remainingQty * rate;

    const [res] = await dbPool.query<ResultSetHeader>(
      `UPDATE project_materials SET
         material_name = COALESCE(?, material_name),
         unit = COALESCE(?, unit),
         unit_rate = ?,
         planned_quantity = ?,
         remaining_quantity = ?,
         extra_quantity = ?,
         planned_cost = ?,
         actual_cost = ?,
         remaining_cost = ?,
         notes = COALESCE(?, notes)
       WHERE id = ?`,
      [
        data.material_name !== undefined ? data.material_name : existing.material_name,
        data.unit !== undefined ? data.unit : existing.unit,
        rate,
        plannedQty,
        remainingQty,
        extraQty,
        plannedCost,
        actualCost,
        remainingCost,
        data.notes !== undefined ? data.notes : existing.notes,
        id,
      ]
    );
    return res.affectedRows > 0;
  }

  async deleteProjectMaterial(id: number): Promise<boolean> {
    const existing = await this.getProjectMaterialById(id);
    if (!existing) return false;

    // RULE: Never hard-delete a record that has ledger rows or invoice links
    if (existing.material_id) {
      const [ledgerRows]: any = await dbPool.query(
        `SELECT ledger_id FROM stock_ledger 
         WHERE project_id = ? AND wbs_id = ? AND material_id = ? 
         LIMIT 1`,
        [existing.project_id, existing.wbs_id, existing.material_id]
      );
      if (ledgerRows.length > 0) {
        throw new Error(`Cannot delete project material: active stock ledger transactions exist for this item.`);
      }
    }

    const [res] = await dbPool.query<ResultSetHeader>(`DELETE FROM project_materials WHERE id = ?`, [id]);
    return res.affectedRows > 0;
  }

  async logProjectMaterialAction(id: number, data: {
    action_type: 'received' | 'used';
    quantity: number;
    unit_rate?: number;
    log_date?: string;
    notes?: string;
  }): Promise<boolean> {
    const existing = await this.getProjectMaterialById(id);
    if (!existing) throw new Error('Project material record not found');

    const qty = Number(data.quantity);
    if (qty <= 0) throw new Error('Quantity must be greater than zero');

    const rate = data.unit_rate !== undefined ? Number(data.unit_rate) : Number(existing.unit_rate);
    const logDate = data.log_date || new Date().toISOString().split('T')[0];

    // ROUTE TO STOCKSERVICE: Enforce single stock mechanism
    if (existing.material_id) {
      const { StockService } = await import('../services/stock.service');
      const stockSvc = new StockService();

      if (data.action_type === 'received') {
        await stockSvc.post({
          material_id: existing.material_id,
          store_id: 1, // default store
          txn_type: 'grn_receipt',
          qty_in: qty,
          qty_out: 0,
          rate: rate,
          txn_date: logDate,
          project_id: existing.project_id,
          wbs_id: existing.wbs_id,
          remarks: data.notes || `Direct receipt logged for project #${existing.project_id}`,
        });
      } else {
        // Enforces non-negative stock check with HTTP 409
        await stockSvc.post({
          material_id: existing.material_id,
          store_id: 1,
          txn_type: 'issue',
          qty_in: 0,
          qty_out: qty,
          rate: rate,
          txn_date: logDate,
          project_id: existing.project_id,
          wbs_id: existing.wbs_id,
          remarks: data.notes || `Direct usage logged for project #${existing.project_id}`,
        });
      }
      return true;
    }

    // Fallback if material_id was null (unlinked material)
    let receivedQty = Number(existing.received_quantity);
    let usedQty = Number(existing.used_quantity);
    const plannedQty = Number(existing.planned_quantity);

    if (data.action_type === 'received') {
      receivedQty += qty;
    } else if (data.action_type === 'used') {
      usedQty += qty;
    }

    const extraQty = Math.max(0, usedQty - plannedQty);
    const baseQty = receivedQty > 0 ? receivedQty : plannedQty;
    const remainingQty = Math.max(0, baseQty - usedQty);
    const actualCost = usedQty * rate;
    const remainingCost = remainingQty * rate;

    await dbPool.query(
      `UPDATE project_materials SET
         unit_rate = ?,
         received_quantity = ?,
         used_quantity = ?,
         remaining_quantity = ?,
         extra_quantity = ?,
         actual_cost = ?,
         remaining_cost = ?
       WHERE id = ?`,
      [rate, receivedQty, usedQty, remainingQty, extraQty, actualCost, remainingCost, id]
    );

    return true;
  }

  async getProjectMaterialLogs(projectMaterialId: number): Promise<any[]> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM project_material_logs WHERE project_material_id = ? ORDER BY log_date DESC, log_id DESC`,
      [projectMaterialId]
    );
    return rows;
  }
}

