import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
import { dbPool } from '../config/db';
import { ProjectAllocationService } from '../services/projectAllocation.service';
import { QuotationService } from '../services/quotation.service';
import { DemandService } from '../services/demand.service';
import { InvoiceService } from '../services/invoice.service';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';
import { generateDemandNotePDF, generateInvoicePDF } from '../utils/pdfGenerator';
import { generateCustomerReceiptVoucherPDF, generateCustomerStatementPDF } from '../utils/customerBillingPdf';

export class CustomerPortalController {
  private static getCustomerIdOrFail(req: AuthenticatedRequest): number {
    const custId = Number(req.user?.customer_id || 0);
    if (!custId) {
      const err: any = new Error('Forbidden: Valid Customer Portal session required');
      err.statusCode = 403;
      throw err;
    }
    return custId;
  }

  private static handleError(res: Response, err: any) {
    const status = err?.statusCode || 400;
    return res.status(status).json({ success: false, message: err?.message || 'Portal request failed' });
  }

  /**
   * GET /api/v1/portal/my-allocations
   * Lists both multiple-customer allocations and any single-customer projects belonging strictly to the logged-in customer.
   */
  async getMyAllocations(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);

      const [multiRows]: any = await dbPool.query(
        `SELECT pc.id AS project_customer_id, pc.project_id, pc.allocation_id, pc.status,
                pc.booking_date, pc.agreement_date, pc.agreement_value,
                p.project_code, p.project_name, p.status AS project_status, p.customer_management_type,
                cur.currency_code, cur.symbol AS currency_symbol,
                pa.allocation_code, pa.allocation_name, pa.quantity_or_size,
                COALESCE(mu.symbol, pa.unit_symbol, 'Unit') AS unit_symbol,
                COALESCE(ac.category_name, pa.category_label, 'Allocation') AS category_name,
                COALESCE((
                  SELECT SUM(CASE WHEN i.is_credit_note = 1 THEN -ABS(i.total_amount) ELSE i.total_amount END)
                  FROM invoices i WHERE i.project_customer_id = pc.id AND i.status != 'cancelled'
                ), 0) AS total_invoiced,
                COALESCE((
                  SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra
                  JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
                  WHERE crv.project_customer_id = pc.id AND COALESCE(crv.is_cancelled, 0) = 0
                ), 0) + COALESCE((
                  SELECT SUM(ip.amount) FROM invoice_payments ip
                  JOIN invoices inv ON ip.invoice_id = inv.invoice_id
                  WHERE inv.project_customer_id = pc.id AND ip.status = 'completed'
                ), 0) AS total_paid
         FROM project_customers pc
         JOIN projects p ON pc.project_id = p.project_id
         LEFT JOIN project_allocations pa ON pc.allocation_id = pa.id
         LEFT JOIN allocation_categories ac ON pa.category_id = ac.id
         LEFT JOIN measurement_units mu ON pa.unit_id = mu.unit_id
         LEFT JOIN currencies cur ON COALESCE(pc.currency_id, p.currency_id, 1) = cur.currency_id
         WHERE pc.customer_id = ? AND pc.is_deleted = 0 AND p.is_deleted = 0
         ORDER BY pc.id DESC`,
        [customerId]
      );

      const [singleProjects]: any = await dbPool.query(
        `SELECT p.project_id, p.project_code, p.project_name, p.status AS project_status,
                p.start_date, p.end_date, COALESCE(p.approved_quotation_value, p.budget_amount, 0) AS agreement_value,
                cur.currency_code, cur.symbol AS currency_symbol,
                COALESCE((
                  SELECT SUM(CASE WHEN i.is_credit_note = 1 THEN -ABS(i.total_amount) ELSE i.total_amount END)
                  FROM invoices i WHERE i.project_id = p.project_id AND i.customer_id = ? AND i.status != 'cancelled'
                ), 0) AS total_invoiced,
                COALESCE((
                  SELECT SUM(ra.allocated_amount) FROM receipt_allocations ra
                  JOIN customer_receipt_vouchers crv ON ra.receipt_id = crv.receipt_id
                  WHERE crv.project_id = p.project_id AND crv.customer_id = ? AND COALESCE(crv.is_cancelled, 0) = 0
                ), 0) + COALESCE((
                  SELECT SUM(ip.amount) FROM invoice_payments ip
                  JOIN invoices inv ON ip.invoice_id = inv.invoice_id
                  WHERE inv.project_id = p.project_id AND inv.customer_id = ? AND ip.status = 'completed'
                ), 0) AS total_paid
         FROM projects p
         LEFT JOIN currencies cur ON COALESCE(p.currency_id, 1) = cur.currency_id
         WHERE p.customer_id = ? AND p.customer_management_type = 'single_customer' AND p.is_deleted = 0
         ORDER BY p.project_id DESC`,
        [customerId, customerId, customerId, customerId]
      );

      res.json({
        success: true,
        data: {
          customer_id: customerId,
          allocations: multiRows.map((r: any) => ({
            ...r,
            agreement_value: Number(r.agreement_value || 0),
            total_invoiced: Math.max(0, Number(r.total_invoiced || 0)),
            total_paid: Number(r.total_paid || 0),
            outstanding_balance: Math.max(0, Number(r.total_invoiced || 0) - Number(r.total_paid || 0)),
          })),
          single_customer_projects: singleProjects.map((r: any) => ({
            ...r,
            agreement_value: Number(r.agreement_value || 0),
            total_invoiced: Math.max(0, Number(r.total_invoiced || 0)),
            total_paid: Number(r.total_paid || 0),
            outstanding_balance: Math.max(0, Number(r.total_invoiced || 0) - Number(r.total_paid || 0)),
          })),
        },
      });
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  /**
   * GET /api/v1/portal/allocations/:projectCustomerId
   */
  async getAllocationWorkspace(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const [rows]: any = await dbPool.query(
        `SELECT project_id, customer_id FROM project_customers WHERE id = ? AND is_deleted = 0`,
        [pcId]
      );
      if (rows.length === 0) return res.status(404).json({ success: false, message: 'Allocation not found' });
      if (Number(rows[0].customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: This allocation belongs to another customer' });
      }

      const workspace = await ProjectAllocationService.getCustomerWorkspace(rows[0].project_id, pcId);
      res.json({ success: true, data: workspace });
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  /**
   * GET /api/v1/portal/projects/:projectId (Single-Customer Project View for Customer Portal)
   */
  async getSingleProjectSummary(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const projectId = parseInt(req.params.projectId, 10);
      const [projRows]: any = await dbPool.query(
        `SELECT p.*, cur.currency_code, cur.symbol AS currency_symbol
         FROM projects p
         LEFT JOIN currencies cur ON COALESCE(p.currency_id, 1) = cur.currency_id
         WHERE p.project_id = ? AND p.customer_id = ? AND p.customer_management_type = 'single_customer' AND p.is_deleted = 0`,
        [projectId, customerId]
      );
      if (projRows.length === 0) {
        return res.status(403).json({ success: false, message: 'Forbidden: Project not accessible to your account' });
      }

      const [quotations]: any = await dbPool.query(
        `SELECT * FROM quotations WHERE project_id = ? AND customer_id = ? AND is_deleted = 0 ORDER BY quotation_id DESC`,
        [projectId, customerId]
      );
      const [slabs]: any = await dbPool.query(
        `SELECT ps.*, inv.invoice_id, inv.invoice_number, inv.status AS invoice_status
         FROM payment_slabs ps
         LEFT JOIN invoices inv ON (ps.id = inv.slab_id AND inv.status != 'cancelled')
         WHERE ps.project_id = ? AND COALESCE(ps.is_deleted, 0) = 0
         ORDER BY ps.sort_order ASC`,
        [projectId]
      );
      const [demands]: any = await dbPool.query(
        `SELECT * FROM discipline_demands WHERE project_id = ? AND customer_id = ? ORDER BY created_at DESC`,
        [projectId, customerId]
      );
      const [invoices]: any = await dbPool.query(
        `SELECT * FROM invoices WHERE project_id = ? AND customer_id = ? ORDER BY invoice_date DESC`,
        [projectId, customerId]
      );
      const [receipts]: any = await dbPool.query(
        `SELECT * FROM customer_receipt_vouchers WHERE project_id = ? AND customer_id = ? AND COALESCE(is_cancelled, 0) = 0 ORDER BY receipt_date DESC`,
        [projectId, customerId]
      );

      res.json({
        success: true,
        data: {
          project: projRows[0],
          quotations,
          slabs,
          demands,
          invoices,
          receipts,
        },
      });
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  // Scoped Document Downloads (Strict customer_id Ownership Verification)
  async downloadQuotationPdf(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const id = parseInt(req.params.id, 10);
      const quotation = await QuotationService.getById(id);
      if (Number(quotation.customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Quotation does not belong to you' });
      }
      await QuotationService.generatePdf(id, res);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  async downloadDemandPdf(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const id = parseInt(req.params.id, 10);
      const demand = await DemandService.getInstance().getDemandById(id);
      if (Number(demand.customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Demand note does not belong to you' });
      }
      await generateDemandNotePDF(demand, res);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  async downloadInvoicePdf(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const id = parseInt(req.params.id, 10);
      const invSvc = new InvoiceService();
      const invoice = await invSvc.getInvoiceById(id);
      if (!invoice) return res.status(404).json({ success: false, message: 'Invoice not found' });
      if (Number(invoice.customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Invoice does not belong to you' });
      }
      await generateInvoicePDF(invoice, res);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  async downloadReceiptPdf(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const id = parseInt(req.params.id, 10);
      const receipt = await ReceiptAllocationService.getReceiptById(id);
      if (!receipt) return res.status(404).json({ success: false, message: 'Receipt not found' });
      if (Number(receipt.customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Receipt does not belong to you' });
      }
      const [rows]: any = await dbPool.query(`SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`);
      const company: Record<string, string> = {};
      for (const r of rows) company[r.setting_key] = r.setting_value;
      generateCustomerReceiptVoucherPDF(receipt, company, res);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  async downloadLedgerPdf(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const [rows]: any = await dbPool.query(`SELECT project_id, customer_id FROM project_customers WHERE id = ? AND is_deleted = 0`, [pcId]);
      if (rows.length === 0) return res.status(404).json({ success: false, message: 'Allocation not found' });
      if (Number(rows[0].customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Ledger belongs to another customer' });
      }
      const statement = await ProjectAllocationService.getCustomerLedger(rows[0].project_id, pcId);
      const [sRows]: any = await dbPool.query(`SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`);
      const company: Record<string, string> = {};
      for (const r of sRows) company[r.setting_key] = r.setting_value;
      generateCustomerStatementPDF(statement, company, res);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }

  async downloadLedgerExcel(req: AuthenticatedRequest, res: Response) {
    try {
      const customerId = CustomerPortalController.getCustomerIdOrFail(req);
      const pcId = parseInt(req.params.projectCustomerId, 10);
      const [rows]: any = await dbPool.query(`SELECT project_id, customer_id FROM project_customers WHERE id = ? AND is_deleted = 0`, [pcId]);
      if (rows.length === 0) return res.status(404).json({ success: false, message: 'Allocation not found' });
      if (Number(rows[0].customer_id) !== customerId) {
        return res.status(403).json({ success: false, message: 'Forbidden: Ledger belongs to another customer' });
      }
      const { filename, content } = await ProjectAllocationService.exportCustomerLedgerExcel(rows[0].project_id, pcId);
      res.setHeader('Content-Type', 'application/vnd.ms-excel;charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(content);
    } catch (err) {
      CustomerPortalController.handleError(res, err);
    }
  }
}

