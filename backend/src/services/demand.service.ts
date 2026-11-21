import { DemandRepository, DisciplineDemandRow, DisciplineDemandItemRow } from '../repositories/demand.repository';
import { InvoiceRepository, InvoiceItemRow, InvoiceRow } from '../repositories/invoice.repository';
import { InvoiceService } from './invoice.service';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';
import { EmailService, SendDemandEmailOptions } from './email.service';
import { AuditService } from './audit.service';
import { ReceiptAllocationService } from './receiptAllocation.service';
import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export class DemandService {
  private static instance: DemandService;
  private demandRepo: DemandRepository;
  private invoiceRepo: InvoiceRepository;

  constructor() {
    this.demandRepo = DemandRepository.getInstance();
    this.invoiceRepo = new InvoiceRepository();
  }

  public static getInstance(): DemandService {
    if (!DemandService.instance) {
      DemandService.instance = new DemandService();
    }
    return DemandService.instance;
  }

  /**
   * Option 1: Create Demand Receipt / Note (Unit Commercial Breakdown)
   */
  public async createReceiptDemand(
    data: {
      project_id: number;
      customer_id: number;
      quotation_id: number;
      unit_number?: string;
      floor_number?: string;
      unit_type?: string;
      carpet_area_sqft?: number;
      basic_value: number;
      other_charges?: number;
      agreement_value?: number;
      stamp_duty?: number;
      registration_fee?: number;
      gst_tax_amount?: number;
      total_tax_amount?: number;
      grand_total?: number;
      previously_paid_amount?: number;
      now_pay_amount: number;
      currency_id?: number;
      remarks?: string;
      reporting_period_from?: string;
      reporting_period_to?: string;
    },
    userId?: number
  ): Promise<DisciplineDemandRow> {
    const basicVal = Number(data.basic_value) || 0;
    const otherChg = Number(data.other_charges) || 0;
    const agreementVal = data.agreement_value !== undefined ? Number(data.agreement_value) : basicVal + otherChg;
    const stampDuty = Number(data.stamp_duty) || 0;
    const regFee = Number(data.registration_fee) || 0;
    const gstAmt = Number(data.gst_tax_amount) || 0;
    const totalTax = data.total_tax_amount !== undefined ? Number(data.total_tax_amount) : stampDuty + regFee + gstAmt;
    const grandTotal = data.grand_total !== undefined ? Number(data.grand_total) : agreementVal + totalTax;

    const prevPaid = Number(data.previously_paid_amount) || 0;
    const nowPay = Number(data.now_pay_amount) || 0;
    const pendingBalance = Math.max(0, grandTotal - prevPaid - nowPay);

    const demandId = await this.demandRepo.create(
      {
        project_id: data.project_id,
        customer_id: data.customer_id,
        quotation_id: data.quotation_id,
        demand_type: 'receipt_demand',
        unit_number: data.unit_number || 'Unit 902',
        floor_number: data.floor_number || '9',
        unit_type: data.unit_type || 'Commercial / Office',
        carpet_area_sqft: data.carpet_area_sqft || 1065,
        basic_value: basicVal,
        other_charges: otherChg,
        agreement_value: agreementVal,
        stamp_duty: stampDuty,
        registration_fee: regFee,
        gst_tax_amount: gstAmt,
        total_tax_amount: totalTax,
        grand_total: grandTotal,
        previously_paid_amount: prevPaid,
        now_pay_amount: nowPay,
        pending_balance_amount: pendingBalance,
        currency_id: data.currency_id || 1,
        reporting_period_from: data.reporting_period_from || null,
        reporting_period_to: data.reporting_period_to || null,
        remarks: data.remarks || 'Demand Receipt Note for Agreement & Milestone Stages',
        status: 'draft',
        created_by: userId || null,
      },
      [
        {
          item_name: `Unit ${data.unit_number || '902'} Payment Installment`,
          description: `Agreement & Construction Milestone Payment for ${data.unit_type || 'Commercial Unit'} (${data.carpet_area_sqft || '1065'} sq.ft)`,
          unit: 'Lot',
          approved_quantity: 1,
          approved_rate: nowPay,
          amount: nowPay,
          completion_percentage: 100,
        },
      ]
    );

    await AuditService.log({
      user_id: userId,
      action: 'CREATE_RECEIPT_DEMAND',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Created Demand Receipt Note for Unit ${data.unit_number || '902'}, Now Pay: ₹${nowPay}`,
    });

    const created = await this.demandRepo.findById(demandId);
    return created!;
  }

  /**
   * Option 2: Create Demand with Site Survey (Completed Work Items + Photographic Report)
   */
  public async createSurveyCompletionDemand(
    data: {
      project_id: number;
      customer_id: number;
      quotation_id: number;
      discipline_id?: number;
      existing_survey_id?: number;
      allow_duplicate?: boolean;
      reporting_period_from?: string;
      reporting_period_to?: string;
      work_description?: string;
      remarks?: string;
      currency_id?: number;
      previously_paid_amount?: number;
      tax_percentage?: number;
      items: Array<{
        task_id?: number;
        wbs_id?: number;
        item_name: string;
        description?: string;
        unit?: string;
        approved_quantity: number;
        approved_rate: number;
        completion_percentage?: number;
        completion_date?: string;
      }>;
      survey?: {
        report_number?: string;
        document_number?: string;
        revision_number?: string;
        prepared_by_name?: string;
        verified_by_name?: string;
        endorsed_by_name?: string;
        observations?: string;
        location_details?: string;
        photos?: Array<{
          photo_name: string;
          file_path: string;
          caption: string;
          display_order?: number;
        }>;
      };
    },
    userId?: number
  ): Promise<DisciplineDemandRow> {
    if (!data.items || data.items.length === 0) {
      throw new Error('At least one completed work item must be selected for demand creation');
    }

    // 1. Task verification & duplicate demand guard
    for (const it of data.items) {
      if (it.task_id) {
        const [taskRows]: any = await dbPool.query(
          `SELECT task_id, task_name, status, progress_percentage, project_id, actual_end_date FROM tasks WHERE task_id = ?`,
          [it.task_id]
        );
        if (taskRows.length > 0) {
          const task = taskRows[0];
          const isComplete = (Number(task.progress_percentage) >= 100) || (task.status === 'completed');
          if (!isComplete) {
            throw new Error(`Cannot generate demand for incomplete work. Task "${task.task_name}" is currently ${task.status} (${task.progress_percentage}% completed).`);
          }
          // Duplicate demand check
          const duplicateCheck = await this.demandRepo.isTaskAlreadyDemanded(task.task_id);
          if (duplicateCheck.isDemanded && !data.allow_duplicate) {
            throw new Error(`Task "${task.task_name}" already has an active Demand (#${duplicateCheck.demand.demand_number}). Duplicate demands for the same completed work are restricted unless authorized.`);
          }
          if (duplicateCheck.isDemanded && data.allow_duplicate) {
            await AuditService.log({
              user_id: userId,
              action: 'OVERRIDE_DUPLICATE_DEMAND',
              module: 'discipline_demands',
              description: `Authorized additional demand for completed task #${task.task_id} ("${task.task_name}")`,
            });
          }
        }
      }
    }

    // 2. Resolve Site Survey: either attach existing or create new
    let surveyId: number | null = null;
    if (data.existing_survey_id) {
      const existingSurvey = await SiteSurveyRepository.getById(Number(data.existing_survey_id));
      if (!existingSurvey) {
        throw new Error(`Selected Site Survey #${data.existing_survey_id} not found`);
      }
      if (Number(existingSurvey.project_id) !== Number(data.project_id)) {
        throw new Error('Selected site survey does not belong to this project');
      }
      surveyId = Number(existingSurvey.survey_id);
    } else if (data.survey) {
      const s = data.survey;
      const surveyCode = `SRV-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(100 + Math.random() * 900)}`;
      const [surveyRes] = await dbPool.query<ResultSetHeader>(
        `INSERT INTO site_surveys (
          survey_code, report_number, project_id, customer_id, discipline_id, survey_date,
          period_from, period_to, conducted_by, prepared_by_name, verified_by_name, endorsed_by_name,
          document_number, revision_number, observations, location_details, comments, status, created_by
        ) VALUES (?, ?, ?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
        [
          surveyCode,
          s.report_number || `PL1348PR${Math.floor(10 + Math.random() * 90)}`,
          data.project_id,
          data.customer_id,
          data.discipline_id || null,
          data.reporting_period_from || null,
          data.reporting_period_to || null,
          userId || 1,
          s.prepared_by_name || 'Site Engineer',
          s.verified_by_name || 'QA/QC Manager',
          s.endorsed_by_name || 'Project Director',
          s.document_number || 'PLN-03-F04',
          s.revision_number || 'R1',
          s.observations || 'Photographic site verification completed satisfactorily',
          s.location_details || 'On-Site',
          data.remarks || 'Site survey documentation attached to demand',
          userId || null,
        ]
      );
      surveyId = surveyRes.insertId;

      if (s.photos && s.photos.length > 0) {
        let order = 1;
        for (const p of s.photos) {
          await dbPool.query(
            `INSERT INTO site_survey_photos (survey_id, photo_name, file_path, caption, display_order)
             VALUES (?, ?, ?, ?, ?)`,
            [surveyId, p.photo_name || `Photo ${order}`, p.file_path, p.caption || '', p.display_order || order++]
          );
        }
      }
    }

    // 3. Calculate items total and verify quotation unit rates
    let basicVal = 0;
    const demandItems: DisciplineDemandItemRow[] = data.items.map((it) => {
      const qty = Number(it.approved_quantity) || 1;
      const rate = Number(it.approved_rate) || 0;
      const amt = Number((qty * rate).toFixed(2));
      basicVal += amt;
      return {
        task_id: it.task_id || null,
        wbs_id: it.wbs_id || null,
        survey_id: surveyId,
        item_name: it.item_name,
        description: it.description || null,
        unit: it.unit || 'Lot',
        approved_quantity: qty,
        approved_rate: rate,
        amount: amt,
        completion_percentage: it.completion_percentage || 100,
        completion_date: it.completion_date || new Date().toISOString().slice(0, 10),
      };
    });

    let taxPct: number;
    if (data.tax_percentage !== undefined && data.tax_percentage !== null && !isNaN(Number(data.tax_percentage))) {
      taxPct = Number(data.tax_percentage);
    } else {
      // Fetch quotation selected tax for this project
      const [qRows]: any = await dbPool.query(
        `SELECT q.tax_percentage, q.tax_type
         FROM quotations q 
         WHERE (q.project_id = ? OR q.quotation_id = (SELECT source_quotation_id FROM projects WHERE project_id = ?))
           AND q.status = 'approved'
         ORDER BY q.quotation_id DESC LIMIT 1`,
        [data.project_id, data.project_id]
      );
      if (qRows && qRows.length > 0 && qRows[0].tax_percentage !== null) {
        taxPct = Number(qRows[0].tax_percentage);
      } else {
        taxPct = 5.0;
      }
    }
    const gstAmt = Number(((basicVal * taxPct) / 100).toFixed(2));
    const grandTotal = Number((basicVal + gstAmt).toFixed(2));

    const prevPaid = Number(data.previously_paid_amount) || 0;
    const pendingBalance = Math.max(0, grandTotal - prevPaid);
    const nowPay = pendingBalance;

    // 4. Create Demand record
    const demandId = await this.demandRepo.create(
      {
        project_id: data.project_id,
        customer_id: data.customer_id,
        quotation_id: data.quotation_id,
        discipline_id: data.discipline_id || null,
        survey_id: surveyId,
        demand_type: 'survey_completion_demand',
        basic_value: basicVal,
        other_charges: 0,
        agreement_value: basicVal,
        stamp_duty: 0,
        registration_fee: 0,
        gst_tax_amount: gstAmt,
        total_tax_amount: gstAmt,
        grand_total: grandTotal,
        previously_paid_amount: prevPaid,
        now_pay_amount: nowPay,
        pending_balance_amount: pendingBalance,
        currency_id: data.currency_id || 1,
        reporting_period_from: data.reporting_period_from || null,
        reporting_period_to: data.reporting_period_to || null,
        work_description: data.work_description || `Completed ${demandItems.length} task(s) under project scope`,
        remarks: data.remarks || null,
        status: 'draft',
        created_by: userId || null,
      },
      demandItems
    );

    // If survey was linked or created, link back to demand and task
    if (surveyId) {
      const primaryTaskId = demandItems.find((i) => i.task_id)?.task_id || null;
      await dbPool.query(
        `UPDATE site_surveys SET demand_id = ?, task_id = COALESCE(task_id, ?) WHERE survey_id = ?`,
        [demandId, primaryTaskId, surveyId]
      );
    }

    await AuditService.log({
      user_id: userId,
      action: 'CREATE_SURVEY_COMPLETION_DEMAND',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Created Survey Completion Demand with ${demandItems.length} items, Total: ₹${grandTotal}, Survey ID: ${surveyId || 'None'}`,
    });

    const created = await this.demandRepo.findById(demandId);
    return created!;
  }

  public async getDemandById(demandId: number): Promise<DisciplineDemandRow> {
    const demand = await this.demandRepo.findById(demandId);
    if (!demand) throw new Error(`Demand #${demandId} not found`);
    return demand;
  }

  public async getAllDemands(filters: any): Promise<DisciplineDemandRow[]> {
    return this.demandRepo.findAll(filters);
  }

  public async approveDemand(demandId: number, userId?: number): Promise<DisciplineDemandRow> {
    const demand = await this.demandRepo.findById(demandId);
    if (!demand) throw new Error(`Demand #${demandId} not found`);

    await this.demandRepo.updateStatus(demandId, 'approved', {
      approved_by: userId,
      approved_at: new Date().toISOString(),
    });

    await AuditService.log({
      user_id: userId,
      action: 'APPROVE_DEMAND',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Approved Demand #${demand.demand_number}`,
    });

    return (await this.demandRepo.findById(demandId))!;
  }

  /**
   * Auto-Generate Tax Invoice for Demand
   * Strict Rule: Invoice contains ONLY the demanded completed items from this demand.
   */
  public async generateInvoiceForDemand(demandId: number, userId?: number): Promise<any> {
    const demand = await this.demandRepo.findById(demandId);
    if (!demand) throw new Error(`Demand #${demandId} not found`);
    if (demand.invoice_id) {
      throw new Error(`Demand #${demand.demand_number} is already invoiced (Invoice #${demand.invoice_number})`);
    }

    // Auto-generate invoice number
    const yearMonth = new Date().toISOString().slice(0, 7).replace('-', '');
    const prefix = `INV-DMD-${yearMonth}-`;
    const [invRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT invoice_number FROM invoices WHERE invoice_number LIKE ? ORDER BY invoice_id DESC LIMIT 1`,
      [`${prefix}%`]
    );
    let nextNum = 1;
    if (invRows.length > 0) {
      const parts = invRows[0].invoice_number.split('-');
      const lastSeq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(lastSeq)) nextNum = lastSeq + 1;
    }
    const invoiceNumber = `${prefix}${String(nextNum).padStart(3, '0')}`;

    // Resolve quotation financials to avoid hardcoded GST or wrongful tax halving
    let calcFinancials: any = null;
    let quotation: any = null;
    let qTaxes: any[] = [];

    if (demand.quotation_id) {
      const [qRows]: any = await dbPool.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [demand.quotation_id]);
      if (qRows.length > 0) {
        quotation = qRows[0];
        const [taxRows]: any = await dbPool.query(
          `SELECT qt.*, t.cgst_percentage, t.sgst_percentage, t.is_split, t.country_id
           FROM quotation_taxes qt
           LEFT JOIN taxes t ON qt.tax_id = t.tax_id
           WHERE qt.quotation_id = ?`,
          [demand.quotation_id]
        );
        qTaxes = taxRows;
      }
    }

    const [custRows]: any = await dbPool.query(
      `SELECT c.*, cntry.country_code FROM customers c LEFT JOIN countries cntry ON c.country_id = cntry.country_id WHERE c.customer_id = ?`,
      [demand.customer_id]
    );
    const customer = custRows[0] || null;

    calcFinancials = InvoiceService.resolveQuotationFinancials({
      quotation,
      qTaxes,
      customer,
      eligibleGrossAmount: Number(demand.basic_value || 0),
    });

    const grossSubtotal = calcFinancials.gross_amount;
    const discountAmt = calcFinancials.discount_amount;
    const taxableSubtotal = calcFinancials.taxable_amount;
    const taxAmt = calcFinancials.tax_amount;
    const totalAmt = calcFinancials.grand_total;

    const invoiceId = await this.invoiceRepo.createInvoice({
      invoice_number: invoiceNumber,
      customer_id: demand.customer_id,
      project_id: demand.project_id,
      quotation_id: demand.quotation_id,
      survey_id: demand.survey_id || null,
      currency_id: demand.currency_id,
      tax_id: calcFinancials.tax_id,
      tax_type: calcFinancials.tax_type,
      tax_name: calcFinancials.tax_name,
      tax_rate: calcFinancials.tax_rate,
      foreign_tax_amount: calcFinancials.foreign_tax_amount,
      cgst_amount: calcFinancials.cgst_amount,
      sgst_amount: calcFinancials.sgst_amount,
      igst_amount: calcFinancials.igst_amount,
      invoice_date: new Date().toISOString().slice(0, 10),
      due_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
      gross_amount: grossSubtotal,
      discount_amount: discountAmt,
      discount_percentage: calcFinancials.discount_percentage,
      taxable_amount: taxableSubtotal,
      subtotal_amount: taxableSubtotal,
      tax_amount: taxAmt,
      total_amount: totalAmt,
      tax_snapshot: JSON.stringify(calcFinancials.tax_snapshot),
      invoice_type: 'combined',
      status: 'sent',
      created_by: userId || null,
      approved_by: userId || null,
    });

    // Populate invoice_items strictly with demand items
    const invoiceItems: InvoiceItemRow[] = [];
    if (demand.items && demand.items.length > 0) {
      for (const itm of demand.items) {
        const itemGross = Number(itm.amount || 0);
        const itemDiscount = grossSubtotal > 0 ? (discountAmt * (itemGross / grossSubtotal)) : 0;
        const itemTaxable = Math.max(0, itemGross - itemDiscount);
        const itemTax = calcFinancials.tax_rate > 0 ? (itemTaxable * calcFinancials.tax_rate) / 100 : 0;

        invoiceItems.push({
          description: itm.item_name || 'Discipline Scope Work',
          amount: itemTaxable,
          cost_amount: itemTaxable,
          quantity: itm.approved_quantity,
          rate: itm.approved_rate,
          tax_percentage: calcFinancials.tax_rate,
          tax_amount: itemTax,
          cgst_amount: calcFinancials.cgst_amount > 0 ? Math.round((calcFinancials.cgst_amount * (itemGross / (grossSubtotal || 1))) * 100) / 100 : 0,
          sgst_amount: calcFinancials.sgst_amount > 0 ? Math.round((calcFinancials.sgst_amount * (itemGross / (grossSubtotal || 1))) * 100) / 100 : 0,
          igst_amount: calcFinancials.igst_amount > 0 ? Math.round((calcFinancials.igst_amount * (itemGross / (grossSubtotal || 1))) * 100) / 100 : 0,
          item_type: 'other',
          is_extra_work: 0,
          discipline_id: demand.discipline_id || null,
          task_id: itm.task_id || null,
          project_wbs_id: itm.wbs_id || null,
        });
      }
    } else {
      invoiceItems.push({
        description: `Installment Demand for Unit ${demand.unit_number || 'Scope Work'}`,
        amount: taxableSubtotal,
        cost_amount: taxableSubtotal,
        quantity: 1,
        rate: taxableSubtotal,
        tax_percentage: calcFinancials.tax_rate,
        tax_amount: taxAmt,
        cgst_amount: calcFinancials.cgst_amount,
        sgst_amount: calcFinancials.sgst_amount,
        igst_amount: calcFinancials.igst_amount,
        item_type: 'other',
        is_extra_work: 0,
        discipline_id: demand.discipline_id || null,
      });
    }

    await this.invoiceRepo.createInvoiceItems(invoiceId, invoiceItems);
    await this.demandRepo.linkInvoice(demandId, invoiceId);

    await AuditService.log({
      user_id: userId,
      action: 'GENERATE_DEMAND_INVOICE',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Generated Invoice #${invoiceNumber} for Demand #${demand.demand_number}`,
    });

    return {
      success: true,
      invoice_id: invoiceId,
      invoice_number: invoiceNumber,
      total_amount: totalAmt,
    };
  }

  /**
   * Record Customer Payment / Receipt against Demand
   */
  public async recordPayment(
    demandId: number,
    data: {
      received_amount: number;
      payment_method?: string;
      reference_number?: string;
      payment_date?: string;
      notes?: string;
    },
    userId?: number
  ): Promise<any> {
    const demand = await this.demandRepo.findById(demandId);
    if (!demand) throw new Error(`Demand #${demandId} not found`);

    const receivedAmt = Number(data.received_amount) || 0;
    if (receivedAmt <= 0) throw new Error('Received amount must be greater than 0');

    // Create receipt voucher via ReceiptAllocationService
    const receipt = await ReceiptAllocationService.createReceipt({
      project_id: demand.project_id,
      customer_id: demand.customer_id,
      invoice_id: demand.invoice_id || undefined,
      total_amount_received: receivedAmt,
      receipt_date: data.payment_date || new Date().toISOString().slice(0, 10),
      payment_mode: data.payment_method || 'bank_transfer',
      instrument_reference: data.reference_number || `REC-${Date.now().toString().slice(-6)}`,
      remarks: data.notes || `Receipt for Demand #${demand.demand_number}`,
      allocation_method: demand.invoice_id ? 'direct_invoice' : 'fifo',
      created_by: userId,
      targets: demand.invoice_id
        ? [
            {
              invoice_id: demand.invoice_id,
              amount: Math.min(receivedAmt, demand.now_pay_amount),
            },
          ]
        : [],
    });

    // Update demand financial amounts and status
    const newPaid = Number(demand.previously_paid_amount) + receivedAmt;
    const newPending = Math.max(0, Number(demand.grand_total) - newPaid);
    const newStatus = newPending <= 0 ? 'paid' : 'partially_paid';

    await dbPool.query(
      `UPDATE discipline_demands 
       SET previously_paid_amount = ?, pending_balance_amount = ?, now_pay_amount = ?, status = ?
       WHERE demand_id = ?`,
      [newPaid, newPending, newPending > 0 ? newPending : 0, newStatus, demandId]
    );

    await AuditService.log({
      user_id: userId,
      action: 'RECORD_DEMAND_PAYMENT',
      module: 'discipline_demands',
      record_id: demandId,
      description: `Recorded payment of ₹${receivedAmt} against Demand #${demand.demand_number}. Status: ${newStatus}`,
    });

    return {
      success: true,
      receipt_id: receipt.receipt_id,
      receipt_number: receipt.receipt_number,
      new_status: newStatus,
      paid_amount: newPaid,
      pending_balance: newPending,
    };
  }

  public async cancelDemand(demandId: number, reason: string, userId?: number): Promise<boolean> {
    const demand = await this.demandRepo.findById(demandId);
    if (!demand) throw new Error(`Demand #${demandId} not found`);
    if (demand.status === 'paid') throw new Error('Cannot cancel a fully paid demand');
    if (demand.status === 'cancelled') throw new Error('Demand is already cancelled');

    const success = await this.demandRepo.cancelDemand(demandId, reason, userId);
    if (success) {
      await AuditService.log({
        user_id: userId,
        action: 'CANCEL_DEMAND',
        module: 'discipline_demands',
        record_id: demandId,
        description: `Cancelled Demand #${demand.demand_number}. Reason: ${reason || 'User cancelled'}`,
      });
    }
    return success;
  }

  public async getEligibleCompletedTasks(projectId: number, disciplineId?: number): Promise<any[]> {
    return this.demandRepo.getEligibleCompletedTasks(projectId, disciplineId);
  }

  public async getProjectDemandSummary(projectId: number): Promise<any> {
    return this.demandRepo.getProjectDemandSummary(projectId);
  }

  public async sendDemandEmail(
    demandId: number,
    options: SendDemandEmailOptions,
    userId?: number,
    ipAddress?: string
  ): Promise<any> {
    return EmailService.sendDemandEmail(demandId, options, userId, ipAddress);
  }
}
