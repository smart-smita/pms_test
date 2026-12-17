import { ProjectRepository } from '../repositories/project.repository';
import { dbPool } from '../config/db';
import { WbsRepository } from '../repositories/wbs.repository';

export class ProjectService {
  private projectRepo = new ProjectRepository();
  private wbsRepo = new WbsRepository();

  async getProjects(status?: string, search?: string, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number, companyId?: number | null) {
    return await this.projectRepo.findAll(status, search, managerId, employeeId, moduleType, customerPortalId, companyId);
  }

  async getProjectById(id: number, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number) {
    const project: any = await this.projectRepo.findById(id, managerId, employeeId, undefined, customerPortalId);
    if (!project) throw new Error('Project not found');
    if (moduleType && moduleType !== 'all') {
      const allowed = project.modules && project.modules.includes(moduleType);
      if (!allowed) {
        const err: any = new Error(`Access forbidden: Project does not belong to the '${moduleType}' module`);
        err.statusCode = 403;
        throw err;
      }
    }
    const [taxes]: any = await dbPool.execute(`SELECT * FROM project_taxes WHERE project_id = ?`, [id]);
    project.taxes = taxes || [];
    return project;
  }

  async createProject(data: any) {
    const connection = await dbPool.getConnection();
    await connection.beginTransaction();

    try {
      const existing = await this.projectRepo.findByCode(data.project_code);
      if (existing) throw new Error('Project code already exists');

      const managerId = data.project_manager_id || data.manager_id || null;
      const customerMgmtType = data.customer_management_type === 'multiple_customers' ? 'multiple_customers' : 'single_customer';
      const projectCode = data.project_code?.trim() || `PRJ-${Date.now().toString().slice(-6)}`;

      // Create project using connection
      const [result]: any = await connection.execute(
        `INSERT INTO projects (
           project_code, project_name, company_id, customer_id, customer_management_type, source_quotation_id,
           project_type_id, project_category, project_manager_id,
           country_id, state, location_area, community_id, nationality_id, currency_id, exchange_rate,
           tax_id, tax_inclusive, budget_amount, project_address, billing_address,
           client_name, client_code, contact_email, latitude, longitude, radius_meters,
           project_date, start_date, end_date, status, note
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          projectCode,
          data.project_name,
          data.company_id || null,
          data.customer_id || null,
          customerMgmtType,
          data.source_quotation_id || null,
          data.project_type_id || null,
          data.project_category || null,
          managerId ? Number(managerId) : null,
          data.country_id || null,
          data.state || null,
          data.location_area || null,
          data.community_id || null,
          data.nationality_id || null,
          data.currency_id || null,
          data.exchange_rate || 1,
          data.tax_id || null,
          data.tax_inclusive ? 1 : 0,
          data.budget_amount || data.budget || 0,
          data.project_address || null,
          data.billing_address || null,
          data.client_name || null,
          data.client_code || null,
          data.contact_email || null,
          data.latitude || null,
          data.longitude || null,
          data.radius_meters || 500,
          data.project_date || null,
          data.start_date || null,
          data.end_date || null,
          data.status || 'active',
          data.note || null,
        ]
      );
      const projectId = result.insertId;

      if (managerId) {
        await connection.execute(
          `INSERT IGNORE INTO manager_projects (manager_id, project_id) VALUES (?, ?)`,
          [Number(managerId), projectId]
        );
      }

      // Save project modules
      const incomingModules = Array.isArray(data.modules) && data.modules.length > 0 
        ? data.modules 
        : (data.module_type ? [data.module_type] : ['labour']);
      for (const m of incomingModules) {
        if (['labour', 'materials', 'discipline'].includes(m)) {
          await connection.execute(
            `INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, ?)`,
            [projectId, m]
          );
        }
      }

      // Auto-provision dedicated Site Store for this project
      try {
        const storeCode = `STR-${(data.project_code || `PRJ${projectId}`).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 15)}`;
        await connection.execute(
          `INSERT IGNORE INTO stores (store_code, store_name, project_id, location, is_active)
           VALUES (?, ?, ?, ?, 1)`,
          [storeCode, `${data.project_name} Site Store`, projectId, data.project_address || 'On-Site Yard']
        );
      } catch (storeErr) {
        console.warn('Failed to auto-create project site store:', storeErr);
      }

      // Link quotation if source_quotation_id provided
      if (data.source_quotation_id) {
        await connection.execute(`UPDATE quotations SET project_id = ? WHERE quotation_id = ?`, [projectId, data.source_quotation_id]);
      }

      // Collect allocations from payload or source quotation
      let allocations = Array.isArray(data.wbs_allocations) ? [...data.wbs_allocations] : [];

      if (data.source_quotation_id) {
        const [qdRows]: any = await connection.execute(
          `SELECT * FROM quotation_disciplines WHERE quotation_id = ? AND status = 'active'`,
          [data.source_quotation_id]
        );
        let qLabours: any[] = [];
        let qMaterials: any[] = [];
        try {
          const [ql]: any = await connection.execute(
            `SELECT * FROM quotation_wbs_labour WHERE quotation_id = ?`,
            [data.source_quotation_id]
          );
          qLabours = ql || [];
          const [qm]: any = await connection.execute(
            `SELECT * FROM quotation_wbs_material WHERE quotation_id = ?`,
            [data.source_quotation_id]
          );
          qMaterials = qm || [];
        } catch (_e) {}

        for (const qd of qdRows) {
          const isMat = qd.wbs_type === 'material';
          const already = allocations.find(a => (a.quotation_discipline_id && a.quotation_discipline_id === qd.id) || (a.wbs_name && a.wbs_name.toLowerCase() === qd.discipline_name.toLowerCase()));
          if (!already) {
            const discLabours = (qLabours || []).filter((l: any) => l.quotation_discipline_id === qd.id);
            const discMaterials = (qMaterials || []).filter((m: any) => m.quotation_discipline_id === qd.id);
            let parsedContractors: any[] = [];
            if (qd.description && typeof qd.description === 'string' && qd.description.startsWith('{')) {
              try {
                const parsed = JSON.parse(qd.description);
                if (Array.isArray(parsed.contractors)) parsedContractors = parsed.contractors;
                if (Array.isArray(parsed.labours) && discLabours.length === 0) discLabours.push(...parsed.labours);
                if (Array.isArray(parsed.materials) && discMaterials.length === 0) discMaterials.push(...parsed.materials);
              } catch (_e) {}
            }

            allocations.push({
              quotation_discipline_id: qd.id,
              wbs_name: qd.discipline_name,
              wbs_type: isMat ? 'material' : 'labour',
              unit: qd.unit || (isMat ? 'Nos' : 'hours'),
              planned_quantity: Number(qd.quantity || 0),
              total_hours: isMat ? 0 : Number(qd.quantity || 0),
              rate: Number(qd.rate || 0),
              budget_amount: Number(qd.amount || 0),
              planned_labour_cost: isMat ? 0 : Number(qd.amount || 0),
              planned_material_cost: isMat ? Number(qd.amount || 0) : 0,
              start_date: qd.start_date || undefined,
              end_date: qd.end_date || undefined,
              note: qd.description || undefined,
              labours: discLabours,
              materials: discMaterials,
              contractors: parsedContractors,
            });
          }
        }
      }

      const createdWbsNames = new Set<string>();

      if (allocations.length === 0) {
        throw new Error('At least one Discipline is required before saving a project.');
      }

      for (const wbs of allocations) {
        const isMat = wbs.wbs_type === 'material';
        const isLab = wbs.wbs_type === 'labour';
        const isDisc = wbs.wbs_type === 'discipline';
        const isBoth = wbs.wbs_type === 'both' || (!isMat && !isLab && !isDisc);
        const normName = (wbs.wbs_name || '').trim().toLowerCase();
        if (normName && createdWbsNames.has(normName)) continue; // prevent duplicate WBS

        let wbsId = wbs.wbs_id;
        
        // Ensure wbsId actually exists in work_breakdown_structures, otherwise reset to null to fetch by name
        if (wbsId) {
          const [checkExist]: any = await connection.execute(
            `SELECT id FROM work_breakdown_structures WHERE id = ? LIMIT 1`,
            [wbsId]
          );
          if (checkExist.length === 0) {
            wbsId = null;
          }
        }

        if (!wbsId && wbs.wbs_name) {
          // Check if exists in master
          const [existMaster]: any = await connection.execute(
            `SELECT id FROM work_breakdown_structures WHERE LOWER(wbs_name) = LOWER(?) AND deleted_at IS NULL LIMIT 1`,
            [wbs.wbs_name]
          );
          if (existMaster.length > 0) {
            wbsId = existMaster[0].id;
          } else {
            const prefix = isDisc ? 'DISC' : (isMat ? 'MAT-WBS' : (isBoth ? 'WBS' : 'LAB-WBS'));
            const [masterRes]: any = await connection.execute(
              `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, wbs_type) VALUES (?, ?, ?)`,
              [`${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`, wbs.wbs_name, isDisc ? 'discipline' : (isBoth ? 'both' : (isMat ? 'material' : 'labour'))]
            );
            wbsId = masterRes.insertId;
          }
        }

        if (wbsId) {
          if (normName) createdWbsNames.add(normName);
          const plannedLabCost = (isMat || isDisc) ? 0 : Number(wbs.planned_labour_cost !== undefined ? wbs.planned_labour_cost : (isBoth ? (wbs.labour_cost || 0) : (wbs.budget_amount || 0)));
          const plannedMatCost = (isLab || isDisc) ? 0 : Number(wbs.planned_material_cost !== undefined ? wbs.planned_material_cost : (isBoth ? (wbs.material_cost || 0) : (wbs.budget_amount || 0)));
          const calculatedBudget = plannedLabCost + plannedMatCost;
          const plannedQty = Number(wbs.planned_quantity !== undefined ? wbs.planned_quantity : (isMat || isDisc ? 1 : (wbs.total_hours || 1)));
          const rate = Number(wbs.rate || 0);
          const budget = Number(wbs.budget_amount !== undefined && wbs.budget_amount > 0 ? wbs.budget_amount : (isDisc ? plannedQty * rate : (calculatedBudget > 0 ? calculatedBudget : plannedQty * rate)));
          const totalHours = (isMat || isDisc) ? 0 : Number(wbs.total_hours !== undefined ? wbs.total_hours : (isBoth ? (wbs.labour_hours || plannedQty) : plannedQty));
          const finalWbsType: 'labour' | 'material' | 'both' | 'discipline' = isDisc ? 'discipline' : ((plannedLabCost > 0 && plannedMatCost > 0) ? 'both' : (plannedMatCost > 0 && plannedLabCost === 0 ? 'material' : (wbs.wbs_type || 'both')));

          const serializeNote = (w: any) => {
            if ((w.labours && w.labours.length > 0) || (w.materials && w.materials.length > 0) || (w.contractors && w.contractors.length > 0)) {
              let baseNote = '';
              if (w.note && typeof w.note === 'string') {
                if (w.note.trim().startsWith('{')) {
                  try {
                    const parsed = JSON.parse(w.note);
                    baseNote = parsed.note || '';
                  } catch (_e) {
                    baseNote = w.note;
                  }
                } else {
                  baseNote = w.note;
                }
              }
              return JSON.stringify({
                note: baseNote,
                labours: w.labours || [],
                materials: w.materials || [],
                contractors: w.contractors || [],
              });
            }
            return w.note || undefined;
          };

          const noteToSave = serializeNote(wbs);

          await this.wbsRepo.createProjectWbs(connection, {
            project_id: projectId,
            wbs_id: wbsId,
            wbs_code: wbs.wbs_code || undefined,
            wbs_name: wbs.wbs_name || undefined,
            discipline_name: wbs.discipline_name || wbs.wbs_name || undefined,
            scope: wbs.scope || undefined,
            description: wbs.description || undefined,
            wbs_type: finalWbsType,
            unit: wbs.unit || (isMat ? 'Nos' : 'hours'),
            planned_quantity: plannedQty,
            rate: rate,
            total_hours: totalHours,
            budget_amount: budget,
            planned_labour_cost: plannedLabCost,
            planned_material_cost: plannedMatCost,
            quotation_discipline_id: wbs.quotation_discipline_id || null,
            start_date: wbs.start_date || undefined,
            end_date: wbs.end_date || undefined,
            note: noteToSave,
          });
        }
      }

      if (data.taxes && Array.isArray(data.taxes)) {
        for (const tax of data.taxes) {
          if (!tax.tax_id) continue;
          await connection.execute(
            `INSERT INTO project_taxes (project_id, tax_id, tax_name, tax_code, tax_type, tax_percentage, taxable_amount, tax_amount)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              projectId,
              tax.tax_id,
              tax.tax_name || 'Tax',
              tax.tax_code || null,
              tax.tax_type || 'percentage',
              Number(tax.tax_percentage || 0),
              Number(tax.taxable_amount || 0),
              Number(tax.tax_amount || 0),
            ]
          );
        }
      }

      await connection.commit();
      return await this.projectRepo.findById(projectId);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async updateProject(id: number, data: any) {
    const connection = await dbPool.getConnection();
    await connection.beginTransaction();

    try {
      const project = await this.projectRepo.findById(id);
      if (!project) throw new Error('Project not found');

      const fields: string[] = [];
      const params: any[] = [];
      if (data.project_name !== undefined) { fields.push('project_name = ?'); params.push(data.project_name); }
      const incomingManagerId = data.project_manager_id !== undefined ? data.project_manager_id : data.manager_id;
      if (incomingManagerId !== undefined) {
        fields.push('project_manager_id = ?');
        params.push(incomingManagerId ? Number(incomingManagerId) : null);
        if (incomingManagerId) {
          await connection.execute(
            `INSERT IGNORE INTO manager_projects (manager_id, project_id) VALUES (?, ?)`,
            [Number(incomingManagerId), id]
          );
        }
      }
      if (data.customer_id !== undefined) { fields.push('customer_id = ?'); params.push(data.customer_id); }
      if (data.customer_management_type !== undefined && data.customer_management_type !== (project as any).customer_management_type) {
        if (data.customer_management_type === 'single_customer') {
          const [pcCnt]: any = await connection.execute(
            `SELECT COUNT(*) AS cnt FROM project_customers WHERE project_id = ? AND is_deleted = 0`,
            [id]
          );
          const [paCnt]: any = await connection.execute(
            `SELECT COUNT(*) AS cnt FROM project_allocations WHERE project_id = ? AND is_deleted = 0`,
            [id]
          );
          if (Number(pcCnt[0]?.cnt || 0) > 0 || Number(paCnt[0]?.cnt || 0) > 0) {
            throw new Error('Cannot switch to Single Customer mode while multiple-customer allocations or agreements exist on this project.');
          }
        }
        fields.push('customer_management_type = ?');
        params.push(data.customer_management_type);
      }
      if (data.source_quotation_id !== undefined) { fields.push('source_quotation_id = ?'); params.push(data.source_quotation_id); }
      if (data.quotation_reference !== undefined) { fields.push('quotation_reference = ?'); params.push(data.quotation_reference); }
      if (data.project_type_id !== undefined) { fields.push('project_type_id = ?'); params.push(data.project_type_id); }
      if (data.project_category !== undefined) { fields.push('project_category = ?'); params.push(data.project_category); }
      if (data.country_id !== undefined) { fields.push('country_id = ?'); params.push(data.country_id); }
      if (data.state !== undefined) { fields.push('state = ?'); params.push(data.state); }
      if (data.location_area !== undefined) { fields.push('location_area = ?'); params.push(data.location_area); }
      if (data.community_id !== undefined) { fields.push('community_id = ?'); params.push(data.community_id); }
      if (data.nationality_id !== undefined) { fields.push('nationality_id = ?'); params.push(data.nationality_id); }
      if (data.currency_id !== undefined) { fields.push('currency_id = ?'); params.push(data.currency_id); }
      if (data.exchange_rate !== undefined) { fields.push('exchange_rate = ?'); params.push(data.exchange_rate); }
      if (data.tax_id !== undefined) { fields.push('tax_id = ?'); params.push(data.tax_id); }
      if (data.tax_inclusive !== undefined) { fields.push('tax_inclusive = ?'); params.push(data.tax_inclusive ? 1 : 0); }
      if (data.start_date !== undefined) { fields.push('start_date = ?'); params.push(data.start_date); }
      if (data.end_date !== undefined) { fields.push('end_date = ?'); params.push(data.end_date); }
      if (data.budget_amount !== undefined) { fields.push('budget_amount = ?'); params.push(data.budget_amount); }
      if (data.project_address !== undefined) { fields.push('project_address = ?'); params.push(data.project_address); }
      if (data.billing_address !== undefined) { fields.push('billing_address = ?'); params.push(data.billing_address); }
      if (data.client_name !== undefined) { fields.push('client_name = ?'); params.push(data.client_name); }
      if (data.client_code !== undefined) { fields.push('client_code = ?'); params.push(data.client_code); }
      if (data.latitude !== undefined) { fields.push('latitude = ?'); params.push(data.latitude); }
      if (data.longitude !== undefined) { fields.push('longitude = ?'); params.push(data.longitude); }
      if (data.radius_meters !== undefined) { fields.push('radius_meters = ?'); params.push(data.radius_meters); }
      if (data.project_date !== undefined) { fields.push('project_date = ?'); params.push(data.project_date); }
      if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }
      if (data.note !== undefined) { fields.push('note = ?'); params.push(data.note); }

      if (fields.length > 0) {
        params.push(id);
        await connection.execute(`UPDATE projects SET ${fields.join(', ')} WHERE project_id = ?`, params);
      }

      if (data.modules !== undefined && Array.isArray(data.modules)) {
        await connection.execute(`DELETE FROM project_modules WHERE project_id = ?`, [id]);
        for (const m of data.modules) {
          if (['labour', 'materials', 'discipline'].includes(m)) {
            await connection.execute(
              `INSERT IGNORE INTO project_modules (project_id, module_type) VALUES (?, ?)`,
              [id, m]
            );
          }
        }
      }

      if (data.wbs_allocations && Array.isArray(data.wbs_allocations)) {
        if (data.wbs_allocations.length === 0) {
          throw new Error('At least one Discipline is required for a project.');
        }
        // Fetch existing
        const [existingRows]: any = await connection.execute(
          `SELECT id, wbs_id FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`, [id]
        );
        const existingIds = existingRows.map((r: any) => r.id);
        const incomingIds = data.wbs_allocations.map((w: any) => {
          const numId = Number(w.id);
          return (!isNaN(numId) && numId > 0 && numId < 1000000000000 && existingIds.includes(numId)) ? numId : null;
        }).filter(Boolean);

        // Delete removed allocations
        for (const extId of existingIds) {
          if (!incomingIds.includes(extId)) {
            await this.wbsRepo.softDeleteProjectWbs(connection, extId, 1);
          }
        }

        for (const wbs of data.wbs_allocations) {
          const numId = Number(wbs.id);
          const validExistingId = (!isNaN(numId) && numId > 0 && numId < 1000000000000 && existingIds.includes(numId)) ? numId : undefined;
          
          const isMat = wbs.wbs_type === 'material';
          const isLab = wbs.wbs_type === 'labour';
          const isDisc = wbs.wbs_type === 'discipline';
          const isBoth = wbs.wbs_type === 'both' || (!isMat && !isLab && !isDisc);
          const plannedLabCost = (isMat || isDisc) ? 0 : Number(wbs.planned_labour_cost !== undefined ? wbs.planned_labour_cost : (isBoth ? (wbs.labour_cost || 0) : (wbs.budget_amount || 0)));
          const plannedMatCost = (isLab || isDisc) ? 0 : Number(wbs.planned_material_cost !== undefined ? wbs.planned_material_cost : (isBoth ? (wbs.material_cost || 0) : (wbs.budget_amount || 0)));
          const calculatedBudget = plannedLabCost + plannedMatCost;
          const plannedQty = Number(wbs.planned_quantity !== undefined ? wbs.planned_quantity : (isMat ? 1 : (wbs.total_hours || 1)));
          const rate = Number(wbs.rate || 0);
          const budget = Number(wbs.budget_amount !== undefined && wbs.budget_amount > 0 ? wbs.budget_amount : (calculatedBudget > 0 ? calculatedBudget : plannedQty * rate));
          const totalHours = (isMat || isDisc) ? 0 : Number(wbs.total_hours !== undefined ? wbs.total_hours : (isBoth ? (wbs.labour_hours || plannedQty) : plannedQty));
          const finalWbsType: 'labour' | 'material' | 'both' | 'discipline' = isDisc ? 'discipline' : ((plannedLabCost > 0 && plannedMatCost > 0) ? 'both' : (plannedMatCost > 0 && plannedLabCost === 0 ? 'material' : (wbs.wbs_type || 'both')));

          const serializeNote = (w: any) => {
            if ((w.labours && w.labours.length > 0) || (w.materials && w.materials.length > 0) || (w.contractors && w.contractors.length > 0)) {
              let baseNote = '';
              if (w.note && typeof w.note === 'string') {
                if (w.note.trim().startsWith('{')) {
                  try {
                    const parsed = JSON.parse(w.note);
                    baseNote = parsed.note || '';
                  } catch (_e) {
                    baseNote = w.note;
                  }
                } else {
                  baseNote = w.note;
                }
              }
              return JSON.stringify({
                note: baseNote,
                labours: w.labours || [],
                materials: w.materials || [],
                contractors: w.contractors || [],
              });
            }
            return w.note || undefined;
          };

          const noteToSave = serializeNote(wbs);

          if (validExistingId) {
            await this.wbsRepo.updateProjectWbs(connection, validExistingId, {
              wbs_name: wbs.wbs_name || undefined,
              wbs_code: wbs.wbs_code || undefined,
              scope: wbs.scope || undefined,
              description: wbs.description || undefined,
              wbs_type: finalWbsType,
              unit: wbs.unit || (isMat ? 'Nos' : 'hours'),
              planned_quantity: plannedQty,
              rate: rate,
              budget_amount: budget,
              planned_labour_cost: plannedLabCost,
              planned_material_cost: plannedMatCost,
              start_date: wbs.start_date || undefined,
              end_date: wbs.end_date || undefined,
              total_hours: totalHours,
              note: noteToSave
            });
          } else {
            let wbsId = wbs.wbs_id;

            if (wbsId) {
              const [checkMaster]: any = await connection.execute(
                `SELECT id FROM work_breakdown_structures WHERE id = ?`,
                [wbsId]
              );
              if (checkMaster.length === 0) {
                wbsId = null;
              }
            }

            if (!wbsId && wbs.wbs_name) {
              const [existMaster]: any = await connection.execute(
                `SELECT id FROM work_breakdown_structures WHERE LOWER(wbs_name) = LOWER(?) AND deleted_at IS NULL LIMIT 1`,
                [wbs.wbs_name]
              );
              if (existMaster.length > 0) {
                wbsId = existMaster[0].id;
              } else {
                const prefix = isMat ? 'MAT-WBS' : (isBoth ? 'WBS' : 'LAB-WBS');
                const [masterRes]: any = await connection.execute(
                  `INSERT INTO work_breakdown_structures (wbs_code, wbs_name, wbs_type) VALUES (?, ?, ?)`,
                  [`${prefix}-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 1000)}`, wbs.wbs_name, isBoth ? 'both' : (isMat ? 'material' : 'labour')]
                );
                wbsId = masterRes.insertId;
              }
            }
            if (wbsId) {
              await this.wbsRepo.createProjectWbs(connection, {
                project_id: id,
                wbs_id: wbsId,
                wbs_code: wbs.wbs_code || undefined,
                wbs_name: wbs.wbs_name || undefined,
                discipline_name: wbs.discipline_name || wbs.wbs_name || undefined,
                scope: wbs.scope || undefined,
                description: wbs.description || undefined,
                wbs_type: finalWbsType,
                unit: wbs.unit || (isMat ? 'Nos' : 'hours'),
                planned_quantity: plannedQty,
                rate: rate,
                total_hours: totalHours,
                budget_amount: budget,
                planned_labour_cost: plannedLabCost,
                planned_material_cost: plannedMatCost,
                start_date: wbs.start_date || undefined,
                end_date: wbs.end_date || undefined,
                note: noteToSave
              });
            }
          }
        }

        // Auto-recalculate project budget if total of WBS allocations changed
        const sumWbsBudget = data.wbs_allocations.reduce((acc: number, w: any) => {
          const lab = Number(w.planned_labour_cost || 0);
          const mat = Number(w.planned_material_cost || 0);
          const b = Number(w.budget_amount || 0);
          return acc + (b > 0 ? b : (lab + mat));
        }, 0);
        if (sumWbsBudget > 0 && (!data.budget_amount || data.budget_amount === 0)) {
          await connection.execute(`UPDATE projects SET budget_amount = ? WHERE project_id = ?`, [sumWbsBudget, id]);
        }
      }

      if (data.taxes && Array.isArray(data.taxes)) {
        await connection.execute(`DELETE FROM project_taxes WHERE project_id = ?`, [id]);
        for (const tax of data.taxes) {
          if (!tax.tax_id) continue;
          await connection.execute(
            `INSERT INTO project_taxes (project_id, tax_id, tax_name, tax_code, tax_type, tax_percentage, taxable_amount, tax_amount)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              tax.tax_id,
              tax.tax_name || 'Tax',
              tax.tax_code || null,
              tax.tax_type || 'percentage',
              Number(tax.tax_percentage || 0),
              Number(tax.taxable_amount || 0),
              Number(tax.tax_amount || 0),
            ]
          );
        }

        // Propagate project master tax to linked draft quotations
        if (data.taxes.length > 0 && data.taxes[0].tax_id) {
          const primaryTax = data.taxes[0];
          await connection.execute(
            `UPDATE quotations SET tax_id = ?, tax_percentage = ?, tax_type = ? WHERE project_id = ? AND status = 'draft'`,
            [primaryTax.tax_id, Number(primaryTax.tax_percentage || 0), primaryTax.tax_type || null, id]
          );
        }
      }

      // Propagate project master currency to linked draft quotations and pending invoices
      if (data.currency_id) {
        await connection.execute(
          `UPDATE quotations SET currency_id = ? WHERE project_id = ? AND status = 'draft'`,
          [data.currency_id, id]
        );
        await connection.execute(
          `UPDATE invoices SET currency_id = ? WHERE project_id = ? AND status IN ('draft', 'pending', 'unpaid')`,
          [data.currency_id, id]
        );
      }

      await connection.commit();
      return await this.projectRepo.findById(id);
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async deleteProject(id: number, deletedBy: number) {
    const project = await this.projectRepo.findById(id);
    if (!project) throw new Error('Project not found');

    const [taskCount] = await import('../config/db').then(m => m.dbPool.query<any[]>(`SELECT COUNT(*) as count FROM tasks WHERE project_id = ? AND is_deleted = 0`, [id]));
    if (taskCount[0].count > 0) throw new Error('Cannot delete project: Contains active tasks.');

    const [wbsCount] = await import('../config/db').then(m => m.dbPool.query<any[]>(`SELECT COUNT(*) as count FROM project_wbs WHERE project_id = ? AND deleted_at IS NULL`, [id]));
    if (wbsCount[0].count > 0) throw new Error('Cannot delete project: Has active discipline allocations.');

    return await this.projectRepo.softDelete(id, deletedBy);
  }

  async getProject360Details(id: number, managerId?: number, employeeId?: number, moduleType?: string, customerPortalId?: number) {
    const details = await this.projectRepo.getProject360Details(id, managerId, employeeId, moduleType, customerPortalId);
    if (!details) throw new Error('Project not found or access denied');
    return details;
  }
}
