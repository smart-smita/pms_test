import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { sendError } from '../utils/apiResponse';
import { dbPool } from '../config/db';

export function requirePermission(moduleName: string, action: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return sendError(res, 'Authentication required', [], 401);
      }

      const roleName = String(req.user.role_name || '');
      const roleId = req.user.role_id;
      const isSuperAdmin = roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;
      const isAdmin = roleName === 'Admin' || roleId === 1 || isSuperAdmin;
      const isFieldStaff = roleName === 'Employee' || roleName === 'Site Engineer' || roleName === 'Store Keeper' || roleId === 3 || roleId === 2541 || roleId === 2542;
      const isCustomerPortal = roleName === 'Customer Portal' || req.user.user_type === 'customer' || roleId === 2544;

      // Customer Portal strict sandbox: view-only on customer-scoped modules & own profile
      if (isCustomerPortal) {
        const portalAllowedViewModules = [
          'customer_portal',
          'projects',
          'project_allocations',
          'project_customers',
          'quotations',
          'demands',
          'invoices',
          'payments',
          'documents',
          'profile',
        ];
        const isProfileSelfUpdate = moduleName === 'profile' && action === 'update';
        if (!isProfileSelfUpdate && (action !== 'view' || !portalAllowedViewModules.includes(moduleName))) {
          return sendError(res, `Forbidden: Customer Portal accounts do not have permission to ${action} ${moduleName}`, [], 403);
        }
        return next();
      }

      // Super Admin bypass: Full unrestricted access
      if (isSuperAdmin) {
        return next();
      }

      // Admin access: Full access to the Discipline Module, EXCEPT Settings
      if (isAdmin) {
        if (['settings', 'global_settings', 'work_category', 'company_settings', 'system_config', 'email_settings'].includes(moduleName)) {
          return sendError(res, 'Forbidden: Only Super Admin can view or modify system Settings', [], 403);
        }
        return next();
      }

      const isManager = roleName === 'Manager' || roleName === 'Project Manager' || roleId === 2 || roleId === 2540;

      // Manager restrictions: No system Settings, No global Masters management, No global Quotations
      if (isManager && ['settings', 'global_settings', 'work_category', 'company_settings', 'system_config', 'email_settings', 'masters', 'quotations'].includes(moduleName)) {
        return sendError(res, `Forbidden: Managers do not have access to ${moduleName}`, [], 403);
      }

      // Employee restrictions: No global quotations, invoices, demands, masters, settings, or global reports
      if (isFieldStaff && ['quotations', 'invoices', 'payments', 'demands', 'masters', 'settings', 'global_settings', 'company_settings', 'system_config', 'email_settings', 'reports'].includes(moduleName)) {
        return sendError(res, `Forbidden: Employees do not have access to ${moduleName}`, [], 403);
      }

      // Allow all authenticated users view access to baseline viewable modules
      if (action === 'view' && ['attendance', 'profile', 'dashboard', 'tasks', 'timesheets'].includes(moduleName)) {
        return next();
      }

      // Allow check-in and check-out
      if (moduleName === 'attendance' && action === 'create') {
        return next();
      }

      // For Project Manager, check permissions for both 'Project Manager' and 'Manager'
      const checkRoleNames = [roleName];
      if (roleName === 'Project Manager') {
        checkRoleNames.push('Manager');
      }

      // Check DB for permission using role_name or role_id
      const [rows]: any = await dbPool.query(
        `SELECT rp.id 
         FROM role_permissions rp
         JOIN permissions p ON rp.permission_id = p.id
         JOIN roles r ON rp.role_id = r.role_id
         WHERE (r.role_name IN (?) OR r.role_id = ?) AND p.module = ? AND p.action = ?`,
        [checkRoleNames, roleId || 0, moduleName, action]
      );

      if (rows.length === 0) {
        return sendError(res, `Forbidden: You do not have permission to ${action} ${moduleName}`, [], 403);
      }

      next();
    } catch (error) {
      console.error('Permission check error:', error);
      if (action === 'view') {
        return next();
      }
      return sendError(res, 'Internal server error checking permissions', [], 500);
    }
  };
}
