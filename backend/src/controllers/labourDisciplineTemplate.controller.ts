import { Request, Response } from 'express';
import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

export class LabourDisciplineTemplateController {
  // GET /api/v1/labour-discipline-templates
  async getAll(req: Request, res: Response) {
    try {
      const search = req.query.search ? String(req.query.search).trim() : '';
      const projectTypeId = req.query.project_type_id ? Number(req.query.project_type_id) : undefined;
      const status = req.query.status !== undefined ? Number(req.query.status) : undefined;

      let sql = `
        SELECT 
          ldt.*,
          pt.type_name AS project_type_name,
          cntry.country_name,
          cur.currency_code,
          cur.symbol AS currency_symbol,
          t.tax_name,
          t.tax_percentage,
          qft.template_name AS format_template_name,
          COUNT(DISTINCT ldti.id) AS total_roles,
          COUNT(DISTINCT ldti.discipline_name) AS total_disciplines,
          COALESCE(SUM(CASE WHEN ldti.item_category = 'contractor' THEN ldti.default_amount ELSE 0 END), 0) AS estimated_contractor_amount,
          COALESCE(SUM(CASE WHEN ldti.item_category != 'contractor' THEN ldti.default_amount ELSE 0 END), 0) AS estimated_labour_amount,
          COALESCE(SUM(ldti.default_amount), 0) AS estimated_total_amount
        FROM labour_discipline_templates ldt
        LEFT JOIN project_types pt ON ldt.project_type_id = pt.type_id
        LEFT JOIN countries cntry ON ldt.country_id = cntry.country_id
        LEFT JOIN currencies cur ON ldt.currency_id = cur.currency_id
        LEFT JOIN taxes t ON ldt.tax_id = t.tax_id
        LEFT JOIN quotation_format_templates qft ON ldt.format_template_id = qft.id
        LEFT JOIN labour_discipline_template_items ldti ON ldt.id = ldti.template_id
        WHERE 1=1
      `;
      const params: any[] = [];

      if (req.query.template_mode) {
        sql += ` AND ldt.template_mode = ?`;
        params.push(String(req.query.template_mode));
      }

      if (search) {
        sql += ` AND (ldt.template_name LIKE ? OR ldt.template_code LIKE ? OR ldt.description LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`, `%${search}%`);
      }

      if (projectTypeId) {
        sql += ` AND (ldt.project_type_id = ? OR ldt.project_type_id IS NULL)`;
        params.push(projectTypeId);
      }

      if (status !== undefined) {
        sql += ` AND ldt.status = ?`;
        params.push(status);
      }

      sql += ` GROUP BY ldt.id ORDER BY ldt.template_name ASC`;

      const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
      res.json({ success: true, data: rows });
    } catch (err: any) {
      console.error('Error fetching labour discipline templates:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // GET /api/v1/labour-discipline-templates/:id
  async getById(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      const [tplRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT ldt.*, pt.type_name AS project_type_name,
                cntry.country_name, cur.currency_code, cur.symbol AS currency_symbol,
                t.tax_name, t.tax_percentage,
                qft.template_name AS format_template_name
         FROM labour_discipline_templates ldt
         LEFT JOIN project_types pt ON ldt.project_type_id = pt.type_id
         LEFT JOIN countries cntry ON ldt.country_id = cntry.country_id
         LEFT JOIN currencies cur ON ldt.currency_id = cur.currency_id
         LEFT JOIN taxes t ON ldt.tax_id = t.tax_id
         LEFT JOIN quotation_format_templates qft ON ldt.format_template_id = qft.id
         WHERE ldt.id = ?`,
        [id]
      );

      if (tplRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Labour discipline template not found' });
      }

      const template = tplRows[0];

      const [items] = await dbPool.query<RowDataPacket[]>(
        `SELECT ldti.*, l.name AS master_labour_name, l.contact_number AS labour_contact
         FROM labour_discipline_template_items ldti
         LEFT JOIN labours l ON ldti.labour_id = l.labour_id
         WHERE ldti.template_id = ?
         ORDER BY ldti.sort_order ASC, ldti.id ASC`,
        [id]
      );

      template.items = items;
      res.json({ success: true, data: template });
    } catch (err: any) {
      console.error('Error fetching template details:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // POST /api/v1/labour-discipline-templates
  async create(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const {
        template_code, template_name, template_mode, project_type_id,
        country_id, currency_id, tax_id, discount_type, discount_value,
        description, payment_terms, terms_conditions, validity_days,
        format_template_id, version, parent_template_id, status, items
      } = req.body;

      if (!template_name || !template_name.trim()) {
        return res.status(400).json({ success: false, message: 'Template name is required' });
      }

      const code = (template_code && template_code.trim())
        ? template_code.trim().toUpperCase()
        : `TPL-LAB-${Date.now().toString().slice(-6)}`;

      // Check for code uniqueness
      const [existing] = await conn.query<RowDataPacket[]>(
        `SELECT id FROM labour_discipline_templates WHERE LOWER(TRIM(template_code)) = LOWER(?)`,
        [code]
      );
      if (existing.length > 0) {
        await conn.rollback();
        return res.status(400).json({ success: false, message: `Template code '${code}' already exists` });
      }

      const userId = (req as any).user?.user_id || (req as any).user?.userId || null;

      const [resHeader] = await conn.query<ResultSetHeader>(
        `INSERT INTO labour_discipline_templates (
           template_code, template_name, template_mode, project_type_id,
           country_id, currency_id, tax_id, discount_type, discount_value,
           description, payment_terms, terms_conditions, validity_days,
           format_template_id, version, parent_template_id, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          code,
          template_name.trim(),
          template_mode || 'labour_only',
          project_type_id || null,
          country_id || null,
          currency_id || null,
          tax_id || null,
          discount_type || 'none',
          Number(discount_value) || 0,
          description || null,
          payment_terms || null,
          terms_conditions || null,
          Number(validity_days) || 30,
          format_template_id || null,
          Number(version) || 1,
          parent_template_id || null,
          status !== undefined ? status : 1,
          userId
        ]
      );

      const templateId = resHeader.insertId;

      if (Array.isArray(items) && items.length > 0) {
        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const itemCategory = it.item_category === 'contractor' || it.labour_type === 'contractor' ? 'contractor' : 'labour';
          const disciplineName = (it.discipline_name || 'General Labour').trim();
          const labourRole = (it.labour_role || it.labour_name || (itemCategory === 'contractor' ? 'Contractor Package' : 'Skilled Labour')).trim();
          const labourType = it.labour_type || (itemCategory === 'contractor' ? 'contractor' : 'direct_labour');
          const contractType = it.contract_type || 'quantity_rate';
          const crewSize = Number(it.crew_size) || 1;
          const defaultHours = Number(it.default_hours || it.hours) || (itemCategory === 'contractor' ? 1.00 : 8.00);
          const estDays = it.estimated_days !== undefined && it.estimated_days !== null ? Number(it.estimated_days) : null;
          const estHours = it.estimated_hours !== undefined && it.estimated_hours !== null ? Number(it.estimated_hours) : null;
          const unit = it.unit || (itemCategory === 'contractor' ? 'Sq.Ft.' : 'Days');
          const defaultRate = Number(it.default_rate || it.rate) || 0.00;
          const defaultAmount = contractType === 'fixed'
            ? (Number(it.default_amount || it.amount) || defaultRate)
            : (Number(it.default_amount || it.amount) || (defaultHours * defaultRate));

          await conn.query(
            `INSERT INTO labour_discipline_template_items (
               template_id, item_category, discipline_id, discipline_name, labour_id, labour_role,
               labour_type, contract_type, scope_of_work, milestone_terms,
               crew_size, default_hours, estimated_days, estimated_hours, unit, default_rate, default_amount, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              templateId,
              itemCategory,
              it.discipline_id || null,
              disciplineName,
              it.labour_id || null,
              labourRole,
              labourType,
              contractType,
              it.scope_of_work || null,
              it.milestone_terms || null,
              crewSize,
              defaultHours,
              estDays,
              estHours,
              unit,
              defaultRate,
              defaultAmount,
              it.sort_order !== undefined ? it.sort_order : i + 1,
            ]
          );
        }
      }

      await conn.commit();
      res.status(201).json({
        success: true,
        message: 'Labour discipline template created successfully',
        data: { id: templateId, template_code: code },
      });
    } catch (err: any) {
      await conn.rollback();
      console.error('Error creating labour discipline template:', err);
      res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  }

  // PUT /api/v1/labour-discipline-templates/:id
  async update(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const id = Number(req.params.id);
      const {
        template_code, template_name, template_mode, project_type_id,
        country_id, currency_id, tax_id, discount_type, discount_value,
        description, payment_terms, terms_conditions, validity_days,
        format_template_id, version, status, items
      } = req.body;

      if (!template_name || !template_name.trim()) {
        return res.status(400).json({ success: false, message: 'Template name is required' });
      }

      if (template_code) {
        const [existing] = await conn.query<RowDataPacket[]>(
          `SELECT id FROM labour_discipline_templates WHERE LOWER(TRIM(template_code)) = LOWER(?) AND id != ?`,
          [template_code.trim(), id]
        );
        if (existing.length > 0) {
          await conn.rollback();
          return res.status(400).json({ success: false, message: `Template code '${template_code}' already exists` });
        }
      }

      await conn.query(
        `UPDATE labour_discipline_templates 
         SET template_code = COALESCE(?, template_code),
             template_name = ?,
             template_mode = COALESCE(?, template_mode),
             project_type_id = ?,
             country_id = ?,
             currency_id = ?,
             tax_id = ?,
             discount_type = COALESCE(?, discount_type),
             discount_value = COALESCE(?, discount_value),
             description = ?,
             payment_terms = ?,
             terms_conditions = ?,
             validity_days = COALESCE(?, validity_days),
             format_template_id = ?,
             version = COALESCE(?, version),
             status = COALESCE(?, status)
         WHERE id = ?`,
        [
          template_code ? template_code.trim().toUpperCase() : null,
          template_name.trim(),
          template_mode || null,
          project_type_id || null,
          country_id || null,
          currency_id || null,
          tax_id || null,
          discount_type || null,
          discount_value !== undefined ? Number(discount_value) : null,
          description || null,
          payment_terms || null,
          terms_conditions || null,
          validity_days !== undefined ? Number(validity_days) : null,
          format_template_id || null,
          version !== undefined ? Number(version) : null,
          status,
          id
        ]
      );

      // Re-synchronize line items
      if (Array.isArray(items)) {
        await conn.query(`DELETE FROM labour_discipline_template_items WHERE template_id = ?`, [id]);

        for (let i = 0; i < items.length; i++) {
          const it = items[i];
          const itemCategory = it.item_category === 'contractor' || it.labour_type === 'contractor' ? 'contractor' : 'labour';
          const disciplineName = (it.discipline_name || 'General Labour').trim();
          const labourRole = (it.labour_role || it.labour_name || (itemCategory === 'contractor' ? 'Contractor Package' : 'Skilled Labour')).trim();
          const labourType = it.labour_type || (itemCategory === 'contractor' ? 'contractor' : 'direct_labour');
          const contractType = it.contract_type || 'quantity_rate';
          const crewSize = Number(it.crew_size) || 1;
          const defaultHours = Number(it.default_hours || it.hours) || (itemCategory === 'contractor' ? 1.00 : 8.00);
          const estDays = it.estimated_days !== undefined && it.estimated_days !== null ? Number(it.estimated_days) : null;
          const estHours = it.estimated_hours !== undefined && it.estimated_hours !== null ? Number(it.estimated_hours) : null;
          const unit = it.unit || (itemCategory === 'contractor' ? 'Sq.Ft.' : 'Days');
          const defaultRate = Number(it.default_rate || it.rate) || 0.00;
          const defaultAmount = contractType === 'fixed'
            ? (Number(it.default_amount || it.amount) || defaultRate)
            : (Number(it.default_amount || it.amount) || (defaultHours * defaultRate));

          await conn.query(
            `INSERT INTO labour_discipline_template_items (
               template_id, item_category, discipline_id, discipline_name, labour_id, labour_role,
               labour_type, contract_type, scope_of_work, milestone_terms,
               crew_size, default_hours, estimated_days, estimated_hours, unit, default_rate, default_amount, sort_order
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              id,
              itemCategory,
              it.discipline_id || null,
              disciplineName,
              it.labour_id || null,
              labourRole,
              labourType,
              contractType,
              it.scope_of_work || null,
              it.milestone_terms || null,
              crewSize,
              defaultHours,
              estDays,
              estHours,
              unit,
              defaultRate,
              defaultAmount,
              it.sort_order !== undefined ? it.sort_order : i + 1,
            ]
          );
        }
      }

      await conn.commit();
      res.json({ success: true, message: 'Labour discipline template updated successfully' });
    } catch (err: any) {
      await conn.rollback();
      console.error('Error updating labour discipline template:', err);
      res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  }

  // DELETE /api/v1/labour-discipline-templates/:id
  async delete(req: Request, res: Response) {
    try {
      const id = Number(req.params.id);
      await dbPool.query(`DELETE FROM labour_discipline_templates WHERE id = ?`, [id]);
      res.json({ success: true, message: 'Labour discipline template deleted successfully' });
    } catch (err: any) {
      console.error('Error deleting labour discipline template:', err);
      res.status(500).json({ success: false, message: err.message });
    }
  }

  // POST /api/v1/labour-discipline-templates/:id/duplicate
  async duplicate(req: Request, res: Response) {
    const conn = await dbPool.getConnection();
    try {
      await conn.beginTransaction();

      const id = Number(req.params.id);
      const [tplRows] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM labour_discipline_templates WHERE id = ?`,
        [id]
      );

      if (tplRows.length === 0) {
        return res.status(404).json({ success: false, message: 'Source template not found' });
      }

      const source = tplRows[0];
      const newCode = `${source.template_code}-COPY-${Date.now().toString().slice(-4)}`;
      const newName = `${source.template_name} (Copy)`;
      const userId = (req as any).user?.user_id || (req as any).user?.userId || null;

      const [resHeader] = await conn.query<ResultSetHeader>(
        `INSERT INTO labour_discipline_templates (
           template_code, template_name, project_type_id, template_mode, country_id, currency_id, tax_id,
           discount_type, discount_value, payment_terms, terms_conditions, validity_days, format_template_id,
           description, status, created_by
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        [
          newCode, newName, source.project_type_id,
          source.template_mode || 'standard',
          source.country_id || null,
          source.currency_id || null,
          source.tax_id || null,
          source.discount_type || 'none',
          source.discount_value || 0,
          source.payment_terms || null,
          source.terms_conditions || null,
          source.validity_days || 30,
          source.format_template_id || null,
          source.description, userId,
        ]
      );

      const newTemplateId = resHeader.insertId;

      const [sourceItems] = await conn.query<RowDataPacket[]>(
        `SELECT * FROM labour_discipline_template_items WHERE template_id = ? ORDER BY sort_order ASC, id ASC`,
        [id]
      );

      for (let i = 0; i < sourceItems.length; i++) {
        const it = sourceItems[i];
        await conn.query(
          `INSERT INTO labour_discipline_template_items (
             template_id, discipline_id, discipline_name, labour_id, labour_role,
             labour_type, item_category, contract_type, scope_of_work, milestone_terms,
             estimated_days, estimated_hours, labour_category_id, labour_skill_id, pricing_method,
             crew_size, default_hours, unit, default_rate, default_amount, sort_order
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            newTemplateId,
            it.discipline_id,
            it.discipline_name,
            it.labour_id,
            it.labour_role,
            it.labour_type,
            it.item_category || 'direct_labour',
            it.contract_type || 'rate_based',
            it.scope_of_work || null,
            it.milestone_terms || null,
            it.estimated_days || 0,
            it.estimated_hours || 0,
            it.labour_category_id || null,
            it.labour_skill_id || null,
            it.pricing_method || 'hourly',
            it.crew_size,
            it.default_hours,
            it.unit,
            it.default_rate,
            it.default_amount,
            it.sort_order,
          ]
        );
      }

      await conn.commit();
      res.status(201).json({
        success: true,
        message: 'Template duplicated successfully',
        data: { id: newTemplateId, template_code: newCode, template_name: newName },
      });
    } catch (err: any) {
      await conn.rollback();
      console.error('Error duplicating labour discipline template:', err);
      res.status(500).json({ success: false, message: err.message });
    } finally {
      conn.release();
    }
  }
}

