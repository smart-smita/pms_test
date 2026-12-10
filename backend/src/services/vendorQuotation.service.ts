import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { AuditService } from './audit.service';

export class VendorQuotationService {
  /**
   * Compute subtotal, discount, tax, and grand total for a vendor quotation.
   * Note: Strictly uses agreed vendor discipline rates/hours/quantities/other_charges
   * and NEVER mixes internal labour or material consumption costs.
   */
  static computeTotals(data: any) {
    const items = Array.isArray(data.items) && data.items.length > 0 ? data.items : null;
    let subtotal = 0;
    let itemTaxTotal = 0;

    const computedItems = items
      ? items.map((it: any, idx: number) => {
          const qty = Number(it.quantity ?? 1);
          const rate = Number(it.rate ?? 0);
          const labourCost = Number(it.labour_cost ?? 0);
          const otherCharges = Number(it.other_charges ?? 0);
          const base = qty * rate + labourCost + otherCharges;
          const taxPct = Number(it.tax_percentage ?? data.tax_percentage ?? 0);
          const taxAmt = Number(((base * taxPct) / 100).toFixed(2));
          subtotal += base;
          itemTaxTotal += taxAmt;
          return {
            ...it,
            quantity: qty,
            rate,
            labour_cost: labourCost,
            other_charges: otherCharges,
            tax_percentage: taxPct,
            tax_amount: taxAmt,
            line_total: Number((base + taxAmt).toFixed(2)),
            sort_order: idx,
          };
        })
      : [];

    if (!items) {
      const qty = Number(data.quantity ?? 1);
      const rate = Number(data.rate ?? 0);
      const labourCost = Number(data.labour_cost ?? 0);
      const otherCharges = Number(data.other_charges ?? 0);
      subtotal = qty * rate + labourCost + otherCharges;
    }

    subtotal = Number(subtotal.toFixed(2));

    let discountAmount = 0;
    const discountType = data.discount_type || 'none';
    const discountVal = Number(data.discount_value || 0);
    if (discountType === 'percentage') {
      discountAmount = Number(((subtotal * discountVal) / 100).toFixed(2));
    } else if (discountType === 'fixed') {
      discountAmount = Number(Math.min(subtotal, discountVal).toFixed(2));
    }

    const taxable = Math.max(0, subtotal - discountAmount);
    const taxPct = Number(data.tax_percentage || 0);
    const taxAmount = items && itemTaxTotal > 0 && discountAmount === 0
      ? Number(itemTaxTotal.toFixed(2))
      : Number(((taxable * taxPct) / 100).toFixed(2));

    const grandTotal = Number((taxable + taxAmount).toFixed(2));

    return {
      subtotal_amount: subtotal,
      discount_amount: discountAmount,
      tax_amount: taxAmount,
      grand_total: grandTotal,
      computedItems,
    };
  }

  static async list(filters: { project_id?: number; vendor_id?: number; project_wbs_id?: number; status?: string }) {
    let sql = `
      SELECT vq.*,
             p.project_name, p.project_code,
             COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
             COALESCE(pw.discipline_code, pw.wbs_code) AS discipline_code,
             v.vendor_name, v.vendor_code, v.email AS vendor_email,
             cur.currency_code, cur.symbol AS currency_symbol,
             e.name AS approved_by_name
      FROM vendor_quotations vq
      LEFT JOIN projects p ON vq.project_id = p.project_id
      LEFT JOIN project_wbs pw ON vq.project_wbs_id = pw.id
      LEFT JOIN vendors v ON vq.vendor_id = v.vendor_id
      LEFT JOIN currencies cur ON vq.currency_id = cur.currency_id
      LEFT JOIN employees e ON vq.approved_by = e.employee_id
      WHERE vq.is_deleted = 0
    `;
    const params: any[] = [];
    if (filters.project_id) { sql += ` AND vq.project_id = ?`; params.push(filters.project_id); }
    if (filters.vendor_id) { sql += ` AND vq.vendor_id = ?`; params.push(filters.vendor_id); }
    if (filters.project_wbs_id) { sql += ` AND vq.project_wbs_id = ?`; params.push(filters.project_wbs_id); }
    if (filters.status) { sql += ` AND vq.status = ?`; params.push(filters.status); }
    sql += ` ORDER BY vq.created_at DESC, vq.id DESC`;

    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  static async getById(id: number) {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT vq.*,
              p.project_name, p.project_code, p.project_address,
              COALESCE(pw.discipline_name, pw.wbs_name) AS discipline_name,
              v.vendor_name, v.vendor_code, v.email AS vendor_email, v.phone AS vendor_phone,
              v.address AS vendor_address, v.tax_identifier_value AS vendor_tax_id,
              cur.currency_code, cur.symbol AS currency_symbol
       FROM vendor_quotations vq
       LEFT JOIN projects p ON vq.project_id = p.project_id
       LEFT JOIN project_wbs pw ON vq.project_wbs_id = pw.id
       LEFT JOIN vendors v ON vq.vendor_id = v.vendor_id
       LEFT JOIN currencies cur ON vq.currency_id = cur.currency_id
       WHERE vq.id = ? AND vq.is_deleted = 0`,
      [id]
    );
    if (!rows.length) return null;

    const [items] = await dbPool.query<RowDataPacket[]>(
      `SELECT vqi.*, COALESCE(pw.discipline_name, pw.wbs_name, vqi.discipline_name) AS resolved_discipline_name
       FROM vendor_quotation_items vqi
       LEFT JOIN project_wbs pw ON vqi.project_wbs_id = pw.id
       WHERE vqi.vendor_quotation_id = ?
       ORDER BY vqi.sort_order ASC, vqi.id ASC`,
      [id]
    );

    const [revisions] = await dbPool.query<RowDataPacket[]>(
      `SELECT id, quotation_number, revision_number, grand_total, status, created_at
       FROM vendor_quotations
       WHERE (id = ? OR parent_quotation_id = ? OR id = ?) AND is_deleted = 0
       ORDER BY revision_number DESC`,
      [rows[0].parent_quotation_id || id, rows[0].parent_quotation_id || id, id]
    );

    return {
      ...(rows[0] as any),
      attachments_json: typeof rows[0].attachments_json === 'string'
        ? JSON.parse(rows[0].attachments_json)
        : (rows[0].attachments_json || []),
      items,
      revisions,
    };
  }

  static async create(data: any, userId?: number, companyId?: number | null, ip?: string) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      // Default currency from project if omitted
      let currencyId = data.currency_id ? Number(data.currency_id) : null;
      let exchangeRate = Number(data.exchange_rate || 1);
      if (!currencyId) {
        const [projRows] = await conn.query<RowDataPacket[]>(
          `SELECT currency_id, exchange_rate FROM projects WHERE project_id = ?`,
          [data.project_id]
        );
        if (projRows.length) {
          currencyId = projRows[0].currency_id || null;
          exchangeRate = Number(projRows[0].exchange_rate || 1);
        }
      }

      // Snapshot format template if selected
      let templateSnapshot = null;
      if (data.template_id) {
        const [tplRows] = await conn.query<RowDataPacket[]>(
          `SELECT * FROM quotation_format_templates WHERE id = ?`,
          [data.template_id]
        );
        if (tplRows.length) templateSnapshot = JSON.stringify(tplRows[0]);
      }

      const qNumber = data.quotation_number?.trim() || `VQ-${data.project_id}-${Date.now().toString().slice(-6)}`;
      const totals = this.computeTotals(data);

      const [res] = await conn.query<ResultSetHeader>(
        `INSERT INTO vendor_quotations (
           company_id, project_id, project_wbs_id, discipline_allocation_id, vendor_id,
           quotation_number, revision_number, parent_quotation_id, quotation_scope,
           quotation_date, valid_until, work_description, scope_of_work,
           estimated_hours, quantity, unit, rate, labour_cost, other_charges,
           discount_type, discount_value, discount_amount, tax_id, tax_percentage, tax_amount,
           currency_id, exchange_rate, subtotal_amount, grand_total,
           payment_terms, terms_conditions, notes, attachments_json,
           template_id, template_snapshot, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?)`,
        [
          companyId || null,
          Number(data.project_id),
          data.project_wbs_id ? Number(data.project_wbs_id) : null,
          data.discipline_allocation_id ? Number(data.discipline_allocation_id) : null,
          Number(data.vendor_id),
          qNumber,
          Number(data.revision_number || 1),
          data.parent_quotation_id ? Number(data.parent_quotation_id) : null,
          data.quotation_scope || 'single_discipline',
          data.quotation_date,
          data.valid_until || null,
          data.work_description || null,
          data.scope_of_work || null,
          Number(data.estimated_hours || 0),
          Number(data.quantity ?? 1),
          data.unit || null,
          Number(data.rate || 0),
          Number(data.labour_cost || 0),
          Number(data.other_charges || 0),
          data.discount_type || 'none',
          Number(data.discount_value || 0),
          totals.discount_amount,
          data.tax_id ? Number(data.tax_id) : null,
          Number(data.tax_percentage || 0),
          totals.tax_amount,
          currencyId,
          exchangeRate,
          totals.subtotal_amount,
          totals.grand_total,
          data.payment_terms || null,
          data.terms_conditions || null,
          data.notes || null,
          data.attachments_json ? JSON.stringify(data.attachments_json) : null,
          data.template_id ? Number(data.template_id) : null,
          templateSnapshot,
          userId || null,
        ]
      );

      for (const item of totals.computedItems) {
        await conn.query(
          `INSERT INTO vendor_quotation_items (
             vendor_quotation_id, project_wbs_id, discipline_name, item_description, scope_of_work,
             estimated_hours, quantity, unit, rate, labour_cost, other_charges,
             tax_percentage, tax_amount, line_total, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            res.insertId,
            item.project_wbs_id || data.project_wbs_id || null,
            item.discipline_name || null,
            item.item_description,
            item.scope_of_work || null,
            item.estimated_hours,
            item.quantity,
            item.unit || null,
            item.rate,
            item.labour_cost,
            item.other_charges,
            item.tax_percentage,
            item.tax_amount,
            item.line_total,
            item.sort_order,
          ]
        );
      }

      await conn.commit();

      await AuditService.log({
        user_id: userId,
        action: 'CREATE_VENDOR_QUOTATION',
        module: 'vendor_quotations',
        description: `Created vendor quotation ${qNumber} for project #${data.project_id}`,
        record_id: res.insertId,
        new_value: { quotation_number: qNumber, grand_total: totals.grand_total },
        ip_address: ip,
      });

      return this.getById(res.insertId);
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  static async updateStatus(
    id: number,
    status: 'pending_approval' | 'approved' | 'rejected' | 'cancelled',
    userId?: number,
    reason?: string,
    ip?: string
  ) {
    const existing = await this.getById(id);
    if (!existing) throw new Error('Vendor quotation not found');

    if (status === 'approved') {
      await dbPool.query(
        `UPDATE vendor_quotations SET status = 'approved', approved_by = ?, approved_at = NOW(), rejection_reason = NULL WHERE id = ?`,
        [userId || null, id]
      );
    } else if (status === 'rejected') {
      await dbPool.query(
        `UPDATE vendor_quotations SET status = 'rejected', rejection_reason = ? WHERE id = ?`,
        [reason || 'Rejected', id]
      );
    } else {
      await dbPool.query(`UPDATE vendor_quotations SET status = ? WHERE id = ?`, [status, id]);
    }

    await AuditService.log({
      user_id: userId,
      action: `VENDOR_QUOTATION_${status.toUpperCase()}`,
      module: 'vendor_quotations',
      description: `Vendor quotation ${existing.quotation_number} marked as ${status}`,
      record_id: id,
      old_value: { status: existing.status },
      new_value: { status, reason },
      ip_address: ip,
    });

    return this.getById(id);
  }

  static async createRevision(id: number, data: any, userId?: number, ip?: string) {
    const existing = await this.getById(id);
    if (!existing) throw new Error('Vendor quotation not found');

    const rootId = existing.parent_quotation_id || existing.id;
    const [maxRevRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT COALESCE(MAX(revision_number), 1) AS max_rev FROM vendor_quotations WHERE id = ? OR parent_quotation_id = ?`,
      [rootId, rootId]
    );
    const nextRev = Number(maxRevRows[0]?.max_rev || 1) + 1;
    const baseNum = String(existing.quotation_number).replace(/-R\d+$/, '');
    const revNumber = `${baseNum}-R${nextRev}`;

    await dbPool.query(`UPDATE vendor_quotations SET status = 'revised' WHERE id = ?`, [id]);

    return this.create(
      {
        ...existing,
        ...data,
        quotation_number: revNumber,
        revision_number: nextRev,
        parent_quotation_id: rootId,
        items: data.items || existing.items,
      },
      userId,
      existing.company_id,
      ip
    );
  }
}
