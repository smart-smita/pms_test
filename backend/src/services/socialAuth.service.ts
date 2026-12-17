import crypto from 'crypto';
import { dbPool } from '../config/db';
import { generateAccessToken, generateRefreshToken } from '../config/jwt';
import { UserPayload } from '../types';

export type SocialProvider = 'google' | 'facebook' | 'linkedin' | 'openai';

interface OAuthStateEntry {
  provider: SocialProvider;
  companyId: number;
  codeVerifier?: string;
  expiresAt: number;
}

const oauthStateStore = new Map<string, OAuthStateEntry>();

function cleanupExpiredStates() {
  const now = Date.now();
  for (const [k, v] of oauthStateStore.entries()) {
    if (v.expiresAt < now) oauthStateStore.delete(k);
  }
}

const PROVIDER_DISPLAY_NAMES: Record<SocialProvider, string> = {
  google: 'Google',
  facebook: 'Facebook',
  linkedin: 'LinkedIn',
  openai: 'ChatGPT / OpenAI',
};

export class SocialAuthService {
  private readonly supportedProviders: SocialProvider[] = ['google', 'facebook', 'linkedin'];

  async getPublicProviders(
    companyId = 0
  ): Promise<Array<{ provider: string; display_name: string; is_enabled: boolean; is_supported: boolean }>> {
    const [rows]: any = await dbPool.execute(
      `SELECT provider, is_enabled, is_supported
       FROM social_login_settings
       WHERE company_id = ? AND is_supported = 1 AND is_enabled = 1
       ORDER BY FIELD(provider, 'google', 'facebook', 'linkedin', 'openai')`,
      [companyId]
    );
    if (rows.length === 0 && companyId !== 0) {
      return this.getPublicProviders(0);
    }
    return rows.map((r: any) => ({
      provider: r.provider,
      display_name: PROVIDER_DISPLAY_NAMES[r.provider as SocialProvider] || r.provider,
      is_enabled: Boolean(r.is_enabled),
      is_supported: Boolean(r.is_supported),
    }));
  }

  private async ensureOrgRows(companyId: number) {
    const defaults: Array<[SocialProvider, number]> = [
      ['google', 1],
      ['facebook', 1],
      ['linkedin', 1],
      ['openai', 0],
    ];
    for (const [provider, isSupported] of defaults) {
      await dbPool.execute(
        `INSERT IGNORE INTO social_login_settings (company_id, provider, is_enabled, is_supported)
         VALUES (?, ?, 0, ?)`,
        [companyId, provider, isSupported]
      );
    }
  }

  async getAdminSettings(companyId = 0) {
    await this.ensureOrgRows(companyId);
    const [rows]: any = await dbPool.execute(
      `SELECT id, company_id, provider, is_enabled, is_supported, client_id,
              (CASE WHEN client_secret IS NOT NULL AND client_secret <> '' THEN 1 ELSE 0 END) AS has_client_secret,
              redirect_uri, updated_at
       FROM social_login_settings
       WHERE company_id = ?
       ORDER BY FIELD(provider, 'google', 'facebook', 'linkedin', 'openai')`,
      [companyId]
    );
    return rows.map((r: any) => ({
      id: r.id,
      company_id: r.company_id,
      provider: r.provider,
      display_name: PROVIDER_DISPLAY_NAMES[r.provider as SocialProvider] || r.provider,
      is_enabled: Boolean(r.is_enabled),
      is_supported: Boolean(r.is_supported),
      client_id: r.client_id || '',
      has_client_secret: Boolean(r.has_client_secret),
      redirect_uri: r.redirect_uri || '',
      updated_at: r.updated_at,
    }));
  }

  async updateProviderSettings(
    provider: SocialProvider,
    data: { is_enabled?: boolean; client_id?: string; client_secret?: string; redirect_uri?: string },
    updatedBy: number,
    companyId = 0
  ) {
    if (provider === 'openai') {
      throw new Error('OpenAI / ChatGPT does not provide an official third-party OAuth identity provider.');
    }
    if (!this.supportedProviders.includes(provider)) {
      throw new Error(`Unsupported social provider: ${provider}`);
    }

    await this.ensureOrgRows(companyId);
    const [existingRows]: any = await dbPool.execute(
      `SELECT * FROM social_login_settings WHERE company_id = ? AND provider = ? LIMIT 1`,
      [companyId, provider]
    );
    if (existingRows.length === 0) {
      throw new Error(`Provider settings not found for ${provider}`);
    }
    const existing = existingRows[0];

    const nextEnabled = data.is_enabled !== undefined ? (data.is_enabled ? 1 : 0) : existing.is_enabled;
    const nextClientId = data.client_id !== undefined ? String(data.client_id).trim() : existing.client_id;
    const nextClientSecret =
      data.client_secret !== undefined && String(data.client_secret).trim() !== ''
        ? String(data.client_secret).trim()
        : existing.client_secret;
    const nextRedirectUri = data.redirect_uri !== undefined ? String(data.redirect_uri).trim() : existing.redirect_uri;

    if (nextEnabled === 1 && (!nextClientId || !nextClientSecret || !nextRedirectUri)) {
      throw new Error('Client ID, Client Secret, and Redirect URI are required to enable a social login provider.');
    }

    await dbPool.execute(
      `UPDATE social_login_settings
       SET is_enabled = ?, client_id = ?, client_secret = ?, redirect_uri = ?, updated_by = ?
       WHERE company_id = ? AND provider = ?`,
      [nextEnabled, nextClientId || null, nextClientSecret || null, nextRedirectUri || null, updatedBy, companyId, provider]
    );

    const updated = await this.getAdminSettings(companyId);
    return updated.find((u: any) => u.provider === provider);
  }

  async testProviderConnection(provider: SocialProvider, companyId = 0) {
    if (provider === 'openai') {
      return {
        ok: false,
        provider,
        message: 'OpenAI / ChatGPT OAuth is not officially supported for third-party app login.',
      };
    }

    const [rows]: any = await dbPool.execute(
      `SELECT * FROM social_login_settings WHERE company_id = ? AND provider = ? LIMIT 1`,
      [companyId, provider]
    );
    if (rows.length === 0) {
      return { ok: false, provider, message: 'Provider configuration not found.' };
    }
    const cfg = rows[0];
    if (!cfg.client_id || !cfg.client_secret || !cfg.redirect_uri) {
      return {
        ok: false,
        provider,
        message: 'Missing Client ID, Client Secret, or Redirect URI.',
      };
    }

    try {
      new URL(cfg.redirect_uri);
    } catch {
      return { ok: false, provider, message: 'Redirect URI is not a valid URL.' };
    }

    return {
      ok: true,
      provider,
      message: `${PROVIDER_DISPLAY_NAMES[provider] || provider} OAuth configuration is valid and ready.`,
    };
  }

  async buildAuthorizationUrl(provider: SocialProvider, companyId = 0): Promise<string> {
    if (!this.supportedProviders.includes(provider)) {
      throw new Error('This social login provider is not supported.');
    }

    let [rows]: any = await dbPool.execute(
      `SELECT * FROM social_login_settings WHERE company_id = ? AND provider = ? AND is_supported = 1 AND is_enabled = 1 LIMIT 1`,
      [companyId, provider]
    );
    let resolvedCompanyId = companyId;
    if (rows.length === 0 && companyId !== 0) {
      [rows] = await dbPool.execute(
        `SELECT * FROM social_login_settings WHERE company_id = 0 AND provider = ? AND is_supported = 1 AND is_enabled = 1 LIMIT 1`,
        [provider]
      );
      resolvedCompanyId = 0;
    }
    if (rows.length === 0) {
      throw new Error(`${provider} login is currently disabled.`);
    }
    const cfg = rows[0];
    if (!cfg.client_id || !cfg.client_secret || !cfg.redirect_uri) {
      throw new Error(`${provider} login is not properly configured.`);
    }

    cleanupExpiredStates();
    const state = crypto.randomBytes(32).toString('hex');
    const codeVerifier = crypto.randomBytes(32).toString('base64url');
    const codeChallenge = crypto.createHash('sha256').update(codeVerifier).digest('base64url');

    oauthStateStore.set(state, {
      provider,
      companyId: resolvedCompanyId,
      codeVerifier,
      expiresAt: Date.now() + 10 * 60 * 1000, // 10 minutes
    });

    if (provider === 'google') {
      const params = new URLSearchParams({
        client_id: cfg.client_id,
        redirect_uri: cfg.redirect_uri,
        response_type: 'code',
        scope: 'openid email profile',
        state,
        code_challenge: codeChallenge,
        code_challenge_method: 'S256',
        access_type: 'online',
        prompt: 'select_account',
      });
      return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    }

    if (provider === 'facebook') {
      const params = new URLSearchParams({
        client_id: cfg.client_id,
        redirect_uri: cfg.redirect_uri,
        response_type: 'code',
        scope: 'email,public_profile',
        state,
      });
      return `https://www.facebook.com/v19.0/dialog/oauth?${params.toString()}`;
    }

    // linkedin
    const params = new URLSearchParams({
      response_type: 'code',
      client_id: cfg.client_id,
      redirect_uri: cfg.redirect_uri,
      state,
      scope: 'openid profile email',
    });
    return `https://www.linkedin.com/oauth/v2/authorization?${params.toString()}`;
  }

  async handleCallback(provider: SocialProvider, code: string, state: string) {
    if (!code || !state) {
      throw new Error('Missing authorization code or state.');
    }

    cleanupExpiredStates();
    const stored = oauthStateStore.get(state);
    if (!stored || stored.provider !== provider) {
      throw new Error('Invalid or expired OAuth state. Please try again.');
    }
    oauthStateStore.delete(state);

    const [rows]: any = await dbPool.execute(
      `SELECT * FROM social_login_settings WHERE company_id = ? AND provider = ? AND is_supported = 1 AND is_enabled = 1 LIMIT 1`,
      [stored.companyId, provider]
    );
    if (rows.length === 0) {
      throw new Error(`${provider} login is disabled.`);
    }
    const cfg = rows[0];

    const profile = await this.fetchVerifiedProfile(provider, cfg, code, stored.codeVerifier);
    if (!profile.providerUserId || !profile.email || !profile.emailVerified) {
      throw new Error('Verified email address is required from the social provider.');
    }

    // 1. Check existing linked social account
    const [linkedRows]: any = await dbPool.execute(
      `SELECT usa.*, e.*, r.role_name
       FROM user_social_accounts usa
       JOIN employees e ON usa.employee_id = e.employee_id
       JOIN roles r ON e.role_id = r.role_id
       WHERE usa.provider = ? AND usa.provider_user_id = ? AND usa.status = 'active' AND e.is_deleted = 0
       LIMIT 1`,
      [provider, profile.providerUserId]
    );

    let employee: any = null;

    if (linkedRows.length > 0) {
      employee = linkedRows[0];
    } else {
      // 2. Match existing active employee by verified email (never auto-assign Super Admin or Client Admin)
      const [empRows]: any = await dbPool.execute(
        `SELECT e.*, r.role_name
         FROM employees e
         JOIN roles r ON e.role_id = r.role_id
         WHERE LOWER(e.email) = LOWER(?) AND e.is_deleted = 0
         LIMIT 1`,
        [profile.email]
      );

      if (empRows.length === 0) {
        throw new Error(
          `No active PMS account found for ${profile.email}. Please contact your organization administrator.`
        );
      }

      employee = empRows[0];
      const roleLower = String(employee.role_name || '').toLowerCase();
      if (roleLower === 'super admin' || roleLower === 'superadmin') {
        throw new Error('Super Admin accounts cannot sign in using social login.');
      }

      await dbPool.execute(
        `INSERT INTO user_social_accounts (employee_id, company_id, provider, provider_user_id, verified_email, status)
         VALUES (?, ?, ?, ?, ?, 'active')`,
        [employee.employee_id, employee.company_id ?? null, provider, profile.providerUserId, profile.email]
      );
    }

    if (employee.status !== 'active') {
      throw new Error('Account is inactive. Please contact administrator.');
    }

    const [permRows]: any = await dbPool.execute(
      `SELECT p.permission_code
       FROM role_permissions rp
       JOIN permissions p ON rp.permission_id = p.id
       WHERE rp.role_id = ?`,
      [employee.role_id]
    );
    const permissions = permRows.map((r: any) => r.permission_code);

    const payload: UserPayload = {
      employee_id: employee.employee_id,
      employee_code: employee.employee_code,
      name: employee.name,
      email: employee.email,
      role_id: employee.role_id,
      role_name: employee.role_name,
      company_id: employee.company_id ?? null,
      user_type: 'staff',
      permissions,
    };

    const accessToken = generateAccessToken(payload);
    const refreshToken = generateRefreshToken(payload);

    return {
      user: payload,
      accessToken,
      refreshToken,
    };
  }

  private async fetchVerifiedProfile(
    provider: SocialProvider,
    cfg: any,
    code: string,
    codeVerifier?: string
  ): Promise<{ providerUserId: string; email: string; emailVerified: boolean; name: string }> {
    if (provider === 'google') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.client_id,
          client_secret: cfg.client_secret,
          redirect_uri: cfg.redirect_uri,
          grant_type: 'authorization_code',
          ...(codeVerifier ? { code_verifier: codeVerifier } : {}),
        }),
      });
      const tokenJson: any = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error_description || 'Failed to exchange Google authorization code.');
      }

      const userRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      });
      const userJson: any = await userRes.json();
      if (!userRes.ok || !userJson.sub) {
        throw new Error('Failed to fetch Google user profile.');
      }

      return {
        providerUserId: String(userJson.sub),
        email: String(userJson.email || ''),
        emailVerified: Boolean(userJson.email_verified),
        name: String(userJson.name || ''),
      };
    }

    if (provider === 'facebook') {
      const tokenParams = new URLSearchParams({
        client_id: cfg.client_id,
        redirect_uri: cfg.redirect_uri,
        client_secret: cfg.client_secret,
        code,
      });
      const tokenRes = await fetch(`https://graph.facebook.com/v19.0/oauth/access_token?${tokenParams.toString()}`);
      const tokenJson: any = await tokenRes.json();
      if (!tokenRes.ok || !tokenJson.access_token) {
        throw new Error(tokenJson.error?.message || 'Failed to exchange Facebook authorization code.');
      }

      const userRes = await fetch(
        `https://graph.facebook.com/me?fields=id,name,email&access_token=${encodeURIComponent(tokenJson.access_token)}`
      );
      const userJson: any = await userRes.json();
      if (!userRes.ok || !userJson.id) {
        throw new Error('Failed to fetch Facebook user profile.');
      }

      return {
        providerUserId: String(userJson.id),
        email: String(userJson.email || ''),
        emailVerified: Boolean(userJson.email),
        name: String(userJson.name || ''),
      };
    }

    // linkedin
    const tokenRes = await fetch('https://www.linkedin.com/oauth/v2/accessToken', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code,
        redirect_uri: cfg.redirect_uri,
        client_id: cfg.client_id,
        client_secret: cfg.client_secret,
      }),
    });
    const tokenJson: any = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      throw new Error(tokenJson.error_description || 'Failed to exchange LinkedIn authorization code.');
    }

    const userRes = await fetch('https://api.linkedin.com/v2/userinfo', {
      headers: { Authorization: `Bearer ${tokenJson.access_token}` },
    });
    const userJson: any = await userRes.json();
    if (!userRes.ok || !userJson.sub) {
      throw new Error('Failed to fetch LinkedIn user profile.');
    }

    return {
      providerUserId: String(userJson.sub),
      email: String(userJson.email || ''),
      emailVerified: Boolean(userJson.email_verified),
      name: String(userJson.name || ''),
    };
  }
}

