import { WorkCategoryProvider } from './context/WorkCategoryContext';
import React, { useState, useEffect } from 'react';
import { ToastContainer } from './components/common/Toast';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Login } from './pages/Login';
import { ForgotPassword } from './pages/ForgotPassword';
import { MainLayout } from './components/layout/MainLayout';
import { Dashboard } from './pages/Dashboard';
import { CustomerPortalDashboard } from './pages/CustomerPortalDashboard';
import { Employees } from './pages/Employees';
import { Projects } from './pages/Projects';
import { ProjectForm } from './pages/ProjectForm';
import { ProjectWorkspace } from './pages/ProjectWorkspace';
import { PlanningWorkspace } from './pages/PlanningWorkspace';
import { ProjectCreatePage } from './pages/ProjectCreatePage';
import { ProjectEditPage } from './pages/ProjectEditPage';

import { TaskDetailPage } from './pages/TaskDetailPage';
import { TaskEditPage } from './pages/TaskEditPage';
import { Tasks } from './pages/Tasks';
import { Attendance } from './pages/Attendance';
import { HrDashboard } from './pages/hr/HrDashboard';
import { LeaveManagement } from './pages/hr/LeaveManagement';
import { ShiftManagement } from './pages/hr/ShiftManagement';
import { SalaryStructureManagement } from './pages/hr/SalaryStructureManagement';
import { PayrollManagement } from './pages/hr/PayrollManagement';
import { SalaryAdvances } from './pages/hr/SalaryAdvances';
import { Payslips } from './pages/hr/Payslips';
import { HrReports } from './pages/hr/HrReports';
import { HrSettings } from './pages/hr/HrSettings';
import { Payments } from './pages/Payments';
import { Reports } from './pages/Reports';
import { ReportsHub } from './pages/ReportsHub';
import { Labours } from './pages/Labours';
import { ProjectWorkReport } from './pages/ProjectWorkReport';
import { ProjectProfitLossReport } from './pages/ProjectProfitLossReport';
import { ProjectWork } from './pages/ProjectWork';
import { Timesheets } from './pages/Timesheets';
import { TimesheetFormPage } from './pages/TimesheetFormPage';
import { Settings } from './pages/Settings';
import { Organizations } from './pages/Organizations';
import { Masters } from './pages/Masters';
import { Support } from './pages/Support';
import { GanttChartPage } from './pages/GanttChartPage';
import { Customers } from './pages/Customers';
import { Quotations } from './pages/Quotations';
import { QuotationForm } from './pages/QuotationForm';
import { QuotationView } from './pages/QuotationView';
import { SiteSurveys } from './pages/SiteSurveys';
import { SiteSurveyTemplates } from './pages/SiteSurveyTemplates';
import { InvoiceTemplates } from './pages/InvoiceTemplates';
import { ReceiptTemplates } from './pages/ReceiptTemplates';
import { Invoices } from './pages/Invoices';
import { DisciplineInvoices } from './pages/DisciplineInvoices';
import { InvoiceManagement } from './pages/InvoiceManagement';
import { DisciplineDemands } from './pages/DisciplineDemands';
import { Receipts } from './pages/Receipts';
import { PlannedVsActualReport } from './pages/PlannedVsActualReport';
import { Materials } from './pages/Materials';
import { MaterialQuotations } from './pages/MaterialQuotations';
import { ProcurementHub } from './pages/ProcurementHub';
import { Vendors } from './pages/Vendors';

import { WbsTemplates } from './pages/WbsTemplates';
import { LoadingSpinner } from './components/common/LoadingSpinner';
import { RequirePermission } from './components/common/RequirePermission';
import { PWAInstallPrompt } from './components/common/PWAInstallPrompt';
import { useModuleFilter } from './context/ModuleFilterContext';
import { useWorkCategory } from './context/WorkCategoryContext';
import { ShieldAlert } from 'lucide-react';

const AppContent: React.FC = () => {
  const { user, isLoading } = useAuth();
  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();
  const isDisciplineActive = moduleFilter === 'discipline' || clientModuleConfiguration === 'discipline_only';

  const roleName = (user?.role_name || '').toLowerCase();
  const isCustomerPortal = roleName.includes('customer portal') || user?.user_type === 'customer_portal';
  const isSuperAdmin = !isCustomerPortal && (roleName.includes('super admin') || roleName.includes('superadmin') || user?.role_id === 4);
  const isAdmin = !isCustomerPortal && !isSuperAdmin && (roleName.includes('admin') || user?.role_id === 1);
  const isAccounts = !isCustomerPortal && roleName.includes('accounts manager');
  const isManager = !isCustomerPortal && !isAccounts && (roleName.includes('manager') || user?.role_id === 2);
  const isEmployee = !isCustomerPortal && !isAccounts && (roleName.includes('employee') || roleName.includes('field staff') || user?.role_id === 3);
  const isSuperOrAdmin = isSuperAdmin || isAdmin;
  const isAdminOrAccounts = isSuperOrAdmin || isAccounts;
  
  // Initialize page from URL Path or Session Storage
  const getInitialPage = () => {
    let path = window.location.pathname.replace(/^\/+/, '');
    if (path) return path;
    const hash = window.location.hash.replace(/^#\/?/, '');
    if (hash) return hash;
    return sessionStorage.getItem('saved_page') || 'dashboard';
  };

  const [currentPage, setCurrentPage] = useState<string>(getInitialPage);
  const [authView, setAuthView] = useState<'login' | 'forgot-password'>('login');

  // Apply Company Theme Color globally (Super Admin only to avoid 403 on non-superadmin logins)
  useEffect(() => {
    if (!user || !isSuperAdmin) return;
    import('./services/api').then(({ apiRequest }) => {
      apiRequest<any>('/settings/company').then((res) => {
        const brandColor = res?.data?.primary_color;
        if (brandColor) {
          document.documentElement.style.setProperty('--primary-color', brandColor);
          document.documentElement.style.setProperty('--accent-primary', brandColor);
        }
      }).catch(() => {});
    });
  }, [user]);

  // Sync state to URL and sessionStorage
  useEffect(() => {
    // Phase 1 Redirection Map for legacy flat routes -> nested Workspace routes
    const redirects: Record<string, string> = {
      'projects': 'project/workspace/0/list',
      'projects/manage-work': 'project/workspace/0/manage-work',
      'tasks': 'project/workspace/0/tasks',
      'labours': 'project/workspace/0/labour-work',
      'materials': 'project/workspace/0/materials',
      'site-surveys': 'project/workspace/0/site-surveys',
      'timesheets': 'project/workspace/0/timesheets',
      'gantt-chart': 'project/workspace/0/gantt',
      'invoices': 'project/monthly-invoice',
      'project/invoices': 'project/monthly-invoice',
      'demands': 'project/workspace/0/demands',
      'discipline-demands': 'project/workspace/0/demands',
      'wbs-templates': 'masters?tab=wbs-templates',
      'employees': 'masters?tab=employees'
    };

    let targetPage = currentPage;
    if (redirects[currentPage]) {
      targetPage = redirects[currentPage];
      setCurrentPage(targetPage);
      return;
    }

    sessionStorage.setItem('saved_page', targetPage);
    
    // Update URL without hash if it differs
    const currentPath = window.location.pathname.replace(/^\/+/, '');
    if (currentPath !== targetPage) {
      window.history.pushState({}, '', `/${targetPage}`);
    }
  }, [currentPage]);

  // Listen to browser Back / Forward navigation
  useEffect(() => {
    const handlePopState = () => {
      let path = window.location.pathname.replace(/^\/+/, '');
      if (!path) {
        const hash = window.location.hash.replace(/^#\/?/, '');
        if (hash) path = hash;
      }
      if (path && path !== currentPage) {
        setCurrentPage(path);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentPage]);

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-primary)' }}>
        <LoadingSpinner />
      </div>
    );
  }

  if (!user) {
    if (authView === 'forgot-password') {
      return <ForgotPassword onBackToLogin={() => setAuthView('login')} />;
    }
    return <Login onForgotPassword={() => setAuthView('forgot-password')} />;
  }

  const renderContent = () => {
    const fallback = (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '65vh', padding: '2rem' }}>
        <div style={{ maxWidth: '480px', width: '100%', textAlign: 'center', padding: '2.5rem', borderRadius: '16px', background: 'var(--bg-card, #ffffff)', border: '1px solid var(--border-color, #e2e8f0)', boxShadow: '0 8px 30px rgba(0,0,0,0.08)' }}>
          <div style={{ width: '64px', height: '64px', borderRadius: '50%', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 1.25rem' }}>
            <ShieldAlert size={34} />
          </div>
          <h2 style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
            Access Denied
          </h2>
          <p style={{ fontSize: '0.92rem', color: 'var(--text-secondary)', marginBottom: '1.75rem', lineHeight: 1.5 }}>
            You do not have the required role or authorization to access this option. Please contact your system administrator.
          </p>
          <button
            onClick={() => nav('dashboard')}
            style={{ padding: '0.65rem 1.5rem', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#ffffff', fontWeight: 600, fontSize: '0.9rem', cursor: 'pointer', transition: 'all 0.15s ease' }}
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );

    const nav = (page: string) => setCurrentPage(page);

    // ── Customer Portal Isolation ──
    if (isCustomerPortal) {
      if (currentPage === 'profile' || currentPage === 'change-password') {
        return <Settings initialTab={currentPage === 'change-password' ? 'security' : 'profile'} />;
      }
      return <CustomerPortalDashboard currentPage={currentPage} onNavigate={nav} />;
    }

    // ── 1. Dynamic Task Routes inside Project Workspace ──
    // Route: project/workspace/:projectId/tasks/new
    if (currentPage.includes('/tasks/new')) {
      const match = currentPage.match(/project\/workspace\/(\d+)\/tasks\/new/);
      const projectId = match ? parseInt(match[1], 10) : 0;
      return (
        <RequirePermission module="tasks" action="create" fallback={fallback}>
          <TaskEditPage projectId={projectId} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // Route: project/workspace/:projectId/tasks/:taskId/edit
    if (currentPage.includes('/tasks/') && currentPage.endsWith('/edit')) {
      const match = currentPage.match(/project\/workspace\/(\d+)\/tasks\/(\d+)\/edit/);
      if (match) {
        const projectId = parseInt(match[1], 10);
        const taskId = parseInt(match[2], 10);
        return (
          <RequirePermission module="tasks" action="update" fallback={fallback}>
            <TaskEditPage projectId={projectId} taskId={taskId} onNavigate={nav} />
          </RequirePermission>
        );
      }
    }

    // Route: project/workspace/:projectId/tasks/:taskId (View Task Details)
    if (currentPage.includes('/tasks/')) {
      const match = currentPage.match(/project\/workspace\/(\d+)\/tasks\/(\d+)/);
      if (match) {
        const projectId = parseInt(match[1], 10);
        const taskId = parseInt(match[2], 10);
        return (
          <RequirePermission module="tasks" action="view" fallback={fallback}>
            <TaskDetailPage projectId={projectId} taskId={taskId} onNavigate={nav} />
          </RequirePermission>
        );
      }
    }

    // ── 1b. Dynamic Timesheet Routes inside Project Workspace ──
    // Route: project/workspace/:projectId/timesheets/new
    if (currentPage.includes('/timesheets/new')) {
      const match = currentPage.match(/project\/workspace\/(\d+)\/timesheets\/new/);
      const projectId = match ? parseInt(match[1], 10) : 0;
      return (
        <RequirePermission module="timesheets" action="create" fallback={fallback}>
          <TimesheetFormPage projectId={projectId} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // Route: project/workspace/:projectId/timesheets/:timesheetId/edit
    if (currentPage.includes('/timesheets/') && currentPage.endsWith('/edit')) {
      const match = currentPage.match(/project\/workspace\/(\d+)\/timesheets\/(\d+)\/edit/);
      if (match) {
        const projectId = parseInt(match[1], 10);
        const timesheetId = parseInt(match[2], 10);
        return (
          <RequirePermission module="timesheets" action="update" fallback={fallback}>
            <TimesheetFormPage projectId={projectId} timesheetId={timesheetId} onNavigate={nav} />
          </RequirePermission>
        );
      }
    }

    // ── 2. Dynamic Project Routes ──
    // Route: project/new or projects/create
    if (currentPage === 'project/new' || currentPage === 'projects/create') {
      return (
        <RequirePermission module="projects" action="create" fallback={fallback}>
          <ProjectCreatePage onNavigate={nav} />
        </RequirePermission>
      );
    }

    // Route: project/:id/edit or projects/edit/:id
    if (currentPage.startsWith('project/') && currentPage.endsWith('/edit')) {
      const match = currentPage.match(/project\/(\d+)\/edit/);
      const id = match ? parseInt(match[1], 10) : 0;
      return (
        <RequirePermission module="projects" action="update" fallback={fallback}>
          <ProjectEditPage projectId={id} onNavigate={nav} />
        </RequirePermission>
      );
    }
    if (currentPage.startsWith('projects/edit/')) {
      const id = parseInt(currentPage.split('/').pop() || '0', 10);
      return (
        <RequirePermission module="projects" action="update" fallback={fallback}>
          <ProjectEditPage projectId={id} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // Route: project/workspace or project/workspace/:projectId/:tab
    if (currentPage.startsWith('project/workspace') || currentPage.startsWith('projects/workspace')) {
      const parts = currentPage.split('?');
      const segments = parts[0].split('/');
      let projectId: number | undefined = undefined;
      let initialTab = 'list';

      if (segments.length >= 3 && !isNaN(Number(segments[2])) && Number(segments[2]) > 0) {
        projectId = parseInt(segments[2], 10);
        if (segments.length >= 4) {
          initialTab = segments[3];
        }
      } else {
        initialTab = 'list';
      }

      if (parts[1]) {
        const params = new URLSearchParams(parts[1]);
        if (params.has('tab')) initialTab = params.get('tab')!;
      }

      return (
        <RequirePermission module="projects" action="view" fallback={fallback}>
          <ProjectWorkspace projectId={projectId} initialTab={initialTab} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // ── 2.5 Planning Workspace Route ──
    if (currentPage.startsWith('planning/workspace')) {
      if (isEmployee) return fallback;
      const parts = currentPage.split('?');
      const segments = parts[0].split('/');
      let planningId: number | undefined = undefined;
      let initialTab = 'list';

      if (segments.length >= 3 && !isNaN(Number(segments[2]))) {
        planningId = parseInt(segments[2], 10);
        if (segments.length >= 4) {
          initialTab = segments[3];
        }
      }

      if (parts[1]) {
        const params = new URLSearchParams(parts[1]);
        if (params.has('tab')) initialTab = params.get('tab')!;
      }

      return (
        <RequirePermission module="projects" action="view" fallback={fallback}>
          <PlanningWorkspace planningId={planningId} initialTab={initialTab} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // ── 3. Quotation Routes ──
    if (currentPage.startsWith('quotations/edit/')) {
      if (!isAdminOrAccounts) return fallback;
      const id = parseInt(currentPage.split('/').pop() || '0', 10);
      return <RequirePermission module="quotations" action="update" fallback={fallback}><QuotationForm quotationId={id} onBack={() => setCurrentPage('quotations')} onNavigate={nav} /></RequirePermission>;
    }
    if (currentPage.startsWith('quotations/view/')) {
      if (!isAdminOrAccounts && !isManager) return fallback;
      const id = parseInt(currentPage.split('/').pop() || '0', 10);
      return <RequirePermission module="quotations" action="view" fallback={fallback}><QuotationView quotationId={id} onBack={() => setCurrentPage('quotations')} onNavigate={nav} /></RequirePermission>;
    }

    // ── 3.4 Site Survey Template Edit Route ──
    if (currentPage.startsWith('site-survey-templates/edit/')) {
      const id = parseInt(currentPage.split('/').pop() || '0', 10);
      return <RequirePermission module="site_surveys" action="update" fallback={fallback}><SiteSurveyTemplates initialMode="edit" initialEditId={id} onNavigate={nav} /></RequirePermission>;
    }

    // ── 3.5 Master Routes (Single Master Workspace with Tab Routing) ──
    if (currentPage.startsWith('masters')) {
      if (!isSuperOrAdmin) return fallback;
      const parts = currentPage.split('?');
      let initialTab: string | undefined = undefined;
      let initialAction: string | undefined = undefined;

      if (parts[1]) {
        const params = new URLSearchParams(parts[1]);
        if (params.has('tab')) initialTab = params.get('tab')!;
        if (params.has('action')) initialAction = params.get('action')!;
      }

      const segments = parts[0].split('/');
      if (segments.length >= 2 && segments[1]) {
        if (!initialTab) {
          initialTab = segments[1] === 'allocation-categories' ? 'allocation_categories' : segments[1];
        }
        if (segments.length >= 3 && segments[2]) {
          initialAction = segments[2];
        }
      }

      return (
        <RequirePermission module="masters" action="manage" fallback={fallback}>
          <Masters initialTab={initialTab} initialAction={initialAction} onNavigate={nav} />
        </RequirePermission>
      );
    }

    // ── 4. Standard App Pages & Old Route Redirects ──
    switch (currentPage) {
      case 'dashboard': 
        return <Dashboard onNavigate={nav} />;
      
      // Project Workspace (Primary Route) Fallback
      case 'project-work':
        return <RequirePermission module="projects" action="view" fallback={fallback}><ProjectWork /></RequirePermission>;

      case 'project/workspace':
        return <RequirePermission module="projects" action="view" fallback={fallback}><ProjectWorkspace onNavigate={nav} /></RequirePermission>;

      case 'attendance':
        return <RequirePermission module="attendance" action="view" fallback={fallback}><Attendance /></RequirePermission>;

      // HR Management & Payroll Module Routes
      case 'hr/dashboard':
        return <RequirePermission module="hr.dashboard.view" fallback={fallback}><HrDashboard onNavigate={nav} /></RequirePermission>;
      case 'hr/employees':
        return <RequirePermission module="employees" action="view" fallback={fallback}><Employees /></RequirePermission>;
      case 'hr/attendance':
        return <RequirePermission module="attendance" action="view" fallback={fallback}><Attendance /></RequirePermission>;
      case 'hr/leaves':
        return <RequirePermission module="hr.leave.view" fallback={fallback}><LeaveManagement /></RequirePermission>;
      case 'hr/shifts':
        return <RequirePermission module="hr.shift.view" fallback={fallback}><ShiftManagement /></RequirePermission>;
      case 'hr/payroll':
        return <RequirePermission module="hr.payroll.view" fallback={fallback}><PayrollManagement /></RequirePermission>;
      case 'hr/salary-structures':
        return <RequirePermission module="hr.salary.view" fallback={fallback}><SalaryStructureManagement /></RequirePermission>;
      case 'hr/advances':
        return <RequirePermission module="hr.advance.view" fallback={fallback}><SalaryAdvances /></RequirePermission>;
      case 'hr/payslips':
        return <RequirePermission module="hr.payslip.view" fallback={fallback}><Payslips /></RequirePermission>;
      case 'hr/reports':
        return <RequirePermission module="hr.reports.view" fallback={fallback}><HrReports /></RequirePermission>;
      case 'hr/settings':
        return <RequirePermission module="hr.settings.manage" fallback={fallback}><HrSettings /></RequirePermission>;

      case 'discipline-invoices':
      case 'project/monthly-invoice':
      case 'project/invoices':
      case 'invoices':
        if (isDisciplineActive) {
          return (
            <RequirePermission module="projects" action="view" fallback={fallback}>
              <ProjectWorkspace onNavigate={nav} initialTab="invoices" />
            </RequirePermission>
          );
        }
        return <RequirePermission module="invoices" action="view" fallback={fallback}><Invoices /></RequirePermission>;

      // Country-Wise Dynamic Invoice Management (Nested under Master)
      case 'invoice-management':
      case 'invoice-management/templates':
      case 'invoice-management/countries':
      case 'invoice-management/settings':
        if (isEmployee) return fallback;
        return (
          <RequirePermission module="masters" action="manage" fallback={fallback}>
            <Masters initialTab="invoice_templates" onNavigate={nav} />
          </RequirePermission>
        );

      case 'invoice-management/history':
        if (isEmployee) return fallback;
        return <RequirePermission module="invoices" action="view" fallback={fallback}><ProjectWorkspace onNavigate={nav} initialTab="invoices" /></RequirePermission>;

      case 'demands':
        if (isEmployee) return fallback;
        return (
          <RequirePermission module="demands" action="view" fallback={fallback}>
            <ProjectWorkspace onNavigate={nav} initialTab="demands" />
          </RequirePermission>
        );

      case 'receipts':
        if (isEmployee) return fallback;
        if (isDisciplineActive) {
          return (
            <RequirePermission module="projects" action="view" fallback={fallback}>
              <ProjectWorkspace onNavigate={nav} initialTab="invoices" />
            </RequirePermission>
          );
        }
        return <RequirePermission module="invoices" action="view" fallback={fallback}><Receipts /></RequirePermission>;

      // Planning Workspace (Primary Route) Fallback
      case 'planning/workspace':
        if (isEmployee) return fallback;
        return <RequirePermission module="projects" action="view" fallback={fallback}><PlanningWorkspace onNavigate={nav} /></RequirePermission>;

      case 'customers':
        return <RequirePermission module="customers" action="view" fallback={fallback}><Customers /></RequirePermission>;
      case 'vendors':
      case 'vendors?tab=suppliers':
        return <RequirePermission module="vendors" action="view" fallback={fallback}><Vendors /></RequirePermission>;
      case 'quotations':
        if (!isAdminOrAccounts && !isManager) return fallback;
        return <RequirePermission module="quotations" action="view" fallback={fallback}><Quotations onNavigate={nav} /></RequirePermission>;
      case 'quotations/create':
        if (!isAdminOrAccounts) return fallback;
        return <RequirePermission module="quotations" action="create" fallback={fallback}><QuotationForm onBack={() => setCurrentPage('quotations')} onNavigate={nav} /></RequirePermission>;
      case 'employees': 
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="employees" onNavigate={nav} /></RequirePermission>;
      case 'payments': 
        if (isEmployee) return fallback;
        return <RequirePermission module="payments" action="view" fallback={fallback}><Payments /></RequirePermission>;
      
      // Reports Hub & Individual Report Pages
      case 'reports': 
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub onNavigate={nav} /></RequirePermission>;
      case 'reports/project-work':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="project-work" onNavigate={nav} /></RequirePermission>;
      case 'reports/project-profit-loss':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="profit-loss" onNavigate={nav} /></RequirePermission>;
      case 'reports/planned-vs-actual':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="planned-vs-actual" onNavigate={nav} /></RequirePermission>;
      case 'reports/collections-spending':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="collections-spending" onNavigate={nav} /></RequirePermission>;
      case 'reports/cost':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="collections-spending" onNavigate={nav} /></RequirePermission>;
      case 'reports/invoice-aging':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="invoice-aging" onNavigate={nav} /></RequirePermission>;
      case 'reports/equipment':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="equipment" onNavigate={nav} /></RequirePermission>;
      case 'reports/attendance':
        return <RequirePermission module="attendance" action="view" fallback={fallback}><ReportsHub initialTab="attendance" initialReport="emp-attendance-1" onNavigate={nav} /></RequirePermission>;
      case 'reports/quotation':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="attendance" initialReport="quotation" onNavigate={nav} /></RequirePermission>;
      case 'reports/wbs':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="attendance" initialReport="wbs" onNavigate={nav} /></RequirePermission>;
      case 'reports/labour-employee':
        if (isEmployee) return fallback;
        return <RequirePermission module="reports" action="view" fallback={fallback}><ReportsHub initialTab="attendance" initialReport="labour-employee" onNavigate={nav} /></RequirePermission>;
      case 'reports/material':
        if (isEmployee) return fallback;
        return <RequirePermission module="site_surveys" action="view" fallback={fallback}><SiteSurveys initialTab="material" /></RequirePermission>;
      case 'reports/invoice':
        if (isEmployee) return fallback;
        if (moduleFilter === 'discipline') {
          return (
            <RequirePermission module="invoices" action="view" fallback={fallback}>
              <DisciplineInvoices initialTab="reports" />
            </RequirePermission>
          );
        }
        return <RequirePermission module="invoices" action="view" fallback={fallback}><Invoices /></RequirePermission>;
      
      // Masters & Procurement
      case 'procurement':
      case 'procurement/stock':
      case 'procurement/grn':
      case 'procurement/po':
      case 'procurement/indents':
      case 'procurement/issues':
      case 'procurement/warehouse':
      case 'procurement/invoices':
      case 'procurement/supplier-invoices':
      case 'procurement/reports':
      case 'reports/procurement':
        if (isEmployee) return fallback;
        const procTab = currentPage.includes('reports')
          ? 'reports'
          : currentPage.includes('invoice')
          ? 'invoices'
          : currentPage.includes('grn')
          ? 'grn'
          : currentPage.includes('po') || currentPage.includes('indents')
          ? 'po'
          : currentPage.includes('issues')
          ? 'issues'
          : 'stock';
        return (
          <RequirePermission module="stock" action="view" fallback={fallback}>
            <ProcurementHub initialTab={procTab} />
          </RequirePermission>
        );

      case 'site-survey-templates':
        return <RequirePermission module="site_surveys" action="view" fallback={fallback}><SiteSurveyTemplates onNavigate={nav} /></RequirePermission>;
      case 'invoice-templates':
        return <RequirePermission module="invoices" action="view" fallback={fallback}><InvoiceTemplates /></RequirePermission>;
      case 'receipt-templates':
        return <RequirePermission module="receipts" action="view" fallback={fallback}><ReceiptTemplates /></RequirePermission>;
      case 'site-survey-templates/create':
        return <RequirePermission module="site_surveys" action="create" fallback={fallback}><SiteSurveyTemplates initialMode="create" onNavigate={nav} /></RequirePermission>;
      case 'materials':
        return <RequirePermission module="materials" action="view" fallback={fallback}><Materials /></RequirePermission>;
      case 'material-quotations':
        if (isEmployee) return fallback;
        return <RequirePermission module="materials" action="view" fallback={fallback}><MaterialQuotations /></RequirePermission>;

      case 'wbs-templates':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="wbs_templates" onNavigate={nav} /></RequirePermission>;
      case 'masters': 
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters onNavigate={nav} /></RequirePermission>;
      case 'masters/project-types':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="project_types" onNavigate={nav} /></RequirePermission>;
      case 'masters/terms-templates':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="terms_templates" onNavigate={nav} /></RequirePermission>;
      case 'masters/labour-types':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="labour_types" onNavigate={nav} /></RequirePermission>;
      case 'masters/units':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="units" onNavigate={nav} /></RequirePermission>;
      case 'masters/communities':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="communities" onNavigate={nav} /></RequirePermission>;
      case 'masters/currency':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="currencies" onNavigate={nav} /></RequirePermission>;
      case 'masters/taxes':
        if (!isSuperOrAdmin) return fallback;
        return <RequirePermission module="masters" action="manage" fallback={fallback}><Masters initialTab="taxes" onNavigate={nav} /></RequirePermission>;

      case 'profile':
      case 'change-password':
        return <Settings initialTab={currentPage === 'change-password' ? 'security' : 'profile'} />;

      case 'organizations':
        return isSuperAdmin ? <Organizations /> : <Settings initialTab="profile" />;
      case 'settings':
        if (!isSuperOrAdmin) return fallback;
        return <Settings initialTab={isSuperAdmin ? undefined : 'profile'} />;

      case 'settings/work-category':
      case 'settings/modules':
      case 'settings/notifications':
      case 'settings/email':
        if (!isSuperAdmin) return fallback;
        const initialSettingsTab =
          currentPage === 'settings/work-category' || currentPage === 'settings/modules'
            ? 'project-config'
            : currentPage === 'settings/notifications'
            ? 'notifications'
            : currentPage === 'settings/email'
            ? 'email'
            : undefined;
        return <Settings initialTab={initialSettingsTab} />;
      case 'support':
        return <Support />;
      default: 
        return <Dashboard onNavigate={nav} />;
    }
  };

  return (
    <MainLayout currentPage={currentPage} onNavigate={(page) => setCurrentPage(page)}>
      {renderContent()}
    </MainLayout>
  );
};

import { ConfirmationProvider } from './context/ConfirmationContext';
import { ModuleFilterProvider } from './context/ModuleFilterContext';
import { TerminologyProvider } from './context/TerminologyContext';

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <ModuleFilterProvider>
        <WorkCategoryProvider>
          <TerminologyProvider>
            <ConfirmationProvider>
              <ToastContainer />
              <AppContent />
              <PWAInstallPrompt />
            </ConfirmationProvider>
          </TerminologyProvider>
        </WorkCategoryProvider>
      </ModuleFilterProvider>
    </AuthProvider>
  );
};

export default App;
