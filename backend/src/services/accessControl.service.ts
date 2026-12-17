import { dbPool } from '../config/db';
import { isSuperAdminUser } from '../utils/tenancy';

export class AccessControlService {
  static async listDesignations(companyId: number) {
    const [rows]: any = await dbPool.execute(
      `SELECT * FROM designations WHERE company_id = ? ORDER BY designation_name ASC`,
      [companyId]
    );
    return rows;
  }

  static async upsertDesignation(
    companyId: number,
    data: { designation_code: string; designation_name: string; default_modules: string[]; status?: 'active' | 'inactive' }
  ) {
    await dbPool.execute(
      `INSERT INTO designations (company_id, designation_code, designation_name, default_modules, status)
       VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         designation_name = VALUES(designation_name),
         default_modules = VALUES(default_modules),
         status = VALUES(status)`,
      [
        companyId,
        data.designation_code.trim().toUpperCase(),
        data.designation_name.trim(),
        JSON.stringify(data.default_modules || []),
        data.status || 'active',
      ]
    );
    const [rows]: any = await dbPool.execute(
      `SELECT * FROM designations WHERE company_id = ? AND designation_code = ? LIMIT 1`,
      [companyId, data.designation_code.trim().toUpperCase()]
    );
    return rows[0];
  }

  static async assignEmployeeModules(companyId: number, employeeId: number, modules: string[], assignedBy: number) {
    await dbPool.execute(`DELETE FROM employee_module_assignments WHERE company_id = ? AND employee_id = ?`, [
      companyId,
      employeeId,
    ]);
    for (const mod of modules) {
      await dbPool.execute(
        `INSERT INTO employee_module_assignments (company_id, employee_id, module_code, is_allowed, assigned_by)
         VALUES (?, ?, ?, 1, ?)`,
        [companyId, employeeId, mod, assignedBy]
      );
    }
    return modules;
  }

  /**
   * Effective modules = organization_modules ∩ (employee_module_assignments || designation.default_modules).
   * Super Admin bypasses organization module restrictions.
   */
  static async getEffectiveModules(employeeId: number, companyId: number | null, roleName: string): Promise<string[]> {
    if (isSuperAdminUser({ role_name: roleName }) || !companyId) {
      return ['*'];
    }

    const [orgMods]: any = await dbPool.execute(
      `SELECT module_code FROM organization_modules WHERE company_id = ? AND is_enabled = 1`,
      [companyId]
    );
    const orgAllowed = orgMods.length > 0 ? new Set<string>(orgMods.map((r: any) => r.module_code)) : null;

    const [empMods]: any = await dbPool.execute(
      `SELECT module_code FROM employee_module_assignments WHERE company_id = ? AND employee_id = ? AND is_allowed = 1`,
      [companyId, employeeId]
    );
    const assigned = empMods.map((r: any) => r.module_code);

    if (!orgAllowed) return assigned;
    if (assigned.length === 0) return Array.from(orgAllowed);
    return assigned.filter((m: string) => orgAllowed.has(m));
  }
}

