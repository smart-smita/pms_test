import { Request, Response } from 'express';
import { ReportService } from '../services/report.service';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { generateProjectProfitLossPDF } from '../utils/profitLossPdfGenerator';
import { dbPool } from '../config/db';

export class ReportController {
  private reportService = new ReportService();

  private getRoleIds(req: Request) {
    const user = (req as any).user;
    let empId = undefined;
    let managerId = undefined;
    const userId = user?.employee_id || user?.userId || user?.id;

    if (user) {
      const roleName = String(user.role_name || '');
      const roleId = user.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
      const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

      if (!isAdm) {
        if (isMgr) managerId = userId;
        if (isEmp) empId = userId;
      }
    }
    return { empId, managerId };
  }

  getEmployeeDetailsReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getEmployeeDetailsReport(filters);
      return sendSuccess(res, 'Employee details report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate employee details report', [], 500);
    }
  };

  getDisciplineDetailsReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getDisciplineDetailsReport(filters);
      return sendSuccess(res, 'Discipline details report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate discipline details report', [], 500);
    }
  };

  getEmployeeAttendanceReport1 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId || (req.query.employee_id ? parseInt(req.query.employee_id as string, 10) : undefined), manager_id: managerId };
      const data = await this.reportService.getEmployeeAttendanceReport1(filters);
      return sendSuccess(res, 'Employee Attendance Report 1 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate employee attendance report 1', [], 500);
    }
  };

  getEmployeeAttendanceReport2 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId || (req.query.employee_id ? parseInt(req.query.employee_id as string, 10) : undefined), manager_id: managerId };
      const data = await this.reportService.getEmployeeAttendanceReport2(filters);
      return sendSuccess(res, 'Employee Attendance Report 2 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate employee attendance report 2', [], 500);
    }
  };

  getEmployeeAttendanceDayWiseReport2 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = {
        ...req.query,
        employee_id: empId || (req.query.employee_id ? parseInt(req.query.employee_id as string, 10) : undefined),
        manager_id: managerId,
      };
      const data = await this.reportService.getEmployeeAttendanceDayWiseReport2(filters);
      return sendSuccess(res, 'Employee Attendance Day Wise Report View 2 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate Employee Attendance Day Wise Report View 2', [], 500);
    }
  };

  getEmployeeAttendanceSummaryMatrix = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = {
        ...req.query,
        employee_id: empId || (req.query.employee_id ? parseInt(req.query.employee_id as string, 10) : undefined),
        manager_id: managerId,
      };
      const data = await this.reportService.getEmployeeAttendanceSummaryMatrix(filters);
      return sendSuccess(res, 'Employee Attendance Summary Matrix generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate attendance summary matrix', [], 500);
    }
  };

  getEmployeeAttendanceReport3 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId || (req.query.employee_id ? parseInt(req.query.employee_id as string, 10) : undefined), manager_id: managerId };
      const data = await this.reportService.getEmployeeAttendanceReport3(filters);
      return sendSuccess(res, 'Employee Attendance Report 3 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate employee attendance report 3', [], 500);
    }
  };

  getLabourDetailsReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getLabourDetailsReport(filters);
      return sendSuccess(res, 'Labour details report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate labour details report', [], 500);
    }
  };

  getLabourAttendanceReport1 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getLabourAttendanceReport1(filters);
      return sendSuccess(res, 'Labour Attendance Report 1 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate labour attendance report 1', [], 500);
    }
  };

  getLabourAttendanceReport2 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getLabourAttendanceReport2(filters);
      return sendSuccess(res, 'Labour Attendance Report 2 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate labour attendance report 2', [], 500);
    }
  };

  getLabourAttendanceReport3 = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getLabourAttendanceReport3(filters);
      return sendSuccess(res, 'Labour Attendance Report 3 generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate labour attendance report 3', [], 500);
    }
  };

  getLabourCostPaymentReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getLabourCostPaymentReport(filters);
      return sendSuccess(res, 'Labour Cost/Payment report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate labour cost/payment report', [], 500);
    }
  };

  getProjectWorkReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const { project_id, start_date, end_date } = req.query;
      const projectId = project_id ? parseInt(project_id as string, 10) : undefined;
      const startDate = start_date as string | undefined;
      const endDate = end_date as string | undefined;

      const data = await this.reportService.getProjectWorkReport(projectId, managerId, empId, startDate, endDate);
      return sendSuccess(res, 'Project work report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate project work report', [], 500);
    }
  };

  getProjectBudgetReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getProjectBudgetReport(filters);
      return sendSuccess(res, 'Project budget report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate project budget report', [], 500);
    }
  };

  getProjectSummaryReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getProjectSummaryReport(filters);
      return sendSuccess(res, 'Project summary report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate project summary report', [], 500);
    }
  };

  getProjectProfitLossReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getProjectProfitLossReport(filters);
      return sendSuccess(res, 'Project Profit/Loss report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate profit loss report', [], 500);
    }
  };

  getDisciplineProfitLossReport = async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId || req.query.projectId as string, 10);
      if (!projectId || isNaN(projectId)) {
        return sendError(res, 'Valid projectId is required', [], 400);
      }
      const { managerId } = this.getRoleIds(req);
      if (managerId) {
        const [access]: any = await dbPool.query(
          `SELECT 1 FROM projects p 
           WHERE p.project_id = ? AND (
             p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) 
             OR p.project_manager_id = ?
           )`,
          [projectId, managerId, managerId]
        );
        if (access.length === 0) {
          return sendError(res, 'Forbidden: You do not have access to reports for this project', [], 403);
        }
      }
      const data = await this.reportService.getDisciplineProfitLossReport(projectId);
      return sendSuccess(res, 'Discipline Profit/Loss drill-down retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate discipline profit loss report', [], 500);
    }
  };

  getEmployeeAttendanceCostReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getEmployeeAttendanceCostReport(filters);
      return sendSuccess(res, 'Employee attendance cost report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate attendance cost report', [], 500);
    }
  };

  downloadProjectProfitLossPdf = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getProjectProfitLossReport(filters);

      const [rows]: any = await dbPool.query(
        `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
      );
      const company: Record<string, string> = {};
      for (const r of rows) { company[r.setting_key] = r.setting_value; }

      generateProjectProfitLossPDF(data, company, res, filters);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate profit loss PDF', [], 500);
    }
  };

  getPlannedVsActualReport = async (req: Request, res: Response) => {
    try {
      const { empId, managerId } = this.getRoleIds(req);
      const filters = { ...req.query, employee_id: empId, manager_id: managerId };
      const data = await this.reportService.getPlannedVsActualReport(filters);
      return sendSuccess(res, 'Planned vs Actual report generated successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to generate planned vs actual report', [], 500);
    }
  };

  // ─────────────────────────────────────────────────────────────────────────
  // New Unified Financial, Operational & Progress Reports
  // ─────────────────────────────────────────────────────────────────────────
  getFinancialSummary = async (req: Request, res: Response) => {
    try {
      const { managerId } = this.getRoleIds(req);
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getExecutivePortfolioMetrics(managerId);
      return sendSuccess(res, 'Project financial summary retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve financial summary', [], 500);
    }
  };

  getPortfolioSummary = async (req: Request, res: Response) => {
    try {
      const { managerId } = this.getRoleIds(req);
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const customerId = req.query.customer_id ? parseInt(req.query.customer_id as string, 10) : undefined;
      const status = req.query.status as string | undefined;
      const search = req.query.search as string | undefined;
      const data = await finSvc.getProjectPortfolioList({ manager_id: managerId, customer_id: customerId, status, search });
      return sendSuccess(res, 'Project portfolio summary retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve portfolio summary', [], 500);
    }
  };

  getWbsBudgetVsActual = async (req: Request, res: Response) => {
    try {
      const projectId = parseInt(req.params.projectId, 10);
      const { managerId } = this.getRoleIds(req);
      if (managerId) {
        const [access]: any = await dbPool.query(
          `SELECT 1 FROM projects p 
           WHERE p.project_id = ? AND (
             p.project_id IN (SELECT project_id FROM manager_projects WHERE manager_id = ?) 
             OR p.project_manager_id = ?
           )`,
          [projectId, managerId, managerId]
        );
        if (access.length === 0) {
          return sendError(res, 'Forbidden: You do not have access to reports for this project', [], 403);
        }
      }
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getWbsBudgetVsActual(projectId);
      return sendSuccess(res, 'WBS budget vs actual report retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve WBS budget vs actual', [], 500);
    }
  };

  getCollectionsVsSpending = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const startDate = req.query.start_date as string | undefined;
      const endDate = req.query.end_date as string | undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getCustomerCollectionsVsSpending(projectId, startDate, endDate);
      return sendSuccess(res, 'Collections vs spending comparison retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve collections vs spending', [], 500);
    }
  };

  getCustomerWiseFinancials = async (req: Request, res: Response) => {
    try {
      const customerId = req.query.customer_id ? parseInt(req.query.customer_id as string, 10) : undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getCustomerWiseFinancials(customerId);
      return sendSuccess(res, 'Customer-wise financial report retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve customer-wise financials', [], 500);
    }
  };

  getInvoiceRegisterAndAging = async (req: Request, res: Response) => {
    try {
      const customerId = req.query.customer_id ? parseInt(req.query.customer_id as string, 10) : undefined;
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const status = req.query.status as string | undefined;
      const agingBucket = req.query.aging_bucket as string | undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getInvoiceRegisterAndAging({
        customer_id: customerId,
        project_id: projectId,
        status,
        aging_bucket: agingBucket
      });
      return sendSuccess(res, 'Invoice register & aging report retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve invoice aging report', [], 500);
    }
  };

  getEquipmentUtilization = async (req: Request, res: Response) => {
    try {
      const ownershipType = req.query.ownership_type as 'own' | 'rented' | undefined;
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getEquipmentUtilizationReport(ownershipType, projectId);
      return sendSuccess(res, 'Equipment utilization report retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve equipment utilization report', [], 500);
    }
  };

  getPoGrnReconciliation = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getPoGrnReconciliationReport(projectId);
      return sendSuccess(res, 'PO vs GRN vs Invoice reconciliation retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve PO reconciliation report', [], 500);
    }
  };

  getMaterialStockValuation = async (req: Request, res: Response) => {
    try {
      const storeId = req.query.store_id ? parseInt(req.query.store_id as string, 10) : undefined;
      const { ProjectFinancialService } = await import('../services/projectFinancial.service');
      const finSvc = new ProjectFinancialService();
      const data = await finSvc.getMaterialStockValuationReport(storeId);
      return sendSuccess(res, 'Material stock valuation report retrieved successfully', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve material stock valuation', [], 500);
    }
  };

  getQuotationAnalysis = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const customerId = req.query.customer_id ? parseInt(req.query.customer_id as string, 10) : undefined;
      const quotationType = req.query.quotation_type as string | undefined;
      const status = req.query.status as string | undefined;

      const report = await this.reportService.getQuotationAnalysisReport({ projectId, customerId, quotationType, status });
      return sendSuccess(res, 'Quotation analysis report retrieved successfully', report);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve quotation analysis report', [], 500);
    }
  };

  getTaxBreakdown = async (req: Request, res: Response) => {
    try {
      const countryId = req.query.country_id ? parseInt(req.query.country_id as string, 10) : undefined;
      const startDate = req.query.start_date as string | undefined;
      const endDate = req.query.end_date as string | undefined;

      const report = await this.reportService.getTaxReport({ countryId, startDate, endDate });
      return sendSuccess(res, 'Tax breakdown report retrieved successfully', report);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve tax report', [], 500);
    }
  };

  getModuleBilling = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const report = await this.reportService.getModuleBillingReport({ projectId });
      return sendSuccess(res, 'Module billing report retrieved successfully', report);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve module billing report', [], 500);
    }
  };

  getLabourContractorSummary = async (req: Request, res: Response) => {
    try {
      const projectId = req.query.project_id ? parseInt(req.query.project_id as string, 10) : undefined;
      const customerId = req.query.customer_id ? parseInt(req.query.customer_id as string, 10) : undefined;
      const startDate = req.query.start_date as string | undefined;
      const endDate = req.query.end_date as string | undefined;
      const report = await this.reportService.getLabourContractorSummary({ projectId, customerId, startDate, endDate });
      return sendSuccess(res, 'Labour & Contractor summary retrieved successfully', report);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve labour & contractor summary', [], 500);
    }
  };

  getLabourContractorPnl = async (req: Request, res: Response) => {
    try {
      const { isSuperAdmin, resolveUserCompanyId } = await import('../middleware/projectAccess.middleware');
      const user = (req as any).user;
      const companyId = isSuperAdmin(user)
        ? (req.query.company_id ? Number(req.query.company_id) : null)
        : await resolveUserCompanyId(user);
      const data = await this.reportService.getLabourContractorPnl({
        companyId,
        projectId: req.query.project_id ? Number(req.query.project_id) : undefined,
        quotationId: req.query.quotation_id ? Number(req.query.quotation_id) : undefined,
        disciplineId: req.query.discipline_id ? Number(req.query.discipline_id) : undefined,
        contractorId: req.query.contractor_id ? Number(req.query.contractor_id) : undefined,
        labourId: req.query.labour_id ? Number(req.query.labour_id) : undefined,
        taskId: req.query.task_id ? Number(req.query.task_id) : undefined,
        startDate: req.query.start_date ? String(req.query.start_date) : undefined,
        endDate: req.query.end_date ? String(req.query.end_date) : undefined,
        paymentStatus: req.query.payment_status ? String(req.query.payment_status) : undefined,
      });
      return sendSuccess(res, 'Labour & Contractor Profit & Loss report retrieved', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to retrieve Labour & Contractor P&L', [], 500);
    }
  };
}
