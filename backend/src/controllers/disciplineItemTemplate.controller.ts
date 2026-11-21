import { Request, Response } from 'express';
import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export class DisciplineItemTemplateController {
  async getAll(req: Request, res: Response) {
    try {
      const customerId = req.query.customer_id ? Number(req.query.customer_id) : undefined;
      const projectTypeId = req.query.project_type_id ? Number(req.query.project_type_id) : undefined;

      let sql = `
        SELECT dit.*, c.customer_name, pt.type_name AS project_type_name, COUNT(dtli.id) AS item_count
        FROM discipline_item_templates dit
        LEFT JOIN customers c ON dit.customer_id = c.customer_id
        LEFT JOIN project_types pt ON dit.project_type_id = pt.type_id
        LEFT JOIN discipline_template_line_items dtli ON dit.id = dtli.template_id
        WHERE dit.is_active = 1
      `;
      const params: any[] = [];
      if (customerId) {
        sql += ` AND (dit.customer_id = ? OR dit.customer_id IS NULL)`;
        params.push(customerId);
      }
      if (projectTypeId) {
        sql += ` AND (dit.project_type_id = ? OR dit.project_type_id IS NULL)`;
        params.push(projectTypeId);
      }
      sql += ` GROUP BY dit.id ORDER BY dit.template_name ASC`;

      const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async getById(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const [tplRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT dit.*, c.customer_name, pt.type_name AS project_type_name
         FROM discipline_item_templates dit
         LEFT JOIN customers c ON dit.customer_id = c.customer_id
         LEFT JOIN project_types pt ON dit.project_type_id = pt.type_id
         WHERE dit.id = ?`,
        [id]
      );
      if (tplRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Discipline item template not found' });
      }
      const template = tplRows[0];

      const [items] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM discipline_template_line_items WHERE template_id = ? ORDER BY sort_order ASC, id ASC`,
        [id]
      );
      template.items = items;

      res.json({ success: true, data: template });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  async create(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const { template_name, customer_id, project_type_id, description, items } = req.body;
      if (!template_name) {
        return res.status(400).json({ success: false, message: 'Template name is required' });
      }

      const [resHeader] = await conn.query<ResultSetHeader>(
        `INSERT INTO discipline_item_templates (template_name, customer_id, project_type_id, description, is_active)
         VALUES (?, ?, ?, ?, 1)`,
        [template_name, customer_id || null, project_type_id ? Number(project_type_id) : null, description || null]
      );

      const templateId = resHeader.insertId;

      if (Array.isArray(items) && items.length > 0) {
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          await conn.query(
            `INSERT INTO discipline_template_line_items (
              template_id, discipline_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              templateId,
              it.discipline_id || null,
              it.discipline_name || 'General Discipline',
              it.item_name || 'Scope Item',
              it.description || null,
              it.unit || 'Nos',
              Number(it.default_rate || 0),
              Number(it.default_quantity || 1),
              i + 1,
            ]
          );
        }
      }

      await conn.commit();
      res.status(201).json({ success: true, data: { id: templateId, template_name, project_type_id, items } });
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  }

  async update(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const id = Number(req.params.id);
      const { template_name, customer_id, project_type_id, description, items } = req.body;

      await conn.query(
        `UPDATE discipline_item_templates 
         SET template_name = ?, customer_id = ?, project_type_id = ?, description = ? 
         WHERE id = ?`,
        [template_name, customer_id || null, project_type_id ? Number(project_type_id) : null, description || null, id]
      );

      if (Array.isArray(items)) {
        await conn.query(`DELETE FROM discipline_template_line_items WHERE template_id = ?`, [id]);
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          await conn.query(
            `INSERT INTO discipline_template_line_items (
              template_id, discipline_id, discipline_name, item_name, description, unit, default_rate, default_quantity, sort_order
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              it.discipline_id || null,
              it.discipline_name || 'General Discipline',
              it.item_name || 'Scope Item',
              it.description || null,
              it.unit || 'Nos',
              Number(it.default_rate || 0),
              Number(it.default_quantity || 1),
              i + 1,
            ]
          );
        }
      }

      await conn.commit();
      res.json({ success: true, message: 'Discipline item template updated successfully' });
    } catch (err: any) {
      await conn.rollback();
      res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  }

  async delete(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      await dbPool.query(`UPDATE discipline_item_templates SET is_active = 0 WHERE id = ?`, [id]);
      res.json({ success: true, message: 'Discipline item template deactivated' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
