import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { FormInput } from '../components/forms/FormInput';
import { Button } from '../components/common/Button';
import {
  Save, Key, User as UserIcon, Sliders, Building2, Globe,
  FileText, Bell, Mail, Eye, EyeOff, Lock, AlertCircle, ShieldCheck, Send
} from 'lucide-react';
import { showSuccess, showError } from '../utils/toast';
import { parseApiErrors } from '../services/api';
import { WorkCategorySettings } from './WorkCategorySettings';
import { CountrySelect } from '../components/common/i18n';
import { getCountryConfig, CountryConfig } from '../utils/countryConfig';
import { CentralizedCompanyProfileTab } from '../components/settings/CentralizedCompanyProfileTab';
import { TerminologyManagementTab } from '../components/settings/TerminologyManagementTab';
import { RolePermissionManagementTab } from '../components/settings/RolePermissionManagementTab';
import { SocialLoginSettingsTab } from '../components/settings/SocialLoginSettingsTab';

interface SettingsProps {
  initialTab?: 'profile' | 'security' | 'project-config' | 'company' | 'terminology' | 'notifications' | 'email' | 'roles' | 'social-login';
}

export const Settings: React.FC<SettingsProps> = ({ initialTab }) => {
  const { user, hasPermission } = useAuth();
  const isSuperAdmin =
    String(user?.role_name || '').toLowerCase() === 'super admin' ||
    String(user?.role_name || '').toLowerCase() === 'superadmin' ||
    (Array.isArray(user?.permissions) && user.permissions.includes('*'));
  const canManageRoles = isSuperAdmin || hasPermission('role.manage') || hasPermission('permission.manage');

  // Super Admin defaults to project-config/company; other roles (Admin, Manager, Employee) only have access to personal settings (Profile & Security) and authorized Role Management
  const [activeTab, setActiveTab] = useState<'profile' | 'security' | 'project-config' | 'company' | 'terminology' | 'notifications' | 'email' | 'roles' | 'social-login'>(
    initialTab || (isSuperAdmin ? 'project-config' : 'profile')
  );

  // Profile Information State
  const [name, setName] = useState(user?.name || '');
  const [profileErrors, setProfileErrors] = useState<Record<string, string>>({});
  const [isSubmittingProfile, setIsSubmittingProfile] = useState(false);

  // Change Password State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [passwordErrors, setPasswordErrors] = useState<Record<string, string>>({});
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);

  // Company Profile State (Super Admin Only)
  const [companyCountryConfig, setCompanyCountryConfig] = useState<CountryConfig>(getCountryConfig('IN'));
  const [companyData, setCompanyData] = useState({
    company_name: '',
    legal_name: '',
    gst_number: '',
    pan_number: '',
    cin_number: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    pincode: '',
    country: 'India',
    country_code: 'IN',
    currency_code: 'INR',
    financial_year_start: '04-01',
    date_format: 'DD/MM/YYYY',
    timezone: 'Asia/Kolkata',
  });
  const [companyErrors, setCompanyErrors] = useState<Record<string, string>>({});
  const [isLoadingCompany, setIsLoadingCompany] = useState(false);
  const [isSubmittingCompany, setIsSubmittingCompany] = useState(false);

  // Email / SMTP State (Super Admin Only)
  const [emailData, setEmailData] = useState({
    email_enabled: '1',
    smtp_host: '',
    smtp_port: '465',
    smtp_user: '',
    smtp_pass: '',
    smtp_encryption: 'ssl',
    from_name: 'PMS ERP',
    smtp_from_email: '',
    smtp_reply_to: '',
  });
  const [emailErrors, setEmailErrors] = useState<Record<string, string>>({});
  const [isSubmittingEmail, setIsSubmittingEmail] = useState(false);
  const [showSmtpPassword, setShowSmtpPassword] = useState(false);
  const [testEmailAddress, setTestEmailAddress] = useState('smita.tikone@unitglo.com');
  const [isTestingConnection, setIsTestingConnection] = useState(false);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string; latency_ms?: number } | null>(null);

  // Notification / Cron State (Super Admin Only)
  const [systemConfig, setSystemConfig] = useState({
    cron_enabled: '1',
    cron_payment_reminder: '0 10 * * 1',
    cron_timesheet_reminder: '0 9 * * 1',
  });
  const [isSubmittingSystem, setIsSubmittingSystem] = useState(false);

  // Load Company Profile if Super Admin
  useEffect(() => {
    if (isSuperAdmin) {
      setIsLoadingCompany(true);
      apiRequest<Record<string, string>>('/settings/company')
        .then((res) => {
          if (res.success && res.data) {
            setCompanyData((prev) => ({ ...prev, ...res.data }));
            const cCode = res.data.country_code || (res.data.country === 'India' ? 'IN' : 'IN');
            setCompanyCountryConfig(getCountryConfig(cCode));
          }
          setIsLoadingCompany(false);
        })
        .catch(() => setIsLoadingCompany(false));
    }
  }, [isSuperAdmin]);

  // Load Email / System Config if Super Admin
  useEffect(() => {
    if (isSuperAdmin && activeTab === 'email') {
      apiRequest<Record<string, string>>('/settings/email').then((res) => {
        if (res.success && res.data) {
          setEmailData((prev) => ({ ...prev, ...res.data }));
        }
      });
    }
    if (isSuperAdmin && activeTab === 'notifications') {
      apiRequest<Record<string, string>>('/settings/system-config').then((res) => {
        if (res.success && res.data) {
          setSystemConfig((prev) => ({ ...prev, ...res.data }));
        }
      });
    }
  }, [isSuperAdmin, activeTab]);

  const handleCompanyCountryChange = (code: string, config: CountryConfig) => {
    setCompanyCountryConfig(config);
    setCompanyData((prev) => ({
      ...prev,
      country: config.country_name,
      country_code: code,
      currency_code: config.currency_code,
      date_format: config.date_format,
    }));
  };

  // 1. Company Profile Validation & Submit
  const handleUpdateCompany = async (e: React.FormEvent) => {
    e.preventDefault();
    setCompanyErrors({});
    const errs: Record<string, string> = {};

    if (!companyData.company_name?.trim()) errs.company_name = 'Trading / Brand Name is required';
    if (!companyData.legal_name?.trim()) errs.legal_name = 'Registered Legal Entity Name is required';
    if (!companyData.email?.trim()) {
      errs.email = 'Corporate Email is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(companyData.email.trim())) {
      errs.email = 'Please provide a valid corporate email address';
    }
    if (!companyData.phone?.trim()) {
      errs.phone = 'Corporate Phone is required';
    } else if (companyData.phone.replace(/[^0-9]/g, '').length < 7) {
      errs.phone = 'Phone must contain at least 7 digits';
    }
    if (!companyData.address?.trim()) errs.address = 'Office Address is required';
    if (!companyData.city?.trim()) errs.city = 'City is required';
    if (!companyData.state?.trim()) errs.state = 'State is required';
    if (!companyData.pincode?.trim()) errs.pincode = 'Postal / Zip code is required';
    if (!companyData.currency_code?.trim()) errs.currency_code = 'Operating Currency is required';
    if (!companyData.gst_number?.trim()) errs.gst_number = `${companyCountryConfig.tax_id_label} is required`;
    if (!companyData.pan_number?.trim()) errs.pan_number = `${companyCountryConfig.business_reg_label} is required`;

    if (Object.keys(errs).length > 0) {
      setCompanyErrors(errs);
      showError('Please correct the highlighted validation errors');
      return;
    }

    setIsSubmittingCompany(true);
    const res = await apiRequest('/settings/company', {
      method: 'PUT',
      body: JSON.stringify(companyData),
    });
    setIsSubmittingCompany(false);
    if (res.success) {
      showSuccess('Company profile and statutory configuration updated successfully!');
    } else {
      showError(res.message || 'Failed to update company settings');
    }
  };

  // 2. Profile Information Validation & Submit
  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileErrors({});
    if (!name?.trim()) {
      setProfileErrors({ name: 'Full Name is required' });
      showError('Full Name is required');
      return;
    }
    if (name.trim().length < 2) {
      setProfileErrors({ name: 'Full Name must be at least 2 characters' });
      showError('Full Name must be at least 2 characters');
      return;
    }

    setIsSubmittingProfile(true);
    const res = await apiRequest('/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ name: name.trim() }),
    });
    setIsSubmittingProfile(false);
    if (res.success) {
      showSuccess('Profile updated successfully! Please re-login to reflect changes in current session.');
    } else {
      if (res.errors) setProfileErrors(parseApiErrors(res.errors));
      showError(res.message || 'Failed to update profile');
    }
  };

  // 3. Change Password Validation & Submit
  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordErrors({});
    const errs: Record<string, string> = {};

    if (!currentPassword) {
      errs.currentPassword = 'Current password is required';
    }
    if (!newPassword) {
      errs.newPassword = 'New password is required';
    } else if (newPassword.length < 6) {
      errs.newPassword = 'New password must be at least 6 characters';
    } else if (newPassword === currentPassword) {
      errs.newPassword = 'New password cannot be the same as your current password';
    }

    if (!confirmPassword) {
      errs.confirmPassword = 'Confirm password is required';
    } else if (newPassword !== confirmPassword) {
      errs.confirmPassword = 'New passwords do not match';
    }

    if (Object.keys(errs).length > 0) {
      setPasswordErrors(errs);
      showError('Please correct the highlighted password errors');
      return;
    }

    setIsSubmittingPassword(true);
    const res = await apiRequest('/auth/password', {
      method: 'PUT',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
    setIsSubmittingPassword(false);
    if (res.success) {
      showSuccess('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } else {
      if (res.errors) setPasswordErrors(parseApiErrors(res.errors));
      showError(res.message || 'Failed to update password');
    }
  };

  // 4. Email & SMTP Configuration Validation & Submit
  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailErrors({});
    const errs: Record<string, string> = {};
    if (!emailData.smtp_host?.trim()) errs.smtp_host = 'SMTP Host is required';
    const portNum = Number(emailData.smtp_port);
    if (!emailData.smtp_port || isNaN(portNum) || portNum < 1 || portNum > 65535) {
      errs.smtp_port = 'Valid SMTP Port is required (e.g. 465, 587)';
    }
    if (!emailData.smtp_from_email?.trim()) {
      errs.smtp_from_email = 'Default From Email Address is required';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailData.smtp_from_email.trim())) {
      errs.smtp_from_email = 'Please provide a valid from email address';
    }

    if (Object.keys(errs).length > 0) {
      setEmailErrors(errs);
      showError('Please correct the highlighted email settings errors');
      return;
    }

    setIsSubmittingEmail(true);
    const res = await apiRequest('/settings/email', {
      method: 'PUT',
      body: JSON.stringify(emailData),
    });
    setIsSubmittingEmail(false);
    if (res.success) {
      showSuccess('Email & SMTP configuration updated successfully!');
    } else {
      showError(res.message || 'Failed to update email settings');
    }
  };

  const handleTestConnection = async () => {
    setIsTestingConnection(true);
    setTestResult(null);
    try {
      const res = await apiRequest<{ latency_ms: number; details: any }>('/settings/email/test-connection', {
        method: 'POST',
      });
      if (res.success) {
        setTestResult({
          success: true,
          message: res.message || 'SMTP Connection verified successfully!',
          latency_ms: res.data?.latency_ms,
        });
        showSuccess(res.message || 'SMTP server connection verified successfully!');
      } else {
        setTestResult({
          success: false,
          message: res.message || 'SMTP Connection test failed',
        });
        showError(res.message || 'SMTP connection test failed');
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Network error connecting to SMTP',
      });
      showError(err.message || 'SMTP test error');
    } finally {
      setIsTestingConnection(false);
    }
  };

  const handleSendTestEmail = async () => {
    if (!testEmailAddress || !testEmailAddress.includes('@')) {
      showError('Please enter a valid target email address for sending test email');
      return;
    }
    setIsSendingTestEmail(true);
    setTestResult(null);
    try {
      const res = await apiRequest('/settings/email/send-test', {
        method: 'POST',
        body: JSON.stringify({ to_email: testEmailAddress }),
      });
      if (res.success) {
        showSuccess(res.message || `Test email dispatched to ${testEmailAddress}`);
        setTestResult({
          success: true,
          message: res.message || `Test email successfully sent to ${testEmailAddress}`,
        });
      } else {
        showError(res.message || 'Failed to send test email');
        setTestResult({
          success: false,
          message: res.message || 'Failed to send test email',
        });
      }
    } catch (err: any) {
      showError(err.message || 'Error sending test email');
      setTestResult({
        success: false,
        message: err.message || 'Network error sending test email',
      });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  // 5. System & Notification Config Submit
  const handleUpdateSystemConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingSystem(true);
    const res = await apiRequest('/settings/system-config', {
      method: 'PUT',
      body: JSON.stringify(systemConfig),
    });
    setIsSubmittingSystem(false);
    if (res.success) {
      showSuccess('Notification & Cron configurations updated successfully!');
    } else {
      showError(res.message || 'Failed to update notification settings');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div className="page-header" style={{ marginBottom: '0.5rem' }}>
        <div>
          <h1 className="page-title">Settings</h1>
          <p className="page-subtitle">
            {isSuperAdmin
              ? 'Manage global system configurations, module settings, company profiles, and account security'
              : 'Manage your personal profile and account credentials'}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.4rem',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '0.35rem',
          overflowX: 'auto',
          flexWrap: 'wrap',
        }}
      >
        {/* Super Admin Only Global Tabs */}
        {isSuperAdmin && (
          <>
            <button
              onClick={() => setActiveTab('project-config')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'project-config' ? '#4f46e5' : 'transparent',
                color: activeTab === 'project-config' ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'project-config' ? 600 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Sliders size={16} /> Module Settings
            </button>

            <button
              onClick={() => setActiveTab('company')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'company' ? '#4f46e5' : 'transparent',
                color: activeTab === 'company' ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'company' ? 600 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Building2 size={16} /> Company & Statutory Profile
            </button>

            <button
              onClick={() => setActiveTab('terminology')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'terminology' ? '#4f46e5' : 'transparent',
                color: activeTab === 'terminology' ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'terminology' ? 600 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <FileText size={16} /> Terminology Management
            </button>

            <button
              onClick={() => setActiveTab('notifications')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'notifications' ? '#4f46e5' : 'transparent',
                color: activeTab === 'notifications' ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'notifications' ? 600 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Bell size={16} /> Notification Settings
            </button>

            <button
              onClick={() => setActiveTab('email')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.5rem',
                padding: '0.65rem 1rem',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'email' ? '#4f46e5' : 'transparent',
                color: activeTab === 'email' ? '#ffffff' : 'var(--text-secondary)',
                fontWeight: activeTab === 'email' ? 600 : 500,
                fontSize: '0.88rem',
                cursor: 'pointer',
                transition: 'all 0.15s ease',
              }}
            >
              <Mail size={16} /> Email Settings
            </button>
          </>
        )}

        {(isSuperAdmin || canManageRoles) && (
          <button
            onClick={() => setActiveTab('social-login')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'social-login' ? '#4f46e5' : 'transparent',
              color: activeTab === 'social-login' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: activeTab === 'social-login' ? 600 : 500,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
              whiteSpace: 'nowrap',
            }}
          >
            <Globe size={16} />
            Social Login
          </button>
        )}

        {/* Role & Permission Management (Super Admin + Authorized Company Admin) */}
        {canManageRoles && (
          <button
            onClick={() => setActiveTab('roles')}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              padding: '0.65rem 1rem',
              borderRadius: '8px',
              border: 'none',
              background: activeTab === 'roles' ? '#4f46e5' : 'transparent',
              color: activeTab === 'roles' ? '#ffffff' : 'var(--text-secondary)',
              fontWeight: activeTab === 'roles' ? 600 : 500,
              fontSize: '0.88rem',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <ShieldCheck size={16} /> Roles &amp; Permissions
          </button>
        )}

        {/* Usable Settings Available to All Roles */}
        <button
          onClick={() => setActiveTab('profile')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1rem',
            borderRadius: '8px',
            border: 'none',
            background: activeTab === 'profile' ? '#4f46e5' : 'transparent',
            color: activeTab === 'profile' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: activeTab === 'profile' ? 600 : 500,
            fontSize: '0.88rem',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <UserIcon size={16} /> Profile Information
        </button>

        <button
          onClick={() => setActiveTab('security')}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.65rem 1rem',
            borderRadius: '8px',
            border: 'none',
            background: activeTab === 'security' ? '#4f46e5' : 'transparent',
            color: activeTab === 'security' ? '#ffffff' : 'var(--text-secondary)',
            fontWeight: activeTab === 'security' ? 600 : 500,
            fontSize: '0.88rem',
            cursor: 'pointer',
            transition: 'all 0.15s ease',
          }}
        >
          <Key size={16} /> Change Password
        </button>
      </div>

      {/* ── TAB CONTENT ── */}

      {/* 1. Super Admin: Module / Work Category Settings */}
      {activeTab === 'project-config' && isSuperAdmin && (
        <WorkCategorySettings />
      )}

      {/* 2. Super Admin: Centralized Company Profile, Branding, Banking & Branches */}
      {activeTab === 'company' && isSuperAdmin && (
        <div style={{ maxWidth: '1120px' }}>
          <div
            className="glass-card"
            style={{
              padding: '1.75rem',
              borderRadius: '12px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <CentralizedCompanyProfileTab />
          </div>
        </div>
      )}
      {false && activeTab === 'company' && isSuperAdmin && (
        <div style={{ maxWidth: '960px' }}>
          <div
            className="glass-card"
            style={{
              padding: '1.75rem',
              borderRadius: '12px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.25rem',
                paddingBottom: '0.75rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 700,
                    color: 'var(--text-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                  }}
                >
                  <Building2 size={22} color="#4f46e5" /> Company & Statutory Profile
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginTop: '0.2rem' }}>
                  Statutory details, registered address, GST/PAN credentials, and financial preferences used across quotation sheets, invoices, and vouchers
                </p>
              </div>
            </div>

            <form onSubmit={handleUpdateCompany} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
              {/* 1. Legal Entity & Tax Registrations */}
              <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <FileText size={16} color="#6366f1" /> 1. Corporate Identity & Tax Registrations
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <CountrySelect
                      value={companyData.country_code}
                      onChange={handleCompanyCountryChange}
                      label="Base Headquarters Country"
                      required
                    />
                  </div>
                  <div>
                    <FormInput
                      label="Trading / Brand Name *"
                      value={companyData.company_name}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, company_name: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, company_name: '' }));
                      }}
                      placeholder="e.g. HTCO Infrastructure & Constructions"
                      required
                    />
                    {companyErrors.company_name && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.company_name}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label="Registered Legal Entity Name *"
                      value={companyData.legal_name}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, legal_name: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, legal_name: '' }));
                      }}
                      placeholder="e.g. HTCO Infrastructure Private Limited"
                      required
                    />
                    {companyErrors.legal_name && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.legal_name}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label={`${companyCountryConfig.tax_id_label} (Statutory) *`}
                      value={companyData.gst_number}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, gst_number: e.target.value.toUpperCase() });
                        setCompanyErrors((prev) => ({ ...prev, gst_number: '' }));
                      }}
                      placeholder={companyCountryConfig.tax_id_placeholder}
                      required
                    />
                    {companyErrors.gst_number && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.gst_number}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label={`${companyCountryConfig.business_reg_label} *`}
                      value={companyData.pan_number}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, pan_number: e.target.value.toUpperCase() });
                        setCompanyErrors((prev) => ({ ...prev, pan_number: '' }));
                      }}
                      placeholder={companyCountryConfig.business_reg_placeholder}
                      required
                    />
                    {companyErrors.pan_number && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.pan_number}
                      </span>
                    )}
                  </div>

                  <FormInput
                    label="Corporate Registration / CIN"
                    value={companyData.cin_number}
                    onChange={(e) => setCompanyData({ ...companyData, cin_number: e.target.value.toUpperCase() })}
                    placeholder={companyCountryConfig.country_code === 'IN' ? '21-digit CIN (e.g. U45200MH2020PTC123456)' : 'Official Registry Number'}
                  />
                </div>
              </div>

              {/* 2. Registered Office & Contact Info */}
              <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Globe size={16} color="#0284c7" /> 2. Registered Office & Communication
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
                  <div>
                    <FormInput
                      label="Corporate Email *"
                      type="email"
                      value={companyData.email}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, email: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, email: '' }));
                      }}
                      placeholder="corporate@company.com"
                      required
                    />
                    {companyErrors.email && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.email}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label="Corporate Phone *"
                      value={companyData.phone}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, phone: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, phone: '' }));
                      }}
                      placeholder={companyCountryConfig.phone_code + ' ...'}
                      required
                    />
                    {companyErrors.phone && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.phone}
                      </span>
                    )}
                  </div>

                  <div style={{ gridColumn: '1 / -1' }}>
                    <FormInput
                      label="Office / Headquarter Address *"
                      value={companyData.address}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, address: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, address: '' }));
                      }}
                      placeholder="Plot / Street / Building / Sector"
                      required
                    />
                    {companyErrors.address && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.address}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label="City / Town *"
                      value={companyData.city}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, city: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, city: '' }));
                      }}
                      placeholder="City name"
                      required
                    />
                    {companyErrors.city && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.city}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label={`${companyCountryConfig.state_label} *`}
                      value={companyData.state}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, state: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, state: '' }));
                      }}
                      placeholder={companyCountryConfig.state_label}
                      required
                    />
                    {companyErrors.state && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.state}
                      </span>
                    )}
                  </div>

                  <div>
                    <FormInput
                      label={`${companyCountryConfig.postal_code_label} *`}
                      value={companyData.pincode}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, pincode: e.target.value });
                        setCompanyErrors((prev) => ({ ...prev, pincode: '' }));
                      }}
                      placeholder={companyCountryConfig.postal_code_placeholder}
                      required
                    />
                    {companyErrors.pincode && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.pincode}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 3. Accounting & Financial Preferences */}
              <div style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.25rem' }}>
                <div style={{ fontWeight: 600, fontSize: '0.92rem', marginBottom: '1rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Building2 size={16} color="#16a34a" /> 3. Accounting & Financial Preferences
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                  <div>
                    <FormInput
                      label="Base Operating Currency *"
                      value={companyData.currency_code}
                      onChange={(e) => {
                        setCompanyData({ ...companyData, currency_code: e.target.value.toUpperCase() });
                        setCompanyErrors((prev) => ({ ...prev, currency_code: '' }));
                      }}
                      placeholder="INR, AED, USD..."
                      required
                    />
                    {companyErrors.currency_code && (
                      <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                        {companyErrors.currency_code}
                      </span>
                    )}
                  </div>

                  <FormInput
                    label="Financial Year Start (MM-DD)"
                    value={companyData.financial_year_start}
                    onChange={(e) => setCompanyData({ ...companyData, financial_year_start: e.target.value })}
                    placeholder="04-01 (April 1st)"
                    required
                  />

                  <FormInput
                    label="Date Format"
                    value={companyData.date_format}
                    onChange={(e) => setCompanyData({ ...companyData, date_format: e.target.value })}
                    placeholder="DD/MM/YYYY"
                    required
                  />

                  <FormInput
                    label="Standard Timezone"
                    value={companyData.timezone}
                    onChange={(e) => setCompanyData({ ...companyData, timezone: e.target.value })}
                    placeholder="Asia/Kolkata"
                    required
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <Button type="submit" variant="primary" disabled={isSubmittingCompany} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Save size={16} /> {isSubmittingCompany ? 'Saving...' : 'Save Company Configuration'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2.5 Super Admin: Terminology Management */}
      {activeTab === 'terminology' && isSuperAdmin && (
        <div style={{ maxWidth: '1120px' }}>
          <div
            className="glass-card"
            style={{
              padding: '1.75rem',
              borderRadius: '12px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <TerminologyManagementTab />
          </div>
        </div>
      )}

      {/* 3. Super Admin: Automated Notification & Cron Schedule Settings */}
      {activeTab === 'notifications' && isSuperAdmin && (
        <div className="grid-auto" style={{ maxWidth: '750px' }}>
          <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <Bell size={20} color="#4f46e5" /> Automated Notification & Cron Schedule Settings
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Configure background automated cron schedules for payment reminders, timesheet submission alerts, and system notices.
            </p>
            <form onSubmit={handleUpdateSystemConfig} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', padding: '0.75rem 1rem', background: 'var(--bg-primary)', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <input
                  type="checkbox"
                  id="cron_enabled_check"
                  checked={systemConfig.cron_enabled === '1' || systemConfig.cron_enabled === 'true'}
                  onChange={(e) => setSystemConfig((prev) => ({ ...prev, cron_enabled: e.target.checked ? '1' : '0' }))}
                  style={{ width: '18px', height: '18px', accentColor: '#4f46e5', cursor: 'pointer' }}
                />
                <label htmlFor="cron_enabled_check" style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--text-primary)', cursor: 'pointer' }}>
                  Enable Automated Background Cron Tasks & Reminders
                </label>
              </div>

              <FormInput
                label="Payment Slab Reminder Cron Schedule"
                type="text"
                value={systemConfig.cron_payment_reminder || ''}
                onChange={(e) => setSystemConfig((prev) => ({ ...prev, cron_payment_reminder: e.target.value }))}
                placeholder="0 10 * * 1 (Every Monday at 10:00 AM)"
              />

              <FormInput
                label="Timesheet Submission Reminder Cron Schedule"
                type="text"
                value={systemConfig.cron_timesheet_reminder || ''}
                onChange={(e) => setSystemConfig((prev) => ({ ...prev, cron_timesheet_reminder: e.target.value }))}
                placeholder="0 9 * * 1 (Every Monday at 9:00 AM)"
              />

              <Button type="submit" variant="primary" style={{ alignSelf: 'flex-start' }} disabled={isSubmittingSystem}>
                <Save size={16} /> {isSubmittingSystem ? 'Saving...' : 'Save Notification Settings'}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* 4. Super Admin: Outgoing Email & SMTP Server Configuration */}
      {activeTab === 'email' && isSuperAdmin && (
        <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* A. Global Email Master Switch */}
          <div className="glass-card" style={{ padding: '1.5rem', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <h3 style={{ fontSize: '1.05rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                    Global System Email Switch
                  </h3>
                  <span
                    style={{
                      padding: '0.2rem 0.65rem',
                      borderRadius: '999px',
                      fontSize: '0.75rem',
                      fontWeight: 700,
                      background: emailData.email_enabled === '1' ? 'rgba(34, 197, 94, 0.15)' : 'rgba(239, 68, 68, 0.15)',
                      color: emailData.email_enabled === '1' ? '#16a34a' : '#ef4444',
                      border: `1px solid ${emailData.email_enabled === '1' ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                    }}
                  >
                    {emailData.email_enabled === '1' ? 'EMAIL SENDING: ACTIVE' : 'EMAIL SENDING: DISABLED'}
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', margin: '0.35rem 0 0' }}>
                  Master toggle to enable or suspend all outgoing emails (quotations, invoices, payment demands, and system alerts).
                </p>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                <label
                  style={{
                    position: 'relative',
                    display: 'inline-block',
                    width: '52px',
                    height: '28px',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type="checkbox"
                    checked={emailData.email_enabled === '1'}
                    onChange={(e) => setEmailData((prev) => ({ ...prev, email_enabled: e.target.checked ? '1' : '0' }))}
                    style={{ opacity: 0, width: 0, height: 0 }}
                  />
                  <span
                    style={{
                      position: 'absolute',
                      top: 0,
                      left: 0,
                      right: 0,
                      bottom: 0,
                      backgroundColor: emailData.email_enabled === '1' ? '#22c55e' : '#cbd5e1',
                      borderRadius: '28px',
                      transition: '0.25s',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        height: '20px',
                        width: '20px',
                        left: emailData.email_enabled === '1' ? '26px' : '4px',
                        bottom: '4px',
                        backgroundColor: '#ffffff',
                        borderRadius: '50%',
                        transition: '0.25s',
                        boxShadow: '0 2px 4px rgba(0,0,0,0.2)',
                      }}
                    />
                  </span>
                </label>
              </div>
            </div>

            {emailData.email_enabled !== '1' && (
              <div
                style={{
                  marginTop: '1rem',
                  padding: '0.75rem 1rem',
                  background: 'rgba(239, 68, 68, 0.08)',
                  border: '1px solid rgba(239, 68, 68, 0.25)',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  color: '#b91c1c',
                  fontSize: '0.85rem',
                }}
              >
                <AlertCircle size={16} />
                <span>
                  <strong>Outgoing emails are suspended.</strong> Quotation PDFs, monthly invoices, and payment demands will not be sent over SMTP until re-enabled.
                </span>
              </div>
            )}
          </div>

          {/* B. SMTP Server Gateway Credentials */}
          <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <Mail size={20} color="#4f46e5" /> SMTP Server & Gateway Configuration
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
              Configure your mail server host, authentication credentials, security encryption, and default sender profiles.
            </p>

            <form onSubmit={handleUpdateEmail} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <FormInput
                    label="SMTP Host *"
                    type="text"
                    value={emailData.smtp_host}
                    onChange={(e) => {
                      setEmailData((prev) => ({ ...prev, smtp_host: e.target.value }));
                      setEmailErrors((prev) => ({ ...prev, smtp_host: '' }));
                    }}
                    placeholder="unitglo.com / smtp.gmail.com"
                    required
                  />
                  {emailErrors.smtp_host && (
                    <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                      {emailErrors.smtp_host}
                    </span>
                  )}
                </div>

                <div>
                  <FormInput
                    label="SMTP Port *"
                    type="text"
                    value={emailData.smtp_port}
                    onChange={(e) => {
                      setEmailData((prev) => ({ ...prev, smtp_port: e.target.value }));
                      setEmailErrors((prev) => ({ ...prev, smtp_port: '' }));
                    }}
                    placeholder="465 (SSL) / 587 (TLS)"
                    required
                  />
                  {emailErrors.smtp_port && (
                    <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                      {emailErrors.smtp_port}
                    </span>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                    Security Encryption
                  </label>
                  <select
                    className="form-input"
                    value={emailData.smtp_encryption}
                    onChange={(e) => setEmailData((prev) => ({ ...prev, smtp_encryption: e.target.value }))}
                    style={{ width: '100%', height: '40px', fontSize: '0.85rem' }}
                  >
                    <option value="ssl">SSL (Implicit SSL, Port 465)</option>
                    <option value="tls">TLS / STARTTLS (Port 587 / 25)</option>
                    <option value="none">None (Plain / Insecure)</option>
                  </select>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <FormInput
                    label="SMTP Username / Login"
                    type="text"
                    value={emailData.smtp_user}
                    onChange={(e) => setEmailData((prev) => ({ ...prev, smtp_user: e.target.value }))}
                    placeholder="api-email@unitglo.com"
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                    SMTP Password / Secret
                  </label>
                  <div style={{ position: 'relative' }}>
                    <input
                      type={showSmtpPassword ? 'text' : 'password'}
                      className="form-input"
                      value={emailData.smtp_pass}
                      onChange={(e) => setEmailData((prev) => ({ ...prev, smtp_pass: e.target.value }))}
                      placeholder="Leave blank to preserve existing password"
                      style={{ width: '100%', paddingRight: '2.5rem', height: '40px', fontSize: '0.85rem' }}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSmtpPassword(!showSmtpPassword)}
                      style={{
                        position: 'absolute',
                        right: '0.6rem',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        background: 'transparent',
                        border: 'none',
                        cursor: 'pointer',
                        color: 'var(--text-secondary)',
                      }}
                      title={showSmtpPassword ? 'Hide password' : 'Show password'}
                    >
                      {showSmtpPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  </div>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem' }}>
                <div>
                  <FormInput
                    label="From Display Name"
                    type="text"
                    value={emailData.from_name}
                    onChange={(e) => setEmailData((prev) => ({ ...prev, from_name: e.target.value }))}
                    placeholder="PMS ERP"
                  />
                </div>

                <div>
                  <FormInput
                    label="From Email Address *"
                    type="email"
                    value={emailData.smtp_from_email}
                    onChange={(e) => {
                      setEmailData((prev) => ({ ...prev, smtp_from_email: e.target.value }));
                      setEmailErrors((prev) => ({ ...prev, smtp_from_email: '' }));
                    }}
                    placeholder="api-email@unitglo.com"
                    required
                  />
                  {emailErrors.smtp_from_email && (
                    <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                      {emailErrors.smtp_from_email}
                    </span>
                  )}
                </div>

                <div>
                  <FormInput
                    label="Reply-To Email"
                    type="email"
                    value={emailData.smtp_reply_to}
                    onChange={(e) => setEmailData((prev) => ({ ...prev, smtp_reply_to: e.target.value }))}
                    placeholder="api-email@unitglo.com"
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-start', marginTop: '0.5rem' }}>
                <Button type="submit" variant="primary" disabled={isSubmittingEmail} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <Save size={16} /> {isSubmittingEmail ? 'Saving...' : 'Save Email Configuration'}
                </Button>
              </div>
            </form>
          </div>

          {/* C. Live Connection & Delivery Diagnostics */}
          <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <h3 style={{ fontSize: '1.05rem', fontWeight: 700, marginBottom: '0.4rem', color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <ShieldCheck size={18} color="#16a34a" /> Live SMTP Testing & Diagnostics
            </h3>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginBottom: '1.25rem' }}>
              Test your SMTP connection handshake without dispatching, or send an actual test verification email.
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-end', flexWrap: 'wrap' }}>
                <div style={{ flex: '1 1 280px' }}>
                  <FormInput
                    label="Target Test Email Address"
                    type="email"
                    value={testEmailAddress}
                    onChange={(e) => setTestEmailAddress(e.target.value)}
                    placeholder="e.g. smita.tikone@unitglo.com"
                  />
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  onClick={handleTestConnection}
                  disabled={isTestingConnection || isSendingTestEmail}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', height: '40px' }}
                >
                  <Mail size={15} /> {isTestingConnection ? 'Testing Connection...' : 'Test SMTP Connection'}
                </Button>

                <Button
                  type="button"
                  variant="primary"
                  onClick={handleSendTestEmail}
                  disabled={isTestingConnection || isSendingTestEmail}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', height: '40px', background: '#2563eb' }}
                >
                  <Send size={15} /> {isSendingTestEmail ? 'Sending...' : 'Send Test Email'}
                </Button>
              </div>

              {testResult && (
                <div
                  style={{
                    padding: '0.85rem 1.15rem',
                    borderRadius: '8px',
                    fontSize: '0.85rem',
                    background: testResult.success ? 'rgba(34, 197, 94, 0.08)' : 'rgba(239, 68, 68, 0.08)',
                    border: `1px solid ${testResult.success ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
                    color: testResult.success ? '#15803d' : '#b91c1c',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.6rem',
                  }}
                >
                  {testResult.success ? <ShieldCheck size={18} /> : <AlertCircle size={18} />}
                  <div>
                    <strong>{testResult.success ? 'Verification Success' : 'Verification Error'}:</strong> {testResult.message}
                    {testResult.latency_ms !== undefined && ` (${testResult.latency_ms} ms response time)`}
                  </div>
                </div>
              )}
            </div>
          </div>

        </div>
      )}

      {/* 5. Usable Setting (All Roles): Profile Information */}
      {activeTab === 'profile' && (
        <div className="grid-auto" style={{ maxWidth: '700px' }}>
          <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
            <h2 style={{ fontSize: '1.15rem', fontWeight: 700, marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <UserIcon size={20} color="#4f46e5" /> Profile Information
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.84rem', marginBottom: '1.25rem' }}>
              Your account details and registered identity in the PMS platform.
            </p>
            <form noValidate onSubmit={handleUpdateProfile} style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <FormInput label="Employee Code" type="text" value={user?.employee_code || ''} disabled />
              <FormInput label="Registered Email" type="email" value={user?.email || ''} disabled />
              <FormInput label="Assigned Role" type="text" value={user?.role_name || ''} disabled />
              
              <div>
                <FormInput
                  label="Full Name *"
                  type="text"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    setProfileErrors((prev) => ({ ...prev, name: '' }));
                  }}
                  required
                />
                {profileErrors.name && (
                  <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                    {profileErrors.name}
                  </span>
                )}
              </div>

              <Button type="submit" variant="primary" style={{ alignSelf: 'flex-start' }} disabled={isSubmittingProfile}>
                <Save size={16} /> {isSubmittingProfile ? 'Saving...' : 'Save Profile'}
              </Button>
            </form>
          </div>
        </div>
      )}

      {/* 6. Usable Setting (All Roles): Change Password & Account Security */}
      {activeTab === 'security' && (
        <div style={{ maxWidth: '640px' }}>
          <div
            className="glass-card"
            style={{
              padding: '1.75rem',
              borderRadius: '12px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-color)',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.75rem',
                marginBottom: '1.25rem',
                paddingBottom: '0.75rem',
                borderBottom: '1px solid var(--border-color)',
              }}
            >
              <div
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '10px',
                  background: 'rgba(99, 102, 241, 0.1)',
                  color: '#4f46e5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Lock size={20} />
              </div>
              <div>
                <h2 style={{ fontSize: '1.15rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Change Password & Security
                </h2>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', margin: '0.15rem 0 0' }}>
                  Update your account password. Choose a strong password with at least 6 characters.
                </p>
              </div>
            </div>

            <form onSubmit={handleUpdatePassword} noValidate style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem' }}>
              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Current Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showCurrentPw ? 'text' : 'password'}
                    value={currentPassword}
                    onChange={(e) => {
                      setCurrentPassword(e.target.value);
                      setPasswordErrors((prev) => ({ ...prev, currentPassword: '' }));
                    }}
                    placeholder="Enter your current password"
                    required
                    className="form-input"
                    style={{
                      width: '100%',
                      padding: '0.6rem 2.5rem 0.6rem 0.85rem',
                      fontSize: '0.88rem',
                      borderColor: passwordErrors.currentPassword ? '#ef4444' : undefined,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPw(!showCurrentPw)}
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {showCurrentPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {passwordErrors.currentPassword && (
                  <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                    {passwordErrors.currentPassword}
                  </span>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  New Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showNewPw ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      setPasswordErrors((prev) => ({ ...prev, newPassword: '' }));
                    }}
                    placeholder="Enter at least 6 characters"
                    required
                    className="form-input"
                    style={{
                      width: '100%',
                      padding: '0.6rem 2.5rem 0.6rem 0.85rem',
                      fontSize: '0.88rem',
                      borderColor: passwordErrors.newPassword ? '#ef4444' : undefined,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPw(!showNewPw)}
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {showNewPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {passwordErrors.newPassword && (
                  <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                    {passwordErrors.newPassword}
                  </span>
                )}
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
                  Confirm New Password *
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type={showConfirmPw ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      setPasswordErrors((prev) => ({ ...prev, confirmPassword: '' }));
                    }}
                    placeholder="Re-type your new password"
                    required
                    className="form-input"
                    style={{
                      width: '100%',
                      padding: '0.6rem 2.5rem 0.6rem 0.85rem',
                      fontSize: '0.88rem',
                      borderColor: passwordErrors.confirmPassword ? '#ef4444' : undefined,
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPw(!showConfirmPw)}
                    style={{
                      position: 'absolute',
                      right: '0.75rem',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'none',
                      border: 'none',
                      cursor: 'pointer',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {showConfirmPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {passwordErrors.confirmPassword && (
                  <span style={{ color: '#ef4444', fontSize: '0.76rem', marginTop: '0.25rem', display: 'block' }}>
                    {passwordErrors.confirmPassword}
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <Button
                  type="submit"
                  variant="primary"
                  disabled={isSubmittingPassword}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}
                >
                  <Key size={16} /> {isSubmittingPassword ? 'Updating...' : 'Save New Password'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
      {activeTab === 'roles' && canManageRoles && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <RolePermissionManagementTab />
        </div>
      )}
      {activeTab === 'social-login' && (isSuperAdmin || canManageRoles) && (
        <div className="card" style={{ padding: '1.25rem' }}>
          <SocialLoginSettingsTab />
        </div>
      )}
    </div>
  );
};
