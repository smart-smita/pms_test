import { WbsRepository } from '../repositories/wbs.repository';
import { dbPool } from '../config/db';

export class WbsService {
  private wbsRepo = new WbsRepository();

  async getMasterWbsList() {
    return await this.wbsRepo.findAllMaster();
  }

  async getProjectTypeWiseWbsList(projectTypeId?: number) {
    let sql = `
      SELECT DISTINCT
        d.id AS template_detail_id,
        COALESCE(d.wbs_id, d.id) AS raw_id,
        d.wbs_name,
        d.wbs_code,
        d.project_type_id,
        COALESCE(pt.type_name, 'Other') AS project_type_name,
        COALESCE(d.sort_order, 0) AS sort_order
      FROM wbs_template_details d
      LEFT JOIN project_types pt ON d.project_type_id = pt.type_id
      WHERE d.wbs_name IS NOT NULL AND TRIM(d.wbs_name) != ''
    `;
    const params: any[] = [];
    if (projectTypeId) {
      sql += ` AND d.project_type_id = ?`;
      params.push(projectTypeId);
    }
    sql += ` ORDER BY pt.type_name ASC, d.sort_order ASC, d.wbs_name ASC`;

    const [templateRows]: any = await dbPool.execute(sql, params);

    // Also fetch master work_breakdown_structures
    const [masterRows]: any = await dbPool.execute(
      `SELECT id AS raw_id, wbs_name, wbs_code, NULL AS project_type_id, 'General / Master WBS' AS project_type_name, 0 AS sort_order
       FROM work_breakdown_structures
       WHERE deleted_at IS NULL
       ORDER BY wbs_name ASC`
    );

    return {
      templateWbs: templateRows,
      masterWbs: masterRows,
      allWbs: [...templateRows, ...masterRows]
    };
  }

  async createMasterWbs(data: { wbs_code: string; wbs_name: string; description?: string }) {
    const trimmedName = data.wbs_name.trim();
    const { dbPool } = await import('../config/db');
    const [dupName]: any = await dbPool.query(
      `SELECT * FROM work_breakdown_structures WHERE LOWER(TRIM(wbs_name)) = LOWER(?) LIMIT 1`,
      [trimmedName]
    );
    if (dupName.length > 0) {
      return dupName[0];
    }
    const existing = await this.wbsRepo.findMasterByCode(data.wbs_code.trim());
    if (existing) return existing;
    const id = await this.wbsRepo.createMaster({ ...data, wbs_code: data.wbs_code.trim(), wbs_name: trimmedName });
    return await this.wbsRepo.findMasterById(id);
  }

  async getProjectWbsAllocations(projectId: number, wbsType?: string) {
    return await this.wbsRepo.findProjectWbsByProjectId(projectId, wbsType);
  }

  async addProjectWbsAllocation(data: {
    project_id: number;
    wbs_id?: number;
    wbs_code?: string;
    wbs_name?: string;
    wbs_type?: 'labour' | 'material' | 'both';
    unit?: string;
    planned_quantity?: number;
    rate?: number;
    start_date?: string;
    end_date?: string;
    total_hours?: number;
    actual_start_date?: string;
    actual_end_date?: string;
    actual_hours?: number;
    budget_amount?: number;
    planned_labour_cost?: number;
    planned_material_cost?: number;
    note?: string;
  }) {
    let targetWbsId = data.wbs_id ? Number(data.wbs_id) : 0;
    const targetWbsName = data.wbs_name?.trim();

    // Ensure valid record in work_breakdown_structures to satisfy fk_pwbs_wbs
    let master = targetWbsId > 0 ? await this.wbsRepo.findMasterById(targetWbsId) : null;
    if (!master && targetWbsName) {
      const [existingByName]: any = await dbPool.execute(
        `SELECT id, wbs_code, wbs_name FROM work_breakdown_structures WHERE LOWER(wbs_name) = LOWER(?) AND deleted_at IS NULL LIMIT 1`,
        [targetWbsName]
      );
      if (existingByName && existingByName.length > 0) {
        targetWbsId = existingByName[0].id;
        master = existingByName[0];
      } else {
        const code = data.wbs_code?.trim() || `WBS-${Date.now().toString().slice(-4)}`;
        const [res]: any = await dbPool.execute(
          `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, wbs_type, status) VALUES (?, ?, ?, 1)`,
          [code, targetWbsName, data.wbs_type || 'both']
        );
        targetWbsId = res.insertId;
      }
    } else if (master && !targetWbsName) {
      data.wbs_name = master.wbs_name;
    }

    if (!targetWbsId) {
      throw new Error('Valid WBS item or WBS Name is required');
    }

    const existingList = await this.wbsRepo.findProjectWbsByProjectId(data.project_id);
    const alreadyAllocated = existingList.find(
      (item) => item.wbs_id === targetWbsId || (targetWbsName && item.wbs_name && item.wbs_name.toLowerCase() === targetWbsName.toLowerCase())
    );
    if (alreadyAllocated) {
      throw new Error(`WBS discipline '${targetWbsName || master?.wbs_name || 'Item'}' is already allocated to this project`);
    }

    const id = await this.wbsRepo.createProjectWbs(null, {
      ...data,
      wbs_id: targetWbsId,
      wbs_name: targetWbsName || master?.wbs_name || 'WBS Item',
      wbs_code: data.wbs_code || master?.wbs_code || `WBS-${targetWbsId}`,
    });
    return await this.wbsRepo.findProjectWbsById(id);
  }

  async updateProjectWbsAllocation(id: number, data: any) {
    const success = await this.wbsRepo.updateProjectWbs(dbPool, id, data);
    if (!success) throw new Error('Project WBS allocation not found');
    return true;
  }

  async checkWbsDependencies(id: number) {
    return await this.wbsRepo.checkDependencies(id);
  }

  async deleteProjectWbsAllocation(id: number, deletedBy: number, force = false) {
    const deps = await this.wbsRepo.checkDependencies(id);
    if (deps.hasDependencies && !force) {
      const parts = [];
      if (deps.taskCount > 0) parts.push(`${deps.taskCount} task(s)`);
      if (deps.timesheetCount > 0) parts.push(`${deps.timesheetCount} timesheet log(s)`);
      if (deps.labourAttendanceCount > 0) parts.push(`${deps.labourAttendanceCount} labour attendance log(s)`);
      throw new Error(`Cannot delete WBS discipline because active dependencies exist: ${parts.join(', ')}.`);
    }

    const success = await this.wbsRepo.softDeleteProjectWbs(null, id, deletedBy);
    if (!success) throw new Error('Project WBS allocation not found or already deleted');
    return true;
  }

  async cascadeSchedule(projectId: number, options?: { sourceWbsId?: number; delayDays?: number }) {
    return await this.wbsRepo.cascadeSchedule(projectId, options);
  }
}
