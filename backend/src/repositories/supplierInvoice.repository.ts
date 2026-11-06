import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface SupplierInvoiceItemInput {
  id?: number;
  material_id?: number | null;
  material_code?: string;
  material_name: string;
  hsn_sac_code?: string;
  description?: string;
  quantity: number;
  unit?: string;
  rate: number;
  discount_amount?: number;
  taxable_amount: number;
  tax_percentage: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  tax_amount: number;
  total_amount: number;
}

export interface SupplierInvoiceInput {
  invoice_number: string;
  invoice_date: string;
  due_date?: string | null;
  reference_number?: string | null;
  po_id: number;
  grn_id?: number | null;
  project_id: number;
  wbs_id: number;
  vendor_id?: number | null;
  vendor_name: string;
  payment_terms?: string | null;
  currency?: string;
  subtotal_amount: number;
  discount_amount?: number;
  taxable_amount: number;
  cgst_amount?: number;
  sgst_amount?: number;
  igst_amount?: number;
  tax_amount: number;
  other_charges?: number;
  payable_amount: number;
  amount_in_words?: string | null;
  notes?: string | null;
  terms_conditions?: string | null;
  created_by?: number | null;
}

export class SupplierInvoiceRepository {
  async getAll(filters?: {
    vendor_id?: number;
    po_id?: number;
    project_id?: number;
    payment_status?: string;
    search?: string;
  }): Promise<any[]> {
    let sql = `
      SELECT 
        vi.*,
        COALESCE(NULLIF(vi.taxable_amount, 0), NULLIF(vi.invoice_amount, 0), vi.payable_amount - vi.tax_amount, 0) AS taxable_amount,
        COALESCE(NULLIF(vi.subtotal_amount, 0), NULLIF(vi.invoice_amount, 0), vi.payable_amount - vi.tax_amount, 0) AS subtotal_amount,
        CASE 
          WHEN vi.cgst_amount > 0 THEN vi.cgst_amount
          WHEN vi.igst_amount > 0 THEN 0
          ELSE ROUND(vi.tax_amount / 2, 2)
        END AS cgst_amount,
        CASE 
          WHEN vi.sgst_amount > 0 THEN vi.sgst_amount
          WHEN vi.igst_amount > 0 THEN 0
          ELSE ROUND(vi.tax_amount / 2, 2)
        END AS sgst_amount,
        COALESCE(curr.symbol, '₹') AS currency_symbol,
        COALESCE(curr.currency_code, vi.currency, 'INR') AS currency_code,
        v.vendor_code,
        v.email AS vendor_email,
        v.phone AS vendor_phone,
        v.gst_number AS vendor_gst_number,
        p.project_name,
        p.project_code,
        pw.wbs_name,
        po.po_number,
        po.po_date,
        grn.grn_number,
        (SELECT COUNT(*) FROM vendor_invoice_items WHERE vendor_invoice_id = vi.vendor_invoice_id) AS item_count,
        (SELECT COUNT(*) FROM vendor_invoice_emails WHERE vendor_invoice_id = vi.vendor_invoice_id) AS email_count,
        (SELECT MAX(sent_at) FROM vendor_invoice_emails WHERE vendor_invoice_id = vi.vendor_invoice_id) AS last_email_sent_at,
        (SELECT delivery_status FROM vendor_invoice_emails WHERE vendor_invoice_id = vi.vendor_invoice_id ORDER BY email_id DESC LIMIT 1) AS last_email_status
      FROM vendor_invoices vi
      LEFT JOIN vendors v ON (vi.vendor_id = v.vendor_id)
      LEFT JOIN projects p ON vi.project_id = p.project_id
      LEFT JOIN currencies curr ON (p.currency_id = curr.currency_id OR curr.currency_code = vi.currency)
      LEFT JOIN project_wbs pw ON (pw.project_id = vi.project_id AND (vi.wbs_id = pw.id OR vi.wbs_id = pw.wbs_id))
      LEFT JOIN purchase_orders po ON vi.po_id = po.po_id
      LEFT JOIN goods_receipt_notes grn ON vi.grn_id = grn.grn_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.vendor_id) {
      sql += ` AND (vi.vendor_id = ? OR v.vendor_id = ?)`;
      params.push(filters.vendor_id, filters.vendor_id);
    }
    if (filters?.po_id) {
      sql += ` AND vi.po_id = ?`;
      params.push(filters.po_id);
    }
    if (filters?.project_id) {
      sql += ` AND vi.project_id = ?`;
      params.push(filters.project_id);
    }
    if (filters?.payment_status && filters.payment_status !== 'all') {
      sql += ` AND vi.payment_status = ?`;
      params.push(filters.payment_status);
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      sql += ` AND (vi.invoice_number LIKE ? OR vi.vendor_name LIKE ? OR po.po_number LIKE ? OR vi.reference_number LIKE ?)`;
      params.push(term, term, term, term);
    }

    sql += ` ORDER BY vi.vendor_invoice_id DESC`;
    const [rows]: [RowDataPacket[], any] = await dbPool.query(sql, params);
    return rows;
  }

  async getById(id: number): Promise<any | null> {
    const [rows]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT 
         vi.*,
         COALESCE(NULLIF(vi.taxable_amount, 0), NULLIF(vi.invoice_amount, 0), vi.payable_amount - vi.tax_amount, 0) AS taxable_amount,
         COALESCE(NULLIF(vi.subtotal_amount, 0), NULLIF(vi.invoice_amount, 0), vi.payable_amount - vi.tax_amount, 0) AS subtotal_amount,
         CASE 
           WHEN vi.cgst_amount > 0 THEN vi.cgst_amount
           WHEN vi.igst_amount > 0 THEN 0
           ELSE ROUND(vi.tax_amount / 2, 2)
         END AS cgst_amount,
         CASE 
           WHEN vi.sgst_amount > 0 THEN vi.sgst_amount
           WHEN vi.igst_amount > 0 THEN 0
           ELSE ROUND(vi.tax_amount / 2, 2)
         END AS sgst_amount,
         COALESCE(curr.symbol, '₹') AS currency_symbol,
         COALESCE(curr.currency_code, vi.currency, 'INR') AS currency_code,
         v.vendor_id,
         v.vendor_code,
         v.vendor_name,
         v.contact_person,
         v.email AS vendor_email,
         v.phone AS vendor_phone,
         v.address AS vendor_address,
         v.gst_number AS vendor_gst_number,
         v.pan_number AS vendor_pan_number,
         v.bank_name AS vendor_bank_name,
         v.account_number AS vendor_account_number,
         v.ifsc_code AS vendor_ifsc_code,
         p.project_name,
         p.project_code,
         pw.wbs_name,
         po.po_number,
         po.po_date,
         po.delivery_address AS po_delivery_address,
         grn.grn_number
       FROM vendor_invoices vi
       LEFT JOIN vendors v ON (vi.vendor_id = v.vendor_id)
       LEFT JOIN projects p ON vi.project_id = p.project_id
       LEFT JOIN currencies curr ON (p.currency_id = curr.currency_id OR curr.currency_code = vi.currency)
       LEFT JOIN project_wbs pw ON (pw.project_id = vi.project_id AND (vi.wbs_id = pw.id OR vi.wbs_id = pw.wbs_id))
       LEFT JOIN purchase_orders po ON vi.po_id = po.po_id
       LEFT JOIN goods_receipt_notes grn ON vi.grn_id = grn.grn_id
       WHERE vi.vendor_invoice_id = ?`,
      [id]
    );

    if (rows.length === 0) return null;
    const invoice = rows[0];

    const [items]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT * FROM vendor_invoice_items WHERE vendor_invoice_id = ? ORDER BY id ASC`,
      [id]
    );

    let finalItems = items;
    if (finalItems.length === 0 && invoice.po_id) {
      const [poItems]: [RowDataPacket[], any] = await dbPool.query(
        `SELECT 
           poi.material_id,
           COALESCE(poi.material_name, m.material_name) AS material_name,
           m.material_code,
           m.hsn_sac_code,
           m.description,
           poi.quantity,
           poi.unit,
           poi.unit_rate AS rate,
           poi.discount_amount,
           ((poi.quantity * poi.unit_rate) - poi.discount_amount) AS taxable_amount,
           poi.tax_percentage,
           CASE WHEN ? > 0 THEN 0 ELSE ROUND((((poi.quantity * poi.unit_rate) - poi.discount_amount) * (poi.tax_percentage / 2)) / 100, 2) END AS cgst_amount,
           CASE WHEN ? > 0 THEN 0 ELSE ROUND((((poi.quantity * poi.unit_rate) - poi.discount_amount) * (poi.tax_percentage / 2)) / 100, 2) END AS sgst_amount,
           CASE WHEN ? > 0 THEN ROUND((((poi.quantity * poi.unit_rate) - poi.discount_amount) * poi.tax_percentage) / 100, 2) ELSE 0 END AS igst_amount,
           poi.tax_amount,
           poi.total_amount
         FROM purchase_order_items poi
         LEFT JOIN materials m ON poi.material_id = m.material_id
         WHERE poi.po_id = ?
         ORDER BY poi.po_item_id ASC`,
        [invoice.igst_amount || 0, invoice.igst_amount || 0, invoice.igst_amount || 0, invoice.po_id]
      );
      if (poItems.length > 0) {
        finalItems = poItems;
      }
    }

    const [emails]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT vie.*, e.name AS sender_name
       FROM vendor_invoice_emails vie
       LEFT JOIN employees e ON vie.sent_by = e.employee_id
       WHERE vie.vendor_invoice_id = ?
       ORDER BY vie.email_id DESC`,
      [id]
    );

    return { ...invoice, items: finalItems, emails };
  }

  async getCompanySettings(): Promise<Record<string, string>> {
    const [rows]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT setting_key, setting_value FROM system_settings WHERE setting_group = 'company_profile'`
    );
    const settings: Record<string, string> = {};
    for (const r of rows) {
      settings[r.setting_key] = r.setting_value;
    }
    return settings;
  }

  async getPoDetailsForInvoice(poId: number): Promise<any | null> {
    const [rows]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT 
         po.po_id, po.po_number, po.po_date, po.status AS po_status,
         po.project_id, p.project_name, p.project_code,
         COALESCE(curr.symbol, '₹') AS currency_symbol,
         COALESCE(curr.currency_code, 'INR') AS currency_code,
         po.wbs_id, pw.wbs_name,
         po.vendor_id, po.vendor_name,
         po.payment_terms, po.delivery_address,
         v.vendor_code, v.contact_person, v.email AS vendor_email,
         v.phone AS vendor_phone, v.address AS vendor_address,
         v.gst_number AS vendor_gst_number, v.pan_number AS vendor_pan_number,
         v.bank_name AS vendor_bank_name, v.account_number AS vendor_account_number,
         v.ifsc_code AS vendor_ifsc_code, v.payment_terms_days
       FROM purchase_orders po
       LEFT JOIN vendors v ON (po.vendor_id = v.vendor_id OR po.vendor_name = v.vendor_name)
       LEFT JOIN projects p ON po.project_id = p.project_id
       LEFT JOIN currencies curr ON (p.currency_id = curr.currency_id OR curr.is_base = 1)
       LEFT JOIN project_wbs pw ON (po.wbs_id = pw.id OR po.wbs_id = pw.wbs_id)
       WHERE po.po_id = ?`,
      [poId]
    );

    if (rows.length === 0) return null;
    const po = rows[0];

    // Fetch project applicable taxes configured for this project
    let projectTaxes: any[] = [];
    let projectTaxTotal = 0;
    if (po.project_id) {
      const [ptRows]: [RowDataPacket[], any] = await dbPool.query(
        `SELECT tax_id, tax_name, tax_code, tax_type, tax_percentage FROM project_taxes WHERE project_id = ?`,
        [po.project_id]
      );
      projectTaxes = ptRows || [];
      projectTaxTotal = projectTaxes.reduce((sum: number, t: any) => sum + Number(t.tax_percentage || 0), 0);
    }
    po.project_taxes = projectTaxes;
    po.project_total_tax_percentage = projectTaxTotal > 0 ? projectTaxTotal : 18;

    const [items]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT 
         poi.po_item_id,
         poi.material_id,
         m.material_name,
         m.material_code,
         m.hsn_sac_code,
         m.description AS material_description,
         m.unit,
         poi.unit_rate,
         poi.tax_percentage,
         poi.discount_amount,
         poi.quantity AS ordered_quantity,
         COALESCE((
           SELECT SUM(vii.quantity) 
           FROM vendor_invoice_items vii
           JOIN vendor_invoices vi ON vii.vendor_invoice_id = vi.vendor_invoice_id
           WHERE vi.po_id = poi.po_id AND vii.material_id = poi.material_id AND vi.payment_status != 'cancelled'
         ), 0) AS previously_invoiced_quantity
       FROM purchase_order_items poi
       LEFT JOIN materials m ON poi.material_id = m.material_id
       WHERE poi.po_id = ?
       ORDER BY poi.po_item_id ASC`,
      [poId]
    );

    const formattedItems = items.map((it: any) => {
      const ordered = Number(it.ordered_quantity || 0);
      const invoiced = Number(it.previously_invoiced_quantity || 0);
      const remaining = Math.max(0, ordered - invoiced);
      const defaultTax = Number(it.tax_percentage || 0) > 0 ? Number(it.tax_percentage) : (projectTaxTotal > 0 ? projectTaxTotal : 18);
      return {
        ...it,
        tax_percentage: defaultTax,
        remaining_quantity: remaining,
        suggested_quantity: remaining > 0 ? remaining : ordered
      };
    });

    return { ...po, items: formattedItems };
  }

  async getProjectTaxes(projectId: number): Promise<{ taxes: any[]; total_tax_percentage: number }> {
    const [rows]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT tax_id, tax_name, tax_code, tax_type, tax_percentage FROM project_taxes WHERE project_id = ?`,
      [projectId]
    );
    const taxes = rows || [];
    const total_tax_percentage = taxes.reduce((sum: number, t: any) => sum + Number(t.tax_percentage || 0), 0);
    return {
      taxes,
      total_tax_percentage: total_tax_percentage > 0 ? total_tax_percentage : 18,
    };
  }

  async checkInvoiceNumberExists(invoiceNumber: string, excludeId?: number): Promise<boolean> {
    let sql = `SELECT vendor_invoice_id FROM vendor_invoices WHERE invoice_number = ?`;
    const params: any[] = [invoiceNumber];
    if (excludeId) {
      sql += ` AND vendor_invoice_id != ?`;
      params.push(excludeId);
    }
    const [rows]: [RowDataPacket[], any] = await dbPool.query(sql, params);
    return rows.length > 0;
  }

  async create(data: SupplierInvoiceInput, items: SupplierInvoiceItemInput[]): Promise<number> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [res]: [ResultSetHeader, any] = await conn.query(
        `INSERT INTO vendor_invoices (
           invoice_number, reference_number, invoice_date, due_date,
           po_id, grn_id, project_id, wbs_id, vendor_id, vendor_name,
           payment_terms, currency, invoice_amount, subtotal_amount,
           discount_amount, taxable_amount, tax_amount, cgst_amount,
           sgst_amount, igst_amount, other_charges, payable_amount,
           paid_amount, balance_amount, payment_status, amount_in_words,
           notes, terms_conditions, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0.00, ?, 'unpaid', ?, ?, ?, ?)`,
        [
          data.invoice_number,
          data.reference_number || null,
          data.invoice_date,
          data.due_date || null,
          data.po_id,
          data.grn_id || null,
          data.project_id,
          data.wbs_id,
          data.vendor_id || null,
          data.vendor_name,
          data.payment_terms || null,
          data.currency || 'INR',
          data.subtotal_amount, // invoice_amount
          data.subtotal_amount,
          data.discount_amount || 0.00,
          data.taxable_amount,
          data.tax_amount,
          data.cgst_amount || 0.00,
          data.sgst_amount || 0.00,
          data.igst_amount || 0.00,
          data.other_charges || 0.00,
          data.payable_amount,
          data.payable_amount, // balance_amount = payable_amount initially
          data.amount_in_words || null,
          data.notes || null,
          data.terms_conditions || null,
          data.created_by || null,
        ]
      );

      const invoiceId = res.insertId;

      if (items && items.length > 0) {
        for (const item of items) {
          await conn.query(
            `INSERT INTO vendor_invoice_items (
               vendor_invoice_id, material_id, material_code, material_name,
               hsn_sac_code, description, quantity, unit, rate,
               discount_amount, taxable_amount, tax_percentage,
               cgst_amount, sgst_amount, igst_amount, tax_amount, total_amount
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              invoiceId,
              item.material_id || null,
              item.material_code || null,
              item.material_name,
              item.hsn_sac_code || null,
              item.description || null,
              item.quantity,
              item.unit || 'Nos',
              item.rate,
              item.discount_amount || 0.00,
              item.taxable_amount,
              item.tax_percentage || 0.00,
              item.cgst_amount || 0.00,
              item.sgst_amount || 0.00,
              item.igst_amount || 0.00,
              item.tax_amount,
              item.total_amount,
            ]
          );
        }
      }

      await conn.commit();
      return invoiceId;
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async update(id: number, data: SupplierInvoiceInput, items: SupplierInvoiceItemInput[]): Promise<void> {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const [existing]: [RowDataPacket[], any] = await conn.query(
        `SELECT payment_status, paid_amount FROM vendor_invoices WHERE vendor_invoice_id = ?`,
        [id]
      );
      if (existing.length === 0) {
        throw new Error('Invoice not found');
      }
      if (Number(existing[0].paid_amount) > 0 || existing[0].payment_status === 'paid') {
        throw new Error('Cannot edit an invoice with processed payments');
      }

      const balanceAmount = data.payable_amount - Number(existing[0].paid_amount);

      await conn.query(
        `UPDATE vendor_invoices SET
           invoice_number = ?, reference_number = ?, invoice_date = ?, due_date = ?,
           po_id = ?, grn_id = ?, project_id = ?, wbs_id = ?, vendor_id = ?, vendor_name = ?,
           payment_terms = ?, currency = ?, invoice_amount = ?, subtotal_amount = ?,
           discount_amount = ?, taxable_amount = ?, tax_amount = ?, cgst_amount = ?,
           sgst_amount = ?, igst_amount = ?, other_charges = ?, payable_amount = ?,
           balance_amount = ?, amount_in_words = ?, notes = ?, terms_conditions = ?
         WHERE vendor_invoice_id = ?`,
        [
          data.invoice_number,
          data.reference_number || null,
          data.invoice_date,
          data.due_date || null,
          data.po_id,
          data.grn_id || null,
          data.project_id,
          data.wbs_id,
          data.vendor_id || null,
          data.vendor_name,
          data.payment_terms || null,
          data.currency || 'INR',
          data.subtotal_amount,
          data.subtotal_amount,
          data.discount_amount || 0.00,
          data.taxable_amount,
          data.tax_amount,
          data.cgst_amount || 0.00,
          data.sgst_amount || 0.00,
          data.igst_amount || 0.00,
          data.other_charges || 0.00,
          data.payable_amount,
          balanceAmount,
          data.amount_in_words || null,
          data.notes || null,
          data.terms_conditions || null,
          id,
        ]
      );

      // Replace items
      await conn.query(`DELETE FROM vendor_invoice_items WHERE vendor_invoice_id = ?`, [id]);

      if (items && items.length > 0) {
        for (const item of items) {
          await conn.query(
            `INSERT INTO vendor_invoice_items (
               vendor_invoice_id, material_id, material_code, material_name,
               hsn_sac_code, description, quantity, unit, rate,
               discount_amount, taxable_amount, tax_percentage,
               cgst_amount, sgst_amount, igst_amount, tax_amount, total_amount
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              item.material_id || null,
              item.material_code || null,
              item.material_name,
              item.hsn_sac_code || null,
              item.description || null,
              item.quantity,
              item.unit || 'Nos',
              item.rate,
              item.discount_amount || 0.00,
              item.taxable_amount,
              item.tax_percentage || 0.00,
              item.cgst_amount || 0.00,
              item.sgst_amount || 0.00,
              item.igst_amount || 0.00,
              item.tax_amount,
              item.total_amount,
            ]
          );
        }
      }

      await conn.commit();
    } catch (err) {
      await conn.rollback();
      throw err;
    } finally {
      conn.release();
    }
  }

  async cancel(id: number, _userId: number, _reason?: string): Promise<void> {
    const [existing]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT payment_status, paid_amount FROM vendor_invoices WHERE vendor_invoice_id = ?`,
      [id]
    );
    if (existing.length === 0) {
      throw new Error('Invoice not found');
    }
    if (Number(existing[0].paid_amount) > 0) {
      throw new Error('Cannot cancel an invoice with disbursed payments');
    }

    await dbPool.query(
      `UPDATE vendor_invoices SET payment_status = 'cancelled' WHERE vendor_invoice_id = ?`,
      [id]
    );
  }

  async recordEmail(data: {
    vendor_invoice_id: number;
    recipient_email: string;
    subject: string;
    email_body: string;
    attachment_path?: string | null;
    sent_by?: number | null;
    delivery_status: 'queued' | 'sent_to_smtp' | 'failed' | 'delivered';
    smtp_response?: string | null;
    failure_reason?: string | null;
    ip_address?: string | null;
  }): Promise<number> {
    const [res]: [ResultSetHeader, any] = await dbPool.query(
      `INSERT INTO vendor_invoice_emails (
         vendor_invoice_id, recipient_email, subject, email_body,
         attachment_path, sent_by, delivery_status, smtp_response,
         failure_reason, ip_address
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.vendor_invoice_id,
        data.recipient_email,
        data.subject,
        data.email_body,
        data.attachment_path || null,
        data.sent_by || null,
        data.delivery_status,
        data.smtp_response || null,
        data.failure_reason || null,
        data.ip_address || null,
      ]
    );
    return res.insertId;
  }

  async getEmailHistory(invoiceId: number): Promise<any[]> {
    const [rows]: [RowDataPacket[], any] = await dbPool.query(
      `SELECT vie.*, e.name AS sender_name
       FROM vendor_invoice_emails vie
       LEFT JOIN employees e ON vie.sent_by = e.employee_id
       WHERE vie.vendor_invoice_id = ?
       ORDER BY vie.email_id DESC`,
      [invoiceId]
    );
    return rows;
  }
}
