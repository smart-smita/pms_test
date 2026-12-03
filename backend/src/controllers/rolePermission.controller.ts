import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { dbPool } from '../config/db';
import { sendError, sendSuccess } from '../utils/apiResponse';
import { isSuperAdmin, isAdmin, resolveUserCompanyId } from '../middleware/projectAccess.middleware';
import { AuditService } from '../services/audit.service';

const PRIVILEGED_PLATFORM_CODES = new Set([
  'global_settings.manage',
  'company.manage',
  'settings_manage',
]);

export class RolePermissionController {
  /**
   * GET /api/v1/roles
   * Lists roles visible to the caller (Super Admin sees all; Admin sees own company + non-SuperAdmin system roles).
   */
  async listRoles(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const superAdmin = isSuperAdmin(req.user);
      const companyId = await resolveUserCompanyId(req.user);

      let query = `
        SELECT r.role_id, r.role_name, r.company_id, r.is_system, r.description, r.created_at,
               COUNT(DISTINCT rp.permission_id) AS permission_count
        FROM roles r
        LEFT JOIN role_permissions rp ON r.role_id = rp.role_id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (!superAdmin) {
        query += ` AND LOWER(r.role_name) NOT IN ('super admin', 'superadmin')`;
        if (companyId) {
          query += ` AND (r.company_id IS NULL OR r.company_id = ?)`;
          params.push(companyId);
        } else {
          query += ` AND r.company_id IS NULL`;
        }
      }

      query += ` GROUP BY r.role_id ORDER BY r.is_system DESC, r.role_id ASC`;
      const [rows]: any = await dbPool.query(query, params);
      return sendSuccess(res, 'Roles retrieved successfully', rows);
    } catch (err) {
      return next(err);
    }
  }

  /**
   * GET /api/v1/roles/permissions
   * Lists all available permissions grouped by module (Admin does not see platform-only permissions).
   */
  async listPermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const superAdmin = isSuperAdmin(req.user);
      const [rows]: any = await dbPool.query(
        `SELECT id, module, action, permission_code FROM permissions ORDER BY module ASC, action ASC`
      );

      const filtered = superAdmin
        ? rows
        : rows.filter((p: any) => !PRIVILEGED_PLATFORM_CODES.has(p.permission_code));

      return sendSuccess(res, 'Permissions retrieved successfully', filtered);
    } catch (err) {
      return next(err);
    }
  }

  /**
   * GET /api/v1/roles/:id/permissions
   */
  async getRolePermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const roleId = Number(req.params.id);
      if (!roleId) return sendError(res, 'Invalid role ID', [], 400);

      const superAdmin = isSuperAdmin(req.user);
      const companyId = await resolveUserCompanyId(req.user);

      const [roleRows]: any = await dbPool.query(
        `SELECT role_id, role_name, company_id, is_system, description FROM roles WHERE role_id = ? LIMIT 1`,
        [roleId]
      );
      if (!roleRows.length) return sendError(res, 'Role not found', [], 404);

      const role = roleRows[0];
      const roleLower = String(role.role_name || '').toLowerCase();
      if (!superAdmin && (roleLower === 'super admin' || roleLower === 'superadmin')) {
        return sendError(res, 'Forbidden: Cannot access Super Admin role.', [], 403);
      }
      if (!superAdmin && role.company_id && companyId && Number(role.company_id) !== companyId) {
        return sendError(res, 'Forbidden: Role belongs to another company.', [], 403);
      }

      const [permRows]: any = await dbPool.query(
        `SELECT p.id, p.module, p.action, p.permission_code
         FROM role_permissions rp
         JOIN permissions p ON rp.permission_id = p.id
         WHERE rp.role_id = ?
         ORDER BY p.module ASC, p.action ASC`,
        [roleId]
      );

      return sendSuccess(res, 'Role permissions retrieved', { role, permissions: permRows });
    } catch (err) {
      return next(err);
    }
  }

  /**
   * POST /api/v1/roles
   * Creates a new role (Super Admin: global or company-scoped; Admin: strictly own company).
   */
  async createRole(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const superAdmin = isSuperAdmin(req.user);
      if (!superAdmin && !isAdmin(req.user)) {
        return sendError(res, 'Forbidden: Only Super Admin or Admin can create roles.', [], 403);
      }

      const roleName = String(req.body?.role_name || '').trim();
      const description = String(req.body?.description || '').trim() || null;
      if (!roleName || roleName.length < 2) {
        return sendError(res, 'Role name must be at least 2 characters.', [], 400);
      }
      if (['super admin', 'superadmin'].includes(roleName.toLowerCase())) {
        return sendError(res, 'Forbidden: Cannot create Super Admin role.', [], 403);
      }

      const companyId = superAdmin
        ? (req.body?.company_id ? Number(req.body.company_id) : null)
        : await resolveUserCompanyId(req.user);

      const [existing]: any = await dbPool.query(
        `SELECT role_id FROM roles WHERE LOWER(role_name) = LOWER(?) LIMIT 1`,
        [roleName]
      );
      if (existing.length > 0) {
        return sendError(res, `Role '${roleName}' already exists.`, [], 409);
      }

      const [result]: any = await dbPool.query(
        `INSERT INTO roles (role_name, company_id, is_system, description) VALUES (?, ?, 0, ?)`,
        [roleName, companyId, description]
      );

      await AuditService.log({
        user_id: req.user?.employee_id || null,
        module: 'roles',
        action: 'create_role',
        description: `Created role ${roleName}`,
        record_id: result.insertId,
        new_value: { role_name: roleName, company_id: companyId },
        ip_address: req.ip || '127.0.0.1',
      });

      return sendSuccess(
        res,
        'Role created successfully',
        { role_id: result.insertId, role_name: roleName, company_id: companyId, is_system: 0, description },
        201
      );
    } catch (err) {
      return next(err);
    }
  }

  /**
   * PUT /api/v1/roles/:id/permissions
   * Replaces permission assignments for a role, enforcing anti-privilege-escalation checks.
   */
  async updateRolePermissions(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    const conn = await dbPool.getConnection();
    try {
      const roleId = Number(req.params.id);
      if (!roleId) {
        conn.release();
        return sendError(res, 'Invalid role ID', [], 400);
      }

      const superAdmin = isSuperAdmin(req.user);
      if (!superAdmin && !isAdmin(req.user)) {
        conn.release();
        return sendError(res, 'Forbidden: Only Super Admin or Admin can update role permissions.', [], 403);
      }

      const companyId = await resolveUserCompanyId(req.user);
      const [roleRows]: any = await conn.query(
        `SELECT role_id, role_name, company_id, is_system FROM roles WHERE role_id = ? LIMIT 1`,
        [roleId]
      );
      if (!roleRows.length) {
        conn.release();
        return sendError(res, 'Role not found', [], 404);
      }

      const targetRole = roleRows[0];
      const targetLower = String(targetRole.role_name || '').toLowerCase();

      if (targetLower === 'super admin' || targetLower === 'superadmin') {
        conn.release();
        return sendError(res, 'Forbidden: Super Admin permissions cannot be modified.', [], 403);
      }
      if (!superAdmin) {
        if (targetLower === 'admin') {
          conn.release();
          return sendError(res, 'Forbidden: Admin cannot modify global Admin role permissions.', [], 403);
        }
        if (targetRole.company_id && companyId && Number(targetRole.company_id) !== companyId) {
          conn.release();
          return sendError(res, 'Forbidden: Role belongs to another company.', [], 403);
        }
      }

      const permissionIds: number[] = Array.isArray(req.body?.permission_ids)
        ? req.body.permission_ids.map((id: any) => Number(id)).filter((id: number) => id > 0)
        : [];
      const permissionCodes: string[] = Array.isArray(req.body?.permission_codes)
        ? req.body.permission_codes.map((c: any) => String(c).trim()).filter(Boolean)
        : [];

      let resolvedPermRows: any[] = [];
      if (permissionIds.length > 0) {
        const [rows]: any = await conn.query(
          `SELECT id, permission_code FROM permissions WHERE id IN (?)`,
          [permissionIds]
        );
        resolvedPermRows = rows;
      } else if (permissionCodes.length > 0) {
        const [rows]: any = await conn.query(
          `SELECT id, permission_code FROM permissions WHERE permission_code IN (?)`,
          [permissionCodes]
        );
        resolvedPermRows = rows;
      }

      // Anti-escalation: non-SuperAdmin cannot grant platform-only permissions or permissions they lack
      if (!superAdmin) {
        const forbiddenAttempt = resolvedPermRows.find((p: any) =>
          PRIVILEGED_PLATFORM_CODES.has(p.permission_code)
        );
        if (forbiddenAttempt) {
          conn.release();
          return sendError(
            res,
            `Forbidden: Cannot assign platform-level permission '${forbiddenAttempt.permission_code}'.`,
            [],
            403
          );
        }
        const [callerPerms]: any = await conn.query(
          `SELECT p.id FROM role_permissions rp JOIN permissions p ON rp.permission_id = p.id WHERE rp.role_id = ?`,
          [req.user?.role_id || 0]
        );
        const callerPermSet = new Set(callerPerms.map((r: any) => Number(r.id)));
        const unheld = resolvedPermRows.find((p: any) => !callerPermSet.has(Number(p.id)));
        if (unheld) {
          conn.release();
          return sendError(
            res,
            `Forbidden: Cannot grant permission '${unheld.permission_code}' that your own role does not hold.`,
            [],
            403
          );
        }
      }

      await conn.beginTransaction();
      await conn.query(`DELETE FROM role_permissions WHERE role_id = ?`, [roleId]);
      if (resolvedPermRows.length > 0) {
        const values = resolvedPermRows.map((p: any) => [roleId, p.id]);
        await conn.query(`INSERT IGNORE INTO role_permissions (role_id, permission_id) VALUES ?`, [values]);
      }
      await conn.commit();

      await AuditService.log({
        user_id: req.user?.employee_id || null,
        module: 'roles',
        action: 'update_role_permissions',
        description: `Updated ${resolvedPermRows.length} permissions for role ${targetRole.role_name}`,
        record_id: roleId,
        new_value: {
          role_name: targetRole.role_name,
          permission_count: resolvedPermRows.length,
        },
        ip_address: req.ip || '127.0.0.1',
      });

      return sendSuccess(
        res,
        'Role permissions updated successfully',
        { role_id: roleId, permission_count: resolvedPermRows.length }
      );
    } catch (err) {
      await conn.rollback().catch(() => {});
      return next(err);
    } finally {
      conn.release();
    }
  }
}
