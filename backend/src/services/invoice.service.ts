import { SettingService } from './setting.service';
import { InvoiceRepository, BillingScheduleRow, MonthlyCompletedWorkRow, InvoiceRow, InvoicePaymentRow } from '../repositories/invoice.repository';
import { ProjectRepository } from '../repositories/project.repository';
import { TaskRepository } from '../repositories/task.repository';
import { dbPool } from '../config/db';
import { NumberSeriesService } from './numberSeries.service';
import { TaxCalculationService } from './taxCalculation.service';
import { ModuleBillingService } from './moduleBilling.service';

export class InvoiceService {
  private repo = new InvoiceRepository();
  private projectRepo = new ProjectRepository();
  private taskRepo = new TaskRepository();

  // ── Billing Schedules ──────────────────────────────────────────────────
  async getSchedulesByProject(projectId?: number): Promise<BillingScheduleRow[]> {
    return this.repo.getSchedulesByProject(projectId);
  }

  async generateBillingSchedules(data: {
    project_id: number;
    quotation_id?: number;
    start_month?: string; // YYYY-MM
    contract_period_months?: number;
    total_amount?: number;
  }): Promise<BillingScheduleRow[]> {
    // Check if schedules already exist
    const existing = await this.repo.getSchedulesByProject(data.project_id);
    if (existing.length > 0) {
      return existing;
    }

    let quotationId = data.quotation_id;
    let totalAmount = data.total_amount;
    let periodMonths = data.contract_period_months || 12;
    let startMonth = data.start_month || new Date().toISOString().slice(0, 7);

    // If quotation info is missing, fetch from project's latest approved quotation
    if (!quotationId || !totalAmount) {
      const details = await this.projectRepo.getProject360Details(data.project_id);
      if (!details?.quotation) {
        throw new Error(
          `Project ${data.project_id} has no approved quotation. ` +
          `Create and approve a quotation before generating billing schedules.`
        );
      }
      quotationId = details.quotation.quotation_id;
      totalAmount = Number(details.quotation.total_amount);
      if (!totalAmount || totalAmount <= 0) {
        throw new Error(`Quotation ${quotationId} has a zero or invalid total amount.`);
      }
    }

    const monthlyAmount = Math.round((totalAmount / periodMonths) * 100) / 100;

    const [yearStr, monthStr] = startMonth.split('-');
    let year = parseInt(yearStr, 10);
    let month = parseInt(monthStr, 10);

    const schedules: Omit<BillingScheduleRow, 'schedule_id' | 'status' | 'created_at'>[] = [];

    for (let i = 0; i < periodMonths; i++) {
      let m = month + i;
      let y = year;
      while (m > 12) {
        m -= 12;
        y += 1;
      }
      const formattedMonth = `${y}-${m.toString().padStart(2, '0')}-01`;

      let amount = monthlyAmount;
      if (i === periodMonths - 1) {
        amount = totalAmount - (monthlyAmount * (periodMonths - 1));
        amount = Math.round(amount * 100) / 100;
      }

      schedules.push({
        project_id: data.project_id,
        quotation_id: quotationId as number,
        billing_month: formattedMonth,
        expected_amount: amount
      });
    }

    await this.repo.createSchedulesBatch(schedules);
    return this.repo.getSchedulesByProject(data.project_id);
  }

  // ── Monthly Completed Work ───────────────────────────────────────────────
  async getCompletedWorkByProject(projectId?: number): Promise<MonthlyCompletedWorkRow[]> {
    return this.repo.getCompletedWorkByProject(projectId);
  }

  async submitCompletedWork(data: {
    schedule_id: number;
    project_id: number;
    completion_percentage: number;
    approved_amount: number;
  }): Promise<number> {
    const schedule = await this.repo.getScheduleById(data.schedule_id);
    if (!schedule) throw new Error("Schedule not found");

    const id = await this.repo.createCompletedWork({
      schedule_id: data.schedule_id,
      project_id: data.project_id,
      completion_percentage: data.completion_percentage,
      approved_amount: data.approved_amount
    });

    await this.repo.updateScheduleStatus(data.schedule_id, 'completed_work_logged');
    return id;
  }

  async updateCompletedWorkStatus(id: number, status: string, approvedBy?: number): Promise<void> {
    await this.repo.updateCompletedWorkStatus(id, status, approvedBy);
  }

  // ── Invoices ─────────────────────────────────────────────────────────────
  async getInvoices(projectId?: number, filters?: { module_type?: string; customer_id?: number; status?: string }): Promise<InvoiceRow[]> {
    if (projectId) {
      try {
        await this.syncCompletedTasksInvoicesForProject(projectId);
      } catch (e) {
        console.error('Error auto-syncing completed tasks invoices for project:', e);
      }
    }
    return this.repo.getInvoices(projectId, filters);
  }

  /**
   * Automatically generate an invoice when a task is completed and has labour assigned/logged.
   * Ensures idempotency: will not create duplicate invoices for the same task.
   * If a draft invoice already exists for the task, syncs its line items and totals.
   */
  async autoGenerateInvoiceForCompletedTask(taskId: number, userId?: number): Promise<InvoiceRow | null> {
    const task = await this.taskRepo.findById(taskId);
    if (!task || task.status !== 'completed') {
      return null;
    }

    const projectId = task.project_id;
    const project = await this.projectRepo.findById(projectId);
    if (!project) return null;

    // Check if an invoice for this task already exists
    const [existing]: any = await dbPool.query(
      `SELECT * FROM invoices WHERE task_id = ? AND status != 'cancelled'`,
      [taskId]
    );

    if (existing.length > 0) {
      const inv = existing[0];
      if (inv.status === 'draft') {
        await this.syncDraftInvoicesForProject(projectId, taskId, userId);
      }
      return await this.repo.getInvoiceById(inv.invoice_id);
    }

    // 1. Fetch timesheets for this task
    const [timesheetRows]: any = await dbPool.query(
      `SELECT ts.*, e.name AS employee_name, COALESCE(ts.rate_snapshot, e.hourly_rate, 0.00) AS rate
       FROM timesheets ts
       LEFT JOIN employees e ON ts.employee_id = e.employee_id
       WHERE ts.task_id = ? AND (ts.is_deleted = 0 OR ts.is_deleted IS NULL)`,
      [taskId]
    );

    // 2. Fetch labour work logs for this task
    const [labourLogRows]: any = await dbPool.query(
      `SELECT lwl.*, l.name AS labour_name, l.labour_type
       FROM labour_work_logs lwl
       LEFT JOIN labours l ON lwl.labour_id = l.labour_id
       WHERE lwl.task_id = ? AND (lwl.is_deleted = 0 OR lwl.is_deleted IS NULL)`,
      [taskId]
    );

    // 3. Fetch assigned employees
    const [assignedEmployees]: any = await dbPool.query(
      `SELECT ta.*, e.name AS employee_name, e.hourly_rate
       FROM task_assignments ta
       JOIN employees e ON ta.employee_id = e.employee_id
       WHERE ta.task_id = ?`,
      [taskId]
    );

    // 4. Fetch assigned labours
    const [assignedLabours]: any = await dbPool.query(
      `SELECT tla.*, l.name AS labour_name, l.labour_type, COALESCE(l.hourly_rate, 0.00) AS hourly_rate
       FROM task_labour_assignments tla
       JOIN labours l ON tla.labour_id = l.labour_id
       WHERE tla.task_id = ?`,
      [taskId]
    );

    const hasLabour = timesheetRows.length > 0 || labourLogRows.length > 0 || assignedEmployees.length > 0 || assignedLabours.length > 0;
    const hasDisciplineBudget = (Number(task.estimated_hours || 0) > 0 || Number(task.budget_amount || 0) > 0 || Number((task as any).planned_labour_cost || 0) > 0);
    if (!hasLabour && !hasDisciplineBudget) {
      return null;
    }

    const items: any[] = [];

    // Add timesheet items
    for (const ts of timesheetRows) {
      const hours = Number(ts.working_hours || 0);
      const rate = Number(ts.rate || 0);
      const amt = Number(ts.cost || (hours * rate));
      const logDate = ts.log_date ? new Date(ts.log_date).toISOString().slice(0, 10) : '';
      items.push({
        discipline_id: ts.wbs_id || task.wbs_id || null,
        description: `Labour: ${ts.employee_name} (Employee) - ${ts.comment || task.task_name}${logDate ? ` [${logDate}]` : ''}`,
        amount: amt,
        cost_amount: amt,
        is_extra_work: 0,
        item_type: 'labour' as const,
        project_wbs_id: ts.wbs_id || task.wbs_id || null,
        task_id: taskId,
        quantity: hours,
        rate: rate,
      });
    }

    // Add contractor labour work log items
    for (const lwl of labourLogRows) {
      const hours = Number(lwl.total_working_hours || 0);
      const rate = Number(lwl.rate || 0);
      const amt = Number(lwl.amount || (hours * rate));
      const workDate = lwl.work_date ? new Date(lwl.work_date).toISOString().slice(0, 10) : '';
      items.push({
        discipline_id: lwl.wbs_id || task.wbs_id || null,
        description: `Labour: ${lwl.labour_name} (${lwl.labour_type === 'direct_labour' ? 'Direct' : 'Contractor'}) - ${lwl.work_description || task.task_name}${workDate ? ` [${workDate}]` : ''}`,
        amount: amt,
        cost_amount: amt,
        is_extra_work: 0,
        item_type: 'labour' as const,
        project_wbs_id: lwl.wbs_id || task.wbs_id || null,
        task_id: taskId,
        quantity: hours,
        rate: rate,
      });
    }

    // If no work logs or timesheets yet, use assigned workers
    if (timesheetRows.length === 0 && labourLogRows.length === 0) {
      for (const ae of assignedEmployees) {
        const hours = Number(task.estimated_hours || 8);
        const rate = Number(ae.hourly_rate || 50);
        items.push({
          discipline_id: task.wbs_id || null,
          description: `Labour: ${ae.employee_name} (Assigned Worker) - ${task.task_name}`,
          amount: hours * rate,
          cost_amount: hours * rate,
          is_extra_work: 0,
          item_type: 'labour' as const,
          project_wbs_id: task.wbs_id || null,
          task_id: taskId,
          quantity: hours,
          rate: rate,
        });
      }
      for (const al of assignedLabours) {
        const hours = Number(task.estimated_hours || 8);
        const rate = Number(al.hourly_rate || 50);
        items.push({
          discipline_id: task.wbs_id || null,
          description: `Labour: ${al.labour_name} (Assigned Labour) - ${task.task_name}`,
          amount: hours * rate,
          cost_amount: hours * rate,
          is_extra_work: 0,
          item_type: 'labour' as const,
          project_wbs_id: task.wbs_id || null,
          task_id: taskId,
          quantity: hours,
          rate: rate,
        });
      }
    }

    // Also include any material consumptions for this task
    const [matRows]: any = await dbPool.query(
      `SELECT sl.ledger_id, sl.material_id, m.material_name, m.unit,
              (sl.qty_out - sl.billed_qty) AS quantity,
              COALESCE(qwm.rate, pm.unit_rate, m.billing_rate, m.rate, 0.00) AS rate,
              sl.rate AS cost_rate
       FROM stock_ledger sl
       JOIN materials m ON sl.material_id = m.material_id
       LEFT JOIN project_wbs pw ON sl.wbs_id = pw.id
       LEFT JOIN quotation_wbs_material qwm ON (pw.quotation_discipline_id = qwm.quotation_discipline_id AND qwm.material_id = sl.material_id)
       LEFT JOIN project_materials pm ON (pm.project_id = sl.project_id AND pm.wbs_id = sl.wbs_id AND pm.material_id = sl.material_id)
       WHERE sl.task_id = ? AND sl.txn_type = 'consumption' AND (sl.qty_out - sl.billed_qty) > 0`,
      [taskId]
    );

    let hasMaterials = false;
    for (const m of matRows) {
      const q = Number(m.quantity || 0);
      const r = Number(m.rate || 0);
      if (q > 0) {
        hasMaterials = true;
        items.push({
          discipline_id: task.wbs_id || null,
          description: `Material: ${m.material_name} (${q} ${m.unit} @ ₹${r.toFixed(2)}) - ${task.task_name}`,
          amount: q * r,
          cost_amount: q * Number(m.cost_rate || 0),
          is_extra_work: 0,
          item_type: 'material' as const,
          project_wbs_id: task.wbs_id || null,
          task_id: taskId,
          consumption_log_id: m.ledger_id,
          quantity: q,
          rate: r,
          cost_rate: Number(m.cost_rate || 0),
        });
      }
    }

    if (items.length === 0 && hasDisciplineBudget) {
      const taskHours = Number(task.estimated_hours || 8);
      const budgetAmt = Number(task.budget_amount || (task as any).planned_labour_cost || (taskHours * 100));
      const hourlyRate = taskHours > 0 ? Number((budgetAmt / taskHours).toFixed(2)) : budgetAmt;
      items.push({
        discipline_id: task.wbs_id || null,
        description: `Discipline Work Execution: ${task.task_name} (${taskHours} hrs)`,
        amount: budgetAmt,
        cost_amount: budgetAmt,
        is_extra_work: 0,
        item_type: 'labour' as const,
        project_wbs_id: task.wbs_id || null,
        task_id: taskId,
        quantity: taskHours,
        rate: hourlyRate,
      });
    }

    if (items.length === 0) return null;

    const invoiceType: 'combined' | 'labour' = hasMaterials ? 'combined' : 'labour';
    const subtotal = items.reduce((s, it) => s + Number(it.amount || 0), 0);

    let taxId: number | null = null;
    let taxType: string | null = null;
    let taxPct = 0;
    let cgstAmt = 0;
    let sgstAmt = 0;
    let igstAmt = 0;
    let taxAmt = 0;

    let quotationId = (project as any).source_quotation_id || (project as any).quotation_id || null;
    if (quotationId) {
      const [qRows]: any = await dbPool.query('SELECT * FROM quotations WHERE quotation_id = ?', [quotationId]);
      if (qRows.length > 0) {
        const q = qRows[0];
        taxId = q.tax_id || null;
        taxType = q.tax_type || null;
        taxPct = Number(q.tax_percentage || 0);
      }
    }

    if (!taxId) {
      const [tRows]: any = await dbPool.query('SELECT * FROM taxes WHERE status = 1 ORDER BY tax_id ASC LIMIT 1');
      if (tRows.length > 0) {
        taxId = tRows[0].tax_id;
        taxType = tRows[0].tax_type;
        taxPct = Number(tRows[0].tax_percentage || 0);
      }
    }

    if (taxId) {
      const [taxRows]: any = await dbPool.query('SELECT * FROM taxes WHERE tax_id = ?', [taxId]);
      if (taxRows.length > 0) {
        const tax = taxRows[0];
        taxPct = Number(tax.tax_percentage || taxPct || 0);
        const isSplit = Boolean(tax.is_split || tax.tax_type === 'CGST_SGST');
        if (isSplit) {
          const half = taxPct / 2;
          cgstAmt = (subtotal * half) / 100;
          sgstAmt = (subtotal * half) / 100;
          taxAmt = cgstAmt + sgstAmt;
        } else if (tax.tax_type === 'IGST') {
          igstAmt = (subtotal * taxPct) / 100;
          taxAmt = igstAmt;
        } else {
          taxAmt = (subtotal * taxPct) / 100;
        }
      }
    }

    const totalAmt = subtotal + taxAmt;

    let scheduleId: number | null = null;
    try {
      const schedules = await this.repo.getSchedulesByProject(projectId);
      if (schedules.length > 0) {
        const openSchedule = schedules.find(s => s.status !== 'invoiced' && s.status !== 'paid') || schedules[0];
        scheduleId = openSchedule.schedule_id;
      } else if (quotationId) {
        const newSchedules = await this.generateBillingSchedules({ project_id: projectId });
        if (newSchedules && newSchedules.length > 0) {
          scheduleId = newSchedules[0].schedule_id;
        }
      }
    } catch (e) {
      // Schedule is optional
    }

    const projectCode = (project.project_code || `PRJ${projectId}`).replace(/[^a-zA-Z0-9_-]/g, '');
    const now = new Date();
    const monthPart = now.toISOString().slice(0, 7).replace(/-/g, '');
    const invoiceNumber = `INV-${projectCode}-${monthPart}-T${taskId}`;

    const dueDate = new Date(now);
    dueDate.setDate(now.getDate() + 30);

    const customerId = project.customer_id;
    if (!customerId) return null;

    const currencyId = project.currency_id || 2;

    const id = await this.repo.createInvoice({
      invoice_number: invoiceNumber,
      customer_id: customerId,
      project_id: projectId,
      task_id: taskId,
      quotation_id: quotationId || 0,
      schedule_id: scheduleId || 0,
      currency_id: currencyId,
      tax_id: taxId,
      tax_type: taxType,
      cgst_amount: cgstAmt,
      sgst_amount: sgstAmt,
      igst_amount: igstAmt,
      invoice_date: now.toISOString().split('T')[0],
      due_date: dueDate.toISOString().split('T')[0],
      subtotal_amount: subtotal,
      tax_amount: taxAmt,
      total_amount: totalAmt,
      status: 'draft',
      invoice_type: invoiceType,
      created_by: userId || null,
      approved_by: null,
    });

    await this.repo.createInvoiceItems(id, items);

    await dbPool.query(
      `INSERT INTO audit_logs (user_id, action, module, description, record_id, created_at)
       VALUES (?, 'AUTO_GENERATE_TASK_INVOICE', 'invoices', ?, ?, NOW())`,
      [
        userId || null,
        `Invoice #${invoiceNumber} automatically generated for completed task #${taskId} ("${task.task_name}"). Subtotal: ${subtotal.toFixed(2)}, Total: ${totalAmt.toFixed(2)}`,
        id
      ]
    ).catch(() => {});

    return await this.repo.getInvoiceById(id);
  }

  /**
   * Scans a project for completed tasks that have assigned labour or work logs,
   * and auto-generates invoices for any that do not have one yet.
   */
  async syncCompletedTasksInvoicesForProject(projectId: number, userId?: number): Promise<void> {
    const [tasks]: any = await dbPool.query(
      `SELECT task_id FROM tasks WHERE project_id = ? AND status = 'completed' AND is_deleted = 0`,
      [projectId]
    );

    for (const t of tasks) {
      const [existing]: any = await dbPool.query(
        `SELECT invoice_id FROM invoices WHERE task_id = ? AND status != 'cancelled'`,
        [t.task_id]
      );
      if (existing.length === 0) {
        await this.autoGenerateInvoiceForCompletedTask(t.task_id, userId);
      }
    }
  }

  async getInvoiceById(id: number): Promise<InvoiceRow | null> {
    return this.repo.getInvoiceById(id);
  }

  async generateInvoice(data: {
    customer_id?: number;
    project_id?: number;
    quotation_id?: number | null;
    schedule_id?: number | null;
    completed_work_id?: number | null;
    survey_id?: number | null;
    currency_id?: number;
    tax_id?: number | null;
    tax_type?: string | null;
    tax_percentage?: number;
    cgst_amount?: number;
    sgst_amount?: number;
    igst_amount?: number;
    tax_amount?: number;
    invoice_date?: string;
    due_date?: string;
    invoice_type?: 'combined' | 'labour' | 'material';
    items: {
      discipline_id?: number | null;
      description: string;
      amount: number;
      is_extra_work: boolean | number;
      item_type?: 'labour' | 'material' | 'equipment' | 'other';
      project_wbs_id?: number | null;
      task_id?: number | null;
      quantity?: number | null;
      rate?: number | null;
    }[];
    created_by: number;
    status?: InvoiceRow['status'];
  }): Promise<number> {
    let schedule = data.schedule_id ? await this.repo.getScheduleById(data.schedule_id) : null;
    const projectId = data.project_id || schedule?.project_id;
    if (!projectId) {
      throw new Error("Project ID is required to generate an invoice");
    }

    // If schedule_id was passed but not found, try to find any pending schedule for this project
    if (data.schedule_id && !schedule) {
      const projectSchedules = await this.repo.getSchedulesByProject(projectId);
      schedule = projectSchedules.find(s => s.status !== 'invoiced' && s.status !== 'paid') || null;
    }

    const project = await this.projectRepo.findById(projectId);
    let quotationId = data.quotation_id || schedule?.quotation_id || (project as any)?.source_quotation_id || null;
    if (!quotationId) {
      try {
        const [qRows]: any = await dbPool.query(
          `SELECT quotation_id FROM quotations WHERE project_id = ? ORDER BY (status = 'approved') DESC, quotation_id DESC LIMIT 1`,
          [projectId]
        );
        if (qRows && qRows.length > 0) {
          quotationId = qRows[0].quotation_id;
        }
      } catch (e) {
        console.error('Failed to lookup fallback quotation:', e);
      }
    }
    const invoiceType = data.invoice_type || 'combined';
    const currencyId = data.currency_id || (project as any)?.currency_id || 1;
    let customerId = data.customer_id;
    if (!customerId) {
      if (project?.customer_id) {
        customerId = project.customer_id;
      } else {
        throw new Error(
          `Project ${projectId} has no associated customer. ` +
          `Set customer_id on the project before generating an invoice.`
        );
      }
    }

    // Generate Invoice Number (e.g. INV-PRJ1-YYYYMM-01) - ensure no undefined
    const projectCode = (project?.project_code || `PRJ${projectId}`).replace(/[^a-zA-Z0-9_-]/g, '');
    const monthPart = (schedule?.billing_month ? String(schedule.billing_month) : (data.invoice_date || new Date().toISOString().slice(0, 10))).replace(/-/g, '').slice(0, 6);
    const invoiceNumber = `INV-${projectCode}-${monthPart}-${Date.now().toString().slice(-4)}`;

    const grossSubtotal = data.items.reduce((sum, item) => sum + Number(item.amount), 0);
    let calcFinancials: any = null;

    if (quotationId) {
      try {
        const [qRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [quotationId]);
        if (qRows.length > 0) {
          const [taxRows]: any = await dbPool.query(
            `SELECT qt.*, t.cgst_percentage, t.sgst_percentage, t.is_split, t.country_id
             FROM quotation_taxes qt
             LEFT JOIN taxes t ON qt.tax_id = t.tax_id
             WHERE qt.quotation_id = ?`,
            [quotationId]
          );
          calcFinancials = InvoiceService.resolveQuotationFinancials({
            quotation: qRows[0],
            qTaxes: taxRows,
            customer: project,
            eligibleGrossAmount: grossSubtotal,
          });
        }
      } catch (_e) {}
    }

    const grossAmt = calcFinancials ? calcFinancials.gross_amount : grossSubtotal;
    const discAmt = calcFinancials ? calcFinancials.discount_amount : 0;
    const discPct = calcFinancials ? calcFinancials.discount_percentage : 0;
    const taxableSubtotal = calcFinancials ? calcFinancials.taxable_amount : grossSubtotal;
    const taxAmt = calcFinancials ? calcFinancials.tax_amount : (data.tax_amount !== undefined ? Number(data.tax_amount) : (data.tax_percentage ? (taxableSubtotal * data.tax_percentage) / 100 : 0));
    const totalAmt = calcFinancials ? calcFinancials.grand_total : (taxableSubtotal + taxAmt);
    const cgstAmt = calcFinancials ? calcFinancials.cgst_amount : (data.cgst_amount || 0);
    const sgstAmt = calcFinancials ? calcFinancials.sgst_amount : (data.sgst_amount || 0);
    const igstAmt = calcFinancials ? calcFinancials.igst_amount : (data.igst_amount || 0);

    const now = new Date();
    const defaultDueDate = new Date(now);
    defaultDueDate.setDate(now.getDate() + 30); // 30 days due

    const initialStatus = data.status || 'pending_approval';

    const id = await this.repo.createInvoice({
      invoice_number: invoiceNumber,
      customer_id: customerId,
      project_id: projectId,
      quotation_id: quotationId,
      schedule_id: schedule ? schedule.schedule_id : null,
      survey_id: data.survey_id || null,
      currency_id: currencyId,
      tax_id: calcFinancials?.tax_id || data.tax_id || null,
      tax_type: calcFinancials?.tax_type || data.tax_type || null,
      tax_name: calcFinancials?.tax_name || null,
      tax_rate: calcFinancials?.tax_rate || data.tax_percentage || 0,
      foreign_tax_amount: calcFinancials?.foreign_tax_amount || 0,
      cgst_amount: cgstAmt,
      sgst_amount: sgstAmt,
      igst_amount: igstAmt,
      invoice_date: data.invoice_date || now.toISOString().split('T')[0],
      due_date: data.due_date || defaultDueDate.toISOString().split('T')[0],
      gross_amount: grossAmt,
      discount_amount: discAmt,
      discount_percentage: discPct,
      taxable_amount: taxableSubtotal,
      subtotal_amount: taxableSubtotal,
      tax_amount: taxAmt,
      total_amount: totalAmt,
      tax_snapshot: calcFinancials?.tax_snapshot ? JSON.stringify(calcFinancials.tax_snapshot) : null,
      status: initialStatus,
      created_by: data.created_by,
      approved_by: initialStatus === 'approved' ? data.created_by : null
    });

    if (data.items && data.items.length > 0) {
      await this.repo.createInvoiceItems(id, data.items.map(item => ({
        invoice_id: id,
        discipline_id: item.discipline_id,
        description: item.description,
        amount: item.amount,
        is_extra_work: item.is_extra_work,
        item_type: item.item_type || (item.description.startsWith('Labour:') ? 'labour' : (item.description.startsWith('Equipment:') ? 'equipment' : (item.description.startsWith('Material:') ? 'material' : 'other'))),
        project_wbs_id: item.project_wbs_id || null,
        task_id: item.task_id || null,
        quantity: item.quantity !== undefined ? item.quantity : null,
        rate: item.rate !== undefined ? item.rate : null,
      })));
    }

    // If combined invoice, schedule is fully invoiced.
    // If separate, check if both labour and material now exist
    if (schedule) {
      if (invoiceType === 'combined') {
        await this.repo.updateScheduleStatus(schedule.schedule_id, 'invoiced');
      } else {
        const otherType = invoiceType === 'labour' ? 'material' : 'labour';
        const existingOther = await this.repo.findInvoiceByScheduleAndType(projectId, schedule.schedule_id, otherType);
        if (existingOther) {
          await this.repo.updateScheduleStatus(schedule.schedule_id, 'invoiced');
        }
      }
    }

    return id;
  }

  /**
   * Automate Invoice Updates When Task Details Change.
   * Recalculates line items and totals for draft invoices of this project.
   * Preserves approved, sent, or paid invoices completely untouched.
   */
  async syncDraftInvoicesForProject(projectId: number, taskId?: number, userId?: number): Promise<void> {
    try {
      const draftInvoices = await this.repo.findDraftInvoicesByProject(projectId);
      if (draftInvoices.length === 0) return;

      const costs = await this.getProjectCosts(projectId);

      for (const draft of draftInvoices) {
        // Build fresh items based on invoice type
        let newItems: any[] = [];
        const type = draft.invoice_type || 'combined';

        if (type === 'labour' || type === 'combined') {
          for (const l of costs.labour_items) {
            newItems.push({
              discipline_id: l.wbs_id || null,
              description: `Labour: ${l.labour_name} (${l.labour_type === 'direct_labour' ? 'Direct' : 'Contractor'}) - ${l.work_description || l.task_name} [${l.work_date}]`,
              amount: Number(l.amount || 0),
              is_extra_work: 0,
              item_type: 'labour',
              project_wbs_id: l.wbs_id || null,
              task_id: l.task_id || null,
              quantity: Number(l.total_working_hours || 0),
              rate: Number(l.rate || 0),
            });
          }
        }

        if (type === 'material' || type === 'combined') {
          for (const m of costs.material_items) {
            newItems.push({
              discipline_id: m.discipline_id || m.wbs_id || null,
              description: `Material: ${m.material_name} (${Number(m.quantity)} ${m.unit} @ ₹${Number(m.rate).toFixed(2)}) - ${m.task_name}`,
              amount: Number(m.amount || 0),
              cost_amount: Number(m.cost_amount || 0),
              is_extra_work: 0,
              item_type: 'material',
              project_wbs_id: m.project_wbs_id || m.wbs_id || null,
              task_id: m.task_id || null,
              quotation_wbs_material_id: m.quotation_wbs_material_id || null,
              project_material_id: m.project_material_id || null,
              consumption_log_id: m.consumption_log_id || null,
              quantity: Number(m.quantity || 0),
              rate: Number(m.rate || 0), // Quotation billing rate
              cost_rate: Number(m.cost_rate || 0), // Procurement cost rate snapshot
            });
          }
        }

        // If no cost items, retain existing milestone item
        if (newItems.length === 0) continue;

        // Recalculate subtotal & taxes
        const subtotal = newItems.reduce((s, it) => s + Number(it.amount), 0);
        let taxAmt = 0;
        let cgstAmt = 0;
        let sgstAmt = 0;
        let igstAmt = 0;

        if (draft.tax_id) {
          const [taxRows]: any = await dbPool.query('SELECT * FROM taxes WHERE tax_id = ?', [draft.tax_id]);
          const tax = taxRows[0];
          if (tax) {
            const taxPct = Number(tax.tax_percentage || 0);
            const isSplit = Boolean(tax.is_split || tax.tax_type === 'CGST_SGST');
            if (isSplit) {
              const half = taxPct / 2;
              cgstAmt = (subtotal * half) / 100;
              sgstAmt = (subtotal * half) / 100;
              taxAmt = cgstAmt + sgstAmt;
            } else if (tax.tax_type === 'IGST') {
              igstAmt = (subtotal * taxPct) / 100;
              taxAmt = igstAmt;
            } else {
              taxAmt = (subtotal * taxPct) / 100;
            }
          }
        }

        const totalAmt = subtotal + taxAmt;

        // Atomically replace line items & update invoice amounts
        await this.repo.deleteInvoiceItems(draft.invoice_id);
        await this.repo.createInvoiceItems(draft.invoice_id, newItems);
        await this.repo.updateInvoiceAmounts(draft.invoice_id, {
          subtotal_amount: subtotal,
          tax_amount: taxAmt,
          cgst_amount: cgstAmt,
          sgst_amount: sgstAmt,
          igst_amount: igstAmt,
          total_amount: totalAmt,
        });

        // Audit log trail
        await dbPool.query(
          `INSERT INTO audit_logs (user_id, action, module, description, record_id, created_at)
           VALUES (?, 'AUTO_SYNC', 'invoices', ?, ?, NOW())`,
          [
            userId || null,
            `Draft invoice #${draft.invoice_number} auto-updated: subtotal ₹${subtotal.toFixed(2)}, total ₹${totalAmt.toFixed(2)}${taskId ? ` (Task #${taskId} modified)` : ''}`,
            draft.invoice_id
          ]
        ).catch(() => { });
      }
    } catch (err: any) {
      console.error('Error during syncDraftInvoicesForProject:', err);
    }
  }

  /**
   * Approves a draft invoice.
   * - Marks status 'approved' and records approved_by.
   * - Locks consumed stock: increments billed_qty on linked stock_ledger consumption logs.
   * - Enforces immutability: approved invoices can never be edited directly.
   */
  async approveInvoice(id: number, userId: number): Promise<void> {
    const invoice = await this.repo.getInvoiceById(id);
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status === 'approved' || invoice.status === 'paid') {
      return; // Idempotent
    }
    if (invoice.status === 'cancelled') {
      throw new Error('Cancelled invoices cannot be approved');
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      await conn.query(`UPDATE invoices SET status = 'approved', approved_by = ? WHERE invoice_id = ?`, [userId, id]);

      // Lock consumed stock as billed in stock_ledger
      const sources = await this.repo.getInvoiceSources(id);
      for (const s of sources) {
        if (s.consumption_log_id && Number(s.billed_qty) > 0) {
          await conn.query(
            `UPDATE stock_ledger SET billed_qty = billed_qty + ? WHERE ledger_id = ?`,
            [Number(s.billed_qty), s.consumption_log_id]
          );
        }
      }

      await conn.commit();

      // If attached to a schedule, ensure completed work is also approved
      if (invoice.schedule_id) {
        await this.repo.approveCompletedWorkByScheduleId(invoice.schedule_id, userId);
      }

      await dbPool.query(
        `INSERT INTO audit_logs (user_id, action, module, description, record_id, created_at)
         VALUES (?, 'APPROVE', 'invoices', ?, ?, NOW())`,
        [userId, `Invoice #${invoice.invoice_number} approved and marked immutable. Consumed materials locked as billed.`, id]
      ).catch(() => {});
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  /**
   * Regenerates a draft invoice from latest project sources.
   * Throws 403 / error if invoice is approved or paid (immutable).
   */
  async regenerateDraftInvoice(id: number, userId?: number): Promise<InvoiceRow> {
    const invoice = await this.repo.getInvoiceById(id);
    if (!invoice) throw new Error('Invoice not found');
    if (invoice.status !== 'draft') {
      throw new Error(`Approved or paid invoices are immutable (current status: '${invoice.status}'). Corrections must be processed via credit note or revision.`);
    }

    await this.syncDraftInvoicesForProject(invoice.project_id, undefined, userId);

    const updated = await this.repo.getInvoiceById(id);
    if (!updated) throw new Error('Failed to retrieve regenerated invoice');
    return updated;
  }

  /**
   * Issues a Credit Note against an approved/paid invoice.
   * Creates a credit note invoice (is_credit_note = 1) with negative amounts.
   * Releases stock_ledger.billed_qty on credited consumption logs.
   */
  async createCreditNote(invoiceId: number, data: { reason: string; items?: any[] }, userId: number) {
    if (!data.reason || data.reason.trim().length < 5) {
      throw new Error('A mandatory credit note reason (min 5 characters) is required');
    }

    const original = await this.repo.getInvoiceById(invoiceId);
    if (!original) throw new Error('Original invoice not found');
    if (original.status === 'draft') {
      throw new Error('Cannot issue credit note against draft invoice. Edit or regenerate the draft instead.');
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const cnNumber = `CN-${original.invoice_number}-${Date.now().toString().slice(-4)}`;
      const now = new Date().toISOString().split('T')[0];

      // Credit amounts (negative)
      const subtotal = -Math.abs(Number(original.subtotal_amount || 0));
      const taxAmt = -Math.abs(Number(original.tax_amount || 0));
      const cgst = -Math.abs(Number(original.cgst_amount || 0));
      const sgst = -Math.abs(Number(original.sgst_amount || 0));
      const igst = -Math.abs(Number(original.igst_amount || 0));
      const total = -Math.abs(Number(original.total_amount || 0));

      const [res]: any = await conn.query(
        `INSERT INTO invoices (
           invoice_number, customer_id, project_id, original_invoice_id, quotation_id,
           schedule_id, currency_id, tax_id, tax_type, invoice_date, due_date,
           subtotal_amount, tax_amount, cgst_amount, sgst_amount, igst_amount, total_amount,
           invoice_type, is_credit_note, credit_note_reason, status, created_by, approved_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'credit_note', 1, ?, 'approved', ?, ?)`,
        [
          cnNumber,
          original.customer_id,
          original.project_id,
          original.invoice_id,
          original.quotation_id,
          original.schedule_id,
          original.currency_id,
          original.tax_id,
          original.tax_type,
          now,
          now,
          subtotal,
          taxAmt,
          cgst,
          sgst,
          igst,
          total,
          data.reason,
          userId,
          userId,
        ]
      );

      const cnId = res.insertId;

      // Release billed quantities in stock_ledger for credited material sources
      const origSources = await this.repo.getInvoiceSources(original.invoice_id);
      for (const s of origSources) {
        if (s.consumption_log_id && Number(s.billed_qty) > 0) {
          await conn.query(
            `UPDATE stock_ledger 
             SET billed_qty = GREATEST(0.00, billed_qty - ?) 
             WHERE ledger_id = ?`,
            [Number(s.billed_qty), s.consumption_log_id]
          );
        }
      }

      await conn.commit();

      await dbPool.query(
        `INSERT INTO audit_logs (user_id, action, module, description, record_id, created_at)
         VALUES (?, 'CREATE_CREDIT_NOTE', 'invoices', ?, ?, NOW())`,
        [userId, `Credit Note #${cnNumber} issued for invoice #${original.invoice_number} (Amount: ₹${total}). Reason: ${data.reason}`, cnId]
      ).catch(() => {});

      return { credit_note_id: cnId, invoice_number: cnNumber, total_amount: total };
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  /**
   * Revises an approved invoice (Revision Flow).
   * Releases previous billed quantities, supersedes the old invoice,
   * and generates a new draft revision with revision_number = original.revision_number + 1.
   */
  async createRevision(invoiceId: number, data: { reason: string }, userId: number) {
    if (!data.reason || data.reason.trim().length < 5) {
      throw new Error('A mandatory revision reason (min 5 characters) is required');
    }

    const original = await this.repo.getInvoiceById(invoiceId);
    if (!original) throw new Error('Original invoice not found');
    if (original.status === 'draft') {
      throw new Error('Draft invoices can be regenerated directly. Revision is for approved invoices.');
    }
    if (original.status === 'paid') {
      throw new Error('Paid invoices cannot be revised directly; use the credit-note flow instead.');
    }

    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // 1. Release billed quantities in stock_ledger from original invoice
      const origSources = await this.repo.getInvoiceSources(original.invoice_id);
      for (const s of origSources) {
        if (s.consumption_log_id && Number(s.billed_qty) > 0) {
          await conn.query(
            `UPDATE stock_ledger 
             SET billed_qty = GREATEST(0.00, billed_qty - ?) 
             WHERE ledger_id = ?`,
            [Number(s.billed_qty), s.consumption_log_id]
          );
        }
      }

      // 2. Mark original invoice as cancelled / superseded
      await conn.query(
        `UPDATE invoices 
         SET status = 'cancelled', credit_note_reason = ? 
         WHERE invoice_id = ?`,
        [`Superseded by revision R${Number(original.revision_number || 0) + 1}. Reason: ${data.reason}`, original.invoice_id]
      );

      // 3. Create revised draft invoice
      const newRevNum = Number(original.revision_number || 0) + 1;
      const revNumber = `${original.invoice_number.replace(/-R\d+$/, '')}-R${newRevNum}`;
      const now = new Date().toISOString().split('T')[0];

      const [res]: any = await conn.query(
        `INSERT INTO invoices (
           invoice_number, customer_id, project_id, original_invoice_id, quotation_id,
           schedule_id, currency_id, tax_id, tax_type, invoice_date, due_date,
           subtotal_amount, tax_amount, cgst_amount, sgst_amount, igst_amount, total_amount,
           invoice_type, revision_number, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, 0.00, 0.00, 0.00, 0.00, 0.00, ?, ?, 'draft', ?)`,
        [
          revNumber,
          original.customer_id,
          original.project_id,
          original.invoice_id,
          original.quotation_id,
          original.schedule_id,
          original.currency_id,
          original.tax_id,
          original.tax_type,
          now,
          original.due_date,
          original.invoice_type || 'combined',
          newRevNum,
          userId,
        ]
      );

      const revId = res.insertId;

      await conn.commit();

      // 4. Auto-populate lines from unbilled sources for new revision
      await this.syncDraftInvoicesForProject(original.project_id, undefined, userId);

      await dbPool.query(
        `INSERT INTO audit_logs (user_id, action, module, description, record_id, created_at)
         VALUES (?, 'REVISE_INVOICE', 'invoices', ?, ?, NOW())`,
        [userId, `Invoice #${original.invoice_number} revised as #${revNumber}. Reason: ${data.reason}`, revId]
      ).catch(() => {});

      return { revised_invoice_id: revId, invoice_number: revNumber };
    } catch (e) {
      await conn.rollback();
      throw e;
    } finally {
      conn.release();
    }
  }

  async getInvoiceSources(invoiceId: number) {
    return this.repo.getInvoiceSources(invoiceId);
  }

  // ── Invoice Payments ───────────────────────────────────────────────────────
  async getPaymentsByInvoice(invoiceId: number): Promise<InvoicePaymentRow[]> {
    return this.repo.getPaymentsByInvoice(invoiceId);
  }

  async addPayment(data: {
    invoice_id: number;
    payment_date: string;
    amount: number;
    payment_method?: string;
    reference_number?: string;
  }): Promise<number> {
    const invoice = await this.repo.getInvoiceById(data.invoice_id);
    if (!invoice) throw new Error("Invoice not found");
    if (invoice.status === 'paid') throw new Error("Invoice is already fully paid");
    if (invoice.status === 'cancelled') throw new Error("Cannot pay a cancelled invoice");
    if (invoice.status === 'draft' || invoice.status === 'pending_approval') {
      throw new Error("Cannot pay an unapproved invoice");
    }

    const paymentAmount = Number(data.amount);
    if (isNaN(paymentAmount) || paymentAmount <= 0) {
      throw new Error("Payment amount must be greater than zero");
    }

    const alreadyPaid = Number(invoice.paid_amount || 0);
    const outstanding = Math.round((Number(invoice.total_amount) - alreadyPaid) * 100) / 100;
    if (paymentAmount > outstanding + 0.01) {
      throw new Error(`Payment amount cannot exceed outstanding balance of ${outstanding.toFixed(2)}`);
    }

    const paymentId = await this.repo.addPayment({
      invoice_id: data.invoice_id,
      payment_date: data.payment_date,
      amount: paymentAmount,
      payment_method: data.payment_method || null,
      reference_number: data.reference_number || null,
      status: 'completed'
    });

    const existingPayments = await this.repo.getPaymentsByInvoice(data.invoice_id);
    const totalPaid = existingPayments.reduce((sum, p) => sum + (p.status === 'completed' ? Number(p.amount) : 0), 0);

    if (totalPaid >= Number(invoice.total_amount) - 0.01) {
      await this.repo.updateInvoiceStatus(data.invoice_id, 'paid');
      if (invoice.schedule_id) {
        await this.repo.updateScheduleStatus(invoice.schedule_id, 'paid');
      }
    } else if (totalPaid > 0) {
      await this.repo.updateInvoiceStatus(data.invoice_id, 'partially_paid');
    }

    return paymentId;
  }

  async cancelInvoice(invoiceId: number, reason: string, userId: number): Promise<void> {
    const inv = await this.repo.getInvoiceById(invoiceId);
    if (!inv) throw new Error("Invoice not found");
    if (inv.status === 'cancelled') throw new Error("Invoice is already cancelled");
    
    // Check if there are receipts allocated
    const payments = await this.repo.getPaymentsByInvoice(invoiceId);
    if (payments && payments.length > 0) {
      const totalPaid = payments.reduce((sum: number, p: any) => sum + Number(p.amount || 0), 0);
      if (totalPaid > 0) {
        throw new Error(`Cannot cancel invoice with recorded payments (${totalPaid}). Reverse payments first.`);
      }
    }

    const { dbPool } = await import('../config/db');
    await dbPool.query(
      `UPDATE invoices 
       SET status = 'cancelled', cancellation_reason = ?, credit_note_reason = ? 
       WHERE invoice_id = ?`,
      [reason, reason, invoiceId]
    );

    // If linked to slab, reset slab status
    if (inv.slab_id) {
      await dbPool.query(
        `UPDATE payment_slabs SET status = 'pending' WHERE id = ?`,
        [inv.slab_id]
      );
    }
  }

  // ── Project Costs for Invoicing ────────────────────────────────────────────
  async getProjectCosts(projectId: number) {
    const costs = await this.repo.getProjectCosts(projectId);
    const category = await SettingService.getWorkCategory();
    if (category === 'material' || category === 'materials_only') {
      costs.labour_items = [];
      costs.total_labour_amount = 0;
      costs.total_cost = Number(costs.total_material_amount || 0);
    } else if (category === 'labour' || category === 'labour_only') {
      costs.material_items = [];
      costs.total_material_amount = 0;
      costs.total_cost = Number(costs.total_labour_amount || 0);
    } else if (category === 'discipline' || category === 'discipline_only') {
      costs.labour_items = [];
      costs.material_items = [];
      costs.total_labour_amount = 0;
      costs.total_material_amount = 0;
      costs.total_cost = Number(costs.total_discipline_amount || 0);
    }
    return costs;
  }

  /**
   * Resolves quotation financial configuration and calculates exact discount and taxes
   * for any eligible gross amount. Single source of truth.
   */
  static resolveQuotationFinancials(params: {
    quotation: any;
    qTaxes: any[];
    customer: any;
    eligibleGrossAmount: number;
  }) {
    const { quotation, qTaxes, customer, eligibleGrossAmount } = params;
    const quotationSubtotal = Number(quotation?.subtotal_amount || eligibleGrossAmount || 0);
    const quotationDiscountAmount = Number(quotation?.discount_amount || 0);
    const quotationDiscountType = quotation?.discount_type || (quotationDiscountAmount > 0 ? (Number(quotation?.discount_percentage) > 0 ? 'percentage' : 'fixed') : 'none');
    const quotationDiscountPct = Number(quotation?.discount_percentage || 0);

    // 1. Discount Calculation
    let allocatedDiscount = 0;
    let allocatedDiscountPct = 0;

    if (quotationDiscountAmount > 0 || quotationDiscountPct > 0) {
      if (quotationDiscountType === 'percentage' && quotationDiscountPct > 0) {
        allocatedDiscount = Math.round(((eligibleGrossAmount * quotationDiscountPct) / 100) * 100) / 100;
        allocatedDiscountPct = quotationDiscountPct;
      } else if (quotationSubtotal > 0 && quotationDiscountAmount > 0) {
        allocatedDiscount = Math.round((quotationDiscountAmount * (eligibleGrossAmount / quotationSubtotal)) * 100) / 100;
        allocatedDiscountPct = eligibleGrossAmount > 0 ? Number(((allocatedDiscount / eligibleGrossAmount) * 100).toFixed(2)) : 0;
      }
    }

    allocatedDiscount = Math.min(eligibleGrossAmount, Math.max(0, allocatedDiscount));
    const taxableAmount = Math.max(0, Math.round((eligibleGrossAmount - allocatedDiscount) * 100) / 100);

    // 2. Tax Calculation
    let totalTax = 0;
    let cgstAmount = 0;
    let sgstAmount = 0;
    let igstAmount = 0;
    let foreignTaxAmount = 0;
    let primaryTaxId: number | null = null;
    let primaryTaxType: string | null = null;
    let primaryTaxName: string | null = null;
    let primaryTaxRate = 0;

    const taxBreakdown: any[] = [];
    const isIndia = !customer?.country_id || customer.country_id === 1 || customer.country_code === 'IN';

    if (qTaxes && qTaxes.length > 0 && taxableAmount > 0) {
      for (const t of qTaxes) {
        const taxRate = Number(t.tax_percentage || 0);
        if (taxRate <= 0) continue;

        if (!primaryTaxId) {
          primaryTaxId = t.tax_id || null;
          primaryTaxType = t.tax_type || null;
          primaryTaxName = t.tax_name || null;
          primaryTaxRate = taxRate;
        }

        const tNameUpper = (t.tax_name || '').toUpperCase();
        const cgstPct = Number(t.cgst_percentage !== undefined ? t.cgst_percentage : (tNameUpper.includes('CGST') && !tNameUpper.includes('SGST') ? taxRate : 0));
        const sgstPct = Number(t.sgst_percentage !== undefined ? t.sgst_percentage : (tNameUpper.includes('SGST') && !tNameUpper.includes('CGST') ? taxRate : 0));

        if (isIndia) {
          let lineCgst = 0;
          let lineSgst = 0;
          let lineIgst = 0;

          if (t.tax_type === 'IGST' || tNameUpper.includes('IGST')) {
            lineIgst = Math.round(((taxableAmount * taxRate) / 100) * 100) / 100;
            igstAmount += lineIgst;
          } else if (cgstPct > 0 && sgstPct === 0) {
            lineCgst = Math.round(((taxableAmount * cgstPct) / 100) * 100) / 100;
            cgstAmount += lineCgst;
          } else if (sgstPct > 0 && cgstPct === 0) {
            lineSgst = Math.round(((taxableAmount * sgstPct) / 100) * 100) / 100;
            sgstAmount += lineSgst;
          } else if (cgstPct > 0 && sgstPct > 0) {
            lineCgst = Math.round(((taxableAmount * cgstPct) / 100) * 100) / 100;
            lineSgst = Math.round(((taxableAmount * sgstPct) / 100) * 100) / 100;
            cgstAmount += lineCgst;
            sgstAmount += lineSgst;
          } else if (t.is_split || t.tax_type === 'CGST_SGST') {
            const halfRate = taxRate / 2;
            lineCgst = Math.round(((taxableAmount * halfRate) / 100) * 100) / 100;
            lineSgst = Math.round(((taxableAmount * halfRate) / 100) * 100) / 100;
            cgstAmount += lineCgst;
            sgstAmount += lineSgst;
          } else {
            lineCgst = Math.round(((taxableAmount * (taxRate / 2)) / 100) * 100) / 100;
            lineSgst = Math.round(((taxableAmount * (taxRate / 2)) / 100) * 100) / 100;
            cgstAmount += lineCgst;
            sgstAmount += lineSgst;
          }

          const lineTotal = lineCgst + lineSgst + lineIgst;
          totalTax += lineTotal;
          taxBreakdown.push({
            tax_id: t.tax_id,
            tax_name: t.tax_name,
            tax_rate: taxRate,
            cgst: lineCgst,
            sgst: lineSgst,
            igst: lineIgst,
            tax_amount: lineTotal,
          });
        } else {
          // Foreign customer: no Indian GST components
          const foreignLineTax = Math.round(((taxableAmount * taxRate) / 100) * 100) / 100;
          foreignTaxAmount += foreignLineTax;
          totalTax += foreignLineTax;
          taxBreakdown.push({
            tax_id: t.tax_id,
            tax_name: t.tax_name || 'VAT / Sales Tax',
            tax_rate: taxRate,
            foreign_tax_amount: foreignLineTax,
            tax_amount: foreignLineTax,
          });
        }
      }
    }

    totalTax = Math.round(totalTax * 100) / 100;
    const grandTotal = Math.round((taxableAmount + totalTax) * 100) / 100;

    return {
      gross_amount: eligibleGrossAmount,
      discount_amount: allocatedDiscount,
      discount_percentage: allocatedDiscountPct,
      discount_type: quotationDiscountType,
      taxable_amount: taxableAmount,
      tax_amount: totalTax,
      cgst_amount: cgstAmount,
      sgst_amount: sgstAmount,
      igst_amount: igstAmount,
      foreign_tax_amount: foreignTaxAmount,
      grand_total: grandTotal,
      tax_id: primaryTaxId,
      tax_type: primaryTaxType,
      tax_name: primaryTaxName,
      tax_rate: primaryTaxRate,
      tax_snapshot: {
        is_india: isIndia,
        quotation_id: quotation?.quotation_id || null,
        quotation_code: quotation?.quotation_code || null,
        eligible_gross: eligibleGrossAmount,
        allocated_discount: allocatedDiscount,
        discount_percentage: allocatedDiscountPct,
        taxable_amount: taxableAmount,
        total_tax: totalTax,
        grand_total: grandTotal,
        taxes: taxBreakdown,
      },
    };
  }

  // ── Advanced Invoices Generation (Single, Multiple, Monthly, Yearly, Slab, Module) ──
  async generateAdvancedInvoices(params: {
    type: 'single' | 'multiple' | 'monthly' | 'yearly' | 'slab' | 'module' | 'one_time' | 'milestone';
    project_id: number;
    slab_ids?: number[];
    module_type?: 'all' | 'labour' | 'materials' | 'discipline';
    billing_period?: string;
    billing_year?: number;
    period_start_date?: string;
    period_end_date?: string;
    due_date?: string;
    items?: any[];
    user_id?: number;
    event_key?: string;
  }): Promise<any[]> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // Fetch project with lock
      const [projRows]: any = await conn.query(
        `SELECT p.*, c.customer_name, c.customer_id, c.country_id, cntry.country_code, cur.currency_id, cur.currency_code
         FROM projects p
         JOIN customers c ON p.customer_id = c.customer_id
         LEFT JOIN countries cntry ON c.country_id = cntry.country_id
         LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
         WHERE p.project_id = ? FOR UPDATE`,
        [params.project_id]
      );
      if (projRows.length === 0) throw new Error(`Project ${params.project_id} not found`);
      const project = projRows[0];

      // Fetch linked quotation as single source of truth
      const qId = project.source_quotation_id || project.quotation_id;
      let quotation: any = null;
      let qTaxes: any[] = [];

      if (qId) {
        const [qRows]: any = await conn.query(
          `SELECT q.*, c.country_id, cntry.country_code
           FROM quotations q
           JOIN customers c ON q.customer_id = c.customer_id
           LEFT JOIN countries cntry ON c.country_id = cntry.country_id
           WHERE q.quotation_id = ? FOR UPDATE`,
          [qId]
        );
        if (qRows.length > 0) {
          quotation = qRows[0];
          const [taxRows]: any = await conn.query(
            `SELECT qt.*, t.cgst_percentage, t.sgst_percentage, t.is_split, t.country_id
             FROM quotation_taxes qt
             LEFT JOIN taxes t ON qt.tax_id = t.tax_id
             WHERE qt.quotation_id = ?`,
            [qId]
          );
          qTaxes = taxRows;
        }
      }

      // Check previously invoiced gross amounts
      const [invSumRows]: any = await conn.query(
        `SELECT COALESCE(SUM(gross_amount), 0) AS total_invoiced_gross
         FROM invoices
         WHERE project_id = ? AND status != 'cancelled'`,
        [params.project_id]
      );
      const previouslyInvoicedGross = Number(invSumRows[0]?.total_invoiced_gross || 0);
      const quotationSubtotal = Number(quotation?.subtotal_amount || 0);

      const createdInvoices: any[] = [];
      const now = new Date();
      const dueDate = params.due_date || new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
      const period = params.billing_period || now.toISOString().slice(0, 7);

      const billingFreq: 'one_time' | 'yearly' | 'monthly' | 'milestone' =
        params.type === 'one_time' || params.type === 'single' ? 'one_time' :
        params.type === 'yearly' ? 'yearly' :
        params.type === 'monthly' ? 'monthly' : 'milestone';

      if (billingFreq === 'milestone') {
        let slabQuery = `SELECT * FROM payment_slabs WHERE project_id = ?`;
        const queryParams: any[] = [params.project_id];
        if (params.slab_ids && params.slab_ids.length > 0) {
          slabQuery += ` AND id IN (?)`;
          queryParams.push(params.slab_ids);
        }
        slabQuery += ` ORDER BY sort_order ASC, id ASC`;
        let [slabs]: any = await conn.query(slabQuery, queryParams);

        if (slabs.length === 0 && qId) {
          let qQuery = `SELECT * FROM payment_slabs WHERE quotation_id = ?`;
          const qParams: any[] = [qId];
          if (params.slab_ids && params.slab_ids.length > 0) {
            qQuery += ` AND id IN (?)`;
            qParams.push(params.slab_ids);
          }
          qQuery += ` ORDER BY sort_order ASC, id ASC`;
          const [qSlabs]: any = await conn.query(qQuery, qParams);
          slabs.push(...qSlabs);
        }

        if (slabs.length === 0) {
          throw new Error('No payment slabs configured for this project to generate invoices.');
        }

        for (const slab of slabs) {
          const eventKey = params.event_key || `SLAB_${slab.id}_PRJ${params.project_id}`;

          // Check idempotency: prevent duplicate invoices for the same slab
          const [existing]: any = await conn.query(
            `SELECT * FROM invoices WHERE (slab_id = ? AND status != 'cancelled') OR (slab_id = ? AND billing_event_key = ?)`,
            [slab.id, slab.id, eventKey]
          );

          if (existing.length > 0) {
            createdInvoices.push(existing[0]);
            continue;
          }

          const slabAmt = Number(slab.calculated_amount || slab.fixed_amount || 0);

          // Validate remaining quotation balance
          if (quotationSubtotal > 0 && previouslyInvoicedGross + slabAmt > quotationSubtotal + 0.05) {
            throw new Error(`Invoice gross value (₹${slabAmt}) exceeds remaining unbilled quotation balance (₹${Math.max(0, quotationSubtotal - previouslyInvoicedGross)}).`);
          }

          // Calculate proportionate discount and exact tax components
          const calc = InvoiceService.resolveQuotationFinancials({
            quotation,
            qTaxes,
            customer: project,
            eligibleGrossAmount: slabAmt,
          });

          const invoiceNumber = await NumberSeriesService.getNextNumber('INVOICE', {
            scopeType: 'project',
            scopeId: params.project_id,
            date: now,
          });

          const safeModuleType = (params.module_type === 'labour' || params.module_type === 'materials' || params.module_type === 'discipline') ? params.module_type : ((slab.module_type === 'labour' || slab.module_type === 'materials' || slab.module_type === 'discipline') ? slab.module_type : 'discipline');

          const [ins]: any = await conn.query(
            `INSERT INTO invoices (
              invoice_number, customer_id, project_id, quotation_id, currency_id, tax_id,
              tax_type, tax_name, tax_rate, foreign_tax_amount, cgst_amount, sgst_amount, igst_amount,
              invoice_date, due_date, gross_amount, discount_amount, discount_percentage, taxable_amount,
              subtotal_amount, tax_amount, total_amount, invoice_type, module_type, slab_id,
              billing_frequency, billing_period, billing_event_key, tax_snapshot, status, created_by
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
            [
              invoiceNumber,
              project.customer_id,
              params.project_id,
              qId || null,
              project.currency_id || 1,
              calc.tax_id,
              calc.tax_type,
              calc.tax_name,
              calc.tax_rate,
              calc.foreign_tax_amount,
              calc.cgst_amount,
              calc.sgst_amount,
              calc.igst_amount,
              now.toISOString().split('T')[0],
              dueDate,
              calc.gross_amount,
              calc.discount_amount,
              calc.discount_percentage,
              calc.taxable_amount,
              calc.taxable_amount,
              calc.tax_amount,
              calc.grand_total,
              'milestone',
              safeModuleType,
              slab.id,
              'milestone',
              period,
              eventKey,
              JSON.stringify(calc.tax_snapshot),
              params.user_id || null,
            ]
          );

          const newInvoiceId = ins.insertId;

          // Insert invoice item with exact post-discount rate and amount
          await conn.query(
            `INSERT INTO invoice_items (
              invoice_id, description, quantity, rate, amount, discount, tax_percentage, tax_amount,
              cgst_amount, sgst_amount, igst_amount, item_type, module_type
            ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'milestone', ?)`,
            [
              newInvoiceId,
              `Milestone Slab: ${slab.slab_name}${slab.milestone_name ? ` - ${slab.milestone_name}` : ''}`,
              calc.taxable_amount,
              calc.taxable_amount,
              calc.discount_amount,
              calc.tax_rate,
              calc.tax_amount,
              calc.cgst_amount,
              calc.sgst_amount,
              calc.igst_amount,
              safeModuleType,
            ]
          );

          // Update slab status
          await conn.query(
            `UPDATE payment_slabs SET is_invoiced = 1, invoiced_at = NOW(), status = 'billed' WHERE id = ?`,
            [slab.id]
          );

          createdInvoices.push({
            invoice_id: newInvoiceId,
            invoice_number: invoiceNumber,
            gross_amount: calc.gross_amount,
            discount_amount: calc.discount_amount,
            taxable_amount: calc.taxable_amount,
            tax_amount: calc.tax_amount,
            total_amount: calc.grand_total,
            slab_id: slab.id,
          });
        }
      } else {
        // ── CASE 2: ONE-TIME, YEARLY, OR MONTHLY PROGRESS BILLING ─────────────
        const eventKey = params.event_key || `${billingFreq.toUpperCase()}_${period}_PRJ${params.project_id}`;

        // Idempotency check:
        let idempQuery = `SELECT * FROM invoices WHERE project_id = ? AND status != 'cancelled'`;
        const idempParams: any[] = [params.project_id];

        if (billingFreq === 'one_time') {
          idempQuery += ` AND billing_frequency = 'one_time'`;
        } else if (billingFreq === 'yearly') {
          const bYear = params.billing_year || Number(period.slice(0, 4));
          idempQuery += ` AND (billing_frequency = 'yearly' AND billing_year = ?)`;
          idempParams.push(bYear);
        } else if (billingFreq === 'monthly') {
          idempQuery += ` AND (billing_frequency = 'monthly' AND billing_period = ?)`;
          idempParams.push(period);
        }

        const [existingInvs]: any = await conn.query(idempQuery, idempParams);
        if (existingInvs.length > 0) {
          throw new Error(`An active ${billingFreq.replace('_', '-')} invoice already exists for this project/period (#${existingInvs[0].invoice_number}). Duplicate generation prevented.`);
        }

        // Determine eligible gross amount
        let eligibleGross = 0;
        if (params.items && Array.isArray(params.items) && params.items.length > 0) {
          eligibleGross = params.items.reduce((s, it) => s + Number(it.amount || 0), 0);
        } else if (billingFreq === 'one_time') {
          eligibleGross = quotationSubtotal || Number(project.budget_amount || 0);
        } else {
          eligibleGross = Number(project.budget_amount || 1000);
        }

        if (quotationSubtotal > 0 && previouslyInvoicedGross + eligibleGross > quotationSubtotal + 0.05) {
          throw new Error(`Invoice gross value (₹${eligibleGross}) exceeds remaining unbilled quotation balance (₹${Math.max(0, quotationSubtotal - previouslyInvoicedGross)}).`);
        }

        // Calculate proportionate discount and exact tax components
        const calc = InvoiceService.resolveQuotationFinancials({
          quotation,
          qTaxes,
          customer: project,
          eligibleGrossAmount: eligibleGross,
        });

        const invoiceNumber = await NumberSeriesService.getNextNumber('INVOICE', {
          scopeType: 'project',
          scopeId: params.project_id,
          date: now,
        });

        const billingYear = params.billing_year || (params.period_start_date ? Number(params.period_start_date.slice(0, 4)) : Number(now.getFullYear()));
        const periodStart = params.period_start_date || (billingFreq === 'yearly' ? `${billingYear}-01-01` : (billingFreq === 'monthly' ? `${period}-01` : now.toISOString().split('T')[0]));
        const periodEnd = params.period_end_date || (billingFreq === 'yearly' ? `${billingYear}-12-31` : dueDate);

        const [ins]: any = await conn.query(
          `INSERT INTO invoices (
            invoice_number, customer_id, project_id, quotation_id, currency_id, tax_id,
            tax_type, tax_name, tax_rate, foreign_tax_amount, cgst_amount, sgst_amount, igst_amount,
            invoice_date, due_date, gross_amount, discount_amount, discount_percentage, taxable_amount,
            subtotal_amount, tax_amount, total_amount, invoice_type, module_type,
            billing_frequency, billing_year, period_start_date, period_end_date,
            billing_period, billing_event_key, tax_snapshot, status, created_by
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'approved', ?)`,
          [
            invoiceNumber,
            project.customer_id,
            params.project_id,
            qId || null,
            project.currency_id || 1,
            calc.tax_id,
            calc.tax_type,
            calc.tax_name,
            calc.tax_rate,
            calc.foreign_tax_amount,
            calc.cgst_amount,
            calc.sgst_amount,
            calc.igst_amount,
            now.toISOString().split('T')[0],
            dueDate,
            calc.gross_amount,
            calc.discount_amount,
            calc.discount_percentage,
            calc.taxable_amount,
            calc.taxable_amount,
            calc.tax_amount,
            calc.grand_total,
            billingFreq === 'one_time' ? 'combined' : 'milestone',
            params.module_type || 'discipline',
            billingFreq,
            billingYear,
            periodStart,
            periodEnd,
            period,
            eventKey,
            JSON.stringify(calc.tax_snapshot),
            params.user_id || null,
          ]
        );

        const newInvoiceId = ins.insertId;

        // Populate invoice_items
        if (params.items && Array.isArray(params.items) && params.items.length > 0) {
          for (const item of params.items) {
            const itmAmt = Number(item.amount || 0);
            const itmDiscount = calc.gross_amount > 0 ? (calc.discount_amount * (itmAmt / calc.gross_amount)) : 0;
            const itmTaxable = Math.max(0, itmAmt - itmDiscount);
            const itmTax = calc.tax_rate > 0 ? (itmTaxable * calc.tax_rate) / 100 : 0;

            await conn.query(
              `INSERT INTO invoice_items (
                invoice_id, description, quantity, rate, amount, discount, tax_percentage, tax_amount,
                cgst_amount, sgst_amount, igst_amount, item_type, module_type, task_id
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              [
                newInvoiceId,
                item.description || item.task_name || 'Discipline Scope Work',
                Number(item.quantity || 1),
                itmTaxable,
                itmTaxable,
                itmDiscount,
                calc.tax_rate,
                itmTax,
                calc.cgst_amount > 0 ? Math.round((calc.cgst_amount * (itmAmt / (calc.gross_amount || 1))) * 100) / 100 : 0,
                calc.sgst_amount > 0 ? Math.round((calc.sgst_amount * (itmAmt / (calc.gross_amount || 1))) * 100) / 100 : 0,
                calc.igst_amount > 0 ? Math.round((calc.igst_amount * (itmAmt / (calc.gross_amount || 1))) * 100) / 100 : 0,
                item.item_type || 'service',
                (params.module_type === 'labour' || params.module_type === 'materials' || params.module_type === 'discipline') ? params.module_type : 'discipline',
                item.task_id || null,
              ]
            );
          }
        } else {
          const desc =
            billingFreq === 'one_time' ? `Turnkey Contract Execution - ${quotation?.quotation_code || project.project_name}` :
            billingFreq === 'yearly' ? `Annual Turnkey Scope Execution - FY ${billingYear}` :
            `Monthly Progress Execution - ${period}`;

          await conn.query(
            `INSERT INTO invoice_items (
              invoice_id, description, quantity, rate, amount, discount, tax_percentage, tax_amount,
              cgst_amount, sgst_amount, igst_amount, item_type, module_type
            ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?, 'service', ?)`,
            [
              newInvoiceId,
              desc,
              calc.taxable_amount,
              calc.taxable_amount,
              calc.discount_amount,
              calc.tax_rate,
              calc.tax_amount,
              calc.cgst_amount,
              calc.sgst_amount,
              calc.igst_amount,
              (params.module_type === 'labour' || params.module_type === 'materials' || params.module_type === 'discipline') ? params.module_type : 'discipline',
            ]
          );
        }

        createdInvoices.push({
          invoice_id: newInvoiceId,
          invoice_number: invoiceNumber,
          gross_amount: calc.gross_amount,
          discount_amount: calc.discount_amount,
          taxable_amount: calc.taxable_amount,
          tax_amount: calc.tax_amount,
          total_amount: calc.grand_total,
          billing_frequency: billingFreq,
        });
      }

      await conn.commit();

      // Sync module billing ledger
      try {
        await ModuleBillingService.initOrSyncProjectBilling(params.project_id);
      } catch (_e) {}

      return createdInvoices;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }
}

