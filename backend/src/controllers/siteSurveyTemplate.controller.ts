import { Request, Response } from 'express';
import { SiteSurveyTemplateRepository } from '../repositories/siteSurveyTemplate.repository';

export class SiteSurveyTemplateController {
  static async getAll(req: Request, res: Response) {
    try {
      const is_active = req.query.is_active !== undefined ? (req.query.is_active === 'true' || req.query.is_active === '1') : undefined;
      const design_style = req.query.design_style ? String(req.query.design_style) : undefined;
      const country_id = req.query.country_id ? Number(req.query.country_id) : undefined;
      const rows = await SiteSurveyTemplateRepository.getAll({ is_active, design_style, country_id });
      res.json({ success: true, data: rows });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Failed to fetch site survey templates' });
    }
  }

  static async getById(req: Request, res: Response) {
    try {
      const row = await SiteSurveyTemplateRepository.getById(Number(req.params.id));
      if (!row) return res.status(404).json({ success: false, message: 'Site survey template not found' });
      res.json({ success: true, data: row });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }

  static async create(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.user_id || (req as any).user?.id;
      if (!req.body.template_name || !String(req.body.template_name).trim()) {
        return res.status(400).json({ success: false, message: 'Template name is required' });
      }
      const id = await SiteSurveyTemplateRepository.create(req.body, userId);
      const created = await SiteSurveyTemplateRepository.getById(id);
      res.status(201).json({ success: true, message: 'Site survey template created', data: created });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async update(req: Request, res: Response) {
    try {
      const userId = (req as any).user?.user_id || (req as any).user?.id;
      const id = Number(req.params.id);
      await SiteSurveyTemplateRepository.update(id, req.body, userId);
      const updated = await SiteSurveyTemplateRepository.getById(id);
      res.json({ success: true, message: 'Site survey template updated', data: updated });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message });
    }
  }

  static async delete(req: Request, res: Response) {
    try {
      await SiteSurveyTemplateRepository.delete(Number(req.params.id));
      res.json({ success: true, message: 'Site survey template deleted or deactivated' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message });
    }
  }
}

