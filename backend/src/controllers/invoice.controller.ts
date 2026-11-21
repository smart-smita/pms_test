import { Request, Response } from 'express';
import { InvoiceService } from '../services/invoice.service';
import { ProjectRepository } from '../repositories/project.repository';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { generateInvoicePDF } from '../utils/pdfGenerator';
import { renderDemandTaxInvoiceDoc } from '../utils/customerBillingPdf';
import { dbPool } from '../config/db';
import { RowDataPacket } from 'mysql2';
import PDFDocument from 'pdfkit';

export class InvoiceController {
  private svc = new InvoiceService();

  // ── Billing Schedules ──────────────────────────────────────────────────
  getSchedules = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const data = await this.svc.getSchedulesByProject(projectId);
      return sendSuccess(res, 'Billing schedules retrieved', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  generateSchedules = async (req: Request, res: Response) => {
    try {
      const projectId = req.params.projectId ? Number(req.params.projectId) : Number(req.body.project_id);
      if (!projectId) {
        return sendError(res, 'Project ID is required for generating billing schedules', [], 400);
      }
      const data = await this.svc.generateBillingSchedules({ ...req.body, project_id: projectId });
      return sendSuccess(res, 'Billing schedules generated successfully', data, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  // ── Monthly Completed Work ───────────────────────────────────────────────
  getCompletedWork = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const data = await this.svc.getCompletedWorkByProject(projectId);
      return sendSuccess(res, 'Completed work retrieved', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  submitCompletedWork = async (req: Request, res: Response) => {
    try {
      const { schedule_id, project_id, approved_amount } = req.body;
      if (!schedule_id || !project_id || approved_amount === undefined) {
        return sendError(res, 'Missing required fields', [], 400);
      }
      const id = await this.svc.submitCompletedWork(req.body);
      return sendSuccess(res, 'Completed work submitted successfully', { completed_work_id: id }, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  updateCompletedWorkStatus = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { status } = req.body;
      const userId = (req as any).user?.employee_id || 1;
      await this.svc.updateCompletedWorkStatus(id, status || 'approved', userId);
      return sendSuccess(res, `Completed work status updated to ${status || 'approved'}`);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  // ── Invoices ─────────────────────────────────────────────────────────────
  getInvoices = async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const roleName = user?.role_name || '';
      const roleId = user?.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;

      let allowedProjectIds: number[] | undefined = undefined;
      if (!isAdm && isMgr) {
        const projectRepo = new ProjectRepository();
        const projects = await projectRepo.findAll(undefined, undefined, user.employee_id);
        allowedProjectIds = projects.map(p => p.project_id);
      }

      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const moduleType = req.query.module_type ? String(req.query.module_type) : undefined;
      const status = req.query.status ? String(req.query.status) : undefined;
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;

      if (allowedProjectIds !== undefined && projectId && !allowedProjectIds.includes(projectId)) {
        return sendError(res, 'Forbidden: You do not have access to invoices for this project', [], 403);
      }

      const data = await this.svc.getInvoices(projectId, { module_type: moduleType, customer_id: customerId, status });
      const filtered = allowedProjectIds !== undefined
        ? data.filter(inv => inv.project_id && allowedProjectIds!.includes(inv.project_id))
        : data;
      return sendSuccess(res, 'Invoices retrieved', filtered);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  getInvoiceDetail = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      if (isNaN(id)) return sendError(res, 'Invalid invoice ID', [], 400);
      const data = await this.svc.getInvoiceById(id);
      if (!data) return sendError(res, 'Invoice not found', [], 404);

      const user = (req as any).user;
      const roleName = user?.role_name || '';
      const roleId = user?.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;

      if (!isAdm && isMgr && data.project_id) {
        const projectRepo = new ProjectRepository();
        const project = await projectRepo.findById(data.project_id, user.employee_id);
        if (!project) {
          return sendError(res, 'Forbidden: You do not have access to this invoice', [], 403);
        }
      }

      return sendSuccess(res, 'Invoice retrieved', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  getProjectCosts = async (req: Request, res: Response) => {
    try {
      const projectId = Number(req.params.projectId);
      if (!projectId || isNaN(projectId)) {
        return sendError(res, 'Invalid project ID', [], 400);
      }
      const data = await this.svc.getProjectCosts(projectId);
      return sendSuccess(res, 'Project costs retrieved successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  generateInvoice = async (req: Request, res: Response) => {
    try {
      const { items } = req.body;
      if (!items || !Array.isArray(items) || items.length === 0) {
        return sendError(res, 'Missing required fields (items array must contain at least one line item)', [], 400);
      }
      const userId = (req as any).user?.employee_id || 1;
      const data = await this.svc.generateInvoice({ ...req.body, created_by: userId });
      return sendSuccess(res, 'Invoice generated successfully', { invoice_id: data }, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  generateAdvancedInvoices = async (req: Request, res: Response) => {
    try {
      const { type, project_id, slab_ids, module_type, billing_period, due_date, items, event_key } = req.body;
      if (!project_id) {
        return sendError(res, 'project_id is required', [], 400);
      }
      const userId = (req as any).user?.employee_id || 1;
      const invoices = await this.svc.generateAdvancedInvoices({
        type: type || 'single',
        project_id: Number(project_id),
        slab_ids: Array.isArray(slab_ids) ? slab_ids.map(Number) : undefined,
        module_type,
        billing_period,
        due_date,
        items,
        user_id: userId,
        event_key,
      });
      return sendSuccess(res, 'Invoices processed successfully', invoices, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  approveInvoice = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      await this.svc.approveInvoice(id, userId);
      return sendSuccess(res, 'Invoice approved successfully');
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  cancelInvoice = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const { reason } = req.body;
      if (!reason) {
        return sendError(res, 'Cancellation reason is required', [], 400);
      }
      const userId = (req as any).user?.employee_id || 1;
      await this.svc.cancelInvoice(id, reason, userId);
      return sendSuccess(res, 'Invoice cancelled successfully');
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  // ── Invoice Payments ───────────────────────────────────────────────────────
  getPayments = async (req: Request, res: Response) => {
    try {
      const invoiceId = Number(req.params.id);
      const data = await this.svc.getPaymentsByInvoice(invoiceId);
      return sendSuccess(res, 'Invoice payments retrieved', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  addPayment = async (req: Request, res: Response) => {
    try {
      const invoiceId = Number(req.params.id);
      const { payment_date, amount, payment_method, reference_number } = req.body;
      if (!payment_date || amount === undefined) {
        return sendError(res, 'Missing required fields (payment_date, amount)', [], 400);
      }
      const data = await this.svc.addPayment({
        invoice_id: invoiceId,
        payment_date,
        amount,
        payment_method,
        reference_number
      });
      return sendSuccess(res, 'Payment added successfully', { payment_id: data }, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  downloadInvoicePDF = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const invoice = await this.svc.getInvoiceById(id);
      if (!invoice) return sendError(res, 'Invoice not found', [], 404);
      
      // Will pipe PDF directly to res
      await generateInvoicePDF(invoice, res);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  downloadDemandNotePDF = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const invoice = await this.svc.getInvoiceById(id);
      if (!invoice) return sendError(res, 'Invoice not found', [], 404);

      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const company: Record<string, string> = {};
      for (const r of rows) { company[r.setting_key] = r.setting_value; }

      const schedules = await this.svc.getSchedulesByProject(Number(invoice.project_id));

      const doc = new PDFDocument({ size: 'A4', margin: 40 });
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="DemandNote-${invoice.invoice_number || 'ODN'}.pdf"`);
      doc.pipe(res);
      renderDemandTaxInvoiceDoc(doc, invoice, schedules, company);
      doc.end();
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  // ── Phase 6: Draft Regeneration, Credit Notes & Revisions ─────────────
  regenerateDraftInvoice = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const data = await this.svc.regenerateDraftInvoice(id, userId);
      return sendSuccess(res, 'Draft invoice regenerated from source changes', data);
    } catch (e: any) {
      const statusCode = e.message?.includes('immutable') ? 403 : 400;
      return sendError(res, e.message, [], statusCode);
    }
  };

  createCreditNote = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const { reason, items } = req.body;
      const result = await this.svc.createCreditNote(id, { reason, items }, userId);
      return sendSuccess(res, 'Credit note issued successfully', result, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  createRevision = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const { reason } = req.body;
      const result = await this.svc.createRevision(id, { reason }, userId);
      return sendSuccess(res, 'Invoice revised successfully', result, 201);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  getInvoiceSources = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = await this.svc.getInvoiceSources(id);
      return sendSuccess(res, 'Invoice item sources retrieved', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  sendEmail = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ipAddress = req.ip;
      const { recipient_email, cc_emails, include_survey_report, subject, message } = req.body;

      const { EmailService } = await import('../services/email.service');
      const result = await EmailService.sendInvoiceEmail(
        id,
        { recipient_email, cc_emails, include_survey_report, subject, message },
        userId,
        ipAddress
      );

      return sendSuccess(res, result.message, result);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };
}
