import { Request, Response } from 'express';
import { CustomerPaymentScheduleRepository } from '../repositories/customerPaymentSchedule.repository';
import { CustomerReceiptVoucherRepository } from '../repositories/customerReceiptVoucher.repository';
import { ProjectCustomerRepository } from '../repositories/projectCustomer.repository';
import { ProjectAllocationService } from '../services/projectAllocation.service';
import { isCustomerPortalUser } from '../middleware/projectAccess.middleware';
import { dbPool } from '../config/db';
import { generateCustomerReceiptVoucherPDF, generateCustomerStatementPDF } from '../utils/customerBillingPdf';

const schedRepo = new CustomerPaymentScheduleRepository();
const receiptRepo = new CustomerReceiptVoucherRepository();
const pcRepo = new ProjectCustomerRepository();

export class CustomerBillingController {
  // ── Payment Schedules ──────────────────────────────────────────────────
  async getSchedulesByProjectCustomer(req: Request, res: Response) {
    try {
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const schedules = await schedRepo.getByProjectCustomerId(pcId);
      res.json({ success: true, data: schedules });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async getSchedulesByProject(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const schedules = await schedRepo.getByProjectId(projectId);
      res.json({ success: true, data: schedules });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async generateDefaultMilestones(req: Request, res: Response) {
    try {
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const pc = await pcRepo.getById(pcId);
      if (!pc) return res.status(404).json({ success: false, message: 'Project customer allotment not found' });

      const av = Number(pc.agreement_value || 0);
      if (av <= 0) {
        return res.status(400).json({ success: false, message: 'Agreement value must be greater than 0 before generating milestones' });
      }

      await schedRepo.generateDefaultMilestones(pcId, av);
      const generated = await schedRepo.getByProjectCustomerId(pcId);
      res.status(201).json({ success: true, data: generated });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── Receipt Vouchers ───────────────────────────────────────────────────
  async getReceiptsByInvoice(req: Request, res: Response) {
    try {
      const invoiceId = parseInt(req.params.invoiceId, 10);
      const receipts = await receiptRepo.getByInvoiceId(invoiceId);
      res.json({ success: true, data: receipts });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async getReceiptById(req: Request, res: Response) {
    try {
      const receiptId = parseInt(req.params.id, 10);
      const receipt = await receiptRepo.getById(receiptId);
      if (!receipt) return res.status(404).json({ success: false, message: 'Receipt not found' });
      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number((receipt as any).customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This receipt belongs to another customer.' });
      }
      res.json({ success: true, data: receipt });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async downloadReceiptPdf(req: Request, res: Response) {
    try {
      const receiptId = parseInt(req.params.id, 10);
      const receipt = await receiptRepo.getById(receiptId);
      if (!receipt) return res.status(404).json({ success: false, message: 'Receipt not found' });
      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number((receipt as any).customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This receipt belongs to another customer.' });
      }

      const [rows]: any = await dbPool.query(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const company: Record<string, string> = {};
      for (const r of rows) { company[r.setting_key] = r.setting_value; }

      // Attach requested or resolved country receipt template if available
      try {
        const { InvoiceTemplateRepository } = await import('../repositories/invoiceTemplate.repository');
        const tmplRepo = new InvoiceTemplateRepository();
        const requestedTplId = req.query.template_id ? Number(req.query.template_id) : 0;
        let tmpl = requestedTplId > 0 ? await tmplRepo.getTemplateById(requestedTplId) : null;
        if (!tmpl) {
          const countryId = (receipt as any).customer_country_id || 1;
          tmpl = await tmplRepo.resolveTemplate(countryId, 'all', 'receipt');
        }
        if (tmpl) {
          (receipt as any).template = tmpl;
        }
      } catch (e) {
        // ignore fallback
      }

      generateCustomerReceiptVoucherPDF(receipt, company, res);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async createReceiptVoucher(req: Request, res: Response) {
    try {
      const invoiceId = parseInt(req.params.invoiceId, 10);
      let {
        project_customer_id, receipt_date, payment_mode,
        instrument_reference, bank_name, amount_towards_av,
        amount_towards_gst, remarks, clearance_status
      } = req.body;

      if (!project_customer_id) {
        const [invRows]: any = await dbPool.query(
          `SELECT project_id, customer_id FROM invoices WHERE invoice_id = ?`,
          [invoiceId]
        );
        if (invRows.length > 0) {
          const [pcRows]: any = await dbPool.query(
            `SELECT id FROM project_customers WHERE project_id = ? AND customer_id = ? LIMIT 1`,
            [invRows[0].project_id, invRows[0].customer_id]
          );
          if (pcRows.length > 0) {
            project_customer_id = pcRows[0].id;
          } else {
            const [ins]: any = await dbPool.query(
              `INSERT INTO project_customers (project_id, customer_id, unit_number, allocated_area_sqft, ownership_percentage, agreement_value, is_primary_billing_contact, status)
               VALUES (?, ?, 'Main', 0, 100, 0, 1, 'active')`,
              [invRows[0].project_id, invRows[0].customer_id]
            );
            project_customer_id = ins.insertId;
          }
        }
      }

      if (!project_customer_id || !receipt_date || !payment_mode || !instrument_reference || !bank_name) {
        return res.status(400).json({
          success: false,
          message: 'receipt_date, payment_mode, instrument_reference, and bank_name are required'
        });
      }

      const userId = (req as any).user?.employee_id || null;

      const created = await receiptRepo.create({
        invoice_id: invoiceId,
        project_customer_id: Number(project_customer_id),
        receipt_date,
        payment_mode,
        instrument_reference,
        bank_name,
        amount_towards_av: Number(amount_towards_av || 0),
        amount_towards_gst: Number(amount_towards_gst || 0),
        authorised_signatory_id: userId,
        remarks,
        clearance_status
      });

      res.status(201).json({ success: true, data: created });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── Statement of Account ───────────────────────────────────────────────
  async getStatementOfAccount(req: Request, res: Response) {
    try {
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const statement = await receiptRepo.getCustomerStatementOfAccount(pcId);
      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number(statement?.customer?.customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This statement belongs to another customer.' });
      }
      res.json({ success: true, data: statement });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async downloadStatementPdf(req: Request, res: Response) {
    try {
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const statement = await receiptRepo.getCustomerStatementOfAccount(pcId);
      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number(statement?.customer?.customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This statement belongs to another customer.' });
      }

      const [rows]: any = await dbPool.query(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const company: Record<string, string> = {};
      for (const r of rows) { company[r.setting_key] = r.setting_value; }

      generateCustomerStatementPDF(statement, company, res);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async downloadProjectStatementPdf(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = req.query.project_customer_id ? parseInt(String(req.query.project_customer_id), 10) : undefined;
      const user = (req as any).user;

      if (projectCustomerId) {
        const statement = await ProjectAllocationService.getCustomerLedger(projectId, projectCustomerId);
        if (isCustomerPortalUser(user) && Number(statement?.customer?.customer_id) !== Number(user?.customer_id || 0)) {
          return res.status(403).json({ success: false, message: 'Forbidden: This statement belongs to another customer.' });
        }
        const [rows]: any = await dbPool.query(`SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`);
        const company: Record<string, string> = {};
        for (const r of rows) company[r.setting_key] = r.setting_value;
        return generateCustomerStatementPDF(statement, company, res);
      }

      const [projRows]: any = await dbPool.query(
        `SELECT p.*, cur.currency_code, cur.symbol AS currency_symbol,
                c.customer_name, c.customer_code, c.email, c.contact_number, c.address
         FROM projects p
         LEFT JOIN customers c ON p.customer_id = c.customer_id
         LEFT JOIN currencies cur ON p.currency_id = cur.currency_id
         WHERE p.project_id = ?`,
        [projectId]
      );
      if (projRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Project not found' });
      }
      const proj = projRows[0];

      // For customer portal on multi-customer project without ?project_customer_id, auto-filter by their customer_id
      const portalCustomerFilter = isCustomerPortalUser(user) ? Number(user?.customer_id || 0) : undefined;

      const [invoices]: any = await dbPool.query(
        `SELECT i.invoice_id, i.invoice_number, i.invoice_date, i.subtotal_amount, i.tax_amount, i.total_amount, i.status, i.is_credit_note,
                COALESCE((SELECT SUM(ip.amount) FROM invoice_payments ip WHERE ip.invoice_id = i.invoice_id AND ip.status = 'completed'), 0) +
                COALESCE((SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id WHERE ra.invoice_id = i.invoice_id AND COALESCE(crv.is_cancelled, 0) = 0), 0) AS paid_amount
         FROM invoices i
         WHERE i.project_id = ? AND i.status != 'cancelled' ${portalCustomerFilter ? 'AND i.customer_id = ?' : ''}
         ORDER BY i.invoice_date ASC, i.invoice_id ASC`,
        portalCustomerFilter ? [projectId, portalCustomerFilter] : [projectId]
      );

      const [receipts]: any = await dbPool.query(
        `SELECT receipt_id, receipt_number, receipt_date, payment_mode, instrument_reference, bank_name,
                total_amount_received, allocated_amount AS total_allocated, clearance_status, is_cancelled
         FROM customer_receipt_vouchers
         WHERE project_id = ? AND COALESCE(is_cancelled, 0) = 0 ${portalCustomerFilter ? 'AND customer_id = ?' : ''}
         ORDER BY receipt_date ASC, receipt_id ASC`,
        portalCustomerFilter ? [projectId, portalCustomerFilter] : [projectId]
      );

      const totalBilled = invoices.reduce(
        (sum: number, i: any) => sum + (Number(i.is_credit_note) === 1 ? -Math.abs(Number(i.total_amount || 0)) : Number(i.total_amount || 0)),
        0
      );
      const totalCollected = receipts
        .filter((r: any) => r.clearance_status === 'realised' || r.clearance_status === 'cleared' || !r.clearance_status)
        .reduce((sum: number, r: any) => sum + Number(r.total_amount_received || 0), 0);
      const balance = Math.max(0, totalBilled - totalCollected);

      const statement = {
        customer: {
          customer_name: proj.customer_name || (proj.customer_management_type === 'multiple_customers' ? 'All Project Customers (Consolidated)' : 'Client'),
          unit_number: proj.project_code || `PRJ-${projectId}`,
          project_name: proj.project_name,
          currency_code: proj.currency_code || 'AED',
          currency_symbol: proj.currency_symbol || proj.currency_code || 'AED',
        },
        summary: {
          agreement_value: Number(proj.approved_quotation_value || proj.budget_amount || totalBilled),
          total_billed: totalBilled,
          total_av_billed: invoices.reduce((sum: number, i: any) => sum + Number(i.subtotal_amount || 0), 0),
          grand_total_collected: totalCollected,
          balance_receivable: balance,
          percentage_paid: totalBilled > 0 ? Math.min(100, Math.round((totalCollected / totalBilled) * 100)) : 0,
        },
        invoices,
        receipts,
        tdsCredits: [],
      };

      const [rows]: any = await dbPool.query(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const company: Record<string, string> = {};
      for (const r of rows) { company[r.setting_key] = r.setting_value; }

      generateCustomerStatementPDF(statement, company, res);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── TDS 194-IA Credit Recording ────────────────────────────────────────
  async addTdsCredit(req: Request, res: Response) {
    try {
      const { invoice_id, project_customer_id, tds_amount, challan_bsr_code, challan_date, form_16b_ack_no } = req.body;
      if (!invoice_id || !project_customer_id || !tds_amount) {
        return res.status(400).json({ success: false, message: 'invoice_id, project_customer_id, tds_amount are required' });
      }

      const [resHeader]: any = await dbPool.query(
        `INSERT INTO customer_tds_credits (
           invoice_id, project_customer_id, tds_amount, challan_bsr_code, challan_date, form_16b_ack_no, status
         ) VALUES (?, ?, ?, ?, ?, ?, 'claimed_by_customer')`,
        [invoice_id, project_customer_id, Number(tds_amount), challan_bsr_code || null, challan_date || null, form_16b_ack_no || null]
      );

      res.status(201).json({ success: true, id: resHeader.insertId, message: 'TDS credit logged successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── Multi-Customer Bulk Completed-Work Invoicing ────────────────────────
  generateBatchCompletedWorkInvoices = async (req: Request, res: Response) => {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const {
        project_id,
        scope_title,
        description,
        invoice_date,
        due_date,
        total_work_amount,
        customer_allocations
      } = req.body;

      if (!project_id || !Array.isArray(customer_allocations) || customer_allocations.length === 0) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: 'project_id and customer_allocations array are required' });
      }

      // Fetch project
      const [projRows]: any = await conn.query(
        `SELECT project_id, project_code, project_name, currency_id FROM projects WHERE project_id = ?`,
        [project_id]
      );
      if (projRows.length === 0) {
        await conn.rollback();
        return res.status(404).json({ success: false, message: 'Project not found' });
      }
      const project = projRows[0];
      const currencyId = project.currency_id || 2; // Default to AED (id 2) or INR (1)

      const invDate = invoice_date || new Date().toISOString().slice(0, 10);
      const dueDateVal = due_date || new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10);

      const createdInvoices: any[] = [];

      for (let i = 0; i < customer_allocations.length; i++) {
        const item = customer_allocations[i];
        const custAmount = Number(item.amount) || 0;
        if (custAmount <= 0) continue; // skip non-allocated or 0 amount

        const taxPct = Number(item.tax_percentage) || 0;
        const taxAmt = Math.round((custAmount * taxPct) / 100 * 100) / 100;
        const totalAmt = Math.round((custAmount + taxAmt) * 100) / 100;

        const randomSuffix = Math.floor(1000 + Math.random() * 9000);
        const cleanCode = (item.unit_code || `UNIT${i + 1}`).replace(/[^A-Za-z0-9_-]/g, '');
        const invNum = `INV-MC-${project.project_code || project_id}-${cleanCode}-${randomSuffix}`;

        const [invRes]: any = await conn.query(
          `INSERT INTO invoices (
            invoice_number, customer_id, project_id, project_customer_id, allocation_id,
            currency_id, tax_id, invoice_date, due_date,
            subtotal_amount, gross_amount, taxable_amount, tax_amount, total_amount,
            status, extra_reason
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'sent', ?)`,
          [
            invNum,
            item.customer_id,
            project_id,
            item.project_customer_id || null,
            item.allocation_id || null,
            currencyId,
            item.tax_id || null,
            invDate,
            dueDateVal,
            custAmount,
            custAmount,
            custAmount,
            taxAmt,
            totalAmt,
            description ? `${scope_title ? scope_title + ': ' : ''}${description}` : `Completed work demand for ${item.unit_code || 'Unit'}`
          ]
        );
        const newInvoiceId = invRes.insertId;

        // Line item
        const itemDesc = `${scope_title || 'Completed Project Work Scope'} (${item.unit_code ? item.unit_code + ' - ' : ''}${item.unit_type || 'Allocation'})`;
        await conn.query(
          `INSERT INTO invoice_items (
            invoice_id, description, quantity, unit, rate, amount, tax_percentage, tax_amount
          ) VALUES (?, ?, 1.00, 'Scope', ?, ?, ?, ?)`,
          [
            newInvoiceId,
            itemDesc,
            custAmount,
            custAmount,
            taxPct,
            taxAmt
          ]
        );

        createdInvoices.push({
          invoice_id: newInvoiceId,
          invoice_number: invNum,
          customer_id: item.customer_id,
          unit_code: item.unit_code,
          unit_type: item.unit_type,
          subtotal: custAmount,
          tax_amount: taxAmt,
          total_amount: totalAmt
        });
      }

      await conn.commit();
      return res.status(201).json({
        success: true,
        message: `Successfully generated ${createdInvoices.length} invoices for completed project work`,
        count: createdInvoices.length,
        total_invoiced: createdInvoices.reduce((s, it) => s + it.subtotal, 0),
        invoices: createdInvoices
      });
    } catch (err: any) {
      await conn.rollback();
      return res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  };
}
