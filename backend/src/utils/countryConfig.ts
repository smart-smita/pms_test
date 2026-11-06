/**
 * Centralized Country & Internationalization (i18n) Configuration Engine
 * Provides scalable, country-aware metadata, address structures, statutory tax labels,
 * phone formatting, and validation rules for India and all international jurisdictions.
 */

export interface CountryConfig {
  country_id: number;
  country_code: string; // ISO 3166-1 alpha-2
  country_name: string;
  phone_code: string; // Dialing prefix, e.g. +91
  currency_code: string;
  currency_symbol: string;
  flag_emoji: string;
  
  // Statutory & Tax Configuration
  tax_id_label: string;
  tax_id_placeholder: string;
  tax_id_regex?: RegExp | null;
  tax_id_help?: string;
  
  business_reg_label: string;
  business_reg_placeholder: string;
  business_reg_regex?: RegExp | null;
  business_reg_help?: string;

  // Address Configuration
  state_label: string;
  has_predefined_states: boolean;
  postal_code_label: string;
  postal_code_placeholder: string;
  postal_code_regex?: RegExp | null;
  address_format: 'india' | 'usa' | 'uk' | 'uae' | 'gulf' | 'canada' | 'europe' | 'standard';

  // Banking Configuration
  bank_code_label: string; // IFSC, Routing Number, Sort Code, SWIFT
  bank_code_placeholder: string;
  bank_code_regex?: RegExp | null;
  requires_swift: boolean;
  requires_iban: boolean;

  // Formatting
  number_format: 'indian' | 'international';
  date_format: string;
}

export const COUNTRIES_CONFIG: Record<string, CountryConfig> = {
  IN: {
    country_id: 1,
    country_code: 'IN',
    country_name: 'India',
    phone_code: '+91',
    currency_code: 'INR',
    currency_symbol: '₹',
    flag_emoji: '🇮🇳',
    tax_id_label: 'GSTIN Number',
    tax_id_placeholder: '15-digit GSTIN (e.g. 27AAACH1234F1Z5)',
    tax_id_regex: /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
    tax_id_help: '15-character Goods & Services Tax Identification Number',
    business_reg_label: 'PAN Number',
    business_reg_placeholder: '10-digit PAN (e.g. AAACH1234F)',
    business_reg_regex: /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/,
    business_reg_help: '10-character Permanent Account Number',
    state_label: 'State',
    has_predefined_states: true,
    postal_code_label: 'PIN Code',
    postal_code_placeholder: 'e.g. 400051 (6 digits)',
    postal_code_regex: /^[1-9][0-9]{5}$/,
    address_format: 'india',
    bank_code_label: 'IFSC Code',
    bank_code_placeholder: 'e.g. HDFC0001234 (11 characters)',
    bank_code_regex: /^[A-Z]{4}0[A-Z0-9]{6}$/,
    requires_swift: false,
    requires_iban: false,
    number_format: 'indian',
    date_format: 'DD/MM/YYYY',
  },
  US: {
    country_id: 9,
    country_code: 'US',
    country_name: 'United States',
    phone_code: '+1',
    currency_code: 'USD',
    currency_symbol: '$',
    flag_emoji: '🇺🇸',
    tax_id_label: 'EIN / Federal Tax ID',
    tax_id_placeholder: '9-digit EIN (e.g. 12-3456789)',
    tax_id_regex: /^[0-9]{2}-?[0-9]{7}$/,
    tax_id_help: 'Employer Identification Number (Federal Tax ID)',
    business_reg_label: 'State Business ID / Corporate ID',
    business_reg_placeholder: 'State-issued Entity / Filing Number',
    business_reg_regex: null,
    business_reg_help: 'State Corporate Registration or Filing ID',
    state_label: 'State',
    has_predefined_states: true,
    postal_code_label: 'ZIP Code',
    postal_code_placeholder: 'e.g. 90210 or 10001-1234',
    postal_code_regex: /^[0-9]{5}(-[0-9]{4})?$/,
    address_format: 'usa',
    bank_code_label: 'Routing Number (ABA)',
    bank_code_placeholder: '9-digit ABA Routing Number',
    bank_code_regex: /^[0-9]{9}$/,
    requires_swift: true,
    requires_iban: false,
    number_format: 'international',
    date_format: 'MM/DD/YYYY',
  },
  GB: {
    country_id: 8,
    country_code: 'GB',
    country_name: 'United Kingdom',
    phone_code: '+44',
    currency_code: 'GBP',
    currency_symbol: '£',
    flag_emoji: '🇬🇧',
    tax_id_label: 'VAT Registration Number',
    tax_id_placeholder: 'e.g. GB123456789 or 9 digits',
    tax_id_regex: /^(GB)?([0-9]{9}([0-9]{3})?|[A-Z]{2}[0-9]{3})$/,
    tax_id_help: 'HM Revenue & Customs VAT Number',
    business_reg_label: 'Company Registration Number (CRN)',
    business_reg_placeholder: '8-character Companies House CRN',
    business_reg_regex: /^([0-9]{8}|[A-Z]{2}[0-9]{6})$/,
    business_reg_help: 'Companies House Registration Number',
    state_label: 'County / Region',
    has_predefined_states: true,
    postal_code_label: 'Postcode',
    postal_code_placeholder: 'e.g. SW1A 1AA or EC1A 1BB',
    postal_code_regex: /^[A-Z]{1,2}[0-9][A-Z0-9]? ?[0-9][A-Z]{2}$/i,
    address_format: 'uk',
    bank_code_label: 'Sort Code',
    bank_code_placeholder: '6-digit Sort Code (e.g. 20-00-00)',
    bank_code_regex: /^[0-9]{2}-?[0-9]{2}-?[0-9]{2}$/,
    requires_swift: true,
    requires_iban: true,
    number_format: 'international',
    date_format: 'DD/MM/YYYY',
  },
  AE: {
    country_id: 2,
    country_code: 'AE',
    country_name: 'United Arab Emirates',
    phone_code: '+971',
    currency_code: 'AED',
    currency_symbol: 'AED',
    flag_emoji: '🇦🇪',
    tax_id_label: 'Tax Registration Number (TRN)',
    tax_id_placeholder: '15-digit TRN (e.g. 100123456700003)',
    tax_id_regex: /^100[0-9]{12}$/,
    tax_id_help: 'Federal Tax Authority (FTA) 15-digit TRN',
    business_reg_label: 'Trade License Number',
    business_reg_placeholder: 'DED / Freezone Trade License No',
    business_reg_regex: null,
    business_reg_help: 'Commercial / Economic Department Trade License',
    state_label: 'Emirate',
    has_predefined_states: true,
    postal_code_label: 'P.O. Box / Postal Code',
    postal_code_placeholder: 'e.g. P.O. Box 12345',
    postal_code_regex: null,
    address_format: 'uae',
    bank_code_label: 'SWIFT / BIC Code',
    bank_code_placeholder: '8 or 11 character SWIFT code',
    bank_code_regex: /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/,
    requires_swift: true,
    requires_iban: true,
    number_format: 'international',
    date_format: 'DD/MM/YYYY',
  },
  SA: {
    country_id: 3,
    country_code: 'SA',
    country_name: 'Saudi Arabia',
    phone_code: '+966',
    currency_code: 'SAR',
    currency_symbol: 'SAR',
    flag_emoji: '🇸🇦',
    tax_id_label: 'VAT Account Number (ZATCA)',
    tax_id_placeholder: '15-digit VAT number (e.g. 300123456700003)',
    tax_id_regex: /^3[0-9]{13}3$/,
    tax_id_help: 'ZATCA 15-digit Tax Number starting and ending with 3',
    business_reg_label: 'Commercial Registration (CR) No',
    business_reg_placeholder: '10-digit Commercial Registration No',
    business_reg_regex: /^[0-9]{10}$/,
    business_reg_help: 'Ministry of Commerce 10-digit CR Number',
    state_label: 'Province / Region',
    has_predefined_states: true,
    postal_code_label: 'Postal Code',
    postal_code_placeholder: '5-digit Postal Code',
    postal_code_regex: /^[0-9]{5}$/,
    address_format: 'gulf',
    bank_code_label: 'SWIFT / BIC Code',
    bank_code_placeholder: '8 or 11 character SWIFT code',
    bank_code_regex: /^[A-Z]{4}[A-Z]{2}[A-Z0-9]{2}([A-Z0-9]{3})?$/,
    requires_swift: true,
    requires_iban: true,
    number_format: 'international',
    date_format: 'DD/MM/YYYY',
  },
  CA: {
    country_id: 17,
    country_code: 'CA',
    country_name: 'Canada',
    phone_code: '+1',
    currency_code: 'CAD',
    currency_symbol: 'C$',
    flag_emoji: '🇨🇦',
    tax_id_label: 'GST/HST Number',
    tax_id_placeholder: '9-digit Business No (e.g. 123456789 RT 0001)',
    tax_id_regex: /^[0-9]{9}(RT[0-9]{4})?$/i,
    tax_id_help: 'CRA Business Number with RT program identifier',
    business_reg_label: 'Corporation / Business ID',
    business_reg_placeholder: 'Provincial / Federal Corporation Number',
    business_reg_regex: null,
    business_reg_help: 'Federal or Provincial Corporate Filing No',
    state_label: 'Province / Territory',
    has_predefined_states: true,
    postal_code_label: 'Postal Code',
    postal_code_placeholder: 'e.g. K1A 0B1 (A1A 1A1)',
    postal_code_regex: /^[A-Z][0-9][A-Z] ?[0-9][A-Z][0-9]$/i,
    address_format: 'canada',
    bank_code_label: 'Transit & Institution Number',
    bank_code_placeholder: 'e.g. 12345-001 (Transit + Institution)',
    bank_code_regex: null,
    requires_swift: true,
    requires_iban: false,
    number_format: 'international',
    date_format: 'YYYY-MM-DD',
  },
  AU: {
    country_id: 11,
    country_code: 'AU',
    country_name: 'Australia',
    phone_code: '+61',
    currency_code: 'AUD',
    currency_symbol: 'A$',
    flag_emoji: '🇦🇺',
    tax_id_label: 'ABN / ACN Number',
    tax_id_placeholder: '11-digit ABN or 9-digit ACN',
    tax_id_regex: /^([0-9]{11}|[0-9]{9})$/,
    tax_id_help: 'Australian Business Number or Company Number',
    business_reg_label: 'Business Registration / ASIC No',
    business_reg_placeholder: 'ASIC Registration Number',
    business_reg_regex: null,
    business_reg_help: 'ASIC Registered Body Number',
    state_label: 'State / Territory',
    has_predefined_states: true,
    postal_code_label: 'Postcode',
    postal_code_placeholder: 'e.g. 2000 (4 digits)',
    postal_code_regex: /^[0-9]{4}$/,
    address_format: 'standard',
    bank_code_label: 'BSB Number',
    bank_code_placeholder: '6-digit BSB (e.g. 123-456)',
    bank_code_regex: /^[0-9]{3}-?[0-9]{3}$/,
    requires_swift: true,
    requires_iban: false,
    number_format: 'international',
    date_format: 'DD/MM/YYYY',
  },
  SG: {
    country_id: 10,
    country_code: 'SG',
    country_name: 'Singapore',
    phone_code: '+65',
    currency_code: 'SGD',
    currency_symbol: 'S$',
    flag_emoji: '🇸🇬',
    tax_id_label: 'GST Registration Number',
    tax_id_placeholder: 'e.g. M99999999X',
    tax_id_regex: null,
    tax_id_help: 'Inland Revenue Authority of Singapore (IRAS) GST No',
    business_reg_label: 'Unique Entity Number (UEN)',
    business_reg_placeholder: 'e.g. 200812345M',
    business_reg_regex: /^([0-9]{9}[A-Z]|[A-Z0-9]{10})$/i,
    business_reg_help: 'Accounting and Corporate Regulatory Authority UEN',
    state_label: 'Region / District',
    has_predefined_states: false,
    postal_code_label: 'Postal Code',
    postal_code_placeholder: '6 digits (e.g. 048623)',
    postal_code_regex: /^[0-9]{6}$/,
    address_format: 'standard',
    bank_code_label: 'Bank & Branch Code',
    bank_code_placeholder: 'e.g. 7171-001',
    bank_code_regex: null,
    requires_swift: true,
    requires_iban: false,
    number_format: 'international',
    date_format: 'DD/MM/YYYY',
  },
  DE: {
    country_id: 18,
    country_code: 'DE',
    country_name: 'Germany',
    phone_code: '+49',
    currency_code: 'EUR',
    currency_symbol: '€',
    flag_emoji: '🇩🇪',
    tax_id_label: 'USt-IdNr (VAT ID)',
    tax_id_placeholder: 'e.g. DE123456789',
    tax_id_regex: /^DE[0-9]{9}$/,
    tax_id_help: 'Umsatzsteuer-Identifikationsnummer',
    business_reg_label: 'Handelsregister Number (HRB / HRA)',
    business_reg_placeholder: 'e.g. HRB 12345',
    business_reg_regex: null,
    business_reg_help: 'Commercial Register Court and Number',
    state_label: 'Federal State (Bundesland)',
    has_predefined_states: true,
    postal_code_label: 'Postleitzahl (PLZ)',
    postal_code_placeholder: '5 digits (e.g. 10115)',
    postal_code_regex: /^[0-9]{5}$/,
    address_format: 'europe',
    bank_code_label: 'Bankleitzahl (BLZ) / BIC',
    bank_code_placeholder: '8-digit BLZ or SWIFT/BIC',
    bank_code_regex: null,
    requires_swift: true,
    requires_iban: true,
    number_format: 'international',
    date_format: 'DD.MM.YYYY',
  },
};

/**
 * Standard generic fallback for any other country code
 */
export function getGenericCountryConfig(countryCode: string, countryName?: string, phoneCode?: string): CountryConfig {
  const code = (countryCode || 'XX').toUpperCase();
  return {
    country_id: 999,
    country_code: code,
    country_name: countryName || code,
    phone_code: phoneCode || '+1',
    currency_code: 'USD',
    currency_symbol: '$',
    flag_emoji: '🌐',
    tax_id_label: 'Tax Identification Number (TIN / VAT)',
    tax_id_placeholder: 'National or commercial tax number',
    tax_id_regex: null,
    tax_id_help: 'Applicable business tax registration number',
    business_reg_label: 'Business / Company Registration No',
    business_reg_placeholder: 'Official commercial registry identifier',
    business_reg_regex: null,
    business_reg_help: 'Commercial registry or legal registration number',
    state_label: 'State / Province / Region',
    has_predefined_states: false,
    postal_code_label: 'Postal / ZIP Code',
    postal_code_placeholder: 'Postal code',
    postal_code_regex: null,
    address_format: 'standard',
    bank_code_label: 'SWIFT / BIC / Bank Code',
    bank_code_placeholder: 'Bank clearing or SWIFT code',
    bank_code_regex: null,
    requires_swift: true,
    requires_iban: true,
    number_format: 'international',
    date_format: 'YYYY-MM-DD',
  };
}

/**
 * Resolve country config by code (IN, US) or ID (1, 9)
 */
export function getCountryConfig(countryCodeOrId?: string | number | null): CountryConfig {
  if (!countryCodeOrId) return COUNTRIES_CONFIG.IN;

  const key = String(countryCodeOrId).trim().toUpperCase();

  // Try direct code lookup
  if (COUNTRIES_CONFIG[key]) {
    return COUNTRIES_CONFIG[key];
  }

  // Try numeric ID lookup
  const numId = Number(countryCodeOrId);
  if (!isNaN(numId)) {
    for (const c of Object.values(COUNTRIES_CONFIG)) {
      if (c.country_id === numId) return c;
    }
  }

  return getGenericCountryConfig(key);
}

/**
 * Normalize and format phone number into E.164 (+[code][number])
 */
export function formatToE164(phone: string, defaultCountryCode: string = 'IN'): string {
  if (!phone) return '';
  const clean = phone.replace(/[^\d+]/g, '').trim();
  if (clean.startsWith('+')) return clean;

  const config = getCountryConfig(defaultCountryCode);
  const prefix = config.phone_code.replace('+', '');

  if (clean.startsWith(prefix)) {
    return `+${clean}`;
  }

  return `${config.phone_code}${clean}`;
}

/**
 * International & Indian Number to Words converter
 */
export function numberToWords(amount: number, currencyCode: string = 'INR'): string {
  if (isNaN(amount) || amount === 0) return 'Zero';

  const isIndian = currencyCode.toUpperCase() === 'INR';
  const units = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  function convertTwoDigits(n: number): string {
    if (n === 0) return '';
    if (n < 10) return units[n];
    if (n < 20) return teens[n - 10];
    const unit = n % 10;
    return `${tens[Math.floor(n / 10)]}${unit ? ' ' + units[unit] : ''}`;
  }

  function convertThreeDigits(n: number): string {
    const hundred = Math.floor(n / 100);
    const rest = n % 100;
    let res = '';
    if (hundred > 0) res += `${units[hundred]} Hundred`;
    if (rest > 0) res += `${res ? ' and ' : ''}${convertTwoDigits(rest)}`;
    return res;
  }

  const [intPart, decPart] = Math.abs(amount).toFixed(2).split('.');
  let num = parseInt(intPart, 10);

  if (isIndian) {
    // Indian numbering: Crores, Lakhs, Thousands, Hundreds
    const crore = Math.floor(num / 10000000);
    num %= 10000000;
    const lakh = Math.floor(num / 100000);
    num %= 100000;
    const thousand = Math.floor(num / 1000);
    const remainder = num % 1000;

    const parts: string[] = [];
    if (crore > 0) parts.push(`${convertTwoDigits(crore)} Crore`);
    if (lakh > 0) parts.push(`${convertTwoDigits(lakh)} Lakh`);
    if (thousand > 0) parts.push(`${convertTwoDigits(thousand)} Thousand`);
    if (remainder > 0) parts.push(convertThreeDigits(remainder));

    let str = parts.join(' ') || 'Zero';
    const dec = parseInt(decPart, 10);
    if (dec > 0) {
      str += ` and ${convertTwoDigits(dec)} Paise`;
    }
    return str + ' Only';
  } else {
    // International numbering: Billions, Millions, Thousands, Ones
    const billion = Math.floor(num / 1000000000);
    num %= 1000000000;
    const million = Math.floor(num / 1000000);
    num %= 1000000;
    const thousand = Math.floor(num / 1000);
    const remainder = num % 1000;

    const parts: string[] = [];
    if (billion > 0) parts.push(`${convertThreeDigits(billion)} Billion`);
    if (million > 0) parts.push(`${convertThreeDigits(million)} Million`);
    if (thousand > 0) parts.push(`${convertThreeDigits(thousand)} Thousand`);
    if (remainder > 0) parts.push(convertThreeDigits(remainder));

    let str = parts.join(' ') || 'Zero';
    const dec = parseInt(decPart, 10);
    if (dec > 0) {
      str += ` and ${convertTwoDigits(dec)} Cents`;
    }
    return str + ' Only';
  }
}

