import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
import { ProjectAllocationService } from '../services/projectAllocation.service';
import { isCustomerPortalUser } from '../middleware/projectAccess.middleware';
import { dbPool } from '../config/db';
import { generateCustomerStatementPDF } from '../utils/customerBillingPdf';

export class ProjectAllocationController {
  private static sendError(res: Response, err: any) {
    const code = err?.statusCode || (err?.message?.includes('not found') ? 404 : 400);
    return res.status(code).json({ success: false, message: err?.message || 'Operation failed' });
  }

  private static assertNotPortal(req: AuthenticatedRequest) {
    if (isCustomerPortalUser(req.user)) {
      const err: any = new Error('Forbidden: Internal multi-customer and allocation endpoints are restricted to authorized staff. Use /api/v1/portal endpoints.');
      err.statusCode = 403;
      throw err;
    }
  }

  private static async assertOwnershipIfPortal(req: AuthenticatedRequest, projectCustomerId: number) {
    if (!isCustomerPortalUser(req.user)) return;
    const customerId = Number(req.user?.customer_id || 0);
    const [rows]: any = await dbPool.query(
      `SELECT id FROM project_customers WHERE id = ? AND customer_id = ? AND is_deleted = 0`,
      [projectCustomerId, customerId]
    );
    if (rows.length === 0) {
      const err: any = new Error('Forbidden: You can only view your own customer agreement and ledger.');
      err.statusCode = 403;
      throw err;
    }
  }

  // ── Project Allocation Inventory ─────────────────────────────────────────
  async getProjectAllocations(req: AuthenticatedRequest, res: Response) {
    try {
      ProjectAllocationController.assertNotPortal(req);
      const projectId = parseInt(req.params.projectId, 10);
      const data = await ProjectAllocationService.getProjectAllocations(projectId, {
        status: req.query.status as string | undefined,
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async createAllocation(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const userId = req.user?.employee_id || undefined;
      const ip = req.ip;
      if (Array.isArray(req.body.items)) {
        const data = await ProjectAllocationService.batchCreateAllocations(projectId, req.body.items, userId, ip);
        return res.status(201).json({ success: true, data });
      }
      const data = await ProjectAllocationService.createAllocation(projectId, req.body, userId, ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async updateAllocation(req: AuthenticatedRequest, res: Response) {
    try {
      const allocationId = parseInt(req.params.allocationId, 10);
      const data = await ProjectAllocationService.updateAllocation(allocationId, req.body, req.user?.employee_id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async deleteAllocation(req: AuthenticatedRequest, res: Response) {
    try {
      const allocationId = parseInt(req.params.allocationId, 10);
      const data = await ProjectAllocationService.softDeleteAllocation(allocationId, req.user?.employee_id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  // ── Customer Assignment & Lifecycle ──────────────────────────────────────
  async assignCustomer(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const data = await ProjectAllocationService.assignCustomerToAllocation(projectId, req.body, req.user?.employee_id, req.ip);
      res.status(201).json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async updateCustomerAgreement(req: AuthenticatedRequest, res: Response) {
    try {
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      const data = await ProjectAllocationService.updateCustomerAgreement(projectCustomerId, req.body, req.user?.employee_id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async transferCustomerAllocation(req: AuthenticatedRequest, res: Response) {
    try {
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      const data = await ProjectAllocationService.transferAllocation(projectCustomerId, req.body, req.user?.employee_id, req.ip);
      res.json({ success: true, message: 'Allocation transferred successfully', data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async cancelCustomerAllocation(req: AuthenticatedRequest, res: Response) {
    try {
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      const data = await ProjectAllocationService.cancelCustomerAllocation(projectCustomerId, req.body.reason, req.user?.employee_id, req.ip);
      res.json({ success: true, message: 'Customer allocation cancelled successfully', data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  // ── Customer Workspace, Slabs, Ledger & Exports ──────────────────────────
  async getCustomerWorkspace(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      await ProjectAllocationController.assertOwnershipIfPortal(req, projectCustomerId);
      const data = await ProjectAllocationService.getCustomerWorkspace(projectId, projectCustomerId);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async getCustomerSlabs(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      await ProjectAllocationController.assertOwnershipIfPortal(req, projectCustomerId);
      const data = await ProjectAllocationService.getCustomerSlabs(projectId, projectCustomerId);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async saveCustomerSlabs(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      const data = await ProjectAllocationService.saveCustomerSlabs(projectId, projectCustomerId, req.body.slabs || [], req.user?.employee_id, req.ip);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async getCustomerLedger(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      await ProjectAllocationController.assertOwnershipIfPortal(req, projectCustomerId);
      const data = await ProjectAllocationService.getCustomerLedger(projectId, projectCustomerId);
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async downloadCustomerLedgerPdf(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      await ProjectAllocationController.assertOwnershipIfPortal(req, projectCustomerId);
      const statement = await ProjectAllocationService.getCustomerLedger(projectId, projectCustomerId);
      const [rows]: any = await dbPool.query(`SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`);
      const company: Record<string, string> = {};
      for (const r of rows) company[r.setting_key] = r.setting_value;
      generateCustomerStatementPDF(statement, company, res);
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async downloadCustomerLedgerExcel(req: AuthenticatedRequest, res: Response) {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const projectCustomerId = parseInt(req.params.projectCustomerId, 10);
      await ProjectAllocationController.assertOwnershipIfPortal(req, projectCustomerId);
      const { filename, content } = await ProjectAllocationService.exportCustomerLedgerExcel(projectId, projectCustomerId);
      res.setHeader('Content-Type', 'application/vnd.ms-excel;charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(content);
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async getConsolidatedProjectFinancials(req: AuthenticatedRequest, res: Response) {
    try {
      ProjectAllocationController.assertNotPortal(req);
      const projectId = parseInt(req.params.projectId, 10);
      const data = await ProjectAllocationService.getConsolidatedProjectFinancials(projectId, {
        status: req.query.status as string | undefined,
        category_id: req.query.category_id ? Number(req.query.category_id) : undefined,
        search: req.query.search as string | undefined,
      });
      res.json({ success: true, data });
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }

  async downloadConsolidatedExcel(req: AuthenticatedRequest, res: Response) {
    try {
      ProjectAllocationController.assertNotPortal(req);
      const projectId = parseInt(req.params.projectId, 10);
      const { filename, content } = await ProjectAllocationService.exportConsolidatedProjectExcel(projectId);
      res.setHeader('Content-Type', 'application/vnd.ms-excel;charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.send(content);
    } catch (err) {
      ProjectAllocationController.sendError(res, err);
    }
  }
}

