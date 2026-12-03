import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { sendError } from '../utils/apiResponse';
import { dbPool } from '../config/db';

const PERMISSION_ALIASES: Record<string, string[]> = {
  'dashboard.view': ['dashboard_view'],
  'dashboard_view': ['dashboard.view'],
  'project.view': ['projects_view'],
  'projects_view': ['project.view'],
  'project.create': ['projects_create'],
  'projects_create': ['project.create'],
  'project.edit': ['projects_update'],
  'projects_update': ['project.edit'],
  'project.delete': ['projects_delete'],
  'projects_delete': ['project.delete'],
  'quotation.view': ['quotations_view'],
  'quotations_view': ['quotation.view'],
  'quotation.create': ['quotations_create'],
  'quotations_create': ['quotation.create'],
  'quotation.edit': ['quotations_update'],
  'quotations_update': ['quotation.edit'],
  'quotation.approve': ['quotations_approve'],
  'quotations_approve': ['quotation.approve'],
  'planning.manage': ['planning_manage', 'planning_view'],
  'planning_manage': ['planning.manage'],
  'task.view': ['tasks_view'],
  'tasks_view': ['task.view'],
  'task.create': ['tasks_create'],
  'tasks_create': ['task.create'],
  'task.update': ['tasks_update'],
  'tasks_update': ['task.update'],
  'task.assign': ['tasks_assign'],
  'tasks_assign': ['task.assign'],
  'vendor_invoice.view': ['vendor_invoices_view'],
  'vendor_invoices_view': ['vendor_invoice.view'],
  'vendor_invoice.create': ['vendor_invoices_create'],
  'vendor_invoices_create': ['vendor_invoice.create'],
  'vendor_invoice.approve': ['vendor_invoices_approve'],
  'vendor_invoices_approve': ['vendor_invoice.approve'],
  'report.view': ['reports_view'],
  'reports_view': ['report.view'],
  'report.export': ['reports_export'],
  'reports_export': ['report.export'],
  'master.view': ['masters_view'],
  'masters_view': ['master.view'],
  'master.manage': ['masters_manage'],
  'masters_manage': ['master.manage'],
  'company.view': ['company_profile_view'],
  'company_profile_view': ['company.view'],
  'company_settings.manage': ['company_profile_manage', 'company_settings_manage'],
  'company_profile_manage': ['company_settings.manage'],
  'company_settings_manage': ['company_settings.manage'],
  'global_settings.manage': ['settings_manage'],
  'settings_manage': ['global_settings.manage'],
};

export function isSuperAdminUser(user?: AuthenticatedRequest['user']): boolean {
  if (!user) return false;
  const roleName = String(user.role_name || '').toLowerCase();
  return (
    roleName === 'super admin' ||
    roleName === 'superadmin' ||
    (Array.isArray(user.permissions) && user.permissions.includes('*'))
  );
}

function buildCandidateCodes(moduleOrCode: string, action?: string): string[] {
  const candidates = new Set<string>();
  if (action) {
    candidates.add(`${moduleOrCode}_${action}`);
    candidates.add(`${moduleOrCode}.${action}`);
  } else {
    candidates.add(moduleOrCode);
    if (moduleOrCode.includes('.')) {
      candidates.add(moduleOrCode.replace(/\./g, '_'));
    }
  }
  for (const code of Array.from(candidates)) {
    const aliases = PERMISSION_ALIASES[code];
    if (aliases) {
      aliases.forEach((a) => candidates.add(a));
    }
  }
  return Array.from(candidates);
}

export function requirePermission(moduleOrCode: string, action?: string) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return sendError(res, 'Authentication required', [], 401);
      }

      const roleName = String(req.user.role_name || '');
      const roleId = req.user.role_id;
      const isSuperAdmin = isSuperAdminUser(req.user);
      const isCustomerPortal =
        roleName === 'Customer Portal' || req.user.user_type === 'customer' || roleId === 2544;

      const effectiveModule = action ? moduleOrCode : moduleOrCode.split('.')[0];
      const effectiveAction = action || moduleOrCode.split('.').slice(1).join('.') || 'view';

      // Customer Portal strict sandbox: view-only on customer-scoped modules & own profile
      if (isCustomerPortal) {
        const portalAllowedViewModules = [
          'customer_portal',
          'projects',
          'project',
          'project_allocations',
          'project_customers',
          'quotations',
          'quotation',
          'demands',
          'customer_demand',
          'invoices',
          'customer_invoice',
          'payments',
          'customer_receipt',
          'documents',
          'profile',
          'dashboard',
        ];
        const isProfileSelfUpdate = effectiveModule === 'profile' && effectiveAction === 'update';
        if (
          !isProfileSelfUpdate &&
          (effectiveAction !== 'view' || !portalAllowedViewModules.includes(effectiveModule))
        ) {
          return sendError(
            res,
            `Forbidden: Customer Portal accounts do not have permission to ${effectiveAction} ${effectiveModule}`,
            [],
            403
          );
        }
        return next();
      }

      // Super Admin: Full unrestricted platform access
      if (isSuperAdmin) {
        return next();
      }

      // Platform-level settings & all-company management are strictly Super Admin only
      const platformOnlyModules = [
        'global_settings',
        'work_category',
        'system_config',
        'email_settings',
      ];
      if (
        platformOnlyModules.includes(effectiveModule) ||
        moduleOrCode === 'global_settings.manage' ||
        moduleOrCode === 'company.manage'
      ) {
        return sendError(
          res,
          'Forbidden: Only Super Admin can access or modify global platform settings.',
          [],
          403
        );
      }

      // Allow any authenticated user to manage their own profile/password
      if (effectiveModule === 'profile' && ['view', 'update'].includes(effectiveAction)) {
        return next();
      }

      const candidateCodes = buildCandidateCodes(moduleOrCode, action);

      // Query live DB role_permissions so dynamic permission updates apply immediately
      const [rows]: any = await dbPool.query(
        `SELECT rp.id
         FROM role_permissions rp
         JOIN permissions p ON rp.permission_id = p.id
         WHERE rp.role_id = ?
           AND (
             p.permission_code IN (?)
             OR (p.module = ? AND p.action = ?)
           )
         LIMIT 1`,
        [roleId || 0, candidateCodes, effectiveModule, effectiveAction]
      );

      if (rows.length === 0) {
        return sendError(
          res,
          `Forbidden: You do not have permission (${moduleOrCode}${action ? `:${action}` : ''})`,
          [],
          403
        );
      }

      return next();
    } catch (error) {
      console.error('Permission check error:', error);
      return sendError(res, 'Internal server error checking permissions', [], 500);
    }
  };
}

export function requireAnyPermission(codes: string[]) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        return sendError(res, 'Authentication required', [], 401);
      }
      if (isSuperAdminUser(req.user)) {
        return next();
      }

      const allCandidates = Array.from(
        new Set(codes.flatMap((c) => buildCandidateCodes(c)))
      );

      const [rows]: any = await dbPool.query(
        `SELECT rp.id
         FROM role_permissions rp
         JOIN permissions p ON rp.permission_id = p.id
         WHERE rp.role_id = ? AND p.permission_code IN (?)
         LIMIT 1`,
        [req.user.role_id || 0, allCandidates]
      );

      if (rows.length === 0) {
        return sendError(
          res,
          `Forbidden: Missing required permission (${codes.join(' or ')})`,
          [],
          403
        );
      }

      return next();
    } catch (error) {
      console.error('requireAnyPermission error:', error);
      return sendError(res, 'Internal server error checking permissions', [], 500);
    }
  };
}
