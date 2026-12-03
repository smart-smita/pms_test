import { Request, Response, NextFunction } from 'express';
import { SiteSurveyService } from '../services/siteSurvey.service';

export class SiteSurveyController {
  static async getAll(req: Request, res: Response, next: NextFunction) {
    try {
      const filters = {
        project_id: req.query.project_id ? Number(req.query.project_id) : undefined,
        customer_id: req.query.customer_id ? Number(req.query.customer_id) : undefined,
        discipline_id: req.query.discipline_id ? Number(req.query.discipline_id) : undefined,
        status: req.query.status ? String(req.query.status) : undefined,
      };

      const surveys = await SiteSurveyService.getAll(filters);
      res.json({ success: true, data: surveys });
    } catch (err) {
      next(err);
    }
  }

  static async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const survey = await SiteSurveyService.getById(id);
      res.json({ success: true, data: survey });
    } catch (err) {
      next(err);
    }
  }

  static async create(req: Request, res: Response, next: NextFunction) {
    try {
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { photos, ...surveyData } = req.body;

      if (!surveyData.conducted_by && userId) {
        surveyData.conducted_by = userId;
      }

      const survey = await SiteSurveyService.create(surveyData, photos || [], userId, ipAddress);
      res.status(201).json({ success: true, message: 'Site survey recorded successfully', data: survey });
    } catch (err) {
      next(err);
    }
  }

  static async update(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { photos, ...surveyData } = req.body;

      const survey = await SiteSurveyService.update(id, surveyData, photos, userId, ipAddress);
      res.json({ success: true, message: 'Site survey updated successfully', data: survey });
    } catch (err) {
      next(err);
    }
  }

  static async delete(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;

      await SiteSurveyService.delete(id, userId, ipAddress);
      res.json({ success: true, message: 'Site survey deleted successfully' });
    } catch (err) {
      next(err);
    }
  }

  static async getLivePreview(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const survey = await SiteSurveyService.getById(id);
      if (!survey) {
        return res.status(404).json({ success: false, message: 'Site Survey not found' });
      }
      const { SiteSurveyTemplateRepository } = await import('../repositories/siteSurveyTemplate.repository');
      const templateId = req.query.template_id ? Number(req.query.template_id) : (survey as any).template_id;
      let template = templateId ? await SiteSurveyTemplateRepository.getById(templateId) : null;
      if (!template) {
        template = await SiteSurveyTemplateRepository.getDefault();
      }
      const { SettingService } = await import('../services/setting.service');
      const companyProfile = await new SettingService().getCompanyProfile().catch(() => ({}));
      res.json({
        success: true,
        data: {
          survey,
          template,
          company: companyProfile || null,
        },
      });
    } catch (err) {
      next(err);
    }
  }

  static async downloadPDF(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const survey = await SiteSurveyService.getById(id);
      if (!survey) {
        return res.status(404).json({ success: false, message: 'Site Survey not found' });
      }
      const { SiteSurveyTemplateRepository } = await import('../repositories/siteSurveyTemplate.repository');
      const templateId = req.query.template_id ? Number(req.query.template_id) : (survey as any).template_id;
      let template = templateId ? await SiteSurveyTemplateRepository.getById(templateId) : null;
      if (!template && !(survey as any).template_snapshot) {
        template = await SiteSurveyTemplateRepository.getDefault();
      }
      if (template) {
        (survey as any).template_snapshot = template;
      }
      const { SettingService } = await import('../services/setting.service');
      (survey as any).company_profile = await new SettingService().getCompanyProfile().catch(() => ({}));
      const { generatePhotographicReportPDF, generateInvoiceWithSurveyPDF } = await import('../utils/pdfGenerator');
      const { dbPool } = await import('../config/db');
      const [invLinkRows]: any = await dbPool.query(
        `SELECT COALESCE(
           (SELECT invoice_id FROM discipline_demands WHERE survey_id = ? AND invoice_id IS NOT NULL AND is_deleted = 0 ORDER BY demand_id DESC LIMIT 1),
           (SELECT invoice_id FROM invoices WHERE survey_id = ? AND status != 'cancelled' ORDER BY invoice_id DESC LIMIT 1)
         ) AS invoice_id`,
        [id, id]
      );
      const linkedInvoiceId = invLinkRows?.[0]?.invoice_id;
      if (linkedInvoiceId) {
        const { InvoiceService } = await import('../services/invoice.service');
        const invoice = await new InvoiceService().getInvoiceById(Number(linkedInvoiceId));
        if (invoice) {
          return generateInvoiceWithSurveyPDF(invoice, survey, res);
        }
      }
      generatePhotographicReportPDF(survey, res);
    } catch (err) {
      next(err);
    }
  }

  static async sendEmail(req: Request, res: Response, next: NextFunction) {
    try {
      const id = Number(req.params.id);
      const userId = (req as any).user?.employee_id;
      const ipAddress = req.ip;
      const { EmailService } = await import('../services/email.service');
      const result = await EmailService.sendSurveyReportEmail(id, req.body, userId, ipAddress);
      res.json({ success: true, message: 'Photographic report emailed successfully', data: result });
    } catch (err) {
      next(err);
    }
  }
}
