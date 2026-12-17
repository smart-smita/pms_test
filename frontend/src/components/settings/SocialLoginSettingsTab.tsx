import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { showSuccess, showError } from '../../utils/toast';
import { Button } from '../common/Button';
import { CheckCircle2, AlertTriangle, Save, PlugZap, ShieldCheck } from 'lucide-react';

interface SocialProviderSetting {
  id: number;
  provider: 'google' | 'facebook' | 'linkedin' | 'openai';
  display_name: string;
  is_enabled: boolean;
  is_supported: boolean;
  client_id: string;
  has_client_secret: boolean;
  redirect_uri: string;
  updated_at?: string;
}

const DEFAULT_PROVIDERS: SocialProviderSetting[] = [
  { id: 1, provider: 'google', display_name: 'Google', is_enabled: false, is_supported: true, client_id: '', has_client_secret: false, redirect_uri: '' },
  { id: 2, provider: 'facebook', display_name: 'Facebook', is_enabled: false, is_supported: true, client_id: '', has_client_secret: false, redirect_uri: '' },
  { id: 3, provider: 'linkedin', display_name: 'LinkedIn', is_enabled: false, is_supported: true, client_id: '', has_client_secret: false, redirect_uri: '' },
  { id: 4, provider: 'openai', display_name: 'ChatGPT / OpenAI', is_enabled: false, is_supported: false, client_id: '', has_client_secret: false, redirect_uri: '' },
];

export const SocialLoginSettingsTab: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin =
    String(user?.role_name || '').toLowerCase() === 'super admin' ||
    String(user?.role_name || '').toLowerCase() === 'superadmin';

  const [organizations, setOrganizations] = useState<Array<{ id: number; company_name: string }>>([]);
  const [selectedOrgId, setSelectedOrgId] = useState<number>(0);
  const [providers, setProviders] = useState<SocialProviderSetting[]>(DEFAULT_PROVIDERS);
  const [secrets, setSecrets] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingProvider, setSavingProvider] = useState<string | null>(null);
  const [testingProvider, setTestingProvider] = useState<string | null>(null);
  const [testResults, setTestResults] = useState<Record<string, { ok: boolean; message: string }>>({});

  useEffect(() => {
    if (isSuperAdmin) {
      apiRequest('/organizations')
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setOrganizations(res.data);
          }
        })
        .catch(() => {});
    }
  }, [isSuperAdmin]);

  const fetchSettings = async (orgId = selectedOrgId) => {
    setLoading(true);
    try {
      const qs = isSuperAdmin ? `?company_id=${orgId}` : '';
      const res = await apiRequest(`/auth/social/settings${qs}`);
      if (res.success && Array.isArray(res.data) && res.data.length > 0) {
        setProviders(res.data);
      } else {
        setProviders(DEFAULT_PROVIDERS);
      }
    } catch (err: any) {
      setProviders(DEFAULT_PROVIDERS);
      showError(err?.message || 'Failed to load social login settings');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSettings(selectedOrgId);
  }, [selectedOrgId]);

  const updateField = (provider: string, field: keyof SocialProviderSetting, value: any) => {
    setProviders((prev) =>
      prev.map((p) => (p.provider === provider ? { ...p, [field]: value } : p))
    );
  };

  const handleSave = async (p: SocialProviderSetting) => {
    setSavingProvider(p.provider);
    try {
      const payload: any = {
        is_enabled: p.is_enabled,
        client_id: p.client_id,
        redirect_uri: p.redirect_uri,
      };
      if (isSuperAdmin) {
        payload.company_id = selectedOrgId;
      }
      if (secrets[p.provider] && secrets[p.provider].trim() !== '') {
        payload.client_secret = secrets[p.provider].trim();
      }
      const qs = isSuperAdmin ? `?company_id=${selectedOrgId}` : '';
      const res = await apiRequest(`/auth/social/settings/${p.provider}${qs}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.success) {
        showSuccess(`${p.display_name} settings saved`);
        setSecrets((prev) => ({ ...prev, [p.provider]: '' }));
        await fetchSettings(selectedOrgId);
      } else {
        showError(res.message || 'Failed to save settings');
      }
    } catch (err: any) {
      showError(err?.message || 'Failed to save settings');
    } finally {
      setSavingProvider(null);
    }
  };

  const handleTest = async (provider: string) => {
    setTestingProvider(provider);
    try {
      const qs = isSuperAdmin ? `?company_id=${selectedOrgId}` : '';
      const res = await apiRequest(`/auth/social/settings/${provider}/test${qs}`, {
        method: 'POST',
      });
      const result = res.data || { ok: false, message: res.message || 'Test failed' };
      setTestResults((prev) => ({ ...prev, [provider]: result }));
      if (result.ok) {
        showSuccess(result.message);
      } else {
        showError(result.message);
      }
    } catch (err: any) {
      showError(err?.message || 'Connection test failed');
    } finally {
      setTestingProvider(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '1rem',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '1rem',
        }}
      >
        <div>
          <h3
            style={{
              fontSize: '1.1rem',
              fontWeight: 700,
              color: 'var(--text-primary)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.5rem',
              margin: 0,
            }}
          >
            <ShieldCheck size={20} color="#4f46e5" />
            Social Login Settings
          </h3>
          <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: '0.25rem 0 0' }}>
            Configure OAuth 2.0 / OpenID Connect providers for the PMS login page. Client secrets are stored securely on the backend.
          </p>
        </div>

        {isSuperAdmin && (
          <div style={{ minWidth: '240px' }}>
            <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
              Scope / Organization
            </label>
            <select
              value={selectedOrgId}
              onChange={(e) => setSelectedOrgId(Number(e.target.value))}
              style={{
                width: '100%',
                padding: '0.5rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-primary)',
                color: 'var(--text-primary)',
                fontSize: '0.85rem',
              }}
            >
              <option value={0}>Global Defaults (All Organizations)</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.company_name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading && (
        <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
          Refreshing provider configuration...
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
        {providers.map((p) => {
          const testResult = testResults[p.provider];
          const isUnsupported = !p.is_supported;

          return (
            <div
              key={p.provider}
              style={{
                borderRadius: '12px',
                border: '1px solid var(--border-color)',
                background: 'var(--bg-secondary)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                  <span style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {p.display_name}
                  </span>
                  {isUnsupported ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: 'rgba(245, 158, 11, 0.15)',
                        color: '#d97706',
                      }}
                    >
                      <AlertTriangle size={13} />
                      Officially Unsupported
                    </span>
                  ) : p.is_enabled ? (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.3rem',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: 'rgba(16, 185, 129, 0.15)',
                        color: '#059669',
                      }}
                    >
                      <CheckCircle2 size={13} />
                      Enabled
                    </span>
                  ) : (
                    <span
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        padding: '0.2rem 0.6rem',
                        borderRadius: '999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        background: 'rgba(100, 116, 139, 0.15)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      Disabled
                    </span>
                  )}
                </div>

                {!isUnsupported && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.86rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={p.is_enabled}
                      onChange={(e) => updateField(p.provider, 'is_enabled', e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: '#4f46e5' }}
                    />
                    Enable {p.display_name} Login
                  </label>
                )}
              </div>

              {isUnsupported ? (
                <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', margin: 0 }}>
                  OpenAI / ChatGPT does not provide an official third-party OAuth identity provider ("Sign in with ChatGPT"). This option cannot be enabled.
                </p>
              ) : (
                <>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.85rem' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                        Client ID
                      </label>
                      <input
                        type="text"
                        value={p.client_id}
                        onChange={(e) => updateField(p.provider, 'client_id', e.target.value)}
                        placeholder={`Enter ${p.display_name} Client ID`}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-primary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                        Client Secret {p.has_client_secret ? '(Configured — leave blank to keep)' : ''}
                      </label>
                      <input
                        type="password"
                        value={secrets[p.provider] || ''}
                        onChange={(e) =>
                          setSecrets((prev) => ({ ...prev, [p.provider]: e.target.value }))
                        }
                        placeholder={p.has_client_secret ? '••••••••••••••••' : `Enter ${p.display_name} Client Secret`}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-primary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                        }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.3rem' }}>
                        Redirect / Callback URL
                      </label>
                      <input
                        type="url"
                        value={p.redirect_uri}
                        onChange={(e) => updateField(p.provider, 'redirect_uri', e.target.value)}
                        placeholder={`http://localhost:5000/api/v1/auth/social/${p.provider}/callback`}
                        style={{
                          width: '100%',
                          boxSizing: 'border-box',
                          padding: '0.55rem 0.75rem',
                          borderRadius: '8px',
                          border: '1px solid var(--border-color)',
                          background: 'var(--bg-primary)',
                          color: 'var(--text-primary)',
                          fontSize: '0.85rem',
                        }}
                      />
                    </div>
                  </div>

                  {testResult && (
                    <div
                      style={{
                        fontSize: '0.8rem',
                        padding: '0.55rem 0.75rem',
                        borderRadius: '8px',
                        border: testResult.ok ? '1px solid rgba(16,185,129,0.3)' : '1px solid rgba(244,63,94,0.3)',
                        background: testResult.ok ? 'rgba(16,185,129,0.1)' : 'rgba(244,63,94,0.1)',
                        color: testResult.ok ? '#059669' : '#e11d48',
                      }}
                    >
                      {testResult.message}
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.25rem' }}>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => handleTest(p.provider)}
                      disabled={testingProvider === p.provider}
                    >
                      <PlugZap size={14} style={{ marginRight: '0.35rem' }} />
                      {testingProvider === p.provider ? 'Testing...' : 'Test Connection'}
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      onClick={() => handleSave(p)}
                      disabled={savingProvider === p.provider}
                    >
                      <Save size={14} style={{ marginRight: '0.35rem' }} />
                      {savingProvider === p.provider ? 'Saving...' : 'Save Configuration'}
                    </Button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
