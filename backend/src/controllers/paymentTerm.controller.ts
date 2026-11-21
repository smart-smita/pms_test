import { Request, Response } from 'express';
import { PaymentTermService } from '../services/paymentTerm.service';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class PaymentTermController {
  async getTerms(req: Request, res: Response) {
    try {
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const data = await PaymentTermService.getTerms({ customerId, projectId });
      return sendSuccess(res, 'Payment terms retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }

  async validateSlabs(req: Request, res: Response) {
    try {
      const { slabs, total_amount } = req.body;
      if (!slabs || !Array.isArray(slabs)) {
        return sendError(res, 'Slabs array is required', [], 400);
      }
      const totalAmount = Number(total_amount || 0);
      const validated = PaymentTermService.validateAndCalculateSlabs(slabs, totalAmount);
      return sendSuccess(res, 'Payment slabs validated successfully', validated);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  }

  async getQuotationSlabs(req: Request, res: Response) {
    try {
      const quotationId = parseInt(req.params.quotationId, 10);
      const data = await PaymentTermService.getSlabsByQuotation(quotationId);
      return sendSuccess(res, 'Quotation slabs retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }

  async saveQuotationSlabs(req: Request, res: Response) {
    try {
      const quotationId = parseInt(req.params.quotationId, 10);
      const { slabs, total_amount } = req.body;
      if (!slabs || !Array.isArray(slabs)) {
        return sendError(res, 'Slabs array is required', [], 400);
      }
      const totalAmount = Number(total_amount || 0);
      await PaymentTermService.saveQuotationSlabs(quotationId, slabs, totalAmount);
      const saved = await PaymentTermService.getSlabsByQuotation(quotationId);
      return sendSuccess(res, 'Quotation slabs saved successfully', saved);
    } catch (err: any) {
      return sendError(res, err.message, [], 400);
    }
  }

  async getProjectSlabs(req: Request, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const data = await PaymentTermService.getSlabsByProject(projectId);
      return sendSuccess(res, 'Project slabs retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }
}

