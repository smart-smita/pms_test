import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface SiteSurveyTemplateRow {
  template_id: number;
  template_code: string;
  template_name: string;
  description?: string | null;
  design_style: string;
  color_theme: string;
  primary_color: string;
  secondary_color: string;
  accent_color: string;
  header_bg: string;
  table_header_bg: string;
  highlight_color: string;
  footer_bg: string;
  text_color: string;
  border_color: string;
  page_size: 'A4' | 'Letter';
  orientation: 'portrait' | 'landscape';
  font_family: string;
  font_size: number;
  header_config: any;
  footer_config: any;
  sections_config: any;
  fields_config: any;
  custom_notes?: string | null;
  is_default: number | boolean;
  is_active: number | boolean;
  created_by?: number | null;
  updated_by?: number | null;
  created_at?: string;
  updated_at?: string;
}

export class SiteSurveyTemplateRepository {
  private static parseJson(val: any, fallback: any) {
    if (!val) return fallback;
    if (typeof val === 'object') return val;
    try {
      return JSON.parse(val);
    } catch {
      return fallback;
    }
  }

  private static parseRow(r: any): SiteSurveyTemplateRow {
    return {
      ...r,
      header_config: this.parseJson(r.header_config, {}),
      footer_config: this.parseJson(r.footer_config, {}),
      sections_config: this.parseJson(r.sections_config, {}),
      fields_config: this.parseJson(r.fields_config, {}),
      is_default: Boolean(r.is_default),
      is_active: Boolean(r.is_active),
    };
  }

  static async getAll(filters?: { is_active?: boolean; design_style?: string; country_id?: number }): Promise<SiteSurveyTemplateRow[]> {
    let sql = `SELECT * FROM site_survey_templates WHERE 1=1`;
    const params: any[] = [];
    if (filters?.is_active !== undefined) {
      sql += ` AND is_active = ?`;
      params.push(filters.is_active ? 1 : 0);
    }
    if (filters?.design_style) {
      sql += ` AND design_style = ?`;
      params.push(filters.design_style);
    }
    if (filters?.country_id) {
      sql += ` AND (country_id = ? OR country_id IS NULL)`;
      params.push(filters.country_id);
    }
    sql += ` ORDER BY is_default DESC, template_id ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows.map((r) => this.parseRow(r));
  }

  static async getById(id: number): Promise<SiteSurveyTemplateRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM site_survey_templates WHERE template_id = ?`,
      [id]
    );
    return rows.length ? this.parseRow(rows[0]) : null;
  }

  static async getDefault(): Promise<SiteSurveyTemplateRow | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM site_survey_templates WHERE is_active = 1 ORDER BY is_default DESC, template_id ASC LIMIT 1`
    );
    return rows.length ? this.parseRow(rows[0]) : null;
  }

  static async create(data: Partial<SiteSurveyTemplateRow>, userId?: number): Promise<number> {
    if (data.is_default) {
      await dbPool.query(`UPDATE site_survey_templates SET is_default = 0`);
    }
    const code = data.template_code?.trim() || `SST-${Date.now().toString().slice(-6)}`;
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO site_survey_templates (
        template_code, template_name, description, design_style, color_theme,
        primary_color, secondary_color, accent_color,
        header_bg, table_header_bg, highlight_color, footer_bg, text_color, border_color,
        page_size, orientation, font_family, font_size,
        header_config, footer_config, sections_config, fields_config, custom_notes,
        is_default, is_active, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        code,
        data.template_name || 'Custom Site Survey Template',
        data.description || null,
        data.design_style || 'corporate',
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
        JSON.stringify(data.header_config || {}),
        JSON.stringify(data.footer_config || {}),
        JSON.stringify(data.sections_config || {}),
        JSON.stringify(data.fields_config || {}),
        data.custom_notes || null,
        data.is_default ? 1 : 0,
        data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1,
        userId || null,
      ]
    );
    return res.insertId;
  }

  static async update(id: number, data: Partial<SiteSurveyTemplateRow>, userId?: number): Promise<boolean> {
    if (data.is_default) {
      await dbPool.query(`UPDATE site_survey_templates SET is_default = 0 WHERE template_id != ?`, [id]);
    }
    const fields: string[] = [];
    const params: any[] = [];
    const scalarFields = [
      'template_code', 'template_name', 'description', 'design_style', 'color_theme',
      'primary_color', 'secondary_color', 'accent_color',
      'header_bg', 'table_header_bg', 'highlight_color', 'footer_bg', 'text_color', 'border_color',
      'page_size', 'orientation', 'font_family', 'font_size', 'custom_notes',
    ];
    for (const f of scalarFields) {
      if ((data as any)[f] !== undefined) {
        fields.push(`${f} = ?`);
        params.push((data as any)[f]);
      }
    }
    for (const jf of ['header_config', 'footer_config', 'sections_config', 'fields_config']) {
      if ((data as any)[jf] !== undefined) {
        fields.push(`${jf} = ?`);
        params.push(JSON.stringify((data as any)[jf]));
      }
    }
    if (data.is_default !== undefined) { fields.push('is_default = ?'); params.push(data.is_default ? 1 : 0); }
    if (data.is_active !== undefined) { fields.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }
    if (userId) { fields.push('updated_by = ?'); params.push(userId); }

    if (fields.length === 0) return true;
    params.push(id);
    const [res] = await dbPool.query<ResultSetHeader>(
      `UPDATE site_survey_templates SET ${fields.join(', ')} WHERE template_id = ?`,
      params
    );
    return res.affectedRows > 0;
  }

  static async delete(id: number): Promise<boolean> {
    const [used]: any = await dbPool.query(
      `SELECT survey_id FROM site_surveys WHERE template_id = ? LIMIT 1`,
      [id]
    );
    if (used.length > 0) {
      const [res] = await dbPool.query<ResultSetHeader>(
        `UPDATE site_survey_templates SET is_active = 0 WHERE template_id = ?`,
        [id]
      );
      return res.affectedRows > 0;
    }
    const [res] = await dbPool.query<ResultSetHeader>(
      `DELETE FROM site_survey_templates WHERE template_id = ?`,
      [id]
    );
    return res.affectedRows > 0;
  }
}

