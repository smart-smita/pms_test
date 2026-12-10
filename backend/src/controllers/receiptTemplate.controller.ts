import { Request, Response } from 'express';
import { dbPool } from '../config/db';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class ReceiptTemplateController {
  static async list(req: Request, res: Response) {
    try {
      const { country_id, receipt_type, is_active } = req.query;
      let sql = `SELECT rt.*, c.country_name, c.country_code
                 FROM receipt_templates rt
                 LEFT JOIN countries c ON rt.country_id = c.country_id
                 WHERE rt.is_deleted = 0`;
      const params: any[] = [];
      if (country_id) {
        sql += ` AND (rt.country_id = ? OR rt.country_id IS NULL)`;
        params.push(Number(country_id));
      }
      if (receipt_type) {
        sql += ` AND rt.receipt_type = ?`;
        params.push(String(receipt_type));
      }
      if (is_active !== undefined) {
        sql += ` AND rt.is_active = ?`;
        params.push(is_active === 'true' || is_active === '1' ? 1 : 0);
      }
      sql += ` ORDER BY rt.is_default DESC, rt.template_id DESC`;
      const [rows]: any = await dbPool.query(sql, params);
      return sendSuccess(res, 'Receipt templates retrieved', rows);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to load receipt templates', [], 500);
    }
  }

  static async create(req: Request, res: Response) {
    try {
      const {
        template_code,
        template_name,
        country_id,
        receipt_type = 'customer_receipt',
        design_style = 'professional',
        page_size = 'A4',
        orientation = 'portrait',
        layout_json = null,
        is_default = false,
        is_active = true,
      } = req.body;
      if (!template_code || !template_name) {
        return sendError(res, 'Template code and name are required', [], 400);
      }
      const userId = (req as any).user?.employee_id || (req as any).user?.id || null;
      if (is_default) {
        await dbPool.query(
          `UPDATE receipt_templates SET is_default = 0 WHERE country_id <=> ? AND receipt_type = ?`,
          [country_id || null, receipt_type]
        );
      }
      const [ins]: any = await dbPool.query(
        `INSERT INTO receipt_templates (
           template_code, template_name, country_id, receipt_type, design_style,
           page_size, orientation, layout_json, is_default, is_active, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          template_code.trim(),
          template_name.trim(),
          country_id ? Number(country_id) : null,
          receipt_type,
          design_style,
          page_size,
          orientation,
          layout_json ? JSON.stringify(layout_json) : null,
          is_default ? 1 : 0,
          is_active ? 1 : 0,
          userId,
        ]
      );
      return sendSuccess(res, 'Receipt template created', { template_id: ins.insertId }, 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to create receipt template', [], 400);
    }
  }

  static async update(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const {
        template_name,
        country_id,
        receipt_type,
        design_style,
        page_size,
        orientation,
        layout_json,
        is_default,
        is_active,
      } = req.body;
      if (is_default) {
        await dbPool.query(
          `UPDATE receipt_templates SET is_default = 0 WHERE country_id <=> ? AND receipt_type = ?`,
          [country_id || null, receipt_type || 'customer_receipt']
        );
      }
      await dbPool.query(
        `UPDATE receipt_templates SET
           template_name = COALESCE(?, template_name),
           country_id = ?,
           receipt_type = COALESCE(?, receipt_type),
           design_style = COALESCE(?, design_style),
           page_size = COALESCE(?, page_size),
           orientation = COALESCE(?, orientation),
           layout_json = COALESCE(?, layout_json),
           is_default = COALESCE(?, is_default),
           is_active = COALESCE(?, is_active),
           version = version + 1
         WHERE template_id = ? AND is_deleted = 0`,
        [
          template_name || null,
          country_id ? Number(country_id) : null,
          receipt_type || null,
          design_style || null,
          page_size || null,
          orientation || null,
          layout_json ? JSON.stringify(layout_json) : null,
          is_default !== undefined ? (is_default ? 1 : 0) : null,
          is_active !== undefined ? (is_active ? 1 : 0) : null,
          id,
        ]
      );
      return sendSuccess(res, 'Receipt template updated', { template_id: id });
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to update receipt template', [], 400);
    }
  }

  static async duplicate(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const [rows]: any = await dbPool.query(`SELECT * FROM receipt_templates WHERE template_id = ? AND is_deleted = 0`, [id]);
      if (!rows.length) return sendError(res, 'Template not found', [], 404);
      const src = rows[0];
      const newCode = `${src.template_code}-COPY-${Date.now().toString().slice(-4)}`;
      const [ins]: any = await dbPool.query(
        `INSERT INTO receipt_templates (
           template_code, template_name, country_id, receipt_type, design_style,
           page_size, orientation, layout_json, is_default, is_active, version
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, 1)`,
        [
          newCode,
          `${src.template_name} (Copy)`,
          src.country_id,
          src.receipt_type,
          src.design_style,
          src.page_size,
          src.orientation,
          src.layout_json ? (typeof src.layout_json === 'string' ? src.layout_json : JSON.stringify(src.layout_json)) : null,
        ]
      );
      return sendSuccess(res, 'Receipt template duplicated', { template_id: ins.insertId }, 201);
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to duplicate template', [], 400);
    }
  }

  static async archive(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      await dbPool.query(`UPDATE receipt_templates SET is_active = 0 WHERE template_id = ?`, [id]);
      return sendSuccess(res, 'Receipt template deactivated', { template_id: id });
    } catch (err: any) {
      return sendError(res, err.message || 'Failed to deactivate template', [], 400);
    }
  }
}

