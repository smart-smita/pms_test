import { Response } from 'express';
import { AuthenticatedRequest } from '../types';
import { SettingService } from '../services/setting.service';
import { sendSuccess, sendError } from '../utils/apiResponse';

export class SettingController {
  private svc = new SettingService();

  getWorkCategory = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const config = await this.svc.getWorkCategoriesConfig();
      return sendSuccess(res, 'Work categories retrieved successfully', config);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  updateWorkCategory = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { work_category, is_labour_enabled, is_material_enabled, is_discipline_enabled, client_module_configuration } = req.body;

      if (
        work_category === undefined &&
        is_labour_enabled === undefined &&
        is_material_enabled === undefined &&
        is_discipline_enabled === undefined &&
        client_module_configuration === undefined
      ) {
        return sendError(res, 'At least one work category configuration parameter is required', [], 400);
      }

      const userId = req.user?.employee_id || 1;
      const updatedConfig = await this.svc.updateWorkCategories(
        {
          work_category,
          is_labour_enabled,
          is_material_enabled,
          is_discipline_enabled,
          client_module_configuration,
        },
        userId
      );

      return sendSuccess(res, 'Global work category settings updated successfully', updatedConfig);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  getWorkCategoryImpact = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const target = req.query.target as string | undefined;
      const impact = await this.svc.getWorkCategoryImpact(target);
      return sendSuccess(res, 'Work category impact calculated', impact);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  getCompanyProfile = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await this.svc.getCompanyProfile();
      return sendSuccess(res, 'Company profile retrieved successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  updateCompanyProfile = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.employee_id || 1;
      const data = await this.svc.updateCompanyProfile(req.body, userId);
      return sendSuccess(res, 'Company profile updated successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  getEmailSettings = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await this.svc.getEmailSettings();
      return sendSuccess(res, 'Email & SMTP settings retrieved successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  updateEmailSettings = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.employee_id || 1;
      const data = await this.svc.updateEmailSettings(req.body, userId);
      return sendSuccess(res, 'Email & SMTP settings updated successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  testSmtpConnection = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { EmailService } = await import('../services/email.service');
      const result = await EmailService.testConnection();
      if (!result.success) {
        return sendError(res, result.message, [result.details], 400);
      }
      return sendSuccess(res, result.message, result);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  sendTestEmail = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const { to_email } = req.body;
      if (!to_email) {
        return sendError(res, 'Target recipient email address is required', [], 400);
      }
      const { EmailService } = await import('../services/email.service');
      const userId = req.user?.employee_id || 1;
      const result = await EmailService.sendTestEmail(to_email, userId);
      return sendSuccess(res, result.message, result);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };

  getSystemConfig = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const data = await this.svc.getSystemConfig();
      return sendSuccess(res, 'System & Cron configurations retrieved successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 500);
    }
  };

  updateSystemConfig = async (req: AuthenticatedRequest, res: Response) => {
    try {
      const userId = req.user?.employee_id || 1;
      const data = await this.svc.updateSystemConfig(req.body, userId);
      return sendSuccess(res, 'System & Cron configurations updated successfully', data);
    } catch (e: any) {
      return sendError(res, e.message, [], 400);
    }
  };
}
