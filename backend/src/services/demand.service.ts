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
   * Resolve and validate customer / allocation / agreement binding for multi-customer vs single-customer projects
   */
  private async resolveDemandCustomerScope(
    projectId: number,
    customerId: number,
    projectCustomerId?: number | null,
    allocationId?: number | null,
    quotationId?: number | null
  ): Promise<{
    project_customer_id: number | null;
    allocation_id: number | null;
    quotation_id: number | null;
    allocation_code: string | null;
    allocation_name: string | null;
    quantity_or_size: number | null;
    unit_symbol: string | null;
    currency_id: number | null;
    currency_code: string | null;
    customer_management_type: string;
  }> {
    const [pRows]: any = await dbPool.query(
      `SELECT p.project_id, p.customer_id, p.source_quotation_id, p.currency_id, p.customer_management_type,
              cur.currency_code
       FROM projects p
       LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
       WHERE p.project_id = ?`,
      [projectId]
    );
    if (!pRows.length) throw Object.assign(new Error(`Project #${projectId} not found`), { statusCode: 404 });
    const proj = pRows[0];
    const mgmtType = proj.customer_management_type || 'single_customer';

    if (mgmtType !== 'multiple_customers') {
      return {
        project_customer_id: null,
        allocation_id: null,
        quotation_id: quotationId || proj.source_quotation_id || null,
        allocation_code: null,
        allocation_name: null,
        quantity_or_size: null,
        unit_symbol: null,
        currency_id: proj.currency_id ? Number(proj.currency_id) : null,
        currency_code: proj.currency_code || 'AED',
        customer_management_type: mgmtType,
      };
    }

    let pcRow: any = null;
    if (projectCustomerId) {
      const [rows]: any = await dbPool.query(
        `SELECT pc.*, pa.allocation_code, pa.allocation_name, pa.quantity_or_size, COALESCE(mu.symbol, pa.unit_symbol) AS resolved_unit_symbol
         FROM project_customers pc
         LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
         LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
         WHERE pc.id = ? AND pc.project_id = ? AND pc.is_deleted = 0`,
        [projectCustomerId, projectId]
      );
      if (!rows.length) throw Object.assign(new Error('Selected customer agreement does not belong to this project.'), { statusCode: 400 });
      pcRow = rows[0];
    } else if (allocationId) {
      const [rows]: any = await dbPool.query(
        `SELECT pc.*, pa.allocation_code, pa.allocation_name, pa.quantity_or_size, COALESCE(mu.symbol, pa.unit_symbol) AS resolved_unit_symbol
         FROM project_customers pc
         LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
         LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
         WHERE pc.project_id = ? AND pc.allocation_id = ? AND pc.is_deleted = 0
           AND pc.status IN ('reserved', 'booked', 'agreement_pending', 'active')
         LIMIT 1`,
        [projectId, allocationId]
      );
      if (!rows.length) throw Object.assign(new Error('Selected allocation does not have an active customer agreement.'), { statusCode: 400 });
      pcRow = rows[0];
    } else if (quotationId) {
      const [qRows]: any = await dbPool.query(
        `SELECT project_customer_id, allocation_id, customer_id FROM quotations WHERE quotation_id = ? AND project_id = ?`,
        [quotationId, projectId]
      );
      if (qRows.length && qRows[0].project_customer_id) {
        const [rows]: any = await dbPool.query(
          `SELECT pc.*, pa.allocation_code, pa.allocation_name, pa.quantity_or_size, COALESCE(mu.symbol, pa.unit_symbol) AS resolved_unit_symbol
           FROM project_customers pc
           LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
           LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
           WHERE pc.id = ? AND pc.is_deleted = 0`,
          [qRows[0].project_customer_id]
        );
        pcRow = rows[0] || null;
      }
    }

    if (!pcRow) {
      const [rows]: any = await dbPool.query(
        `SELECT pc.*, pa.allocation_code, pa.allocation_name, pa.quantity_or_size, COALESCE(mu.symbol, pa.unit_symbol) AS resolved_unit_symbol
         FROM project_customers pc
         LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
         LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
         WHERE pc.project_id = ? AND pc.customer_id = ? AND pc.is_deleted = 0
           AND pc.status IN ('reserved', 'booked', 'agreement_pending', 'active')`,
        [projectId, customerId]
      );
      if (rows.length === 1) pcRow = rows[0];
      else if (rows.length > 1) {
        throw Object.assign(new Error('Customer has multiple allocations in this project. Please specify project_customer_id or allocation_id.'), { statusCode: 400 });
      }
    }

    if (!pcRow) {
      throw Object.assign(new Error('Multi-customer project requires a valid active customer agreement / allocation.'), { statusCode: 400 });
    }
    if (['cancelled', 'transferred'].includes(pcRow.status)) {
      throw Object.assign(new Error(`Cannot raise demand for a ${pcRow.status} customer agreement.`), { statusCode: 400 });
    }
    if (Number(pcRow.customer_id) !== Number(customerId)) {
      throw Object.assign(new Error('Demand customer does not match the selected allocation customer.'), { statusCode: 400 });
    }

    return {
      project_customer_id: Number(pcRow.id),
      allocation_id: pcRow.allocation_id ? Number(pcRow.allocation_id) : null,
      quotation_id: quotationId || (pcRow.quotation_id ? Number(pcRow.quotation_id) : null),
      allocation_code: pcRow.allocation_code || null,
      allocation_name: pcRow.allocation_name || null,
      quantity_or_size: pcRow.quantity_or_size !== null && pcRow.quantity_or_size !== undefined ? Number(pcRow.quantity_or_size) : null,
      unit_symbol: pcRow.resolved_unit_symbol || null,
      currency_id: proj.currency_id ? Number(proj.currency_id) : null,
      currency_code: proj.currency_code || 'AED',
      customer_management_type: mgmtType,
    };
  }

  /**
   * Option 1: Create Demand Receipt / Note (Unit Commercial Breakdown)
   */
  public async createReceiptDemand(
    data: {
      project_id: number;
      project_customer_id?: number;
      allocation_id?: number;
      customer_id: number;
      quotation_id?: number;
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
    const scope = await this.resolveDemandCustomerScope(
      Number(data.project_id),
      Number(data.customer_id),
      data.project_customer_id,
      data.allocation_id,
      data.quotation_id
    );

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

    const resolvedUnitNumber = data.unit_number || scope.allocation_code || null;
    const resolvedUnitType = data.unit_type || scope.allocation_name || null;
    const resolvedSize = data.carpet_area_sqft ?? scope.quantity_or_size ?? null;
    const resolvedCurrencyId = data.currency_id || scope.currency_id || 1;
    const itemTitle = resolvedUnitNumber ? `${resolvedUnitNumber} Payment Installment` : 'Demand Receipt Payment Installment';
    const itemDesc = resolvedUnitType || resolvedSize
      ? `Agreement & Milestone Payment for ${resolvedUnitType || 'Allocation'}${resolvedSize ? ` (${resolvedSize} ${scope.unit_symbol || ''})` : ''}`
      : 'Agreement & Milestone Payment Installment';

    const demandId = await this.demandRepo.create(
      {
        project_id: data.project_id,
        project_customer_id: scope.project_customer_id,
        allocation_id: scope.allocation_id,
        customer_id: data.customer_id,
        quotation_id: (scope.quotation_id || data.quotation_id || 0) as number,
        demand_type: 'receipt_demand',
        unit_number: resolvedUnitNumber,
        floor_number: data.floor_number || null,
        unit_type: resolvedUnitType,
        carpet_area_sqft: resolvedSize,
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
        currency_id: resolvedCurrencyId,
        reporting_period_from: data.reporting_period_from || null,
        reporting_period_to: data.reporting_period_to || null,
        remarks: data.remarks || 'Demand Receipt Note for Agreement & Milestone Stages',
        status: 'draft',
        created_by: userId || null,
      },
      [
        {
          item_name: itemTitle,
          description: itemDesc,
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
      description: `Created Demand Receipt Note${resolvedUnitNumber ? ` for ${resolvedUnitNumber}` : ''}, Now Pay: ${scope.currency_code || ''} ${nowPay}`,
    });

    const created = await this.demandRepo.findById(demandId);
    return created!;
  }

  /**
   * Option 2: Create Demand with Site Survey (Completed Work Items + Photographic Report)
   * Supports both With Survey (attached or newly created) and Without Survey (direct completed work demand).
   */
  public async createSurveyCompletionDemand(
    data: {
      project_id: number;
      project_customer_id?: number;
      allocation_id?: number;
      customer_id: number;
      quotation_id?: number;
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
      tax_name?: string;
      discount_type?: string;
      discount_percentage?: number;
      discount_amount?: number;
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

    const scope = await this.resolveDemandCustomerScope(
      Number(data.project_id),
      Number(data.customer_id),
      data.project_customer_id,
      data.allocation_id,
      data.quotation_id
    );

    // 1. Task verification & duplicate demand guard
    for (const it of data.items) {
      if (it.task_id) {
        const [taskRows]: any = await dbPool.query(
          `SELECT task_id, task_name, status, progress_percentage, project_id, actual_end_date FROM tasks WHERE task_id = ?`,
          [it.task_id]
        );
        if (taskRows.length > 0) {
          const task = taskRows[0];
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

          // Auto-mark completed for demanded task
          await dbPool.query(
            `UPDATE tasks SET status = 'completed', progress_percentage = 100, actual_end_date = COALESCE(actual_end_date, CURDATE()) WHERE task_id = ? AND (progress_percentage < 100 OR status != 'completed')`,
            [task.task_id]
          );
        }
      }
    }

    // 2. Resolve Site Survey: attach existing, create new, or none (Without Survey)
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
    } else if (data.survey && (data.survey.report_number || (data.survey.photos && data.survey.photos.length > 0))) {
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

    // 4. Resolve exact quotation financials (discount + tax matching quotation single source of truth)
    const [pRows]: any = await dbPool.query(
      `SELECT p.*, cur.currency_code, cur.symbol AS currency_symbol
       FROM projects p
       LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
       WHERE p.project_id = ?`,
      [data.project_id]
    );
    const project = pRows[0] || {};
    const curCode = project.currency_code || scope.currency_code || 'AED';
    const quotationId = scope.quotation_id || data.quotation_id || project.source_quotation_id;

    let calcFinancials = {
      gross_amount: basicVal,
      discount_amount: 0,
      discount_percentage: 0,
      discount_type: 'none',
      taxable_amount: basicVal,
      tax_amount: 0,
      cgst_amount: 0,
      sgst_amount: 0,
      igst_amount: 0,
      foreign_tax_amount: 0,
      grand_total: basicVal,
      tax_id: null as number | null,
      tax_type: curCode === 'AED' ? 'VAT' : 'GST',
      tax_name: curCode === 'AED' ? 'UAE VAT 5%' : 'GST',
      tax_rate: curCode === 'AED' ? 5.0 : 18.0,
    };

    if (quotationId) {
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
          eligibleGrossAmount: basicVal,
          currency: curCode,
        }) as any;
      }
    } else if (data.tax_percentage !== undefined && data.tax_percentage !== null || Number(data.discount_amount || 0) > 0 || Number(data.discount_percentage || 0) > 0) {
      const reqDiscType = data.discount_type || (Number(data.discount_percentage || 0) > 0 ? 'percentage' : (Number(data.discount_amount || 0) > 0 ? 'fixed' : 'none'));
      const reqDiscPct = Number(data.discount_percentage || 0);
      let discAmt = 0;
      if (reqDiscType === 'percentage' && reqDiscPct > 0) {
        discAmt = Math.round(((basicVal * reqDiscPct) / 100) * 100) / 100;
      } else if (Number(data.discount_amount || 0) > 0) {
        discAmt = Math.round(Number(data.discount_amount) * 100) / 100;
      }
      discAmt = Math.min(basicVal, Math.max(0, discAmt));
      const taxableAmt = Math.max(0, Math.round((basicVal - discAmt) * 100) / 100);
      const effDiscPct = basicVal > 0 ? Number(((discAmt / basicVal) * 100).toFixed(2)) : 0;
      const taxRate = Number(data.tax_percentage ?? (curCode === 'AED' ? 5.0 : 0));
      const taxAmt = Math.round(((taxableAmt * taxRate) / 100) * 100) / 100;
      calcFinancials = {
        gross_amount: basicVal,
        discount_amount: discAmt,
        discount_percentage: effDiscPct,
        discount_type: reqDiscType,
        taxable_amount: taxableAmt,
        tax_amount: taxAmt,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        foreign_tax_amount: curCode === 'AED' ? taxAmt : 0,
        grand_total: Math.round((taxableAmt + taxAmt) * 100) / 100,
        tax_id: null,
        tax_type: curCode === 'AED' ? 'VAT' : 'GST',
        tax_name: data.tax_name || (curCode === 'AED' ? 'UAE VAT 5%' : 'GST'),
        tax_rate: taxRate,
      };
    }

    // If user explicitly provided a discount on the demand when quotation had none, apply it cleanly
    if (quotationId && Number(calcFinancials.discount_amount || 0) === 0 && (Number(data.discount_amount || 0) > 0 || Number(data.discount_percentage || 0) > 0)) {
      const reqDiscPct = Number(data.discount_percentage || 0);
      const discAmt = Math.min(
        basicVal,
        data.discount_type === 'percentage' && reqDiscPct > 0
          ? Math.round(((basicVal * reqDiscPct) / 100) * 100) / 100
          : Math.round(Number(data.discount_amount || 0) * 100) / 100
      );
      if (discAmt > 0) {
        const taxableAmt = Math.max(0, Math.round((basicVal - discAmt) * 100) / 100);
        const taxRate = Number(calcFinancials.tax_rate || data.tax_percentage || 0);
        const taxAmt = Math.round(((taxableAmt * taxRate) / 100) * 100) / 100;
        calcFinancials.discount_amount = discAmt;
        calcFinancials.discount_percentage = basicVal > 0 ? Number(((discAmt / basicVal) * 100).toFixed(2)) : 0;
        calcFinancials.discount_type = data.discount_type || 'fixed';
        calcFinancials.taxable_amount = taxableAmt;
        calcFinancials.tax_amount = taxAmt;
        if (calcFinancials.cgst_amount > 0 || calcFinancials.sgst_amount > 0) {
          calcFinancials.cgst_amount = Math.round((taxAmt / 2) * 100) / 100;
          calcFinancials.sgst_amount = Math.round((taxAmt - calcFinancials.cgst_amount) * 100) / 100;
        } else if (calcFinancials.igst_amount > 0) {
          calcFinancials.igst_amount = taxAmt;
        }
        if (curCode === 'AED') calcFinancials.foreign_tax_amount = taxAmt;
        calcFinancials.grand_total = Math.round((taxableAmt + taxAmt) * 100) / 100;
      }
    }

    const gstAmt = (calcFinancials.cgst_amount || 0) + (calcFinancials.sgst_amount || 0) + (calcFinancials.igst_amount || 0);
    const foreignTax = calcFinancials.foreign_tax_amount || (curCode === 'AED' ? calcFinancials.tax_amount : 0);
    const totalTax = calcFinancials.tax_amount;
    const grandTotal = calcFinancials.grand_total;

    const prevPaid = Number(data.previously_paid_amount) || 0;
    const pendingBalance = Math.max(0, grandTotal - prevPaid);
    const nowPay = pendingBalance;

    // 5. Create Demand record with full discount & tax breakdown
    const demandId = await this.demandRepo.create(
      {
        project_id: data.project_id,
        project_customer_id: scope.project_customer_id,
        allocation_id: scope.allocation_id,
        customer_id: data.customer_id,
        quotation_id: quotationId || 0,
        unit_number: scope.allocation_code || null,
        unit_type: scope.allocation_name || null,
        discipline_id: data.discipline_id || null,
        survey_id: surveyId,
        demand_type: 'survey_completion_demand',
        basic_value: calcFinancials.gross_amount,
        discount_amount: calcFinancials.discount_amount,
        discount_percentage: calcFinancials.discount_percentage,
        taxable_amount: calcFinancials.taxable_amount,
        other_charges: 0,
        agreement_value: calcFinancials.gross_amount,
        stamp_duty: 0,
        registration_fee: 0,
        tax_percentage: calcFinancials.tax_rate,
        tax_name: calcFinancials.tax_name || (curCode === 'AED' ? 'UAE VAT 5%' : 'GST'),
        tax_type: calcFinancials.tax_type || (curCode === 'AED' ? 'VAT' : 'GST'),
        gst_tax_amount: gstAmt,
        foreign_tax_amount: foreignTax,
        total_tax_amount: totalTax,
        grand_total: grandTotal,
        previously_paid_amount: prevPaid,
        now_pay_amount: nowPay,
        pending_balance_amount: pendingBalance,
        currency_id: data.currency_id || project.currency_id || 1,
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
      description: `Created Survey Completion Demand #${demandId} with ${demandItems.length} items, Total: ${curCode} ${grandTotal}, Survey ID: ${surveyId || 'Without Survey'}`,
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
    const conn = await dbPool.getConnection();
    await conn.beginTransaction();
    try {
      const [lockRows] = await conn.query<RowDataPacket[]>(
        `SELECT demand_id, demand_number, invoice_id, status FROM discipline_demands WHERE demand_id = ? AND is_deleted = 0 FOR UPDATE`,
        [demandId]
      );
      if (!lockRows.length) throw Object.assign(new Error(`Demand #${demandId} not found`), { statusCode: 404 });
      if (lockRows[0].invoice_id) {
        throw Object.assign(
          new Error(`Demand #${lockRows[0].demand_number} is already invoiced (Invoice #${lockRows[0].invoice_id})`),
          { statusCode: 409 }
        );
      }
      if (lockRows[0].status === 'cancelled' || lockRows[0].status === 'rejected') {
        throw Object.assign(new Error(`Cannot invoice a ${lockRows[0].status} demand`), { statusCode: 400 });
      }

      const demand = await this.demandRepo.findById(demandId, conn);
      if (!demand) throw Object.assign(new Error(`Demand #${demandId} not found`), { statusCode: 404 });

      // Auto-generate invoice number
      const yearMonth = new Date().toISOString().slice(0, 7).replace('-', '');
      const prefix = `INV-DMD-${yearMonth}-`;
      const [invRows] = await conn.query<RowDataPacket[]>(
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
        const [qRows]: any = await conn.query(`SELECT * FROM quotations WHERE quotation_id = ?`, [demand.quotation_id]);
        if (qRows.length > 0) {
          quotation = qRows[0];
          const [taxRows]: any = await conn.query(
            `SELECT qt.*, t.cgst_percentage, t.sgst_percentage, t.is_split, t.country_id
             FROM quotation_taxes qt
             LEFT JOIN taxes t ON qt.tax_id = t.tax_id
             WHERE qt.quotation_id = ?`,
            [demand.quotation_id]
          );
          qTaxes = taxRows;
        }
      }

      const [custRows]: any = await conn.query(
        `SELECT c.*, cntry.country_code FROM customers c LEFT JOIN countries cntry ON c.country_id = cntry.country_id WHERE c.customer_id = ?`,
        [demand.customer_id]
      );
      const customer = custRows[0] || null;

      const [curRows]: any = await conn.query(
        `SELECT c.currency_code FROM currencies c WHERE c.currency_id = ?`,
        [demand.currency_id]
      );
      const demandCur = curRows[0]?.currency_code || quotation?.currency || 'AED';

      calcFinancials = InvoiceService.resolveQuotationFinancials({
        quotation,
        qTaxes,
        customer,
        eligibleGrossAmount: Number(demand.basic_value || 0),
        currency: demandCur,
      });

      // Preserve demand-level discount & tax when demand has explicit discount/tax (e.g. ad-hoc discount or no quotation)
      const dDisc = Number(demand.discount_amount || 0);
      const dTax = Number(demand.total_tax_amount || 0);
      const dRate = Number(demand.tax_percentage || 0);
      if ((!quotation && (dDisc > 0 || dTax > 0 || dRate > 0)) || (dDisc > 0 && Number(calcFinancials.discount_amount || 0) === 0)) {
        const gross = Number(demand.basic_value || 0);
        const disc = Math.min(gross, dDisc);
        const taxable = Math.max(0, Math.round((gross - disc) * 100) / 100);
        const effRate = dRate > 0 ? dRate : Number(calcFinancials.tax_rate || 0);
        const taxAmt = dTax > 0 && disc === Number(calcFinancials.discount_amount || 0)
          ? dTax
          : Math.round(((taxable * effRate) / 100) * 100) / 100;
        calcFinancials.gross_amount = gross;
        calcFinancials.discount_amount = disc;
        calcFinancials.discount_percentage = Number(demand.discount_percentage || (gross > 0 ? ((disc / gross) * 100).toFixed(2) : 0));
        calcFinancials.taxable_amount = taxable;
        calcFinancials.tax_rate = effRate;
        calcFinancials.tax_name = demand.tax_name || calcFinancials.tax_name;
        calcFinancials.tax_type = demand.tax_type || calcFinancials.tax_type;
        calcFinancials.tax_amount = taxAmt;
        calcFinancials.foreign_tax_amount = demandCur === 'AED' ? taxAmt : calcFinancials.foreign_tax_amount;
        calcFinancials.grand_total = Math.round((taxable + taxAmt) * 100) / 100;
      }

      const grossSubtotal = calcFinancials.gross_amount;
      const discountAmt = calcFinancials.discount_amount;
      const taxableSubtotal = calcFinancials.taxable_amount;
      const taxAmt = calcFinancials.tax_amount;
      const totalAmt = calcFinancials.grand_total;

      const allocationSnapshot = demand.allocation_code
        ? JSON.stringify({
          allocation_id: demand.allocation_id,
          allocation_code: demand.allocation_code,
          allocation_name: demand.allocation_name || null,
        })
        : null;

      const [invInsert]: any = await conn.query(
        `INSERT INTO invoices (
          invoice_number, customer_id, project_id, project_customer_id, allocation_id, allocation_snapshot,
          quotation_id, survey_id, demand_id, currency_id, tax_id, tax_type, tax_name, tax_rate,
          foreign_tax_amount, cgst_amount, sgst_amount, igst_amount, invoice_date, due_date,
          gross_amount, discount_amount, discount_percentage, taxable_amount, subtotal_amount, tax_amount, total_amount,
          tax_snapshot, invoice_type, status, created_by, approved_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          invoiceNumber,
          demand.customer_id,
          demand.project_id,
          demand.project_customer_id || null,
          demand.allocation_id || null,
          allocationSnapshot,
          quotation ? quotation.quotation_id : null,
          demand.survey_id || null,
          demandId,
          demand.currency_id,
          calcFinancials.tax_id,
          calcFinancials.tax_type,
          calcFinancials.tax_name,
          calcFinancials.tax_rate,
          calcFinancials.foreign_tax_amount,
          calcFinancials.cgst_amount,
          calcFinancials.sgst_amount,
          calcFinancials.igst_amount,
          new Date().toISOString().slice(0, 10),
          new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
          grossSubtotal,
          discountAmt,
          calcFinancials.discount_percentage,
          taxableSubtotal,
          taxableSubtotal,
          taxAmt,
          totalAmt,
          JSON.stringify(calcFinancials.tax_snapshot),
          'combined',
          'sent',
          userId || null,
          userId || null,
        ]
      );
      const invoiceId = invInsert.insertId;

      // Populate invoice_items strictly with demand items
      const invoiceItems: InvoiceItemRow[] = [];
      if (demand.items && demand.items.length > 0) {
        for (const itm of demand.items) {
          const itemGross = Number(itm.amount || 0);
          const itemDiscount = grossSubtotal > 0 ? discountAmt * (itemGross / grossSubtotal) : 0;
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
            cgst_amount: calcFinancials.cgst_amount > 0 ? Math.round(calcFinancials.cgst_amount * (itemGross / (grossSubtotal || 1)) * 100) / 100 : 0,
            sgst_amount: calcFinancials.sgst_amount > 0 ? Math.round(calcFinancials.sgst_amount * (itemGross / (grossSubtotal || 1)) * 100) / 100 : 0,
            igst_amount: calcFinancials.igst_amount > 0 ? Math.round(calcFinancials.igst_amount * (itemGross / (grossSubtotal || 1)) * 100) / 100 : 0,
            item_type: 'other',
            is_extra_work: 0,
            discipline_id: demand.discipline_id || null,
            task_id: itm.task_id || null,
            project_wbs_id: itm.wbs_id || null,
          });
        }
      } else {
        invoiceItems.push({
          description: `Installment Demand${demand.allocation_code ? ` (${demand.allocation_code})` : demand.unit_number ? ` for ${demand.unit_number}` : ''}`,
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

      for (const itm of invoiceItems) {
        await conn.query(
          `INSERT INTO invoice_items (invoice_id, description, amount, cost_amount, quantity, rate, tax_percentage, tax_amount, cgst_amount, sgst_amount, igst_amount, item_type, is_extra_work, discipline_id, task_id, project_wbs_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            invoiceId,
            itm.description,
            itm.amount,
            itm.cost_amount ?? itm.amount,
            itm.quantity || 1,
            itm.rate || itm.amount,
            itm.tax_percentage || 0,
            itm.tax_amount || 0,
            itm.cgst_amount || 0,
            itm.sgst_amount || 0,
            itm.igst_amount || 0,
            itm.item_type || 'other',
            itm.is_extra_work || 0,
            itm.discipline_id || null,
            itm.task_id || null,
            itm.project_wbs_id || null,
          ]
        );
      }

      await this.demandRepo.linkInvoice(demandId, invoiceId, conn);
      await conn.commit();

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
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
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
      project_customer_id: demand.project_customer_id || undefined,
      allocation_id: demand.allocation_id || undefined,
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
      description: `Recorded payment of ${receivedAmt} against Demand #${demand.demand_number}. Status: ${newStatus}`,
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

  public async getEligibleCompletedTasks(
    projectId: number,
    disciplineId?: number,
    allocationId?: number,
    quotationId?: number
  ): Promise<any[]> {
    return this.demandRepo.getEligibleCompletedTasks(projectId, disciplineId, allocationId, quotationId);
  }

  public async getProjectDemandSummary(projectId: number, projectCustomerId?: number): Promise<any> {
    return this.demandRepo.getProjectDemandSummary(projectId, projectCustomerId);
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
