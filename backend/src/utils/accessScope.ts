import { dbPool } from '../config/db';
import { UserPayload } from '../types';
import {
  isSuperAdmin,
  isAdmin,
  isAccountsRole,
  isManagerRole,
  isCustomerPortalUser,
  resolveUserCompanyId,
} from '../middleware/projectAccess.middleware';
import { ProjectRepository } from '../repositories/project.repository';

const projectRepo = new ProjectRepository();

export class AccessDeniedError extends Error {
  statusCode = 403;
  constructor(message = 'Forbidden: Access denied') {
    super(message);
  }
}

/**
 * Verifies that the user has access to the given project (company ownership + manager/employee/customer assignment).
 */
export async function assertProjectAccess(user: UserPayload | undefined, projectId: number): Promise<void> {
  if (!user) throw new AccessDeniedError('Authentication required');
  if (isSuperAdmin(user)) return;

  const [rows]: any = await dbPool.query(
    `SELECT project_id, company_id, customer_id FROM projects WHERE project_id = ? AND is_deleted = 0 LIMIT 1`,
    [projectId]
  );
  if (!rows || rows.length === 0) return;

  const userCompanyId = await resolveUserCompanyId(user);
  const projCompanyId = rows[0].company_id ? Number(rows[0].company_id) : null;
  if (userCompanyId && projCompanyId && userCompanyId !== projCompanyId) {
    throw new AccessDeniedError('Forbidden: Project belongs to another company.');
  }

  if (isAdmin(user) || isAccountsRole(user)) return;

  if (isCustomerPortalUser(user)) {
    const cid = Number(user.customer_id || 0);
    const [custRows]: any = await dbPool.query(
      `SELECT 1 FROM projects p
       WHERE p.project_id = ? AND p.is_deleted = 0 AND (
         p.customer_id = ?
         OR EXISTS (SELECT 1 FROM project_customers pc WHERE pc.project_id = p.project_id AND pc.customer_id = ? AND pc.is_deleted = 0)
       ) LIMIT 1`,
      [projectId, cid, cid]
    );
    if (!custRows.length) throw new AccessDeniedError('Forbidden: You do not have access to this project.');
    return;
  }

  const isMgr = isManagerRole(user);
  const project = await projectRepo.findById(
    projectId,
    isMgr ? user.employee_id : undefined,
    isMgr ? undefined : user.employee_id
  );
  if (!project) {
    throw new AccessDeniedError('Forbidden: You do not have access to this project.');
  }
}

/**
 * Verifies that the user has access to the given quotation (company ownership + linked project assignment for Manager/Employee).
 */
export async function assertQuotationAccess(user: UserPayload | undefined, quotationId: number): Promise<void> {
  if (!user) throw new AccessDeniedError('Authentication required');
  if (isSuperAdmin(user)) return;

  const [rows]: any = await dbPool.query(
    `SELECT q.quotation_id, q.company_id, q.project_id, q.customer_id, p.company_id AS proj_company_id
     FROM quotations q
     LEFT JOIN projects p ON q.project_id = p.project_id
     WHERE q.quotation_id = ? AND q.is_deleted = 0
     LIMIT 1`,
    [quotationId]
  );
  if (!rows || rows.length === 0) return;

  const q = rows[0];
  const userCompanyId = await resolveUserCompanyId(user);
  const qCompanyId = q.company_id ? Number(q.company_id) : (q.proj_company_id ? Number(q.proj_company_id) : null);
  if (userCompanyId && qCompanyId && userCompanyId !== qCompanyId) {
    throw new AccessDeniedError('Forbidden: Quotation belongs to another company.');
  }

  if (isAdmin(user) || isAccountsRole(user)) return;

  if (isCustomerPortalUser(user)) {
    if (Number(q.customer_id || 0) !== Number(user.customer_id || 0)) {
      throw new AccessDeniedError('Forbidden: You do not have access to this quotation.');
    }
    return;
  }

  if (q.project_id) {
    await assertProjectAccess(user, Number(q.project_id));
  } else if (!isManagerRole(user)) {
    throw new AccessDeniedError('Forbidden: Employees cannot access unlinked quotations.');
  }
}

