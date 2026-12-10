import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { AuditService } from './audit.service';

export interface VendorData {
  vendor_id?: number;
  vendor_code: string;
  vendor_name: string;
  vendor_type: 'material' | 'equipment' | 'contractor' | 'general';
  country_id?: number | null;
  country_name?: string | null;
  country_code?: string | null;
  flag_emoji?: string | null;
  contact_person?: string | null;
  email?: string | null;
  phone?: string | null;
  phone_country_code?: string | null;
  address?: string | null;
  state?: string | null;
  city?: string | null;
  postal_code?: string | null;
  tax_identifier_type?: string | null;
  tax_identifier_value?: string | null;
  business_reg_type?: string | null;
  business_reg_value?: string | null;
  gst_number?: string | null;
  pan_number?: string | null;
  bank_name?: string | null;
  account_number?: string | null;
  ifsc_code?: string | null;
  swift_bic?: string | null;
  iban?: string | null;
  routing_number?: string | null;
  payment_terms_days?: number;
  currency_id?: number | null;
  currency_code?: string | null;
  currency_symbol?: string | null;
  opening_balance?: number;
  notes?: string | null;
  documents_json?: any;
  categories?: ('labour' | 'materials' | 'discipline')[];
  status: 'active' | 'inactive';
  created_at?: string;
  updated_at?: string;
}

export class VendorService {
  private async attachCategories(rows: any[]): Promise<VendorData[]> {
    if (!rows.length) return [];
    const ids = rows.map((r) => r.vendor_id);
    const [catRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT vendor_id, category FROM vendor_category_mappings WHERE vendor_id IN (?)`,
      [ids]
    );
    const map = new Map<number, ('labour' | 'materials' | 'discipline')[]>();
    for (const c of catRows) {
      const list = map.get(c.vendor_id) || [];
      list.push(c.category);
      map.set(c.vendor_id, list);
    }
    return rows.map((r) => ({
      ...r,
      categories: map.get(r.vendor_id) || [],
      documents_json: typeof r.documents_json === 'string' ? JSON.parse(r.documents_json) : (r.documents_json || []),
    }));
  }

  private async syncCategories(vendorId: number, categories?: string[], fallbackType?: string) {
    const valid = new Set(['labour', 'materials', 'discipline']);
    let finalCats = (categories || []).filter((c) => valid.has(c));
    if (finalCats.length === 0 && fallbackType) {
      if (fallbackType === 'material') finalCats = ['materials'];
      else if (fallbackType === 'contractor') finalCats = ['discipline', 'labour'];
      else finalCats = ['discipline'];
    }
    await dbPool.query(`DELETE FROM vendor_category_mappings WHERE vendor_id = ?`, [vendorId]);
    for (const cat of finalCats) {
      await dbPool.query(
        `INSERT IGNORE INTO vendor_category_mappings (vendor_id, category) VALUES (?, ?)`,
        [vendorId, cat]
      );
    }
  }

  async getAll(filters?: { vendor_type?: string; category?: string; search?: string; status?: string; country_id?: number }): Promise<VendorData[]> {
    let sql = `
      SELECT v.*, c.country_name, c.country_code, c.flag_emoji,
             cur.currency_code, cur.symbol AS currency_symbol
      FROM vendors v
      LEFT JOIN countries c ON v.country_id = c.country_id
      LEFT JOIN currencies cur ON v.currency_id = cur.currency_id
      WHERE (v.is_deleted = 0 OR v.is_deleted IS NULL)
    `;
    const params: any[] = [];

    if (filters?.vendor_type) {
      sql += ` AND v.vendor_type = ?`;
      params.push(filters.vendor_type);
    }
    if (filters?.category) {
      sql += ` AND EXISTS (SELECT 1 FROM vendor_category_mappings vcm WHERE vcm.vendor_id = v.vendor_id AND vcm.category = ?)`;
      params.push(filters.category);
    }
    if (filters?.status) {
      sql += ` AND v.status = ?`;
      params.push(filters.status);
    }
    if (filters?.country_id) {
      sql += ` AND v.country_id = ?`;
      params.push(filters.country_id);
    }
    if (filters?.search) {
      sql += ` AND (v.vendor_name LIKE ? OR v.vendor_code LIKE ? OR v.contact_person LIKE ? OR v.gst_number LIKE ? OR v.tax_identifier_value LIKE ?)`;
      const term = `%${filters.search}%`;
      params.push(term, term, term, term, term);
    }

    sql += ` ORDER BY v.vendor_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return this.attachCategories(rows);
  }

  async getById(id: number): Promise<VendorData | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT v.*, c.country_name, c.country_code, c.flag_emoji,
              cur.currency_code, cur.symbol AS currency_symbol
       FROM vendors v
       LEFT JOIN countries c ON v.country_id = c.country_id
       LEFT JOIN currencies cur ON v.currency_id = cur.currency_id
       WHERE v.vendor_id = ? AND (v.is_deleted = 0 OR v.is_deleted IS NULL)`,
      [id]
    );
    if (rows.length === 0) return null;
    const enriched = await this.attachCategories(rows);
    return enriched[0];
  }

  async create(data: VendorData, userId: number, ipAddress?: string): Promise<VendorData> {
    if (!data.vendor_name?.trim()) throw new Error('vendor_name is required');
    if (!data.vendor_code?.trim()) throw new Error('vendor_code is required');

    // Duplicate check (code & normalized name)
    const [existing]: any = await dbPool.query(
      `SELECT vendor_id FROM vendors
       WHERE (vendor_code = ? OR LOWER(TRIM(vendor_name)) = LOWER(?))
         AND (is_deleted = 0 OR is_deleted IS NULL)`,
      [data.vendor_code.trim(), data.vendor_name.trim()]
    );
    if (existing.length > 0) {
      throw new Error(`Vendor '${data.vendor_name.trim()}' (${data.vendor_code.trim()}) is already registered`);
    }

    // Bi-directional compatibility between legacy GSTIN/PAN and international tax identifiers
    const countryId = data.country_id ? Number(data.country_id) : 1;
    const taxType = data.tax_identifier_type?.trim() || (countryId === 1 ? 'GSTIN' : 'TAX_ID');
    const taxVal = data.tax_identifier_value?.trim() || data.gst_number?.trim() || null;
    const bizType = data.business_reg_type?.trim() || (countryId === 1 ? 'PAN' : 'REG_ID');
    const bizVal = data.business_reg_value?.trim() || data.pan_number?.trim() || null;
    const legacyGst = data.gst_number?.trim() || taxVal;
    const legacyPan = data.pan_number?.trim() || bizVal;

    const sql = `
      INSERT INTO vendors (
        vendor_code, vendor_name, vendor_type, country_id, currency_id, contact_person, email, phone, phone_country_code,
        address, state, city, postal_code, tax_identifier_type, tax_identifier_value, business_reg_type, business_reg_value,
        gst_number, pan_number, bank_name, account_number, ifsc_code, swift_bic, iban, routing_number,
        payment_terms_days, opening_balance, notes, documents_json, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const [res] = await dbPool.query<ResultSetHeader>(sql, [
      data.vendor_code.trim(),
      data.vendor_name.trim(),
      data.vendor_type || (data.categories?.includes('materials') ? 'material' : 'contractor'),
      countryId,
      data.currency_id ? Number(data.currency_id) : null,
      data.contact_person?.trim() || null,
      data.email?.trim() || null,
      data.phone?.trim() || null,
      data.phone_country_code?.trim() || '+91',
      data.address?.trim() || null,
      data.state?.trim() || null,
      data.city?.trim() || null,
      data.postal_code?.trim() || null,
      taxType,
      taxVal,
      bizType,
      bizVal,
      legacyGst,
      legacyPan,
      data.bank_name?.trim() || null,
      data.account_number?.trim() || null,
      data.ifsc_code?.trim() || null,
      data.swift_bic?.trim() || null,
      data.iban?.trim() || null,
      data.routing_number?.trim() || null,
      data.payment_terms_days ? Number(data.payment_terms_days) : 30,
      data.opening_balance !== undefined ? Number(data.opening_balance) : 0,
      data.notes?.trim() || null,
      data.documents_json ? JSON.stringify(data.documents_json) : null,
      data.status || 'active'
    ]);

    await this.syncCategories(res.insertId, data.categories, data.vendor_type);
    const created = (await this.getById(res.insertId))!;

    await AuditService.log({
      user_id: userId,
      action: 'CREATE_VENDOR',
      module: 'vendors',
      description: `Created vendor '${created.vendor_name}' (${created.vendor_code}) - Type: ${created.vendor_type} - Country: ${countryId}`,
      record_id: created.vendor_id,
      new_value: created,
      ip_address: ipAddress
    });

    return created;
  }

  async update(id: number, data: Partial<VendorData>, userId: number, ipAddress?: string): Promise<VendorData> {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Vendor with ID ${id} not found`);

    if (data.vendor_name?.trim() || data.vendor_code?.trim()) {
      const checkName = data.vendor_name?.trim() || existing.vendor_name;
      const checkCode = data.vendor_code?.trim() || existing.vendor_code;
      const [dups]: any = await dbPool.query(
        `SELECT vendor_id FROM vendors
         WHERE vendor_id != ?
           AND (vendor_code = ? OR LOWER(TRIM(vendor_name)) = LOWER(?))
           AND (is_deleted = 0 OR is_deleted IS NULL)`,
        [id, checkCode, checkName]
      );
      if (dups.length > 0) {
        throw new Error(`Vendor '${checkName}' (${checkCode}) is already registered`);
      }
    }

    const fields: string[] = [];
    const params: any[] = [];

    if (data.vendor_name !== undefined) { fields.push('vendor_name = ?'); params.push(data.vendor_name.trim()); }
    if (data.vendor_type !== undefined) { fields.push('vendor_type = ?'); params.push(data.vendor_type); }
    if (data.country_id !== undefined) { fields.push('country_id = ?'); params.push(data.country_id ? Number(data.country_id) : 1); }
    if (data.contact_person !== undefined) { fields.push('contact_person = ?'); params.push(data.contact_person?.trim() || null); }
    if (data.email !== undefined) { fields.push('email = ?'); params.push(data.email?.trim() || null); }
    if (data.phone !== undefined) { fields.push('phone = ?'); params.push(data.phone?.trim() || null); }
    if (data.phone_country_code !== undefined) { fields.push('phone_country_code = ?'); params.push(data.phone_country_code?.trim() || '+91'); }
    if (data.address !== undefined) { fields.push('address = ?'); params.push(data.address?.trim() || null); }
    if (data.state !== undefined) { fields.push('state = ?'); params.push(data.state?.trim() || null); }
    if (data.city !== undefined) { fields.push('city = ?'); params.push(data.city?.trim() || null); }
    if (data.postal_code !== undefined) { fields.push('postal_code = ?'); params.push(data.postal_code?.trim() || null); }
    
    // Tax Identifiers
    if (data.tax_identifier_type !== undefined) { fields.push('tax_identifier_type = ?'); params.push(data.tax_identifier_type?.trim() || null); }
    if (data.tax_identifier_value !== undefined) { 
      fields.push('tax_identifier_value = ?'); params.push(data.tax_identifier_value?.trim() || null);
      fields.push('gst_number = ?'); params.push(data.tax_identifier_value?.trim() || null);
    } else if (data.gst_number !== undefined) {
      fields.push('gst_number = ?'); params.push(data.gst_number?.trim() || null);
      fields.push('tax_identifier_value = ?'); params.push(data.gst_number?.trim() || null);
    }

    // Business Reg Identifiers
    if (data.business_reg_type !== undefined) { fields.push('business_reg_type = ?'); params.push(data.business_reg_type?.trim() || null); }
    if (data.business_reg_value !== undefined) {
      fields.push('business_reg_value = ?'); params.push(data.business_reg_value?.trim() || null);
      fields.push('pan_number = ?'); params.push(data.business_reg_value?.trim() || null);
    } else if (data.pan_number !== undefined) {
      fields.push('pan_number = ?'); params.push(data.pan_number?.trim() || null);
      fields.push('business_reg_value = ?'); params.push(data.pan_number?.trim() || null);
    }

    if (data.bank_name !== undefined) { fields.push('bank_name = ?'); params.push(data.bank_name?.trim() || null); }
    if (data.account_number !== undefined) { fields.push('account_number = ?'); params.push(data.account_number?.trim() || null); }
    if (data.ifsc_code !== undefined) { fields.push('ifsc_code = ?'); params.push(data.ifsc_code?.trim() || null); }
    if (data.swift_bic !== undefined) { fields.push('swift_bic = ?'); params.push(data.swift_bic?.trim() || null); }
    if (data.iban !== undefined) { fields.push('iban = ?'); params.push(data.iban?.trim() || null); }
    if (data.routing_number !== undefined) { fields.push('routing_number = ?'); params.push(data.routing_number?.trim() || null); }
    if (data.payment_terms_days !== undefined) { fields.push('payment_terms_days = ?'); params.push(Number(data.payment_terms_days)); }
    if (data.currency_id !== undefined) { fields.push('currency_id = ?'); params.push(data.currency_id ? Number(data.currency_id) : null); }
    if (data.opening_balance !== undefined) { fields.push('opening_balance = ?'); params.push(Number(data.opening_balance)); }
    if (data.notes !== undefined) { fields.push('notes = ?'); params.push(data.notes?.trim() || null); }
    if (data.documents_json !== undefined) { fields.push('documents_json = ?'); params.push(data.documents_json ? JSON.stringify(data.documents_json) : null); }
    if (data.status !== undefined) { fields.push('status = ?'); params.push(data.status); }

    if (fields.length > 0) {
      params.push(id);
      await dbPool.query(`UPDATE vendors SET ${fields.join(', ')} WHERE vendor_id = ?`, params);
    }

    if (data.categories !== undefined) {
      await this.syncCategories(id, data.categories, data.vendor_type || existing.vendor_type);
    }

    const updated = (await this.getById(id))!;

    await AuditService.log({
      user_id: userId,
      action: 'UPDATE_VENDOR',
      module: 'vendors',
      description: `Updated vendor '${updated.vendor_name}' (${updated.vendor_code})`,
      record_id: updated.vendor_id,
      old_value: existing,
      new_value: updated,
      ip_address: ipAddress
    });

    return updated;
  }

  async delete(id: number, userId: number, ipAddress?: string): Promise<boolean> {
    const existing = await this.getById(id);
    if (!existing) throw new Error(`Vendor with ID ${id} not found`);

    // Guard: Check if linked to any purchase orders or invoices
    const [poRows]: any = await dbPool.query(`SELECT COUNT(*) as cnt FROM purchase_orders WHERE vendor_id = ?`, [id]);
    if (Number(poRows[0]?.cnt || 0) > 0) {
      throw new Error(`Cannot delete vendor '${existing.vendor_name}'. It is referenced by active Purchase Orders.`);
    }
    const [vqRows]: any = await dbPool.query(`SELECT COUNT(*) as cnt FROM vendor_quotations WHERE vendor_id = ? AND is_deleted = 0`, [id]);
    if (Number(vqRows[0]?.cnt || 0) > 0) {
      throw new Error(`Cannot delete vendor '${existing.vendor_name}'. It is referenced by Vendor Quotations.`);
    }
    const [viRows]: any = await dbPool.query(`SELECT COUNT(*) as cnt FROM vendor_invoices WHERE vendor_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)`, [id]);
    if (Number(viRows[0]?.cnt || 0) > 0) {
      throw new Error(`Cannot delete vendor '${existing.vendor_name}'. It is referenced by Vendor Invoices.`);
    }

    await dbPool.query(`UPDATE vendors SET is_deleted = 1, deleted_at = NOW() WHERE vendor_id = ?`, [id]);

    await AuditService.log({
      user_id: userId,
      action: 'DELETE_VENDOR',
      module: 'vendors',
      description: `Soft deleted vendor '${existing.vendor_name}' (${existing.vendor_code})`,
      record_id: id,
      old_value: existing,
      ip_address: ipAddress
    });

    return true;
  }

  async getLedger(vendorId: number) {
    const vendor = await this.getById(vendorId);
    if (!vendor) throw new Error(`Vendor with ID ${vendorId} not found`);

    const [quotations] = await dbPool.query<RowDataPacket[]>(
      `SELECT vq.id, vq.quotation_number, vq.quotation_date, vq.grand_total, vq.status,
              p.project_name, pw.wbs_name AS discipline_name
       FROM vendor_quotations vq
       LEFT JOIN projects p ON vq.project_id = p.project_id
       LEFT JOIN project_wbs pw ON vq.project_wbs_id = pw.id
       WHERE vq.vendor_id = ? AND vq.is_deleted = 0
       ORDER BY vq.quotation_date DESC, vq.id DESC`,
      [vendorId]
    );

    const [invoices] = await dbPool.query<RowDataPacket[]>(
      `SELECT vi.vendor_invoice_id, vi.invoice_number, vi.reference_number, vi.invoice_date, vi.due_date,
              vi.payable_amount, vi.paid_amount, vi.balance_amount, vi.payment_status, vi.project_id,
              p.project_name, pw.wbs_name AS discipline_name
       FROM vendor_invoices vi
       LEFT JOIN projects p ON vi.project_id = p.project_id
       LEFT JOIN project_wbs pw ON vi.wbs_id = pw.id
       WHERE vi.vendor_id = ? AND (vi.is_deleted = 0 OR vi.is_deleted IS NULL)
       ORDER BY vi.invoice_date DESC, vi.vendor_invoice_id DESC`,
      [vendorId]
    );

    const [payments] = await dbPool.query<RowDataPacket[]>(
      `SELECT vp.*, vi.invoice_number, vi.project_id, p.project_name
       FROM vendor_payments vp
       LEFT JOIN vendor_invoices vi ON vp.vendor_invoice_id = vi.vendor_invoice_id
       LEFT JOIN projects p ON vi.project_id = p.project_id
       WHERE vp.vendor_id = ? AND (vp.is_cancelled = 0 OR vp.is_cancelled IS NULL)
       ORDER BY vp.payment_date DESC, vp.payment_id DESC`,
      [vendorId]
    );

    const openingBalance = Number(vendor.opening_balance || 0);
    const totalInvoiced = (invoices as any[])
      .filter((i) => i.payment_status !== 'cancelled')
      .reduce((sum, i) => sum + Number(i.payable_amount || 0), 0);
    const totalPaid = (payments as any[]).reduce((sum, p) => sum + Number(p.amount || 0), 0);
    const outstandingBalance = openingBalance + totalInvoiced - totalPaid;

    return {
      vendor,
      summary: {
        opening_balance: openingBalance,
        total_quoted: (quotations as any[])
          .filter((q) => q.status === 'approved')
          .reduce((sum, q) => sum + Number(q.grand_total || 0), 0),
        total_invoiced: totalInvoiced,
        total_paid: totalPaid,
        outstanding_balance: outstandingBalance,
      },
      quotations,
      invoices,
      payments,
    };
  }
}
