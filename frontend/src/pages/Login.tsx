import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import {
  LogIn,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  BarChart3,
  Users,
  TrendingUp,
  ShieldCheck,
} from 'lucide-react';
import { apiRequest, API_BASE_URL } from '../services/api';
import { showError } from '../utils/toast';

interface LoginProps {
  onForgotPassword: () => void;
  orgSlug?: string;
}

interface OrgBranding {
  profile_id: number;
  company_name: string;
  short_name?: string;
  org_code?: string;
  org_slug?: string;
  tagline?: string;
  logo_url?: string;
  login_bg_url?: string;
  primary_color?: string;
  secondary_color?: string;
  login_message?: string;
  status: 'active' | 'inactive';
  social_providers?: Array<{ provider: string; display_name: string }>;
}

const PmsBrandLogo: React.FC<{ dark?: boolean }> = ({ dark = false }) => (
  <svg width="46" height="36" viewBox="0 0 64 48" fill="none" style={{ flexShrink: 0 }}>
    <path d="M8 38C18 30 34 29 56 36C37 33 21 35 8 42V38Z" fill={dark ? '#0284c7' : '#38bdf8'} />
    <rect x="14" y="18" width="7" height="16" rx="1.5" fill={dark ? '#1d4ed8' : '#7dd3fc'} />
    <rect x="24" y="10" width="8" height="23" rx="1.5" fill={dark ? '#0f172a' : '#ffffff'} />
    <rect x="35" y="14" width="7" height="19" rx="1.5" fill={dark ? '#1e3a8a' : '#bae6fd'} />
    <rect x="45" y="21" width="6" height="13" rx="1.5" fill={dark ? '#2563eb' : '#93c5fd'} />
  </svg>
);

const ProviderIcon: React.FC<{ provider: string }> = ({ provider }) => {
  if (provider === 'google') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" style={{ flexShrink: 0 }}>
        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
      </svg>
    );
  }
  if (provider === 'facebook') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#1877F2" style={{ flexShrink: 0 }}>
        <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073Z" />
      </svg>
    );
  }
  if (provider === 'linkedin') {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="#0A66C2" style={{ flexShrink: 0 }}>
        <path d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286ZM5.337 7.433a2.062 2.062 0 0 1-2.063-2.065 2.064 2.064 0 1 1 2.063 2.065Zm1.782 13.019H3.555V9h3.564v11.452ZM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003Z" />
      </svg>
    );
  }
  return null;
};

const ALL_OAUTH_PROVIDERS = [
  { provider: 'google', display_name: 'Google' },
  { provider: 'facebook', display_name: 'Facebook' },
  { provider: 'linkedin', display_name: 'LinkedIn' },
];

export const Login: React.FC<LoginProps> = ({ onForgotPassword, orgSlug }) => {
  const { login, isLoading, error } = useAuth();
  const [employeeCode, setEmployeeCode] = useState(orgSlug ? '' : 'SUPERADMIN001');
  const [password, setPassword] = useState(orgSlug ? '' : 'Admin@123');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [enabledSet, setEnabledSet] = useState<Set<string>>(new Set());
  const [orgBranding, setOrgBranding] = useState<OrgBranding | null>(null);
  const [orgStatusError, setOrgStatusError] = useState<'not_found' | 'inactive' | null>(null);
  const [showOrgPrompt, setShowOrgPrompt] = useState(false);
  const [orgCodeInput, setOrgCodeInput] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const socialToken = params.get('social_token');
    const socialRefresh = params.get('social_refresh');
    const socialUser = params.get('social_user');
    const socialError = params.get('social_error');

    if (socialError) {
      showError(socialError);
      window.history.replaceState({}, '', window.location.pathname);
    } else if (socialToken && socialUser) {
      localStorage.setItem('token', socialToken);
      if (socialRefresh) localStorage.setItem('refreshToken', socialRefresh);
      localStorage.setItem('user', socialUser);
      window.history.replaceState({}, '', '/');
      window.location.href = '/';
      return;
    }

    if (orgSlug) {
      apiRequest(`/auth/organization/${encodeURIComponent(orgSlug)}`)
        .then((res) => {
          if (res.success && res.data) {
            if (res.data.status !== 'active') {
              setOrgStatusError('inactive');
            } else {
              setOrgBranding(res.data);
              if (Array.isArray(res.data.social_providers)) {
                setEnabledSet(new Set(res.data.social_providers.map((p: any) => p.provider)));
              }
            }
          } else {
            setOrgStatusError('not_found');
          }
        })
        .catch(() => setOrgStatusError('not_found'));
    } else {
      apiRequest('/auth/branding')
        .then((res) => {
          if (res.success && res.data) {
            setOrgBranding(res.data);
          }
        })
        .catch(() => {});
      apiRequest('/auth/social/providers')
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setEnabledSet(new Set(res.data.map((p: any) => p.provider)));
          }
        })
        .catch(() => {});
    }
  }, [orgSlug]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await login(employeeCode, password, orgSlug);
  };

  const handleSocialClick = (provider: string, displayName: string) => {
    if (!enabledSet.has(provider)) {
      showError(`${displayName} login is not configured yet. Admin can enable it in Settings → Social Login.`);
      return;
    }
    const qs = orgBranding?.profile_id ? `?company_id=${orgBranding.profile_id}` : '';
    window.location.href = `${API_BASE_URL}/auth/social/${provider}/start${qs}`;
  };

  if (orgStatusError) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0f172a', color: '#f8fafc', padding: '1.5rem' }}>
        <div style={{ maxWidth: '420px', width: '100%', background: '#1e293b', borderRadius: '16px', padding: '2rem', textAlign: 'center', border: '1px solid #334155' }}>
          <h2 style={{ fontSize: '1.35rem', fontWeight: 700, margin: '0 0 0.5rem' }}>
            {orgStatusError === 'inactive' ? 'Organization Inactive' : 'Organization Not Found'}
          </h2>
          <p style={{ fontSize: '0.9rem', color: '#94a3b8', margin: '0 0 1.25rem' }}>
            {orgStatusError === 'inactive'
              ? 'This organization portal is currently inactive. Please contact your administrator.'
              : `No organization was found for "${orgSlug}". Please check your login URL.`}
          </p>
          <a href="/" style={{ display: 'inline-block', padding: '0.6rem 1.25rem', borderRadius: '8px', background: '#2563eb', color: '#ffffff', textDecoration: 'none', fontSize: '0.85rem', fontWeight: 600 }}>
            Go to Main Login
          </a>
        </div>
      </div>
    );
  }

  const brandName = orgBranding?.company_name || 'PMS';
  const brandTagline = orgBranding?.tagline || 'Project Management System';
  const bgImageUrl = orgBranding?.login_bg_url || '/images/login-bg.jpg';
  const primaryColor = orgBranding?.primary_color || '#1d4ed8';

  return (
    <div className="pms-login-shell">
      <style>{`
        .pms-login-shell {
          min-height: 100vh;
          width: 100%;
          display: flex;
          flex-direction: row;
          background: #0f172a;
          font-family: inherit;
        }
        .pms-login-hero {
          flex: 1;
          position: relative;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          padding: 3rem 3.5rem;
          color: #ffffff;
          background-image: url('${bgImageUrl}');
          background-size: cover;
          background-position: center center;
          background-repeat: no-repeat;
          overflow: hidden;
        }
        .pms-login-hero-bg {
          position: absolute;
          inset: 0;
          pointer-events: none;
          background: linear-gradient(90deg, rgba(7, 30, 75, 0.22) 0%, rgba(7, 35, 90, 0.48) 52%, rgba(7, 30, 75, 0.78) 100%);
        }
        .pms-login-hero-content {
          margin-left: auto;
          text-align: right;
          max-width: 420px;
          width: 100%;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
        }
        .pms-login-right {
          flex: 1;
          min-width: 440px;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          background: var(--bg-primary, #ffffff);
          color: var(--text-primary, #0f172a);
        }
        .pms-login-right-body {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 2rem 2.5rem;
        }
        .pms-login-card {
          width: 100%;
          max-width: 410px;
        }
        .pms-social-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 0.65rem;
        }
        .pms-social-grid > button:last-child:nth-child(odd) {
          grid-column: 1 / -1;
        }
        .pms-login-input {
          width: 100%;
          box-sizing: border-box;
          padding: 0.68rem 0.85rem 0.68rem 2.35rem;
          border-radius: 8px;
          border: 1px solid var(--border-color, #cbd5e1) !important;
          background-color: var(--bg-secondary, #f8fafc) !important;
          color: var(--text-primary, #0f172a) !important;
          -webkit-text-fill-color: var(--text-primary, #0f172a) !important;
          font-size: 0.88rem;
          outline: none;
        }
        .pms-login-input:-webkit-autofill,
        .pms-login-input:-webkit-autofill:hover,
        .pms-login-input:-webkit-autofill:focus {
          -webkit-text-fill-color: var(--text-primary, #0f172a) !important;
          -webkit-box-shadow: 0 0 0px 1000px var(--bg-secondary, #f8fafc) inset !important;
          transition: background-color 5000s ease-in-out 0s;
        }
        .pms-login-input::placeholder {
          color: var(--text-secondary, #94a3b8) !important;
          -webkit-text-fill-color: var(--text-secondary, #94a3b8) !important;
          opacity: 1;
        }
        .pms-preset-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 0.45rem;
        }
        @media (max-width: 960px) {
          .pms-login-shell {
            flex-direction: column;
          }
          .pms-login-hero {
            padding: 1.5rem;
            flex: none;
          }
          .pms-login-hero-features,
          .pms-login-hero-footer {
            display: none !important;
          }
          .pms-login-right {
            min-width: 0;
            flex: 1;
          }
          .pms-login-right-body {
            padding: 1.75rem 1.25rem;
          }
        }
        @media (max-width: 480px) {
          .pms-social-grid {
            grid-template-columns: 1fr;
          }
          .pms-preset-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
      `}</style>

      {/* Left Hero Panel */}
      <div className="pms-login-hero">
        <div className="pms-login-hero-bg" />
        <div style={{ position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            {orgBranding?.logo_url ? (
              <img src={orgBranding.logo_url} alt={brandName} style={{ height: '42px', width: 'auto', objectFit: 'contain' }} />
            ) : (
              <PmsBrandLogo />
            )}
            <div>
              <div style={{ fontSize: '2rem', fontWeight: 800, lineHeight: 1, letterSpacing: '-0.02em' }}>{brandName}</div>
              <div style={{ fontSize: '0.95rem', color: 'rgba(224,242,254,0.95)', fontWeight: 500, marginTop: '0.2rem' }}>
                {brandTagline}
              </div>
            </div>
          </div>

          <div className="pms-login-hero-content" style={{ marginTop: '2.75rem' }}>
            <h1 style={{ fontSize: '2.15rem', fontWeight: 800, margin: 0, letterSpacing: '-0.02em', textShadow: '0 2px 10px rgba(0,0,0,0.28)' }}>
              Plan &bull; Execute &bull; Deliver
            </h1>
            <p style={{ marginTop: '0.75rem', fontSize: '1.08rem', color: 'rgba(240,249,255,0.95)', lineHeight: 1.5, textShadow: '0 1px 6px rgba(0,0,0,0.25)' }}>
              Smarter Project Management<br />for a Better Tomorrow
            </p>

            <div
              className="pms-login-hero-features"
              style={{
                marginTop: '2rem',
                display: 'grid',
                gap: '0.75rem',
                width: '100%',
                maxWidth: '340px',
              }}
            >
              {[
                { icon: CheckCircle2, label: 'Manage Projects Efficiently' },
                { icon: BarChart3, label: 'Track Progress in Real-Time' },
                { icon: Users, label: 'Collaborate Seamlessly' },
                { icon: TrendingUp, label: 'Achieve More Together' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.label}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'flex-start',
                      gap: '0.75rem',
                      padding: '0.68rem 0.95rem',
                      borderRadius: '10px',
                      background: 'rgba(15, 23, 42, 0.35)',
                      border: '1px solid rgba(255,255,255,0.22)',
                      backdropFilter: 'blur(8px)',
                    }}
                  >
                    <div
                      style={{
                        width: '30px',
                        height: '30px',
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,0.18)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0,
                      }}
                    >
                      <Icon size={15} color="#e0f2fe" />
                    </div>
                    <span style={{ flex: 1, textAlign: 'center', fontSize: '0.88rem', fontWeight: 500 }}>{item.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        <div
          className="pms-login-hero-footer"
          style={{ position: 'relative', zIndex: 1, fontSize: '0.78rem', color: 'rgba(186,230,253,0.8)' }}
        >
          &copy; {new Date().getFullYear()} PMS &mdash; Enterprise Project Management System
        </div>
      </div>

      {/* Right Full-Height White Panel */}
      <div className="pms-login-right">
        <div className="pms-login-right-body">
          <div className="pms-login-card">
            {/* Brand Header */}
            <div style={{ textAlign: 'center', marginBottom: '1.35rem' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', justifyContent: 'center' }}>
                {orgBranding?.logo_url ? (
                  <img src={orgBranding.logo_url} alt={brandName} style={{ height: '38px', width: 'auto', objectFit: 'contain' }} />
                ) : (
                  <PmsBrandLogo dark />
                )}
                <span style={{ fontSize: '1.85rem', fontWeight: 800, color: 'var(--text-primary, #0f172a)', letterSpacing: '-0.02em' }}>{brandName}</span>
              </div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary, #475569)', marginTop: '0.15rem', fontWeight: 500 }}>
                {brandTagline}
              </div>
              <h2 style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary, #0f172a)', margin: '1rem 0 0.2rem' }}>
                Welcome Back!
              </h2>
              <p style={{ fontSize: '0.86rem', color: 'var(--text-secondary, #64748b)', margin: 0 }}>
                {orgBranding?.login_message || 'Sign in to your account'}
              </p>
            </div>

            {/* Social Login Buttons */}
            <div className="pms-social-grid">
              {ALL_OAUTH_PROVIDERS.map((sp) => (
                <button
                  key={sp.provider}
                  type="button"
                  onClick={() => handleSocialClick(sp.provider, sp.display_name)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.5rem',
                    padding: '0.62rem 0.75rem',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#1e293b',
                    fontSize: '0.78rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  <ProviderIcon provider={sp.provider} />
                  <span>Continue with {sp.display_name}</span>
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', margin: '1rem 0' }}>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-color, #e2e8f0)' }} />
              <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary, #94a3b8)', fontWeight: 500 }}>or</span>
              <div style={{ flex: 1, height: '1px', background: 'var(--border-color, #e2e8f0)' }} />
            </div>

            {error && (
              <div
                style={{
                  marginBottom: '0.9rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  background: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#dc2626',
                  fontSize: '0.8rem',
                  fontWeight: 500,
                }}
              >
                {error}
              </div>
            )}

            <form noValidate onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ position: 'relative' }}>
                <Mail
                  size={16}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                />
                <input
                  type="text"
                  className="pms-login-input"
                  value={employeeCode}
                  onChange={(e) => setEmployeeCode(e.target.value)}
                  placeholder="Email Address or Employee Code"
                  required
                />
              </div>

              <div style={{ position: 'relative' }}>
                <Lock
                  size={16}
                  color="#94a3b8"
                  style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="pms-login-input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Password"
                  required
                  style={{ paddingRight: '2.35rem' }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label="Toggle password visibility"
                  style={{
                    position: 'absolute',
                    right: '10px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    background: 'transparent',
                    border: 'none',
                    color: '#64748b',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                  }}
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.8rem' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', color: 'var(--text-secondary, #475569)', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    style={{ accentColor: '#1d4ed8' }}
                  />
                  Remember Me
                </label>
                <button
                  type="button"
                  onClick={onForgotPassword}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#1d4ed8',
                    fontWeight: 600,
                    fontSize: '0.8rem',
                    cursor: 'pointer',
                    padding: 0,
                  }}
                >
                  Forgot Password?
                </button>
              </div>

              <button
                type="submit"
                disabled={isLoading}
                style={{
                  width: '100%',
                  padding: '0.72rem 1rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: primaryColor,
                  color: '#ffffff',
                  fontSize: '0.9rem',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '0.5rem',
                  cursor: isLoading ? 'not-allowed' : 'pointer',
                  opacity: isLoading ? 0.7 : 1,
                }}
              >
                <LogIn size={16} />
                {isLoading ? 'Authenticating...' : 'Sign In'}
              </button>
            </form>

            <div style={{ textAlign: 'center', marginTop: '0.9rem', fontSize: '0.78rem', color: 'var(--text-secondary, #475569)' }}>
              Don&apos;t have an account?{' '}
              <span style={{ color: '#3b82f6', fontWeight: 600 }}>Contact Administrator</span>
            </div>

            {/* Quick Role Presets */}
            <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid #e2e8f0' }}>
              <div className="pms-preset-grid">
                {[
                  ...(!orgSlug ? [{ label: 'Super Admin', code: 'SUPERADMIN001', pass: 'Admin@123' }] : []),
                  { label: 'Client Admin', code: 'ADMIN001', pass: 'Admin@123' },
                  { label: 'Manager', code: 'MGR001', pass: 'Manager@123' },
                  { label: 'Employee', code: 'EMP001', pass: 'Employee@123' },
                ].map((preset) => {
                  const active = employeeCode === preset.code;
                  return (
                    <button
                      key={preset.code}
                      type="button"
                      onClick={() => {
                        setEmployeeCode(preset.code);
                        setPassword(preset.pass);
                      }}
                      style={{
                        padding: '0.4rem 0.3rem',
                        borderRadius: '7px',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        cursor: 'pointer',
                        border: active ? '1px solid #1d4ed8' : '1px solid #e2e8f0',
                        background: active ? '#eff6ff' : '#f8fafc',
                        color: active ? '#1d4ed8' : '#475569',
                      }}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Security Bar */}
        <div
          style={{
            background: 'var(--bg-secondary, #f8fafc)',
            borderTop: '1px solid var(--border-color, #e2e8f0)',
            padding: '0.8rem 1rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '0.4rem',
            fontSize: '0.75rem',
            color: 'var(--text-secondary, #475569)',
          }}
        >
          <ShieldCheck size={14} color="#1d4ed8" />
          <span>Secure &amp; Encrypted Login</span>
        </div>
      </div>
    </div>
  );
};
