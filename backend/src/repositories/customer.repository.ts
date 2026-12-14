import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface CustomerRow {
  customer_id: number;
  customer_code: string;
  customer_name: string;
  contact_person: string | null;
  contact_number: string | null;
  phone_country_code?: string | null;
  email: string | null;
  billing_email?: string | null;
  additional_recipients?: string | null;
  cc_recipients?: string | null;
  country_id: number | null;
  country_name?: string | null;
  country_code?: string | null;
  flag_emoji?: string | null;
  state: string | null;
  city: string | null;
  postal_code?: string | null;
  tax_identifier_type?: string | null;
  tax_identifier_value?: string | null;
  business_reg_type?: string | null;
  business_reg_value?: string | null;
  community_id: number | null;
  community_name?: string | null;
  nationality_id: number | null;
  nationality_name?: string | null;
  address: string | null;
  gst_number?: string | null;
  pan_number?: string | null;
  billing_state?: string | null;
  currency_id?: number | null;
  status: 'active' | 'inactive';
  project_count?: number;
  portal_enabled?: boolean;
  portal_login_identifier?: string | null;
  portal_status?: 'active' | 'inactive' | null;
  portal_last_login_at?: string | null;
  created_by: number | null;
  created_by_name?: string | null;
  updated_by: number | null;
  created_at: string;
  updated_at: string;
}

export class CustomerRepository {
  async findAll(filters: { search?: string; status?: string; companyId?: number } = {}): Promise<CustomerRow[]> {
    let sql = `
      SELECT
        c.*,
        co.country_name,
        co.country_code,
        co.flag_emoji,
        cm.community_name,
        n.nationality_name,
        e.name AS created_by_name,
        cpa.login_identifier AS portal_login_identifier,
        cpa.status AS portal_status,
        cpa.last_login_at AS portal_last_login_at,
        CASE WHEN cpa.id IS NOT NULL AND cpa.is_deleted = 0 THEN 1 ELSE 0 END AS portal_enabled,
        (SELECT COUNT(DISTINCT p.project_id)
         FROM projects p
         LEFT JOIN project_customers pc ON pc.project_id = p.project_id AND pc.is_deleted = 0
         WHERE (p.customer_id = c.customer_id OR pc.customer_id = c.customer_id)
           AND (p.is_deleted = 0 OR p.is_deleted IS NULL)
        ) AS project_count
      FROM customers c
      LEFT JOIN countries   co ON c.country_id     = co.country_id
      LEFT JOIN communities cm ON c.community_id   = cm.community_id
      LEFT JOIN nationalities n ON c.nationality_id = n.nationality_id
      LEFT JOIN employees   e  ON c.created_by     = e.employee_id
      LEFT JOIN customer_portal_accounts cpa ON c.customer_id = cpa.customer_id AND cpa.is_deleted = 0
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters.search?.trim()) {
      const t = `%${filters.search.trim()}%`;
      sql += ` AND (c.customer_name LIKE ? OR c.customer_code LIKE ? OR c.contact_person LIKE ? OR c.email LIKE ? OR c.city LIKE ? OR c.gst_number LIKE ? OR c.tax_identifier_value LIKE ?)`;
      params.push(t, t, t, t, t, t, t);
    }
    if (filters.status) {
      sql += ` AND c.status = ?`;
      params.push(filters.status);
    }
    if (filters.companyId) {
      sql += ` AND c.company_id = ?`;
      params.push(filters.companyId);
    }

    sql += ` ORDER BY c.customer_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows as CustomerRow[];
  }

  async findById(id: number, companyId?: number): Promise<CustomerRow | null> {
    let sql = `
      SELECT
        c.*,
        co.country_name,
        co.country_code,
        co.flag_emoji,
        cm.community_name,
        n.nationality_name,
        e.name AS created_by_name,
        cpa.login_identifier AS portal_login_identifier,
        cpa.status AS portal_status,
        cpa.last_login_at AS portal_last_login_at,
        CASE WHEN cpa.id IS NOT NULL AND cpa.is_deleted = 0 THEN 1 ELSE 0 END AS portal_enabled
      FROM customers c
      LEFT JOIN countries    co ON c.country_id     = co.country_id
      LEFT JOIN communities  cm ON c.community_id   = cm.community_id
      LEFT JOIN nationalities n ON c.nationality_id = n.nationality_id
      LEFT JOIN employees    e  ON c.created_by     = e.employee_id
      LEFT JOIN customer_portal_accounts cpa ON c.customer_id = cpa.customer_id AND cpa.is_deleted = 0
      WHERE c.customer_id = ?`;
    const params: any[] = [id];
    if (companyId) {
      sql += ` AND c.company_id = ?`;
      params.push(companyId);
    }
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return (rows[0] as CustomerRow) || null;
  }

  async findByCode(code: string, excludeId?: number): Promise<CustomerRow | null> {
    let sql = `SELECT * FROM customers WHERE customer_code = ?`;
    const params: any[] = [code.trim()];
    if (excludeId) { sql += ` AND customer_id != ?`; params.push(excludeId); }
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return (rows[0] as CustomerRow) || null;
  }

  async findByEmail(email: string, excludeId?: number): Promise<CustomerRow | null> {
    if (!email?.trim()) return null;
    let sql = `SELECT * FROM customers WHERE email = ?`;
    const params: any[] = [email.trim()];
    if (excludeId) { sql += ` AND customer_id != ?`; params.push(excludeId); }
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return (rows[0] as CustomerRow) || null;
  }

  async create(data: {
    customer_code: string;
    customer_name: string;
    contact_person?: string | null;
    contact_number?: string | null;
    phone_country_code?: string | null;
    email?: string | null;
    billing_email?: string | null;
    additional_recipients?: string | null;
    cc_recipients?: string | null;
    country_id?: number | null;
    state?: string | null;
    city?: string | null;
    postal_code?: string | null;
    tax_identifier_type?: string | null;
    tax_identifier_value?: string | null;
    business_reg_type?: string | null;
    business_reg_value?: string | null;
    community_id?: number | null;
    nationality_id?: number | null;
    address?: string | null;
    gst_number?: string | null;
    pan_number?: string | null;
    billing_state?: string | null;
    currency_id?: number | null;
    status?: 'active' | 'inactive';
    created_by?: number | null;
  }): Promise<number> {
    const taxVal = data.tax_identifier_value?.trim() || data.gst_number?.trim() || null;
    const bizVal = data.business_reg_value?.trim() || data.pan_number?.trim() || null;
    const countryId = data.country_id ? Number(data.country_id) : 1;
    const taxType = data.tax_identifier_type?.trim() || (countryId === 1 ? 'GSTIN' : 'TAX_ID');
    const bizType = data.business_reg_type?.trim() || (countryId === 1 ? 'PAN' : 'REG_ID');

    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO customers
         (customer_code, customer_name, contact_person, contact_number, phone_country_code, email, billing_email, additional_recipients, cc_recipients,
          country_id, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value,
          community_id, nationality_id, address, gst_number, pan_number, billing_state, currency_id, status, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.customer_code.trim(), data.customer_name.trim(),
        data.contact_person || null, data.contact_number || null, data.phone_country_code || '+91',
        data.email || null, data.billing_email || null, data.additional_recipients || null, data.cc_recipients || null,
        countryId, data.state || null,
        data.city || null, data.postal_code || null,
        taxType, taxVal, bizType, bizVal,
        data.community_id || null, data.nationality_id || null,
        data.address || null,
        taxVal, bizVal, data.billing_state || null,
        data.currency_id || null, data.status || 'active', data.created_by || null,
      ]
    );
    return result.insertId;
  }

  async update(id: number, data: Partial<CustomerRow> & { updated_by?: number | null }): Promise<boolean> {
    const fields: string[] = [];
    const params: any[] = [];
    const editable = [
      'customer_name','contact_person','contact_number','phone_country_code','email',
      'billing_email', 'additional_recipients', 'cc_recipients',
      'country_id','state','city','postal_code','tax_identifier_type','tax_identifier_value',
      'business_reg_type','business_reg_value','community_id','nationality_id','address',
      'gst_number','pan_number','billing_state','currency_id','status',
    ] as const;

    for (const key of editable) {
      if (data[key] !== undefined) {
        fields.push(`${key} = ?`);
        params.push(data[key] ?? null);
      }
    }

    // Bidirectional sync
    if (data.tax_identifier_value !== undefined && data.gst_number === undefined) {
      fields.push(`gst_number = ?`);
      params.push(data.tax_identifier_value ?? null);
    } else if (data.gst_number !== undefined && data.tax_identifier_value === undefined) {
      fields.push(`tax_identifier_value = ?`);
      params.push(data.gst_number ?? null);
    }

    if (data.business_reg_value !== undefined && data.pan_number === undefined) {
      fields.push(`pan_number = ?`);
      params.push(data.business_reg_value ?? null);
    } else if (data.pan_number !== undefined && data.business_reg_value === undefined) {
      fields.push(`business_reg_value = ?`);
      params.push(data.pan_number ?? null);
    }

    if (data.updated_by !== undefined) { fields.push('updated_by = ?'); params.push(data.updated_by); }
    if (!fields.length) return false;

    params.push(id);
    const [result] = await dbPool.query<ResultSetHeader>(
      `UPDATE customers SET ${fields.join(', ')} WHERE customer_id = ?`, params
    );
    return result.affectedRows > 0;
  }

  async delete(id: number): Promise<boolean> {
    const [result] = await dbPool.query<ResultSetHeader>(
      `DELETE FROM customers WHERE customer_id = ?`, [id]
    );
    return result.affectedRows > 0;
  }

  /** Check if customer has linked projects or allotments (prevent delete) */
  async getProjectCount(customerId: number): Promise<number> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT (
        (SELECT COUNT(*) FROM projects WHERE customer_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)) +
        (SELECT COUNT(*) FROM project_customers WHERE customer_id = ? AND is_deleted = 0)
      ) AS cnt`,
      [customerId, customerId]
    );
    return Number((rows[0] as any).cnt || 0);
  }

  /** Generate next customer code: CUST-0001, CUST-0002, etc. */
  async generateCode(): Promise<string> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT customer_code FROM customers ORDER BY customer_id DESC LIMIT 1`
    );
    if (rows.length === 0) return 'CUST-0001';
    const last = (rows[0] as any).customer_code as string;
    const match = last.match(/(\d+)$/);
    const next = match ? parseInt(match[1], 10) + 1 : 1;
    return `CUST-${String(next).padStart(4, '0')}`;
  }
}
