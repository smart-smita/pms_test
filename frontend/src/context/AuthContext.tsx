import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { apiRequest } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (code: string, pass: string, orgSlug?: string) => Promise<boolean>;
  logout: () => void;
  hasPermission: (module: string, action?: string) => boolean;
  isLoading: boolean;
  error: string | null;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const savedToken = localStorage.getItem('access_token');
    const savedUser = localStorage.getItem('user');
    if (savedToken && savedUser) {
      setToken(savedToken);
      try {
        setUser(JSON.parse(savedUser));
      } catch (e) {
        console.error('Failed to parse saved user');
      }
    }
    setIsLoading(false);

    // Global session expiry listener
    const handleAuthExpired = () => {
      setUser(null);
      setToken(null);
      setError(null);
    };
    
    window.addEventListener('auth-expired', handleAuthExpired);
    
    return () => {
      window.removeEventListener('auth-expired', handleAuthExpired);
    };
  }, []);

  const login = async (code: string, pass: string, orgSlug?: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ employee_code: code, password: pass, ...(orgSlug ? { org_slug: orgSlug } : {}) }),
    });

    setIsLoading(false);

    if (res.success && res.data) {
      setUser(res.data.user);
      setToken(res.data.accessToken);
      localStorage.setItem('access_token', res.data.accessToken);
      localStorage.setItem('user', JSON.stringify(res.data.user));
      return true;
    } else {
      setError(res.message || 'Invalid credentials');
      return false;
    }
  };

  const logout = () => {
    apiRequest('/auth/logout', { method: 'POST' }).catch(() => {});
    setUser(null);
    setToken(null);
    localStorage.removeItem('access_token');
    localStorage.removeItem('user');
  };

  const hasPermission = (module: string, action?: string): boolean => {
    if (!user) return false;

    const roleLower = String(user.role_name || '').toLowerCase();
    const isSuperAdmin =
      roleLower === 'super admin' ||
      roleLower === 'superadmin' ||
      (Array.isArray(user.permissions) && user.permissions.includes('*'));

    // 1. Super Admin: Full platform access
    if (isSuperAdmin) return true;

    const effectiveModule = action ? module : module.split('.')[0];
    const effectiveAction = action || module.split('.').slice(1).join('.') || 'view';

    // Platform-only settings & all-company management are strictly Super Admin only
    if (
      ['global_settings', 'work_category', 'system_config', 'email_settings'].includes(effectiveModule) ||
      module === 'global_settings.manage' ||
      module === 'company.manage'
    ) {
      return false;
    }

    // 2. Customer Portal: strictly view-only sandbox on customer's own portal scope
    if (roleLower === 'customer portal' || user.user_type === 'customer_portal' || (user.user_type as string) === 'customer') {
      const portalAllowed = [
        'projects', 'project', 'quotations', 'quotation', 'invoices', 'customer_invoice',
        'demands', 'customer_demand', 'project_allocations', 'project_customers',
        'payments', 'customer_receipt', 'profile', 'dashboard', 'support',
      ];
      if (effectiveModule === 'profile' && effectiveAction === 'update') return true;
      return effectiveAction === 'view' && portalAllowed.includes(effectiveModule);
    }

    // Self-profile & support are available to all authenticated users
    if (effectiveModule === 'profile' && ['view', 'update'].includes(effectiveAction)) return true;
    if (effectiveModule === 'support' && effectiveAction === 'view') return true;

    const perms = Array.isArray(user.permissions) ? user.permissions : [];
    const candidates = new Set<string>(
      action ? [`${module}_${action}`, `${module}.${action}`] : [module, module.replace(/\./g, '_')]
    );

    const aliasMap: Record<string, string[]> = {
      'projects_view': ['project.view'],
      'project.view': ['projects_view'],
      'projects_create': ['project.create'],
      'project.create': ['projects_create'],
      'projects_update': ['project.edit'],
      'project.edit': ['projects_update'],
      'projects_delete': ['project.delete'],
      'project.delete': ['projects_delete'],
      'quotations_view': ['quotation.view'],
      'quotation.view': ['quotations_view'],
      'quotations_create': ['quotation.create'],
      'quotation.create': ['quotations_create'],
      'quotations_update': ['quotation.edit'],
      'quotation.edit': ['quotations_update'],
      'quotations_approve': ['quotation.approve'],
      'quotation.approve': ['quotations_approve'],
      'tasks_view': ['task.view'],
      'task.view': ['tasks_view'],
      'tasks_create': ['task.create'],
      'task.create': ['tasks_create'],
      'tasks_update': ['task.update'],
      'task.update': ['tasks_update'],
      'tasks_assign': ['task.assign'],
      'task.assign': ['tasks_assign'],
      'reports_view': ['report.view'],
      'report.view': ['reports_view'],
      'masters_view': ['master.view'],
      'master.view': ['masters_view'],
      'masters_manage': ['master.manage'],
      'master.manage': ['masters_manage'],
      'vendor_invoices_view': ['vendor_invoice.view'],
      'vendor_invoice.view': ['vendor_invoices_view'],
      'vendor_invoices_create': ['vendor_invoice.create'],
      'vendor_invoice.create': ['vendor_invoices_create'],
      'company_profile_view': ['company.view'],
      'company.view': ['company_profile_view'],
      'company_profile_manage': ['company_settings.manage'],
      'company_settings.manage': ['company_profile_manage'],
    };

    for (const c of Array.from(candidates)) {
      const aliases = aliasMap[c];
      if (aliases) aliases.forEach((a) => candidates.add(a));
    }

    return Array.from(candidates).some((code) => perms.includes(code));
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, hasPermission, isLoading, error }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
