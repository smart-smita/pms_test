import { Request, Response } from 'express';
import { AuthService } from '../services/auth.service';
import { SocialAuthService, SocialProvider } from '../services/socialAuth.service';
import { dbPool } from '../config/db';
import { loginSchema, forgotPasswordSchema, resetPasswordSchema } from '../validators/auth.validator';
import { sendSuccess, sendError } from '../utils/apiResponse';
import { AuditService } from '../services/audit.service';

export class AuthController {
  private authService = new AuthService();
  private socialAuthService = new SocialAuthService();

  login = async (req: Request, res: Response) => {
    const parseResult = loginSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const result = await this.authService.login(
        parseResult.data.employee_code,
        parseResult.data.password,
        req.body?.org_slug
      );
      
      // Inject user for audit log (audit_logs.user_id is for staff employees; null for Customer Portal logins)
      const isCustomer = result.user.user_type === 'customer';
      (req as any).user = { id: isCustomer ? null : result.user.employee_id };
      await AuditService.log(
        req,
        'auth',
        'login',
        `${isCustomer ? 'Customer Portal' : 'User'} logged in: ${result.user.employee_code}`,
        isCustomer ? (result.user.customer_id || undefined) : result.user.employee_id
      );
      
      return sendSuccess(res, 'Login successful', result);
    } catch (error: any) {
      return sendError(res, error.message || 'Login failed', [], 401);
    }
  };

  forgotPassword = async (req: Request, res: Response) => {
    const parseResult = forgotPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const result = await this.authService.forgotPassword(parseResult.data.email);
      return sendSuccess(res, result.message, result);
    } catch (error: any) {
      return sendError(res, error.message || 'Request failed', [], 400);
    }
  };

  resetPassword = async (req: Request, res: Response) => {
    const parseResult = resetPasswordSchema.safeParse(req.body);
    if (!parseResult.success) {
      return sendError(res, 'Validation failed', parseResult.error.errors, 400);
    }

    try {
      const result = await this.authService.resetPassword(
        parseResult.data.token,
        parseResult.data.new_password
      );
      return sendSuccess(res, result.message);
    } catch (error: any) {
      return sendError(res, error.message || 'Reset password failed', [], 400);
    }
  };

  logout = async (req: Request, res: Response) => {
    return sendSuccess(res, 'Logged out successfully');
  };

  updateProfile = async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      if (user?.user_type === 'customer' && user?.customer_id) {
        return sendError(res, 'Customer profile updates must be requested through project administration.', [], 403);
      }
      const userId = user.employee_id || user.userId || user.id;
      const { name } = req.body;
      const result = await this.authService.updateProfile(userId, name);
      return sendSuccess(res, 'Profile updated successfully', result);
    } catch (error: any) {
      return sendError(res, error.message || 'Profile update failed', [], 400);
    }
  };

  updatePassword = async (req: Request, res: Response) => {
    try {
      const user = (req as any).user;
      const { currentPassword, newPassword } = req.body;
      if (user?.user_type === 'customer' && user?.portal_account_id) {
        await this.authService.updatePortalPassword(user.portal_account_id, currentPassword, newPassword);
        return sendSuccess(res, 'Password updated successfully');
      }
      const userId = user.employee_id || user.userId || user.id;
      await this.authService.updatePassword(userId, currentPassword, newPassword);
      return sendSuccess(res, 'Password updated successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Password update failed', [], 400);
    }
  };

  submitSupportTicket = async (req: Request, res: Response) => {
    try {
      const userId = (req as any).user.employee_id || (req as any).user.userId || (req as any).user.id;
      const { subject, message } = req.body;
      await this.authService.submitSupportTicket(userId, subject, message);
      return sendSuccess(res, 'Support ticket submitted successfully');
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to submit ticket', [], 500);
    }
  };

  private resolveSocialCompanyId(req: Request): number {
    const user = (req as any).user || {};
    const roleLower = String(user.role_name || '').toLowerCase();
    const isSuper = roleLower === 'super admin' || roleLower === 'superadmin';
    if (isSuper) {
      const q = Number(req.query.company_id ?? req.body?.company_id ?? 0);
      return Number.isFinite(q) && q > 0 ? q : 0;
    }
    const orgId = Number(user.company_id || 0);
    if (!orgId) {
      throw new Error('Organization context is required to manage social login settings.');
    }
    return orgId;
  }

  getDefaultBranding = async (_req: Request, res: Response) => {
    try {
      const [rows]: any = await dbPool.execute(
        `SELECT cp.profile_id, cp.company_name, cp.short_name, cp.tagline,
                cp.login_bg_url, cp.primary_color, cp.secondary_color, cp.login_message
         FROM company_profiles cp
         WHERE cp.status = 'active'
         ORDER BY cp.is_default DESC, cp.profile_id ASC
         LIMIT 1`
      );
      return sendSuccess(res, 'Default branding fetched', rows[0] || null);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch default branding', [], 500);
    }
  };

  getOrganizationBranding = async (req: Request, res: Response) => {
    try {
      const slug = String(req.params.slug || '').trim();
      if (!slug) {
        return sendError(res, 'Organization code or slug is required', [], 400);
      }
      const fallbackIdMatch = slug.match(/^org(\d+)$/i);
      const fallbackId = fallbackIdMatch ? Number(fallbackIdMatch[1]) : -1;
      const [rows]: any = await dbPool.execute(
        `SELECT cp.profile_id, cp.company_name, cp.short_name, cp.org_code, cp.org_slug,
                cp.tagline, NULL AS logo_url, cp.login_bg_url, cp.primary_color, cp.secondary_color,
                cp.login_message, cp.status, cp.primary_email
         FROM company_profiles cp
         WHERE LOWER(cp.org_slug) = LOWER(?) OR LOWER(cp.org_code) = LOWER(?) OR cp.profile_id = ?
         LIMIT 1`,
        [slug, slug, fallbackId]
      );
      if (rows.length === 0) {
        return sendError(res, 'Organization not found', [], 404);
      }
      const org = rows[0];
      const socialProviders =
        org.status === 'active' ? await this.socialAuthService.getPublicProviders(org.profile_id) : [];
      return sendSuccess(res, 'Organization branding fetched', {
        ...org,
        social_providers: socialProviders,
      });
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch organization branding', [], 500);
    }
  };

  getPublicSocialProviders = async (req: Request, res: Response) => {
    try {
      const companyId = Number(req.query.company_id || req.query.org || 0) || 0;
      const providers = await this.socialAuthService.getPublicProviders(companyId);
      return sendSuccess(res, 'Social providers fetched', providers);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch social providers', [], 500);
    }
  };

  getSocialSettings = async (req: Request, res: Response) => {
    try {
      const companyId = this.resolveSocialCompanyId(req);
      const settings = await this.socialAuthService.getAdminSettings(companyId);
      return sendSuccess(res, 'Social login settings fetched', settings);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to fetch social login settings', [], 500);
    }
  };

  updateSocialSettings = async (req: Request, res: Response) => {
    try {
      const provider = req.params.provider as SocialProvider;
      const userId = (req as any).user?.employee_id || (req as any).user?.id || 0;
      const companyId = this.resolveSocialCompanyId(req);
      const updated = await this.socialAuthService.updateProviderSettings(provider, req.body || {}, userId, companyId);
      await AuditService.log(req, 'settings', 'update', `Updated social login settings for ${provider} (org ${companyId})`, userId);
      return sendSuccess(res, 'Social login settings updated', updated);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to update social login settings', [], 400);
    }
  };

  testSocialSettings = async (req: Request, res: Response) => {
    try {
      const provider = req.params.provider as SocialProvider;
      const companyId = this.resolveSocialCompanyId(req);
      const result = await this.socialAuthService.testProviderConnection(provider, companyId);
      return sendSuccess(res, result.message, result);
    } catch (error: any) {
      return sendError(res, error.message || 'Failed to test social login connection', [], 400);
    }
  };

  startSocialLogin = async (req: Request, res: Response) => {
    try {
      const provider = req.params.provider as SocialProvider;
      const companyId = Number(req.query.company_id || req.query.org || 0) || 0;
      const url = await this.socialAuthService.buildAuthorizationUrl(provider, companyId);
      return res.redirect(url);
    } catch (error: any) {
      const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
      return res.redirect(`${frontendUrl}/login?social_error=${encodeURIComponent(error.message || 'Social login failed')}`);
    }
  };

  socialLoginCallback = async (req: Request, res: Response) => {
    const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:5173';
    try {
      const provider = req.params.provider as SocialProvider;
      const { code, state, error, error_description } = req.query as Record<string, string>;
      if (error) {
        throw new Error(error_description || error);
      }
      const result = await this.socialAuthService.handleCallback(provider, code, state);
      (req as any).user = { id: result.user.employee_id };
      await AuditService.log(
        req,
        'auth',
        'login',
        `User logged in via ${provider}: ${result.user.employee_code}`,
        result.user.employee_id
      );

      const params = new URLSearchParams({
        social_token: result.accessToken,
        social_refresh: result.refreshToken,
        social_user: JSON.stringify(result.user),
      });
      return res.redirect(`${frontendUrl}/login?${params.toString()}`);
    } catch (err: any) {
      return res.redirect(
        `${frontendUrl}/login?social_error=${encodeURIComponent(err.message || 'Social authentication failed')}`
      );
    }
  };
}
