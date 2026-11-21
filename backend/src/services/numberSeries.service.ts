import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface NumberSeriesRow {
  id: number;
  series_code: string;
  prefix: string;
  suffix: string | null;
  next_number: number;
  padding: number;
  fiscal_year_enabled: boolean;
  year_type: 'financial' | 'calendar' | 'none';
  scope_type: 'global' | 'country' | 'company' | 'project';
  scope_id: number | null;
  delimiter_char: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export class NumberSeriesService {
  /**
   * Generates Year string based on year_type (financial e.g. 2026-27, calendar e.g. 2026, or none)
   */
  private static getYearString(yearType: 'financial' | 'calendar' | 'none' = 'financial', date: Date = new Date()): string {
    if (yearType === 'none') return '';
    const year = date.getFullYear();

    if (yearType === 'calendar') {
      return year.toString();
    }

    // Financial year (Apr - Mar)
    const month = date.getMonth(); // 0 = Jan, 3 = Apr
    if (month >= 3) {
      const nextShortYear = (year + 1).toString().slice(-2);
      return `${year}-${nextShortYear}`;
    } else {
      const shortYear = year.toString().slice(-2);
      return `${year - 1}-${shortYear}`;
    }
  }

  /**
   * Atomically locks the series row with SELECT ... FOR UPDATE,
   * generates sequential formatted code, increments counter, and commits.
   */
  static async getNextNumber(
    seriesCode: string,
    options: {
      scopeType?: 'global' | 'country' | 'company' | 'project';
      scopeId?: number;
      date?: Date;
    } = {}
  ): Promise<string> {
    const connection = await dbPool.getConnection();
    try {
      await connection.beginTransaction();

      let query = `SELECT * FROM number_series WHERE series_code = ?`;
      const queryParams: any[] = [seriesCode];

      if (options.scopeType && options.scopeId !== undefined) {
        query += ` AND scope_type = ? AND scope_id = ?`;
        queryParams.push(options.scopeType, options.scopeId);
      } else {
        query += ` AND (scope_type = 'global' OR scope_type IS NULL)`;
      }

      query += ` FOR UPDATE`;

      const [rows] = await connection.query<RowDataPacket[]>(query, queryParams);

      let series: NumberSeriesRow;

      if (rows.length === 0) {
        // Fallback: check by seriesCode alone
        const [fallbackRows] = await connection.query<RowDataPacket[]>(
          `SELECT * FROM number_series WHERE series_code = ? ORDER BY id ASC LIMIT 1 FOR UPDATE`,
          [seriesCode]
        );

        if (fallbackRows.length > 0) {
          series = fallbackRows[0] as NumberSeriesRow;
        } else {
          // Create fallback series dynamically
          const prefix = seriesCode.slice(0, 4).toUpperCase();
          const [res] = await connection.query<ResultSetHeader>(
            `INSERT INTO number_series (series_code, prefix, next_number, padding, fiscal_year_enabled, year_type, scope_type, scope_id, delimiter_char, description)
             VALUES (?, ?, 1, 4, 1, 'financial', ?, ?, '/', ?)`,
            [seriesCode, prefix, options.scopeType || 'global', options.scopeId || null, `${seriesCode} Dynamic Series`]
          );
          const [newRows] = await connection.query<RowDataPacket[]>(
            `SELECT * FROM number_series WHERE id = ? FOR UPDATE`,
            [res.insertId]
          );
          series = newRows[0] as NumberSeriesRow;
        }
      } else {
        series = rows[0] as NumberSeriesRow;
      }

      const num = series.next_number;
      const paddedNum = num.toString().padStart(series.padding || 4, '0');
      const delim = series.delimiter_char || '/';

      const yearType = series.year_type || (series.fiscal_year_enabled ? 'financial' : 'none');
      const yearStr = this.getYearString(yearType, options.date || new Date());

      let formattedNumber = `${series.prefix}${delim}`;
      if (yearStr) {
        formattedNumber += `${yearStr}${delim}`;
      }
      formattedNumber += paddedNum;
      if (series.suffix) {
        formattedNumber += `${delim}${series.suffix}`;
      }

      // Atomically increment counter
      await connection.query(
        `UPDATE number_series SET next_number = next_number + 1 WHERE id = ?`,
        [series.id]
      );

      await connection.commit();
      return formattedNumber;
    } catch (err) {
      await connection.rollback();
      throw err;
    } finally {
      connection.release();
    }
  }

  static async getAllSeries(): Promise<NumberSeriesRow[]> {
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM number_series ORDER BY series_code ASC`);
    return rows as NumberSeriesRow[];
  }

  static async updateSeries(id: number, data: Partial<NumberSeriesRow>): Promise<boolean> {
    const fields: string[] = [];
    const values: any[] = [];

    if (data.prefix !== undefined) { fields.push('prefix = ?'); values.push(data.prefix); }
    if (data.suffix !== undefined) { fields.push('suffix = ?'); values.push(data.suffix); }
    if (data.next_number !== undefined) { fields.push('next_number = ?'); values.push(data.next_number); }
    if (data.padding !== undefined) { fields.push('padding = ?'); values.push(data.padding); }
    if (data.year_type !== undefined) {
      fields.push('year_type = ?');
      values.push(data.year_type);
      fields.push('fiscal_year_enabled = ?');
      values.push(data.year_type === 'financial' ? 1 : 0);
    } else if (data.fiscal_year_enabled !== undefined) {
      fields.push('fiscal_year_enabled = ?');
      values.push(data.fiscal_year_enabled ? 1 : 0);
    }
    if (data.scope_type !== undefined) { fields.push('scope_type = ?'); values.push(data.scope_type); }
    if (data.scope_id !== undefined) { fields.push('scope_id = ?'); values.push(data.scope_id); }
    if (data.delimiter_char !== undefined) { fields.push('delimiter_char = ?'); values.push(data.delimiter_char); }
    if (data.description !== undefined) { fields.push('description = ?'); values.push(data.description); }

    if (fields.length === 0) return true;

    values.push(id);
    const [res] = await dbPool.query<ResultSetHeader>(
      `UPDATE number_series SET ${fields.join(', ')} WHERE id = ?`,
      values
    );
    return res.affectedRows > 0;
  }
}
