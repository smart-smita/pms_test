import { Request, Response, NextFunction } from 'express';
import { SettingService } from '../services/setting.service';
import { sendError } from '../utils/apiResponse';
import { AuthenticatedRequest } from '../types';

/**
 * Middleware ensuring the current route's work category is enabled.
 * Supported categories: 'material' | 'labour' | 'discipline'
 * If the category is disabled, mutations (and blockAll requests) are rejected with 403 Forbidden.
 */
export function requireWorkCategory(
  requiredCategory: 'material' | 'labour' | 'discipline',
  options: { blockAll?: boolean } = {}
) {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      const isEnabled = await SettingService.isCategoryEnabled(requiredCategory);

      if (!isEnabled) {
        const isMutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method.toUpperCase());
        if (options.blockAll || isMutation) {
          const categoryLabels: Record<string, string> = {
            material: 'Material',
            labour: 'Labour & Contractor',
            discipline: 'Discipline',
          };
          const categoryLabel = categoryLabels[requiredCategory] || requiredCategory;
          return sendError(
            res,
            `Operation blocked: ${categoryLabel} operations are disabled by global work category configuration.`,
            [],
            403
          );
        }
      }

      next();
    } catch (err: any) {
      console.error('requireWorkCategory error:', err);
      next(err);
    }
  };
}

/**
 * Middleware ensuring only Super Admin has access.
 * Strict restriction for developer / global company-level settings such as Work Categories.
 */
export function requireSuperAdmin() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'Authentication required', [], 401);
    }
    const roleName = String(req.user.role_name || '').toLowerCase();
    const roleId = Number(req.user.role_id);
    const code = String(req.user.employee_code || '').toUpperCase();
    const isSuper =
      roleName === 'super admin' ||
      roleName === 'superadmin' ||
      roleId === 4 ||
      code === 'SUPERADMIN001' ||
      (Array.isArray(req.user.permissions) && req.user.permissions.includes('*'));

    if (!isSuper) {
      return sendError(
        res,
        'Forbidden: Only Superadmin has permission to view or modify global system settings.',
        [],
        403
      );
    }
    next();
  };
}

/**
 * Middleware ensuring only Admin or Super Admin has access.
 */
export function requireAdmin() {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'Authentication required', [], 401);
    }
    const roleName = String(req.user.role_name || '');
    const roleId = req.user.role_id;
    const isAdm = roleName === 'Admin' || roleId === 1 ||
                  roleName === 'Super Admin' || roleName === 'superadmin' || roleId === 4;

    if (!isAdm) {
      return sendError(
        res,
        'Forbidden: Only administrators can access this resource.',
        [],
        403
      );
    }
    next();
  };
}
