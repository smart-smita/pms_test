import { Request, Response } from 'express';
import { dbPool } from '../config/db';
import { RowDataPacket, ResultSetHeader } from 'mysql2';

const safeParse = (val: any) => {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return val;
  }
};

const safeStringify = (val: any) => {
  if (val === undefined || val === null) return null;
  if (typeof val === 'string') return val;
  return JSON.stringify(val);
};

export class QuotationFormatTemplateController {
  private getModuleContext(req: Request): 'discipline' | 'labour' | 'materials' | 'invalid' {
    const raw = String(
      req.body?.module_context || req.query.module_context || req.headers['x-module-context'] || 'discipline'
    ).toLowerCase().trim();
    if (!raw || raw === 'discipline') return 'discipline';
    if (raw === 'labour') return 'labour';
    if (raw === 'materials') return 'materials';
    return 'invalid';
  }

  private validateModuleContext(req: Request, res: Response): 'discipline' | 'labour' | 'materials' | null {
    const moduleCtx = this.getModuleContext(req);
    if (moduleCtx === 'invalid') {
      res.status(403).json({
        success: false,
        message: 'Access denied: Invalid quotation format template module context.'
      });
      return null;
    }
    return moduleCtx;
  }

  private validateTemplatePayload(body: any): string | null {
    if (body.template_name !== undefined) {
      const name = String(body.template_name || '').trim();
      if (!name) return 'Template name is required';
      if (name.length > 200) return 'Template name must be 200 characters or fewer';
    }

    const slabs = safeParse(body.payment_cycle_config);
    if (Array.isArray(slabs) && slabs.length > 0) {
      let totalPct = 0;
      for (const s of slabs) {
        const pct = Number(s?.percentage ?? 0);
        if (Number.isNaN(pct) || pct < 0 || pct > 100) {
          return 'Payment slab percentage must be between 0 and 100';
        }
        totalPct += pct;
      }
      if (totalPct > 100.01) {
        return `Total payment slab percentage (${totalPct.toFixed(2)}%) cannot exceed 100%`;
      }
    }

    const ps = safeParse(body.page_settings);
    const items = Array.isArray(ps?.materialItems)
      ? ps.materialItems
      : Array.isArray(ps?.labourItems)
        ? ps.labourItems
        : Array.isArray(ps?.disciplineItems)
          ? ps.disciplineItems
          : [];
    for (const it of items) {
      const qty = Number(it?.quantity ?? 0);
      const rate = Number(it?.rate ?? 0);
      if (Number.isNaN(qty) || qty < 0) return 'Item quantity/hours cannot be negative';
      if (Number.isNaN(rate) || rate < 0) return 'Item rate cannot be negative';
    }
    return null;
  }

  getAll = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const projectTypeId = req.query.project_type_id ? Number(req.query.project_type_id) : undefined;
      let sql = `
        SELECT qft.*, pt.type_name AS project_type_name,
               (SELECT COUNT(*) FROM customer_quotation_formats cqf WHERE cqf.format_template_id = qft.id) AS assigned_customers_count
        FROM quotation_format_templates qft
        LEFT JOIN project_types pt ON qft.project_type_id = pt.type_id
        WHERE qft.is_active = 1 AND qft.module_context = ?
      `;
      const params: any[] = [moduleCtx];
      if (projectTypeId) {
        sql += ` AND (qft.project_type_id = ? OR qft.project_type_id IS NULL)`;
        params.push(projectTypeId);
      }
      sql += ` ORDER BY qft.id DESC`;

      const [rows] = await dbPool.query<RowDataPacket[]>(sql, params);
      const data = rows.map((r: any) => ({
        ...r,
        sections_config: safeParse(r.sections_config),
        page_settings: safeParse(r.page_settings),
        payment_cycle_config: safeParse(r.payment_cycle_config),
        default_terms: safeParse(r.default_terms),
      }));
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  getById = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid template ID' });
      }
      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT qft.*, pt.type_name AS project_type_name
         FROM quotation_format_templates qft
         LEFT JOIN project_types pt ON qft.project_type_id = pt.type_id
         WHERE qft.id = ?`,
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Quotation format template not found' });
      }
      const item: any = rows[0];
      if (req.query.module_context && item.module_context && item.module_context !== moduleCtx) {
        return res.status(403).json({ success: false, message: `Template belongs to ${item.module_context} module` });
      }
      item.sections_config = safeParse(item.sections_config);
      item.page_settings = safeParse(item.page_settings);
      item.payment_cycle_config = safeParse(item.payment_cycle_config);
      item.default_terms = safeParse(item.default_terms);

      res.json({ success: true, data: item });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  getByCustomer = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const customerId = Number(req.params.customerId);
      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT qft.*, cqf.is_default, pt.type_name AS project_type_name
         FROM customer_quotation_formats cqf
         JOIN quotation_format_templates qft ON cqf.format_template_id = qft.id
         LEFT JOIN project_types pt ON qft.project_type_id = pt.type_id
         WHERE cqf.customer_id = ? AND qft.is_active = 1 AND qft.module_context = ?
         ORDER BY cqf.is_default DESC, qft.template_name ASC`,
        [customerId, moduleCtx]
      );

      if (rows.length === 0) {
        // Return default system template if customer has no specific mapping
        const [defaultRows] = await dbPool.query<RowDataPacket[]>(
          `SELECT qft.*, pt.type_name AS project_type_name
           FROM quotation_format_templates qft
           LEFT JOIN project_types pt ON qft.project_type_id = pt.type_id
           WHERE qft.is_active = 1 AND qft.module_context = ?
           ORDER BY qft.id ASC LIMIT 1`,
          [moduleCtx]
        );
        const data = defaultRows.map((r: any) => ({
          ...r,
          sections_config: safeParse(r.sections_config),
          page_settings: safeParse(r.page_settings),
          payment_cycle_config: safeParse(r.payment_cycle_config),
          default_terms: safeParse(r.default_terms),
        }));
        return res.json({ success: true, data });
      }

      const data = rows.map((r: any) => ({
        ...r,
        sections_config: safeParse(r.sections_config),
        page_settings: safeParse(r.page_settings),
        payment_cycle_config: safeParse(r.payment_cycle_config),
        default_terms: safeParse(r.default_terms),
      }));
      res.json({ success: true, data });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  create = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const {
        template_name,
        project_type_id,
        description,
        layout_type,
        costing_mode,
        print_layout_type,
        show_header,
        show_footer,
        reserve_header_space,
        reserve_footer_space,
        header_space_mm,
        footer_space_mm,
        left_margin_mm,
        right_margin_mm,
        show_company_profile,
        show_customer_details,
        show_project_details,
        show_discipline_summary,
        show_itemized_breakdown,
        show_terms_conditions,
        show_payment_slabs,
        show_signatures,
        header_text,
        footer_text,
        sections_config,
        page_settings,
        payment_cycle_config,
        default_terms,
      } = req.body;

      if (!template_name || !String(template_name).trim()) {
        return res.status(400).json({ success: false, message: 'Template name is required' });
      }
      const validationErr = this.validateTemplatePayload(req.body);
      if (validationErr) {
        return res.status(400).json({ success: false, message: validationErr });
      }

      const pLayout = print_layout_type === 'without_header_footer' ? 'without_header_footer' : 'with_header_footer';
      const isPreprinted = pLayout === 'without_header_footer';

      const sHeader = show_header !== undefined ? (show_header ? 1 : 0) : (isPreprinted ? 0 : 1);
      const sFooter = show_footer !== undefined ? (show_footer ? 1 : 0) : (isPreprinted ? 0 : 1);
      const rHeaderSpace = reserve_header_space !== undefined ? (reserve_header_space ? 1 : 0) : (isPreprinted ? 1 : 0);
      const rFooterSpace = reserve_footer_space !== undefined ? (reserve_footer_space ? 1 : 0) : (isPreprinted ? 1 : 0);

      const hSpace = Math.max(0, Number(header_space_mm ?? 45.00));
      const fSpace = Math.max(0, Number(footer_space_mm ?? 30.00));
      const lMargin = Math.max(0, Number(left_margin_mm ?? 15.00));
      const rMargin = Math.max(0, Number(right_margin_mm ?? 15.00));

      if (hSpace + fSpace > 230) {
        return res.status(400).json({
          success: false,
          message: 'Combined header and footer spacing exceeds allowable A4 dimensions (maximum 230mm total).'
        });
      }
      if (lMargin + rMargin > 150) {
        return res.status(400).json({
          success: false,
          message: 'Combined left and right margins exceed allowable A4 dimensions (maximum 150mm total).'
        });
      }

      const companyProfile = show_company_profile !== undefined ? show_company_profile : (req.body.show_company_header ?? (isPreprinted ? 0 : 1));
      const projectDetails = show_project_details !== undefined ? show_project_details : req.body.show_project_summary;
      const termsCond = show_terms_conditions !== undefined ? show_terms_conditions : req.body.show_terms_and_conditions;
      const signatures = show_signatures !== undefined ? show_signatures : req.body.show_signature_block;
      const footer = footer_text !== undefined ? footer_text : req.body.footer_note;

      const resolvedCostingMode = costing_mode || (moduleCtx === 'labour' ? 'labour_only' : moduleCtx === 'materials' ? 'materials_only' : 'turnkey');

      const [resHeader] = await dbPool.query<ResultSetHeader>(
        `INSERT INTO quotation_format_templates (
          template_name, project_type_id, description, layout_type, module_context, costing_mode,
          print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
          header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
          sections_config, page_settings, payment_cycle_config, default_terms,
          show_company_profile, show_customer_details, show_project_details,
          show_discipline_summary, show_itemized_breakdown, show_terms_conditions,
          show_payment_slabs, show_signatures, header_text, footer_text
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          String(template_name).trim(),
          project_type_id ? Number(project_type_id) : null,
          description || null,
          layout_type || 'standard',
          moduleCtx,
          resolvedCostingMode,
          pLayout,
          sHeader,
          sFooter,
          rHeaderSpace,
          rFooterSpace,
          hSpace,
          fSpace,
          lMargin,
          rMargin,
          safeStringify(sections_config),
          safeStringify(page_settings),
          safeStringify(payment_cycle_config),
          safeStringify(default_terms),
          companyProfile !== false && companyProfile !== 0 ? 1 : 0,
          show_customer_details !== false && show_customer_details !== 0 ? 1 : 0,
          projectDetails !== false && projectDetails !== 0 ? 1 : 0,
          show_discipline_summary !== false && show_discipline_summary !== 0 ? 1 : 0,
          show_itemized_breakdown !== false && show_itemized_breakdown !== 0 ? 1 : 0,
          termsCond !== false && termsCond !== 0 ? 1 : 0,
          show_payment_slabs !== false && show_payment_slabs !== 0 ? 1 : 0,
          signatures !== false && signatures !== 0 ? 1 : 0,
          header_text || null,
          footer || null,
        ]
      );

      res.status(201).json({ success: true, data: { id: resHeader.insertId, ...req.body } });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  update = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const id = Number(req.params.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ success: false, message: 'Invalid template ID' });
      }
      const validationErr = this.validateTemplatePayload(req.body);
      if (validationErr) {
        return res.status(400).json({ success: false, message: validationErr });
      }
      const fields: string[] = [];
      const params: any[] = [];

      const body = req.body;
      if (body.template_name !== undefined) { fields.push('template_name = ?'); params.push(String(body.template_name).trim()); }
      if (body.module_context !== undefined && (body.module_context === 'discipline' || body.module_context === 'labour' || body.module_context === 'materials')) {
        fields.push('module_context = ?');
        params.push(body.module_context);
      }
      if (body.costing_mode !== undefined) { fields.push('costing_mode = ?'); params.push(body.costing_mode); }
      if (body.project_type_id !== undefined) { fields.push('project_type_id = ?'); params.push(body.project_type_id ? Number(body.project_type_id) : null); }
      if (body.description !== undefined) { fields.push('description = ?'); params.push(body.description || null); }
      if (body.layout_type !== undefined) { fields.push('layout_type = ?'); params.push(body.layout_type); }

      if (body.print_layout_type !== undefined) {
        const pLayout = body.print_layout_type === 'without_header_footer' ? 'without_header_footer' : 'with_header_footer';
        fields.push('print_layout_type = ?');
        params.push(pLayout);
      }
      if (body.show_header !== undefined) { fields.push('show_header = ?'); params.push(body.show_header ? 1 : 0); }
      if (body.show_footer !== undefined) { fields.push('show_footer = ?'); params.push(body.show_footer ? 1 : 0); }
      if (body.reserve_header_space !== undefined) { fields.push('reserve_header_space = ?'); params.push(body.reserve_header_space ? 1 : 0); }
      if (body.reserve_footer_space !== undefined) { fields.push('reserve_footer_space = ?'); params.push(body.reserve_footer_space ? 1 : 0); }

      if (body.header_space_mm !== undefined) {
        const val = Math.max(0, Number(body.header_space_mm));
        fields.push('header_space_mm = ?');
        params.push(val);
      }
      if (body.footer_space_mm !== undefined) {
        const val = Math.max(0, Number(body.footer_space_mm));
        fields.push('footer_space_mm = ?');
        params.push(val);
      }
      if (body.left_margin_mm !== undefined) {
        const val = Math.max(0, Number(body.left_margin_mm));
        fields.push('left_margin_mm = ?');
        params.push(val);
      }
      if (body.right_margin_mm !== undefined) {
        const val = Math.max(0, Number(body.right_margin_mm));
        fields.push('right_margin_mm = ?');
        params.push(val);
      }

      if (body.sections_config !== undefined) { fields.push('sections_config = ?'); params.push(safeStringify(body.sections_config)); }
      if (body.page_settings !== undefined) { fields.push('page_settings = ?'); params.push(safeStringify(body.page_settings)); }
      if (body.payment_cycle_config !== undefined) { fields.push('payment_cycle_config = ?'); params.push(safeStringify(body.payment_cycle_config)); }
      if (body.default_terms !== undefined) { fields.push('default_terms = ?'); params.push(safeStringify(body.default_terms)); }

      const companyProfile = body.show_company_profile !== undefined ? body.show_company_profile : body.show_company_header;
      if (companyProfile !== undefined) { fields.push('show_company_profile = ?'); params.push(companyProfile ? 1 : 0); }

      if (body.show_customer_details !== undefined) { fields.push('show_customer_details = ?'); params.push(body.show_customer_details ? 1 : 0); }

      const projectDetails = body.show_project_details !== undefined ? body.show_project_details : body.show_project_summary;
      if (projectDetails !== undefined) { fields.push('show_project_details = ?'); params.push(projectDetails ? 1 : 0); }

      if (body.show_discipline_summary !== undefined) { fields.push('show_discipline_summary = ?'); params.push(body.show_discipline_summary ? 1 : 0); }
      if (body.show_itemized_breakdown !== undefined) { fields.push('show_itemized_breakdown = ?'); params.push(body.show_itemized_breakdown ? 1 : 0); }

      const termsCond = body.show_terms_conditions !== undefined ? body.show_terms_conditions : body.show_terms_and_conditions;
      if (termsCond !== undefined) { fields.push('show_terms_conditions = ?'); params.push(termsCond ? 1 : 0); }

      if (body.show_payment_slabs !== undefined) { fields.push('show_payment_slabs = ?'); params.push(body.show_payment_slabs ? 1 : 0); }

      const signatures = body.show_signatures !== undefined ? body.show_signatures : body.show_signature_block;
      if (signatures !== undefined) { fields.push('show_signatures = ?'); params.push(signatures ? 1 : 0); }

      if (body.header_text !== undefined) { fields.push('header_text = ?'); params.push(body.header_text || null); }

      const footer = body.footer_text !== undefined ? body.footer_text : body.footer_note;
      if (footer !== undefined) { fields.push('footer_text = ?'); params.push(footer || null); }

      if (body.is_active !== undefined) { fields.push('is_active = ?'); params.push(body.is_active ? 1 : 0); }

      if (fields.length === 0) {
        return res.json({ success: true, message: 'Nothing to update' });
      }
      fields.push('template_version = COALESCE(template_version, 1) + 1');

      params.push(id);
      await dbPool.query(`UPDATE quotation_format_templates SET ${fields.join(', ')} WHERE id = ?`, params);
      res.json({ success: true, message: 'Quotation format template updated successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  duplicate = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const id = Number(req.params.id);
      const [rows] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM quotation_format_templates WHERE id = ?`,
        [id]
      );
      if (rows.length === 0) {
        return res.status(404).json({ success: false, message: 'Template not found to duplicate' });
      }
      const orig = rows[0];
      const newName = `${orig.template_name} (Copy - ${new Date().toLocaleDateString()})`;

      const [resHeader] = await dbPool.query<ResultSetHeader>(
        `INSERT INTO quotation_format_templates (
          template_name, project_type_id, description, layout_type, module_context, costing_mode,
          print_layout_type, show_header, show_footer, reserve_header_space, reserve_footer_space,
          header_space_mm, footer_space_mm, left_margin_mm, right_margin_mm,
          sections_config, page_settings, payment_cycle_config, default_terms,
          show_company_profile, show_customer_details, show_project_details,
          show_discipline_summary, show_itemized_breakdown, show_terms_conditions,
          show_payment_slabs, show_signatures, header_text, footer_text, is_active
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
        [
          newName,
          orig.project_type_id,
          orig.description,
          orig.layout_type,
          orig.module_context || moduleCtx,
          orig.costing_mode || (moduleCtx === 'labour' ? 'labour_only' : 'turnkey'),
          orig.print_layout_type || 'with_header_footer',
          orig.show_header !== undefined ? orig.show_header : 1,
          orig.show_footer !== undefined ? orig.show_footer : 1,
          orig.reserve_header_space !== undefined ? orig.reserve_header_space : 0,
          orig.reserve_footer_space !== undefined ? orig.reserve_footer_space : 0,
          orig.header_space_mm || 45.00,
          orig.footer_space_mm || 30.00,
          orig.left_margin_mm || 15.00,
          orig.right_margin_mm || 15.00,
          orig.sections_config,
          orig.page_settings,
          orig.payment_cycle_config,
          orig.default_terms,
          orig.show_company_profile,
          orig.show_customer_details,
          orig.show_project_details,
          orig.show_discipline_summary,
          orig.show_itemized_breakdown,
          orig.show_terms_conditions,
          orig.show_payment_slabs,
          orig.show_signatures,
          orig.header_text,
          orig.footer_text,
        ]
      );

      res.status(201).json({
        success: true,
        message: 'Quotation template duplicated successfully',
        data: { id: resHeader.insertId, template_name: newName }
      });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  delete = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const id = Number(req.params.id);
      // Soft deactivate
      await dbPool.query(`UPDATE quotation_format_templates SET is_active = 0 WHERE id = ?`, [id]);
      res.json({ success: true, message: 'Quotation format template deactivated successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  assignCustomer = async (req: Request, res: Response) => {
    try {
      const moduleCtx = this.validateModuleContext(req, res);
      if (!moduleCtx) return;
      const { customer_id, format_template_id, is_default } = req.body;
      if (!customer_id || !format_template_id) {
        return res.status(400).json({ success: false, message: 'Customer ID and Format Template ID are required' });
      }

      await dbPool.query(
        `INSERT INTO customer_quotation_formats (customer_id, format_template_id, is_default)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE is_default = VALUES(is_default)`,
        [customer_id, format_template_id, is_default ? 1 : 0]
      );

      res.json({ success: true, message: 'Customer mapped to quotation format template successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}
