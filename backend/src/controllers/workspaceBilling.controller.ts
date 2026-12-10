import { Request, Response } from 'express';
import { WorkspaceBillingService } from '../services/workspaceBilling.service';

export class WorkspaceBillingController {
  static async getProjectOverviewSummary(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const data = await WorkspaceBillingService.getProjectOverviewSummary(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async saveQuotationSlabs(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const data = await WorkspaceBillingService.saveQuotationSlabs(quotationId, req.body?.slabs || []);
      res.json({ success: true, message: 'Payment slabs saved (100% validated)', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async recordVendorSlabPayment(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const slabId = Number(req.params.slabId);
      const userId = (req as any).user?.userId;
      const data = await WorkspaceBillingService.recordVendorSlabPayment(quotationId, slabId, req.body, userId);
      res.json({ success: true, message: 'Vendor slab payment recorded', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async getProjectCustomerSlabsStatus(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
      const data = await WorkspaceBillingService.getProjectCustomerSlabsStatus(projectId, customerId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async saveProjectCustomerSlabs(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const data = await WorkspaceBillingService.saveProjectCustomerSlabs(projectId, req.body?.slabs || []);
      res.json({ success: true, message: 'Customer project payment terms saved (100% validated)', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async createDemandFromCustomerSlab(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const userId = (req as any).user?.userId;
      const data = await WorkspaceBillingService.createDemandFromCustomerSlab(
        {
          project_id: projectId,
          slab_id: Number(req.body.slab_id),
          customer_id: req.body.customer_id ? Number(req.body.customer_id) : null,
          billing_frequency: req.body.billing_frequency,
          billing_period: req.body.billing_period,
          without_survey: Boolean(req.body.without_survey),
        },
        userId
      );
      res.status(data.idempotent ? 200 : 201).json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async createPendingBalanceDemand(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const invoiceId = Number(req.params.invoiceId);
      const userId = (req as any).user?.userId;
      const data = await WorkspaceBillingService.createPendingBalanceDemand(projectId, invoiceId, userId);
      res.status(201).json({ success: true, message: 'Pending balance demand generated', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async ensureVendorAsCustomer(req: Request, res: Response) {
    try {
      const vendorId = Number(req.params.id);
      const userId = (req as any).user?.userId;
      const customer = await WorkspaceBillingService.ensureVendorAsCustomer(vendorId, userId);
      res.json({ success: true, data: customer });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async getProjectCustomersWithCatchup(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const data = await WorkspaceBillingService.getProjectCustomersWithCatchup(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async addProjectCustomerWithCatchup(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const userId = (req as any).user?.userId;
      const data = await WorkspaceBillingService.addProjectCustomerWithCatchup(projectId, req.body, userId);
      res.status(201).json({ success: true, message: 'Customer added with mandatory catch-up calculation', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async createCustomerExtraPayment(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const userId = (req as any).user?.userId;
      const data = await WorkspaceBillingService.createCustomerExtraPayment(projectId, req.body, userId);
      res.status(201).json({ success: true, message: 'Customer extra payment demand(s) created', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async getProjectQuotationsSummary(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const data = await WorkspaceBillingService.getProjectQuotationsSummary(projectId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async getQuotationWorkspaceFinancials(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const data = await WorkspaceBillingService.getQuotationWorkspaceFinancials(quotationId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async getQuotationDisciplinesProgress(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const data = await WorkspaceBillingService.getQuotationDisciplinesProgress(quotationId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async addQuotationDiscipline(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const data = await WorkspaceBillingService.addQuotationDiscipline(quotationId, req.body);
      res.status(201).json({ success: true, message: 'Discipline added to quotation', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async updateQuotationDiscipline(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const qdId = Number(req.params.qdId);
      const data = await WorkspaceBillingService.updateQuotationDiscipline(quotationId, qdId, req.body);
      res.json({ success: true, message: 'Quotation discipline updated', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async deleteQuotationDiscipline(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const qdId = Number(req.params.qdId);
      const data = await WorkspaceBillingService.deleteQuotationDiscipline(quotationId, qdId);
      res.json({ success: true, message: 'Quotation discipline removed', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async addTaskToQuotationDiscipline(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const qdId = Number(req.params.qdId);
      const data = await WorkspaceBillingService.addTaskToQuotationDiscipline(quotationId, qdId, req.body);
      res.status(201).json({ success: true, message: 'Task added to quotation discipline', data });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async getProjectSlabsStatus(req: Request, res: Response) {
    try {
      const projectId = Number(req.params.id);
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : null;
      const data = await WorkspaceBillingService.getProjectAllSlabsStatus(projectId, customerId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async getQuotationSlabsStatus(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      const data = await WorkspaceBillingService.getQuotationSlabsStatus(quotationId, customerId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async createDemandFromSlab(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const result = await WorkspaceBillingService.createDemandFromSlab(req.body, userId);
      res.status(result.idempotent ? 200 : 201).json({ success: true, data: result });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async generateAllEligibleDemands(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const { project_id, quotation_id, customer_id } = req.body;
      const result = await WorkspaceBillingService.generateAllEligibleDemands(Number(project_id), Number(quotation_id), customer_id ? Number(customer_id) : undefined, userId);
      res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async verifySiteSurvey(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const surveyId = Number(req.params.id);
      const certifiedPercent = Number(req.body.certified_percent);
      const result = await WorkspaceBillingService.verifySiteSurvey(surveyId, certifiedPercent, userId);
      res.json({ success: true, data: result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async createInvoiceFromDemand(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const demandId = Number(req.params.id);
      const result = await WorkspaceBillingService.createInvoiceFromDemandWithTemplates(demandId, req.body, userId);
      res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      res.status(err.statusCode || 400).json({ success: false, message: err.message });
    }
  }

  static async createExtraQuotation(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const parentQuotationId = Number(req.params.id);
      const result = await WorkspaceBillingService.createExtraQuotation(parentQuotationId, req.body, userId);
      res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async getQuotationExecutionDashboard(req: Request, res: Response) {
    try {
      const quotationId = Number(req.params.id);
      const data = await WorkspaceBillingService.getQuotationExecutionDashboard(quotationId);
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(err.statusCode || 500).json({ success: false, message: err.message });
    }
  }

  static async createExtraInvoice(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.employee_id || (req as any).user?.user_id;
      const result = await WorkspaceBillingService.createExtraInvoice(req.body, userId);
      res.status(201).json({ success: true, data: result });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }
}

