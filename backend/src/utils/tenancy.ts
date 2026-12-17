import { dbPool } from '../config/db';

export function isSuperAdminUser(user: any): boolean {
  const roleLower = String(user?.role_name || '').toLowerCase();
  return roleLower === 'super admin' || roleLower === 'superadmin';
}

/**
 * Derive authoritative company_id from authenticated JWT.
 * Non-Super-Admin users can never override their organization via request params/body.
 */
export function resolveCompanyId(user: any, requestedCompanyId?: number | string | null): number | null {
  if (isSuperAdminUser(user)) {
    if (requestedCompanyId !== undefined && requestedCompanyId !== null && requestedCompanyId !== '') {
      const n = Number(requestedCompanyId);
      return Number.isFinite(n) && n > 0 ? n : null;
    }
    return null;
  }
  const cid = Number(user?.company_id || 0);
  if (!cid) {
    throw new Error('Organization context is missing from authenticated session.');
  }
  return cid;
}

/**
 * Verify that a record belongs to the caller's organization (prevents cross-tenant IDOR).
 */
export async function assertOrgOwnership(
  table: string,
  idColumn: string,
  recordId: number,
  companyId: number | null
): Promise<boolean> {
  if (!companyId) return true; // Super Admin
  const [rows]: any = await dbPool.execute(
    `SELECT 1 FROM \`${table}\` WHERE \`${idColumn}\` = ? AND company_id = ? LIMIT 1`,
    [recordId, companyId]
  );
  return rows.length > 0;
}

/**
 * Concurrency-safe per-organization document numbering.
 */
export async function nextOrgDocumentNumber(
  companyId: number,
  docType: 'QT' | 'INV' | 'REC' | 'PO' | 'GRN' | 'DC' | 'EMP',
  defaultPrefix?: string
): Promise<string> {
  const conn = await dbPool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.execute(
      `INSERT IGNORE INTO organization_numbering_series (company_id, doc_type, prefix, next_number, padding)
       VALUES (?, ?, ?, 1, 4)`,
      [companyId, docType, defaultPrefix || docType]
    );
    const [rows]: any = await conn.execute(
      `SELECT id, prefix, next_number, padding
       FROM organization_numbering_series
       WHERE company_id = ? AND doc_type = ?
       FOR UPDATE`,
      [companyId, docType]
    );
    const row = rows[0];
    const numStr = String(row.next_number).padStart(Number(row.padding || 4), '0');
    const code = `${row.prefix}-${numStr}`;
    await conn.execute(
      `UPDATE organization_numbering_series SET next_number = next_number + 1 WHERE id = ?`,
      [row.id]
    );
    await conn.commit();
    return code;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

