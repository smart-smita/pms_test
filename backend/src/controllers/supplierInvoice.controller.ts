import { Request, Response } from 'express';
import { SupplierInvoiceService } from '../services/supplierInvoice.service';
import { generateSupplierInvoicePDF, generateSupplierInvoicePDFBuffer } from '../utils/supplierInvoicePdf';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class SupplierInvoiceController {
  private svc = new SupplierInvoiceService();

  getAll = async (req: Request, res: Response) => {
    try {
      const { vendor_id, po_id, project_id, payment_status, search } = req.query;
      const data = await this.svc.getAll({
        vendor_id: vendor_id ? Number(vendor_id) : undefined,
        po_id: po_id ? Number(po_id) : undefined,
        project_id: project_id ? Number(project_id) : undefined,
        payment_status: payment_status as string,
        search: search as string,
      });
      return sendSuccess(res, 'Supplier invoices retrieved successfully', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = await this.svc.getById(id);
      return sendSuccess(res, 'Supplier invoice details retrieved', data);
    } catch (err: any) {
      const status = err.message?.includes('not found') ? 404 : 500;
      return sendError(res, err.message, [], status);
    }
  };

  getPoDetailsForInvoice = async (req: Request, res: Response) => {
    try {
      const poId = Number(req.params.poId);
      const data = await this.svc.getPoDetailsForInvoice(poId);
      return sendSuccess(res, 'PO details for supplier invoice retrieved', data);
    } catch (err: any) {
      const status = err.message?.includes('not found') ? 404 : 500;
      return sendError(res, err.message, [], status);
    }
  };

  getProjectTaxes = async (req: Request, res: Response) => {
    try {
      const projectId = Number(req.params.projectId);
      const data = await this.svc.getProjectTaxes(projectId);
      return sendSuccess(res, 'Project taxes retrieved successfully', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  calculate = async (req: Request, res: Response) => {
    try {
      const calc = this.svc.calculateInvoice(req.body);
      return sendSuccess(res, 'Invoice amounts calculated successfully', calc);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  };

  create = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const result = await this.svc.createInvoice(req.body, userId, ip);
      return sendSuccess(res, 'Supplier invoice created successfully', result, 201);
    } catch (err: any) {
      const statusCode = err.statusCode || (err.message?.includes('already exists') ? 409 : 400);
      return sendError(res, err.message, [], statusCode);
    }
  };

  update = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const result = await this.svc.updateInvoice(id, req.body, userId, ip);
      return sendSuccess(res, 'Supplier invoice updated successfully', result);
    } catch (err: any) {
      const statusCode = err.statusCode || 400;
      return sendError(res, err.message, [], statusCode);
    }
  };

  cancel = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const { reason } = req.body;
      const result = await this.svc.cancelInvoice(id, userId, reason, ip);
      return sendSuccess(res, result.message, result);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  };

  downloadPdf = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const invoice = await this.svc.getById(id);
      if (!invoice) return sendError(res, 'Supplier invoice not found', [], 404);

      const { SupplierInvoiceRepository } = await import('../repositories/supplierInvoice.repository');
      const company = await new SupplierInvoiceRepository().getCompanySettings();

      await generateSupplierInvoicePDF(invoice, company, res);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  previewPdf = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const invoice = await this.svc.getById(id);
      if (!invoice) return sendError(res, 'Supplier invoice not found', [], 404);

      const { SupplierInvoiceRepository } = await import('../repositories/supplierInvoice.repository');
      const company = await new SupplierInvoiceRepository().getCompanySettings();

      const pdfBuffer = await generateSupplierInvoicePDFBuffer(invoice, company);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `inline; filename="Preview-Supplier-Invoice-${invoice.invoice_number}.pdf"`);
      return res.send(pdfBuffer);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  sendEmail = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const { recipient_email, subject, message } = req.body;

      const result = await this.svc.sendInvoiceEmail(
        id,
        { recipient_email, subject, message },
        userId,
        ip
      );

      return sendSuccess(res, result.message, result);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  };

  resendEmail = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const { recipient_email, subject, message } = req.body;

      // Resends to supplier without modifying or duplicating invoice record
      const result = await this.svc.sendInvoiceEmail(
        id,
        { recipient_email, subject, message },
        userId,
        ip
      );

      return sendSuccess(res, `Invoice re-dispatched successfully: ${result.message}`, result);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  };

  getEmailHistory = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = await this.svc.getEmailHistory(id);
      return sendSuccess(res, 'Invoice email history retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  getPayments = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const data = await this.svc.getPayments(id);
      return sendSuccess(res, 'Supplier invoice payments retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  };

  recordPayment = async (req: Request, res: Response) => {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || 1;
      const ip = req.ip || '127.0.0.1';
      const result = await this.svc.recordPayment(id, req.body || {}, userId, ip);
      return sendSuccess(res, 'Supplier payment recorded successfully', result, 201);
    } catch (err: any) {
      return sendError(res, err.message, [], err.statusCode || 400);
    }
  };
}
