import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, UserPayload } from '../types';
import { sendError } from '../utils/apiResponse';
import { ProjectRepository } from '../repositories/project.repository';
import { dbPool } from '../config/db';

export function isAdminOrSuper(user?: UserPayload): boolean {
  if (!user) return false;
  const roleName = String(user.role_name || '');
  return roleName === 'Super Admin' || roleName === 'superadmin' || roleName === 'Admin' || user.role_id === 4 || user.role_id === 1;
}

export function isAccountsRole(user?: UserPayload): boolean {
  if (!user) return false;
  return String(user.role_name || '') === 'Accounts Manager' || user.role_id === 2543;
}

export function isCustomerPortalUser(user?: UserPayload): boolean {
  if (!user) return false;
  return String(user.role_name || '') === 'Customer Portal' || user.user_type === 'customer' || user.role_id === 2544;
}

/**
 * Middleware to enforce project-level access control.
 * Admins / Super Admins & Accounts Manager have full access.
 * Project Managers can only access projects assigned to them.
 * Field Staff can only access projects they are assigned to.
 * Customer Portal users can only access projects where they hold a customer record or allotment.
 */
export function requireProjectAccess(paramName: string = 'id') {
  const projectRepo = new ProjectRepository();
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return sendError(res, 'Authentication required', [], 401);
      }

      if (isAdminOrSuper(user) || isAccountsRole(user)) {
        return next();
      }

      const rawId = req.params[paramName] || req.query[paramName] || req.body[paramName];
      if (!rawId) {
        return next();
      }
      const projectId = parseInt(String(rawId), 10);
      if (isNaN(projectId)) {
        return next();
      }

      if (isCustomerPortalUser(user)) {
        const customerId = Number(user.customer_id || 0);
        if (!customerId) {
          return sendError(res, 'Forbidden: Customer scope missing from session.', [], 403);
        }
        const [rows]: any = await dbPool.query(
          `SELECT 1 FROM projects p
           WHERE p.project_id = ? AND p.is_deleted = 0 AND (
             p.customer_id = ?
             OR EXISTS (SELECT 1 FROM project_customers pc WHERE pc.project_id = p.project_id AND pc.customer_id = ? AND pc.is_deleted = 0)
           ) LIMIT 1`,
          [projectId, customerId, customerId]
        );
        if (rows.length === 0) {
          return sendError(res, 'Forbidden: You do not have access to this project.', [], 403);
        }
        return next();
      }

      const roleName = String(user.role_name || '');
      const roleId = user.role_id;
      const userId = user.employee_id || (user as any).id || (user as any).userId;
      const isMgr = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;
      const isEmp = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;

      let managerId = isMgr ? userId : undefined;
      let employeeId = isEmp ? userId : undefined;
      if (!managerId && !employeeId) {
        employeeId = userId;
      }

      const project = await projectRepo.findById(projectId, managerId, employeeId);
      if (!project) {
        return sendError(res, 'Forbidden: You do not have access to this project.', [], 403);
      }

      next();
    } catch (err: any) {
      console.error('requireProjectAccess error:', err);
      next(err);
    }
  };
}
