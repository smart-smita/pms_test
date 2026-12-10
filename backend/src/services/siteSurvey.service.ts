import { SiteSurveyRepository, CreateSiteSurveyDTO, SiteSurveyPhotoDTO } from '../repositories/siteSurvey.repository';
import fs from 'fs';
import path from 'path';

export class SiteSurveyService {
  static async getAll(filters: { project_id?: number; customer_id?: number; discipline_id?: number; status?: string } = {}) {
    return SiteSurveyRepository.getAll(filters);
  }

  static async getById(id: number) {
    const survey = await SiteSurveyRepository.getById(id);
    if (!survey) throw new Error(`Site Survey with ID ${id} not found`);
    return survey;
  }

  static async create(data: CreateSiteSurveyDTO & { report_base64?: string; report_file_name?: string }, photos: SiteSurveyPhotoDTO[] = [], userId?: number, ipAddress?: string) {
    if (!data.project_id) throw new Error('Project ID is required');
    if (!data.survey_date) throw new Error('Survey date is required');
    if (!data.conducted_by) throw new Error('Inspector / Employee name is required');

    const { dbPool } = await import('../config/db');
    const modType = String((data as any).module_type || '').toLowerCase();
    const matItems = Array.isArray((data as any).material_items) ? (data as any).material_items : [];

    // Mandatory Site Survey Template enforcement for Materials (and when template_id is supplied)
    if (modType === 'materials' || matItems.length > 0 || (data as any).template_id) {
      const requestedTplId = (data as any).template_id ? Number((data as any).template_id) : null;
      let tplRows: any[] = [];
      if (requestedTplId) {
        const [rows]: any = await dbPool.query(
          `SELECT * FROM site_survey_templates WHERE template_id = ? AND is_active = 1 LIMIT 1`,
          [requestedTplId]
        );
        tplRows = rows;
      } else {
        const [rows]: any = await dbPool.query(
          `SELECT * FROM site_survey_templates
           WHERE is_active = 1 AND (module_type = 'materials' OR module_type = 'all' OR module_type IS NULL)
           ORDER BY (module_type = 'materials') DESC, is_default DESC, template_id ASC LIMIT 1`
        );
        tplRows = rows;
      }
      if (modType === 'materials' && tplRows.length === 0) {
        const err: any = new Error('No active Site Survey Template found for Materials. Please configure and activate a Site Survey Template first.');
        err.statusCode = 400;
        throw err;
      }
      if (tplRows.length > 0) {
        (data as any).template_id = tplRows[0].template_id;
        (data as any).template_version = tplRows[0].template_version || 1;
        (data as any).template_snapshot = JSON.stringify(tplRows[0]);
      }
    }

    // Handle Option 2 (Attached Report PDF) if passed
    if (data.report_base64) {
      const uploadsDir = path.join(process.cwd(), 'uploads', 'surveys');
      if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
      }

      const matches = data.report_base64.match(/^data:(.+);base64,(.+)$/);
      let buffer: Buffer;
      if (matches) buffer = Buffer.from(matches[2], 'base64');
      else buffer = Buffer.from(data.report_base64, 'base64');

      const ext = data.report_file_name ? path.extname(data.report_file_name) : '.pdf';
      const uniqueName = `survey_report_${data.project_id}_${Date.now()}${ext}`;
      const targetPath = path.join(uploadsDir, uniqueName);
      fs.writeFileSync(targetPath, buffer);
      data.attached_report_path = `/uploads/surveys/${uniqueName}`;
      data.entry_type = 'report_attachment';
    }

    const created = await SiteSurveyRepository.create(data, photos, userId, ipAddress);
    const surveyId = (created as any)?.survey_id || created;
    if (surveyId && matItems.length > 0) {
      for (const it of matItems) {
        const planned = Number(it.planned_qty || 0);
        const prevUsed = Number(it.prev_used_qty || 0);
        const used = Number(it.used_qty || 0);
        const remaining = Math.max(0, planned - prevUsed - used);
        const rate = Number(it.rate || 0);
        await dbPool.query(
          `INSERT INTO site_survey_material_items
           (survey_id, quotation_id, material_id, material_name, unit, planned_qty, prev_used_qty, used_qty, remaining_qty, rate, amount, remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            surveyId,
            it.quotation_id || (data as any).quotation_id || null,
            it.material_id || null,
            it.material_name || 'Material Item',
            it.unit || 'NOS',
            planned,
            prevUsed,
            used,
            remaining,
            rate,
            used * rate,
            it.remarks || null,
          ]
        );
      }
    }
    return created;
  }

  static async update(id: number, data: Partial<CreateSiteSurveyDTO>, photos?: SiteSurveyPhotoDTO[], userId?: number, ipAddress?: string) {
    const existing = await SiteSurveyRepository.getById(id);
    if (!existing) throw new Error(`Site Survey with ID ${id} not found`);

    return SiteSurveyRepository.update(id, data, photos, userId, ipAddress);
  }

  static async delete(id: number, userId?: number, ipAddress?: string) {
    const existing = await SiteSurveyRepository.getById(id);
    if (!existing) throw new Error(`Site Survey with ID ${id} not found`);

    return SiteSurveyRepository.delete(id, userId, ipAddress);
  }
}
