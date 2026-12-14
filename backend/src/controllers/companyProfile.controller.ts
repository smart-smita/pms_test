import { Response, NextFunction } from 'express';
import { AuthenticatedRequest } from '../types';
import { CompanyProfileService } from '../services/companyProfile.service';

const isAuthorizedForBanking = (user: any): boolean => {
  if (!user) return false;
  const role = String(user.role_name || '').toLowerCase();
  if (role === 'super admin' || role === 'admin' || role === 'accounts') return true;
  const perms: string[] = Array.isArray(user.permissions) ? user.permissions : [];
  return perms.includes('company_profile_view_banking') || perms.includes('company_profile_manage_banking');
};

export class CompanyProfileController {
  static async getResolved(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const projectId = req.query.project_id ? Number(req.query.project_id) : null;
      const locationId = req.query.location_id ? Number(req.query.location_id) : null;
      const bankAccountId = req.query.bank_account_id ? Number(req.query.bank_account_id) : null;
      const includeBanking = isAuthorizedForBanking(req.user);

      const resolved = await CompanyProfileService.getResolvedContext({
        projectId,
        locationId,
        bankAccountId,
        includeBanking,
      });

      res.json({ success: true, data: resolved });
    } catch (err) {
      next(err);
    }
  }

  static async getFull(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const profile = await CompanyProfileService.getActiveProfile();
      const locations = await CompanyProfileService.getLocations(false);
      const canBank = isAuthorizedForBanking(req.user);
      const bankAccounts = canBank ? await CompanyProfileService.getBankAccounts(false) : [];
      res.json({
        success: true,
        data: { profile, locations, bankAccounts },
      });
    } catch (err) {
      next(err);
    }
  }

  static async upsertProfile(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.body.company_name?.trim()) {
        return res.status(400).json({ success: false, message: 'Company Name is required' });
      }
      const userId = req.user?.employee_id || 1;
      const updated = await CompanyProfileService.upsertProfile(req.body, userId);
      res.json({ success: true, message: 'Company profile saved successfully', data: updated });
    } catch (err) {
      next(err);
    }
  }

  static async getLocations(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const onlyActive = req.query.active === 'true';
      const locations = await CompanyProfileService.getLocations(onlyActive);
      res.json({ success: true, data: locations });
    } catch (err) {
      next(err);
    }
  }

  static async createLocation(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.body.location_name?.trim()) {
        return res.status(400).json({ success: false, message: 'Location Name is required' });
      }
      const userId = req.user?.employee_id || 1;
      const loc = await CompanyProfileService.createLocation(req.body, userId);
      res.status(201).json({ success: true, message: 'Branch location created', data: loc });
    } catch (err) {
      next(err);
    }
  }

  static async updateLocation(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = req.user?.employee_id || 1;
      const loc = await CompanyProfileService.updateLocation(id, req.body, userId);
      if (!loc) return res.status(404).json({ success: false, message: 'Location not found' });
      res.json({ success: true, message: 'Branch location updated', data: loc });
    } catch (err) {
      next(err);
    }
  }

  static async getBankAccounts(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!isAuthorizedForBanking(req.user)) {
        return res.status(403).json({ success: false, message: 'Not authorized to view banking information' });
      }
      const onlyActive = req.query.active === 'true';
      const accounts = await CompanyProfileService.getBankAccounts(onlyActive);
      res.json({ success: true, data: accounts });
    } catch (err) {
      next(err);
    }
  }

  static async createBankAccount(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      if (!req.body.bank_name?.trim() || !req.body.account_number?.trim()) {
        return res.status(400).json({ success: false, message: 'Bank Name and Account Number are required' });
      }
      const userId = req.user?.employee_id || 1;
      const acc = await CompanyProfileService.createBankAccount(req.body, userId);
      res.status(201).json({ success: true, message: 'Bank account added', data: acc });
    } catch (err) {
      next(err);
    }
  }

  static async updateBankAccount(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = req.user?.employee_id || 1;
      const acc = await CompanyProfileService.updateBankAccount(id, req.body, userId);
      if (!acc) return res.status(404).json({ success: false, message: 'Bank account not found' });
      res.json({ success: true, message: 'Bank account updated', data: acc });
    } catch (err) {
      next(err);
    }
  }

  static async listOrganizations(_req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { dbPool } = await import('../config/db');
      const [rows]: any = await dbPool.query(
        `SELECT cp.profile_id, cp.company_name, cp.short_name, cp.primary_email, cp.phone,
                cp.country, cp.country_code, cp.status, cp.is_default, cp.created_at,
                (SELECT COUNT(*) FROM employees e WHERE e.company_id = cp.profile_id AND e.is_deleted = 0) AS employee_count,
                (SELECT COUNT(*) FROM projects p WHERE p.company_id = cp.profile_id AND (p.is_deleted = 0 OR p.is_deleted IS NULL)) AS project_count
         FROM company_profiles cp
         ORDER BY cp.is_default DESC, cp.profile_id ASC`
      );
      res.json({ success: true, data: rows });
    } catch (err) {
      next(err);
    }
  }

  static async createOrganization(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { dbPool } = await import('../config/db');
      const bcrypt = (await import('bcrypt')).default;
      const { company_name, short_name, primary_email, phone, country, admin_name, admin_email, admin_password } = req.body;
      if (!company_name || !admin_email || !admin_password) {
        return res.status(400).json({ success: false, message: 'company_name, admin_email, and admin_password are required' });
      }
      const conn = await dbPool.getConnection();
      try {
        await conn.beginTransaction();
        const [cpRes]: any = await conn.query(
          `INSERT INTO company_profiles (company_name, short_name, primary_email, phone, country, status, is_default, created_by)
           VALUES (?, ?, ?, ?, ?, 'active', 0, ?)`,
          [company_name, short_name || null, primary_email || admin_email, phone || null, country || 'India', req.user?.employee_id || null]
        );
        const orgId = cpRes.insertId;
        const [roleRows]: any = await conn.query(`SELECT role_id FROM roles WHERE role_name = 'Admin' LIMIT 1`);
        const adminRoleId = roleRows?.[0]?.role_id || 1;
        const hash = await bcrypt.hash(String(admin_password), 10);
        const empCode = `ORG${orgId}-ADM1`;
        await conn.query(
          `INSERT INTO employees (employee_code, name, email, password_hash, role_id, company_id, status, hr_status, has_login_access)
           VALUES (?, ?, ?, ?, ?, ?, 'active', 'active', 1)`,
          [empCode, admin_name || `${company_name} Admin`, admin_email, hash, adminRoleId, orgId]
        );
        await conn.commit();
        res.status(201).json({ success: true, message: 'Organization & Client Admin created', data: { profile_id: orgId, company_name } });
      } catch (e) {
        await conn.rollback();
        throw e;
      } finally {
        conn.release();
      }
    } catch (err) {
      next(err);
    }
  }

  static async toggleOrganizationStatus(req: AuthenticatedRequest, res: Response, next: NextFunction) {
    try {
      const { dbPool } = await import('../config/db');
      const id = Number(req.params.id);
      const { status } = req.body;
      if (!['active', 'inactive'].includes(status)) {
        return res.status(400).json({ success: false, message: 'status must be active or inactive' });
      }
      await dbPool.query(`UPDATE company_profiles SET status = ?, updated_by = ? WHERE profile_id = ?`, [status, req.user?.employee_id || null, id]);
      res.json({ success: true, message: `Organization ${status === 'active' ? 'activated' : 'suspended'}` });
    } catch (err) {
      next(err);
    }
  }
}
