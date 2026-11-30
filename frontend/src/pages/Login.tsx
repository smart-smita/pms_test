import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { FormInput } from '../components/forms/FormInput';
import { Button } from '../components/common/Button';
import { LogIn, KeyRound } from 'lucide-react';

interface LoginProps {
  onForgotPassword: () => void;
}

export const Login: React.FC<LoginProps> = ({ onForgotPassword }) => {
  const { login, isLoading, error } = useAuth();
  const [employeeCode, setEmployeeCode] = useState('SUPERADMIN001');
  const [password, setPassword] = useState('Admin@123');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await login(employeeCode, password);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'radial-gradient(circle at top right, #1e1b4b 0%, #0f172a 60%)',
        padding: '1.5rem',
      }}
    >
      <div className="glass-card" style={{ width: '100%', maxWidth: '440px', padding: '2.5rem' }}>
        <div style={{ textAlign: 'center', marginBottom: '2rem' }}>
          <div
            style={{
              width: '56px',
              height: '56px',
              borderRadius: '16px',
              background: 'linear-gradient(135deg, #6366f1 0%, #06b6d4 100%)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#fff',
              fontSize: '1.75rem',
              fontWeight: 800,
              boxShadow: '0 8px 20px rgba(99, 102, 241, 0.4)',
              marginBottom: '1rem',
            }}
          >
            H
          </div>
          <h2 style={{ fontSize: '1.6rem', color: '#f8fafc', fontWeight: 800, letterSpacing: '-0.02em' }}>
            PMS Builder ERP
          </h2>
          <p style={{ color: '#94a3b8', fontSize: '0.85rem', marginTop: '0.35rem' }}>
            Internal ERP & Customer Portal Access
          </p>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.4rem',
              padding: '0.25rem 0.75rem',
              borderRadius: '9999px',
              background: 'rgba(99, 102, 241, 0.12)',
              border: '1px solid rgba(99, 102, 241, 0.25)',
              color: '#818cf8',
              fontSize: '0.72rem',
              fontWeight: 600,
              marginTop: '0.65rem',
            }}
          >
            🏢 Staff, Accounts & Customer Portal Login
          </div>
        </div>

        {error && (
          <div
            style={{
              background: 'rgba(239, 68, 68, 0.15)',
              border: '1px solid rgba(239, 68, 68, 0.3)',
              color: '#ef4444',
              padding: '0.75rem 1rem',
              borderRadius: 'var(--radius-md)',
              fontSize: '0.85rem',
              marginBottom: '1.25rem',
              textAlign: 'center',
            }}
          >
            {error}
          </div>
        )}

        {/* Quick Role Selector */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.4rem', marginBottom: '1.25rem' }}>
          <button
            type="button"
            onClick={() => { setEmployeeCode('SUPERADMIN001'); setPassword('Admin@123'); }}
            style={{
              padding: '0.45rem 0.5rem',
              borderRadius: '8px',
              border: employeeCode === 'SUPERADMIN001' ? '1px solid #6366f1' : '1px solid var(--border-color)',
              background: employeeCode === 'SUPERADMIN001' ? 'rgba(99, 102, 241, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              color: employeeCode === 'SUPERADMIN001' ? '#c7d2fe' : '#94a3b8',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
            }}
          >
            👑 Super Admin
          </button>
          <button
            type="button"
            onClick={() => { setEmployeeCode('ADMIN001'); setPassword('Admin@123'); }}
            style={{
              padding: '0.45rem 0.5rem',
              borderRadius: '8px',
              border: employeeCode === 'ADMIN001' ? '1px solid #38bdf8' : '1px solid var(--border-color)',
              background: employeeCode === 'ADMIN001' ? 'rgba(56, 189, 248, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              color: employeeCode === 'ADMIN001' ? '#bae6fd' : '#94a3b8',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
            }}
          >
            🛡️ Client Admin
          </button>
          <button
            type="button"
            onClick={() => { setEmployeeCode('MGR001'); setPassword('Manager@123'); }}
            style={{
              padding: '0.45rem 0.5rem',
              borderRadius: '8px',
              border: employeeCode === 'MGR001' ? '1px solid #34d399' : '1px solid var(--border-color)',
              background: employeeCode === 'MGR001' ? 'rgba(52, 211, 153, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              color: employeeCode === 'MGR001' ? '#a7f3d0' : '#94a3b8',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
            }}
          >
            👷 Manager
          </button>
          <button
            type="button"
            onClick={() => { setEmployeeCode('EMP001'); setPassword('Employee@123'); }}
            style={{
              padding: '0.45rem 0.5rem',
              borderRadius: '8px',
              border: employeeCode === 'EMP001' ? '1px solid #fbbf24' : '1px solid var(--border-color)',
              background: employeeCode === 'EMP001' ? 'rgba(251, 191, 36, 0.2)' : 'rgba(255, 255, 255, 0.05)',
              color: employeeCode === 'EMP001' ? '#fde68a' : '#94a3b8',
              fontSize: '0.74rem',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '0.3rem',
            }}
          >
            👨‍💼 Employee
          </button>
        </div>

        <form noValidate onSubmit={handleSubmit}>
          <FormInput
            label="Employee Code or Customer Portal ID"
            type="text"
            placeholder="e.g. ADMIN001, MGR001, or customer@email.com"
            value={employeeCode}
            onChange={(e) => setEmployeeCode(e.target.value)}
            required
          />

          <FormInput
            label="Password"
            type="password"
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '1.5rem' }}>
            <button
              type="button"
              onClick={onForgotPassword}
              style={{
                background: 'none',
                border: 'none',
                color: '#818cf8',
                fontSize: '0.85rem',
                cursor: 'pointer',
              }}
            >
              Forgot Password?
            </button>
          </div>

          <Button type="submit" variant="primary" style={{ width: '100%', padding: '0.8rem' }} disabled={isLoading}>
            <LogIn size={18} /> {isLoading ? 'Authenticating...' : 'Sign In'}
          </Button>
        </form>

        <div style={{ marginTop: '1.75rem', padding: '0.9rem', background: 'rgba(255, 255, 255, 0.03)', borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', fontSize: '0.75rem', color: '#94a3b8' }}>
          <div style={{ fontWeight: 700, color: '#f8fafc', marginBottom: '0.35rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span>Access Credentials Guide:</span>
            <span style={{ fontSize: '0.68rem', color: '#10b981', fontWeight: 600 }}>Active</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', marginTop: '0.35rem' }}>
            <div>• <strong style={{ color: '#818cf8' }}>Super Admin (Developer):</strong> <code style={{ cursor: 'pointer', color: '#c7d2fe' }} onClick={() => { setEmployeeCode('SUPERADMIN001'); setPassword('Admin@123'); }}>SUPERADMIN001</code> / <code>Admin@123</code> <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>(Client Module Setup)</span></div>
            <div>• <strong style={{ color: '#38bdf8' }}>Client Admin (Company Client):</strong> <code style={{ cursor: 'pointer', color: '#bae6fd' }} onClick={() => { setEmployeeCode('ADMIN001'); setPassword('Admin@123'); }}>ADMIN001</code> / <code>Admin@123</code> <span style={{ fontSize: '0.68rem', color: '#94a3b8' }}>(Company ERP Operations)</span></div>
            <div>• <strong>Project Manager:</strong> <code>MGR001</code> / <code>Manager@123</code></div>
            <div>• <strong>Field Staff / Employee:</strong> <code>EMP001</code> / <code>Employee@123</code></div>
          </div>
          <div style={{ marginTop: '0.65rem', paddingTop: '0.5rem', borderTop: '1px solid var(--border-color)', fontSize: '0.68rem', color: '#64748b' }}>
            🔒 <em>Note: Super Admin configures client module installations. Company Client Admin manages ERP projects, quotations, invoices & masters.</em>
          </div>
        </div>
      </div>
    </div>
  );
};
