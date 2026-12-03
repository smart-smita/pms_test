import { Request, Response, NextFunction } from 'express';
import { QuotationService } from '../services/quotation.service';
import { ProjectRepository } from '../repositories/project.repository';
import { isCustomerPortalUser } from '../middleware/projectAccess.middleware';

export class QuotationController {
  static async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      const roleName = user?.role_name || '';
      const roleId = user?.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper || roleName === 'Accounts Manager' || roleId === 2543;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
      const isCustPortal = isCustomerPortalUser(user);

      let allowedProjectIds: number[] | undefined = undefined;
      if (!isAdm && isMgr && !isCustPortal) {
        const projectRepo = new ProjectRepository();
        const projects = await projectRepo.findAll(undefined, undefined, user.employee_id);
        allowedProjectIds = projects.map(p => p.project_id);
      }

      const moduleType = (req.query.module_type || (req as any).moduleFilter) as string | undefined;

      const filters: any = {
        customer_id: isCustPortal ? Number(user.customer_id) : (req.query.customer_id ? Number(req.query.customer_id) : undefined),
        project_id: req.query.project_id ? Number(req.query.project_id) : undefined,
        project_customer_id: req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined,
        allocation_id: req.query.allocation_id ? Number(req.query.allocation_id) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
      };

      if (moduleType && moduleType !== 'all') {
        filters.module_type = moduleType;
      }

      if (allowedProjectIds !== undefined) {
        filters.allowed_project_ids = allowedProjectIds;
      }

      const quotations = await QuotationService.getAll(filters);
      res.json({ success: true, data: quotations });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const quotation = await QuotationService.getById(id);
      if (!quotation) {
        return res.status(404).json({ success: false, message: 'Quotation not found' });
      }

      const user = (req as any).user;
      if (isCustomerPortalUser(user) && Number(quotation.customer_id) !== Number(user?.customer_id || 0)) {
        return res.status(403).json({ success: false, message: 'Forbidden: This quotation belongs to another customer.' });
      }
      const roleName = user?.role_name || '';
      const roleId = user?.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper || roleName === 'Accounts Manager' || roleId === 2543;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;

      if (!isAdm && isMgr && !isCustomerPortalUser(user) && quotation.project_id) {
        const projectRepo = new ProjectRepository();
        const project = await projectRepo.findById(quotation.project_id, user.employee_id);
        if (!project) {
          return res.status(403).json({ success: false, message: 'Forbidden: You do not have access to this quotation.' });
        }
      }

      res.json({ success: true, data: quotation });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { disciplines, ...quotationData } = req.body;

      const quotation = await QuotationService.create(quotationData, disciplines || [], userId, ipAddress);
      res.status(201).json({ success: true, message: 'Quotation created successfully', data: quotation });
    } catch (err) {
      next(err);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { disciplines, ...quotationData } = req.body;

      const quotation = await QuotationService.update(id, quotationData, disciplines, userId, ipAddress);
      res.json({ success: true, message: 'Quotation updated successfully', data: quotation });
    } catch (err) {
      next(err);
    }
  }

  static async updateStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const { status, rejection_reason } = req.body;
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;

      if (!['approved', 'rejected', 'pending_approval'].includes(status)) {
        return res.status(400).json({ success: false, message: 'Invalid status' });
      }

      const quotation = await QuotationService.updateStatus(id, status, userId, rejection_reason, ipAddress);
      res.json({ success: true, message: `Quotation status updated to ${status}`, data: quotation });
    } catch (err) {
      next(err);
    }
  }

  static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;

      await QuotationService.delete(id, userId, ipAddress);
      res.json({ success: true, message: 'Quotation deleted successfully' });
    } catch (err) {
      next(err);
    }
  }

  static async downloadPdf(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const user = (req as any).user;
      if (isCustomerPortalUser(user)) {
        const quotation = await QuotationService.getById(id);
        if (Number(quotation?.customer_id) !== Number(user?.customer_id || 0)) {
          return res.status(403).json({ success: false, message: 'Forbidden: Quotation does not belong to you.' });
        }
      }
      const templateId = req.query.template_id ? Number(req.query.template_id) : undefined;
      await QuotationService.generatePdf(id, res, templateId);
    } catch (err) {
      next(err);
    }
  }

  /**
   * POST /quotations/:id/create-project
   * Creates a project from an approved quotation (Customer → Quotation → Project gate).
   */
  static async createProjectFromQuotation(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { project_code, project_name, project_address, project_type_id, radius_meters } = req.body;

      if (!project_code) {
        return res.status(400).json({ success: false, message: 'project_code is required' });
      }

      const result = await QuotationService.createProjectFromQuotation(
        id,
        { project_code, project_name, project_address, project_type_id, radius_meters },
        userId,
        ipAddress
      );
      res.status(201).json({ success: true, message: 'Project created from quotation', data: result });
    } catch (err) {
      next(err);
    }
  }

  static async sendEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { recipient_email, cc_emails, subject, message } = req.body;

      const { EmailService } = await import('../services/email.service');
      const result = await EmailService.sendQuotationEmail(
        id,
        { recipient_email, cc_emails, subject, message },
        userId,
        ipAddress
      );

      res.json({
        success: result.success,
        skipped: (result as any).skipped,
        message: result.message,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getProjectCostingSource(req: Request, res: Response, next: NextFunction) {
    try {
      const projectId = Number(req.params.projectId);
      if (!projectId || isNaN(projectId)) {
        return res.status(400).json({ success: false, message: 'Valid Project ID is required' });
      }
      const data = await QuotationService.getProjectCostingSource(projectId);
      return res.json({ success: true, message: 'Project costing source retrieved successfully', data });
    } catch (error) {
      next(error);
    }
  }
}
