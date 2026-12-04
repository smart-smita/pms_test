import { Request, Response, NextFunction } from 'express';
import { QuotationVendorBillingRepository } from '../repositories/quotationVendorBilling.repository';
import { generateVendorSlabInvoiceSchema, recordVendorPaymentSchema } from '../validators/quotationVendorBilling.validator';
import { generateVendorSlabInvoicePDF, generateVendorPaymentReceiptPDF } from '../utils/vendorSlabPdf';
import { assertQuotationAccess, AccessDeniedError } from '../utils/accessScope';
import { dbPool } from '../config/db';
import { AuthenticatedRequest } from '../types';

async function assertVendorInvoiceAccess(req: Request, vendorInvoiceId: number) {
  const [rows]: any = await dbPool.query(
    `SELECT quotation_id FROM vendor_invoices WHERE vendor_invoice_id = ? LIMIT 1`,
    [vendorInvoiceId]
  );
  if (rows?.[0]?.quotation_id) {
    await assertQuotationAccess((req as AuthenticatedRequest).user, Number(rows[0].quotation_id));
  }
}

async function assertVendorPaymentAccess(req: Request, paymentId: number) {
  const [rows]: any = await dbPool.query(
    `SELECT COALESCE(vp.quotation_id, vi.quotation_id) AS quotation_id
     FROM vendor_payments vp
     JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
     WHERE vp.payment_id = ? LIMIT 1`,
    [paymentId]
  );
  if (rows?.[0]?.quotation_id) {
    await assertQuotationAccess((req as AuthenticatedRequest).user, Number(rows[0].quotation_id));
  }
}

export class QuotationVendorBillingController {
  static async getVendorBilling(req: Request, res: Response, next: NextFunction) {
    try {
      const quotationId = Number(req.params.id);
      if (!quotationId || isNaN(quotationId)) {
        return res.status(400).json({ success: false, message: 'Valid quotation ID is required' });
      }
      await assertQuotationAccess((req as AuthenticatedRequest).user, quotationId);
      const data = await QuotationVendorBillingRepository.getQuotationVendorBilling(quotationId);
      return res.json({ success: true, data });
    } catch (err: any) {
      if (err instanceof AccessDeniedError) return res.status(403).json({ success: false, message: err.message });
      next(err);
    }
  }

  static async generateSlabInvoice(req: Request, res: Response, next: NextFunction) {
    try {
      const quotationId = Number(req.params.id);
      const slabId = Number(req.params.slabId);
      if (!quotationId || !slabId || isNaN(quotationId) || isNaN(slabId)) {
        return res.status(400).json({ success: false, message: 'Valid quotation ID and slab ID are required' });
      }
      await assertQuotationAccess((req as AuthenticatedRequest).user, quotationId);
      const parsed = generateVendorSlabInvoiceSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      }
      const userId = (req as any).user?.employee_id || (req as any).user?.id;
      const invoice = await QuotationVendorBillingRepository.generateVendorSlabInvoice(quotationId, slabId, parsed.data, userId);
      return res.status(201).json({ success: true, message: 'Vendor slab invoice generated successfully', data: invoice });
    } catch (err: any) {
      if (err instanceof AccessDeniedError) return res.status(403).json({ success: false, message: err.message });
      next(err);
    }
  }

  static async recordPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const vendorInvoiceId = Number(req.params.vendorInvoiceId);
      if (!vendorInvoiceId || isNaN(vendorInvoiceId)) {
        return res.status(400).json({ success: false, message: 'Valid vendor invoice ID is required' });
      }
      await assertVendorInvoiceAccess(req, vendorInvoiceId);
      const parsed = recordVendorPaymentSchema.safeParse({
        ...req.body,
        amount: req.body?.amount !== undefined ? Number(req.body.amount) : undefined,
      });
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      }
      const userId = (req as any).user?.employee_id || (req as any).user?.id;
      const result = await QuotationVendorBillingRepository.recordVendorInvoicePayment(vendorInvoiceId, parsed.data, userId);
      return res.status(201).json({ success: true, message: 'Vendor payment recorded and receipt generated', data: result });
    } catch (err: any) {
      if (err instanceof AccessDeniedError) return res.status(403).json({ success: false, message: err.message });
      next(err);
    }
  }

  static async downloadInvoicePdf(req: Request, res: Response, next: NextFunction) {
    try {
      const vendorInvoiceId = Number(req.params.vendorInvoiceId);
      await assertVendorInvoiceAccess(req, vendorInvoiceId);
      const tplId = req.query.template_id ? Number(req.query.template_id) : undefined;
      const srvTplId = req.query.survey_template_id ? Number(req.query.survey_template_id) : undefined;
      const inv = await QuotationVendorBillingRepository.getVendorInvoiceForPdf(vendorInvoiceId, tplId, srvTplId);
      if (!inv) return res.status(404).json({ success: false, message: 'Vendor invoice not found' });
      return generateVendorSlabInvoicePDF(inv, res);
    } catch (err: any) {
      if (err instanceof AccessDeniedError) return res.status(403).json({ success: false, message: err.message });
      next(err);
    }
  }

  static async downloadReceiptPdf(req: Request, res: Response, next: NextFunction) {
    try {
      const paymentId = Number(req.params.paymentId);
      await assertVendorPaymentAccess(req, paymentId);
      const rcp = await QuotationVendorBillingRepository.getVendorReceiptForPdf(paymentId);
      if (!rcp) return res.status(404).json({ success: false, message: 'Vendor payment receipt not found' });
      return generateVendorPaymentReceiptPDF(rcp, res);
    } catch (err: any) {
      if (err instanceof AccessDeniedError) return res.status(403).json({ success: false, message: err.message });
      next(err);
    }
  }
}

