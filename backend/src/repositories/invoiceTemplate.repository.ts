import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface InvoiceTemplateRow {
  template_id: number;
  template_name: string;
  country_id: number;
  country_name?: string;
  country_code?: string;
  document_type?: 'invoice' | 'demand' | 'receipt';
  design_style?: string;
  color_theme?: string;
  primary_color?: string;
  secondary_color?: string;
  accent_color?: string;
  header_bg?: string;
  table_header_bg?: string;
  highlight_color?: string;
  footer_bg?: string;
  text_color?: string;
  border_color?: string;
  page_size?: 'A4' | 'Letter';
  orientation?: 'portrait' | 'landscape';
  font_family?: string;
  font_size?: number;
  module_type: 'labour' | 'materials' | 'discipline' | 'all';
  currency_id?: number | null;
  currency_code?: string;
  currency_symbol?: string;
  invoice_type: 'tax_invoice' | 'commercial_invoice' | 'standard_invoice';
  invoice_prefix: string;
  numbering_format: string;
  header_config: any;
  customer_config: any;
  project_config: any;
  item_columns_config: any;
  payment_config: any;
  footer_config: any;
  sections_config?: any;
  is_default: number | boolean;
  is_active: number | boolean;
  created_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface InvoiceNumberingRuleRow {
  rule_id: number;
  country_id: number;
  country_name?: string;
  country_code?: string;
  module_type: 'labour' | 'materials' | 'discipline' | 'all';
  prefix: string;
  separator: string;
  include_year: number | boolean;
  include_month: number | boolean;
  sequence_digits: number;
  current_sequence: number;
  sample_output?: string | null;
  is_active: number | boolean;
  created_at?: string;
  updated_at?: string;
}

export class InvoiceTemplateRepository {
  /**
   * Fetch all templates with country and currency names
   */
  async getAllTemplates(filters?: { country_id?: number; module_type?: string; document_type?: string; is_active?: boolean }): Promise<InvoiceTemplateRow[]> {
    let sql = `
      SELECT t.*, c.country_name, c.country_code, curr.currency_code, curr.symbol AS currency_symbol
      FROM invoice_templates t
      LEFT JOIN countries c ON t.country_id = c.country_id
      LEFT JOIN currencies curr ON t.currency_id = curr.currency_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.country_id) {
      sql += ` AND t.country_id = ?`;
      params.push(filters.country_id);
    }
    if (filters?.document_type) {
      sql += ` AND t.document_type = ?`;
      params.push(filters.document_type);
    }
    if (filters?.module_type && filters.module_type !== 'all') {
      sql += ` AND (t.module_type = ? OR t.module_type = 'all')`;
      params.push(filters.module_type);
    }
    if (filters?.is_active !== undefined) {
      sql += ` AND t.is_active = ?`;
      params.push(filters.is_active ? 1 : 0);
    }

    sql += ` ORDER BY t.country_id ASC, t.is_default DESC, t.template_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows.map(r => this.parseTemplateRow(r));
  }

  /**
   * Fetch single template by ID
   */
  async getTemplateById(templateId: number): Promise<InvoiceTemplateRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT t.*, c.country_name, c.country_code, curr.currency_code, curr.symbol AS currency_symbol
       FROM invoice_templates t
       LEFT JOIN countries c ON t.country_id = c.country_id
       LEFT JOIN currencies curr ON t.currency_id = curr.currency_id
       WHERE t.template_id = ?`,
      [templateId]
    );
    if (!rows.length) return null;
    return this.parseTemplateRow(rows[0]);
  }

  /**
   * Resolve template by country, module type, and document type
   * 1. Exact module match (default first, then active)
   * 2. 'all' module match (default first, then active)
   */
  async resolveTemplate(countryId: number, moduleType?: string, documentType: string = 'invoice'): Promise<InvoiceTemplateRow | null> {
    const mod = moduleType && ['labour', 'materials', 'discipline'].includes(moduleType) ? moduleType : null;

    if (mod) {
      // 1. Exact match for specific module and document_type
      const [exactRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT t.*, c.country_name, c.country_code, curr.currency_code, curr.symbol AS currency_symbol
         FROM invoice_templates t
         LEFT JOIN countries c ON t.country_id = c.country_id
         LEFT JOIN currencies curr ON t.currency_id = curr.currency_id
         WHERE t.country_id = ? AND t.module_type = ? AND t.document_type = ? AND t.is_active = 1
         ORDER BY t.is_default DESC, t.template_id ASC
         LIMIT 1`,
        [countryId, mod, documentType]
      );
      if (exactRows.length > 0) {
        return this.parseTemplateRow(exactRows[0]);
      }
    }

    // 2. Fallback to 'all' module template for this country and document_type
    const [fallbackRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT t.*, c.country_name, c.country_code, curr.currency_code, curr.symbol AS currency_symbol
       FROM invoice_templates t
       LEFT JOIN countries c ON t.country_id = c.country_id
       LEFT JOIN currencies curr ON t.currency_id = curr.currency_id
       WHERE t.country_id = ? AND t.module_type = 'all' AND t.document_type = ? AND t.is_active = 1
       ORDER BY t.is_default DESC, t.template_id ASC
       LIMIT 1`,
      [countryId, documentType]
    );
    if (fallbackRows.length > 0) {
      return this.parseTemplateRow(fallbackRows[0]);
    }

    // 3. Last fallback: any active template for country and documentType
    const [anyActiveRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT t.*, c.country_name, c.country_code, curr.currency_code, curr.symbol AS currency_symbol
       FROM invoice_templates t
       LEFT JOIN countries c ON t.country_id = c.country_id
       LEFT JOIN currencies curr ON t.currency_id = curr.currency_id
       WHERE t.country_id = ? AND t.document_type = ? AND t.is_active = 1
       ORDER BY t.is_default DESC, t.template_id ASC
       LIMIT 1`,
      [countryId, documentType]
    );
    if (anyActiveRows.length > 0) {
      return this.parseTemplateRow(anyActiveRows[0]);
    }

    return null;
  }

  /**
   * Create new template
   */
  async createTemplate(data: Partial<InvoiceTemplateRow>): Promise<number> {
    const docType = data.document_type || 'invoice';
    if (data.is_default) {
      await dbPool.query(
        `UPDATE invoice_templates SET is_default = 0 WHERE country_id = ? AND module_type = ? AND document_type = ?`,
        [data.country_id, data.module_type || 'all', docType]
      );
    }

    const [result] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO invoice_templates (
        template_name, country_id, document_type, design_style, color_theme, primary_color, secondary_color, accent_color,
        header_bg, table_header_bg, highlight_color, footer_bg, text_color, border_color, page_size, orientation, font_family, font_size,
        module_type, currency_id, invoice_type, invoice_prefix, numbering_format,
        header_config, customer_config, project_config, item_columns_config, payment_config, footer_config, sections_config,
        is_default, is_active, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.template_name,
        data.country_id,
        docType,
        data.design_style || 'classic_corporate',
        data.color_theme || 'blue_white',
        data.primary_color || '#1e3a8a',
        data.secondary_color || '#3b82f6',
        data.accent_color || '#eff6ff',
        data.header_bg || data.primary_color || '#1e3a8a',
        data.table_header_bg || data.primary_color || '#1e3a8a',
        data.highlight_color || data.accent_color || '#eff6ff',
        data.footer_bg || '#f8fafc',
        data.text_color || '#0f172a',
        data.border_color || '#cbd5e1',
        data.page_size || 'A4',
        data.orientation || 'portrait',
        data.font_family || 'Helvetica',
        Number(data.font_size || 9),
        data.module_type || 'all',
        data.currency_id || null,
        data.invoice_type || 'tax_invoice',
        data.invoice_prefix || 'INV',
        data.numbering_format || '{PREFIX}-{YYYY}-{SEQ}',
        JSON.stringify(data.header_config || {}),
        JSON.stringify(data.customer_config || {}),
        JSON.stringify(data.project_config || {}),
        JSON.stringify(data.item_columns_config || []),
        JSON.stringify(data.payment_config || {}),
        JSON.stringify(data.footer_config || {}),
        JSON.stringify(data.sections_config || []),
        data.is_default ? 1 : 0,
        data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
        data.created_by || null
      ]
    );
    return result.insertId;
  }

  /**
   * Update existing template
   */
  async updateTemplate(templateId: number, data: Partial<InvoiceTemplateRow>): Promise<boolean> {
    if (data.is_default && data.country_id) {
      const docType = data.document_type || 'invoice';
      await dbPool.query(
        `UPDATE invoice_templates SET is_default = 0 WHERE country_id = ? AND module_type = ? AND document_type = ? AND template_id != ?`,
        [data.country_id, data.module_type || 'all', docType, templateId]
      );
    }

    const fields: string[] = [];
    const params: any[] = [];

    if (data.template_name !== undefined) { fields.push('template_name = ?'); params.push(data.template_name); }
    if (data.country_id !== undefined) { fields.push('country_id = ?'); params.push(data.country_id); }
    if (data.document_type !== undefined) { fields.push('document_type = ?'); params.push(data.document_type); }
    if (data.design_style !== undefined) { fields.push('design_style = ?'); params.push(data.design_style); }
    if (data.color_theme !== undefined) { fields.push('color_theme = ?'); params.push(data.color_theme); }
    if (data.primary_color !== undefined) { fields.push('primary_color = ?'); params.push(data.primary_color); }
    if (data.secondary_color !== undefined) { fields.push('secondary_color = ?'); params.push(data.secondary_color); }
    if (data.accent_color !== undefined) { fields.push('accent_color = ?'); params.push(data.accent_color); }
    if (data.header_bg !== undefined) { fields.push('header_bg = ?'); params.push(data.header_bg); }
    if (data.table_header_bg !== undefined) { fields.push('table_header_bg = ?'); params.push(data.table_header_bg); }
    if (data.highlight_color !== undefined) { fields.push('highlight_color = ?'); params.push(data.highlight_color); }
    if (data.footer_bg !== undefined) { fields.push('footer_bg = ?'); params.push(data.footer_bg); }
    if (data.text_color !== undefined) { fields.push('text_color = ?'); params.push(data.text_color); }
    if (data.border_color !== undefined) { fields.push('border_color = ?'); params.push(data.border_color); }
    if (data.page_size !== undefined) { fields.push('page_size = ?'); params.push(data.page_size); }
    if (data.orientation !== undefined) { fields.push('orientation = ?'); params.push(data.orientation); }
    if (data.font_family !== undefined) { fields.push('font_family = ?'); params.push(data.font_family); }
    if (data.font_size !== undefined) { fields.push('font_size = ?'); params.push(Number(data.font_size)); }
    if (data.module_type !== undefined) { fields.push('module_type = ?'); params.push(data.module_type); }
    if (data.currency_id !== undefined) { fields.push('currency_id = ?'); params.push(data.currency_id); }
    if (data.invoice_type !== undefined) { fields.push('invoice_type = ?'); params.push(data.invoice_type); }
    if (data.invoice_prefix !== undefined) { fields.push('invoice_prefix = ?'); params.push(data.invoice_prefix); }
    if (data.numbering_format !== undefined) { fields.push('numbering_format = ?'); params.push(data.numbering_format); }
    if (data.header_config !== undefined) { fields.push('header_config = ?'); params.push(JSON.stringify(data.header_config)); }
    if (data.customer_config !== undefined) { fields.push('customer_config = ?'); params.push(JSON.stringify(data.customer_config)); }
    if (data.project_config !== undefined) { fields.push('project_config = ?'); params.push(JSON.stringify(data.project_config)); }
    if (data.item_columns_config !== undefined) { fields.push('item_columns_config = ?'); params.push(JSON.stringify(data.item_columns_config)); }
    if (data.payment_config !== undefined) { fields.push('payment_config = ?'); params.push(JSON.stringify(data.payment_config)); }
    if (data.footer_config !== undefined) { fields.push('footer_config = ?'); params.push(JSON.stringify(data.footer_config)); }
    if (data.sections_config !== undefined) { fields.push('sections_config = ?'); params.push(JSON.stringify(data.sections_config)); }
    if (data.is_default !== undefined) { fields.push('is_default = ?'); params.push(data.is_default ? 1 : 0); }
    if (data.is_active !== undefined) { fields.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }

    if (fields.length === 0) return true;

    params.push(templateId);
    const [result] = await dbPool.query<ResultSetHeader>(
      `UPDATE invoice_templates SET ${fields.join(', ')} WHERE template_id = ?`,
      params
    );
    return result.affectedRows > 0;
  }

  /**
   * Delete or deactivate template
   */
  async deleteTemplate(templateId: number): Promise<boolean> {
    // Check if any invoice references this template
    const [invRows] = await dbPool.query<RowDataPacket[]>(
      `SELECT invoice_id FROM invoices WHERE template_id = ? LIMIT 1`,
      [templateId]
    );
    if (invRows.length > 0) {
      // Soft-deactivate if in use
      const [res] = await dbPool.query<ResultSetHeader>(
        `UPDATE invoice_templates SET is_active = 0 WHERE template_id = ?`,
        [templateId]
      );
      return res.affectedRows > 0;
    }

    const [res] = await dbPool.query<ResultSetHeader>(
      `DELETE FROM invoice_templates WHERE template_id = ?`,
      [templateId]
    );
    return res.affectedRows > 0;
  }

  // ── Numbering Rules ────────────────────────────────────────────────────────

  async getAllNumberingRules(): Promise<InvoiceNumberingRuleRow[]> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT r.*, c.country_name, c.country_code
       FROM invoice_numbering_rules r
       LEFT JOIN countries c ON r.country_id = c.country_id
       ORDER BY r.country_id ASC, r.module_type ASC`
    );
    return rows.map((r: any) => ({
      ...r,
      include_year: Boolean(r.include_year),
      include_month: Boolean(r.include_month),
      is_active: Boolean(r.is_active)
    }));
  }

  async getNumberingRule(countryId: number, moduleType?: string): Promise<InvoiceNumberingRuleRow | null> {
    const mod = moduleType && ['labour', 'materials', 'discipline'].includes(moduleType) ? moduleType : null;

    if (mod) {
      const [exact] = await dbPool.query<RowDataPacket[]>(
        `SELECT r.*, c.country_name, c.country_code
         FROM invoice_numbering_rules r
         LEFT JOIN countries c ON r.country_id = c.country_id
         WHERE r.country_id = ? AND r.module_type = ? AND r.is_active = 1
         LIMIT 1`,
        [countryId, mod]
      );
      if (exact.length > 0) return exact[0] as InvoiceNumberingRuleRow;
    }

    const [fallback] = await dbPool.query<RowDataPacket[]>(
      `SELECT r.*, c.country_name, c.country_code
       FROM invoice_numbering_rules r
       LEFT JOIN countries c ON r.country_id = c.country_id
       WHERE r.country_id = ? AND r.module_type = 'all' AND r.is_active = 1
       LIMIT 1`,
      [countryId]
    );
    return fallback.length > 0 ? (fallback[0] as InvoiceNumberingRuleRow) : null;
  }

  /**
   * Atomically generate next invoice number according to country & module numbering rule
   */
  async generateNextInvoiceNumber(countryId: number, moduleType: string = 'all'): Promise<string> {
    const connection = await dbPool.getConnection();
    try {
      await connection.beginTransaction();

      let rule: any = null;
      // 1. Try exact module
      const [exact] = await connection.query<RowDataPacket[]>(
        `SELECT * FROM invoice_numbering_rules
         WHERE country_id = ? AND module_type = ? AND is_active = 1
         FOR UPDATE`,
        [countryId, moduleType]
      );

      if (exact.length > 0) {
        rule = exact[0];
      } else {
        // 2. Try 'all'
        const [allMod] = await connection.query<RowDataPacket[]>(
          `SELECT * FROM invoice_numbering_rules
           WHERE country_id = ? AND module_type = 'all' AND is_active = 1
           FOR UPDATE`,
          [countryId]
        );
        if (allMod.length > 0) {
          rule = allMod[0];
        }
      }

      const now = new Date();
      const year = now.getFullYear().toString();
      const month = (now.getMonth() + 1).toString().padStart(2, '0');

      if (!rule) {
        // Fallback default format if no rule found
        await connection.commit();
        const randSeq = Math.floor(1000 + Math.random() * 9000);
        return `INV-${countryId}-${year}-${randSeq}`;
      }

      const nextSeq = (rule.current_sequence || 0) + 1;
      await connection.query(
        `UPDATE invoice_numbering_rules SET current_sequence = ? WHERE rule_id = ?`,
        [nextSeq, rule.rule_id]
      );

      await connection.commit();

      const sep = rule.separator || '-';
      const seqStr = nextSeq.toString().padStart(rule.sequence_digits || 4, '0');
      let invNum = rule.prefix;

      if (rule.include_year) {
        invNum += `${sep}${year}`;
      }
      if (rule.include_month) {
        invNum += `${sep}${month}`;
      }
      invNum += `${sep}${seqStr}`;

      return invNum;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  async saveNumberingRule(data: Partial<InvoiceNumberingRuleRow>): Promise<boolean> {
    const sep = data.separator || '-';
    const yr = new Date().getFullYear().toString();
    const seq = '0001'.padStart(data.sequence_digits || 4, '0');
    let sample = `${data.prefix || 'INV'}`;
    if (data.include_year) sample += `${sep}${yr}`;
    if (data.include_month) sample += `${sep}01`;
    sample += `${sep}${seq}`;

    const [existing] = await dbPool.query<RowDataPacket[]>(
      `SELECT rule_id FROM invoice_numbering_rules WHERE country_id = ? AND module_type = ?`,
      [data.country_id, data.module_type || 'all']
    );

    if (existing.length > 0) {
      await dbPool.query(
        `UPDATE invoice_numbering_rules SET
          prefix = ?, \`separator\` = ?, include_year = ?, include_month = ?, sequence_digits = ?, sample_output = ?, is_active = ?
         WHERE rule_id = ?`,
        [
          data.prefix,
          sep,
          data.include_year ? 1 : 0,
          data.include_month ? 1 : 0,
          data.sequence_digits || 4,
          sample,
          data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
          existing[0].rule_id
        ]
      );
    } else {
      await dbPool.query(
        `INSERT INTO invoice_numbering_rules (
          country_id, module_type, prefix, \`separator\`, include_year, include_month, sequence_digits, current_sequence, sample_output, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
        [
          data.country_id,
          data.module_type || 'all',
          data.prefix,
          sep,
          data.include_year ? 1 : 0,
          data.include_month ? 1 : 0,
          data.sequence_digits || 4,
          sample,
          data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1
        ]
      );
    }
    return true;
  }

  private parseTemplateRow(row: any): InvoiceTemplateRow {
    return {
      ...row,
      document_type: row.document_type || 'invoice',
      design_style: row.design_style || 'classic',
      color_theme: row.color_theme || 'navy',
      primary_color: row.primary_color || '#1e3a8a',
      secondary_color: row.secondary_color || '#3b82f6',
      accent_color: row.accent_color || '#eff6ff',
      header_config: typeof row.header_config === 'string' ? JSON.parse(row.header_config || '{}') : (row.header_config || {}),
      customer_config: typeof row.customer_config === 'string' ? JSON.parse(row.customer_config || '{}') : (row.customer_config || {}),
      project_config: typeof row.project_config === 'string' ? JSON.parse(row.project_config || '{}') : (row.project_config || {}),
      item_columns_config: typeof row.item_columns_config === 'string' ? JSON.parse(row.item_columns_config || '[]') : (row.item_columns_config || []),
      payment_config: typeof row.payment_config === 'string' ? JSON.parse(row.payment_config || '{}') : (row.payment_config || {}),
      footer_config: typeof row.footer_config === 'string' ? JSON.parse(row.footer_config || '{}') : (row.footer_config || {}),
      sections_config: typeof row.sections_config === 'string' ? JSON.parse(row.sections_config || '[]') : (row.sections_config || []),
      is_default: Boolean(row.is_default),
      is_active: Boolean(row.is_active)
    };
  }
}

