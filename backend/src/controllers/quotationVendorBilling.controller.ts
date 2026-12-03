import { Request, Response, NextFunction } from 'express';
import { QuotationVendorBillingRepository } from '../repositories/quotationVendorBilling.repository';
import { generateVendorSlabInvoiceSchema, recordVendorPaymentSchema } from '../validators/quotationVendorBilling.validator';
import { generateVendorSlabInvoicePDF, generateVendorPaymentReceiptPDF } from '../utils/vendorSlabPdf';

export class QuotationVendorBillingController {
  static async getVendorBilling(req: Request, res: Response, next: NextFunction) {
    try {
      const quotationId = Number(req.params.id);
      if (!quotationId || isNaN(quotationId)) {
        return res.status(400).json({ success: false, message: 'Valid quotation ID is required' });
      }
      const data = await QuotationVendorBillingRepository.getQuotationVendorBilling(quotationId);
      return res.json({ success: true, data });
    } catch (err) {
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
      const parsed = generateVendorSlabInvoiceSchema.safeParse(req.body || {});
      if (!parsed.success) {
        return res.status(400).json({ success: false, message: 'Validation failed', errors: parsed.error.errors });
      }
      const userId = (req as any).user?.employee_id || (req as any).user?.id;
      const invoice = await QuotationVendorBillingRepository.generateVendorSlabInvoice(quotationId, slabId, parsed.data, userId);
      return res.status(201).json({ success: true, message: 'Vendor slab invoice generated successfully', data: invoice });
    } catch (err) {
      next(err);
    }
  }

  static async recordPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const vendorInvoiceId = Number(req.params.vendorInvoiceId);
      if (!vendorInvoiceId || isNaN(vendorInvoiceId)) {
        return res.status(400).json({ success: false, message: 'Valid vendor invoice ID is required' });
      }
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
    } catch (err) {
      next(err);
    }
  }

  static async downloadInvoicePdf(req: Request, res: Response, next: NextFunction) {
    try {
      const vendorInvoiceId = Number(req.params.vendorInvoiceId);
      const tplId = req.query.template_id ? Number(req.query.template_id) : undefined;
      const srvTplId = req.query.survey_template_id ? Number(req.query.survey_template_id) : undefined;
      const inv = await QuotationVendorBillingRepository.getVendorInvoiceForPdf(vendorInvoiceId, tplId, srvTplId);
      if (!inv) return res.status(404).json({ success: false, message: 'Vendor invoice not found' });
      return generateVendorSlabInvoicePDF(inv, res);
    } catch (err) {
      next(err);
    }
  }

  static async downloadReceiptPdf(req: Request, res: Response, next: NextFunction) {
    try {
      const paymentId = Number(req.params.paymentId);
      const rcp = await QuotationVendorBillingRepository.getVendorReceiptForPdf(paymentId);
      if (!rcp) return res.status(404).json({ success: false, message: 'Vendor payment receipt not found' });
      return generateVendorPaymentReceiptPDF(rcp, res);
    } catch (err) {
      next(err);
    }
  }
}

