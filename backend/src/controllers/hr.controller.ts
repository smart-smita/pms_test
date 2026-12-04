import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { HrService } from '../services/hr.service';
import { sendError, sendSuccess } from '../utils/apiResponse';
import { generatePayslipPDF } from '../utils/payslipPdf';
import {
  isSuperAdmin,
  isAdmin,
  isManagerRole,
  resolveUserCompanyId,
} from '../middleware/projectAccess.middleware';

export class HrController {
  private static async getScope(req: AuthenticatedRequest) {
    const user = req.user;
    const superAdmin = isSuperAdmin(user);
    const admin = isAdmin(user);
    const manager = isManagerRole(user);
    const companyId = superAdmin
      ? (req.query.company_id || req.body?.company_id ? Number(req.query.company_id || req.body?.company_id) : null)
      : await resolveUserCompanyId(user);
    const employeeId = (!superAdmin && !admin && !manager) ? Number(user?.employee_id || 0) : undefined;
    const managerId = (!superAdmin && !admin && manager) ? Number(user?.employee_id || 0) : undefined;
    return { user, superAdmin, admin, manager, companyId, managerId, employeeId };
  }

  static async getDashboard(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, managerId, employeeId } = await HrController.getScope(req);
      const data = await HrService.getDashboard(companyId, managerId, employeeId);
      return sendSuccess(res, 'HR Dashboard retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  // ── HR Settings ─────────────────────────────────────────────────────────
  static async getSettings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.getSettings(companyId);
      return sendSuccess(res, 'HR Settings retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async updateSettings(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.upsertSettings(companyId, req.body || {}, Number(user?.employee_id || 0));
      return sendSuccess(res, 'HR Settings updated', data);
    } catch (err) {
      return next(err);
    }
  }

  // ── Shifts ──────────────────────────────────────────────────────────────
  static async listShifts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.listShifts(companyId);
      return sendSuccess(res, 'Shifts retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async createShift(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.createShift(companyId, req.body, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Shift created', data, 201);
    } catch (err) {
      return next(err);
    }
  }

  static async updateShift(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const data = await HrService.updateShift(Number(req.params.id), req.body);
      return sendSuccess(res, 'Shift updated', data);
    } catch (err) {
      return next(err);
    }
  }

  static async assignShift(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.assignShift(
        Number(req.params.id),
        req.body.employee_ids || [],
        req.body.department,
        companyId,
        Number(user?.employee_id || 0)
      );
      return sendSuccess(res, 'Shift assigned', data);
    } catch (err) {
      return next(err);
    }
  }

  // ── Employee Transfer / Exit / History ──────────────────────────────────
  static async employeeLifecycleAction(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.recordEmployeeTransferOrExit(
        Number(req.params.id),
        companyId,
        req.body,
        Number(user?.employee_id || 0)
      );
      return sendSuccess(res, 'Employee record updated', data);
    } catch (err) {
      return next(err);
    }
  }

  static async getEmployeeHistory(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { employeeId } = await HrController.getScope(req);
      const targetId = Number(req.params.id);
      if (employeeId && employeeId !== targetId) {
        return sendError(res, 'Forbidden: Cannot view another employee history.', [], 403);
      }
      const data = await HrService.getEmployeeHistory(targetId);
      return sendSuccess(res, 'Employee history retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  // ── Leave Management ────────────────────────────────────────────────────
  static async listLeaveTypes(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.listLeaveTypes(companyId);
      return sendSuccess(res, 'Leave types retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async createLeaveType(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.createLeaveType(companyId, req.body);
      return sendSuccess(res, 'Leave type created', data, 201);
    } catch (err) {
      return next(err);
    }
  }

  static async getLeaveBalances(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId, employeeId } = await HrController.getScope(req);
      const targetEmp = employeeId || Number(req.query.employee_id || user?.employee_id || 0);
      const year = Number(req.query.year || new Date().getFullYear());
      const data = await HrService.getLeaveBalances(targetEmp, year, companyId);
      return sendSuccess(res, 'Leave balances retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async listLeaveRequests(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, managerId, employeeId } = await HrController.getScope(req);
      const data = await HrService.listLeaveRequests({
        companyId,
        managerId,
        employeeId,
        status: req.query.status ? String(req.query.status) : undefined,
      });
      return sendSuccess(res, 'Leave requests retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async applyLeave(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId, superAdmin, admin } = await HrController.getScope(req);
      const targetEmp = (superAdmin || admin) && req.body.employee_id
        ? Number(req.body.employee_id)
        : Number(user?.employee_id || 0);
      const data = await HrService.applyLeave(targetEmp, companyId, req.body);
      return sendSuccess(res, 'Leave request submitted', data, 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to apply leave', [], 400);
    }
  }

  static async reviewLeave(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, superAdmin, admin } = await HrController.getScope(req);
      const decision = req.body.decision === 'reject' ? 'reject' : 'approve';
      const data = await HrService.reviewLeave(
        Number(req.params.id),
        Number(user?.employee_id || 0),
        superAdmin || admin,
        decision,
        req.body.comments
      );
      return sendSuccess(res, `Leave ${data.status}`, data);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to review leave', [], 400);
    }
  }

  // ── Salary Components, Structures & Assignments ─────────────────────────
  static async listSalaryComponents(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.listSalaryComponents(companyId);
      return sendSuccess(res, 'Salary components retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async createSalaryComponent(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.createSalaryComponent(companyId, req.body);
      return sendSuccess(res, 'Salary component created', data, 201);
    } catch (err) {
      return next(err);
    }
  }

  static async listSalaryStructures(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.listSalaryStructures(companyId);
      return sendSuccess(res, 'Salary structures retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async createSalaryStructure(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.createSalaryStructure(companyId, req.body, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Salary structure created', data, 201);
    } catch (err) {
      return next(err);
    }
  }

  static async assignEmployeeSalary(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.assignEmployeeSalary(companyId, req.body, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Employee salary assigned', data, 201);
    } catch (err) {
      return next(err);
    }
  }

  static async listEmployeeSalaryAssignments(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, employeeId } = await HrController.getScope(req);
      const data = await HrService.listEmployeeSalaryAssignments(
        companyId,
        employeeId || (req.query.employee_id ? Number(req.query.employee_id) : undefined)
      );
      return sendSuccess(res, 'Salary assignments retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  // ── Salary Advances ─────────────────────────────────────────────────────
  static async listAdvances(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, managerId, employeeId } = await HrController.getScope(req);
      const data = await HrService.listAdvances({ companyId, managerId, employeeId });
      return sendSuccess(res, 'Salary advances retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async requestAdvance(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId, superAdmin, admin } = await HrController.getScope(req);
      const targetEmp = (superAdmin || admin) && req.body.employee_id
        ? Number(req.body.employee_id)
        : Number(user?.employee_id || 0);
      const data = await HrService.requestAdvance(targetEmp, companyId, req.body, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Salary advance requested', data, 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to request advance', [], 400);
    }
  }

  static async reviewAdvance(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, superAdmin, admin } = await HrController.getScope(req);
      const decision = req.body.decision || 'approve';
      const data = await HrService.reviewAdvance(
        Number(req.params.id),
        Number(user?.employee_id || 0),
        superAdmin || admin,
        decision,
        req.body.remarks
      );
      return sendSuccess(res, `Advance ${data.status}`, data);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to review advance', [], 400);
    }
  }

  // ── Payroll Processing ──────────────────────────────────────────────────
  static async listPayrollRuns(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.listPayrollRuns(companyId);
      return sendSuccess(res, 'Payroll runs retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async getPayrollRunDetails(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId } = await HrController.getScope(req);
      const data = await HrService.getPayrollRunDetails(Number(req.params.id), companyId);
      return sendSuccess(res, 'Payroll run details retrieved', data);
    } catch (err: any) {
      return sendError(res, err.message || 'Not found', [], 404);
    }
  }

  static async calculatePayrollRun(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const targetComp = companyId || Number(req.body.company_id || 1);
      const month = Number(req.body.month || new Date().getMonth() + 1);
      const year = Number(req.body.year || new Date().getFullYear());
      const data = await HrService.calculatePayrollRun(targetComp, month, year, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Payroll calculated successfully', data, 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to calculate payroll', [], 400);
    }
  }

  static async approvePayrollRun(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.approvePayrollRun(Number(req.params.id), companyId, Number(user?.employee_id || 0));
      return sendSuccess(res, 'Payroll run approved and locked', data);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to approve payroll', [], 400);
    }
  }

  static async recordPayrollPayment(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { user, companyId } = await HrController.getScope(req);
      const data = await HrService.recordPayrollPayment(
        Number(req.params.id),
        companyId,
        req.body || {},
        Number(user?.employee_id || 0)
      );
      return sendSuccess(res, 'Salary payment recorded', data);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to record payment', [], 400);
    }
  }

  // ── Payslips ────────────────────────────────────────────────────────────
  static async listPayslips(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, managerId, employeeId } = await HrController.getScope(req);
      const data = await HrService.listPayslips({
        companyId,
        managerId,
        employeeId,
        month: req.query.month ? Number(req.query.month) : undefined,
        year: req.query.year ? Number(req.query.year) : undefined,
      });
      return sendSuccess(res, 'Payslips retrieved', data);
    } catch (err) {
      return next(err);
    }
  }

  static async downloadPayslipPdf(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, employeeId, superAdmin } = await HrController.getScope(req);
      const payslip = await HrService.getPayslipById(Number(req.params.id));
      if (!payslip) return sendError(res, 'Payslip not found', [], 404);
      if (!superAdmin && companyId && payslip.company_id && Number(payslip.company_id) !== companyId) {
        return sendError(res, 'Forbidden: Payslip belongs to another company.', [], 403);
      }
      if (employeeId && Number(payslip.employee_id) !== employeeId) {
        return sendError(res, 'Forbidden: You can only download your own payslip.', [], 403);
      }
      return generatePayslipPDF(payslip, res);
    } catch (err) {
      return next(err);
    }
  }

  // ── HR Reports ──────────────────────────────────────────────────────────
  static async getHrReport(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { companyId, managerId } = await HrController.getScope(req);
      const reportType = String(req.query.type || 'directory');
      const data = await HrService.getHrReport(reportType, companyId, managerId);
      return sendSuccess(res, 'HR report generated', data);
    } catch (err) {
      return next(err);
    }
  }
}

