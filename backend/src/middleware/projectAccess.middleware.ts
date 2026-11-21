import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { sendError } from '../utils/apiResponse';
import { ProjectRepository } from '../repositories/project.repository';

/**
 * Middleware to enforce project-level access control.
 * Admins / Super Admins have full access.
 * Project Managers can only access projects assigned to them.
 * Field Staff can only access projects they are assigned to.
 */
export function requireProjectAccess(paramName: string = 'id') {
  const projectRepo = new ProjectRepository();
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return sendError(res, 'Authentication required', [], 401);
      }

      const roleName = String(user.role_name || '');
      const roleId = user.role_id;
      const isSuper = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdm = roleName === 'Admin' || roleId === 1 || isSuper;

      if (isAdm) {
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
