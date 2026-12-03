import { Request, Response, NextFunction } from 'express';
import { DemandService } from '../services/demand.service';
import { SiteSurveyRepository } from '../repositories/siteSurvey.repository';
import { generateDemandNotePDF, generatePhotographicReportPDF, generateInvoiceWithSurveyPDF, generateInvoiceOnlyPDF } from '../utils/pdfGenerator';
import { isAdminOrSuper, isAccountsRole, isCustomerPortalUser } from '../middleware/projectAccess.middleware';

export class DemandController {
  private static service = DemandService.getInstance();

  static async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      let managerId = undefined;
      const isCustPortal = isCustomerPortalUser(user);
      if (user && !isCustPortal) {
        const roleName = String(user.role_name || '');
        const roleId = user.role_id;
        const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
        if (!isAdminOrSuper(user) && !isAccountsRole(user) && isMgr) {
          managerId = user.employee_id;
        }
      }

      const filters = {
        project_id: req.query.project_id ? Number(req.query.project_id) : undefined,
        project_customer_id: req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined,
        allocation_id: req.query.allocation_id ? Number(req.query.allocation_id) : undefined,
        customer_id: isCustPortal ? Number(user?.customer_id || 0) : (req.query.customer_id ? Number(req.query.customer_id) : undefined),
        demand_type: req.query.demand_type ? String(req.query.demand_type) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
        from_date: req.query.from_date ? String(req.query.from_date) : undefined,
        to_date: req.query.to_date ? String(req.query.to_date) : undefined,
        search: req.query.search ? String(req.query.search) : undefined,
        manager_id: managerId,
      };

      const demands = await DemandController.service.getAllDemands(filters);
      res.json({ success: true, data: demands });
    } catch (err) {
      next(err);
    }
  }

  private static async verifyDemandAccess(req: Request, demand: any): Promise<string | null> {
    const user = (req as any).user;
    if (!user) return 'Unauthorized';
    if (isCustomerPortalUser(user)) {
      if (Number(demand.customer_id) !== Number(user.customer_id || 0)) {
        return 'Forbidden: This demand belongs to another customer.';
      }
      return null;
    }
    const { dbPool } = await import('../config/db');
    const { isSuperAdmin, resolveUserCompanyId } = await import('../middleware/projectAccess.middleware');
    if (isSuperAdmin(user)) return null;

    const userCompanyId = await resolveUserCompanyId(user);
    if (userCompanyId && demand.project_id) {
      const [projRows]: any = await dbPool.query(`SELECT company_id FROM projects WHERE project_id = ? LIMIT 1`, [demand.project_id]);
      if (projRows?.[0]?.company_id && Number(projRows[0].company_id) !== userCompanyId) {
        return 'Forbidden: This demand belongs to another company.';
      }
    }

    if (isAdminOrSuper(user) || isAccountsRole(user)) return null;

    const roleName = String(user.role_name || '');
    const roleId = user.role_id;
    const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
    if (isMgr) {
      const [access]: any = await dbPool.query(
        `SELECT 1 FROM projects p 
         WHERE p.project_id = ? AND (
           p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) 
           OR p.project_manager_id = ?
         )`,
        [demand.project_id, user.employee_id, user.employee_id]
      );
      if (access.length === 0) {
        return 'Forbidden: You do not have access to demands for this project';
      }
    }
    return null;
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const demand = await DemandController.service.getDemandById(id);
      if (!demand) {
        return res.status(404).json({ success: false, message: 'Demand not found' });
      }

      const forbiddenMsg = await DemandController.verifyDemandAccess(req, demand);
      if (forbiddenMsg) {
        return res.status(403).json({ success: false, message: forbiddenMsg });
      }

      res.json({ success: true, data: demand });
    } catch (err) {
      next(err);
    }
  }

  static async createReceiptDemand(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const demand = await DemandController.service.createReceiptDemand(req.body, userId);
      res.status(201).json({
        success: true,
        message: `Demand Receipt Note #${demand.demand_number} created successfully`,
        data: demand,
      });
    } catch (err) {
      next(err);
    }
  }

  static async createSurveyCompletionDemand(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const demand = await DemandController.service.createSurveyCompletionDemand(req.body, userId);
      res.status(201).json({
        success: true,
        message: `Discipline Survey Demand #${demand.demand_number} created successfully with photographic report`,
        data: demand,
      });
    } catch (err) {
      next(err);
    }
  }

  static async approve(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const updated = await DemandController.service.approveDemand(id, userId);
      res.json({
        success: true,
        message: `Demand #${updated.demand_number} approved successfully`,
        data: updated,
      });
    } catch (err) {
      next(err);
    }
  }

  static async cancel(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const { reason } = req.body;
      const success = await DemandController.service.cancelDemand(id, reason, userId);
      res.json({
        success,
        message: `Demand #${id} has been cancelled successfully`,
      });
    } catch (err) {
      next(err);
    }
  }

  static async generateInvoice(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const result = await DemandController.service.generateInvoiceForDemand(id, userId);
      res.json({
        success: true,
        message: `Invoice #${result.invoice_number} generated for Demand`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async recordPayment(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const result = await DemandController.service.recordPayment(id, req.body, userId);
      res.json({
        success: true,
        message: `Payment of ${req.body.received_amount} recorded successfully. Status: ${result.new_status}`,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }

  static async getEligibleTasks(req: Request, res: Response, next: NextFunction) {
    try {
      const projectId = Number(req.params.projectId);
      const disciplineId = req.query.discipline_id ? Number(req.query.discipline_id) : undefined;
      const allocationId = req.query.allocation_id ? Number(req.query.allocation_id) : undefined;
      const quotationId = req.query.quotation_id ? Number(req.query.quotation_id) : undefined;
      const tasks = await DemandController.service.getEligibleCompletedTasks(projectId, disciplineId, allocationId, quotationId);
      res.json({ success: true, data: tasks });
    } catch (err) {
      next(err);
    }
  }

  static async getSummary(req: Request, res: Response, next: NextFunction) {
    try {
      const user = (req as any).user;
      if (isCustomerPortalUser(user)) {
        const custDemands = await DemandController.service.getAllDemands({
          project_id: Number(req.params.projectId),
          customer_id: Number(user?.customer_id || 0),
          project_customer_id: req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined,
        });
        const total_demanded = custDemands.filter(d => !['cancelled', 'rejected'].includes(d.status)).reduce((s, d) => s + Number(d.now_pay_amount || 0), 0);
        const total_invoiced = custDemands.filter(d => !['cancelled', 'rejected'].includes(d.status) && d.invoice_id).reduce((s, d) => s + Number(d.now_pay_amount || 0), 0);
        const total_paid = custDemands.filter(d => !['cancelled', 'rejected'].includes(d.status)).reduce((s, d) => s + Number(d.previously_paid_amount || 0), 0);
        const pending_balance = custDemands.filter(d => !['cancelled', 'rejected'].includes(d.status)).reduce((s, d) => s + Number(d.pending_balance_amount || 0), 0);
        return res.json({ success: true, data: { demand_count: custDemands.length, total_demanded, total_invoiced, total_paid, pending_balance } });
      }
      const projectId = Number(req.params.projectId);
      const projectCustomerId = req.query.project_customer_id ? Number(req.query.project_customer_id) : undefined;
      const summary = await DemandController.service.getProjectDemandSummary(projectId, projectCustomerId);
      res.json({ success: true, data: summary });
    } catch (err) {
      next(err);
    }
  }

  static async downloadDemandPDF(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const demand = await DemandController.service.getDemandById(id);
      const forbiddenMsg = await DemandController.verifyDemandAccess(req, demand);
      if (forbiddenMsg) {
        return res.status(403).json({ success: false, message: forbiddenMsg });
      }

      if (demand.invoice_id) {
        const { InvoiceService } = await import('../services/invoice.service');
        const invService = new InvoiceService();
        const invoice = await invService.getInvoiceById(Number(demand.invoice_id));
        if (invoice) {
          return generateInvoiceOnlyPDF(invoice, res);
        }
      }

      // Attach resolved country demand template if available
      try {
        const { InvoiceTemplateRepository } = await import('../repositories/invoiceTemplate.repository');
        const tmplRepo = new InvoiceTemplateRepository();
        const countryId = (demand as any).customer_country_id || (demand as any).project_country_id || 1;
        const tmpl = await tmplRepo.resolveTemplate(countryId, 'discipline', 'demand');
        if (tmpl) {
          (demand as any).template = tmpl;
        }
      } catch (e) {
        // ignore fallback
      }

      generateDemandNotePDF(demand, res);
    } catch (err) {
      next(err);
    }
  }

  static async downloadSurveyPDF(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const demand = await DemandController.service.getDemandById(id);
      const forbiddenMsg = await DemandController.verifyDemandAccess(req, demand);
      if (forbiddenMsg) {
        return res.status(403).json({ success: false, message: forbiddenMsg });
      }
      if (!demand.survey_id) {
        return res.status(404).json({ success: false, message: 'No photographic survey report linked to this demand' });
      }
      const survey = await SiteSurveyRepository.getById(demand.survey_id);
      if (!survey) {
        return res.status(404).json({ success: false, message: 'Survey report not found' });
      }
      if (demand.invoice_id) {
        const { InvoiceService } = await import('../services/invoice.service');
        const invService = new InvoiceService();
        const invoice = await invService.getInvoiceById(Number(demand.invoice_id));
        if (invoice) {
          return generateInvoiceWithSurveyPDF(invoice, survey, res);
        }
      }
      generatePhotographicReportPDF(survey, res);
    } catch (err) {
      next(err);
    }
  }

  static async sendEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const ipAddress = req.ip;
      const result = await DemandController.service.sendDemandEmail(id, req.body, userId, ipAddress);
      res.json({
        success: true,
        message: result.message,
        data: result,
      });
    } catch (err) {
      next(err);
    }
  }
}
