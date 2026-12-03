import { Response } from 'express';
import { AttendanceService } from '../services/attendance.service';
import {
  checkInSchema,
  checkOutSchema,
  attendanceSettingsSchema,
  correctionRequestSchema,
  reviewCorrectionSchema,
} from '../validators/attendance.validator';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { AuthenticatedRequest } from '../types';
import { AuditService } from '../services/audit.service';
import { dbPool } from '../config/db';

export class AttendanceController {
  private attendanceService = new AttendanceService();

  private async getUserCompanyId(user: any): Promise<number | undefined> {
    if (user?.company_id) return Number(user.company_id);
    const empId = user?.employee_id || user?.userId || user?.id;
    if (!empId) return undefined;
    const [rows]: any = await dbPool.query(`SELECT company_id FROM employees WHERE employee_id = ? LIMIT 1`, [empId]);
    return rows[0]?.company_id ? Number(rows[0].company_id) : undefined;
  }

  checkIn = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);

    const parseResult = checkInSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      let targetEmployeeId = req.user.employee_id;
      if ((req.user.role_name === 'Admin' || req.user.role_name === 'Super Admin') && parseResult.data.employee_id) {
        targetEmployeeId = parseResult.data.employee_id;
      }

      const record = await this.attendanceService.checkIn(targetEmployeeId, {
        ...parseResult.data,
        device_info: parseResult.data.device_info || String(req.headers['user-agent'] || '').slice(0, 250),
      });
      const logId = record ? (record as any).attendance_id || (record as any).log_id : null;
      await AuditService.log(req, 'attendance', 'check-in', 'GPS Check-In recorded', logId);
      return sendSuccess(res, 'GPS Punch-In recorded successfully', record, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Punch-In failed', [], 400);
    }
  };

  checkOut = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);

    const parseResult = checkOutSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const record = await this.attendanceService.checkOut(req.user.employee_id, parseResult.data, req.user.role_name);
      const logId = record ? (record as any).attendance_id || (record as any).log_id : null;
      await AuditService.log(req, 'attendance', 'check-out', 'GPS Check-Out recorded', logId);
      return sendSuccess(res, 'GPS Punch-Out recorded successfully. Net working hours updated.', record);
    } catch (error: any) {
      return sendError(res, error.message || 'Punch-Out failed', [], 400);
    }
  };

  getActiveCheckIn = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);

    const empId = req.user.employee_id || (req.user as any)?.userId || (req.user as any)?.id;
    if (!empId) {
      return sendSuccess(res, 'No active check-in found', null);
    }

    try {
      const record = await this.attendanceService.getActiveCheckIn(empId);
      return sendSuccess(res, 'Active check-in status retrieved', record);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch active check-in', [], 500);
    }
  };

  getLogs = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { company_id, employee_id, task_id, project_id, start_date, end_date, status } = req.query;

      let empId = employee_id ? parseInt(employee_id as string, 10) : undefined;
      let managerId: number | undefined = undefined;
      let companyId = company_id ? parseInt(company_id as string, 10) : undefined;
      const userId = req.user?.employee_id || (req.user as any)?.userId || (req.user as any)?.id;
      const role = req.user?.role_name;

      if (role === 'Employee') {
        empId = userId;
      } else if (role === 'Manager') {
        managerId = userId;
      } else if (role === 'Admin') {
        // Admin strictly scoped to own company
        const ownCompanyId = await this.getUserCompanyId(req.user);
        if (ownCompanyId) companyId = ownCompanyId;
      }

      const filters = {
        company_id: companyId,
        employee_id: empId,
        manager_id: managerId,
        task_id: task_id ? parseInt(task_id as string, 10) : undefined,
        project_id: project_id ? parseInt(project_id as string, 10) : undefined,
        start_date: start_date as string,
        end_date: end_date as string,
        status: status as string,
      };

      const logs = await this.attendanceService.getAttendanceLogs(filters);
      return sendSuccess(res, 'Attendance logs retrieved successfully', logs);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch attendance logs', [], 500);
    }
  };

  getDashboard = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { company_id, project_id, employee_id, start_date, end_date, status } = req.query;
      let companyId = company_id ? parseInt(company_id as string, 10) : undefined;
      if (req.user?.role_name === 'Admin') {
        const ownCompanyId = await this.getUserCompanyId(req.user);
        if (ownCompanyId) companyId = ownCompanyId;
      }
      const data = await this.attendanceService.getDashboard({
        company_id: companyId,
        project_id: project_id ? parseInt(project_id as string, 10) : undefined,
        employee_id: employee_id ? parseInt(employee_id as string, 10) : undefined,
        start_date: start_date as string,
        end_date: end_date as string,
        status: status as string,
      });
      return sendSuccess(res, 'Attendance dashboard retrieved', data);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to load attendance dashboard', [], 500);
    }
  };

  getSettings = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const companyId = req.user?.role_name === 'Admin'
        ? await this.getUserCompanyId(req.user)
        : (req.query.company_id ? Number(req.query.company_id) : null);
      const settings = await this.attendanceService.getSettings(companyId);
      return sendSuccess(res, 'Attendance settings retrieved', settings);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to load settings', [], 500);
    }
  };

  updateSettings = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);
    const parsed = attendanceSettingsSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', parsed.error.errors, 400);

    try {
      const targetCompanyId = req.user.role_name === 'Admin'
        ? (await this.getUserCompanyId(req.user)) || null
        : (parsed.data.company_id ?? null);
      const userId = req.user.employee_id || (req.user as any)?.id;
      const updated = await this.attendanceService.updateSettings(targetCompanyId, parsed.data, userId);
      await AuditService.log(req, 'attendance', 'update-settings', 'Attendance settings updated', updated?.setting_id || null);
      return sendSuccess(res, 'Attendance settings updated', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update settings', [], 400);
    }
  };

  getCorrections = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const role = req.user?.role_name;
      const userId = req.user?.employee_id || (req.user as any)?.userId || (req.user as any)?.id;
      let companyId = req.query.company_id ? Number(req.query.company_id) : undefined;
      let employeeId: number | undefined;
      let managerId: number | undefined;

      if (role === 'Employee') employeeId = userId;
      else if (role === 'Manager') managerId = userId;
      else if (role === 'Admin') companyId = await this.getUserCompanyId(req.user);

      const list = await this.attendanceService.getCorrections({
        company_id: companyId,
        employee_id: employeeId,
        manager_id: managerId,
        status: req.query.status as string,
      });
      return sendSuccess(res, 'Attendance corrections retrieved', list);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch corrections', [], 500);
    }
  };

  createCorrection = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);
    const parsed = correctionRequestSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', parsed.error.errors, 400);

    try {
      const userId = req.user.employee_id || (req.user as any)?.id;
      const empId = (req.user.role_name === 'Admin' || req.user.role_name === 'Super Admin' || req.user.role_name === 'Manager') && parsed.data.employee_id
        ? parsed.data.employee_id
        : userId;
      const companyId = await this.getUserCompanyId(req.user);
      const created = await this.attendanceService.createCorrection({
        ...parsed.data,
        employee_id: empId,
        company_id: companyId || null,
      });
      await AuditService.log(req, 'attendance', 'create-correction', `Submitted ${parsed.data.correction_type} correction`, created?.correction_id || null);
      return sendSuccess(res, 'Correction request submitted', created, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to submit correction', [], 400);
    }
  };

  reviewCorrection = async (req: AuthenticatedRequest, res: Response) => {
    if (!req.user) return sendError(res, 'Authentication required', [], 401);
    const parsed = reviewCorrectionSchema.safeParse(req.body);
    if (!parsed.success) return sendError(res, 'Validation failed', parsed.error.errors, 400);

    try {
      const id = Number(req.params.id);
      const reviewerId = req.user.employee_id || (req.user as any)?.id;
      const companyScope = req.user.role_name === 'Admin' ? await this.getUserCompanyId(req.user) : undefined;
      const updated = await this.attendanceService.reviewCorrection(id, parsed.data.action, parsed.data.review_notes || null, reviewerId, companyScope);
      await AuditService.log(req, 'attendance', 'review-correction', `${parsed.data.action} attendance correction #${id}`, id);
      return sendSuccess(res, `Correction ${parsed.data.action}`, updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to review correction', [], 400);
    }
  };

  update = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const record = await this.attendanceService.updateAttendance(id, req.body);
      await AuditService.log(req, 'attendance', 'update', 'Attendance record manually adjusted', id);
      return sendSuccess(res, 'Attendance record updated successfully', record);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update attendance record', [], 400);
    }
  };

  delete = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      await this.attendanceService.deleteAttendance(id);
      await AuditService.log(req, 'attendance', 'delete', 'Attendance record soft-deleted', id);
      return sendSuccess(res, 'Attendance record soft-deleted successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to delete attendance record', [], 400);
    }
  };
}
