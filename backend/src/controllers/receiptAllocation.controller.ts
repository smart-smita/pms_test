import { Request, Response } from 'express';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';

export class ReceiptAllocationController {
  async createReceipt(req: Request, res: Response) {
    try {
      const data = {
        ...req.body,
        created_by: (req as any).user?.user_id || (req as any).user?.id || 1,
      };
      const receipt = await ReceiptAllocationService.createReceipt(data);
      res.status(201).json({ success: true, data: receipt });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  async listReceipts(req: Request, res: Response) {
    try {
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      const isCancelled = req.query.is_cancelled !== undefined ? req.query.is_cancelled === 'true' : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const offset = req.query.offset ? Number(req.query.offset) : 0;

      const result = await ReceiptAllocationService.listReceipts({
        projectId,
        customerId,
        isCancelled,
        limit,
        offset,
      });
      res.json({ success: true, data: result.items, total: result.total });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async getReceiptById(req: Request, res: Response) {
    try {
      const receiptId = Number(req.params.id);
      const receipt = await ReceiptAllocationService.getReceiptById(receiptId);
      if (!receipt) {
        return res.status(404).json({ success: false, message: 'Receipt not found' });
      }
      res.json({ success: true, data: receipt });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async cancelReceipt(req: Request, res: Response) {
    try {
      const receiptId = Number(req.params.id);
      const { reason } = req.body;
      if (!reason) {
        return res.status(400).json({ success: false, message: 'Cancellation reason is mandatory' });
      }
      const userId = (req as any).user?.user_id || (req as any).user?.id || 1;
      const cancelled = await ReceiptAllocationService.cancelReceipt(receiptId, reason, userId);
      res.json({ success: true, data: cancelled, message: 'Receipt cancelled and reversed successfully' });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  async getTransactionHistory(req: Request, res: Response) {
    try {
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 100;

      const history = await ReceiptAllocationService.getTransactionHistory({ projectId, customerId, limit });
      res.json({ success: true, data: history });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

