import { Request, Response } from 'express';
import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class QuotationTemplateController {
  async getAll(req: Request, res: Response) {
    try {
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      let query = `
        SELECT qt.*, c.customer_name, COUNT(dti.id) AS item_count
        FROM quotation_templates qt
        LEFT JOIN customers c ON qt.customer_id = c.customer_id
        LEFT JOIN discipline_template_items dti ON qt.template_id = dti.template_id AND dti.status = 1
        WHERE qt.status = 1
      `;
      const params: any[] = [];
      if (customerId) {
        query += ` AND (qt.customer_id = ? OR qt.customer_id IS NULL)`;
        params.push(customerId);
      }
      query += ` GROUP BY qt.template_id ORDER BY qt.template_name ASC`;

      const [rows] = await dbPool.query<RowDataPacket[]>(query, params);
      return sendSuccess(res, 'Quotation templates retrieved', rows);
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }

  async getById(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id, 10);
      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT qt.*, c.customer_name 
         FROM quotation_templates qt
         LEFT JOIN customers c ON qt.customer_id = c.customer_id
         WHERE qt.template_id = ? AND qt.status = 1`,
        [id]
      );
      if (rows.length === 0) {
        return sendError(res, 'Quotation template not found', [], 404);
      }
      const template = rows[0];

      // Fetch items
      const [items] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM discipline_template_items WHERE template_id = ? AND status = 1 ORDER BY sort_order ASC, id ASC`,
        [id]
      );

      return sendSuccess(res, 'Quotation template details retrieved', {
        ...template,
        items,
      });
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }

  async create(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const {
        template_name,
        customer_id,
        layout_type,
        print_layout_type,
        show_header,
        show_footer,
        reserve_header_space,
        reserve_footer_space,
        header_space_mm,
        footer_space_mm,
        left_margin_mm,
        right_margin_mm,
        company_profile_section,
        discipline_list_section,
        terms_conditions_section,
        header_text,
        footer_text,
        items,
      } = req.body;

      if (!template_name?.trim()) {
        return sendError(res, 'Template name is required', [], 400);
      }

      const pLayout = print_layout_type === 'without_header_footer' ? 'without_header_footer' : 'with_header_footer';
      const isPreprinted = pLayout === 'without_header_footer';

      const [resHeader] = await conn.query<ResultSetHeader>(
        `INSERT INTO quotation_templates (
          template_name, customer_id, layout_type,
          print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
          header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
          company_profile_section, discipline_list_section, terms_conditions_section,
          header_text, footer_text, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          template_name.trim(),
          customer_id || null,
          layout_type || 'standard',
          pLayout,
          show_header !== undefined ? (show_header ? 1 : 0) : (isPreprinted ? 0 : 1),
          show_footer !== undefined ? (show_footer ? 1 : 0) : (isPreprinted ? 0 : 1),
          reserve_header_space !== undefined ? (reserve_header_space ? 1 : 0) : (isPreprinted ? 1 : 0),
          reserve_footer_space !== undefined ? (reserve_footer_space ? 1 : 0) : (isPreprinted ? 1 : 0),
          Math.max(0, Number(header_space_mm ?? 45.00)),
          Math.max(0, Number(footer_space_mm ?? 30.00)),
          Math.max(0, Number(left_margin_mm ?? 15.00)),
          Math.max(0, Number(right_margin_mm ?? 15.00)),
          company_profile_section !== undefined ? (company_profile_section ? 1 : 0) : (isPreprinted ? 0 : 1),
          discipline_list_section !== undefined ? (discipline_list_section ? 1 : 0) : 1,
          terms_conditions_section !== undefined ? (terms_conditions_section ? 1 : 0) : 1,
          header_text || null,
          footer_text || null,
        ]
      );

      const templateId = resHeader.insertId;

      if (Array.isArray(items) && items.length > 0) {
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          await conn.query(
            `INSERT INTO discipline_template_items (
              template_id, discipline_id, discipline_name, item_name, description,
              unit, default_rate, default_quantity, sort_order, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              templateId,
              item.discipline_id || null,
              item.discipline_name || 'General Discipline',
              item.item_name || 'Item',
              item.description || null,
              item.unit || 'Nos',
              Number(item.default_rate || 0),
              Number(item.default_quantity || 1),
              i + 1,
            ]
          );
        }
      }

      await conn.commit();
      return sendSuccess(res, 'Quotation template created successfully', { template_id: templateId }, 201);
    } catch (err: any) {
      await conn.rollback();
      return sendError(res, err.message, [], 500);
    } finally {
      conn.release();
    }
  }

  async update(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();
      const id = parseInt(req.params.id, 10);
      const {
        template_name,
        customer_id,
        layout_type,
        print_layout_type,
        show_header,
        show_footer,
        reserve_header_space,
        reserve_footer_space,
        header_space_mm,
        footer_space_mm,
        left_margin_mm,
        right_margin_mm,
        company_profile_section,
        discipline_list_section,
        terms_conditions_section,
        header_text,
        footer_text,
        items,
      } = req.body;

      if (!template_name?.trim()) {
        return sendError(res, 'Template name is required', [], 400);
      }

      await conn.query(
        `UPDATE quotation_templates SET
          template_name = ?,
          customer_id = ?,
          layout_type = ?,
          print_layout_type = COALESCE(?, print_layout_type),
          show_header = COALESCE(?, show_header),
          show_footer = COALESCE(?, show_footer),
          reserve_header_space = COALESCE(?, reserve_header_space),
          reserve_footer_space = COALESCE(?, reserve_footer_space),
          header_space_mm = COALESCE(?, header_space_mm),
          footer_space_mm = COALESCE(?, footer_space_mm),
          left_margin_mm = COALESCE(?, left_margin_mm),
          right_margin_mm = COALESCE(?, right_margin_mm),
          company_profile_section = ?,
          discipline_list_section = ?,
          terms_conditions_section = ?,
          header_text = ?,
          footer_text = ?
        WHERE template_id = ?`,
        [
          template_name.trim(),
          customer_id || null,
          layout_type || 'standard',
          print_layout_type || null,
          show_header !== undefined ? (show_header ? 1 : 0) : null,
          show_footer !== undefined ? (show_footer ? 1 : 0) : null,
          reserve_header_space !== undefined ? (reserve_header_space ? 1 : 0) : null,
          reserve_footer_space !== undefined ? (reserve_footer_space ? 1 : 0) : null,
          header_space_mm !== undefined ? Math.max(0, Number(header_space_mm)) : null,
          footer_space_mm !== undefined ? Math.max(0, Number(footer_space_mm)) : null,
          left_margin_mm !== undefined ? Math.max(0, Number(left_margin_mm)) : null,
          right_margin_mm !== undefined ? Math.max(0, Number(right_margin_mm)) : null,
          company_profile_section !== undefined ? (company_profile_section ? 1 : 0) : 1,
          discipline_list_section !== undefined ? (discipline_list_section ? 1 : 0) : 1,
          terms_conditions_section !== undefined ? (terms_conditions_section ? 1 : 0) : 1,
          header_text || null,
          footer_text || null,
          id,
        ]
      );

      if (Array.isArray(items)) {
        await conn.query(`DELETE FROM discipline_template_items WHERE template_id = ?`, [id]);
        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          await conn.query(
            `INSERT INTO discipline_template_items (
              template_id, discipline_id, discipline_name, item_name, description,
              unit, default_rate, default_quantity, sort_order, status
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
            [
              id,
              item.discipline_id || null,
              item.discipline_name || 'General Discipline',
              item.item_name || 'Item',
              item.description || null,
              item.unit || 'Nos',
              Number(item.default_rate || 0),
              Number(item.default_quantity || 1),
              i + 1,
            ]
          );
        }
      }

      await conn.commit();
      return sendSuccess(res, 'Quotation template updated successfully', { template_id: id });
    } catch (err: any) {
      await conn.rollback();
      return sendError(res, err.message, [], 500);
    } finally {
      conn.release();
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const id = parseInt(req.params.id, 10);
      await dbPool.query(`UPDATE quotation_templates SET status = 0 WHERE template_id = ?`, [id]);
      return sendSuccess(res, 'Quotation template deleted successfully', { id });
    } catch (err: any) {
      return sendError(res, err.message, [], 500);
    }
  }
}

