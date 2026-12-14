import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { TaskRow } from '../types';

export class TaskRepository {
  constructor() {
    this.ensureTaskTimeColumns().catch(console.error);
  }

  private async ensureTaskTimeColumns() {
    try {
      await dbPool.execute('ALTER TABLE tasks ADD COLUMN start_time TIME NULL AFTER start_date');
    } catch (e: any) {
      // Ignore if exists
    }
    try {
      await dbPool.execute('ALTER TABLE tasks ADD COLUMN target_time TIME NULL AFTER target_date');
    } catch (e: any) {
      // Ignore if exists
    }
  }

  async findAll(projectId?: number, employeeId?: number, status?: string, managerId?: number, companyId?: number): Promise<TaskRow[]> {
    let sql = `
      SELECT 
        t.*,
        COALESCE(NULLIF(t.estimated_hours, 0), pw.total_hours, 0) AS estimated_hours,
        COALESCE(
          NULLIF(t.budget_amount, 0),
          NULLIF(t.planned_labour_cost + t.planned_material_cost + t.planned_other_cost, 0),
          pw.budget_amount,
          0
        ) AS budget_amount,
        p.project_name,
        COALESCE(cur.currency_code, cur_q.currency_code, 'AED') AS currency_code,
        COALESCE(cur.symbol, cur_q.symbol, 'AED') AS currency_symbol,
        p.latitude AS project_latitude,
        p.longitude AS project_longitude,
        p.radius_meters AS project_radius_meters,
        COALESCE(t.discipline_id, pw.quotation_discipline_id, pw.wbs_id, pw.id) AS discipline_id,
        pw.wbs_code,
        COALESCE(w.wbs_name, w_direct.wbs_name) AS wbs_name,
        COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_hours,
        COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE task_id = t.task_id AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
        (
          SELECT MIN(work_date) FROM (
            SELECT log_date AS work_date, task_id FROM timesheets WHERE (is_deleted = 0 OR is_deleted IS NULL)
            UNION ALL
            SELECT work_date, task_id FROM labour_work_logs WHERE (is_deleted = 0 OR is_deleted IS NULL)
          ) AS combined_dates WHERE combined_dates.task_id = t.task_id
        ) AS computed_actual_start_date,
        (
          SELECT MAX(work_date) FROM (
            SELECT log_date AS work_date, task_id FROM timesheets WHERE (is_deleted = 0 OR is_deleted IS NULL)
            UNION ALL
            SELECT work_date, task_id FROM labour_work_logs WHERE (is_deleted = 0 OR is_deleted IS NULL)
          ) AS combined_dates WHERE combined_dates.task_id = t.task_id
        ) AS computed_actual_end_date,
        COUNT(DISTINCT ta.employee_id) AS assigned_worker_count
      FROM tasks t
      JOIN projects p ON t.project_id = p.project_id AND p.is_deleted = 0
      LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
      LEFT JOIN quotations q ON p.source_quotation_id = q.quotation_id
      LEFT JOIN currencies cur_q ON q.currency_id = cur_q.currency_id
      LEFT JOIN project_wbs pw ON (t.wbs_id = pw.id OR (t.wbs_id = pw.wbs_id AND pw.project_id = t.project_id AND pw.deleted_at IS NULL))
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      LEFT JOIN work_breakdown_structures w_direct ON t.wbs_id = w_direct.id
      LEFT JOIN task_assignments ta ON t.task_id = ta.task_id
      WHERE t.is_deleted = 0
    `;
    const params: any[] = [];

    if (managerId) {
      sql += ` AND (
        t.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) 
        OR t.task_id IN (
          SELECT task_id FROM task_assignments WHERE employee_id IN (
            SELECT employee_id FROM manager_employees WHERE manager_id = ?
          ) OR employee_id IN (
            SELECT employee_id FROM employees WHERE reporting_to_id = ?
          ) OR employee_id = ?
        )
      )`;
      params.push(managerId, managerId, managerId, managerId);
    }

    if (projectId) {
      sql += ` AND t.project_id = ?`;
      params.push(projectId);
    }
    if (employeeId) {
      sql += ` AND t.task_id IN (SELECT task_id FROM task_assignments WHERE employee_id = ?)`;
      params.push(employeeId);
    }
    if (status) {
      sql += ` AND t.status = ?`;
      params.push(status);
    }
    if (companyId) {
      sql += ` AND COALESCE(t.company_id, p.company_id) = ?`;
      params.push(companyId);
    }

    sql += ` GROUP BY t.task_id ORDER BY t.task_id DESC`;

    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    // Fetch assigned workers for each task
    const tasks: TaskRow[] = [];
    for (const r of rows) {
      const assignedEmployees = await this.getAssignedEmployees(r.task_id);
      const assignedCount = Number(r.assigned_worker_count || 0);
      const requiredCount = Number(r.required_worker_count || 1);
      const estimatedHrs = Number(r.estimated_hours || 0);
      const actualHrs = Number(r.actual_hours || 0);
      const remainingHrs = Math.max(estimatedHrs - actualHrs, 0);
      const varianceHrs = actualHrs - estimatedHrs;
      const compPct = estimatedHrs > 0 ? Math.min(Math.round((actualHrs / estimatedHrs) * 10000) / 100, 100) : 0;

      let allocStatus: 'Within Allocation' | 'Near Limit' | 'Hours Exceeded' = 'Within Allocation';
      if (actualHrs > estimatedHrs) {
        allocStatus = 'Hours Exceeded';
      } else if (actualHrs >= estimatedHrs * 0.85) {
        allocStatus = 'Near Limit';
      }

      let currentStatus = r.status;
      const today = new Date().toISOString().split('T')[0];

      if ((currentStatus === 'pending' || currentStatus === 'in-progress') && r.target_date && r.target_date < today) {
        currentStatus = 'delayed';
      }

      let productivityStatus: TaskRow['productivity_status'] = 'on-time';
      if (currentStatus === 'completed') {
        productivityStatus = actualHrs > estimatedHrs ? 'extra-hours-logged' : 'completed';
      } else {
        if (actualHrs > estimatedHrs) {
          productivityStatus = 'exceeding-estimate';
        } else if (currentStatus === 'delayed') {
          productivityStatus = 'delayed';
        }
      }

      const assignedLabours = await this.getAssignedLabours(r.task_id);
      const targetDateStr = r.target_date ? (r.target_date instanceof Date ? r.target_date.toISOString().split('T')[0] : String(r.target_date).split('T')[0]) : null;
      const startDateStr = r.start_date ? (r.start_date instanceof Date ? r.start_date.toISOString().split('T')[0] : String(r.start_date).split('T')[0]) : null;

      const extraHrs = Math.max(actualHrs - estimatedHrs, 0);

      tasks.push({
        ...r,
        status: currentStatus,
        start_date: startDateStr || r.start_date,
        target_date: targetDateStr || r.target_date,
        end_date: targetDateStr || r.target_date || null,
        estimated_hours: Math.round(estimatedHrs * 100) / 100,
        planned_hours: Math.round(estimatedHrs * 100) / 100,
        actual_hours: Math.round(actualHrs * 100) / 100,
        remaining_hours: Math.round(remainingHrs * 100) / 100,
        extra_hours: Math.round(extraHrs * 100) / 100,
        variance: Math.round(varianceHrs * 100) / 100,
        completion_percentage: compPct,
        allocation_status: allocStatus,
        actual_cost: Number(r.actual_cost || 0),
        actual_start_date: r.computed_actual_start_date || r.actual_start_date,
        actual_end_date: r.computed_actual_end_date || r.actual_end_date,
        assigned_worker_count: assignedCount,
        is_understaffed: assignedCount < requiredCount,
        productivity_status: productivityStatus,
        assigned_employees: assignedEmployees,
        assigned_employee_name: assignedEmployees.map((e) => e.name).join(', ') || null,
        assigned_employee_id: assignedEmployees[0]?.employee_id || null,
        assigned_labours: assignedLabours,
        assigned_labour_name: assignedLabours.map((l) => l.name).join(', ') || null,
        assigned_labour_id: assignedLabours[0]?.labour_id || null,
        allocations: await this.getTaskAllocations(r.task_id),
        used_materials: await this.getTaskUsedMaterials(r.task_id),
        dependencies: await this.getDependencies(r.task_id),
      } as unknown as TaskRow);
    }

    return tasks;
  }

  async findById(id: number, companyId?: number): Promise<TaskRow | null> {
    const tasks = await this.findAll(undefined, undefined, undefined, undefined, companyId);
    return tasks.find((t) => t.task_id === id) || null;
  }

  async findByProjectAndWbs(projectId: number, wbsId: number): Promise<TaskRow | null> {
    const tasks = await this.findAll(projectId, undefined, undefined);
    return tasks.find((t) => Number(t.wbs_id) === Number(wbsId)) || null;
  }

  async findByNameAndProjectWbs(projectId: number, wbsId: number | null | undefined, taskName: string): Promise<TaskRow | null> {
    const tasks = await this.findAll(projectId, undefined, undefined);
    const normalizedTarget = taskName.trim().toLowerCase();
    return tasks.find((t) => {
      if (Number(t.project_id) !== Number(projectId)) return false;
      if (wbsId && Number(t.wbs_id) !== Number(wbsId)) return false;
      return t.task_name.trim().toLowerCase() === normalizedTarget;
    }) || null;
  }

  async getAssignedEmployees(taskId: number): Promise<{ employee_id: number; name: string; employee_code: string }[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT e.employee_id, e.name, e.employee_code
       FROM task_assignments ta
       JOIN employees e ON ta.employee_id = e.employee_id
       WHERE ta.task_id = ?`,
      [taskId]
    );
    return rows as { employee_id: number; name: string; employee_code: string }[];
  }

  async getAssignedLabours(taskId: number): Promise<{ labour_id: number; name: string; labour_type: string }[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT DISTINCT l.labour_id, l.name, l.labour_type
       FROM labours l
       WHERE l.labour_id IN (
         SELECT labour_id FROM task_labour_assignments WHERE task_id = ?
         UNION
         SELECT labour_id FROM labour_work_logs WHERE task_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
       )`,
      [taskId, taskId]
    );
    return rows as { labour_id: number; name: string; labour_type: string }[];
  }

  async getTaskAllocations(taskId: number): Promise<any[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT wl.work_log_id, wl.labour_id, wl.work_date, wl.total_working_hours AS hours, wl.rate, wl.amount, wl.work_description, wl.payment_status, l.name as labour_name, l.labour_type
       FROM labour_work_logs wl
       JOIN labours l ON wl.labour_id = l.labour_id
       WHERE wl.task_id = ? AND (wl.is_deleted = 0 OR wl.is_deleted IS NULL)
       ORDER BY wl.work_date ASC`,
      [taskId]
    );
    return rows;
  }

  async create(data: {
    project_id: number;
    wbs_id?: number;
    module_type?: string;
    ownership_type?: string;
    vendor_id?: number | null;
    vendor_quotation_id?: number | null;
    discipline_allocation_id?: number | null;
    discipline_plan_id?: number | null;
    task_code?: string;
    task_name: string;
    description?: string;
    required_worker_count: number;
    estimated_hours: number;
    estimated_quantity?: number;
    completed_quantity?: number;
    unit?: string | null;
    budget_amount?: number;
    assigned_manager_id?: number | null;
    attachments_json?: any;
    start_date?: string;
    start_time?: string;
    target_date?: string;
    target_time?: string;
    status: string;
    priority?: string;
    progress_percentage?: number;
    task_address?: string;
    latitude?: number;
    longitude?: number;
  }): Promise<number> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `INSERT INTO tasks (
         project_id, wbs_id, module_type, ownership_type, vendor_id, vendor_quotation_id,
         discipline_allocation_id, discipline_plan_id, task_code, task_name, description,
         required_worker_count, estimated_hours, estimated_quantity, completed_quantity, unit,
         budget_amount, assigned_manager_id, attachments_json,
         start_date, start_time, target_date, target_time, status, priority, progress_percentage, task_address, latitude, longitude
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.project_id,
        data.wbs_id || null,
        data.module_type || 'discipline',
        data.ownership_type || 'self',
        data.vendor_id || null,
        data.vendor_quotation_id || null,
        data.discipline_allocation_id || null,
        data.discipline_plan_id || null,
        data.task_code && data.task_code.trim() ? data.task_code.trim() : null,
        data.task_name,
        data.description || null,
        data.required_worker_count ?? 1,
        data.estimated_hours ?? 0,
        data.estimated_quantity ?? 0,
        data.completed_quantity ?? 0,
        data.unit || null,
        data.budget_amount ?? 0,
        data.assigned_manager_id || null,
        data.attachments_json ? JSON.stringify(data.attachments_json) : null,
        data.start_date || null,
        data.start_time || null,
        data.target_date || null,
        data.target_time || null,
        data.status,
        data.priority || 'medium',
        Number(data.progress_percentage ?? (data.status === 'completed' ? 100 : 0)),
        data.task_address || null,
        data.latitude || null,
        data.longitude || null,
      ]
    );
    if (!data.task_code || !data.task_code.trim()) {
      const autoCode = `TSK-${String(result.insertId).padStart(4, '0')}`;
      await dbPool.execute(`UPDATE tasks SET task_code = ? WHERE task_id = ?`, [autoCode, result.insertId]);
    }
    return result.insertId;
  }

  async update(id: number, data: Partial<TaskRow>): Promise<boolean> {
    const fields: string[] = [];
    const params: any[] = [];

    if (data.wbs_id !== undefined) { fields.push('wbs_id = ?'); params.push(data.wbs_id || null); }
    if (data.task_code !== undefined) { fields.push('task_code = ?'); params.push(data.task_code); }
    if (data.task_name !== undefined) { fields.push('task_name = ?'); params.push(data.task_name); }
    if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description); }
    if (data.required_worker_count !== undefined) { fields.push('required_worker_count = ?'); params.push(data.required_worker_count); }
    if (data.estimated_hours !== undefined) { fields.push('estimated_hours = ?'); params.push(data.estimated_hours); }
    if (data.start_date !== undefined) { fields.push('start_date = ?'); params.push(data.start_date || null); }
    if (data.start_time !== undefined) { fields.push('start_time = ?'); params.push(data.start_time || null); }
    if (data.target_date !== undefined) { fields.push('target_date = ?'); params.push(data.target_date || null); }
    if (data.target_time !== undefined) { fields.push('target_time = ?'); params.push(data.target_time || null); }
    if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }
    if (data.priority !== undefined) { fields.push('priority = ?'); params.push(data.priority); }
    if (data.progress_percentage !== undefined) { fields.push('progress_percentage = ?'); params.push(data.progress_percentage); }
    if ((data as any).module_type !== undefined) { fields.push('module_type = ?'); params.push((data as any).module_type); }
    if ((data as any).ownership_type !== undefined) { fields.push('ownership_type = ?'); params.push((data as any).ownership_type); }
    if ((data as any).vendor_id !== undefined) { fields.push('vendor_id = ?'); params.push((data as any).vendor_id || null); }
    if ((data as any).estimated_quantity !== undefined) { fields.push('estimated_quantity = ?'); params.push((data as any).estimated_quantity); }
    if ((data as any).completed_quantity !== undefined) { fields.push('completed_quantity = ?'); params.push((data as any).completed_quantity); }
    if ((data as any).unit !== undefined) { fields.push('unit = ?'); params.push((data as any).unit || null); }
    if ((data as any).budget_amount !== undefined) { fields.push('budget_amount = ?'); params.push((data as any).budget_amount); }
    if ((data as any).assigned_manager_id !== undefined) { fields.push('assigned_manager_id = ?'); params.push((data as any).assigned_manager_id || null); }
    if (data.task_address !== undefined) { fields.push('task_address = ?'); params.push(data.task_address || null); }
    if (data.latitude !== undefined) { fields.push('latitude = ?'); params.push(data.latitude || null); }
    if (data.longitude !== undefined) { fields.push('longitude = ?'); params.push(data.longitude || null); }

    if (fields.length === 0) return false;

    params.push(id);
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE tasks SET ${fields.join(', ')} WHERE task_id = ?`,
      params
    );
    return result.affectedRows > 0;
  }

  async assignWorkers(taskId: number, employeeIds: number[], allocations: any[], projectId: number, wbsId?: number): Promise<void> {
    // Delete existing employee assignments
    await dbPool.execute(`DELETE FROM task_assignments WHERE task_id = ?`, [taskId]);
    
    // Legacy labour table cleanup (just in case)
    await dbPool.execute(`DELETE FROM task_labour_assignments WHERE task_id = ?`, [taskId]);

    const uniqueEmpIds = Array.from(new Set((employeeIds || []).map(Number).filter(id => !isNaN(id) && id > 0)));
    if (uniqueEmpIds.length > 0) {
      const values = uniqueEmpIds.map((empId) => `(${taskId}, ${empId})`).join(', ');
      await dbPool.execute(`INSERT INTO task_assignments (task_id, employee_id) VALUES ${values}`);
    }

    // Days-wise Labour / Contractor allocations in labour_work_logs
    // Soft delete existing allocations that are not in the new list, or hard delete if they are just pending allocations?
    // Let's soft delete all 'pending' allocations for this task and recreate, 
    // OR soft delete only the ones missing from the payload.
    // It's safer to just delete and recreate pending allocations to keep it simple, OR update existing.
    
    // First, let's fetch all existing pending allocations for this task.
    // We shouldn't delete 'completed' or 'in_progress' work logs.
    const [existing] = await dbPool.execute<RowDataPacket[]>(
      `SELECT work_log_id FROM labour_work_logs WHERE task_id = ? AND work_status = 'pending' AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [taskId]
    );
    
    const existingIds = existing.map((r) => r.work_log_id);
    const newAllocationIds = allocations.map((a: any) => a.work_log_id).filter(Boolean);
    
    // IDs to delete
    const toDelete = existingIds.filter(id => !newAllocationIds.includes(id));
    if (toDelete.length > 0) {
      await dbPool.execute(
        `UPDATE labour_work_logs SET is_deleted = 1, deleted_at = NOW() WHERE work_log_id IN (${toDelete.join(',')})`
      );
    }

    // Fetch the task address and project address to derive the snapshot
    const [ptRows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT t.task_address, t.latitude AS task_lat, t.longitude AS task_lng,
              p.project_address, p.latitude AS proj_lat, p.longitude AS proj_lng
       FROM projects p
       LEFT JOIN tasks t ON t.task_id = ?
       WHERE p.project_id = ?`,
      [taskId, projectId]
    );
    const loc = ptRows[0] || {};
    const useAddr = loc.task_address || loc.project_address || null;
    const useLat = loc.task_lat || loc.proj_lat || null;
    const useLng = loc.task_lng || loc.proj_lng || null;

    // Upsert allocations
    for (const alloc of allocations) {
      if (alloc.work_log_id) {
        // Update existing
        await dbPool.execute(
          `UPDATE labour_work_logs 
           SET labour_id = ?, work_date = ?, amount = ?, work_description = ?, payment_status = ?,
               in_address = ?, out_address = ?,
               in_latitude = ?, in_longitude = ?,
               out_latitude = ?, out_longitude = ?
           WHERE work_log_id = ? AND work_status = 'pending'`,
          [alloc.labour_id, alloc.work_date, alloc.amount || 0, alloc.work_description || null, alloc.payment_status || 'pending',
           useAddr, useAddr, useLat, useLng, useLat, useLng, alloc.work_log_id]
        );
      } else {
        // Insert new
        await dbPool.execute(
          `INSERT INTO labour_work_logs 
           (labour_id, project_id, wbs_id, task_id, work_date, amount, work_description, work_status, payment_status, total_working_hours, rate, in_address, out_address, in_latitude, in_longitude, out_latitude, out_longitude)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, 0, 0, ?, ?, ?, ?, ?, ?)`,
          [alloc.labour_id, projectId, wbsId || null, taskId, alloc.work_date, alloc.amount || 0, alloc.work_description || null, alloc.payment_status || 'pending',
           useAddr, useAddr, useLat, useLng, useLat, useLng]
        );
      }
    }
  }

  async getTaskUsedMaterials(taskId: number): Promise<any[]> {
    try {
      await dbPool.execute(`
        CREATE TABLE IF NOT EXISTS task_used_materials (
          id INT AUTO_INCREMENT PRIMARY KEY,
          task_id INT NOT NULL,
          project_id INT NOT NULL,
          wbs_id INT NULL,
          material_id INT NULL,
          material_name VARCHAR(255) NOT NULL,
          quantity DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          unit VARCHAR(50) NULL,
          rate DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
          used_date DATE NULL,
          notes TEXT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);
      const [rows] = await dbPool.execute<RowDataPacket[]>(
        `SELECT * FROM task_used_materials WHERE task_id = ? ORDER BY id ASC`,
        [taskId]
      );
      return rows;
    } catch (e) {
      return [];
    }
  }

  async saveTaskUsedMaterials(taskId: number, projectId: number, wbsId: number | null, materials: any[]): Promise<void> {
    await this.getTaskUsedMaterials(taskId);
    await dbPool.execute(`DELETE FROM task_used_materials WHERE task_id = ?`, [taskId]);
    for (const m of materials) {
      const name = m.material_name || m.name || 'Used Material';
      const qty = Number(m.quantity || 0);
      const rate = Number(m.rate || m.cost_per_unit || 0);
      const amount = Number(m.amount || (qty * rate));
      await dbPool.execute(
        `INSERT INTO task_used_materials (task_id, project_id, wbs_id, material_id, store_id, material_name, quantity, unit, rate, amount, used_date, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [taskId, projectId, wbsId || null, m.material_id || null, m.store_id || null, name, qty, m.unit || 'Nos', rate, amount, m.used_date || null, m.notes || null]
      );
    }
    // Sync task used materials to project_materials
    try {
      const { MaterialRepository } = await import('./material.repository');
      const matRepo = new MaterialRepository();
      await matRepo.syncTaskUsedMaterialsToProject(projectId, wbsId || undefined);
    } catch (e) {
      console.error('Failed to sync task used materials to project_materials:', e);
    }
  }

  async getTaskVendorAllocations(taskId: number): Promise<any[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT tva.*, v.vendor_name, v.vendor_code
       FROM task_vendor_allocations tva
       LEFT JOIN vendors v ON tva.vendor_id = v.vendor_id
       WHERE tva.task_id = ? AND tva.is_deleted = 0
       ORDER BY tva.id ASC`,
      [taskId]
    );
    return rows;
  }

  async saveTaskVendorAllocations(taskId: number, projectId: number, wbsId: number | null, allocations: any[]): Promise<void> {
    await dbPool.execute(
      `UPDATE task_vendor_allocations SET is_deleted = 1, deleted_at = NOW() WHERE task_id = ? AND is_deleted = 0`,
      [taskId]
    );
    for (const a of allocations) {
      await dbPool.execute(
        `INSERT INTO task_vendor_allocations (
           task_id, project_id, project_wbs_id, ownership_type, vendor_id,
           vendor_quotation_id, discipline_allocation_id, scope_name,
           planned_hours, actual_hours, estimated_quantity, completed_quantity, unit,
           allocated_cost, actual_cost, progress_percentage, status, notes
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          taskId,
          projectId,
          wbsId || null,
          a.ownership_type === 'self' ? 'self' : 'vendor',
          a.ownership_type === 'self' ? null : (a.vendor_id ? Number(a.vendor_id) : null),
          a.vendor_quotation_id ? Number(a.vendor_quotation_id) : null,
          a.discipline_allocation_id ? Number(a.discipline_allocation_id) : null,
          a.scope_name || null,
          Number(a.planned_hours || 0),
          Number(a.actual_hours || 0),
          Number(a.estimated_quantity || 0),
          Number(a.completed_quantity || 0),
          a.unit || 'L.S',
          Number(a.allocated_cost || 0),
          Number(a.actual_cost || 0),
          Number(a.progress_percentage || 0),
          a.status || 'pending',
          a.notes || null,
        ]
      );
    }
  }

  async softDelete(id: number, deleted_by: number): Promise<boolean> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE tasks SET is_deleted = 1, deleted_at = NOW() WHERE task_id = ?`,
      [id]
    );
    return result.affectedRows > 0;
  }

  async updateStatus(id: number, status: string): Promise<boolean> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `UPDATE tasks SET status = ? WHERE task_id = ?`,
      [status, id]
    );
    if (status === 'completed') {
      await dbPool.execute(`UPDATE tasks SET actual_end_date = CURRENT_DATE WHERE task_id = ?`, [id]);
      await this.recalculateDependentTasks(id);
    }
    return result.affectedRows > 0;
  }

  async getDependencies(taskId: number): Promise<any[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT d.*, t.task_name as predecessor_name 
       FROM task_dependencies d
       JOIN tasks t ON d.predecessor_task_id = t.task_id
       WHERE d.task_id = ?`,
      [taskId]
    );
    return rows;
  }

  async updateDependencies(taskId: number, dependencies: { predecessor_task_id: number; dependency_type: string; lag_days?: number }[]): Promise<void> {
    await dbPool.execute(`DELETE FROM task_dependencies WHERE task_id = ?`, [taskId]);
    
    if (dependencies && dependencies.length > 0) {
      for (const dep of dependencies) {
        await dbPool.execute(
          `INSERT INTO task_dependencies (task_id, predecessor_task_id, dependency_type, lag_days) VALUES (?, ?, ?, ?)`,
          [taskId, dep.predecessor_task_id, dep.dependency_type || 'FS', dep.lag_days || 0]
        );
      }
      await this.recalculateDependentTasks(dependencies[0].predecessor_task_id);
    }
  }

  async recalculateDependentTasks(taskId: number): Promise<void> {
    // 1. Get task details
    const [taskRows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT * FROM tasks WHERE task_id = ?`, [taskId]
    );
    if (taskRows.length === 0) return;
    const task = taskRows[0];
    
    // The reference date is actual_end_date if completed, otherwise target_date
    const refDateStr = task.actual_end_date || task.target_date;
    if (!refDateStr) return; // No date to base dependencies on
    
    const refDate = new Date(refDateStr);

    // 2. Find dependents
    const [dependents] = await dbPool.execute<RowDataPacket[]>(
      `SELECT d.*, t.target_date, t.start_date, t.estimated_hours, t.status 
       FROM task_dependencies d
       JOIN tasks t ON d.task_id = t.task_id
       WHERE d.predecessor_task_id = ? AND t.status != 'completed'`,
      [taskId]
    );

    // 3. Shift dependents
    for (const dep of dependents) {
      if (dep.dependency_type === 'FS') {
        const newStart = new Date(refDate);
        newStart.setDate(newStart.getDate() + (dep.lag_days || 0) + 1);
        
        // Calculate original duration
        let durationDays = 1;
        if (dep.start_date && dep.target_date) {
           const sd = new Date(dep.start_date);
           const td = new Date(dep.target_date);
           durationDays = Math.max(1, Math.round((td.getTime() - sd.getTime()) / (1000 * 3600 * 24)));
        }

        const newTarget = new Date(newStart);
        newTarget.setDate(newTarget.getDate() + durationDays);

        const newStartStr = newStart.toISOString().split('T')[0];
        const newTargetStr = newTarget.toISOString().split('T')[0];

        // Update if changed
        if (newStartStr !== (dep.start_date instanceof Date ? dep.start_date.toISOString().split('T')[0] : dep.start_date) || 
            newTargetStr !== (dep.target_date instanceof Date ? dep.target_date.toISOString().split('T')[0] : dep.target_date)) {
            
            await dbPool.execute(
              `UPDATE tasks SET start_date = ?, target_date = ? WHERE task_id = ?`,
              [newStartStr, newTargetStr, dep.task_id]
            );
            
            // Recurse
            await this.recalculateDependentTasks(dep.task_id);
        }
      }
    }
  }
}
