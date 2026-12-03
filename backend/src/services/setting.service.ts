import { SettingRepository } from '../repositories/setting.repository';
import { dbPool } from '../config/db';

export type WorkCategoryType = 'material' | 'labour' | 'discipline' | 'both' | 'all' | string;

export type ClientModuleConfiguration = 'labour_only' | 'materials_only' | 'discipline_only' | 'all_modules';

export interface WorkCategoriesConfig {
  is_labour_enabled: boolean;
  is_material_enabled: boolean;
  is_discipline_enabled: boolean;
  work_category: string;
  client_module_configuration: ClientModuleConfiguration;
}

export class SettingService {
  private repo = new SettingRepository();
  private static cachedConfig: WorkCategoriesConfig | null = null;
  private static cacheExpiry: number = 0;

  /**
   * Fast static lookup with 5-second cache to avoid hitting MySQL on every HTTP request.
   */
  static async getWorkCategoriesConfig(): Promise<WorkCategoriesConfig> {
    const now = Date.now();
    if (this.cachedConfig && now < this.cacheExpiry) {
      return this.cachedConfig;
    }

    const repo = new SettingRepository();
    const settings = await repo.getSettings([
      'is_labour_enabled',
      'is_material_enabled',
      'is_discipline_enabled',
      'work_category',
      'client_module_configuration',
    ]);

    let isLabour = true;
    let isMaterial = true;
    let isDiscipline = true;

    // Check explicit client_module_configuration first if present
    const rawClientConfig = settings['client_module_configuration'] as ClientModuleConfiguration | undefined;
    if (rawClientConfig === 'labour_only') {
      isLabour = true;
      isMaterial = false;
      isDiscipline = false;
    } else if (rawClientConfig === 'materials_only') {
      isLabour = false;
      isMaterial = true;
      isDiscipline = false;
    } else if (rawClientConfig === 'discipline_only') {
      isLabour = false;
      isMaterial = false;
      isDiscipline = true;
    } else if (rawClientConfig === 'all_modules') {
      isLabour = true;
      isMaterial = true;
      isDiscipline = true;
    } else {
      if (settings['is_labour_enabled'] !== undefined) {
        isLabour = settings['is_labour_enabled'] === '1' || settings['is_labour_enabled'] === 'true';
      } else if (settings['work_category']) {
        isLabour = settings['work_category'] === 'labour' || settings['work_category'] === 'both';
      }

      if (settings['is_material_enabled'] !== undefined) {
        isMaterial = settings['is_material_enabled'] === '1' || settings['is_material_enabled'] === 'true';
      } else if (settings['work_category']) {
        isMaterial = settings['work_category'] === 'material' || settings['work_category'] === 'both';
      }

      if (settings['is_discipline_enabled'] !== undefined) {
        isDiscipline = settings['is_discipline_enabled'] === '1' || settings['is_discipline_enabled'] === 'true';
      } else {
        isDiscipline = true;
      }
    }

    // Determine backwards-compatible work_category string
    let catStr = 'both';
    let clientConfig: ClientModuleConfiguration = 'all_modules';

    if (isLabour && isMaterial && isDiscipline) {
      catStr = 'both';
      clientConfig = 'all_modules';
    } else if (isLabour && !isMaterial && !isDiscipline) {
      catStr = 'labour';
      clientConfig = 'labour_only';
    } else if (!isLabour && isMaterial && !isDiscipline) {
      catStr = 'material';
      clientConfig = 'materials_only';
    } else if (!isLabour && !isMaterial && isDiscipline) {
      catStr = 'discipline';
      clientConfig = 'discipline_only';
    } else {
      catStr = settings['work_category'] || 'both';
      clientConfig = rawClientConfig || 'all_modules';
    }

    this.cachedConfig = {
      is_labour_enabled: isLabour,
      is_material_enabled: isMaterial,
      is_discipline_enabled: isDiscipline,
      work_category: catStr,
      client_module_configuration: clientConfig,
    };
    this.cacheExpiry = now + 5000;
    return this.cachedConfig;
  }

  static async isCategoryEnabled(category: 'material' | 'labour' | 'discipline'): Promise<boolean> {
    const cfg = await this.getWorkCategoriesConfig();
    if (category === 'material') return cfg.is_material_enabled;
    if (category === 'labour') return cfg.is_labour_enabled;
    if (category === 'discipline') return cfg.is_discipline_enabled;
    return true;
  }

  static async getWorkCategory(): Promise<WorkCategoryType> {
    const cfg = await this.getWorkCategoriesConfig();
    return cfg.work_category;
  }

  static clearCache() {
    this.cachedConfig = null;
    this.cacheExpiry = 0;
  }

  async getWorkCategory(): Promise<WorkCategoryType> {
    return SettingService.getWorkCategory();
  }

  async getWorkCategoriesConfig(): Promise<WorkCategoriesConfig> {
    return SettingService.getWorkCategoriesConfig();
  }

  async updateWorkCategories(
    input: {
      is_labour_enabled?: boolean;
      is_material_enabled?: boolean;
      is_discipline_enabled?: boolean;
      work_category?: string;
      client_module_configuration?: ClientModuleConfiguration;
    },
    userId?: number
  ): Promise<WorkCategoriesConfig> {
    const current = await SettingService.getWorkCategoriesConfig();

    let newLabour = current.is_labour_enabled;
    let newMaterial = current.is_material_enabled;
    let newDiscipline = current.is_discipline_enabled;

    // If explicit client_module_configuration passed
    if (input.client_module_configuration) {
      if (input.client_module_configuration === 'labour_only') {
        newLabour = true;
        newMaterial = false;
        newDiscipline = false;
      } else if (input.client_module_configuration === 'materials_only') {
        newLabour = false;
        newMaterial = true;
        newDiscipline = false;
      } else if (input.client_module_configuration === 'discipline_only') {
        newLabour = false;
        newMaterial = false;
        newDiscipline = true;
      } else if (input.client_module_configuration === 'all_modules') {
        newLabour = true;
        newMaterial = true;
        newDiscipline = true;
      }
    } else if (input.work_category && input.is_labour_enabled === undefined && input.is_material_enabled === undefined && input.is_discipline_enabled === undefined) {
      if (input.work_category === 'labour') {
        newLabour = true;
        newMaterial = false;
        newDiscipline = false;
      } else if (input.work_category === 'material') {
        newLabour = false;
        newMaterial = true;
        newDiscipline = false;
      } else if (input.work_category === 'discipline') {
        newLabour = false;
        newMaterial = false;
        newDiscipline = true;
      } else if (input.work_category === 'both') {
        newLabour = true;
        newMaterial = true;
        newDiscipline = true;
      }
    } else {
      if (input.is_labour_enabled !== undefined) newLabour = Boolean(input.is_labour_enabled);
      if (input.is_material_enabled !== undefined) newMaterial = Boolean(input.is_material_enabled);
      if (input.is_discipline_enabled !== undefined) newDiscipline = Boolean(input.is_discipline_enabled);
    }

    // Require at least one category to remain active
    if (!newLabour && !newMaterial && !newDiscipline) {
      throw new Error('At least one work category must remain enabled.');
    }

    // Compute legacy work_category string and client_module_configuration
    let catStr = 'both';
    let clientConfig: ClientModuleConfiguration = 'all_modules';

    if (newLabour && newMaterial && newDiscipline) {
      catStr = 'both';
      clientConfig = 'all_modules';
    } else if (newLabour && !newMaterial && !newDiscipline) {
      catStr = 'labour';
      clientConfig = 'labour_only';
    } else if (!newLabour && newMaterial && !newDiscipline) {
      catStr = 'material';
      clientConfig = 'materials_only';
    } else if (!newLabour && !newMaterial && newDiscipline) {
      catStr = 'discipline';
      clientConfig = 'discipline_only';
    } else {
      catStr = 'custom';
      clientConfig = input.client_module_configuration || 'all_modules';
    }

    await this.repo.setSetting('is_labour_enabled', newLabour ? '1' : '0', 'project_configuration', 'Enable Labour work category', userId);
    await this.repo.setSetting('is_material_enabled', newMaterial ? '1' : '0', 'project_configuration', 'Enable Materials work category', userId);
    await this.repo.setSetting('is_discipline_enabled', newDiscipline ? '1' : '0', 'project_configuration', 'Enable Discipline work category', userId);
    await this.repo.setSetting('work_category', catStr, 'project_configuration', 'Global Work Category backward-compatible string', userId);
    await this.repo.setSetting('client_module_configuration', clientConfig, 'project_configuration', 'Client Installation Module Configuration: labour_only, materials_only, discipline_only, all_modules', userId);

    SettingService.clearCache();

    // Audit log
    try {
      await dbPool.query(
        `INSERT INTO audit_logs (user_id, action, module, description, created_at)
         VALUES (?, 'UPDATE_WORK_CATEGORIES', 'settings', ?, NOW())`,
        [
          userId || null,
          `Global work categories updated: Labour=${newLabour}, Material=${newMaterial}, Discipline=${newDiscipline}, ClientConfig=${clientConfig}`,
        ]
      );
    } catch (e) {
      // Non-fatal
    }

    return SettingService.getWorkCategoriesConfig();
  }

  async updateWorkCategory(value: WorkCategoryType, userId?: number): Promise<void> {
    await this.updateWorkCategories({ work_category: value }, userId);
  }

  async getWorkCategoryImpact(target?: string) {
    return this.repo.getWorkCategoryImpact(target);
  }

  async getCompanyProfile(): Promise<Record<string, string>> {
    const legacy = await this.repo.getSettingsByGroup('company_profile');
    try {
      const { CompanyProfileService } = await import('./companyProfile.service');
      const resolved = await CompanyProfileService.getResolvedContext({ includeBanking: false });
      return { ...legacy, ...resolved.flatProfile };
    } catch {
      return legacy;
    }
  }

  async updateCompanyProfile(data: Record<string, string>, userId?: number): Promise<Record<string, string>> {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== null) {
        await this.repo.setSetting(k, String(v), 'company_profile', `Company Profile: ${k}`, userId);
      }
    }
    return this.getCompanyProfile();
  }

  static async isEmailEnabled(): Promise<boolean> {
    try {
      const repo = new SettingRepository();
      const rows = await repo.getSettingsByGroup('email_configuration');
      if (rows.email_enabled !== undefined && rows.email_enabled !== null) {
        return rows.email_enabled === '1' || rows.email_enabled === 'true';
      }
      return true; // Default ON
    } catch {
      return true;
    }
  }

  static async getResolvedEmailConfig(): Promise<Record<string, string>> {
    const repo = new SettingRepository();
    const rows = await repo.getSettingsByGroup('email_configuration');
    return {
      email_enabled: rows.email_enabled !== undefined ? rows.email_enabled : '1',
      smtp_host: rows.smtp_host || process.env.SMTP_HOST || 'unitglo.com',
      smtp_port: rows.smtp_port || process.env.SMTP_PORT || '465',
      smtp_user: rows.smtp_user || process.env.SMTP_USER || 'api-email@unitglo.com',
      smtp_pass: rows.smtp_pass || process.env.SMTP_PASS || 'PexsL1,wjy){',
      smtp_encryption: rows.smtp_encryption || (process.env.SMTP_SECURE === 'true' ? 'ssl' : 'tls'),
      from_name: rows.from_name || 'PMS ERP',
      smtp_from_email: rows.smtp_from_email || 'api-email@unitglo.com',
      smtp_reply_to: rows.smtp_reply_to || process.env.SMTP_REPLY_TO || 'api-email@unitglo.com',
    };
  }

  async getEmailSettings(): Promise<Record<string, string>> {
    const rows = await this.repo.getSettingsByGroup('email_configuration');
    const result: Record<string, string> = {
      email_enabled: rows.email_enabled !== undefined ? rows.email_enabled : '1',
      smtp_host: rows.smtp_host || process.env.SMTP_HOST || '',
      smtp_port: rows.smtp_port || process.env.SMTP_PORT || '465',
      smtp_user: rows.smtp_user || process.env.SMTP_USER || '',
      smtp_pass: (rows.smtp_pass || process.env.SMTP_PASS) ? '********' : '',
      smtp_encryption: rows.smtp_encryption || (rows.smtp_port === '465' ? 'ssl' : 'tls'),
      from_name: rows.from_name || 'PMS ERP',
      smtp_from_email: rows.smtp_from_email || 'api-email@unitglo.com',
      smtp_reply_to: rows.smtp_reply_to || 'api-email@unitglo.com',
    };
    return result;
  }

  async updateEmailSettings(data: Record<string, string>, userId?: number): Promise<Record<string, string>> {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== null) {
        if (k === 'smtp_pass' && (v === '********' || v === '')) {
          continue; // keep existing secret
        }
        await this.repo.setSetting(k, String(v), 'email_configuration', `SMTP Configuration: ${k}`, userId);
      }
    }
    return this.getEmailSettings();
  }

  async getSystemConfig(): Promise<Record<string, string>> {
    return this.repo.getSettingsByGroup('system_configuration');
  }

  async updateSystemConfig(data: Record<string, string>, userId?: number): Promise<Record<string, string>> {
    for (const [k, v] of Object.entries(data)) {
      if (v !== undefined && v !== null) {
        await this.repo.setSetting(k, String(v), 'system_configuration', `System Configuration: ${k}`, userId);
      }
    }
    return this.getSystemConfig();
  }
}
