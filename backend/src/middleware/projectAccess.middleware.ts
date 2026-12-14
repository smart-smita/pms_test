import { Response, NextFunction } from 'express';
import { AuthenticatedRequest, UserPayload } from '../types';
import { sendError } from '../utils/apiResponse';
import { ProjectRepository } from '../repositories/project.repository';
import { dbPool } from '../config/db';

export function isSuperAdmin(user?: UserPayload): boolean {
  if (!user) return false;
  const roleName = String(user.role_name || '').toLowerCase();
  return (
    roleName === 'super admin' ||
    roleName === 'superadmin' ||
    (Array.isArray(user.permissions) && user.permissions.includes('*'))
  );
}

export function isAdmin(user?: UserPayload): boolean {
  if (!user) return false;
  const roleName = String(user.role_name || '').toLowerCase();
  return roleName === 'admin';
}

export function isAdminOrSuper(user?: UserPayload): boolean {
  return isSuperAdmin(user) || isAdmin(user);
}

export function isAccountsRole(user?: UserPayload): boolean {
  if (!user) return false;
  return String(user.role_name || '').toLowerCase() === 'accounts manager';
}

export function isManagerRole(user?: UserPayload): boolean {
  if (!user) return false;
  const roleName = String(user.role_name || '').toLowerCase();
  return roleName === 'manager' || roleName === 'project manager';
}

export function isCustomerPortalUser(user?: UserPayload): boolean {
  if (!user) return false;
  return (
    String(user.role_name || '').toLowerCase() === 'customer portal' ||
    user.user_type === 'customer'
  );
}

/**
 * Resolves the effective company_id for the authenticated user.
 * Super Admin returns null (all companies unless explicitly filtered).
 * Non-SuperAdmin returns their assigned company_id (falling back to DB lookup).
 */
export async function resolveUserCompanyId(user?: UserPayload, headerCompanyId?: any): Promise<number | null> {
  if (!user) return null;
  if (isSuperAdmin(user)) {
    const h = Number(headerCompanyId);
    return h > 0 ? h : null;
  }
  if (user.company_id) return Number(user.company_id);

  if (user.employee_id) {
    const [rows]: any = await dbPool.query(
      `SELECT company_id FROM employees WHERE employee_id = ? LIMIT 1`,
      [user.employee_id]
    );
    if (rows?.[0]?.company_id) return Number(rows[0].company_id);
  }
  if (user.customer_id) {
    const [rows]: any = await dbPool.query(
      `SELECT company_id FROM customers WHERE customer_id = ? LIMIT 1`,
      [user.customer_id]
    );
    if (rows?.[0]?.company_id) return Number(rows[0].company_id);
  }
  return null;
}

/**
 * Middleware to enforce project-level & company-level access control.
 * - Super Admin: All companies & all projects.
 * - Admin / Accounts Manager: Only projects belonging to their own company_id.
 * - Manager / Project Manager: Only projects in their company AND assigned to them.
 * - Employee / Field Staff: Only projects in their company AND assigned to them.
 * - Customer Portal: Only projects in their company where they hold a customer/allotment record.
 */
export function requireProjectAccess(paramName: string = 'id') {
  const projectRepo = new ProjectRepository();
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return sendError(res, 'Authentication required', [], 401);
      }

      if (isSuperAdmin(user)) {
        return next();
      }

      const rawId =
        req.params[paramName] ??
        req.query[paramName] ??
        req.body?.[paramName] ??
        req.params.projectId ??
        req.params.id;

      if (!rawId) {
        return next();
      }

      const projectId = parseInt(String(rawId), 10);
      if (isNaN(projectId)) {
        return next();
      }

      const [projMeta]: any = await dbPool.query(
        `SELECT project_id, company_id, customer_id FROM projects WHERE project_id = ? AND is_deleted = 0 LIMIT 1`,
        [projectId]
      );
      if (!projMeta || projMeta.length === 0) {
        return sendError(res, 'Project not found', [], 404);
      }

      const userCompanyId = await resolveUserCompanyId(user);
      const projectCompanyId = projMeta[0].company_id ? Number(projMeta[0].company_id) : null;
      if (userCompanyId && projectCompanyId && userCompanyId !== projectCompanyId) {
        return sendError(res, 'Forbidden: You do not have access to another company\'s project.', [], 403);
      }

      if (isAdmin(user) || isAccountsRole(user)) {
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

      const userId = user.employee_id;
      const isMgr = isManagerRole(user);

      const project = await projectRepo.findById(
        projectId,
        isMgr ? userId : undefined,
        isMgr ? undefined : userId
      );
      if (!project) {
        return sendError(res, 'Forbidden: You do not have access to this project.', [], 403);
      }

      return next();
    } catch (err: any) {
      console.error('requireProjectAccess error:', err);
      return next(err);
    }
  };
}

/**
 * Middleware to enforce task-level access control (company + project + task assignment).
 */
export function requireTaskAccess(paramName: string = 'id') {
  const projectRepo = new ProjectRepository();
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = req.user;
      if (!user) {
        return sendError(res, 'Authentication required', [], 401);
      }
      if (isSuperAdmin(user)) {
        return next();
      }

      const rawId = req.params[paramName] ?? req.params.taskId ?? req.body?.task_id;
      if (!rawId) return next();
      const taskId = parseInt(String(rawId), 10);
      if (isNaN(taskId)) return next();

      const [taskRows]: any = await dbPool.query(
        `SELECT t.task_id, t.project_id, p.company_id
         FROM tasks t
         JOIN projects p ON t.project_id = p.project_id
         WHERE t.task_id = ? AND t.is_deleted = 0 AND p.is_deleted = 0
         LIMIT 1`,
        [taskId]
      );
      if (!taskRows || taskRows.length === 0) {
        return sendError(res, 'Task not found', [], 404);
      }

      const userCompanyId = await resolveUserCompanyId(user);
      const taskCompanyId = taskRows[0].company_id ? Number(taskRows[0].company_id) : null;
      if (userCompanyId && taskCompanyId && userCompanyId !== taskCompanyId) {
        return sendError(res, 'Forbidden: Task belongs to another company.', [], 403);
      }

      if (isAdmin(user) || isAccountsRole(user)) {
        return next();
      }

      if (isManagerRole(user)) {
        const project = await projectRepo.findById(taskRows[0].project_id, user.employee_id, undefined);
        if (!project) {
          return sendError(res, 'Forbidden: You are not assigned to this task\'s project.', [], 403);
        }
        return next();
      }

      // Employee / Staff must be assigned to this specific task
      const [assignRows]: any = await dbPool.query(
        `SELECT 1 FROM task_assignments WHERE task_id = ? AND employee_id = ? LIMIT 1`,
        [taskId, user.employee_id]
      );
      if (assignRows.length === 0) {
        return sendError(res, 'Forbidden: You are not assigned to this task.', [], 403);
      }

      return next();
    } catch (err: any) {
      console.error('requireTaskAccess error:', err);
      return next(err);
    }
  };
}
