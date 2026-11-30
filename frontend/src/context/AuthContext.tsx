import React, { createContext, useContext, useState, useEffect } from 'react';
import { User } from '../types';
import { apiRequest } from '../services/api';

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (code: string, pass: string) => Promise<boolean>;
  logout: () => void;
  hasPermission: (module: string, action: string) => boolean;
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

  const login = async (code: string, pass: string): Promise<boolean> => {
    setIsLoading(true);
    setError(null);
    const res = await apiRequest('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ employee_code: code, password: pass }),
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

  const hasPermission = (module: string, action: string): boolean => {
    if (!user) return false;

    const role = user.role_name;

    // 1. Super Admin & Admin: Full unconditional enterprise access
    if (role === 'Admin' || role === 'Super Admin') return true;

    // 2. Customer Portal: strictly view-only sandbox on customer's own portal scope
    if (role === 'Customer Portal' || user.user_type === 'customer_portal') {
      const portalAllowed = ['projects', 'quotations', 'invoices', 'demands', 'project_allocations', 'project_customers', 'payments', 'profile', 'dashboard', 'support'];
      if (module === 'profile' && action === 'update') return true;
      return action === 'view' && portalAllowed.includes(module);
    }

    // 3. Manager & Project Manager: Comprehensive operational access to Builder ERP workflows
    if (role === 'Manager' || role === 'Project Manager') {
      // Core company-wide master configuration (Taxes, Currencies) requires explicit permission
      if (module === 'masters' && action === 'manage') {
        return user.permissions ? user.permissions.includes('masters_manage') : false;
      }
      // Sensitive direct stock balance adjustments require explicit permission
      if (module === 'stock' && (action === 'adjust' || action === 'override')) {
        return user.permissions ? user.permissions.includes(`${module}_${action}`) : false;
      }
      // Allowed Builder workflows for Manager
      const managerAllowedModules = [
        'projects',
        'project_allocations',
        'project_customers',
        'planning',
        'tasks',
        'customers',
        'vendors',
        'quotations',
        'invoices',
        'demands',
        'stock',
        'grn',
        'purchase_orders',
        'material_issue',
        'materials',
        'labours',
        'labour_work_logs',
        'labour_payments',
        'timesheets',
        'attendance',
        'equipment',
        'reports',
        'settings',
        'support',
        'profile',
        'dashboard',
      ];
      if (managerAllowedModules.includes(module)) {
        return true;
      }
    }

    // 4. Accounts Manager: Financial, Customer, Project Allocations, Receipts & Reports access
    if (role === 'Accounts Manager') {
      const accountsAllowed = [
        'projects', 'project_allocations', 'project_customers', 'customers', 'vendors',
        'quotations', 'invoices', 'demands', 'payments', 'reports', 'support', 'profile', 'dashboard'
      ];
      if (accountsAllowed.includes(module)) {
        return user.permissions ? (user.permissions.includes(`${module}_${action}`) || action === 'view') : action === 'view';
      }
    }

    // 3. Employee / Staff: Restricted strictly to assigned task execution & attendance
    if (role === 'Employee') {
      // External entity masters, commercial financial modules, and company masters are strictly forbidden
      const forbiddenForStaff = ['customers', 'vendors', 'quotations', 'invoices', 'masters'];
      if (forbiddenForStaff.includes(module)) {
        return false;
      }
      // Financial P&L and cost reports forbidden for staff
      if (module === 'reports' && ['profit-loss', 'collections-spending', 'invoice-aging', 'cost'].includes(action)) {
        return false;
      }
      // Allowed basic view modules
      if (action === 'view') {
        if (['attendance', 'tasks', 'payments', 'reports', 'settings', 'support', 'profile', 'dashboard', 'projects', 'materials'].includes(module)) {
          return true;
        }
      }
      // Field actions: attendance checkin/checkout, task completion update, timesheet logging
      if (['attendance', 'tasks', 'timesheets', 'labour_work_logs'].includes(module) && ['create', 'update'].includes(action)) {
        return true;
      }
    }

    // Fallback: check database-seeded role permissions array
    return user.permissions ? user.permissions.includes(`${module}_${action}`) : false;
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
