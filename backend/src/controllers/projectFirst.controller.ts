import { Request, Response } from 'express';
import { DisciplineAllocationService } from '../services/disciplineAllocation.service';
import { VendorQuotationService } from '../services/vendorQuotation.service';
import { DisciplinePlanService } from '../services/disciplinePlan.service';
import { ProjectFirstBillingService } from '../services/projectFirstBilling.service';
import { TaskActivityService } from '../services/taskActivity.service';
import {
  createDisciplineSchema,
  createAllocationSchema,
  createVendorQuotationSchema,
  createDisciplinePlanSchema,
  createVendorInvoiceFromQuotationSchema,
  recordVendorPaymentSchema,
} from '../validators/projectFirst.validator';

export class ProjectFirstController {
  // ── 1. Consolidated Overview ─────────────────────────────────────────
  static async getProjectOverview(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const data = await ProjectFirstBillingService.getConsolidatedProjectOverview(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  // ── 2. Disciplines & Work Ownership Allocations ──────────────────────
  static async getDisciplines(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const data = await DisciplineAllocationService.getProjectDisciplines(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createDiscipline(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const parsed = createDisciplineSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplineAllocationService.createDiscipline(projectId, parsed, userId, req.ip);
      res.status(201).json({ success: true, message: 'Discipline added to project', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  static async updateDiscipline(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplineAllocationService.updateDiscipline(projectId, id, req.body, userId, req.ip);
      res.json({ success: true, message: 'Discipline updated', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async createAllocation(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const parsed = createAllocationSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplineAllocationService.createAllocation(projectId, parsed, userId, req.ip);
      res.status(201).json({ success: true, message: 'Work ownership allocated', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  static async getBudgetRevisions(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const projectWbsId = req.query.project_wbs_id ? Number(req.query.project_wbs_id) : undefined;
      const data = await DisciplineAllocationService.getBudgetRevisions(projectId, projectWbsId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async requestBudgetRevision(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplineAllocationService.requestBudgetRevision(projectId, req.body, userId, req.ip);
      res.status(201).json({ success: true, message: 'Budget revision recorded', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async approveBudgetRevision(req: Request, res: Response) {
    try {
      const revisionId = Number(req.params.revisionId);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplineAllocationService.approveBudgetRevision(revisionId, userId, req.ip);
      res.json({ success: true, message: 'Budget revision approved', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async getDisciplineBudgetSummary(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const wbsId = Number(req.params.wbsId);
      const data = await DisciplineAllocationService.getDisciplineBudgetSummary(projectId, wbsId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async deleteAllocation(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const allocationId = Number(req.params.allocationId);
      const userId = (req as any).user?.employee_id;
      await DisciplineAllocationService.deleteAllocation(projectId, allocationId, userId, req.ip);
      res.json({ success: true, message: 'Allocation removed' });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  // ── 3. Vendor Quotations ─────────────────────────────────────────────
  static async listVendorQuotations(req: Request, res: Response) {
    try {
      const { project_id, vendor_id, project_wbs_id, status } = req.query;
      const data = await VendorQuotationService.list({
        project_id: project_id ? Number(project_id) : undefined,
        vendor_id: vendor_id ? Number(vendor_id) : undefined,
        project_wbs_id: project_wbs_id ? Number(project_wbs_id) : undefined,
        status: status as string,
      });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getVendorQuotationById(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const data = await VendorQuotationService.getById(id);
      if (!data) return res.status(404).json({ success: false, message: 'Vendor quotation not found' });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createVendorQuotation(req: Request, res: Response) {
    try {
      const parsed = createVendorQuotationSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const companyId = (req as any).user?.company_id || null;
      const data = await VendorQuotationService.create(parsed, userId, companyId, req.ip);
      res.status(201).json({ success: true, message: 'Vendor quotation created', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  static async updateVendorQuotationStatus(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const { status, reason } = req.body;
      const userId = (req as any).user?.employee_id;
      const data = await VendorQuotationService.updateStatus(id, status, userId, reason, req.ip);
      res.json({ success: true, message: `Vendor quotation ${status}`, data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async reviseVendorQuotation(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const data = await VendorQuotationService.createRevision(id, req.body, userId, req.ip);
      res.status(201).json({ success: true, message: 'Vendor quotation revision created', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  // ── 4. Discipline Plans, Vendor Slabs & 3-Level Progress ─────────────
  static async listPlans(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const data = await DisciplinePlanService.listPlans(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createPlan(req: Request, res: Response) {
    try {
      const parsed = createDisciplinePlanSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const companyId = (req as any).user?.company_id || null;
      const data = await DisciplinePlanService.createPlan(parsed, userId, companyId, req.ip);
      res.status(201).json({ success: true, message: 'Discipline plan created', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  static async saveSlabs(req: Request, res: Response) {
    try {
      const vendorQuotationId = Number(req.params.vendorQuotationId);
      const { slabs, plan_id } = req.body;
      const userId = (req as any).user?.employee_id;
      const data = await DisciplinePlanService.saveSlabsForQuotation(vendorQuotationId, slabs || [], plan_id, userId, req.ip);
      res.json({ success: true, message: 'Vendor payment slabs saved', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async achieveMilestone(req: Request, res: Response) {
    try {
      const slabId = Number(req.params.slabId);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplinePlanService.achieveMilestone(slabId, userId, req.ip);
      res.json({ success: true, message: 'Milestone marked achieved', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async approveSlabPayment(req: Request, res: Response) {
    try {
      const slabId = Number(req.params.slabId);
      const userId = (req as any).user?.employee_id;
      const data = await DisciplinePlanService.approveSlabForPayment(slabId, userId, req.ip);
      res.json({ success: true, message: 'Slab approved for payment', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async getProjectProgress(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const data = await DisciplinePlanService.getProjectProgress(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── 5. Vendor Invoices & Vendor Payments ─────────────────────────────
  static async listVendorInvoices(req: Request, res: Response) {
    try {
      const { project_id, vendor_id, vendor_quotation_id } = req.query;
      const data = await ProjectFirstBillingService.listVendorInvoices({
        project_id: project_id ? Number(project_id) : undefined,
        vendor_id: vendor_id ? Number(vendor_id) : undefined,
        vendor_quotation_id: vendor_quotation_id ? Number(vendor_quotation_id) : undefined,
      });
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createVendorInvoice(req: Request, res: Response) {
    try {
      const parsed = createVendorInvoiceFromQuotationSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const data = await ProjectFirstBillingService.createVendorInvoiceFromQuotation(parsed, userId, req.ip);
      res.status(201).json({ success: true, message: 'Vendor invoice created', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  static async verifyVendorInvoice(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const data = await ProjectFirstBillingService.verifyOrApproveInvoice(id, 'verify', userId, req.ip);
      res.json({ success: true, message: 'Vendor invoice verified', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async approveVendorInvoice(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const data = await ProjectFirstBillingService.verifyOrApproveInvoice(id, 'approve', userId, req.ip);
      res.json({ success: true, message: 'Vendor invoice approved', data });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async listVendorPayments(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const data = await ProjectFirstBillingService.listVendorPayments(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async recordVendorPayment(req: Request, res: Response) {
    try {
      const invoiceId = Number(req.params.invoiceId);
      const parsed = recordVendorPaymentSchema.parse(req.body);
      const userId = (req as any).user?.employee_id;
      const data = await ProjectFirstBillingService.recordVendorPayment(invoiceId, parsed, userId, req.ip);
      res.status(201).json({ success: true, message: 'Vendor payment recorded', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.issues?.[0]?.message || err.message });
    }
  }

  // ── 6. Project Activity Logs ─────────────────────────────────────────
  static async getProjectActivityLogs(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.projectId);
      const limit = req.query.limit ? Number(req.query.limit) : 100;
      const data = await TaskActivityService.getByProject(projectId, limit);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // ── 7. Vendor PDFs, Emails & Templates ───────────────────────────────
  static async downloadVendorQuotationPdf(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const vq = await VendorQuotationService.getById(id);
      if (!vq) return res.status(404).json({ success: false, message: 'Vendor quotation not found' });
      const { generateVendorQuotationPdfBuffer } = await import('../utils/projectFirstPdf');
      const buf = await generateVendorQuotationPdfBuffer(vq);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="vendor-quotation-${vq.quotation_number}.pdf"`);
      res.send(buf);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async downloadVendorInvoicePdf(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const list = await ProjectFirstBillingService.listVendorInvoices({});
      const inv = list.find((i: any) => i.vendor_invoice_id === id);
      if (!inv) return res.status(404).json({ success: false, message: 'Vendor invoice not found' });
      const { generateVendorInvoicePdfBuffer } = await import('../utils/projectFirstPdf');
      const buf = await generateVendorInvoicePdfBuffer(inv);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="vendor-invoice-${inv.invoice_number}.pdf"`);
      res.send(buf);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async downloadVendorPaymentPdf(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const { dbPool } = await import('../config/db');
      const [rows]: any = await dbPool.query(
        `SELECT vp.*, vi.invoice_number, vi.wbs_id, v.vendor_name, v.vendor_code,
                p.project_name, vq.quotation_number,
                COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
                cur.currency_code, cur.symbol AS currency_symbol,
                e.name AS authorized_by_name
         FROM vendor_payments vp
         LEFT JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
         LEFT JOIN vendors v ON vp.vendor_id = v.vendor_id
         LEFT JOIN projects p ON vi.project_id = p.project_id
         LEFT JOIN vendor_quotations vq ON vp.vendor_quotation_id = vq.id
         LEFT JOIN project_wbs pw ON vi.wbs_id = pw.id
         LEFT JOIN currencies cur ON vp.currency_id = cur.currency_id
         LEFT JOIN employees e ON vp.authorized_by = e.employee_id
         WHERE vp.payment_id = ?`,
        [id]
      );
      if (!rows.length) return res.status(404).json({ success: false, message: 'Vendor payment not found' });
      const { generateVendorPaymentVoucherPdfBuffer } = await import('../utils/projectFirstPdf');
      const buf = await generateVendorPaymentVoucherPdfBuffer(rows[0]);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="vendor-voucher-${rows[0].receipt_number}.pdf"`);
      res.send(buf);
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getVendorTemplates(_req: Request, res: Response) {
    try {
      const { dbPool } = await import('../config/db');
      const [quotationTemplates]: any = await dbPool.query(
        `SELECT * FROM quotation_format_templates WHERE template_scope <> 'customer' AND is_active = 1 ORDER BY id ASC`
      );
      const [invoiceTemplates]: any = await dbPool.query(
        `SELECT * FROM invoice_templates WHERE party_scope = 'vendor' AND is_active = 1 ORDER BY template_id ASC`
      );
      res.json({ success: true, data: { quotationTemplates, invoiceTemplates } });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
