import { QuotationRepository, CreateQuotationDTO, QuotationDisciplineDTO } from '../repositories/quotation.repository';
import { CalculationService } from './calculation.service';
import { PaymentTermService } from './paymentTerm.service';
import { SettingService } from './setting.service';
import { generateQuotationPDF } from '../utils/pdfGenerator';
import { Response } from 'express';
import { dbPool } from '../config/db';

export class QuotationService {
  private static async validateModuleConfiguration(projectId: number | null | undefined, qType: string): Promise<void> {
    const cfg = await SettingService.getWorkCategoriesConfig();
    const clientCfg = cfg.client_module_configuration;

    if (clientCfg === 'labour_only' && qType !== 'labour') {
      throw new Error(`Quotation type '${qType}' is not allowed. Client module configuration is Labour Only.`);
    }
    if (clientCfg === 'materials_only' && qType !== 'materials') {
      throw new Error(`Quotation type '${qType}' is not allowed. Client module configuration is Materials Only.`);
    }
    if (clientCfg === 'discipline_only' && qType !== 'discipline') {
      throw new Error(`Quotation type '${qType}' is not allowed. Client module configuration is Discipline Only.`);
    }
    if (qType === 'combined' && (!cfg.is_labour_enabled || !cfg.is_material_enabled)) {
      throw new Error(`Quotation type 'combined' requires both Labour and Materials modules to be enabled.`);
    }

    if (projectId) {
      const [pMods]: any = await dbPool.execute(
        `SELECT module_type FROM project_modules WHERE project_id = ?`,
        [projectId]
      );
      if (pMods && pMods.length > 0) {
        const allowedModules: string[] = pMods.map((m: any) => m.module_type);
        if (qType === 'combined') {
          if (!allowedModules.includes('labour') || !allowedModules.includes('materials')) {
            throw new Error(`Quotation type 'combined' is not permitted because the selected project does not have both Labour and Materials enabled (Enabled: ${allowedModules.join(', ')})`);
          }
        } else if (qType === 'discipline') {
          if (!cfg.is_discipline_enabled) {
            throw new Error(`Quotation type 'discipline' is disabled in client module configuration.`);
          }
        } else if (!allowedModules.includes(qType)) {
          throw new Error(`Quotation type '${qType}' is not permitted for the selected project. Project only allows: ${allowedModules.join(', ')}`);
        }
      }
    }
  }

  private static async validateMultiCustomerLink(
    projectId: number | null | undefined,
    customerId: number,
    projectCustomerId?: number | null,
    allocationId?: number | null
  ): Promise<{ project_customer_id?: number | null; allocation_id?: number | null }> {
    if (!projectId) {
      return { project_customer_id: projectCustomerId ?? null, allocation_id: allocationId ?? null };
    }
    const [projRows]: any = await dbPool.execute(
      `SELECT customer_management_type FROM projects WHERE project_id = ?`,
      [projectId]
    );
    if (!projRows.length || projRows[0].customer_management_type !== 'multiple_customers') {
      return { project_customer_id: null, allocation_id: null };
    }

    let resolvedPcId = projectCustomerId ? Number(projectCustomerId) : null;
    let resolvedAllocId = allocationId ? Number(allocationId) : null;

    if (resolvedPcId) {
      const [pcRows]: any = await dbPool.execute(
        `SELECT id, customer_id, allocation_id, status
         FROM project_customers
         WHERE id = ? AND project_id = ? AND is_deleted = 0`,
        [resolvedPcId, projectId]
      );
      if (!pcRows.length) {
        throw Object.assign(new Error('Selected customer agreement does not belong to this project.'), { statusCode: 400 });
      }
      const pc = pcRows[0];
      if (['cancelled', 'transferred'].includes(pc.status)) {
        throw Object.assign(new Error(`Cannot attach quotation to a ${pc.status} customer agreement.`), { statusCode: 400 });
      }
      if (Number(pc.customer_id) !== Number(customerId)) {
        throw Object.assign(new Error('Quotation customer must match the selected customer agreement.'), { statusCode: 400 });
      }
      if (resolvedAllocId && pc.allocation_id && Number(pc.allocation_id) !== resolvedAllocId) {
        throw Object.assign(new Error('Selected allocation does not match the customer agreement.'), { statusCode: 400 });
      }
      resolvedAllocId = resolvedAllocId || (pc.allocation_id ? Number(pc.allocation_id) : null);
      return { project_customer_id: resolvedPcId, allocation_id: resolvedAllocId };
    }

    if (resolvedAllocId) {
      const [allocRows]: any = await dbPool.execute(
        `SELECT id, status FROM project_allocations WHERE id = ? AND project_id = ? AND is_deleted = 0`,
        [resolvedAllocId, projectId]
      );
      if (!allocRows.length) {
        throw Object.assign(new Error('Selected allocation does not exist in this project.'), { statusCode: 400 });
      }
      if (allocRows[0].status === 'cancelled') {
        throw Object.assign(new Error('Cannot create quotation for a cancelled allocation.'), { statusCode: 400 });
      }
      const [activePcRows]: any = await dbPool.execute(
        `SELECT id, customer_id FROM project_customers
         WHERE project_id = ? AND allocation_id = ? AND is_deleted = 0
           AND status IN ('reserved', 'booked', 'agreement_pending', 'active')
         LIMIT 1`,
        [projectId, resolvedAllocId]
      );
      if (activePcRows.length) {
        if (Number(activePcRows[0].customer_id) !== Number(customerId)) {
          throw Object.assign(new Error('Selected allocation is already assigned to a different customer.'), { statusCode: 409 });
        }
        resolvedPcId = Number(activePcRows[0].id);
      }
      return { project_customer_id: resolvedPcId, allocation_id: resolvedAllocId };
    }

    // Neither specified: auto-resolve if customer holds exactly one active agreement in this project
    const [custAgreements]: any = await dbPool.execute(
      `SELECT id, allocation_id FROM project_customers
       WHERE project_id = ? AND customer_id = ? AND is_deleted = 0
         AND status IN ('reserved', 'booked', 'agreement_pending', 'active')`,
      [projectId, customerId]
    );
    if (custAgreements.length === 1) {
      return {
        project_customer_id: Number(custAgreements[0].id),
        allocation_id: custAgreements[0].allocation_id ? Number(custAgreements[0].allocation_id) : null
      };
    }
    if (custAgreements.length > 1) {
      throw Object.assign(
        new Error('Customer has multiple allocations in this project. Please select a specific Allocation / Unit.'),
        { statusCode: 400 }
      );
    }
    const [allocCnt]: any = await dbPool.query(
      `SELECT COUNT(*) AS cnt FROM project_allocations WHERE project_id = ? AND is_deleted = 0`,
      [projectId]
    );
    if (Number(allocCnt[0]?.cnt || 0) > 0) {
      throw Object.assign(
        new Error('Multi-customer projects require selecting an Allocation / Unit for the quotation.'),
        { statusCode: 400 }
      );
    }
    return { allocation_id: null, project_customer_id: null };
  }

  static async getAll(filters: { customer_id?: number; project_id?: number; project_customer_id?: number; allocation_id?: number; status?: string; allowed_project_ids?: number[]; module_type?: string } = {}) {
    return QuotationRepository.getAll(filters);
  }

  static async getById(id: number) {
    const quotation = await QuotationRepository.getById(id);
    if (!quotation) {
      throw new Error(`Quotation with ID ${id} not found`);
    }
    return quotation;
  }

  static async create(data: CreateQuotationDTO, disciplines: QuotationDisciplineDTO[], userId?: number, ipAddress?: string) {
    if (!data.customer_id) throw new Error('Customer ID is required');
    if (!data.quotation_date) throw new Error('Quotation date is required');

    if (data.project_id) {
      const link = await this.validateMultiCustomerLink(
        data.project_id,
        Number(data.customer_id),
        data.project_customer_id,
        data.allocation_id
      );
      data.project_customer_id = link.project_customer_id;
      data.allocation_id = link.allocation_id;
    }

    // Validate quotation type against client module configuration & project's enabled modules
    const qType = (data.quotation_type || 'discipline') as string;
    await this.validateModuleConfiguration(data.project_id, qType);

    // Enforce Discipline-Only Costing rule in quotations (Labour & Materials actuals are managed in Tasks)
    if (qType !== 'combined' && Array.isArray(disciplines)) {
      disciplines.forEach((d: any) => {
        d.labours = [];
        d.materials = [];
        d.contractors = [];
        d.equipment = [];
        d.other_expenses = [];
      });
    }

    // Run unified decimal-safe calculations
    const lineItems: any[] = [];
    (disciplines || []).forEach((d) => {
      let lTotal = 0;
      let mTotal = 0;
      let cTotal = 0;
      let eqTotal = 0;
      let othTotal = 0;

      if (d.labours && d.labours.length > 0) {
        for (const l of d.labours) {
          const amt = Number(l.amount !== undefined ? l.amount : (Number(l.hours || 0) * Number(l.rate || 0)));
          lTotal += amt;
          lineItems.push({ wbs_type: 'labour', hours: l.hours, rate: l.rate, amount: amt });
        }
      }

      if (d.materials && d.materials.length > 0) {
        for (const m of d.materials) {
          const amt = Number(m.amount !== undefined ? m.amount : (Number(m.quantity || 0) * Number(m.rate || 0)));
          mTotal += amt;
          lineItems.push({ wbs_type: 'material', quantity: m.quantity, rate: m.rate, amount: amt });
        }
      }

      if ((d as any).contractors && (d as any).contractors.length > 0) {
        for (const c of (d as any).contractors) {
          const amt = Number(c.amount !== undefined ? c.amount : (Number(c.quantity || 1) * Number(c.rate || 0)));
          cTotal += amt;
          lineItems.push({ wbs_type: 'contractor', quantity: c.quantity || 1, rate: c.rate, amount: amt });
        }
      }

      if ((d as any).equipment && (d as any).equipment.length > 0) {
        for (const eq of (d as any).equipment) {
          const amt = Number(eq.amount !== undefined ? eq.amount : (Number(eq.usage_duration || 1) * Number(eq.rate || 0)));
          eqTotal += amt;
          lineItems.push({ wbs_type: 'equipment', quantity: eq.usage_duration || 1, rate: eq.rate, amount: amt });
        }
      }

      if ((d as any).other_expenses && (d as any).other_expenses.length > 0) {
        for (const oth of (d as any).other_expenses) {
          const amt = Number(oth.amount !== undefined ? oth.amount : (Number(oth.quantity || 1) * Number(oth.rate || 0)));
          othTotal += amt;
          lineItems.push({ wbs_type: 'other_expenses', quantity: oth.quantity || 1, rate: oth.rate, amount: amt });
        }
      }

      if (lTotal === 0 && mTotal === 0 && cTotal === 0 && eqTotal === 0 && othTotal === 0 && (Number(d.amount || 0) > 0 || (Number(d.quantity || 0) > 0 && Number(d.rate || 0) > 0) || d.wbs_type === 'discipline')) {
        const lineAmt = Number(d.amount !== undefined && d.amount !== null ? d.amount : (Number(d.quantity || 1) * Number(d.rate || 0)));
        d.amount = lineAmt;
        d.wbs_type = 'discipline';
        lineItems.push({ wbs_type: 'discipline', quantity: d.quantity || 1, rate: d.rate || 0, amount: lineAmt });
      } else {
        const totalDisciplineAmount = lTotal + mTotal + cTotal + eqTotal + othTotal;
        d.amount = totalDisciplineAmount;
        d.labour_cost = lTotal;
        d.material_cost = mTotal;

        // Preserve rich breakdown in description JSON
        d.description = JSON.stringify({
          labours: d.labours || [],
          materials: d.materials || [],
          contractors: (d as any).contractors || [],
          equipment: (d as any).equipment || [],
          other_expenses: (d as any).other_expenses || []
        });

        const hasLabour = (d.labours && d.labours.length > 0) || ((d as any).contractors && (d as any).contractors.length > 0);
        const hasMaterial = (d.materials && d.materials.length > 0) || ((d as any).equipment && (d as any).equipment.length > 0);
        if (hasLabour && !hasMaterial) d.wbs_type = 'labour';
        else if (!hasLabour && hasMaterial) d.wbs_type = 'material';
        else if (hasLabour && hasMaterial) d.wbs_type = 'both';
        else d.wbs_type = 'both';
      }
    });

    const taxInputs = data.taxes && data.taxes.length > 0
      ? data.taxes
      : (data.tax_percentage ? [{
        tax_id: data.tax_id || 1,
        tax_name: data.tax_type || 'Tax',
        tax_code: null,
        tax_type: data.tax_type || null,
        tax_percentage: Number(data.tax_percentage),
      }] : []);

    const calcResult = CalculationService.calculate({
      lineItems,
      discountAmount: Number(data.discount_amount || 0),
      taxes: taxInputs,
    });

    data.subtotal_amount = calcResult.net_subtotal;
    data.discount_amount = calcResult.discount_amount;
    data.tax_amount = calcResult.total_tax_amount;
    data.total_amount = calcResult.grand_total;
    data.taxes = calcResult.taxes;

    // Validate payment slabs if provided
    if ((data as any).payment_slabs && Array.isArray((data as any).payment_slabs) && (data as any).payment_slabs.length > 0) {
      PaymentTermService.validateAndCalculateSlabs((data as any).payment_slabs, calcResult.grand_total);
    }

    return QuotationRepository.create(data, disciplines, userId, ipAddress);
  }

  static async update(id: number, data: Partial<CreateQuotationDTO>, disciplines?: QuotationDisciplineDTO[], userId?: number, ipAddress?: string) {
    const existing = await QuotationRepository.getById(id);
    if (!existing) throw new Error(`Quotation with ID ${id} not found`);

    if (existing.status === 'approved') {
      throw new Error('Approved quotations cannot be directly edited. Create a revision instead.');
    }

    const checkProjectId = data.project_id !== undefined ? data.project_id : existing.project_id;
    const checkCustomerId = Number(data.customer_id || existing.customer_id);
    if (checkProjectId) {
      const link = await this.validateMultiCustomerLink(
        checkProjectId,
        checkCustomerId,
        data.project_customer_id !== undefined ? data.project_customer_id : existing.project_customer_id,
        data.allocation_id !== undefined ? data.allocation_id : existing.allocation_id
      );
      data.project_customer_id = link.project_customer_id;
      data.allocation_id = link.allocation_id;
    }
    const checkQType = (data.quotation_type || existing.quotation_type || 'discipline') as string;
    await this.validateModuleConfiguration(checkProjectId, checkQType);

    if (checkQType !== 'combined' && Array.isArray(disciplines)) {
      disciplines.forEach((d: any) => {
        d.labours = [];
        d.materials = [];
        d.contractors = [];
        d.equipment = [];
        d.other_expenses = [];
      });
    }

    if (disciplines && disciplines.length > 0) {
      const lineItems: any[] = [];
      disciplines.forEach((d) => {
        let lTotal = 0;
        let mTotal = 0;
        let cTotal = 0;
        let eqTotal = 0;
        let othTotal = 0;

        if (d.labours && d.labours.length > 0) {
          for (const l of d.labours) {
            const amt = Number(l.amount !== undefined ? l.amount : (Number(l.hours || 0) * Number(l.rate || 0)));
            lTotal += amt;
            lineItems.push({ wbs_type: 'labour', hours: l.hours, rate: l.rate, amount: amt });
          }
        }

        if (d.materials && d.materials.length > 0) {
          for (const m of d.materials) {
            const amt = Number(m.amount !== undefined ? m.amount : (Number(m.quantity || 0) * Number(m.rate || 0)));
            mTotal += amt;
            lineItems.push({ wbs_type: 'material', quantity: m.quantity, rate: m.rate, amount: amt });
          }
        }

        if ((d as any).contractors && (d as any).contractors.length > 0) {
          for (const c of (d as any).contractors) {
            const amt = Number(c.amount !== undefined ? c.amount : (Number(c.quantity || 1) * Number(c.rate || 0)));
            cTotal += amt;
            lineItems.push({ wbs_type: 'contractor', quantity: c.quantity || 1, rate: c.rate, amount: amt });
          }
        }

        if ((d as any).equipment && (d as any).equipment.length > 0) {
          for (const eq of (d as any).equipment) {
            const amt = Number(eq.amount !== undefined ? eq.amount : (Number(eq.usage_duration || 1) * Number(eq.rate || 0)));
            eqTotal += amt;
            lineItems.push({ wbs_type: 'equipment', quantity: eq.usage_duration || 1, rate: eq.rate, amount: amt });
          }
        }

        if ((d as any).other_expenses && (d as any).other_expenses.length > 0) {
          for (const oth of (d as any).other_expenses) {
            const amt = Number(oth.amount !== undefined ? oth.amount : (Number(oth.quantity || 1) * Number(oth.rate || 0)));
            othTotal += amt;
            lineItems.push({ wbs_type: 'other_expenses', quantity: oth.quantity || 1, rate: oth.rate, amount: amt });
          }
        }

        if (lTotal === 0 && mTotal === 0 && cTotal === 0 && eqTotal === 0 && othTotal === 0 && (Number(d.amount || 0) > 0 || (Number(d.quantity || 0) > 0 && Number(d.rate || 0) > 0) || d.wbs_type === 'discipline')) {
          const lineAmt = Number(d.amount !== undefined && d.amount !== null ? d.amount : (Number(d.quantity || 1) * Number(d.rate || 0)));
          d.amount = lineAmt;
          d.wbs_type = 'discipline';
          lineItems.push({ wbs_type: 'discipline', quantity: d.quantity || 1, rate: d.rate || 0, amount: lineAmt });
        } else {
          const totalDisciplineAmount = lTotal + mTotal + cTotal + eqTotal + othTotal;
          d.amount = totalDisciplineAmount;
          d.labour_cost = lTotal;
          d.material_cost = mTotal;

          // Preserve rich breakdown in description JSON
          d.description = JSON.stringify({
            labours: d.labours || [],
            materials: d.materials || [],
            contractors: (d as any).contractors || [],
            equipment: (d as any).equipment || [],
            other_expenses: (d as any).other_expenses || []
          });

          const hasLabour = (d.labours && d.labours.length > 0) || ((d as any).contractors && (d as any).contractors.length > 0);
          const hasMaterial = (d.materials && d.materials.length > 0) || ((d as any).equipment && (d as any).equipment.length > 0);
          if (hasLabour && !hasMaterial) d.wbs_type = 'labour';
          else if (!hasLabour && hasMaterial) d.wbs_type = 'material';
          else if (hasLabour && hasMaterial) d.wbs_type = 'both';
          else d.wbs_type = 'both';
        }
      });

      const taxInputs = data.taxes && data.taxes.length > 0
        ? data.taxes
        : (data.tax_percentage !== undefined ? [{
          tax_id: data.tax_id || existing.tax_id || 1,
          tax_name: data.tax_type || existing.tax_type || 'Tax',
          tax_code: null,
          tax_type: data.tax_type || existing.tax_type || null,
          tax_percentage: Number(data.tax_percentage),
        }] : (existing.taxes || []));

      const calcResult = CalculationService.calculate({
        lineItems,
        discountAmount: data.discount_amount !== undefined ? Number(data.discount_amount) : Number(existing.discount_amount || 0),
        taxes: taxInputs,
      });

      data.subtotal_amount = calcResult.net_subtotal;
      data.discount_amount = calcResult.discount_amount;
      data.tax_amount = calcResult.total_tax_amount;
      data.total_amount = calcResult.grand_total;
      data.taxes = calcResult.taxes;
    }

    return QuotationRepository.update(id, data, disciplines, userId, ipAddress);
  }

  static async updateStatus(id: number, status: 'approved' | 'rejected' | 'pending_approval', approvedBy?: number, rejectionReason?: string, ipAddress?: string) {
    const existing = await QuotationRepository.getById(id);
    if (!existing) throw new Error(`Quotation with ID ${id} not found`);

    return QuotationRepository.updateStatus(id, status, approvedBy, rejectionReason, ipAddress);
  }

  static async delete(id: number, userId?: number, ipAddress?: string) {
    const existing = await QuotationRepository.getById(id);
    if (!existing) throw new Error(`Quotation with ID ${id} not found`);

    return QuotationRepository.softDelete(id, userId, ipAddress);
  }

  static async generatePdf(id: number, res: Response, templateId?: number) {
    const quotation = await QuotationRepository.getById(id);
    if (!quotation) throw new Error(`Quotation with ID ${id} not found`);

    if (templateId) {
      const [tplRows]: any = await dbPool.query(`SELECT * FROM quotation_format_templates WHERE id = ?`, [templateId]);
      if (tplRows.length > 0) {
        quotation.format_template_id = tplRows[0].id;
        quotation.format_template_name = tplRows[0].template_name;
        quotation.template_snapshot = tplRows[0];
      }
    }

    return generateQuotationPDF(quotation, res);
  }

  static async createProjectFromQuotation(
    quotationId: number,
    overrides: {
      project_code: string;
      project_name?: string;
      project_address?: string;
      project_type_id?: number | null;
      radius_meters?: number;
    },
    userId?: number,
    ipAddress?: string
  ) {
    return QuotationRepository.createProjectFromQuotation(quotationId, overrides, userId, ipAddress);
  }

  static async getProjectCostingSource(projectId: number) {
    // 1. Fetch project
    const [projRows]: any = await dbPool.query(
      `SELECT project_id, project_name, project_code, customer_id, budget_amount FROM projects WHERE project_id = ?`,
      [projectId]
    );
    if (!projRows || projRows.length === 0) {
      throw new Error(`Project with ID ${projectId} not found`);
    }
    const project = projRows[0];

    // 2. Fetch project WBS allocations
    const [wbsRows]: any = await dbPool.query(
      `SELECT id, project_id, wbs_id, wbs_name, wbs_code, start_date, end_date, total_hours, budget_amount,
              planned_labour_cost, planned_material_cost, planned_other_cost, wbs_type
       FROM project_wbs
       WHERE project_id = ? AND deleted_at IS NULL
       ORDER BY display_order ASC, id ASC`,
      [projectId]
    );

    // 3. For each WBS, fetch tasks and their respective costing details
    const wbsList = [];

    for (const wbs of wbsRows) {
      const [tasks]: any = await dbPool.query(
        `SELECT task_id, task_code, task_name, description, start_date, target_date, budget_amount,
                planned_labour_cost, planned_material_cost, planned_other_cost, status
         FROM tasks
         WHERE project_id = ? AND wbs_id = ? AND is_deleted = 0
         ORDER BY task_id ASC`,
        [projectId, wbs.id]
      );

      const tasksList = [];

      for (const t of tasks) {
        // A. Labour (Direct labour from work logs & active employee assignments)
        const [labourLogs]: any = await dbPool.query(
          `SELECT lwl.work_log_id, lwl.labour_id, l.name as labour_name, l.labour_type,
                  COALESCE(lwl.total_working_hours, 8) as hours,
                  COALESCE(lwl.rate, l.hourly_rate, 0) as rate,
                  COALESCE(lwl.amount, (COALESCE(lwl.total_working_hours, 8) * COALESCE(lwl.rate, l.hourly_rate, 0))) as amount,
                  lwl.work_date as start_date, lwl.work_date as end_date, lwl.work_description
           FROM labour_work_logs lwl
           JOIN labours l ON lwl.labour_id = l.labour_id
           WHERE lwl.task_id = ? AND (lwl.is_deleted = 0 OR lwl.is_deleted IS NULL)
             AND (l.labour_type != 'contractor' AND (l.labour_category != 'contract' OR l.labour_category IS NULL))`,
          [t.task_id]
        );

        const [assignedEmps]: any = await dbPool.query(
          `SELECT ta.task_id, ta.employee_id, e.name as employee_name, e.department,
                  COALESCE(e.hourly_rate, 0) as rate
           FROM task_assignments ta
           JOIN employees e ON ta.employee_id = e.employee_id
           WHERE ta.task_id = ? AND e.status = 'active'`,
          [t.task_id]
        );

        const labourList = [
          ...labourLogs.map((l: any) => ({
            id: l.work_log_id,
            costing_type: 'labour',
            source_record_id: l.work_log_id,
            name: l.labour_name,
            role: l.labour_type || 'Labour Worker',
            labour_type: l.labour_type,
            hours: Number(l.hours || 0),
            rate: Number(l.rate || 0),
            amount: Number(l.amount || 0),
            start_date: l.start_date ? String(l.start_date).substring(0, 10) : (t.start_date ? String(t.start_date).substring(0, 10) : null),
            end_date: l.end_date ? String(l.end_date).substring(0, 10) : (t.target_date ? String(t.target_date).substring(0, 10) : null),
          })),
          ...assignedEmps.map((emp: any) => ({
            id: `emp_${emp.employee_id}`,
            costing_type: 'labour',
            source_record_id: emp.employee_id,
            name: emp.employee_name,
            role: emp.department || 'Staff / Engineer',
            labour_type: 'employee',
            hours: 8,
            rate: Number(emp.rate || 0),
            amount: Number(emp.rate || 0) * 8,
            start_date: t.start_date ? String(t.start_date).substring(0, 10) : null,
            end_date: t.target_date ? String(t.target_date).substring(0, 10) : null,
          }))
        ];

        // B. Contractor (Contractor allocations from labour_work_logs)
        const [contractorLogs]: any = await dbPool.query(
          `SELECT lwl.work_log_id, lwl.labour_id, l.name as contractor_name, l.labour_type,
                  COALESCE(lwl.total_working_hours, 1) as quantity,
                  COALESCE(lwl.rate, l.project_rate, 0) as rate,
                  COALESCE(lwl.amount, (COALESCE(lwl.total_working_hours, 1) * COALESCE(lwl.rate, l.project_rate, 0))) as amount,
                  lwl.work_description, lwl.work_date as start_date, lwl.work_date as end_date
           FROM labour_work_logs lwl
           JOIN labours l ON lwl.labour_id = l.labour_id
           WHERE lwl.task_id = ? AND (lwl.is_deleted = 0 OR lwl.is_deleted IS NULL)
             AND (l.labour_type = 'contractor' OR l.labour_category = 'contract')`,
          [t.task_id]
        );

        const contractorList = contractorLogs.map((c: any) => ({
          id: c.work_log_id,
          costing_type: 'contractor',
          source_record_id: c.work_log_id,
          contractor_name: c.contractor_name,
          work_description: c.work_description || 'Contractor Work Execution',
          quantity: Number(c.quantity || 1),
          rate: Number(c.rate || 0),
          amount: Number(c.amount || 0),
          start_date: c.start_date ? String(c.start_date).substring(0, 10) : (t.start_date ? String(t.start_date).substring(0, 10) : null),
          end_date: c.end_date ? String(c.end_date).substring(0, 10) : (t.target_date ? String(t.target_date).substring(0, 10) : null),
        }));

        // C. Material (task_used_materials)
        const [taskMats]: any = await dbPool.query(
          `SELECT id, material_id, material_name, quantity, unit, rate, amount, used_date, notes
           FROM task_used_materials
           WHERE task_id = ?
           ORDER BY id ASC`,
          [t.task_id]
        );

        const materialList = taskMats.map((m: any) => ({
          id: m.id,
          costing_type: 'material',
          source_record_id: m.id,
          material_id: m.material_id,
          material_name: m.material_name,
          unit: m.unit || 'Nos',
          quantity: Number(m.quantity || 0),
          rate: Number(m.rate || 0),
          amount: Number(m.amount || 0),
          start_date: m.used_date ? String(m.used_date).substring(0, 10) : (t.start_date ? String(t.start_date).substring(0, 10) : null),
          end_date: m.used_date ? String(m.used_date).substring(0, 10) : (t.target_date ? String(t.target_date).substring(0, 10) : null),
          notes: m.notes,
        }));

        // D. Equipment (equipment_usage_logs + equipment_master)
        const [eqLogs]: any = await dbPool.query(
          `SELECT eul.log_id, eul.equipment_id, em.equipment_name, em.equipment_code,
                  GREATEST(1, COALESCE(eul.end_meter_hours - eul.start_meter_hours, 1)) as usage_duration,
                  eul.charged_rate as rate, eul.total_cost as amount, eul.remarks, eul.log_date
           FROM equipment_usage_logs eul
           JOIN equipment_master em ON eul.equipment_id = em.equipment_id
           WHERE eul.task_id = ?
           ORDER BY eul.log_id ASC`,
          [t.task_id]
        );

        const equipmentList = eqLogs.map((eq: any) => ({
          id: eq.log_id,
          costing_type: 'equipment',
          source_record_id: eq.log_id,
          equipment_id: eq.equipment_id,
          equipment_name: eq.equipment_name,
          equipment_code: eq.equipment_code,
          usage_duration: Number(eq.usage_duration || 1),
          quantity: 1,
          rate: Number(eq.rate || 0),
          amount: Number(eq.amount || 0),
          start_date: eq.log_date ? String(eq.log_date).substring(0, 10) : (t.start_date ? String(t.start_date).substring(0, 10) : null),
          end_date: eq.log_date ? String(eq.log_date).substring(0, 10) : (t.target_date ? String(t.target_date).substring(0, 10) : null),
          remarks: eq.remarks,
        }));

        // E. Other Expenses (planned_other_cost on task)
        const otherExpensesList = [];
        const plannedOtherCost = Number(t.planned_other_cost || 0);
        if (plannedOtherCost > 0) {
          otherExpensesList.push({
            id: `task_other_${t.task_id}`,
            costing_type: 'other_expenses',
            source_record_id: t.task_id,
            expense_category: 'Task Other Planned Cost',
            description: t.description || 'Task operational overhead / contingency',
            quantity: 1,
            rate: plannedOtherCost,
            amount: plannedOtherCost,
            start_date: t.start_date ? String(t.start_date).substring(0, 10) : null,
            end_date: t.target_date ? String(t.target_date).substring(0, 10) : null,
          });
        }

        // Dynamically identify available costing types
        const available_costing_types: string[] = [];
        if (labourList.length > 0) available_costing_types.push('labour');
        if (contractorList.length > 0) available_costing_types.push('contractor');
        if (materialList.length > 0) available_costing_types.push('material');
        if (equipmentList.length > 0) available_costing_types.push('equipment');
        if (otherExpensesList.length > 0) available_costing_types.push('other_expenses');

        tasksList.push({
          task_id: t.task_id,
          task_code: t.task_code,
          task_name: t.task_name,
          description: t.description,
          start_date: t.start_date,
          target_date: t.target_date,
          budget_amount: Number(t.budget_amount || 0),
          available_costing_types,
          costing: {
            labour: labourList,
            contractor: contractorList,
            material: materialList,
            equipment: equipmentList,
            other_expenses: otherExpensesList,
          }
        });
      }

      wbsList.push({
        wbs_id: wbs.id,
        wbs_name: wbs.wbs_name,
        wbs_code: wbs.wbs_code,
        start_date: wbs.start_date,
        end_date: wbs.end_date,
        total_hours: Number(wbs.total_hours || 0),
        budget_amount: Number(wbs.budget_amount || 0),
        wbs_type: wbs.wbs_type,
        tasks: tasksList,
      });
    }

    return {
      project_id: project.project_id,
      project_name: project.project_name,
      project_code: project.project_code,
      customer_id: project.customer_id,
      budget_amount: Number(project.budget_amount || 0),
      wbs_list: wbsList,
    };
  }
}
