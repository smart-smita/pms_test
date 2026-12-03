import { RowDataPacket, ResultSetHeader } from 'mysql2';
import { dbPool } from '../config/db';

export interface CompanyProfileRecord {
  profile_id: number;
  company_name: string;
  legal_name?: string | null;
  display_name?: string | null;
  short_name?: string | null;
  registration_number?: string | null;
  company_type?: string | null;
  business_description?: string | null;
  website_url?: string | null;
  established_date?: string | null;
  primary_email?: string | null;
  secondary_email?: string | null;
  phone?: string | null;
  alternate_phone?: string | null;
  whatsapp_number?: string | null;
  fax_number?: string | null;
  support_email?: string | null;
  contact_person?: string | null;
  contact_designation?: string | null;
  country?: string | null;
  country_code?: string | null;
  state?: string | null;
  state_code?: string | null;
  city?: string | null;
  area?: string | null;
  street_address?: string | null;
  building_name?: string | null;
  postal_code?: string | null;
  tax_details: Record<string, any>;
  branding_settings: Record<string, any>;
  is_default: boolean;
  status: 'active' | 'inactive';
}

export interface CompanyLocationRecord {
  location_id: number;
  company_id: number;
  location_name: string;
  location_code: string;
  email?: string | null;
  phone?: string | null;
  contact_person?: string | null;
  address?: string | null;
  country?: string | null;
  country_code?: string | null;
  state?: string | null;
  city?: string | null;
  postal_code?: string | null;
  tax_details: Record<string, any>;
  bank_details: Record<string, any>;
  branding_overrides: Record<string, any>;
  currency_code?: string | null;
  timezone?: string | null;
  assigned_user_ids: number[];
  is_default: boolean;
  status: 'active' | 'inactive';
}

export interface CompanyBankAccountRecord {
  bank_account_id: number;
  company_id: number;
  location_id?: number | null;
  bank_name: string;
  account_holder: string;
  account_number: string;
  ifsc_code?: string | null;
  swift_code?: string | null;
  iban?: string | null;
  branch_name?: string | null;
  bank_address?: string | null;
  payment_instructions?: string | null;
  is_default: boolean;
  status: 'active' | 'inactive';
}

export interface ResolvedCompanyContext {
  company: CompanyProfileRecord;
  branch: CompanyLocationRecord | null;
  bank: CompanyBankAccountRecord | null;
  branding: Record<string, any>;
  /** Merged view: branch overrides non-empty fields onto main company profile */
  effective: {
    company_name: string;
    legal_name: string;
    display_name: string;
    short_name: string;
    website_url: string;
    email: string;
    support_email: string;
    phone: string;
    contact_person: string;
    address: string;
    city: string;
    state: string;
    country: string;
    country_code: string;
    postal_code: string;
    full_address: string;
    gstin: string;
    pan: string;
    cin: string;
    vat_number: string;
    tax_reg_number: string;
    registration_number: string;
    branch_name: string;
    branch_code: string;
    main_logo: string;
    light_logo: string;
    dark_logo: string;
    invoice_logo: string;
    letterhead_logo: string;
    watermark_logo: string;
    digital_signature: string;
    company_stamp: string;
    primary_color: string;
    secondary_color: string;
    accent_color: string;
    header_color: string;
    footer_color: string;
    default_font: string;
  };
  /** Backward-compatible flat key-value map matching legacy SettingService.getCompanyProfile() */
  flatProfile: Record<string, string>;
}

const parseJson = <T>(val: any, fallback: T): T => {
  if (!val) return fallback;
  if (typeof val === 'object') return val as T;
  try {
    return JSON.parse(val) as T;
  } catch {
    return fallback;
  }
};

export class CompanyProfileService {
  static async getActiveProfile(): Promise<CompanyProfileRecord | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM company_profiles WHERE status = 'active' ORDER BY is_default DESC, profile_id ASC LIMIT 1`
    );
    if (!rows.length) return null;
    const r = rows[0];
    return {
      ...r,
      tax_details: parseJson(r.tax_details, {}),
      branding_settings: parseJson(r.branding_settings, {}),
      is_default: Boolean(r.is_default),
    } as CompanyProfileRecord;
  }

  static async upsertProfile(data: Partial<CompanyProfileRecord>, userId?: number): Promise<CompanyProfileRecord> {
    const existing = await this.getActiveProfile();
    if (!existing) {
      const [res] = await dbPool.query<ResultSetHeader>(
        `INSERT INTO company_profiles (
          company_name, legal_name, display_name, short_name, registration_number, company_type,
          business_description, website_url, established_date,
          primary_email, secondary_email, phone, alternate_phone, whatsapp_number, fax_number,
          support_email, contact_person, contact_designation,
          country, country_code, state, state_code, city, area, street_address, building_name, postal_code,
          tax_details, branding_settings, is_default, status, created_by
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'active', ?)`,
        [
          data.company_name || 'PMS Construction',
          data.legal_name || null,
          data.display_name || data.company_name || null,
          data.short_name || null,
          data.registration_number || null,
          data.company_type || null,
          data.business_description || null,
          data.website_url || null,
          data.established_date || null,
          data.primary_email || null,
          data.secondary_email || null,
          data.phone || null,
          data.alternate_phone || null,
          data.whatsapp_number || null,
          data.fax_number || null,
          data.support_email || null,
          data.contact_person || null,
          data.contact_designation || null,
          data.country || 'India',
          data.country_code || 'IN',
          data.state || null,
          data.state_code || null,
          data.city || null,
          data.area || null,
          data.street_address || null,
          data.building_name || null,
          data.postal_code || null,
          JSON.stringify(data.tax_details || {}),
          JSON.stringify(data.branding_settings || {}),
          userId || null,
        ]
      );
      await this.syncToSystemSettings(data, userId);
      const created = await this.getActiveProfile();
      return created!;
    }

    const mergedTax = { ...(existing.tax_details || {}), ...(data.tax_details || {}) };
    const mergedBranding = { ...(existing.branding_settings || {}), ...(data.branding_settings || {}) };

    await dbPool.query(
      `UPDATE company_profiles SET
        company_name = COALESCE(?, company_name),
        legal_name = ?, display_name = ?, short_name = ?, registration_number = ?, company_type = ?,
        business_description = ?, website_url = ?, established_date = ?,
        primary_email = ?, secondary_email = ?, phone = ?, alternate_phone = ?, whatsapp_number = ?, fax_number = ?,
        support_email = ?, contact_person = ?, contact_designation = ?,
        country = ?, country_code = ?, state = ?, state_code = ?, city = ?, area = ?,
        street_address = ?, building_name = ?, postal_code = ?,
        tax_details = ?, branding_settings = ?, updated_by = ?
      WHERE profile_id = ?`,
      [
        data.company_name ?? existing.company_name,
        data.legal_name ?? existing.legal_name ?? null,
        data.display_name ?? existing.display_name ?? null,
        data.short_name ?? existing.short_name ?? null,
        data.registration_number ?? existing.registration_number ?? null,
        data.company_type ?? existing.company_type ?? null,
        data.business_description ?? existing.business_description ?? null,
        data.website_url ?? existing.website_url ?? null,
        data.established_date ? String(data.established_date).slice(0, 10) : (existing.established_date ? String(existing.established_date).slice(0, 10) : null),
        data.primary_email ?? existing.primary_email ?? null,
        data.secondary_email ?? existing.secondary_email ?? null,
        data.phone ?? existing.phone ?? null,
        data.alternate_phone ?? existing.alternate_phone ?? null,
        data.whatsapp_number ?? existing.whatsapp_number ?? null,
        data.fax_number ?? existing.fax_number ?? null,
        data.support_email ?? existing.support_email ?? null,
        data.contact_person ?? existing.contact_person ?? null,
        data.contact_designation ?? existing.contact_designation ?? null,
        data.country ?? existing.country ?? 'India',
        data.country_code ?? existing.country_code ?? 'IN',
        data.state ?? existing.state ?? null,
        data.state_code ?? existing.state_code ?? null,
        data.city ?? existing.city ?? null,
        data.area ?? existing.area ?? null,
        data.street_address ?? existing.street_address ?? null,
        data.building_name ?? existing.building_name ?? null,
        data.postal_code ?? existing.postal_code ?? null,
        JSON.stringify(mergedTax),
        JSON.stringify(mergedBranding),
        userId || null,
        existing.profile_id,
      ]
    );

    const updated = (await this.getActiveProfile())!;
    await this.syncToSystemSettings(updated, userId);
    return updated;
  }

  /** Keep legacy system_settings ('company_profile' group) synchronized */
  static async syncToSystemSettings(profile: Partial<CompanyProfileRecord>, userId?: number): Promise<void> {
    const tax = profile.tax_details || {};
    const pairs: Record<string, string> = {
      company_name: profile.company_name || '',
      legal_name: profile.legal_name || '',
      email: profile.primary_email || '',
      phone: profile.phone || '',
      address: [profile.building_name, profile.street_address, profile.area].filter(Boolean).join(', '),
      city: profile.city || '',
      state: profile.state || '',
      pincode: profile.postal_code || '',
      country: profile.country || '',
      company_country_code: profile.country_code || '',
      gst_number: tax.gstin || tax.tax_reg_number || tax.vat_number || '',
      pan_number: tax.pan || '',
      cin_number: tax.cin || '',
    };
    for (const [k, v] of Object.entries(pairs)) {
      if (v !== undefined) {
        await dbPool.query(
          `INSERT INTO system_settings (setting_key, setting_value, setting_group, description, updated_by)
           VALUES (?, ?, 'company_profile', ?, ?)
           ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_by = VALUES(updated_by)`,
          [k, String(v), `Company Profile: ${k}`, userId || null]
        ).catch(() => {});
      }
    }
  }

  // ── LOCATIONS / BRANCHES ──────────────────────────────────────────────────
  static async getLocations(onlyActive = false): Promise<CompanyLocationRecord[]> {
    const sql = onlyActive
      ? `SELECT * FROM company_locations WHERE status = 'active' ORDER BY is_default DESC, location_id ASC`
      : `SELECT * FROM company_locations ORDER BY is_default DESC, location_id ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql);
    return rows.map((r) => ({
      ...r,
      tax_details: parseJson(r.tax_details, {}),
      bank_details: parseJson(r.bank_details, {}),
      branding_overrides: parseJson(r.branding_overrides, {}),
      assigned_user_ids: parseJson(r.assigned_user_ids, []),
      is_default: Boolean(r.is_default),
    })) as unknown as CompanyLocationRecord[];
  }

  static async createLocation(data: Partial<CompanyLocationRecord>, userId?: number): Promise<CompanyLocationRecord> {
    const profile = await this.getActiveProfile();
    const companyId = data.company_id || profile?.profile_id || 1;
    if (data.is_default) {
      await dbPool.query(`UPDATE company_locations SET is_default = 0 WHERE company_id = ?`, [companyId]);
    }
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO company_locations (
        company_id, location_name, location_code, email, phone, contact_person,
        address, country, country_code, state, city, postal_code,
        tax_details, bank_details, branding_overrides, currency_code, timezone,
        assigned_user_ids, is_default, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.location_name || 'New Branch',
        data.location_code || `BR-${Date.now().toString().slice(-4)}`,
        data.email || null,
        data.phone || null,
        data.contact_person || null,
        data.address || null,
        data.country || null,
        data.country_code || null,
        data.state || null,
        data.city || null,
        data.postal_code || null,
        JSON.stringify(data.tax_details || {}),
        JSON.stringify(data.bank_details || {}),
        JSON.stringify(data.branding_overrides || {}),
        data.currency_code || 'INR',
        data.timezone || 'Asia/Kolkata',
        JSON.stringify(data.assigned_user_ids || []),
        data.is_default ? 1 : 0,
        data.status || 'active',
        userId || null,
      ]
    );
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM company_locations WHERE location_id = ?`, [res.insertId]);
    const r = rows[0];
    return {
      ...r,
      tax_details: parseJson(r.tax_details, {}),
      bank_details: parseJson(r.bank_details, {}),
      branding_overrides: parseJson(r.branding_overrides, {}),
      assigned_user_ids: parseJson(r.assigned_user_ids, []),
      is_default: Boolean(r.is_default),
    } as unknown as CompanyLocationRecord;
  }

  static async updateLocation(locationId: number, data: Partial<CompanyLocationRecord>, userId?: number): Promise<CompanyLocationRecord | null> {
    if (data.is_default) {
      await dbPool.query(`UPDATE company_locations SET is_default = 0 WHERE location_id != ?`, [locationId]);
    }
    const fields: string[] = [];
    const params: any[] = [];
    for (const f of ['location_name', 'location_code', 'email', 'phone', 'contact_person', 'address', 'country', 'country_code', 'state', 'city', 'postal_code', 'currency_code', 'timezone', 'status']) {
      if ((data as any)[f] !== undefined) {
        fields.push(`${f} = ?`);
        params.push((data as any)[f]);
      }
    }
    for (const jf of ['tax_details', 'bank_details', 'branding_overrides', 'assigned_user_ids']) {
      if ((data as any)[jf] !== undefined) {
        fields.push(`${jf} = ?`);
        params.push(JSON.stringify((data as any)[jf]));
      }
    }
    if (data.is_default !== undefined) {
      fields.push('is_default = ?');
      params.push(data.is_default ? 1 : 0);
    }
    if (userId) {
      fields.push('updated_by = ?');
      params.push(userId);
    }
    if (fields.length > 0) {
      params.push(locationId);
      await dbPool.query(`UPDATE company_locations SET ${fields.join(', ')} WHERE location_id = ?`, params);
    }
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM company_locations WHERE location_id = ?`, [locationId]);
    if (!rows.length) return null;
    const r = rows[0];
    return {
      ...r,
      tax_details: parseJson(r.tax_details, {}),
      bank_details: parseJson(r.bank_details, {}),
      branding_overrides: parseJson(r.branding_overrides, {}),
      assigned_user_ids: parseJson(r.assigned_user_ids, []),
      is_default: Boolean(r.is_default),
    } as unknown as CompanyLocationRecord;
  }

  // ── BANK ACCOUNTS ─────────────────────────────────────────────────────────
  static async getBankAccounts(onlyActive = false): Promise<CompanyBankAccountRecord[]> {
    const sql = onlyActive
      ? `SELECT * FROM company_bank_accounts WHERE status = 'active' ORDER BY is_default DESC, bank_account_id ASC`
      : `SELECT * FROM company_bank_accounts ORDER BY is_default DESC, bank_account_id ASC`;
    const [rows] = await dbPool.query<RowDataPacket[]>(sql);
    return rows.map((r) => ({ ...r, is_default: Boolean(r.is_default) })) as CompanyBankAccountRecord[];
  }

  static async createBankAccount(data: Partial<CompanyBankAccountRecord>, userId?: number): Promise<CompanyBankAccountRecord> {
    const profile = await this.getActiveProfile();
    const companyId = data.company_id || profile?.profile_id || 1;
    if (data.is_default) {
      await dbPool.query(`UPDATE company_bank_accounts SET is_default = 0 WHERE company_id = ?`, [companyId]);
    }
    const [res] = await dbPool.query<ResultSetHeader>(
      `INSERT INTO company_bank_accounts (
        company_id, location_id, bank_name, account_holder, account_number,
        ifsc_code, swift_code, iban, branch_name, bank_address, payment_instructions,
        is_default, status, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        companyId,
        data.location_id || null,
        data.bank_name || '',
        data.account_holder || '',
        data.account_number || '',
        data.ifsc_code || null,
        data.swift_code || null,
        data.iban || null,
        data.branch_name || null,
        data.bank_address || null,
        data.payment_instructions || null,
        data.is_default ? 1 : 0,
        data.status || 'active',
        userId || null,
      ]
    );
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM company_bank_accounts WHERE bank_account_id = ?`, [res.insertId]);
    return { ...rows[0], is_default: Boolean(rows[0].is_default) } as CompanyBankAccountRecord;
  }

  static async updateBankAccount(id: number, data: Partial<CompanyBankAccountRecord>, userId?: number): Promise<CompanyBankAccountRecord | null> {
    if (data.is_default) {
      await dbPool.query(`UPDATE company_bank_accounts SET is_default = 0 WHERE bank_account_id != ?`, [id]);
    }
    const fields: string[] = [];
    const params: any[] = [];
    for (const f of ['location_id', 'bank_name', 'account_holder', 'account_number', 'ifsc_code', 'swift_code', 'iban', 'branch_name', 'bank_address', 'payment_instructions', 'status']) {
      if ((data as any)[f] !== undefined) {
        fields.push(`${f} = ?`);
        params.push((data as any)[f]);
      }
    }
    if (data.is_default !== undefined) {
      fields.push('is_default = ?');
      params.push(data.is_default ? 1 : 0);
    }
    if (userId) {
      fields.push('updated_by = ?');
      params.push(userId);
    }
    if (fields.length > 0) {
      params.push(id);
      await dbPool.query(`UPDATE company_bank_accounts SET ${fields.join(', ')} WHERE bank_account_id = ?`, params);
    }
    const [rows] = await dbPool.query<RowDataPacket[]>(`SELECT * FROM company_bank_accounts WHERE bank_account_id = ?`, [id]);
    return rows.length ? ({ ...rows[0], is_default: Boolean(rows[0].is_default) } as CompanyBankAccountRecord) : null;
  }

  // ── RESOLVED CONTEXT (PROJECT / BRANCH -> FALLBACK TO MAIN COMPANY) ──────
  static async getResolvedContext(options?: {
    projectId?: number | null;
    locationId?: number | null;
    bankAccountId?: number | null;
    includeBanking?: boolean;
  }): Promise<ResolvedCompanyContext> {
    const company: CompanyProfileRecord = (await this.getActiveProfile()) || {
      profile_id: 0,
      company_name: 'PMS Construction & Engineering',
      legal_name: 'PMS Construction Private Limited',
      display_name: 'PMS Construction & Engineering',
      tax_details: {},
      branding_settings: {},
      is_default: true,
      status: 'active',
    };

    let targetLocationId = options?.locationId ? Number(options.locationId) : null;
    if (!targetLocationId && options?.projectId) {
      const [pRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT company_location_id FROM projects WHERE project_id = ? LIMIT 1`,
        [options.projectId]
      ).catch(() => [[] as RowDataPacket[]]);
      if (pRows.length && pRows[0].company_location_id) {
        targetLocationId = Number(pRows[0].company_location_id);
      }
    }

    let branch: CompanyLocationRecord | null = null;
    if (targetLocationId) {
      const [lRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM company_locations WHERE location_id = ? AND status = 'active' LIMIT 1`,
        [targetLocationId]
      );
      if (lRows.length) {
        branch = {
          ...lRows[0],
          tax_details: parseJson(lRows[0].tax_details, {}),
          bank_details: parseJson(lRows[0].bank_details, {}),
          branding_overrides: parseJson(lRows[0].branding_overrides, {}),
          assigned_user_ids: parseJson(lRows[0].assigned_user_ids, []),
          is_default: Boolean(lRows[0].is_default),
        } as unknown as CompanyLocationRecord;
      }
    }
    if (!branch) {
      const [defRows] = await dbPool.query<RowDataPacket[]>(
        `SELECT * FROM company_locations WHERE status = 'active' ORDER BY is_default DESC, location_id ASC LIMIT 1`
      );
      if (defRows.length) {
        branch = {
          ...defRows[0],
          tax_details: parseJson(defRows[0].tax_details, {}),
          bank_details: parseJson(defRows[0].bank_details, {}),
          branding_overrides: parseJson(defRows[0].branding_overrides, {}),
          assigned_user_ids: parseJson(defRows[0].assigned_user_ids, []),
          is_default: Boolean(defRows[0].is_default),
        } as unknown as CompanyLocationRecord;
      }
    }

    let bank: CompanyBankAccountRecord | null = null;
    if (options?.includeBanking !== false) {
      if (options?.bankAccountId) {
        const [bRows] = await dbPool.query<RowDataPacket[]>(
          `SELECT * FROM company_bank_accounts WHERE bank_account_id = ? AND status = 'active' LIMIT 1`,
          [options.bankAccountId]
        );
        if (bRows.length) bank = { ...bRows[0], is_default: Boolean(bRows[0].is_default) } as CompanyBankAccountRecord;
      }
      if (!bank && branch) {
        const [bRows] = await dbPool.query<RowDataPacket[]>(
          `SELECT * FROM company_bank_accounts WHERE location_id = ? AND status = 'active' ORDER BY is_default DESC LIMIT 1`,
          [branch.location_id]
        );
        if (bRows.length) bank = { ...bRows[0], is_default: Boolean(bRows[0].is_default) } as CompanyBankAccountRecord;
      }
      if (!bank) {
        const [bRows] = await dbPool.query<RowDataPacket[]>(
          `SELECT * FROM company_bank_accounts WHERE status = 'active' ORDER BY is_default DESC, bank_account_id ASC LIMIT 1`
        );
        if (bRows.length) bank = { ...bRows[0], is_default: Boolean(bRows[0].is_default) } as CompanyBankAccountRecord;
      }
    }

    const cTax = company.tax_details || {};
    const bTax = branch?.tax_details || {};
    const cBrand = company.branding_settings || {};
    const bBrand = branch?.branding_overrides || {};

    const mainAddress = [company.building_name, company.street_address, company.area].filter(Boolean).join(', ');
    const effAddress = branch?.address?.trim() || mainAddress || '';
    const effCity = branch?.city?.trim() || company.city || '';
    const effState = branch?.state?.trim() || company.state || '';
    const effCountry = branch?.country?.trim() || company.country || 'India';
    const effPostal = branch?.postal_code?.trim() || company.postal_code || '';
    const fullAddress = [effAddress, effCity, effState, effPostal, effCountry].filter(Boolean).join(', ');

    const effective = {
      company_name: company.display_name || company.company_name || 'PMS Construction',
      legal_name: company.legal_name || company.company_name || '',
      display_name: company.display_name || company.company_name || '',
      short_name: company.short_name || '',
      website_url: company.website_url || '',
      email: branch?.email?.trim() || company.primary_email || '',
      support_email: company.support_email || company.primary_email || '',
      phone: branch?.phone?.trim() || company.phone || '',
      contact_person: branch?.contact_person?.trim() || company.contact_person || '',
      address: effAddress,
      city: effCity,
      state: effState,
      country: effCountry,
      country_code: branch?.country_code?.trim() || company.country_code || 'IN',
      postal_code: effPostal,
      full_address: fullAddress,
      gstin: bTax.gstin || cTax.gstin || '',
      pan: bTax.pan || cTax.pan || '',
      cin: bTax.cin || cTax.cin || '',
      vat_number: bTax.vat_number || cTax.vat_number || '',
      tax_reg_number: bTax.tax_reg_number || cTax.tax_reg_number || bTax.gstin || cTax.gstin || bTax.vat_number || cTax.vat_number || '',
      registration_number: company.registration_number || cTax.cin || '',
      branch_name: branch?.location_name || '',
      branch_code: branch?.location_code || '',
      main_logo: bBrand.branch_logo || cBrand.main_logo || '',
      light_logo: cBrand.light_logo || cBrand.main_logo || '',
      dark_logo: cBrand.dark_logo || cBrand.main_logo || '',
      invoice_logo: cBrand.invoice_logo || bBrand.branch_logo || cBrand.main_logo || '',
      letterhead_logo: cBrand.letterhead_logo || cBrand.main_logo || '',
      watermark_logo: cBrand.watermark_logo || '',
      digital_signature: cBrand.digital_signature || '',
      company_stamp: cBrand.company_stamp || '',
      primary_color: cBrand.primary_color || '#1e3a8a',
      secondary_color: cBrand.secondary_color || '#3b82f6',
      accent_color: cBrand.accent_color || '#eff6ff',
      header_color: cBrand.header_color || cBrand.primary_color || '#1e3a8a',
      footer_color: cBrand.footer_color || '#f8fafc',
      default_font: cBrand.default_font || 'Helvetica',
    };

    const flatProfile: Record<string, string> = {
      company_name: effective.company_name,
      legal_name: effective.legal_name,
      email: effective.email,
      phone: effective.phone,
      address: effective.address,
      city: effective.city,
      state: effective.state,
      pincode: effective.postal_code,
      country: effective.country,
      company_country_code: effective.country_code,
      gst_number: effective.tax_reg_number,
      pan_number: effective.pan,
      cin_number: effective.cin,
      website_url: effective.website_url,
      branch_name: effective.branch_name,
      branch_code: effective.branch_code,
      company_logo_base64: effective.main_logo,
    };

    return {
      company,
      branch,
      bank,
      branding: { ...cBrand, ...bBrand },
      effective,
      flatProfile,
    };
  }

  static resolvePlaceholders(text: string | null | undefined, ctx: ResolvedCompanyContext): string {
    if (!text) return '';
    const e = ctx.effective;
    const b = ctx.branch;
    const bk = ctx.bank;
    const map: Record<string, string> = {
      '{{company.name}}': e.company_name,
      '{{company.legal_name}}': e.legal_name,
      '{{company.display_name}}': e.display_name,
      '{{company.logo}}': e.main_logo,
      '{{company.email}}': e.email,
      '{{company.phone}}': e.phone,
      '{{company.website}}': e.website_url,
      '{{company.address}}': e.full_address || e.address,
      '{{company.city}}': e.city,
      '{{company.state}}': e.state,
      '{{company.country}}': e.country,
      '{{company.postal_code}}': e.postal_code,
      '{{company.gstin}}': e.gstin,
      '{{company.pan}}': e.pan,
      '{{company.registration_number}}': e.registration_number,
      '{{branch.name}}': b?.location_name || '',
      '{{branch.code}}': b?.location_code || '',
      '{{branch.email}}': e.email,
      '{{branch.phone}}': e.phone,
      '{{branch.address}}': e.address,
      '{{branch.city}}': e.city,
      '{{branch.state}}': e.state,
      '{{branch.country}}': e.country,
      '{{branch.tax_number}}': e.tax_reg_number,
      '{{bank.name}}': bk?.bank_name || '',
      '{{bank.account_holder}}': bk?.account_holder || '',
      '{{bank.account_number}}': bk?.account_number || '',
      '{{bank.ifsc}}': bk?.ifsc_code || '',
      '{{bank.swift}}': bk?.swift_code || '',
      '{{bank.iban}}': bk?.iban || '',
    };
    let result = text;
    for (const [token, val] of Object.entries(map)) {
      result = result.split(token).join(val || '');
    }
    return result;
  }

  // ── DOCUMENT SNAPSHOTS (IMMUTABLE HISTORICAL PRESERVATION) ────────────────
  static async saveDocumentSnapshot(
    documentType: string,
    documentId: number,
    ctx: ResolvedCompanyContext,
    templateSnapshot?: any,
    pdfReference?: string
  ): Promise<void> {
    await dbPool.query(
      `INSERT INTO document_company_snapshots (
        document_type, document_id, company_profile_snapshot, location_snapshot,
        bank_snapshot, branding_snapshot, template_snapshot, pdf_reference
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        company_profile_snapshot = VALUES(company_profile_snapshot),
        location_snapshot = VALUES(location_snapshot),
        bank_snapshot = VALUES(bank_snapshot),
        branding_snapshot = VALUES(branding_snapshot),
        template_snapshot = COALESCE(VALUES(template_snapshot), template_snapshot),
        pdf_reference = COALESCE(VALUES(pdf_reference), pdf_reference)`,
      [
        documentType,
        documentId,
        JSON.stringify({ ...ctx.company, effective: ctx.effective }),
        JSON.stringify(ctx.branch || null),
        JSON.stringify(ctx.bank || null),
        JSON.stringify(ctx.branding || {}),
        templateSnapshot ? JSON.stringify(templateSnapshot) : null,
        pdfReference || null,
      ]
    );
  }

  static async getDocumentSnapshot(documentType: string, documentId: number): Promise<ResolvedCompanyContext | null> {
    const [rows] = await dbPool.query<RowDataPacket[]>(
      `SELECT * FROM document_company_snapshots WHERE document_type = ? AND document_id = ? LIMIT 1`,
      [documentType, documentId]
    );
    if (!rows.length) return null;
    const r = rows[0];
    const compSnap = parseJson<any>(r.company_profile_snapshot, {});
    const branchSnap = parseJson<any>(r.location_snapshot, null);
    const bankSnap = parseJson<any>(r.bank_snapshot, null);
    const brandSnap = parseJson<any>(r.branding_snapshot, {});
    const effective = compSnap.effective || {};
    return {
      company: compSnap,
      branch: branchSnap,
      bank: bankSnap,
      branding: brandSnap,
      effective,
      flatProfile: {
        company_name: effective.company_name || compSnap.company_name || '',
        legal_name: effective.legal_name || compSnap.legal_name || '',
        email: effective.email || compSnap.primary_email || '',
        phone: effective.phone || compSnap.phone || '',
        address: effective.address || '',
        city: effective.city || '',
        state: effective.state || '',
        pincode: effective.postal_code || '',
        country: effective.country || '',
        gst_number: effective.tax_reg_number || effective.gstin || '',
        pan_number: effective.pan || '',
        cin_number: effective.cin || '',
        company_logo_base64: effective.main_logo || '',
      },
    };
  }
}
