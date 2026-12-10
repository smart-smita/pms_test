import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { AuditService } from './audit.service';

export class DisciplineAllocationService {
  /**
   * List all disciplines (project_wbs) for a project along with their vendor/self allocations
   * and task/quotation rollups.
   */
  static async getProjectDisciplines(projectId: number) {
    const [disciplines] = await dbPool.query<RowDataPacket[]>(
      `SELECT pw.*,
              COALESCE(pw.discipline_name, pw.wbs_name) AS effective_name,
              COALESCE(pw.discipline_code, pw.wbs_code) AS effective_code,
              (SELECT COUNT(*) FROM tasks t WHERE t.wbs_id = pw.id AND t.is_deleted = 0) AS task_count,
              (SELECT COUNT(*) FROM tasks t WHERE t.wbs_id = pw.id AND t.is_deleted = 0 AND t.status = 'completed') AS completed_task_count,
              (SELECT COALESCE(SUM(t.progress_percentage), 0) / NULLIF(COUNT(*), 0)
               FROM tasks t WHERE t.wbs_id = pw.id AND t.is_deleted = 0) AS computed_progress
       FROM project_wbs pw
       WHERE pw.project_id = ? AND pw.deleted_at IS NULL
       ORDER BY pw.display_order ASC, pw.id ASC`,
      [projectId]
    );

    const [allocations] = await dbPool.query<RowDataPacket[]>(
      `SELECT pda.*, v.vendor_name, v.vendor_code, v.email AS vendor_email, v.phone AS vendor_phone
       FROM project_discipline_allocations pda
       LEFT JOIN vendors v ON pda.vendor_id = v.vendor_id
       WHERE pda.project_id = ? AND pda.is_deleted = 0
       ORDER BY pda.id ASC`,
      [projectId]
    );

    const allocByWbs = new Map<number, any[]>();
    for (const a of allocations) {
      const list = allocByWbs.get(a.project_wbs_id) || [];
      list.push(a);
      allocByWbs.set(a.project_wbs_id, list);
    }

    return (disciplines as any[]).map((d) => ({
      ...d,
      attachments_json: typeof d.attachments_json === 'string' ? JSON.parse(d.attachments_json) : (d.attachments_json || []),
      allocations: allocByWbs.get(d.id) || [],
    }));
  }

  /**
   * Add a discipline to a project (prevents duplicate discipline names/codes on the same project).
   */
  static async createDiscipline(projectId: number, data: any, userId?: number, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const nameTrimmed = String(data.discipline_name || '').trim();
      if (!nameTrimmed) throw new Error('Discipline name is required');

      // Prevent duplicate discipline on the same project
      const [dupRows] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM project_wbs
         WHERE project_id = ? AND deleted_at IS NULL
           AND (LOWER(COALESCE(discipline_name, wbs_name)) = LOWER(?)
                OR (? IS NOT NULL AND LOWER(COALESCE(discipline_code, wbs_code)) = LOWER(?)))`,
        [projectId, nameTrimmed, data.discipline_code || null, data.discipline_code || null]
      );
      if (dupRows.length > 0) {
        throw new Error(`Discipline '${nameTrimmed}' already exists on this project.`);
      }

      // Resolve or create master work_breakdown_structures entry if wbs_id not supplied
      let wbsId = data.wbs_id ? Number(data.wbs_id) : null;
      if (!wbsId) {
        const [masterRows] = await conn.query<RowDataPacket[]>(
          `SELECT id FROM work_breakdown_structures WHERE LOWER(wbs_name) = LOWER(?) LIMIT 1`,
          [nameTrimmed]
        );
        if (masterRows.length > 0) {
          wbsId = masterRows[0].id;
        } else {
          const code = data.discipline_code?.trim() || `DISC-${Date.now().toString().slice(-5)}`;
          const [insWbs] = await conn.query<ResultSetHeader>(
            `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, description, status) VALUES (?, ?, ?, 1)`,
            [code, nameTrimmed, data.description || null]
          );
          wbsId = insWbs.insertId;
        }
      }

      const discCode = data.discipline_code?.trim() || `DISC-${Date.now().toString().slice(-5)}`;
      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO project_wbs (
           project_id, wbs_template_id, wbs_id, wbs_code, discipline_code, wbs_name, discipline_name,
           discipline_category, work_type, work_ownership, wbs_type,
           description, budget_amount, original_budget_amount, total_hours, planned_quantity, unit,
           start_date, end_date, status, note, attachments_json, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'discipline', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          data.wbs_template_id ? Number(data.wbs_template_id) : null,
          wbsId,
          discCode,
          discCode,
          nameTrimmed,
          nameTrimmed,
          data.discipline_category || null,
          data.work_type || null,
          data.work_ownership || 'self',
          data.description || null,
          Number(data.budget_amount || 0),
          Number(data.budget_amount || 0),
          Number(data.total_hours || 0),
          Number(data.planned_quantity || 0),
          data.unit || null,
          data.start_date || null,
          data.end_date || null,
          typeof data.status === 'number' ? data.status : (data.status === 'inactive' || data.status === 'cancelled' ? 0 : 1),
          data.note || null,
          data.attachments_json ? JSON.stringify(data.attachments_json) : null,
          userId || null,
        ]
      );

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CREATE_PROJECT_DISCIPLINE',
        module: 'discipline_management',
        description: `Added discipline '${nameTrimmed}' to project #${projectId}`,
        record_id: res.insertId,
        new_value: data,
        ip_address: ip,
      });

      const list = await this.getProjectDisciplines(projectId);
      return list.find((d) => d.id === res.insertId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async updateDiscipline(projectId: number, disciplineRowId: number, data: any, userId?: number, ip?: string) {
    const fields: string[] = [];
    const params: any[] = [];

    if (data.discipline_name !== undefined) {
      const nameTrimmed = String(data.discipline_name).trim();
      const [dup] = await dbPool.query<RowDataPacket[]>(
        `SELECT id FROM project_wbs
         WHERE project_id = ? AND id <> ? AND deleted_at IS NULL
           AND LOWER(COALESCE(discipline_name, wbs_name)) = LOWER(?)`,
        [projectId, disciplineRowId, nameTrimmed]
      );
      if (dup.length > 0) throw new Error(`Discipline '${nameTrimmed}' already exists on this project.`);
      fields.push('wbs_name = ?', 'discipline_name = ?');
      params.push(nameTrimmed, nameTrimmed);
    }
    if (data.discipline_code !== undefined) {
      fields.push('wbs_code = ?', 'discipline_code = ?');
      params.push(data.discipline_code, data.discipline_code);
    }
    if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description); }
    if (data.discipline_category !== undefined) { fields.push('discipline_category = ?'); params.push(data.discipline_category); }
    if (data.work_type !== undefined) { fields.push('work_type = ?'); params.push(data.work_type); }
    if (data.work_ownership !== undefined) { fields.push('work_ownership = ?'); params.push(data.work_ownership); }
    if (data.budget_amount !== undefined) { fields.push('budget_amount = ?'); params.push(Number(data.budget_amount)); }
    if (data.total_hours !== undefined) { fields.push('total_hours = ?'); params.push(Number(data.total_hours)); }
    if (data.planned_quantity !== undefined) { fields.push('planned_quantity = ?'); params.push(Number(data.planned_quantity)); }
    if (data.unit !== undefined) { fields.push('unit = ?'); params.push(data.unit); }
    if (data.start_date !== undefined) { fields.push('start_date = ?'); params.push(data.start_date || null); }
    if (data.end_date !== undefined) { fields.push('end_date = ?'); params.push(data.end_date || null); }
    if (data.status !== undefined) {
      fields.push('status = ?');
      params.push(typeof data.status === 'number' ? data.status : (data.status === 'inactive' || data.status === 'cancelled' ? 0 : 1));
    }
    if (data.note !== undefined) { fields.push('note = ?'); params.push(data.note); }
    if (data.attachments_json !== undefined) {
      fields.push('attachments_json = ?');
      params.push(data.attachments_json ? JSON.stringify(data.attachments_json) : null);
    }

    if (fields.length > 0) {
      params.push(disciplineRowId, projectId);
      await dbPool.query(
        `UPDATE project_wbs SET ${fields.join(', ')}, updated_by = ? WHERE id = ? AND project_id = ?`,
        [...params.slice(0, -2), userId || null, disciplineRowId, projectId]
      );
    }

    await AuditService.log({
      user_id: userId,
      action: 'UPDATE_PROJECT_DISCIPLINE',
      module: 'discipline_management',
      description: `Updated discipline #${disciplineRowId} on project #${projectId}`,
      record_id: disciplineRowId,
      new_value: data,
      ip_address: ip,
    });

    const list = await this.getProjectDisciplines(projectId);
    return list.find((d) => d.id === disciplineRowId);
  }

  /**
   * Allocate work under a discipline to a Vendor or Self (supports multiple vendors & split ownership).
   * Enforces transactional discipline budget & hours limits with SELECT ... FOR UPDATE.
   */
  static async createAllocation(projectId: number, data: any, userId?: number, ip?: string) {
    if (data.ownership_type === 'vendor' && !data.vendor_id) {
      throw new Error('Vendor is required for Vendor Work allocation');
    }

    const projectWbsId = Number(data.project_wbs_id);
    const newBudget = Number(data.budget_amount || 0);
    const newHours = Number(data.estimated_hours || 0);

    const conn = await dbPool.getConnection();
    let insertedId = 0;
    try {
      await conn.beginTransaction();

      // Lock parent discipline row to prevent concurrent over-allocation
      const [wbsRows] = await conn.query<RowDataPacket[]>(
        `SELECT id, budget_amount, total_hours FROM project_wbs
         WHERE id = ? AND project_id = ? AND deleted_at IS NULL FOR UPDATE`,
        [projectWbsId, projectId]
      );
      if (!wbsRows.length) {
        throw new Error(`Discipline #${projectWbsId} not found on project #${projectId}`);
      }
      const approvedBudget = Number(wbsRows[0].budget_amount || 0);
      const approvedHours = Number(wbsRows[0].total_hours || 0);

      const [sumRows] = await conn.query<RowDataPacket[]>(
        `SELECT COALESCE(SUM(budget_amount), 0) AS allocated_budget,
                COALESCE(SUM(estimated_hours), 0) AS allocated_hours
         FROM project_discipline_allocations
         WHERE project_wbs_id = ? AND project_id = ? AND is_deleted = 0`,
        [projectWbsId, projectId]
      );
      const currentAllocated = Number(sumRows[0]?.allocated_budget || 0);
      const currentHours = Number(sumRows[0]?.allocated_hours || 0);
      const availableAllocation = Math.max(approvedBudget - currentAllocated, 0);

      if (approvedBudget > 0 && currentAllocated + newBudget > approvedBudget + 0.009) {
        const err: any = new Error(
          `Discipline budget exceeded. Available allocation is ${availableAllocation.toLocaleString()}.`
        );
        err.statusCode = 409;
        throw err;
      }

      if (approvedHours > 0 && currentHours + newHours > approvedHours + 0.009) {
        const availHours = Math.max(approvedHours - currentHours, 0);
        const err: any = new Error(
          `Discipline planned hours exceeded. Available hours: ${availHours}.`
        );
        err.statusCode = 409;
        throw err;
      }

      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO project_discipline_allocations (
           project_id, project_wbs_id, ownership_type, vendor_id, scope_description,
           budget_amount, estimated_hours, estimated_quantity, unit, start_date, end_date,
           status, notes, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectId,
          projectWbsId,
          data.ownership_type,
          data.ownership_type === 'vendor' ? Number(data.vendor_id) : null,
          data.scope_description || null,
          newBudget,
          newHours,
          Number(data.estimated_quantity || 0),
          data.unit || null,
          data.start_date || null,
          data.end_date || null,
          data.status || 'active',
          data.notes || null,
          userId || null,
        ]
      );
      insertedId = res.insertId;
      await conn.commit();
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }

    // Sync parent discipline work_ownership automatically
    await this.syncDisciplineOwnershipMode(projectWbsId);

    await AuditService.log({
      user_id: userId,
      action: 'CREATE_DISCIPLINE_ALLOCATION',
      module: 'discipline_management',
      description: `Allocated ${data.ownership_type} work on discipline #${projectWbsId}`,
      record_id: insertedId,
      new_value: data,
      ip_address: ip,
    });

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT pda.*, v.vendor_name, v.vendor_code
       FROM project_discipline_allocations pda
       LEFT JOIN vendors v ON pda.vendor_id = v.vendor_id
       WHERE pda.id = ?`,
      [insertedId]
    );
    return rows[0];
  }

  static async getBudgetRevisions(projectId: number, projectWbsId?: number) {
    let sql = `
      SELECT dbr.*, COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
             u1.username AS requested_by_name, u2.username AS approved_by_name
      FROM discipline_budget_revisions dbr
      LEFT JOIN project_wbs pw ON dbr.project_wbs_id = pw.id
      LEFT JOIN users u1 ON dbr.requested_by = u1.user_id
      LEFT JOIN users u2 ON dbr.approved_by = u2.user_id
      WHERE dbr.project_id = ?
    `;
    const params: any[] = [projectId];
    if (projectWbsId) {
      sql += ` AND dbr.project_wbs_id = ?`;
      params.push(projectWbsId);
    }
    sql += ` ORDER BY dbr.created_at DESC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  static async requestBudgetRevision(projectId: number, data: any, userId?: number, ip?: string) {
    const projectWbsId = Number(data.project_wbs_id);
    const revisionAmount = Number(data.revision_amount || 0);
    if (!projectWbsId) throw new Error('project_wbs_id is required');
    if (revisionAmount === 0) throw new Error('revision_amount must be non-zero');
    if (!String(data.reason || '').trim()) throw new Error('Revision reason is required');

    const [wbsRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, budget_amount FROM project_wbs WHERE id = ? AND project_id = ? AND deleted_at IS NULL`,
      [projectWbsId, projectId]
    );
    if (!wbsRows.length) throw new Error('Discipline not found');

    const prevBudget = Number(wbsRows[0].budget_amount || 0);
    const newBudget = Math.max(prevBudget + revisionAmount, 0);

    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO discipline_budget_revisions
         (project_id, project_wbs_id, previous_budget, revision_amount, new_budget, reason, status, requested_by)
       VALUES (?, ?, ?, ?, ?, ?, 'pending', ?)`,
      [projectId, projectWbsId, prevBudget, revisionAmount, newBudget, String(data.reason).trim(), userId || null]
    );

    await AuditService.log({
      user_id: userId,
      action: 'REQUEST_BUDGET_REVISION',
      module: 'discipline_management',
      description: `Requested budget revision (${revisionAmount >= 0 ? '+' : ''}${revisionAmount}) for discipline #${projectWbsId}`,
      record_id: res.insertId,
      new_value: { prevBudget, revisionAmount, newBudget, reason: data.reason },
      ip_address: ip,
    });

    if (data.auto_approve) {
      return this.approveBudgetRevision(res.insertId, userId, ip);
    }

    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM discipline_budget_revisions WHERE revision_id = ?`,
      [res.insertId]
    );
    return rows[0];
  }

  static async approveBudgetRevision(revisionId: number, userId?: number, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const [revRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM discipline_budget_revisions WHERE revision_id = ? FOR UPDATE`,
        [revisionId]
      );
      if (!revRows.length) throw new Error('Budget revision not found');
      const rev = revRows[0];
      if (rev.status === 'approved') {
        await conn.commit();
        return rev;
      }

      const [wbsRows] = await conn.query<RowDataPacket[]>(
        `SELECT id, budget_amount, original_budget_amount, approved_revision_amount
         FROM project_wbs WHERE id = ? FOR UPDATE`,
        [rev.project_wbs_id]
      );
      if (!wbsRows.length) throw new Error('Discipline not found');
      const wbs = wbsRows[0];
      const currentBudget = Number(wbs.budget_amount || 0);
      const updatedBudget = Math.max(currentBudget + Number(rev.revision_amount || 0), 0);
      const updatedRevisionTotal = Number(wbs.approved_revision_amount || 0) + Number(rev.revision_amount || 0);

      await conn.query(
        `UPDATE project_wbs
         SET budget_amount = ?,
             original_budget_amount = CASE WHEN original_budget_amount = 0 THEN ? ELSE original_budget_amount END,
             approved_revision_amount = ?
         WHERE id = ?`,
        [updatedBudget, currentBudget, updatedRevisionTotal, rev.project_wbs_id]
      );

      await conn.query(
        `UPDATE discipline_budget_revisions
         SET status = 'approved', previous_budget = ?, new_budget = ?, approved_by = ?, approved_at = NOW()
         WHERE revision_id = ?`,
        [currentBudget, updatedBudget, userId || null, revisionId]
      );

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'APPROVE_BUDGET_REVISION',
        module: 'discipline_management',
        description: `Approved budget revision #${revisionId}: ${currentBudget} -> ${updatedBudget}`,
        record_id: revisionId,
        new_value: { currentBudget, updatedBudget, revision_amount: rev.revision_amount },
        ip_address: ip,
      });

      const [updated] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM discipline_budget_revisions WHERE revision_id = ?`,
        [revisionId]
      );
      return updated[0];
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  static async getDisciplineBudgetSummary(projectId: number, projectWbsId: number) {
    const [wbsRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, COALESCE(discipline_name, wbs_name) AS discipline_name,
              budget_amount, original_budget_amount, approved_revision_amount, total_hours
       FROM project_wbs WHERE id = ? AND project_id = ? AND deleted_at IS NULL`,
      [projectWbsId, projectId]
    );
    if (!wbsRows.length) throw new Error('Discipline not found');
    const w = wbsRows[0];

    const [allocRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN ownership_type = 'vendor' THEN budget_amount ELSE 0 END), 0) AS total_vendor_allocations,
         COALESCE(SUM(CASE WHEN ownership_type = 'self' THEN budget_amount ELSE 0 END), 0) AS own_work_allocation,
         COALESCE(SUM(budget_amount), 0) AS total_allocated_amount,
         COALESCE(SUM(estimated_hours), 0) AS total_allocated_hours
       FROM project_discipline_allocations
       WHERE project_wbs_id = ? AND project_id = ? AND is_deleted = 0`,
      [projectWbsId, projectId]
    );
    const a = allocRows[0] || {};
    const currentApproved = Number(w.budget_amount || 0);
    const originalBudget = Number(w.original_budget_amount || 0) || currentApproved;
    const approvedRevisions = Number(w.approved_revision_amount || 0);
    const totalAllocated = Number(a.total_allocated_amount || 0);

    const [actualRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT
         (SELECT COALESCE(SUM(vi.invoice_amount), 0) FROM vendor_invoices vi
          JOIN vendor_quotations vq ON vi.vendor_quotation_id = vq.id
          WHERE vq.project_wbs_id = ? AND (vi.is_deleted = 0 OR vi.is_deleted IS NULL)) AS actual_vendor_cost,
         (SELECT COALESCE(SUM(wl.amount), 0) FROM labour_work_logs wl
          JOIN tasks t ON wl.task_id = t.task_id
          WHERE t.wbs_id = ? AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL) AND t.is_deleted = 0) AS actual_labour_cost,
         (SELECT COALESCE(SUM(tum.amount), 0) FROM task_used_materials tum
          JOIN tasks t ON tum.task_id = t.task_id
          WHERE t.wbs_id = ? AND t.is_deleted = 0) AS actual_materials_cost`,
      [projectWbsId, projectWbsId, projectWbsId]
    );
    const act = actualRows[0] || {};
    const actualVendorCost = Number(act.actual_vendor_cost || 0);
    const actualLabourCost = Number(act.actual_labour_cost || 0);
    const actualMaterialsCost = Number(act.actual_materials_cost || 0);
    const totalActualCost = actualVendorCost + actualLabourCost + actualMaterialsCost;

    return {
      project_wbs_id: projectWbsId,
      discipline_name: w.discipline_name,
      original_budget: originalBudget,
      approved_budget_revisions: approvedRevisions,
      current_approved_budget: currentApproved,
      total_vendor_allocations: Number(a.total_vendor_allocations || 0),
      own_work_allocation: Number(a.own_work_allocation || 0),
      total_allocated_amount: totalAllocated,
      unallocated_budget: Math.max(currentApproved - totalAllocated, 0),
      total_planned_hours: Number(w.total_hours || 0),
      total_allocated_hours: Number(a.total_allocated_hours || 0),
      actual_vendor_cost: actualVendorCost,
      actual_labour_cost: actualLabourCost,
      actual_materials_cost: actualMaterialsCost,
      total_actual_cost: totalActualCost,
      remaining_budget: currentApproved - totalActualCost,
    };
  }

  static async deleteAllocation(projectId: number, allocationId: number, userId?: number, ip?: string) {
    const [vqRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COUNT(*) AS cnt FROM vendor_quotations WHERE discipline_allocation_id = ? AND is_deleted = 0`,
      [allocationId]
    );
    if (Number(vqRows[0]?.cnt || 0) > 0) {
      throw new Error('Cannot remove allocation that has linked Vendor Quotations.');
    }

    const [existing] = await dbPool.query<RowDataPacket[]>(
      `SELECT project_wbs_id FROM project_discipline_allocations WHERE id = ? AND project_id = ?`,
      [allocationId, projectId]
    );
    if (!existing.length) throw new Error('Allocation not found');

    await dbPool.query(
      `UPDATE project_discipline_allocations SET is_deleted = 1, deleted_at = NOW() WHERE id = ? AND project_id = ?`,
      [allocationId, projectId]
    );

    await this.syncDisciplineOwnershipMode(existing[0].project_wbs_id);

    await AuditService.log({
      user_id: userId,
      action: 'DELETE_DISCIPLINE_ALLOCATION',
      module: 'discipline_management',
      description: `Removed allocation #${allocationId} from project #${projectId}`,
      record_id: allocationId,
      ip_address: ip,
    });
    return true;
  }

  private static async syncDisciplineOwnershipMode(projectWbsId: number) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT DISTINCT ownership_type FROM project_discipline_allocations WHERE project_wbs_id = ? AND is_deleted = 0`,
      [projectWbsId]
    );
    if (rows.length === 0) return;
    const types = new Set(rows.map((r) => r.ownership_type));
    const mode = types.size > 1 ? 'split' : types.has('vendor') ? 'vendor' : 'self';
    await dbPool.query(`UPDATE project_wbs SET work_ownership = ? WHERE id = ?`, [mode, projectWbsId]);
  }
}
