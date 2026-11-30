import { Request, Response } from 'express';
import { ReceiptAllocationService } from '../services/receiptAllocation.service';
import { ProjectRepository } from '../repositories/project.repository';
import { isAdminOrSuper, isAccountsRole, isCustomerPortalUser } from '../middleware/projectAccess.middleware';

export class ReceiptAllocationController {
  private static async getAllowedProjectIds(req: Request): Promise<number[] | undefined> {
    const user = (req as any).user;
    if (!user || isCustomerPortalUser(user) || isAdminOrSuper(user) || isAccountsRole(user)) return undefined;
    const roleName = user?.role_name || '';
    const roleId = user?.role_id;
    const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
    if (!isMgr) return undefined;
    const repo = new ProjectRepository();
    const projects = await repo.findAll(undefined, undefined, user.employee_id);
    return projects.map((p) => p.project_id);
  }

  async createReceipt(req: Request, res: Response) {
    try {
      const data = {
        ...req.body,
        created_by: (req as any).user?.user_id || (req as any).user?.id || (req as any).user?.employee_id || 1,
      };
      const receipt = await ReceiptAllocationService.createReceipt(data);
      res.status(201).json({ success: true, data: receipt });
    } catch (err: any) {
      res.status(err?.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  async listReceipts(req: Request, res: Response) {
    try {
      const user = (req as any).user;
      const isCustPortal = isCustomerPortalUser(user);
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const projectCustomerId = req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined;
      const allocationId = req.query.allocation_id ? Number(req.query.allocation_id) : undefined;
      const customerId = isCustPortal
        ? Number(user?.customer_id || 0)
        : (req.query.customer_id ? Number(req.query.customer_id) : undefined);
      const isCancelled = req.query.is_cancelled !== undefined ? req.query.is_cancelled === 'true' : undefined;
      const limit = req.query.limit ? Number(req.query.limit) : 50;
      const offset = req.query.offset ? Number(req.query.offset) : 0;

      const allowedProjectIds = await ReceiptAllocationController.getAllowedProjectIds(req);
      if (allowedProjectIds !== undefined && projectId && !allowedProjectIds.includes(projectId)) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to receipts for this project.' });
      }

      const result = await ReceiptAllocationService.listReceipts({
        projectId,
        projectCustomerId,
        allocationId,
        customerId,
        allowedProjectIds,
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
      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number(receipt.customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This receipt belongs to another customer.' });
      }
      const allowedProjectIds = await ReceiptAllocationController.getAllowedProjectIds(req);
      if (allowedProjectIds !== undefined && receipt.project_id && !allowedProjectIds.includes(Number(receipt.project_id))) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this receipt.' });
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
      const userId = (req as any).user?.user_id || (req as any).user?.id || (req as any).user?.employee_id || 1;
      const cancelled = await ReceiptAllocationService.cancelReceipt(receiptId, reason, userId);
      res.json({ success: true, data: cancelled, message: 'Receipt cancelled and reversed successfully' });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  async getTransactionHistory(req: Request, res: Response) {
    try {
      const user = (req as any).user;
      const isCustPortal = isCustomerPortalUser(user);
      const projectId = req.query.project_id ? Number(req.query.project_id) : undefined;
      const projectCustomerId = req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined;
      const allocationId = req.query.allocation_id ? Number(req.query.allocation_id) : undefined;
      const customerId = isCustPortal
        ? Number(user?.customer_id || 0)
        : (req.query.customer_id ? Number(req.query.customer_id) : undefined);
      const limit = req.query.limit ? Number(req.query.limit) : 100;

      const allowedProjectIds = await ReceiptAllocationController.getAllowedProjectIds(req);
      if (allowedProjectIds !== undefined && projectId && !allowedProjectIds.includes(projectId)) {
        return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to transaction history for this project.' });
      }

      const history = await ReceiptAllocationService.getTransactionHistory({
        projectId,
        projectCustomerId,
        allocationId,
        customerId,
        allowedProjectIds,
        limit,
      });
      res.json({ success: true, data: history });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

