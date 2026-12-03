import { dbPool } from '../config/db';
import { ResultSetHeader, RowDataPacket } from 'mysql2';

export class LabourMasterRepository {
  // ── LABOUR CATEGORIES ─────────────────────────────────────────────────────
  static async getCategories(activeOnly?: boolean) {
    let sql = `SELECT * FROM labour_categories WHERE is_deleted = 0`;
    if (activeOnly) sql += ` AND is_active = 1`;
    sql += ` ORDER BY category_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql);
    return rows;
  }

  static async createCategory(data: { category_code?: string | null; category_name: string; description?: string | null; is_active?: boolean }) {
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO labour_categories (category_code, category_name, description, is_active) VALUES (?, ?, ?, ?)`,
      [data.category_code || null, data.category_name.trim(), data.description || null, data.is_active === false ? 0 : 1]
    );
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM labour_categories WHERE category_id = ?`, [res.insertId]);
    return rows[0];
  }

  static async updateCategory(id: number, data: { category_code?: string | null; category_name?: string; description?: string | null; is_active?: boolean }) {
    const fields: string[] = [];
    const params: any[] = [];
    if (data.category_code !== undefined) { fields.push('category_code = ?'); params.push(data.category_code || null); }
    if (data.category_name !== undefined) { fields.push('category_name = ?'); params.push(data.category_name.trim()); }
    if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description || null); }
    if (data.is_active !== undefined) { fields.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }
    if (fields.length > 0) {
      params.push(id);
      await dbPool.query(`UPDATE labour_categories SET ${fields.join(', ')} WHERE category_id = ?`, params);
    }
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM labour_categories WHERE category_id = ?`, [id]);
    return rows[0];
  }

  static async deleteCategory(id: number) {
    await dbPool.query(`UPDATE labour_categories SET is_deleted = 1 WHERE category_id = ?`, [id]);
    return true;
  }

  // ── LABOUR SKILLS ─────────────────────────────────────────────────────────
  static async getSkills(categoryId?: number, activeOnly?: boolean) {
    let sql = `
      SELECT s.*, c.category_name
      FROM labour_skills s
      LEFT JOIN labour_categories c ON s.category_id = c.category_id
      WHERE s.is_deleted = 0
    `;
    const params: any[] = [];
    if (categoryId) { sql += ` AND s.category_id = ?`; params.push(categoryId); }
    if (activeOnly) sql += ` AND s.is_active = 1`;
    sql += ` ORDER BY s.skill_name ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  static async createSkill(data: { skill_code?: string | null; skill_name: string; category_id?: number | null; description?: string | null; is_active?: boolean }) {
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO labour_skills (skill_code, skill_name, category_id, description, is_active) VALUES (?, ?, ?, ?, ?)`,
      [data.skill_code || null, data.skill_name.trim(), data.category_id || null, data.description || null, data.is_active === false ? 0 : 1]
    );
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT s.*, c.category_name FROM labour_skills s LEFT JOIN labour_categories c ON s.category_id = c.category_id WHERE s.skill_id = ?`,
      [res.insertId]
    );
    return rows[0];
  }

  static async updateSkill(id: number, data: { skill_code?: string | null; skill_name?: string; category_id?: number | null; description?: string | null; is_active?: boolean }) {
    const fields: string[] = [];
    const params: any[] = [];
    if (data.skill_code !== undefined) { fields.push('skill_code = ?'); params.push(data.skill_code || null); }
    if (data.skill_name !== undefined) { fields.push('skill_name = ?'); params.push(data.skill_name.trim()); }
    if (data.category_id !== undefined) { fields.push('category_id = ?'); params.push(data.category_id || null); }
    if (data.description !== undefined) { fields.push('description = ?'); params.push(data.description || null); }
    if (data.is_active !== undefined) { fields.push('is_active = ?'); params.push(data.is_active ? 1 : 0); }
    if (fields.length > 0) {
      params.push(id);
      await dbPool.query(`UPDATE labour_skills SET ${fields.join(', ')} WHERE skill_id = ?`, params);
    }
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT s.*, c.category_name FROM labour_skills s LEFT JOIN labour_categories c ON s.category_id = c.category_id WHERE s.skill_id = ?`,
      [id]
    );
    return rows[0];
  }

  static async deleteSkill(id: number) {
    await dbPool.query(`UPDATE labour_skills SET is_deleted = 1 WHERE skill_id = ?`, [id]);
    return true;
  }

  // ── LABOUR RATES ──────────────────────────────────────────────────────────
  static async getRates(filters?: { country_id?: number; currency_id?: number; category_id?: number; skill_id?: number; activeOnly?: boolean }) {
    let sql = `
      SELECT r.*,
             co.country_name, co.country_code,
             cur.currency_code, cur.symbol AS currency_symbol,
             cat.category_name,
             sk.skill_name,
             r.unit_name AS master_unit_name,
             t.tax_name, t.tax_percentage
      FROM labour_rates r
      LEFT JOIN countries co ON r.country_id = co.country_id
      LEFT JOIN currencies cur ON r.currency_id = cur.currency_id
      LEFT JOIN labour_categories cat ON r.category_id = cat.category_id
      LEFT JOIN labour_skills sk ON r.skill_id = sk.skill_id
      LEFT JOIN taxes t ON r.tax_id = t.tax_id
      WHERE r.is_deleted = 0
    `;
    const params: any[] = [];
    if (filters?.country_id) { sql += ` AND r.country_id = ?`; params.push(filters.country_id); }
    if (filters?.currency_id) { sql += ` AND r.currency_id = ?`; params.push(filters.currency_id); }
    if (filters?.category_id) { sql += ` AND r.category_id = ?`; params.push(filters.category_id); }
    if (filters?.skill_id) { sql += ` AND r.skill_id = ?`; params.push(filters.skill_id); }
    if (filters?.activeOnly) sql += ` AND r.is_active = 1`;
    sql += ` ORDER BY r.rate_id DESC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
    return rows;
  }

  static async createRate(data: any) {
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO labour_rates (
         country_id, currency_id, category_id, skill_id, unit_id, unit_name,
         standard_rate, overtime_rate, effective_date, tax_applicable, tax_id, is_active
       ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.country_id || null,
        data.currency_id || null,
        data.category_id || null,
        data.skill_id || null,
        data.unit_id || null,
        data.unit_name || 'Hours',
        Number(data.standard_rate || 0),
        Number(data.overtime_rate || 0),
        data.effective_date || null,
        data.tax_applicable ? 1 : 0,
        data.tax_id || null,
        data.is_active === false ? 0 : 1,
      ]
    );
    const all = await this.getRates();
    return all.find((r: any) => Number(r.rate_id) === Number(res.insertId));
  }

  static async updateRate(id: number, data: any) {
    const fields: string[] = [];
    const params: any[] = [];
    const map: Record<string, (v: any) => any> = {
      country_id: (v) => v || null,
      currency_id: (v) => v || null,
      category_id: (v) => v || null,
      skill_id: (v) => v || null,
      unit_id: (v) => v || null,
      unit_name: (v) => v || 'Hours',
      standard_rate: (v) => Number(v || 0),
      overtime_rate: (v) => Number(v || 0),
      effective_date: (v) => v || null,
      tax_applicable: (v) => (v ? 1 : 0),
      tax_id: (v) => v || null,
      is_active: (v) => (v ? 1 : 0),
    };
    for (const [k, fn] of Object.entries(map)) {
      if (data[k] !== undefined) {
        fields.push(`${k} = ?`);
        params.push(fn(data[k]));
      }
    }
    if (fields.length > 0) {
      params.push(id);
      await dbPool.query(`UPDATE labour_rates SET ${fields.join(', ')} WHERE rate_id = ?`, params);
    }
    const all = await this.getRates();
    return all.find((r: any) => Number(r.rate_id) === Number(id));
  }

  static async deleteRate(id: number) {
    await dbPool.query(`UPDATE labour_rates SET is_deleted = 1 WHERE rate_id = ?`, [id]);
    return true;
  }
}
