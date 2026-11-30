import { InvoiceTemplateRepository, InvoiceTemplateRow, InvoiceNumberingRuleRow } from '../repositories/invoiceTemplate.repository';
import { InvoiceRepository } from '../repositories/invoice.repository';
import { CustomerReceiptVoucherRepository } from '../repositories/customerReceiptVoucher.repository';
import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';

export class InvoiceTemplateService {
  private repo = new InvoiceTemplateRepository();
  private invoiceRepo = new InvoiceRepository();
  private receiptRepo = new CustomerReceiptVoucherRepository();

  async getAllTemplates(filters?: { country_id?: number; module_type?: string; document_type?: string; is_active?: boolean }) {
    return this.repo.getAllTemplates(filters);
  }

  async getTemplateById(templateId: number) {
    const template = await this.repo.getTemplateById(templateId);
    if (!template) {
      throw new Error(`Invoice template ${templateId} not found`);
    }
    return template;
  }

  async resolveTemplate(countryId: number, moduleType?: string, documentType: string = 'invoice') {
    return this.repo.resolveTemplate(countryId, moduleType, documentType);
  }

  async createTemplate(data: Partial<InvoiceTemplateRow>, userId?: number) {
    if (!data.template_name || !data.country_id) {
      throw new Error('Template name and country are required');
    }
    return this.repo.createTemplate({
      ...data,
      created_by: userId || null
    });
  }

  async updateTemplate(templateId: number, data: Partial<InvoiceTemplateRow>) {
    return this.repo.updateTemplate(templateId, data);
  }

  async deleteTemplate(templateId: number) {
    return this.repo.deleteTemplate(templateId);
  }

  // ── Numbering Rules ────────────────────────────────────────────────────────

  async getAllNumberingRules() {
    return this.repo.getAllNumberingRules();
  }

  async saveNumberingRule(data: Partial<InvoiceNumberingRuleRow>) {
    if (!data.country_id || !data.prefix) {
      throw new Error('Country and prefix are required for numbering rules');
    }
    return this.repo.saveNumberingRule(data);
  }

  async generateInvoiceNumber(countryId: number, moduleType: string = 'all') {
    return this.repo.generateNextInvoiceNumber(countryId, moduleType);
  }

  /**
   * Generates a fully compiled live preview of an invoice rendered with a specific or resolved template
   */
  async getInvoiceLivePreview(invoiceId: number, overrideTemplateId?: number) {
    const invoice = await this.invoiceRepo.getInvoiceById(invoiceId);
    if (!invoice) {
      throw new Error(`Invoice ${invoiceId} not found`);
    }

    // 1. Fetch customer & country details
    let customerCountryId = 1;
    let customerDetails: any = null;
    if (invoice.customer_id) {
      const [custRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT c.*, co.country_name, co.country_code, co.currency_symbol, co.tax_id_label
         FROM customers c
         LEFT JOIN countries co ON c.country_id = co.country_id
         WHERE c.customer_id = ?`,
        [invoice.customer_id]
      );
      if (custRows.length > 0) {
        customerDetails = custRows[0];
        customerCountryId = customerDetails.country_id || 1;
      }
    }

    // 2. Resolve template
    let template: InvoiceTemplateRow | null = null;
    if (overrideTemplateId) {
      template = await this.repo.getTemplateById(overrideTemplateId);
    } else if (invoice.template_id) {
      template = await this.repo.getTemplateById(invoice.template_id);
    }

    if (!template) {
      template = await this.repo.resolveTemplate(customerCountryId, invoice.module_type || invoice.invoice_type || 'all');
    }

    // 3. Fallback warning check
    const hasConfiguredTemplate = Boolean(template);
    if (!template) {
      // Load fallback India or first active
      const allActive = await this.repo.getAllTemplates({ is_active: true });
      template = allActive.length > 0 ? allActive[0] : null;
    }

    // 4. Module items isolation check
    const rawItems = invoice.items || [];
    let filteredItems = rawItems;
    const modType = (invoice.module_type || invoice.invoice_type || '').toLowerCase();

    if (modType === 'labour') {
      filteredItems = rawItems.filter(it => it.item_type === 'labour' || (it as any).module_type === 'labour');
    } else if (modType === 'materials' || modType === 'material') {
      filteredItems = rawItems.filter(it => it.item_type === 'material' || (it.item_type as any) === 'materials' || (it as any).module_type === 'materials');
    } else if (modType === 'discipline' || modType === 'milestone') {
      // Milestone demand invoices or discipline invoices: include discipline, milestone, service, or anything not labour/material
      filteredItems = rawItems.filter(it => it.item_type !== 'labour' && it.item_type !== 'material' && (it.item_type as any) !== 'materials' && (it as any).module_type !== 'labour' && (it as any).module_type !== 'materials');
    }

    // Fallback: If filteredItems is empty but rawItems exist, retain them
    if (filteredItems.length === 0 && rawItems.length > 0) {
      filteredItems = rawItems;
    }

    // Fallback for milestone invoices without item rows: synthesize item from milestone/slab details
    if (filteredItems.length === 0 && Number(invoice.total_amount || invoice.subtotal_amount || 0) > 0) {
      filteredItems = [{
        description: invoice.milestone_name || invoice.slab_name || `Turnkey Scope Execution - ${invoice.invoice_number}`,
        quantity: 1,
        rate: Number(invoice.taxable_amount || invoice.subtotal_amount || invoice.total_amount),
        amount: Number(invoice.taxable_amount || invoice.subtotal_amount || invoice.total_amount),
        tax_percentage: Number(invoice.tax_rate || invoice.tax_percentage || 0),
        tax_amount: Number(invoice.tax_amount || 0),
        item_type: 'milestone'
      } as any];
    }

    // 5. Fetch matching site survey if available
    let matchingSurvey: any = null;
    try {
      const { SiteSurveyRepository } = await import('../repositories/siteSurvey.repository');
      matchingSurvey = await SiteSurveyRepository.getMatchingSurveyForProject(
        Number(invoice.project_id),
        invoice.survey_id ? Number(invoice.survey_id) : null,
        invoice.demand_id ? Number(invoice.demand_id) : null
      );
    } catch (err) {
      console.error('Error fetching matching site survey for invoice preview:', err);
    }

    return {
      invoice,
      customer: customerDetails,
      template,
      has_configured_template: hasConfiguredTemplate,
      filtered_items: filteredItems,
      tax_snapshot: typeof invoice.tax_snapshot === 'string' ? JSON.parse(invoice.tax_snapshot) : invoice.tax_snapshot,
      allocation_snapshot: typeof invoice.allocation_snapshot === 'string' ? JSON.parse(invoice.allocation_snapshot) : invoice.allocation_snapshot,
      matching_survey: matchingSurvey
    };
  }

  /**
   * Generates a fully compiled live preview of a Demand Note rendered with a specific or resolved country demand template
   */
  async getDemandLivePreview(demandId: number, overrideTemplateId?: number) {
    const [demandRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT d.*, p.project_name, p.project_code, p.country_id AS project_country_id,
              c.customer_name, c.email AS customer_email, c.contact_number AS customer_phone, c.address AS customer_address,
              c.country_id AS customer_country_id, co.country_name, co.country_code, co.tax_id_label,
              cur.currency_code, cur.symbol AS currency_symbol
       FROM discipline_demands d
       LEFT JOIN projects p ON d.project_id = p.project_id
       LEFT JOIN customers c ON d.customer_id = c.customer_id
       LEFT JOIN countries co ON c.country_id = co.country_id
       LEFT JOIN currencies cur ON d.currency_id = cur.currency_id
       WHERE d.demand_id = ?`,
      [demandId]
    );

    if (demandRows.length === 0) {
      throw new Error(`Demand note ${demandId} not found`);
    }

    const demand = demandRows[0];

    // Fetch demand line items
    const [items] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM discipline_demand_items WHERE demand_id = ? ORDER BY item_id ASC`,
      [demandId]
    );

    // Resolve template
    const countryId = demand.customer_country_id || demand.project_country_id || 1;
    let template: InvoiceTemplateRow | null = null;
    if (overrideTemplateId) {
      template = await this.repo.getTemplateById(overrideTemplateId);
    }

    if (!template) {
      template = await this.repo.resolveTemplate(countryId, 'discipline', 'demand');
    }
    if (!template) {
      const allDemandTmpl = await this.repo.getAllTemplates({ document_type: 'demand', is_active: true });
      template = allDemandTmpl.length > 0 ? allDemandTmpl[0] : null;
    }
    const hasConfiguredTemplate = Boolean(template);
    if (!template) {
      const allActive = await this.repo.getAllTemplates({ is_active: true });
      template = allActive.length > 0 ? allActive[0] : null;
    }

    // Fetch site survey if linked
    let matchingSurvey: any = null;
    if (demand.survey_id) {
      try {
        const { SiteSurveyRepository } = await import('../repositories/siteSurvey.repository');
        matchingSurvey = await SiteSurveyRepository.getById(Number(demand.survey_id));
      } catch (err) {
        console.error('Error fetching site survey for demand preview:', err);
      }
    }

    return {
      demand,
      items,
      customer: {
        customer_name: demand.customer_name,
        customer_address: demand.customer_address,
        customer_email: demand.customer_email,
        customer_phone: demand.customer_phone,
        tax_id_label: demand.tax_id_label,
        country_name: demand.country_name,
        country_code: demand.country_code,
      },
      template,
      has_configured_template: hasConfiguredTemplate,
      matching_survey: matchingSurvey
    };
  }

  /**
   * Generates a fully compiled live preview of a Receipt Voucher rendered with a specific or resolved country receipt template
   */
  async getReceiptLivePreview(receiptId: number, overrideTemplateId?: number) {
    const receipt = await this.receiptRepo.getById(receiptId);
    if (!receipt) {
      throw new Error(`Receipt voucher ${receiptId} not found`);
    }

    let countryId = 1;
    if ((receipt as any).customer_country_id) {
      countryId = (receipt as any).customer_country_id;
    } else if ((receipt as any).pc_project_id || (receipt as any).project_id) {
      const [projRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT country_id FROM projects WHERE project_id = ?`,
        [(receipt as any).pc_project_id || (receipt as any).project_id]
      );
      if (projRows.length > 0 && projRows[0].country_id) {
        countryId = projRows[0].country_id;
      }
    }

    let template: InvoiceTemplateRow | null = null;
    if (overrideTemplateId) {
      template = await this.repo.getTemplateById(overrideTemplateId);
    }
    if (!template) {
      template = await this.repo.resolveTemplate(countryId, 'all', 'receipt');
    }
    if (!template) {
      const allReceiptTmpl = await this.repo.getAllTemplates({ document_type: 'receipt', is_active: true });
      template = allReceiptTmpl.length > 0 ? allReceiptTmpl[0] : null;
    }
    const hasConfiguredTemplate = Boolean(template);
    if (!template) {
      const allActive = await this.repo.getAllTemplates({ is_active: true });
      template = allActive.length > 0 ? allActive[0] : null;
    }

    let settledInvoices: any[] = [];
    try {
      const [invRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT inv.invoice_id, inv.invoice_number, inv.invoice_date, inv.total_amount,
                pra.allocated_amount, pra.tds_amount
         FROM project_receipt_allocations pra
         JOIN invoices inv ON pra.invoice_id = inv.invoice_id
         WHERE pra.receipt_id = ?`,
        [receiptId]
      );
      settledInvoices = invRows;
    } catch (e) {
      // fallback
    }

    return {
      receipt,
      template,
      has_configured_template: hasConfiguredTemplate,
      settled_invoices: settledInvoices
    };
  }

  async getCountries() {
    const [rows] = await dbPool.query('SELECT * FROM countries WHERE status = 1 ORDER BY country_name ASC');
    return rows;
  }
}
