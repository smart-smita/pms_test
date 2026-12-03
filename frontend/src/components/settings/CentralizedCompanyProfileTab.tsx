import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { Button } from '../common/Button';
import { FormInput } from '../forms/FormInput';
import { Badge } from '../common/Badge';
import { CountrySelect } from '../common/i18n/CountrySelect';
import { showSuccess, showError } from '../../utils/toast';
import {
  Building2,
  Phone,
  MapPin,
  FileText,
  Landmark,
  Palette,
  GitBranch,
  Plus,
  Edit,
  CheckCircle2,
  Upload,
  X,
} from 'lucide-react';

interface CompanyProfileData {
  profile_id?: number;
  company_name: string;
  legal_name: string;
  display_name: string;
  short_name: string;
  registration_number: string;
  company_type: string;
  business_description: string;
  website_url: string;
  established_date: string;
  primary_email: string;
  secondary_email: string;
  phone: string;
  alternate_phone: string;
  whatsapp_number: string;
  fax_number: string;
  support_email: string;
  contact_person: string;
  contact_designation: string;
  country: string;
  country_code: string;
  state: string;
  state_code: string;
  city: string;
  area: string;
  street_address: string;
  building_name: string;
  postal_code: string;
  tax_details: Record<string, string>;
  branding_settings: Record<string, string>;
}

interface BranchLocation {
  location_id?: number;
  location_name: string;
  location_code: string;
  email: string;
  phone: string;
  contact_person: string;
  address: string;
  country: string;
  country_code: string;
  state: string;
  city: string;
  postal_code: string;
  tax_details: Record<string, string>;
  branding_overrides: Record<string, string>;
  currency_code: string;
  timezone: string;
  is_default: boolean;
  status: 'active' | 'inactive';
}

interface BankAccount {
  bank_account_id?: number;
  location_id?: number | null;
  bank_name: string;
  account_holder: string;
  account_number: string;
  ifsc_code: string;
  swift_code: string;
  iban: string;
  branch_name: string;
  bank_address: string;
  payment_instructions: string;
  is_default: boolean;
  status: 'active' | 'inactive';
}

const emptyProfile = (): CompanyProfileData => ({
  company_name: '',
  legal_name: '',
  display_name: '',
  short_name: '',
  registration_number: '',
  company_type: 'Private Limited',
  business_description: '',
  website_url: '',
  established_date: '',
  primary_email: '',
  secondary_email: '',
  phone: '',
  alternate_phone: '',
  whatsapp_number: '',
  fax_number: '',
  support_email: '',
  contact_person: '',
  contact_designation: '',
  country: 'India',
  country_code: 'IN',
  state: '',
  state_code: '',
  city: '',
  area: '',
  street_address: '',
  building_name: '',
  postal_code: '',
  tax_details: { gstin: '', pan: '', cin: '', state_code: '', vat_number: '', tax_reg_number: '', business_reg_number: '' },
  branding_settings: {
    primary_color: '#1e3a8a',
    secondary_color: '#3b82f6',
    accent_color: '#eff6ff',
    header_color: '#1e3a8a',
    footer_color: '#f8fafc',
    default_font: 'Helvetica',
    main_logo: '',
    light_logo: '',
    dark_logo: '',
    invoice_logo: '',
    letterhead_logo: '',
    watermark_logo: '',
    digital_signature: '',
    company_stamp: '',
  },
});

export const CentralizedCompanyProfileTab: React.FC = () => {
  const [subTab, setSubTab] = useState<'basic' | 'contact' | 'address' | 'tax' | 'branding' | 'banking' | 'branches'>('basic');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [profile, setProfile] = useState<CompanyProfileData>(emptyProfile());
  const [locations, setLocations] = useState<BranchLocation[]>([]);
  const [bankAccounts, setBankAccounts] = useState<BankAccount[]>([]);

  // Branch inline form
  const [editingBranch, setEditingBranch] = useState<BranchLocation | null>(null);
  const [showBranchForm, setShowBranchForm] = useState(false);

  // Bank inline form
  const [editingBank, setEditingBank] = useState<BankAccount | null>(null);
  const [showBankForm, setShowBankForm] = useState(false);

  const loadAll = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>('/company-profile');
      if (res.success && res.data) {
        if (res.data.profile) {
          const p = res.data.profile;
          setProfile({
            ...emptyProfile(),
            ...p,
            established_date: p.established_date ? String(p.established_date).slice(0, 10) : '',
            tax_details: { ...emptyProfile().tax_details, ...(p.tax_details || {}) },
            branding_settings: { ...emptyProfile().branding_settings, ...(p.branding_settings || {}) },
          });
        }
        if (Array.isArray(res.data.locations)) setLocations(res.data.locations);
        if (Array.isArray(res.data.bankAccounts)) setBankAccounts(res.data.bankAccounts);
      }
    } catch {
      showError('Failed to load centralized company profile');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile.company_name.trim()) return showError('Company Name is required');
    setSaving(true);
    try {
      const res = await apiRequest('/company-profile', {
        method: 'PUT',
        body: JSON.stringify(profile),
      });
      if (res.success) {
        showSuccess('Centralized Company Profile updated across all PMS modules');
        loadAll();
      } else {
        showError(res.message || 'Failed to update company profile');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = (file: File | undefined, onDone: (dataUrl: string) => void) => {
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      return showError('Image must be under 2 MB');
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onDone(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBranch?.location_name?.trim()) return showError('Location Name is required');
    const res = editingBranch.location_id
      ? await apiRequest(`/company-profile/locations/${editingBranch.location_id}`, {
        method: 'PUT',
        body: JSON.stringify(editingBranch),
      })
      : await apiRequest('/company-profile/locations', {
        method: 'POST',
        body: JSON.stringify(editingBranch),
      });
    if (res.success) {
      showSuccess(editingBranch.location_id ? 'Branch updated' : 'Branch created');
      setShowBranchForm(false);
      setEditingBranch(null);
      loadAll();
    } else {
      showError(res.message || 'Failed to save branch');
    }
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingBank?.bank_name?.trim() || !editingBank?.account_number?.trim()) {
      return showError('Bank Name and Account Number are required');
    }
    const res = editingBank.bank_account_id
      ? await apiRequest(`/company-profile/bank-accounts/${editingBank.bank_account_id}`, {
        method: 'PUT',
        body: JSON.stringify(editingBank),
      })
      : await apiRequest('/company-profile/bank-accounts', {
        method: 'POST',
        body: JSON.stringify(editingBank),
      });
    if (res.success) {
      showSuccess(editingBank.bank_account_id ? 'Bank account updated' : 'Bank account added');
      setShowBankForm(false);
      setEditingBank(null);
      loadAll();
    } else {
      showError(res.message || 'Failed to save bank account');
    }
  };

  if (loading) {
    return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading centralized company profile...</div>;
  }

  const isIndia = (profile.country_code || 'IN').toUpperCase() === 'IN';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Centralized Company Profile & Dynamic Document Branding
          </h3>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
            Configure your organization details once — automatically used across Quotations, Invoices, Demands, Receipts, Site Surveys, and Purchase Orders.
          </p>
        </div>
      </div>

      {/* Sub-Navigation Pills */}
      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.75rem' }}>
        {[
          { id: 'basic', label: 'A. Basic Info', icon: Building2 },
          { id: 'contact', label: 'B. Contact', icon: Phone },
          { id: 'address', label: 'C. Registered Address', icon: MapPin },
          { id: 'tax', label: 'D. Tax & Registration', icon: FileText },
          { id: 'branding', label: 'F. Branding & Logos', icon: Palette },
          { id: 'banking', label: `E. Bank Accounts (${bankAccounts.length})`, icon: Landmark },
          { id: 'branches', label: `Branches / Locations (${locations.length})`, icon: GitBranch },
        ].map((t) => {
          const Icon = t.icon;
          const active = subTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as any)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.45rem 0.85rem',
                borderRadius: '8px',
                border: active ? '1px solid var(--primary)' : '1px solid var(--border-color)',
                background: active ? 'var(--primary)' : 'var(--bg-card)',
                color: active ? '#fff' : 'var(--text-primary)',
                fontSize: '0.8rem',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              <Icon size={14} /> {t.label}
            </button>
          );
        })}
      </div>

      {/* PROFILE FORM SECTIONS (A, B, C, D, F) */}
      {['basic', 'contact', 'address', 'tax', 'branding'].includes(subTab) && (
        <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
          {subTab === 'basic' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <FormInput label="Company Name *" required value={profile.company_name} onChange={(e) => setProfile({ ...profile, company_name: e.target.value })} placeholder="e.g. ABC Construction Pvt. Ltd." />
              <FormInput label="Legal Company Name" value={profile.legal_name} onChange={(e) => setProfile({ ...profile, legal_name: e.target.value })} placeholder="Registered legal entity name" />
              <FormInput label="Display Name (on Documents)" value={profile.display_name} onChange={(e) => setProfile({ ...profile, display_name: e.target.value })} />
              <FormInput label="Company Short Name / Code" value={profile.short_name} onChange={(e) => setProfile({ ...profile, short_name: e.target.value })} placeholder="e.g. ABC" />
              <FormInput label="Company Registration Number" value={profile.registration_number} onChange={(e) => setProfile({ ...profile, registration_number: e.target.value })} />
              <FormInput label="Company Type" value={profile.company_type} onChange={(e) => setProfile({ ...profile, company_type: e.target.value })} placeholder="Private Limited / LLC / LLP" />
              <FormInput label="Website URL" value={profile.website_url} onChange={(e) => setProfile({ ...profile, website_url: e.target.value })} placeholder="https://example.com" />
              <FormInput label="Established Date" type="date" value={profile.established_date} onChange={(e) => setProfile({ ...profile, established_date: e.target.value })} />
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Business Description / Tagline</label>
                <textarea className="form-input" rows={2} value={profile.business_description} onChange={(e) => setProfile({ ...profile, business_description: e.target.value })} placeholder="Engineering, Procurement & Construction Services..." />
              </div>
            </div>
          )}

          {subTab === 'contact' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <FormInput label="Primary Email *" type="email" value={profile.primary_email} onChange={(e) => setProfile({ ...profile, primary_email: e.target.value })} />
              <FormInput label="Secondary Email" type="email" value={profile.secondary_email} onChange={(e) => setProfile({ ...profile, secondary_email: e.target.value })} />
              <FormInput label="Support / Billing Email" type="email" value={profile.support_email} onChange={(e) => setProfile({ ...profile, support_email: e.target.value })} />
              <FormInput label="Official Phone Number" value={profile.phone} onChange={(e) => setProfile({ ...profile, phone: e.target.value })} />
              <FormInput label="Alternate Phone Number" value={profile.alternate_phone} onChange={(e) => setProfile({ ...profile, alternate_phone: e.target.value })} />
              <FormInput label="WhatsApp Number" value={profile.whatsapp_number} onChange={(e) => setProfile({ ...profile, whatsapp_number: e.target.value })} />
              <FormInput label="Fax Number" value={profile.fax_number} onChange={(e) => setProfile({ ...profile, fax_number: e.target.value })} />
              <FormInput label="Primary Contact Person" value={profile.contact_person} onChange={(e) => setProfile({ ...profile, contact_person: e.target.value })} />
              <FormInput label="Contact Designation" value={profile.contact_designation} onChange={(e) => setProfile({ ...profile, contact_designation: e.target.value })} />
            </div>
          )}

          {subTab === 'address' && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <CountrySelect
                  value={profile.country_code || 'IN'}
                  onChange={(code, cfg) => setProfile({ ...profile, country_code: code, country: cfg.country_name })}
                  label="Registered Country"
                  required
                />
              </div>
              <FormInput label="State / Province" value={profile.state} onChange={(e) => setProfile({ ...profile, state: e.target.value })} />
              <FormInput label="City" value={profile.city} onChange={(e) => setProfile({ ...profile, city: e.target.value })} />
              <FormInput label="Area / Locality" value={profile.area} onChange={(e) => setProfile({ ...profile, area: e.target.value })} />
              <FormInput label="Building Name / Floor" value={profile.building_name} onChange={(e) => setProfile({ ...profile, building_name: e.target.value })} />
              <FormInput label="Street Address" value={profile.street_address} onChange={(e) => setProfile({ ...profile, street_address: e.target.value })} />
              <FormInput label="Postal / ZIP Code" value={profile.postal_code} onChange={(e) => setProfile({ ...profile, postal_code: e.target.value })} />
            </div>
          )}

          {subTab === 'tax' && (
            <div style={{ background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                Showing statutory registration fields for <strong>{profile.country || 'India'} ({profile.country_code || 'IN'})</strong>. Change country in the Registered Address tab.
              </div>
              {isIndia ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <FormInput label="GSTIN" value={profile.tax_details?.gstin || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, gstin: e.target.value.toUpperCase() } })} placeholder="27AAACH1234F1Z5" />
                  <FormInput label="PAN" value={profile.tax_details?.pan || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, pan: e.target.value.toUpperCase() } })} placeholder="AAACH1234F" />
                  <FormInput label="CIN" value={profile.tax_details?.cin || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, cin: e.target.value.toUpperCase() } })} />
                  <FormInput label="GST State Code" value={profile.tax_details?.state_code || profile.state_code || ''} onChange={(e) => setProfile({ ...profile, state_code: e.target.value, tax_details: { ...profile.tax_details, state_code: e.target.value } })} placeholder="27" />
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
                  <FormInput label="Tax Registration Number / TRN" value={profile.tax_details?.tax_reg_number || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, tax_reg_number: e.target.value } })} />
                  <FormInput label="VAT Number" value={profile.tax_details?.vat_number || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, vat_number: e.target.value } })} />
                  <FormInput label="Business Registration Number" value={profile.tax_details?.business_reg_number || ''} onChange={(e) => setProfile({ ...profile, tax_details: { ...profile.tax_details, business_reg_number: e.target.value } })} />
                </div>
              )}
            </div>
          )}

          {subTab === 'branding' && (
            <div style={{ background: 'var(--bg-primary)', padding: '1.25rem', borderRadius: '10px', border: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.85rem' }}>
                {[
                  { k: 'primary_color', l: 'Primary Brand' },
                  { k: 'secondary_color', l: 'Secondary' },
                  { k: 'accent_color', l: 'Accent' },
                  { k: 'header_color', l: 'Header Color' },
                  { k: 'footer_color', l: 'Footer Color' },
                ].map((c) => (
                  <div key={c.k}>
                    <label style={{ fontSize: '0.76rem', fontWeight: 600 }}>{c.l}</label>
                    <input type="color" className="form-input" style={{ height: '34px', padding: '2px' }} value={profile.branding_settings?.[c.k] || '#1e3a8a'} onChange={(e) => setProfile({ ...profile, branding_settings: { ...profile.branding_settings, [c.k]: e.target.value } })} />
                  </div>
                ))}
                <div>
                  <label style={{ fontSize: '0.76rem', fontWeight: 600 }}>Default Font</label>
                  <select className="form-input" value={profile.branding_settings?.default_font || 'Helvetica'} onChange={(e) => setProfile({ ...profile, branding_settings: { ...profile.branding_settings, default_font: e.target.value } })}>
                    <option value="Helvetica">Helvetica</option>
                    <option value="Times-Roman">Times New Roman</option>
                    <option value="Courier">Courier</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '0.85rem' }}>
                {[
                  { k: 'main_logo', l: 'Main Logo' },
                  { k: 'light_logo', l: 'Light Background Logo' },
                  { k: 'dark_logo', l: 'Dark Background Logo' },
                  { k: 'invoice_logo', l: 'Invoice Logo' },
                  { k: 'letterhead_logo', l: 'Letterhead Logo' },
                  { k: 'watermark_logo', l: 'Watermark Logo' },
                  { k: 'digital_signature', l: 'Digital Signature' },
                  { k: 'company_stamp', l: 'Company Stamp / Seal' },
                ].map((asset) => {
                  const val = profile.branding_settings?.[asset.k] || '';
                  return (
                    <div key={asset.k} style={{ border: '1px dashed var(--border-color)', borderRadius: '8px', padding: '0.65rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                      <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>{asset.l}</div>
                      <div style={{ height: '56px', background: asset.k === 'dark_logo' ? '#0f172a' : '#f8fafc', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                        {val ? <img src={val} alt={asset.l} style={{ maxHeight: '48px', maxWidth: '100%', objectFit: 'contain' }} /> : <span style={{ fontSize: '0.72rem', color: '#94a3b8' }}>Not uploaded</span>}
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem' }}>
                        <label style={{ flex: 1, textAlign: 'center', cursor: 'pointer', padding: '0.35rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.74rem', fontWeight: 600 }}>
                          <Upload size={12} style={{ verticalAlign: 'middle', marginRight: '4px' }} /> Upload
                          <input type="file" accept="image/*" hidden onChange={(e) => handleImageUpload(e.target.files?.[0], (url) => setProfile({ ...profile, branding_settings: { ...profile.branding_settings, [asset.k]: url } }))} />
                        </label>
                        {val && (
                          <Button type="button" variant="secondary" onClick={() => setProfile({ ...profile, branding_settings: { ...profile.branding_settings, [asset.k]: '' } })}>
                            <X size={12} />
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button type="submit" variant="primary" disabled={saving}>
              <CheckCircle2 size={15} /> {saving ? 'Saving...' : 'Save Company Profile'}
            </Button>
          </div>
        </form>
      )}

      {/* SECTION E: BANKING INFORMATION */}
      {subTab === 'banking' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Manage multiple bank accounts and select defaults for invoices & receipts.</div>
            <Button
              variant="primary"
              onClick={() => {
                setEditingBank({
                  bank_name: '',
                  account_holder: profile.company_name || '',
                  account_number: '',
                  ifsc_code: '',
                  swift_code: '',
                  iban: '',
                  branch_name: '',
                  bank_address: '',
                  payment_instructions: '',
                  location_id: null,
                  is_default: bankAccounts.length === 0,
                  status: 'active',
                });
                setShowBankForm(true);
              }}
            >
              <Plus size={14} /> Add Bank Account
            </Button>
          </div>

          {showBankForm && editingBank && (
            <form onSubmit={handleSaveBank} style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{editingBank.bank_account_id ? 'Edit Bank Account' : 'New Bank Account'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <FormInput label="Bank Name *" required value={editingBank.bank_name} onChange={(e) => setEditingBank({ ...editingBank, bank_name: e.target.value })} />
                <FormInput label="Account Holder Name *" required value={editingBank.account_holder} onChange={(e) => setEditingBank({ ...editingBank, account_holder: e.target.value })} />
                <FormInput label="Account Number *" required value={editingBank.account_number} onChange={(e) => setEditingBank({ ...editingBank, account_number: e.target.value })} />
                <FormInput label="IFSC Code" value={editingBank.ifsc_code} onChange={(e) => setEditingBank({ ...editingBank, ifsc_code: e.target.value.toUpperCase() })} />
                <FormInput label="SWIFT Code" value={editingBank.swift_code} onChange={(e) => setEditingBank({ ...editingBank, swift_code: e.target.value.toUpperCase() })} />
                <FormInput label="IBAN" value={editingBank.iban} onChange={(e) => setEditingBank({ ...editingBank, iban: e.target.value.toUpperCase() })} />
                <FormInput label="Branch Name" value={editingBank.branch_name} onChange={(e) => setEditingBank({ ...editingBank, branch_name: e.target.value })} />
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Linked Company Branch (Optional)</label>
                  <select className="form-input" value={editingBank.location_id || ''} onChange={(e) => setEditingBank({ ...editingBank, location_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">All Branches (Main Company)</option>
                    {locations.map((l) => <option key={l.location_id} value={l.location_id}>{l.location_name}</option>)}
                  </select>
                </div>
              </div>
              <FormInput label="Payment Instructions" value={editingBank.payment_instructions} onChange={(e) => setEditingBank({ ...editingBank, payment_instructions: e.target.value })} placeholder="Quote invoice number in NEFT/RTGS remarks" />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem' }}>
                  <input type="checkbox" checked={editingBank.is_default} onChange={(e) => setEditingBank({ ...editingBank, is_default: e.target.checked })} />
                  Default Bank Account
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Button type="button" variant="secondary" onClick={() => setShowBankForm(false)}>Cancel</Button>
                  <Button type="submit" variant="primary">Save Bank Account</Button>
                </div>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '0.85rem' }}>
            {bankAccounts.map((b) => (
              <div key={b.bank_account_id} style={{ background: 'var(--bg-primary)', border: `1px solid ${b.is_default ? 'var(--primary)' : 'var(--border-color)'}`, borderRadius: '10px', padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <strong>{b.bank_name}</strong>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    {b.is_default && <Badge variant="success">Default</Badge>}
                    <Badge variant={b.status === 'active' ? 'info' : 'warning'}>{b.status}</Badge>
                  </div>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>{b.account_holder} • A/C: <strong>{b.account_number}</strong></div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {[b.ifsc_code && `IFSC: ${b.ifsc_code}`, b.swift_code && `SWIFT: ${b.swift_code}`, b.iban && `IBAN: ${b.iban}`].filter(Boolean).join(' • ')}
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem' }}>
                  <Button variant="secondary" onClick={() => { setEditingBank(b); setShowBankForm(true); }}><Edit size={13} /> Edit</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SECTION G: BRANCHES / LOCATIONS */}
      {subTab === 'branches' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Branches inherit the main company profile and override only branch-specific address, contact, or tax details.
            </div>
            <Button
              variant="primary"
              onClick={() => {
                setEditingBranch({
                  location_name: '',
                  location_code: '',
                  email: '',
                  phone: '',
                  contact_person: '',
                  address: '',
                  country: profile.country || 'India',
                  country_code: profile.country_code || 'IN',
                  state: '',
                  city: '',
                  postal_code: '',
                  tax_details: { gstin: '', tax_reg_number: '' },
                  branding_overrides: { branch_logo: '' },
                  currency_code: 'INR',
                  timezone: 'Asia/Kolkata',
                  is_default: locations.length === 0,
                  status: 'active',
                });
                setShowBranchForm(true);
              }}
            >
              <Plus size={14} /> Add Branch / Location
            </Button>
          </div>

          {showBranchForm && editingBranch && (
            <form onSubmit={handleSaveBranch} style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: '10px', border: '1px solid var(--primary)', display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>{editingBranch.location_id ? `Edit Branch: ${editingBranch.location_name}` : 'New Company Branch / Location'}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.75rem' }}>
                <FormInput label="Location Name *" required value={editingBranch.location_name} onChange={(e) => setEditingBranch({ ...editingBranch, location_name: e.target.value })} placeholder="e.g. Pune Head Office" />
                <FormInput label="Location Code" value={editingBranch.location_code} onChange={(e) => setEditingBranch({ ...editingBranch, location_code: e.target.value.toUpperCase() })} placeholder="e.g. PNQ-01" />
                <FormInput label="Branch Email (override)" value={editingBranch.email || ''} onChange={(e) => setEditingBranch({ ...editingBranch, email: e.target.value })} />
                <FormInput label="Branch Phone (override)" value={editingBranch.phone || ''} onChange={(e) => setEditingBranch({ ...editingBranch, phone: e.target.value })} />
                <FormInput label="Branch Contact Person" value={editingBranch.contact_person || ''} onChange={(e) => setEditingBranch({ ...editingBranch, contact_person: e.target.value })} />
                <FormInput label="City" value={editingBranch.city || ''} onChange={(e) => setEditingBranch({ ...editingBranch, city: e.target.value })} />
                <FormInput label="State" value={editingBranch.state || ''} onChange={(e) => setEditingBranch({ ...editingBranch, state: e.target.value })} />
                <FormInput label="Postal Code" value={editingBranch.postal_code || ''} onChange={(e) => setEditingBranch({ ...editingBranch, postal_code: e.target.value })} />
                <FormInput label="Branch GSTIN / Tax ID (override)" value={editingBranch.tax_details?.gstin || editingBranch.tax_details?.tax_reg_number || ''} onChange={(e) => setEditingBranch({ ...editingBranch, tax_details: { ...editingBranch.tax_details, gstin: e.target.value.toUpperCase(), tax_reg_number: e.target.value.toUpperCase() } })} />
                <FormInput label="Default Currency" value={editingBranch.currency_code || 'INR'} onChange={(e) => setEditingBranch({ ...editingBranch, currency_code: e.target.value.toUpperCase() })} />
                <FormInput label="Timezone" value={editingBranch.timezone || 'Asia/Kolkata'} onChange={(e) => setEditingBranch({ ...editingBranch, timezone: e.target.value })} />
                <div>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Status</label>
                  <select className="form-input" value={editingBranch.status} onChange={(e) => setEditingBranch({ ...editingBranch, status: e.target.value as any })}>
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>
              </div>
              <FormInput label="Branch Street Address (override)" value={editingBranch.address || ''} onChange={(e) => setEditingBranch({ ...editingBranch, address: e.target.value })} />
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem' }}>
                  <input type="checkbox" checked={editingBranch.is_default} onChange={(e) => setEditingBranch({ ...editingBranch, is_default: e.target.checked })} />
                  Set as Default Head Office
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <Button type="button" variant="secondary" onClick={() => setShowBranchForm(false)}>Cancel</Button>
                  <Button type="submit" variant="primary">Save Branch</Button>
                </div>
              </div>
            </form>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '0.85rem' }}>
            {locations.map((loc) => (
              <div key={loc.location_id} style={{ background: 'var(--bg-primary)', border: `1px solid ${loc.is_default ? 'var(--primary)' : 'var(--border-color)'}`, borderRadius: '10px', padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <strong>{loc.location_name}</strong>
                    <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '0.4rem' }}>({loc.location_code})</span>
                  </div>
                  <div style={{ display: 'flex', gap: '0.3rem' }}>
                    {loc.is_default && <Badge variant="success">Default</Badge>}
                    <Badge variant={loc.status === 'active' ? 'info' : 'warning'}>{loc.status}</Badge>
                  </div>
                </div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                  {[loc.address, loc.city, loc.state, loc.postal_code].filter(Boolean).join(', ') || 'Inherits main company address'}
                </div>
                <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                  {[loc.email || 'Main Email', loc.phone || 'Main Phone', loc.tax_details?.gstin ? `Tax: ${loc.tax_details.gstin}` : null].filter(Boolean).join(' • ')}
                </div>
                <div style={{ display: 'flex', gap: '0.4rem', marginTop: '0.35rem' }}>
                  <Button variant="secondary" onClick={() => { setEditingBranch(loc); setShowBranchForm(true); }}><Edit size={13} /> Edit</Button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};