import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { WorkBreakdownStructureRow, ProjectWBSRow } from '../types';

export class WbsRepository {
  async findAllMaster(): Promise<WorkBreakdownStructureRow[]> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT * FROM work_breakdown_structures WHERE deleted_at IS NULL ORDER BY wbs_name ASC`
    );
    return rows as WorkBreakdownStructureRow[];
  }

  async findMasterById(id: number): Promise<WorkBreakdownStructureRow | null> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT * FROM work_breakdown_structures WHERE id = ? AND deleted_at IS NULL`,
      [id]
    );
    return (rows[0] as WorkBreakdownStructureRow) || null;
  }

  async findMasterByCode(code: string): Promise<WorkBreakdownStructureRow | null> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT * FROM work_breakdown_structures WHERE wbs_code = ? AND deleted_at IS NULL`,
      [code]
    );
    return (rows[0] as WorkBreakdownStructureRow) || null;
  }

  async createMaster(data: { wbs_code: string; wbs_name: string; description?: string }): Promise<number> {
    const [result] = await dbPool.execute<ResultSetHeader>(
      `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, description) VALUES (?, ?, ?)`,
      [data.wbs_code, data.wbs_name, data.description || null]
    );
    return result.insertId;
  }

  // --- Project WBS methods ---

  async findProjectWbsByProjectId(projectId: number, wbsType?: string): Promise<ProjectWBSRow[]> {
    let sql = `
      SELECT pw.*, 
             COALESCE(pw.wbs_code, w.wbs_code, 'WBS') AS wbs_code, 
             COALESCE(pw.wbs_name, w.wbs_name, 'WBS Item') AS wbs_name,
             COALESCE(pw.wbs_type, w.wbs_type, 'labour') AS wbs_type,
             COALESCE(NULLIF(pw.total_hours, 0), (SELECT SUM(t.estimated_hours) FROM tasks t WHERE t.project_id = pw.project_id AND (t.wbs_id = pw.id OR t.wbs_id = pw.wbs_id) AND (t.is_deleted = 0 OR t.is_deleted IS NULL)), 0) AS total_hours,
             COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
             COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS logged_actual_hours,
             COALESCE((SELECT SUM(cost) FROM timesheets WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
             COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
             COALESCE((SELECT SUM(actual_cost) FROM project_materials WHERE project_id = pw.project_id AND wbs_id = pw.id), 0) AS actual_material_cost,
             (
               SELECT MIN(work_date) FROM (
                 SELECT log_date AS work_date, project_id, wbs_id FROM timesheets WHERE (is_deleted = 0 OR is_deleted IS NULL)
                 UNION ALL
                 SELECT work_date, project_id, wbs_id FROM labour_work_logs WHERE is_deleted = 0 OR is_deleted IS NULL
               ) AS cd WHERE cd.project_id = pw.project_id AND (cd.wbs_id = pw.id OR cd.wbs_id = pw.wbs_id)
             ) AS computed_actual_start_date,
             (
               SELECT MAX(work_date) FROM (
                 SELECT log_date AS work_date, project_id, wbs_id FROM timesheets WHERE (is_deleted = 0 OR is_deleted IS NULL)
                 UNION ALL
                 SELECT work_date, project_id, wbs_id FROM labour_work_logs WHERE is_deleted = 0 OR is_deleted IS NULL
               ) AS cd WHERE cd.project_id = pw.project_id AND (cd.wbs_id = pw.id OR cd.wbs_id = pw.wbs_id)
             ) AS computed_actual_end_date,
             COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS total_tasks,
             COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL) AND status = 'completed'), 0) AS completed_tasks,
             COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL) AND status != 'completed'), 0) AS pending_tasks,
             COALESCE((SELECT AVG(COALESCE(progress_percentage, 0)) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS avg_task_progress
      FROM project_wbs pw
      LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
      WHERE pw.project_id = ? AND pw.deleted_at IS NULL
    `;
    const params: any[] = [projectId];
    if (wbsType) {
      sql += ` AND (pw.wbs_type = ? OR pw.wbs_type = 'both' OR (pw.wbs_type IS NULL AND (w.wbs_type = ? OR w.wbs_type = 'both')))`;
      params.push(wbsType, wbsType);
    }
    sql += ` ORDER BY pw.id ASC`;

    const [rows] = await dbPool.execute<RowDataPacket[]>(sql, params);

    // Retrieve project source quotation, planning, and existing project materials to enrich WBS with labours/materials
    const [projRows]: any = await dbPool.execute(
      `SELECT source_quotation_id, planning_id FROM projects WHERE project_id = ?`,
      [projectId]
    );
    const sourceQuotationId = projRows[0]?.source_quotation_id;
    const planningId = projRows[0]?.planning_id;

    let allQuotLabours: any[] = [];
    let allQuotMaterials: any[] = [];
    let allQuotDisciplines: any[] = [];
    if (sourceQuotationId) {
      try {
        const [ql]: any = await dbPool.execute(
          `SELECT * FROM quotation_wbs_labour WHERE quotation_id = ?`,
          [sourceQuotationId]
        );
        allQuotLabours = ql || [];

        const [qm]: any = await dbPool.execute(
          `SELECT * FROM quotation_wbs_material WHERE quotation_id = ?`,
          [sourceQuotationId]
        );
        allQuotMaterials = qm || [];

        const [qd]: any = await dbPool.execute(
          `SELECT id, wbs_name, discipline_name, description FROM quotation_disciplines WHERE quotation_id = ?`,
          [sourceQuotationId]
        );
        allQuotDisciplines = qd || [];
      } catch (_e) {}
    }

    let allPlanLabours: any[] = [];
    let allPlanMaterials: any[] = [];
    let allPlanWbs: any[] = [];
    if (planningId) {
      try {
        const [pl]: any = await dbPool.execute(
          `SELECT * FROM planning_wbs_labour WHERE planning_id = ?`,
          [planningId]
        );
        allPlanLabours = pl || [];

        const [pm]: any = await dbPool.execute(
          `SELECT * FROM planning_wbs_material WHERE planning_id = ?`,
          [planningId]
        );
        allPlanMaterials = pm || [];

        const [pwRows]: any = await dbPool.execute(
          `SELECT id, quotation_discipline_id, wbs_name, description FROM planning_wbs WHERE planning_id = ?`,
          [planningId]
        );
        allPlanWbs = pwRows || [];
      } catch (_e) {}
    }

    let allProjMaterials: any[] = [];
    try {
      const [pMats]: any = await dbPool.execute(
        `SELECT * FROM project_materials WHERE project_id = ?`,
        [projectId]
      );
      allProjMaterials = pMats || [];
    } catch (_e) {}

    const today = new Date();
    today.setHours(0, 0, 0, 0);

    return rows.map((r: any) => {
      const isMat = r.wbs_type === 'material';
      const isDisc = r.wbs_type === 'discipline';
      const plannedHrs = isMat ? 0 : Number(r.total_hours || 0);
      const loggedHrs = Number(r.logged_actual_hours || 0);
      const storedHrs = Number(r.actual_hours || 0);
      const actualHrs = isMat ? 0 : Math.max(loggedHrs, storedHrs);
      const remainingHrs = isMat ? 0 : Math.max(plannedHrs - actualHrs, 0);
      const varianceHrs = isMat ? 0 : actualHrs - plannedHrs;

      const totalTasks = Number(r.total_tasks || 0);
      const completedTasks = Number(r.completed_tasks || 0);
      const pendingTasks = Number(r.pending_tasks || 0);
      const avgTaskProgress = Math.round(Number(r.avg_task_progress || 0) * 10) / 10;

      // Extra hours working: hours logged over planned hours
      const extraHours = isMat ? 0 : Math.max(actualHrs - plannedHrs, 0);
      // Low hours working: hours remaining to be worked under planned hours
      const lowHours = isMat ? 0 : Math.max(plannedHrs - actualHrs, 0);

      // Compute progress percentage:
      // Uses child tasks if available; otherwise falls back to hours completion
      let taskCompPct = 0;
      if (totalTasks > 0) {
        taskCompPct = Math.round((completedTasks / totalTasks) * 1000) / 10;
      }
      let hoursCompPct = 0;
      if (plannedHrs > 0) {
        hoursCompPct = Math.min(Math.round((actualHrs / plannedHrs) * 1000) / 10, 100);
      }

      // If tasks exist, progress is based on completed tasks count; otherwise hours-wise
      let compPct = 0;
      if (totalTasks > 0) {
        compPct = taskCompPct;
      } else if (plannedHrs > 0) {
        compPct = hoursCompPct;
      }

      let statusStr = 'Active';
      if (compPct >= 100 || (totalTasks > 0 && completedTasks === totalTasks) || (actualHrs >= plannedHrs && plannedHrs > 0 && !isMat && !isDisc)) {
        statusStr = 'Completed';
      } else if (actualHrs === 0 && completedTasks === 0 && !isMat && !isDisc) {
        statusStr = 'Planned';
      } else {
        statusStr = 'Active';
      }

      // Deadline calculation
      let deadlineStatus: 'completed' | 'on_track' | 'overdue' | 'no_deadline' = 'no_deadline';
      let daysRemaining = 0;
      let daysOverdue = 0;

      if (statusStr === 'Completed') {
        deadlineStatus = 'completed';
      } else if (r.end_date) {
        const endDate = new Date(r.end_date);
        endDate.setHours(0, 0, 0, 0);
        const diffMs = endDate.getTime() - today.getTime();
        const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
        if (diffDays >= 0) {
          deadlineStatus = 'on_track';
          daysRemaining = diffDays;
        } else {
          deadlineStatus = 'overdue';
          daysOverdue = Math.abs(diffDays);
        }
      }

      let parsedLabours: any[] = [];
      let parsedMaterials: any[] = [];
      let parsedContractors: any[] = [];
      if (r.note && typeof r.note === 'string' && r.note.trim().startsWith('{')) {
        try {
          const parsed = JSON.parse(r.note);
          if (Array.isArray(parsed.labours)) parsedLabours = parsed.labours;
          if (Array.isArray(parsed.materials)) parsedMaterials = parsed.materials;
          if (Array.isArray(parsed.contractors)) parsedContractors = parsed.contractors;
        } catch (_e) {}
      }

      // If labours not in note, resolve from quotation_wbs_labour or planning_wbs_labour
      if (parsedLabours.length === 0) {
        const matchingQD = allQuotDisciplines.find((d: any) =>
          d.id === r.quotation_discipline_id ||
          (d.wbs_name && d.wbs_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase()) ||
          (d.discipline_name && d.discipline_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase())
        );
        const matchingPW = allPlanWbs.find((pw: any) =>
          (matchingQD && pw.quotation_discipline_id === matchingQD.id) ||
          (pw.wbs_name && pw.wbs_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase())
        );

        let resolvedLabours: any[] = [];
        if (matchingQD) {
          resolvedLabours = allQuotLabours.filter((l: any) => l.quotation_discipline_id === matchingQD.id);
        }
        if (resolvedLabours.length === 0 && matchingPW) {
          resolvedLabours = allPlanLabours.filter((l: any) => l.planning_wbs_id === matchingPW.id);
        }
        if (resolvedLabours.length === 0 && r.quotation_discipline_id) {
          resolvedLabours = allQuotLabours.filter((l: any) => l.quotation_discipline_id === r.quotation_discipline_id);
        }
        if (resolvedLabours.length === 0 && rows.length === 1 && allQuotLabours.length > 0) {
          resolvedLabours = allQuotLabours;
        }

        if (resolvedLabours.length > 0) {
          parsedLabours = resolvedLabours.map((l: any, idx: number) => ({
            id: l.id || `ql-${r.id}-${idx}`,
            labour_id: l.labour_id || null,
            labour_name: l.labour_name || 'General Labour',
            labour_type: l.labour_type || 'Direct',
            start_date: l.start_date ? String(l.start_date).substring(0, 10) : (r.start_date ? String(r.start_date).substring(0, 10) : ''),
            end_date: l.end_date ? String(l.end_date).substring(0, 10) : (r.end_date ? String(r.end_date).substring(0, 10) : ''),
            hours: Number(l.hours || 0),
            rate: Number(l.rate || 0),
            amount: Number(l.amount || (Number(l.hours || 0) * Number(l.rate || 0))),
            notes: l.notes || '',
          }));
        }
      }

      // If materials not in note, resolve from quotation_wbs_material or planning_wbs_material or project_materials
      if (parsedMaterials.length === 0) {
        const matchingQD = allQuotDisciplines.find((d: any) =>
          d.id === r.quotation_discipline_id ||
          (d.wbs_name && d.wbs_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase()) ||
          (d.discipline_name && d.discipline_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase())
        );
        const matchingPW = allPlanWbs.find((pw: any) =>
          (matchingQD && pw.quotation_discipline_id === matchingQD.id) ||
          (pw.wbs_name && pw.wbs_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase())
        );

        let resolvedMaterials: any[] = [];
        if (matchingQD) {
          resolvedMaterials = allQuotMaterials.filter((m: any) => m.quotation_discipline_id === matchingQD.id);
        }
        if (resolvedMaterials.length === 0 && matchingPW) {
          resolvedMaterials = allPlanMaterials.filter((m: any) => m.planning_wbs_id === matchingPW.id);
        }
        if (resolvedMaterials.length === 0 && r.quotation_discipline_id) {
          resolvedMaterials = allQuotMaterials.filter((m: any) => m.quotation_discipline_id === r.quotation_discipline_id);
        }
        if (resolvedMaterials.length === 0 && rows.length === 1 && allQuotMaterials.length > 0) {
          resolvedMaterials = allQuotMaterials;
        }

        if (resolvedMaterials.length > 0) {
          parsedMaterials = resolvedMaterials.map((m: any, idx: number) => ({
            id: m.id || `qm-${r.id}-${idx}`,
            material_id: m.material_id || null,
            material_name: m.material_name || 'Material Item',
            unit: m.unit || 'Nos',
            start_date: m.start_date ? String(m.start_date).substring(0, 10) : (r.start_date ? String(r.start_date).substring(0, 10) : ''),
            end_date: m.end_date ? String(m.end_date).substring(0, 10) : (r.end_date ? String(r.end_date).substring(0, 10) : ''),
            quantity: Number(m.quantity || 0),
            rate: Number(m.rate || 0),
            amount: Number(m.amount || (Number(m.quantity || 0) * Number(m.rate || 0))),
            is_equipment: !!(m.is_equipment || (m.notes && m.notes.toLowerCase().includes('equipment'))),
          }));
        } else {
          // Check project_materials
          const pMatMatches = (allProjMaterials || []).filter((pm: any) =>
            Number(pm.wbs_id) === Number(r.id) || Number(pm.wbs_id) === Number(r.wbs_id)
          );
          if (pMatMatches.length > 0) {
            parsedMaterials = pMatMatches.map((pm: any, idx: number) => ({
              id: pm.id || `pm-${r.id}-${idx}`,
              material_id: pm.material_id || null,
              material_name: pm.material_name || 'Material Item',
              unit: pm.unit || 'Nos',
              start_date: r.start_date ? String(r.start_date).substring(0, 10) : '',
              end_date: r.end_date ? String(r.end_date).substring(0, 10) : '',
              quantity: Number(pm.planned_quantity || 0),
              rate: Number(pm.unit_rate || 0),
              amount: Number(pm.planned_cost || (Number(pm.planned_quantity || 0) * Number(pm.unit_rate || 0))),
              is_equipment: !!(pm.notes && pm.notes.toLowerCase().includes('equipment')),
            }));
          }
        }
      }

      // If contractors not in note, resolve from quotation discipline description or planning description
      if (parsedContractors.length === 0) {
        const matchingQD = allQuotDisciplines.find((d: any) =>
          d.id === r.quotation_discipline_id ||
          (d.wbs_name && d.wbs_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase()) ||
          (d.discipline_name && d.discipline_name.trim().toLowerCase() === r.wbs_name?.trim().toLowerCase())
        );
        if (matchingQD && matchingQD.description && typeof matchingQD.description === 'string' && matchingQD.description.startsWith('{')) {
          try {
            const parsedDesc = JSON.parse(matchingQD.description);
            if (Array.isArray(parsedDesc.contractors)) parsedContractors = parsedDesc.contractors;
          } catch (_e) {}
        }
      }

      // Auto-cache back into project_wbs.note so future loads are instant
      if ((parsedLabours.length > 0 || parsedMaterials.length > 0 || parsedContractors.length > 0) && (!r.note || !r.note.includes('labours'))) {
        dbPool.execute(
          `UPDATE project_wbs SET note = ? WHERE id = ? AND (note IS NULL OR note = '' OR note NOT LIKE '%labours%')`,
          [
            JSON.stringify({
              note: r.note || '',
              labours: parsedLabours,
              materials: parsedMaterials,
              contractors: parsedContractors,
            }),
            r.id
          ]
        ).catch(() => {});
      }

      return {
        ...r,
        total_hours: plannedHrs,
        actual_hours: Math.round(actualHrs * 100) / 100,
        remaining_hours: Math.round(remainingHrs * 100) / 100,
        extra_hours: Math.round(extraHours * 100) / 100,
        low_hours: Math.round(lowHours * 100) / 100,
        completion_percentage: compPct,
        variance: Math.round(varianceHrs * 100) / 100,
        total_tasks: totalTasks,
        completed_tasks: completedTasks,
        pending_tasks: pendingTasks,
        avg_task_progress: avgTaskProgress,
        deadline_status: deadlineStatus,
        days_remaining: daysRemaining,
        days_overdue: daysOverdue,
        actual_cost: Number(r.actual_cost || 0),
        actual_material_cost: Number(r.actual_material_cost || 0),
        actual_start_date: r.computed_actual_start_date || r.actual_start_date,
        actual_end_date: r.computed_actual_end_date || r.actual_end_date,
        status: statusStr,
        labours: parsedLabours,
        materials: parsedMaterials,
        contractors: parsedContractors,
      } as ProjectWBSRow;
    });
  }

  async findProjectWbsById(id: number): Promise<ProjectWBSRow | null> {
    const [rows] = await dbPool.execute<RowDataPacket[]>(
      `SELECT pw.*, 
              COALESCE(pw.wbs_code, w.wbs_code, 'WBS') AS wbs_code, 
              COALESCE(pw.wbs_name, w.wbs_name, 'WBS Item') AS wbs_name,
              COALESCE(pw.wbs_type, w.wbs_type, 'labour') AS wbs_type,
              COALESCE(NULLIF(pw.total_hours, 0), (SELECT SUM(t.estimated_hours) FROM tasks t WHERE t.project_id = pw.project_id AND (t.wbs_id = pw.id OR t.wbs_id = pw.wbs_id) AND (t.is_deleted = 0 OR t.is_deleted IS NULL)), 0) AS total_hours,
              COALESCE((SELECT SUM(working_hours) FROM timesheets WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
              COALESCE((SELECT SUM(total_working_hours) FROM labour_work_logs WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS logged_actual_hours,
              COALESCE((SELECT SUM(cost) FROM timesheets WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) +
              COALESCE((SELECT SUM(amount) FROM labour_work_logs WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id OR task_id IN (SELECT task_id FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id))) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS actual_cost,
              COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS total_tasks,
              COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL) AND status = 'completed'), 0) AS completed_tasks,
              COALESCE((SELECT COUNT(*) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL) AND status != 'completed'), 0) AS pending_tasks,
              COALESCE((SELECT AVG(COALESCE(progress_percentage, 0)) FROM tasks WHERE project_id = pw.project_id AND (wbs_id = pw.id OR wbs_id = pw.wbs_id) AND (is_deleted = 0 OR is_deleted IS NULL)), 0) AS avg_task_progress
       FROM project_wbs pw
       LEFT JOIN work_breakdown_structures w ON pw.wbs_id = w.id
       WHERE (pw.id = ? OR pw.wbs_id = ?) AND pw.deleted_at IS NULL
       ORDER BY pw.id ASC LIMIT 1`,
      [id, id]
    );
    if (!rows[0]) return null;
    const r: any = rows[0];
    const plannedHrs = Number(r.total_hours || 0);
    const loggedHrs = Number(r.logged_actual_hours || 0);
    const storedHrs = Number(r.actual_hours || 0);
    const actualHrs = Math.max(loggedHrs, storedHrs);
    const remainingHrs = Math.max(plannedHrs - actualHrs, 0);
    const varianceHrs = actualHrs - plannedHrs;

    const totalTasks = Number(r.total_tasks || 0);
    const completedTasks = Number(r.completed_tasks || 0);
    const pendingTasks = Number(r.pending_tasks || 0);
    const avgTaskProgress = Math.round(Number(r.avg_task_progress || 0) * 10) / 10;
    const extraHours = Math.max(actualHrs - plannedHrs, 0);
    const lowHours = Math.max(plannedHrs - actualHrs, 0);

    let compPct = 0;
    if (totalTasks > 0) {
      if (completedTasks === totalTasks) compPct = 100;
      else if (avgTaskProgress > 0) compPct = avgTaskProgress;
      else compPct = Math.round((completedTasks / totalTasks) * 1000) / 10;
    } else if (plannedHrs > 0) {
      compPct = Math.min(Math.round((actualHrs / plannedHrs) * 1000) / 10, 100);
    }

    let statusStr = 'Active';
    if (compPct >= 100 || (totalTasks > 0 && completedTasks === totalTasks) || (actualHrs >= plannedHrs && plannedHrs > 0)) statusStr = 'Completed';
    else if (actualHrs === 0 && completedTasks === 0) statusStr = 'Planned';
    else if (actualHrs > 0) statusStr = 'Active';

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let deadlineStatus: 'completed' | 'on_track' | 'overdue' | 'no_deadline' = 'no_deadline';
    let daysRemaining = 0;
    let daysOverdue = 0;
    if (statusStr === 'Completed') {
      deadlineStatus = 'completed';
    } else if (r.end_date) {
      const endDate = new Date(r.end_date);
      endDate.setHours(0, 0, 0, 0);
      const diffMs = endDate.getTime() - today.getTime();
      const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));
      if (diffDays >= 0) {
        deadlineStatus = 'on_track';
        daysRemaining = diffDays;
      } else {
        deadlineStatus = 'overdue';
        daysOverdue = Math.abs(diffDays);
      }
    }

    let parsedLabours: any[] = [];
    let parsedMaterials: any[] = [];
    let parsedContractors: any[] = [];
    if (r.note && typeof r.note === 'string' && r.note.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(r.note);
        if (Array.isArray(parsed.labours)) parsedLabours = parsed.labours;
        if (Array.isArray(parsed.materials)) parsedMaterials = parsed.materials;
        if (Array.isArray(parsed.contractors)) parsedContractors = parsed.contractors;
      } catch (_e) {}
    }

    return {
      ...r,
      total_hours: plannedHrs,
      actual_hours: Math.round(actualHrs * 100) / 100,
      remaining_hours: Math.round(remainingHrs * 100) / 100,
      extra_hours: Math.round(extraHours * 100) / 100,
      low_hours: Math.round(lowHours * 100) / 100,
      completion_percentage: compPct,
      variance: Math.round(varianceHrs * 100) / 100,
      total_tasks: totalTasks,
      completed_tasks: completedTasks,
      pending_tasks: pendingTasks,
      avg_task_progress: avgTaskProgress,
      deadline_status: deadlineStatus,
      days_remaining: daysRemaining,
      days_overdue: daysOverdue,
      actual_cost: Number(r.actual_cost || 0),
      status: statusStr,
      labours: parsedLabours,
      materials: parsedMaterials,
      contractors: parsedContractors,
    } as ProjectWBSRow;
  }

  async resolveProjectWbs(projectId: number, wbsId: number): Promise<ProjectWBSRow | null> {
    const list = await this.findProjectWbsByProjectId(projectId);
    const found = list.find((item) => Number(item.id) === Number(wbsId) || Number(item.wbs_id) === Number(wbsId));
    if (found) return found;
    return this.findProjectWbsById(wbsId);
  }

  async createProjectWbs(connection: any, data: {
    project_id: number;
    wbs_id: number;
    wbs_code?: string;
    wbs_name?: string;
    wbs_type?: 'labour' | 'material' | 'both' | 'discipline';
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
    quotation_discipline_id?: number | null;
    note?: string;
  }): Promise<number> {
    const db = connection || dbPool;
    const wbsType = data.wbs_type || 'both';
    const isMaterial = wbsType === 'material';
    const isBoth = wbsType === 'both';
    const isDiscipline = wbsType === 'discipline';
    const plannedQty = Number(data.planned_quantity || (isMaterial || isDiscipline ? 0 : data.total_hours || 0));
    const rate = Number(data.rate || 0);
    const plannedLabCost = (isMaterial || isDiscipline) ? 0 : Number(data.planned_labour_cost !== undefined ? data.planned_labour_cost : (isBoth ? 0 : plannedQty * rate));
    const plannedMatCost = (isMaterial || isBoth) ? Number(data.planned_material_cost !== undefined ? data.planned_material_cost : (isBoth ? 0 : plannedQty * rate)) : 0;
    const budget = Number(data.budget_amount !== undefined ? data.budget_amount : (isDiscipline ? plannedQty * rate : (plannedLabCost + plannedMatCost || plannedQty * rate || 0)));
    const totalHours = isMaterial ? 0 : Number(data.total_hours !== undefined ? data.total_hours : (isDiscipline ? 0 : plannedQty));

    const [result] = await db.execute(
      `INSERT INTO project_wbs (
         project_id, wbs_id, wbs_code, wbs_name, wbs_type, unit, planned_quantity, rate,
         start_date, end_date, total_hours, actual_start_date, actual_end_date, actual_hours,
         budget_amount, planned_labour_cost, planned_material_cost, quotation_discipline_id, note
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.project_id,
        data.wbs_id,
        data.wbs_code || null,
        data.wbs_name || null,
        wbsType,
        data.unit || (isMaterial ? 'Nos' : 'hours'),
        plannedQty,
        rate,
        data.start_date || null,
        data.end_date || null,
        totalHours,
        data.actual_start_date || null,
        data.actual_end_date || null,
        data.actual_hours || 0,
        budget,
        plannedLabCost,
        plannedMatCost,
        data.quotation_discipline_id || null,
        data.note || null
      ]
    );

    const pwId = result.insertId;

    // If it's a material WBS, initialize project_materials record
    if (isMaterial) {
      const [wbsMaster]: any = await db.execute(`SELECT wbs_name FROM work_breakdown_structures WHERE id = ?`, [data.wbs_id]);
      const matName = wbsMaster[0]?.wbs_name || 'Material Item';
      await db.execute(
        `INSERT INTO project_materials (
           project_id, wbs_id, material_name, unit, unit_rate,
           planned_quantity, received_quantity, used_quantity,
           remaining_quantity, extra_quantity,
           planned_cost, actual_cost, remaining_cost, notes
         ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, 0, ?, 0, ?, ?)`,
        [
          data.project_id, pwId, matName, data.unit || 'Nos', rate,
          plannedQty, plannedQty, budget, budget, data.note || null
        ]
      );
    }

    // AUTOMATIC TASK CREATION
    // Automatically create a default task for the newly added WBS
    const [wbsMasterForTask]: any = await db.execute(`SELECT wbs_name, wbs_code FROM work_breakdown_structures WHERE id = ?`, [data.wbs_id]);
    const taskName = wbsMasterForTask[0]?.wbs_name || 'Default Task';
    const desc = data.note || `Auto-generated task for ${taskName}`;
    
    await db.execute(
      `INSERT INTO tasks (
        project_id, wbs_id, task_name, description, 
        estimated_hours, start_date, target_date, status, budget_amount,
        planned_labour_cost, planned_material_cost, progress_percentage, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, 0, NOW())`,
      [
        data.project_id,
        pwId, // link task to project_wbs id
        taskName,
        desc,
        totalHours,
        data.start_date || null,
        data.end_date || null,
        budget,
        plannedLabCost,
        plannedMatCost
      ]
    );

    return pwId;
  }

  async updateProjectWbs(connection: any, id: number, data: Partial<ProjectWBSRow>): Promise<boolean> {
    const db = connection || dbPool;
    const fields: string[] = [];
    const params: any[] = [];

    if (data.wbs_name !== undefined) { fields.push('wbs_name = ?'); params.push(data.wbs_name || null); }
    if (data.wbs_code !== undefined) { fields.push('wbs_code = ?'); params.push(data.wbs_code || null); }
    if (data.wbs_type !== undefined) { fields.push('wbs_type = ?'); params.push(data.wbs_type); }
    if (data.unit !== undefined) { fields.push('unit = ?'); params.push(data.unit || null); }
    if (data.planned_quantity !== undefined) { fields.push('planned_quantity = ?'); params.push(data.planned_quantity); }
    if (data.rate !== undefined) { fields.push('rate = ?'); params.push(data.rate); }
    if (data.budget_amount !== undefined) { fields.push('budget_amount = ?'); params.push(data.budget_amount); }
    if (data.planned_labour_cost !== undefined) { fields.push('planned_labour_cost = ?'); params.push(data.planned_labour_cost); }
    if (data.planned_material_cost !== undefined) { fields.push('planned_material_cost = ?'); params.push(data.planned_material_cost); }
    if (data.start_date !== undefined) { fields.push('start_date = ?'); params.push(data.start_date || null); }
    if (data.end_date !== undefined) { fields.push('end_date = ?'); params.push(data.end_date || null); }
    if (data.total_hours !== undefined) { fields.push('total_hours = ?'); params.push(data.total_hours); }
    if (data.actual_start_date !== undefined) { fields.push('actual_start_date = ?'); params.push(data.actual_start_date || null); }
    if (data.actual_end_date !== undefined) { fields.push('actual_end_date = ?'); params.push(data.actual_end_date || null); }
    if (data.actual_hours !== undefined) { fields.push('actual_hours = ?'); params.push(data.actual_hours || 0); }
    if ((data as any).progress_percent !== undefined) { fields.push('progress_percent = ?'); params.push((data as any).progress_percent || 0); }
    if ((data as any).status !== undefined) { fields.push('status = ?'); params.push((data as any).status); }
    if (data.note !== undefined) { fields.push('note = ?'); params.push(data.note || null); }

    if (fields.length === 0) return false;

    params.push(id);
    const [result] = await db.execute(
      `UPDATE project_wbs SET ${fields.join(', ')} WHERE id = ?`,
      params
    );
    return result.affectedRows > 0;
  }

  async checkDependencies(projectWbsId: number) {
    const [taskRows]: any = await dbPool.execute(
      `SELECT COUNT(*) AS count FROM tasks WHERE wbs_id = ? AND is_deleted = 0`,
      [projectWbsId]
    );
    const [timesheetRows]: any = await dbPool.execute(
      `SELECT COUNT(*) AS count FROM timesheets WHERE wbs_id = ?`,
      [projectWbsId]
    );
    const [labourRows]: any = await dbPool.execute(
      `SELECT COUNT(*) AS count FROM labour_work_logs WHERE wbs_id = ?`,
      [projectWbsId]
    );

    const taskCount = Number(taskRows[0]?.count || 0);
    const timesheetCount = Number(timesheetRows[0]?.count || 0);
    const labourAttendanceCount = Number(labourRows[0]?.count || 0);

    return {
      hasDependencies: taskCount > 0 || timesheetCount > 0 || labourAttendanceCount > 0,
      taskCount,
      timesheetCount,
      labourAttendanceCount,
    };
  }

  async softDeleteProjectWbs(connection: any, id: number, deleted_by: number): Promise<boolean> {
    const db = connection || dbPool;
    const [result] = await db.execute(
      `UPDATE project_wbs SET deleted_at = NOW(), deleted_by = ? WHERE id = ?`,
      [deleted_by, id]
    );
    return result.affectedRows > 0;
  }

  async cascadeSchedule(
    projectId: number,
    options?: { sourceWbsId?: number; delayDays?: number }
  ): Promise<{ affectedCount: number; updatedWbs: any[] }> {
    const connection = await dbPool.getConnection();
    try {
      await connection.beginTransaction();

      // Retrieve all active project WBS ordered by start_date ASC, id ASC
      const [rows]: any = await connection.execute(
        `SELECT id, wbs_name, start_date, end_date 
         FROM project_wbs 
         WHERE project_id = ? AND deleted_at IS NULL 
         ORDER BY start_date ASC, id ASC`,
        [projectId]
      );

      if (!rows || rows.length === 0) {
        await connection.commit();
        return { affectedCount: 0, updatedWbs: [] };
      }

      const { sourceWbsId, delayDays } = options || {};
      const updatedWbs: any[] = [];

      let startIndex = 0;
      if (sourceWbsId) {
        const foundIdx = rows.findIndex((r: any) => Number(r.id) === Number(sourceWbsId));
        if (foundIdx !== -1) {
          startIndex = foundIdx;
        }
      }

      // If explicit delayDays is provided and sourceWbsId is given:
      // Shift downstream WBS records and their child tasks by delayDays
      if (delayDays && delayDays > 0 && sourceWbsId) {
        for (let i = startIndex + 1; i < rows.length; i++) {
          const item = rows[i];
          if (!item.start_date) continue;

          await connection.execute(
            `UPDATE project_wbs 
             SET start_date = DATE_ADD(start_date, INTERVAL ? DAY),
                 end_date = DATE_ADD(end_date, INTERVAL ? DAY)
             WHERE id = ?`,
            [delayDays, delayDays, item.id]
          );

          await connection.execute(
            `UPDATE tasks 
             SET start_date = DATE_ADD(start_date, INTERVAL ? DAY),
                 target_date = DATE_ADD(target_date, INTERVAL ? DAY)
             WHERE project_id = ? AND (wbs_id = ? OR wbs_id = (SELECT wbs_id FROM project_wbs WHERE id = ?)) AND is_deleted = 0`,
            [delayDays, delayDays, projectId, item.id, item.id]
          );

          updatedWbs.push({ id: item.id, wbs_name: item.wbs_name, shifted_days: delayDays });
        }
      } else {
        // Sequential Auto-Align:
        // Ensure every subsequent WBS starts after the previous WBS finishes
        let prevEnd: Date | null = null;
        if (startIndex > 0 && rows[startIndex - 1].end_date) {
          prevEnd = new Date(rows[startIndex - 1].end_date);
        }

        for (let i = startIndex; i < rows.length; i++) {
          const item = rows[i];
          if (!item.start_date || !item.end_date) continue;

          let itemStart = new Date(item.start_date);
          let itemEnd = new Date(item.end_date);
          const durationDays = Math.max(Math.round((itemEnd.getTime() - itemStart.getTime()) / (1000 * 60 * 60 * 24)), 0);

          if (prevEnd && i > startIndex) {
            // Next WBS should start on the day after previous finishes
            const desiredStart = new Date(prevEnd.getTime() + 24 * 60 * 60 * 1000);
            if (desiredStart.getTime() > itemStart.getTime()) {
              const shiftDays = Math.round((desiredStart.getTime() - itemStart.getTime()) / (1000 * 60 * 60 * 24));
              const newStartStr = desiredStart.toISOString().substring(0, 10);
              const newEndDate = new Date(desiredStart.getTime() + durationDays * 24 * 60 * 60 * 1000);
              const newEndStr = newEndDate.toISOString().substring(0, 10);

              await connection.execute(
                `UPDATE project_wbs SET start_date = ?, end_date = ? WHERE id = ?`,
                [newStartStr, newEndStr, item.id]
              );

              await connection.execute(
                `UPDATE tasks 
                 SET start_date = DATE_ADD(start_date, INTERVAL ? DAY),
                     target_date = DATE_ADD(target_date, INTERVAL ? DAY)
                 WHERE project_id = ? AND (wbs_id = ? OR wbs_id = (SELECT wbs_id FROM project_wbs WHERE id = ?)) AND is_deleted = 0`,
                [shiftDays, shiftDays, projectId, item.id, item.id]
              );

              updatedWbs.push({
                id: item.id,
                wbs_name: item.wbs_name,
                new_start: newStartStr,
                new_end: newEndStr,
                shifted_days: shiftDays,
              });

              itemEnd = newEndDate;
            }
          }
          prevEnd = itemEnd;
        }
      }

      // Reconcile project overall end date if final WBS exceeds current project end date
      const [maxWbsEnd]: any = await connection.execute(
        `SELECT MAX(end_date) as max_end FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`,
        [projectId]
      );
      if (maxWbsEnd[0]?.max_end) {
        await connection.execute(
          `UPDATE projects 
           SET end_date = GREATEST(COALESCE(end_date, ?), ?) 
           WHERE project_id = ?`,
          [maxWbsEnd[0].max_end, maxWbsEnd[0].max_end, projectId]
        );
      }

      await connection.commit();
      return { affectedCount: updatedWbs.length, updatedWbs };
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }
}
