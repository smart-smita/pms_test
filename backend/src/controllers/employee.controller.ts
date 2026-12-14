import { Request, Response } from 'express';
import { EmployeeService } from '../services/employee.service';
import { createEmployeeSchema, updateEmployeeSchema } from '../validators/employee.validator';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { isSuperAdmin, isManagerRole, resolveUserCompanyId } from '../middleware/projectAccess.middleware';
import { dbPool } from '../config/db';

export class EmployeeController {
  private employeeService = new EmployeeService();

  getAll = async (req: Request, res: Response) => {
    try {
      const { status, role_id, search } = req.query;
      const roleId = role_id ? parseInt(role_id as string, 10) : undefined;
      const user = (req as any).user;
      let managerId = undefined;
      let employeeId = undefined;
      const userId = user?.employee_id || user?.userId || user?.id;

      if (user) {
        if (isManagerRole(user)) {
          managerId = userId;
        } else if (!isSuperAdmin(user) && String(user.role_name || '').toLowerCase() !== 'admin' && String(user.role_name || '').toLowerCase() !== 'accounts manager') {
          employeeId = userId;
        }
      }

      const userCompanyId = await resolveUserCompanyId(user);
      const employees = await this.employeeService.getEmployees(
        status as string,
        roleId,
        search as string,
        managerId,
        employeeId,
        isSuperAdmin(user) ? undefined : (userCompanyId || undefined)
      );
      const scoped = isSuperAdmin(user) || !userCompanyId
        ? employees
        : employees.filter((e: any) => Number(e.company_id) === userCompanyId);
      const sanitized = scoped.map(({ password_hash, ...rest }: any) => rest);
      return sendSuccess(res, 'Employees retrieved successfully', sanitized);
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Server error', error: (error as Error).message });
    }
  };

  getById = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      let managerId = undefined;
      let employeeId = undefined;
      const userId = user?.employee_id || user?.userId || user?.id;

      if (user) {
        if (user.role_name === 'Manager') {
          managerId = userId;
        }
        if (user.role_name === 'Employee') {
          employeeId = userId;
        }
      }

      // Check access via findAll
      const allAllowed = await this.employeeService.getEmployees(undefined, undefined, undefined, managerId, employeeId);
      const isAllowed = allAllowed.find(e => e.employee_id === id);

      if (!isAllowed) {
        return sendError(res, 'Employee not found or access denied', [], 403);
      }

      const employee = await this.employeeService.getEmployeeById(id);
      return sendSuccess(res, 'Employee retrieved successfully', employee);
    } catch (error: any) {
      return sendError(res, error.message || 'Employee not found', [], 404);
    }
  };

  create = async (req: Request, res: Response) => {
    const parseResult = createEmployeeSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const user = (req as any).user;
      const uploadedBy = user?.employee_id;
      const ipAddress = req.ip;
      const superAdmin = isSuperAdmin(user);

      // Prevent non-SuperAdmin from creating a Super Admin user
      if (!superAdmin && parseResult.data.role_id) {
        const [roleRows]: any = await dbPool.query(`SELECT role_name FROM roles WHERE role_id = ? LIMIT 1`, [parseResult.data.role_id]);
        if (roleRows?.[0] && ['super admin', 'superadmin'].includes(String(roleRows[0].role_name || '').toLowerCase())) {
          return sendError(res, 'Forbidden: Only Super Admin can create Super Admin users.', [], 403);
        }
      }

      const userCompanyId = await resolveUserCompanyId(user);
      const payload: any = {
        ...parseResult.data,
        company_id: superAdmin ? ((parseResult.data as any).company_id || null) : userCompanyId,
      };
      const newEmployee = await this.employeeService.createEmployee(payload, uploadedBy, ipAddress);
      return sendSuccess(res, 'Employee created successfully', newEmployee, 201);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to create employee', [], 400);
    }
  };

  update = async (req: Request, res: Response) => {
    const parseResult = updateEmployeeSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      const superAdmin = isSuperAdmin(user);
      const userCompanyId = await resolveUserCompanyId(user);

      if (!superAdmin) {
        const [targetRows]: any = await dbPool.query(`SELECT company_id FROM employees WHERE employee_id = ? LIMIT 1`, [id]);
        if (targetRows?.[0]?.company_id && userCompanyId && Number(targetRows[0].company_id) !== userCompanyId) {
          return sendError(res, 'Forbidden: Cannot modify an employee from another company.', [], 403);
        }
        if ((parseResult.data as any).role_id) {
          const [roleRows]: any = await dbPool.query(`SELECT role_name FROM roles WHERE role_id = ? LIMIT 1`, [(parseResult.data as any).role_id]);
          if (roleRows?.[0] && ['super admin', 'superadmin'].includes(String(roleRows[0].role_name || '').toLowerCase())) {
            return sendError(res, 'Forbidden: Only Super Admin can assign the Super Admin role.', [], 403);
          }
        }
      }

      const updated = await this.employeeService.updateEmployee(id, parseResult.data);
      return sendSuccess(res, 'Employee updated successfully', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update employee', [], 400);
    }
  };

  delete = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      if (!isSuperAdmin(user)) {
        const userCompanyId = await resolveUserCompanyId(user);
        const [targetRows]: any = await dbPool.query(
          `SELECT e.company_id, r.role_name FROM employees e JOIN roles r ON e.role_id = r.role_id WHERE e.employee_id = ? LIMIT 1`,
          [id]
        );
        if (!targetRows?.[0]) {
          return res.status(404).json({ success: false, message: 'Employee not found' });
        }
        if (['super admin', 'superadmin'].includes(String(targetRows[0].role_name || '').toLowerCase())) {
          return sendError(res, 'Forbidden: Cannot delete a Super Admin account.', [], 403);
        }
        if (userCompanyId && Number(targetRows[0].company_id) !== userCompanyId) {
          return sendError(res, 'Forbidden: Cannot delete an employee from another organization.', [], 403);
        }
      }
      const deletedBy = (req as any).user.id;
      const success = await this.employeeService.deleteEmployee(id, deletedBy);
      if (success) {
        res.json({ success: true, message: 'Employee deleted successfully' });
      } else {
        res.status(404).json({ success: false, message: 'Employee not found' });
      }
    } catch (error: any) {
      res.status(500).json({ success: false, message: 'Server error', error: error.message });
    }
  };

  getDetails = async (req: Request, res: Response) => {
    try {
      const id = parseInt(req.params.id, 10);
      const user = (req as any).user;
      let managerId = undefined;
      let employeeId = undefined;
      const userId = user?.employee_id || user?.userId || user?.id;

      if (user) {
        if (user.role_name === 'Manager') managerId = userId;
        if (user.role_name === 'Employee') employeeId = userId;
      }

      const allAllowed = await this.employeeService.getEmployees(undefined, undefined, undefined, managerId, employeeId);
      const isAllowed = allAllowed.find(e => e.employee_id === id);

      if (!isAllowed && user?.role_name !== 'Admin' && user?.role_name !== 'Super Admin') {
        return sendError(res, 'Employee not found or access denied', [], 403);
      }

      const details = await this.employeeService.getEmployeeDetails(id);
      return sendSuccess(res, 'Employee details retrieved successfully', details);
    } catch (error: any) {
      return sendError(res, error.message || 'Employee details not found', [], 404);
    }
  };
}
