import { Request, Response } from 'express';
import { InvoiceTemplateService } from '../services/invoiceTemplate.service';

export class InvoiceTemplateController {
  private service = new InvoiceTemplateService();

  getAll = async (req: Request, res: Response): Promise<void> => {
    try {
      const country_id = req.query.country_id ? Number(req.query.country_id) : undefined;
      const module_type = req.query.module_type ? String(req.query.module_type) : undefined;
      const document_type = req.query.document_type ? String(req.query.document_type) : undefined;
      const is_active = req.query.is_active !== undefined ? req.query.is_active === 'true' || req.query.is_active === '1' : undefined;

      const templates = await this.service.getAllTemplates({ country_id, module_type, document_type, is_active });
      res.json({ success: true, data: templates });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error fetching invoice templates' });
    }
  };

  getById = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Number(req.params.id);
      const template = await this.service.getTemplateById(id);
      res.json({ success: true, data: template });
    } catch (err: any) {
      res.status(404).json({ success: false, message: err.message || 'Template not found' });
    }
  };

  resolve = async (req: Request, res: Response): Promise<void> => {
    try {
      const country_id = Number(req.query.country_id);
      const module_type = req.query.module_type ? String(req.query.module_type) : undefined;
      const document_type = req.query.document_type ? String(req.query.document_type) : 'invoice';

      if (!country_id) {
        res.status(400).json({ success: false, message: 'country_id is required' });
        return;
      }

      const template = await this.service.resolveTemplate(country_id, module_type, document_type);
      res.json({ success: true, data: template, has_configured_template: Boolean(template) });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error resolving invoice template' });
    }
  };

  create = async (req: Request, res: Response): Promise<void> => {
    try {
      const userId = (req as any).user?.user_id;
      const insertId = await this.service.createTemplate(req.body, userId);
      const template = await this.service.getTemplateById(insertId);
      res.status(201).json({ success: true, message: 'Invoice template created successfully', data: template });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Error creating invoice template' });
    }
  };

  update = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Number(req.params.id);
      await this.service.updateTemplate(id, req.body);
      const template = await this.service.getTemplateById(id);
      res.json({ success: true, message: 'Invoice template updated successfully', data: template });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Error updating invoice template' });
    }
  };

  delete = async (req: Request, res: Response): Promise<void> => {
    try {
      const id = Number(req.params.id);
      await this.service.deleteTemplate(id);
      res.json({ success: true, message: 'Invoice template deleted or deactivated successfully' });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error deleting invoice template' });
    }
  };

  getNumberingRules = async (req: Request, res: Response): Promise<void> => {
    try {
      const rules = await this.service.getAllNumberingRules();
      res.json({ success: true, data: rules });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error fetching numbering rules' });
    }
  };

  saveNumberingRule = async (req: Request, res: Response): Promise<void> => {
    try {
      await this.service.saveNumberingRule(req.body);
      res.json({ success: true, message: 'Numbering rule saved successfully' });
    } catch (err: any) {
      res.status(400).json({ success: false, message: err.message || 'Error saving numbering rule' });
    }
  };

  getMetaCountries = async (req: Request, res: Response): Promise<void> => {
    try {
      const countries = await this.service.getCountries();
      res.json({ success: true, data: countries });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error fetching countries' });
    }
  };

  getLivePreview = async (req: Request, res: Response): Promise<void> => {
    try {
      const invoiceId = Number(req.params.invoiceId);
      const templateId = req.query.template_id ? Number(req.query.template_id) : undefined;
      const preview = await this.service.getInvoiceLivePreview(invoiceId, templateId);
      res.json({ success: true, data: preview });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error generating live preview' });
    }
  };

  getDemandLivePreview = async (req: Request, res: Response): Promise<void> => {
    try {
      const demandId = Number(req.params.demandId);
      const templateId = req.query.template_id ? Number(req.query.template_id) : undefined;
      const preview = await this.service.getDemandLivePreview(demandId, templateId);
      res.json({ success: true, data: preview });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error generating demand live preview' });
    }
  };

  getReceiptLivePreview = async (req: Request, res: Response): Promise<void> => {
    try {
      const receiptId = Number(req.params.receiptId);
      const templateId = req.query.template_id ? Number(req.query.template_id) : undefined;
      const preview = await this.service.getReceiptLivePreview(receiptId, templateId);
      res.json({ success: true, data: preview });
    } catch (err: any) {
      res.status(500).json({ success: false, message: err.message || 'Error generating receipt live preview' });
    }
  };
}

