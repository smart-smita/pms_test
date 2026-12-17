import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useWorkCategory } from '../../context/WorkCategoryContext';
import { useModuleFilter } from '../../context/ModuleFilterContext';
import { useTerminology } from '../../context/TerminologyContext';
import {
  LayoutDashboard,
  LayoutTemplate,
  ClipboardCheck,
  Camera,
  FileText,
  CalendarCheck,
  FolderKanban,
  Package,
  Receipt,
  Sliders,
  FileBarChart,
  Settings,
  HelpCircle,
  Bell,
  Mail,
  ChevronDown,
  ChevronUp,
  Boxes,
  Truck,
  ArrowLeftRight,
  Layers,
  Briefcase,
  Users,
  User,
  Ruler,
  Coins,
  Percent,
  Building2,
  TrendingUp,
  Scale,
  Wallet,
  Wrench,
  FileSpreadsheet,
  Rocket,
  ShieldCheck,
  Warehouse,
  PanelLeftClose,
  PanelLeftOpen,
  ChevronRight,
  Menu,
  Globe,
  History,
  X
} from 'lucide-react';

interface SidebarProps {
  currentPage: string;
  onNavigate: (page: string) => void;
  isOpen: boolean;
  onClose: () => void;
  isCollapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentPage,
  onNavigate,
  isOpen,
  onClose,
  isCollapsed = false,
  onToggleCollapse,
}) => {
  const { user, hasPermission } = useAuth();
  const { isMaterialEnabled, isLabourEnabled, isDisciplineEnabled, clientModuleConfiguration } = useWorkCategory();
  const { moduleFilter, setModuleFilter } = useModuleFilter();
  const { translateText } = useTerminology();

  const roleName = String(user?.role_name || '');
  const isSuperAdmin = roleName === 'Super Admin' || user?.role_id === 4 || user?.employee_code === 'SUPERADMIN001';
  const isAdmin = roleName === 'Admin' || user?.role_id === 1;
  const isAccounts = roleName === 'Accounts Manager' || user?.role_id === 2543;
  const isCustomerPortal = roleName === 'Customer Portal' || user?.user_type === 'customer_portal';
  const isManager = roleName === 'Manager' || roleName === 'Project Manager' || user?.role_id === 2 || user?.role_id === 2540;
  const isEmployee = roleName === 'Employee' || user?.role_id === 3 || user?.role_id === 2541 || user?.role_id === 2542;
  const isSuperOrAdmin = isSuperAdmin || isAdmin;
  const isAdminOrManager = isSuperOrAdmin || isManager || isAccounts;

  // Workspaces based on client installation and active moduleFilter
  const isLabourWorkspace = clientModuleConfiguration === 'labour_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'labour');
  const isMaterialsWorkspace = clientModuleConfiguration === 'materials_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'materials');
  const isDisciplineWorkspace = clientModuleConfiguration === 'discipline_only' || (clientModuleConfiguration === 'all_modules' && moduleFilter === 'discipline');

  const handleNav = (page: string) => {
    onNavigate(page);
    if (window.innerWidth < 1024) {
      onClose();
    }
  };

  // Route activity matchers
  const isProjectSubActive = (page: string) =>
    page.startsWith('project') ||
    page === 'projects' ||
    page.startsWith('projects/');

  const isProcurementSubActive = (page: string) =>
    page.startsWith('procurement') ||
    page === 'procurement';

  const isMasterSubActive = (page: string) =>
    page === 'masters' ||
    page.startsWith('masters') ||
    page === 'vendors' ||
    page === 'invoice-management' ||
    page.startsWith('invoice-management');

  const isReportsSubActive = (page: string) =>
    page.startsWith('reports') ||
    page === 'reports';

  const isHrSubActive = (page: string) => page.startsWith('hr/');

  const isSettingsActive = (page: string) =>
    page.startsWith('settings') ||
    page === 'settings' ||
    page === 'profile' ||
    page === 'change-password';

  const getActiveMasterTabSlug = (page: string): string => {
    if (page === 'vendors') return 'vendors';
    if (page === 'invoice-management' || page.startsWith('invoice-management')) return 'invoice-management';
    if (!page.startsWith('masters')) return '';
    const parts = page.split('?');
    if (parts[1]) {
      const params = new URLSearchParams(parts[1]);
      if (params.has('tab')) return params.get('tab') || '';
    }
    if (parts[0].includes('/')) {
      return parts[0].split('/')[1] || '';
    }
    return '';
  };

  const currentMasterTabSlug = getActiveMasterTabSlug(currentPage);

  // Accordion state
  const [isProcurementExpanded, setIsProcurementExpanded] = useState(() => isProcurementSubActive(currentPage));
  const [isMasterExpanded, setIsMasterExpanded] = useState(() => isMasterSubActive(currentPage));
  const [expandedMasterCats, setExpandedMasterCats] = useState<Record<string, boolean>>({
    templates: true,
    workforce: false,
    project_work: false,
    procurement: false,
    financial: false,
  });
  const [isHrExpanded, setIsHrExpanded] = useState(() => isHrSubActive(currentPage));
  const [isReportsExpanded, setIsReportsExpanded] = useState(() => isReportsSubActive(currentPage));

  useEffect(() => {
    if (isProcurementSubActive(currentPage)) setIsProcurementExpanded(true);
    if (isMasterSubActive(currentPage)) setIsMasterExpanded(true);
    if (isReportsSubActive(currentPage)) setIsReportsExpanded(true);
  }, [currentPage]);

  // 1. Dynamic Dashboard Title
  const getDashboardTitle = () => {
    if (isLabourWorkspace) return 'Labour Dashboard';
    if (isMaterialsWorkspace) return 'Materials Dashboard';
    if (isDisciplineWorkspace) return 'Discipline Dashboard';
    return 'Dashboard';
  };

  // 5. Procurement & Stock Submenu Items
  const procurementSubmenu = [
    {
      id: 'procurement/indents',
      label: 'Materials Procurement',
      icon: Package,
    },
    {
      id: 'procurement/po',
      label: 'Purchase Orders',
      icon: FileText,
    },
    {
      id: 'procurement/grn',
      label: 'Goods Receipt Note (GRN)',
      icon: Truck,
    },
    {
      id: 'procurement/issues',
      label: 'Material Issues',
      icon: ArrowLeftRight,
    },
    {
      id: 'procurement/warehouse',
      label: 'Warehouse & Stores',
      icon: Warehouse,
    },
    {
      id: 'procurement/stock',
      label: 'Stock Management',
      icon: Boxes,
    },
    {
      id: 'reports/procurement',
      label: 'Stock Reports',
      icon: FileBarChart,
    },
  ];

  // 7. Master Submenu Items (Dynamically Filtered per Module)
  const masterSubmenu = isDisciplineWorkspace
    ? [
      {
        id: 'masters/quotation-format-templates',
        tabSlug: 'quotation-format-templates',
        label: 'Discipline Quotation Templates',
        icon: FileText,
      },
      {
        id: 'masters?tab=invoice-management',
        tabSlug: 'invoice-management',
        label: 'Invoice Management',
        icon: Receipt,
      },
      {
        id: 'site-survey-templates',
        tabSlug: 'site-survey-templates',
        label: 'Site Survey Templates',
        icon: Camera,
      },
      {
        id: 'invoice-templates',
        tabSlug: 'invoice-templates',
        label: 'Invoice Templates',
        icon: FileText,
      },
      {
        id: 'receipt-templates',
        tabSlug: 'receipt-templates',
        label: 'Receipt Templates',
        icon: Receipt,
      },
      {
        id: 'masters?tab=wbs-templates',
        tabSlug: 'wbs-templates',
        label: 'Discipline Templates',
        icon: Layers,
      },
      {
        id: 'masters?tab=terms',
        tabSlug: 'terms',
        label: 'Discipline Terms & Slabs',
        icon: FileText,
      },
      {
        id: 'masters?tab=employees',
        tabSlug: 'employees',
        label: 'Employees',
        icon: Users,
      },
      {
        id: 'masters?tab=units',
        tabSlug: 'units',
        label: 'Units & Disciplines',
        icon: Ruler,
      },
      {
        id: 'masters?tab=allocation-categories',
        tabSlug: 'allocation-categories',
        label: 'Allocation Categories',
        icon: Layers,
      },
      {
        id: 'masters?tab=project-types',
        tabSlug: 'project-types',
        label: 'Project Types',
        icon: FolderKanban,
      },
      {
        id: 'masters?tab=currency',
        tabSlug: 'currency',
        label: 'Currency',
        icon: Coins,
      },
      {
        id: 'masters?tab=taxes',
        tabSlug: 'taxes',
        label: 'Taxes',
        icon: Percent,
      },
    ]
    : isLabourWorkspace
      ? [
        {
          id: 'masters?tab=employees',
          tabSlug: 'employees',
          label: 'Employees',
          icon: Users,
        },
        {
          id: 'masters?tab=labour',
          tabSlug: 'labour',
          label: 'Labour & Contractors',
          icon: Briefcase,
        },
        {
          id: 'masters?tab=labour_discipline_templates',
          tabSlug: 'labour_discipline_templates',
          label: 'Labour Discipline Templates',
          icon: FileText,
        },
        {
          id: 'masters/quotation-format-templates',
          tabSlug: 'quotation-format-templates',
          label: 'Labour Quotation Templates',
          icon: FileText,
        },
        {
          id: 'masters?tab=invoice-management',
          tabSlug: 'invoice-management',
          label: 'Invoice Management',
          icon: Receipt,
        },
        {
          id: 'masters?tab=project-types',
          tabSlug: 'project-types',
          label: 'Project Types',
          icon: FolderKanban,
        },
        {
          id: 'masters?tab=calendars',
          tabSlug: 'calendars',
          label: 'Calendars & Holidays',
          icon: CalendarCheck,
        },
        {
          id: 'masters?tab=currency',
          tabSlug: 'currency',
          label: 'Currency',
          icon: Coins,
        },
        {
          id: 'masters?tab=taxes',
          tabSlug: 'taxes',
          label: 'Taxes',
          icon: Percent,
        },
      ]
      : isMaterialsWorkspace
        ? [
          {
            id: 'masters?tab=materials',
            tabSlug: 'materials',
            label: 'Materials Master',
            icon: Package,
          },
          {
            id: 'masters/quotation-format-templates',
            tabSlug: 'quotation_format_templates',
            label: 'Materials Quotation Templates',
            icon: LayoutTemplate,
          },
          {
            id: 'site-survey-templates',
            tabSlug: 'site_survey_templates',
            label: 'Site Survey Templates',
            icon: ClipboardCheck,
          },
          {
            id: 'masters?tab=equipment',
            tabSlug: 'equipment',
            label: 'Equipment Master',
            icon: Wrench,
          },
          {
            id: 'masters?tab=stores',
            tabSlug: 'stores',
            label: 'Stores & Warehouses',
            icon: Warehouse,
          },
          {
            id: 'masters?tab=units',
            tabSlug: 'units',
            label: 'Units of Measure',
            icon: Ruler,
          },
          {
            id: 'masters?tab=invoice-management',
            tabSlug: 'invoice-management',
            label: 'Invoice Management',
            icon: Receipt,
          },
          {
            id: 'masters?tab=project-types',
            tabSlug: 'project-types',
            label: 'Project Types',
            icon: FolderKanban,
          },
          {
            id: 'masters?tab=currency',
            tabSlug: 'currency',
            label: 'Currency',
            icon: Coins,
          },
          {
            id: 'masters?tab=taxes',
            tabSlug: 'taxes',
            label: 'Taxes',
            icon: Percent,
          },
        ]
        : [
          // All Modules: unified without duplication
          {
            id: 'masters?tab=project-types',
            tabSlug: 'project-types',
            label: 'Project Types',
            icon: FolderKanban,
          },
          ...(isDisciplineEnabled ? [
            {
              id: 'masters/quotation-format-templates',
              tabSlug: 'quotation-format-templates',
              label: 'Discipline Quotation Templates',
              icon: FileText,
            },
            {
              id: 'masters?tab=wbs-templates',
              tabSlug: 'wbs-templates',
              label: 'Discipline Templates',
              icon: Layers,
            },
            {
              id: 'masters?tab=terms',
              tabSlug: 'terms',
              label: 'Terms & Conditions',
              icon: FileText,
            },
          ] : []),
          ...(isMaterialEnabled ? [
            {
              id: 'masters?tab=materials',
              tabSlug: 'materials',
              label: 'Materials',
              icon: Package,
            },
            {
              id: 'masters?tab=equipment',
              tabSlug: 'equipment',
              label: 'Equipment & Plant',
              icon: Wrench,
            },
            {
              id: 'masters?tab=stores',
              tabSlug: 'stores',
              label: 'Stores & Warehouses',
              icon: Warehouse,
            },
          ] : []),
          ...(isLabourEnabled ? [
            {
              id: 'masters?tab=employees',
              tabSlug: 'employees',
              label: 'Employees',
              icon: Users,
            },
            {
              id: 'masters?tab=labour',
              tabSlug: 'labour',
              label: 'Labour & Contractors',
              icon: Briefcase,
            },
          ] : []),
          {
            id: 'masters?tab=allocation-categories',
            tabSlug: 'allocation-categories',
            label: 'Allocation Categories',
            icon: Layers,
          },
          {
            id: 'masters?tab=units',
            tabSlug: 'units',
            label: isDisciplineEnabled ? 'Units & Disciplines' : 'Units of Measure',
            icon: Ruler,
          },
          {
            id: 'masters?tab=communities',
            tabSlug: 'communities',
            label: 'Communities',
            icon: Building2,
          },
          {
            id: 'masters?tab=currency',
            tabSlug: 'currency',
            label: 'Currency',
            icon: Coins,
          },
          {
            id: 'masters?tab=taxes',
            tabSlug: 'taxes',
            label: 'Taxes',
            icon: Percent,
          },
          {
            id: 'masters?tab=invoice-management',
            tabSlug: 'invoice-management',
            label: 'Invoice Management',
            icon: Receipt,
          },
          ...(isLabourEnabled ? [
            {
              id: 'masters?tab=calendars',
              tabSlug: 'calendars',
              label: 'Calendars & Holidays',
              icon: CalendarCheck,
            },
          ] : []),
        ];

  // 8. Reports Submenu Items (Dynamically Filtered per Module & Role)
  const allReports = [
    {
      id: 'reports',
      label: 'All Reports Hub',
      icon: FileBarChart,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports',
    },
    {
      id: 'reports/project-work',
      label: 'Project Work Report',
      icon: Briefcase,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/project-work',
    },
    {
      id: 'reports/project-profit-loss',
      label: 'Project P&L Report',
      icon: TrendingUp,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/project-profit-loss',
    },
    {
      id: 'reports/planned-vs-actual',
      label: 'Planned vs Actual',
      icon: Scale,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/planned-vs-actual',
    },
    {
      id: 'reports/attendance',
      label: 'Attendance Report',
      icon: CalendarCheck,
      isAllowed: hasPermission('attendance', 'view') || hasPermission('reports', 'view') || isAdminOrManager || isEmployee,
      isActive: currentPage === 'reports/attendance',
    },
    {
      id: 'reports/collections-spending',
      label: 'Collections vs Spending',
      icon: Wallet,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/collections-spending' || currentPage === 'reports/cost',
    },
    {
      id: 'reports/invoice-aging',
      label: 'Invoice Aging',
      icon: Receipt,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/invoice-aging',
    },
    {
      id: 'reports/equipment',
      label: 'Equipment Utilization',
      icon: Wrench,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/equipment',
    },
    {
      id: 'reports/procurement',
      label: 'Material & Stock Reports',
      icon: Package,
      isAllowed: isMaterialEnabled && (hasPermission('stock', 'view') || hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/procurement' || currentPage === 'procurement/reports',
    },
    {
      id: 'reports/labour-employee',
      label: 'Labour & Employee Work',
      icon: Users,
      isAllowed: isLabourEnabled && !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/labour-employee',
    },
    {
      id: 'reports/quotation',
      label: 'Quotation Report',
      icon: FileText,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/quotation',
    },
    {
      id: 'reports/wbs',
      label: 'Discipline Report',
      icon: Layers,
      isAllowed: !isEmployee && (hasPermission('reports', 'view') || isAdminOrManager),
      isActive: currentPage === 'reports/wbs',
    },
  ];

  const filteredReportsSubmenu = isEmployee ? [] : allReports.filter((item) => {
    if (!item.isAllowed) return false;
    if (isDisciplineWorkspace) {
      const allowedDisciplineReports = [
        'reports',
        'reports/attendance',
        'reports/project-work',
        'reports/quotation',
        'reports/wbs',
        'reports/invoice-aging',
      ];
      return allowedDisciplineReports.includes(item.id);
    }
    if (isLabourWorkspace) {
      const allowedLabourReports = [
        'reports',
        'reports/attendance',
        'reports/labour-employee',
        'reports/project-work',
        'reports/project-profit-loss',
      ];
      return allowedLabourReports.includes(item.id);
    }
    if (isMaterialsWorkspace) {
      const allowedMaterialReports = [
        'reports',
        'reports/attendance',
        'reports/procurement',
        'reports/project-work',
        'reports/project-profit-loss',
        'reports/collections-spending',
      ];
      return allowedMaterialReports.includes(item.id);
    }
    // "All" module - exclude Monthly Invoices Report from sidebar (accessed via Reports Hub directly)
    return item.id !== 'reports/invoice';
  });

  const renderNavButton = (
    id: string,
    label: string,
    Icon: any,
    isActive: boolean,
    isAllowed: boolean = true
  ) => {
    if (!isAllowed) return null;
    return (
      <button
        onClick={() => handleNav(id)}
        style={{
          width: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'flex-start',
          gap: isCollapsed ? '0' : '0.85rem',
          padding: isCollapsed ? '0.65rem 0' : '0.65rem 0.85rem',
          borderRadius: '10px',
          border: 'none',
          background: isActive ? '#4f46e5' : 'transparent',
          color: isActive ? '#ffffff' : 'var(--text-secondary)',
          fontWeight: isActive ? 600 : 500,
          fontSize: '0.9rem',
          cursor: 'pointer',
          transition: 'all 0.15s ease',
          textAlign: 'left',
          minWidth: 0,
        }}
        title={label}
      >
        <Icon size={19} color={isActive ? '#ffffff' : 'currentColor'} style={{ flexShrink: 0 }} />
        {!isCollapsed && (
          <span
            style={{
              flex: 1,
              textAlign: 'left',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.3,
            }}
          >
            {label}
          </span>
        )}
      </button>
    );
  };

  return (
    <aside
      className={`sidebar ${isOpen ? 'open' : ''}`}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100vh',
        backgroundColor: 'var(--bg-card)',
        borderRight: '1px solid var(--border-color)',
        width: isCollapsed ? '80px' : '265px',
        minWidth: isCollapsed ? '80px' : '265px',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        zIndex: 50,
      }}
    >
      {/* Brand Logo, Company Name & Show/Hide Toggle Button */}
      <div
        style={{
          padding: isCollapsed ? '0.85rem 0.5rem' : '1.15rem 1rem 0.95rem 1.15rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: isCollapsed ? 'center' : 'space-between',
          borderBottom: '1px solid var(--border-color)',
          minHeight: '68px',
          gap: '0.5rem',
        }}
      >
        {isCollapsed ? (
          /* Collapsed View: Centered logo with quick expand button */
          <button
            type="button"
            className="sidebar-collapse-toggle-btn"
            onClick={onToggleCollapse}
            title="Expand sidebar"
            aria-label="Expand sidebar"
            style={{
              background: 'transparent',
              border: 'none',
              padding: 0,
              cursor: 'pointer',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: '0.35rem',
            }}
          >
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#ffffff',
                boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)',
                flexShrink: 0,
              }}
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
              </svg>
            </div>
            <div
              style={{
                width: '26px',
                height: '24px',
                borderRadius: '6px',
                background: 'var(--bg-secondary)',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <PanelLeftOpen size={15} />
            </div>
          </button>
        ) : (
          /* Expanded View: Logo + Company Name & Toggle Button on the Right Side */
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', width: '100%', minWidth: 0, gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
              <div
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#ffffff',
                  boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)',
                  flexShrink: 0,
                }}
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" stroke="none">
                  <path d="M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z" />
                </svg>
              </div>
              <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                <div style={{ fontWeight: 800, fontSize: '1.12rem', color: 'var(--text-primary)', letterSpacing: '-0.02em', lineHeight: 1.1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  PMS ERP
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.2rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  GPS & Workforce
                </div>
              </div>
            </div>

            {/* Toggle show/hide button placed near logo right side */}
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={onToggleCollapse}
              title="Hide sidebar"
              aria-label="Hide sidebar"
              style={{
                width: '32px',
                height: '32px',
                borderRadius: '8px',
                background: 'transparent',
                border: '1px solid var(--border-color)',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'var(--bg-secondary)';
                e.currentTarget.style.color = 'var(--text-primary)';
                e.currentTarget.style.borderColor = 'var(--primary-color)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.color = 'var(--text-secondary)';
                e.currentTarget.style.borderColor = 'var(--border-color)';
              }}
            >
              <Menu size={18} />
            </button>
          </div>
        )}
      </div>

      {/* Nav List Container */}
      <div style={{ flex: 1, overflowY: 'auto', padding: isCollapsed ? '0.75rem 0' : '0.75rem 0.85rem' }}>

        {/* Workspace Mode Switcher / Installation Badge (hidden for Customer Portal) */}
        {!isCollapsed && !isCustomerPortal && (
          <div style={{ padding: '0.2rem 0.2rem 0.65rem 0.2rem', borderBottom: '1px solid var(--border-color)', marginBottom: '0.65rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
              <span style={{ fontSize: '0.66rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700 }}>
                {clientModuleConfiguration === 'all_modules' ? 'Active Module' : 'Installation'}
              </span>
              <span style={{
                fontSize: '0.65rem',
                fontWeight: 700,
                padding: '0.1rem 0.4rem',
                borderRadius: '4px',
                background: isDisciplineWorkspace ? 'rgba(99, 102, 241, 0.18)' : (isLabourWorkspace ? 'rgba(16, 185, 129, 0.18)' : (isMaterialsWorkspace ? 'rgba(245, 158, 11, 0.18)' : 'rgba(255, 255, 255, 0.1)')),
                color: isDisciplineWorkspace ? '#818cf8' : (isLabourWorkspace ? '#10b981' : (isMaterialsWorkspace ? '#f59e0b' : 'var(--text-secondary)')),
              }}>
                {isDisciplineWorkspace ? 'DISCIPLINE' : (isLabourWorkspace ? 'LABOUR' : (isMaterialsWorkspace ? 'MATERIALS' : 'ALL MODULES'))}
              </span>
            </div>

            {/* When client installation is all_modules, user can switch workspaces */}
            {clientModuleConfiguration === 'all_modules' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.2rem', background: 'var(--bg-secondary)', padding: '0.2rem', borderRadius: '8px' }}>
                <button
                  type="button"
                  onClick={() => setModuleFilter('all')}
                  style={{
                    padding: '0.3rem 0.1rem',
                    fontSize: '0.68rem',
                    fontWeight: moduleFilter === 'all' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: moduleFilter === 'all' ? 'var(--accent-primary)' : 'transparent',
                    color: moduleFilter === 'all' ? '#fff' : 'var(--text-secondary)',
                  }}
                  title="All Modules Unified View"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setModuleFilter('discipline')}
                  style={{
                    padding: '0.3rem 0.1rem',
                    fontSize: '0.68rem',
                    fontWeight: moduleFilter === 'discipline' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: moduleFilter === 'discipline' ? '#6366f1' : 'transparent',
                    color: moduleFilter === 'discipline' ? '#fff' : 'var(--text-secondary)',
                  }}
                  title="Discipline Workspace Only"
                >
                  📐 Disc
                </button>
                <button
                  type="button"
                  onClick={() => setModuleFilter('labour')}
                  style={{
                    padding: '0.3rem 0.1rem',
                    fontSize: '0.68rem',
                    fontWeight: moduleFilter === 'labour' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: moduleFilter === 'labour' ? '#10b981' : 'transparent',
                    color: moduleFilter === 'labour' ? '#fff' : 'var(--text-secondary)',
                  }}
                  title="Labour Workspace Only"
                >
                  👷 Lab
                </button>
                <button
                  type="button"
                  onClick={() => setModuleFilter('materials')}
                  style={{
                    padding: '0.3rem 0.1rem',
                    fontSize: '0.68rem',
                    fontWeight: moduleFilter === 'materials' ? 700 : 500,
                    borderRadius: '6px',
                    border: 'none',
                    cursor: 'pointer',
                    background: moduleFilter === 'materials' ? '#f59e0b' : 'transparent',
                    color: moduleFilter === 'materials' ? '#fff' : 'var(--text-secondary)',
                  }}
                  title="Materials Workspace Only"
                >
                  📦 Mat
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Main Navigation List (Customer Portal vs Internal Staff) ── */}
        {isCustomerPortal ? (
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: isCollapsed ? 'center' : 'stretch' }}>
            {renderNavButton('portal/dashboard', 'My Allocations & Projects', LayoutDashboard, currentPage === 'dashboard' || currentPage.startsWith('portal'))}
            {renderNavButton('portal/quotations', 'My Quotations', FileText, currentPage === 'portal/quotations')}
            {renderNavButton('portal/invoices', 'Invoices & Receipts', Receipt, currentPage === 'portal/invoices')}
            {renderNavButton('portal/ledger', 'Statement & Ledger', FileSpreadsheet, currentPage === 'portal/ledger')}
            {renderNavButton('profile', 'Profile & Password', User, isSettingsActive(currentPage))}
          </nav>
        ) : (
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: isCollapsed ? 'center' : 'stretch' }}>

            {/* 1. Dashboard */}
            {renderNavButton('dashboard', getDashboardTitle(), LayoutDashboard, currentPage === 'dashboard')}

            {/* Clients, Vendors & Suppliers (Collapsible Dropdown) */}
            {!isEmployee && (hasPermission('customers', 'view') || hasPermission('vendors', 'view')) && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                <button
                  type="button"
                  onClick={() => {
                    const el = document.getElementById('pms-partners-submenu');
                    const chev = document.getElementById('pms-partners-chevron');
                    if (el) {
                      const nextOpen = el.style.display === 'none';
                      el.style.display = nextOpen ? 'flex' : 'none';
                      if (chev) chev.style.transform = nextOpen ? 'rotate(0deg)' : 'rotate(-90deg)';
                    }
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.6rem 0.75rem',
                    borderRadius: '10px',
                    border: 'none',
                    background:
                      currentPage === 'customers' || currentPage === 'vendors' || currentPage === 'vendors?tab=suppliers'
                        ? 'rgba(99, 102, 241, 0.12)'
                        : 'transparent',
                    color: 'var(--text-primary)',
                    fontSize: '0.86rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    transition: 'background 0.15s ease',
                  }}
                >
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <Building2 size={17} />
                    <span>Clients &amp; Partners</span>
                  </span>
                  <span id="pms-partners-chevron" style={{ display: 'inline-flex', transition: 'transform 0.18s ease' }}>
                    <ChevronDown size={15} />
                  </span>
                </button>
                <div
                  id="pms-partners-submenu"
                  style={{ paddingLeft: '1.25rem', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}
                >
                  {[
                    {
                      id: 'customers',
                      label: 'Customers',
                      Icon: Building2,
                      active: currentPage === 'customers' || currentPage.startsWith('customers/'),
                      visible: hasPermission('customers', 'view'),
                    },
                    {
                      id: 'vendors',
                      label: 'Vendors',
                      Icon: Briefcase,
                      active: currentPage === 'vendors',
                      visible: hasPermission('vendors', 'view') || hasPermission('customers', 'view'),
                    },
                    {
                      id: 'vendors?tab=suppliers',
                      label: 'Suppliers',
                      Icon: Building2,
                      active: currentPage === 'vendors?tab=suppliers',
                      visible:
                        (isMaterialsWorkspace || moduleFilter === 'all') &&
                        (hasPermission('vendors', 'view') || hasPermission('procurement', 'view')),
                    },
                  ]
                    .filter((item) => item.visible)
                    .map(({ id, label, Icon, active }) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => onNavigate(id)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          padding: '0.45rem 0.75rem',
                          borderRadius: '8px',
                          border: 'none',
                          background: active ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                          fontSize: '0.81rem',
                          fontWeight: active ? 600 : 500,
                          boxShadow: active ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                          cursor: 'pointer',
                          textAlign: 'left',
                          transition: 'all 0.15s ease',
                        }}
                      >
                        <Icon size={14} />
                        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* 2. Quotation */}
            {renderNavButton(
              'quotations',
              isDisciplineWorkspace ? 'Discipline Quotations' : (isLabourWorkspace ? 'Labour Quotations' : (isMaterialsWorkspace ? 'Materials Quotations' : 'Quotation')),
              FileText,
              currentPage === 'quotations' || currentPage.startsWith('quotations/'),
              !isEmployee && hasPermission('quotations', 'view')
            )}

            {/* 3. Planning */}
            {renderNavButton(
              'planning/workspace',
              'Planning',
              CalendarCheck,
              currentPage.startsWith('planning'),
              !isEmployee && (hasPermission('planning', 'manage') || hasPermission('projects', 'view'))
            )}

            {/* 4. Project Workspace (All Roles with respective scoped projects) */}
            {renderNavButton(
              'project/workspace',
              'Project Workspace',
              FolderKanban,
              isProjectSubActive(currentPage),
              hasPermission('projects', 'view')
            )}

            {/* 5. Procurement & Stock (Accordion) 
              Visible strictly when Materials is enabled, active, and user has stock:view */}
            {isMaterialEnabled && !isLabourWorkspace && !isDisciplineWorkspace && !isEmployee && hasPermission('stock', 'view') && (
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%', alignItems: isCollapsed ? 'center' : 'stretch' }}>
                <button
                  onClick={() => {
                    if (isCollapsed) handleNav('procurement');
                    else setIsProcurementExpanded(!isProcurementExpanded);
                  }}
                  style={{
                    width: isCollapsed ? 'auto' : '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isCollapsed ? 'center' : 'space-between',
                    padding: isCollapsed ? '0.65rem 1rem' : '0.65rem 0.85rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: isProcurementSubActive(currentPage) ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                    color: isProcurementSubActive(currentPage) ? '#818cf8' : 'var(--text-secondary)',
                    fontWeight: isProcurementSubActive(currentPage) ? 600 : 500,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                    transition: 'all 0.15s ease',
                  }}
                  title={isCollapsed ? 'Procurement & Stock' : undefined}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: isCollapsed ? '0' : '0.85rem', minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <Package size={19} color={isProcurementSubActive(currentPage) ? '#818cf8' : 'currentColor'} style={{ flexShrink: 0 }} />
                    {!isCollapsed && (
                      <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }}>
                        Procurement & Stock
                      </span>
                    )}
                  </div>
                  {!isCollapsed && (isProcurementExpanded ? <ChevronUp size={16} style={{ flexShrink: 0 }} /> : <ChevronDown size={16} style={{ flexShrink: 0 }} />)}
                </button>

                {!isCollapsed && isProcurementExpanded && (
                  <div style={{ padding: '0.2rem 0 0.35rem 0.5rem', margin: '0.15rem 0 0.35rem 0.75rem', borderLeft: '1.5px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {procurementSubmenu.map((subItem) => {
                      const isSubActive = currentPage === subItem.id;
                      const SubIcon = subItem.icon;
                      return (
                        <button
                          key={subItem.id}
                          onClick={() => handleNav(subItem.id)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.65rem',
                            padding: '0.45rem 0.65rem',
                            borderRadius: '8px',
                            border: 'none',
                            background: isSubActive ? '#4f46e5' : 'transparent',
                            color: isSubActive ? '#ffffff' : 'var(--text-secondary)',
                            fontWeight: isSubActive ? 600 : 500,
                            fontSize: '0.84rem',
                            cursor: 'pointer',
                            textAlign: 'left',
                            minWidth: 0,
                            boxShadow: isSubActive ? '0 2px 8px rgba(79, 70, 229, 0.35)' : 'none',
                            transition: 'all 0.15s ease',
                          }}
                          title={translateText(subItem.label)}
                        >
                          <SubIcon size={15} color={isSubActive ? '#ffffff' : 'currentColor'} style={{ flexShrink: 0 }} />
                          <span
                            style={{
                              flex: 1,
                              textAlign: 'left',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                              lineHeight: 1.3,
                            }}
                          >
                            {translateText(subItem.label)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}


            {/* 7. Master Menu (Super Admin & Admin Only) */}
            {isSuperOrAdmin && (
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%', alignItems: isCollapsed ? 'center' : 'stretch' }}>
                <button
                  onClick={() => {
                    if (isCollapsed) handleNav('masters');
                    else setIsMasterExpanded(!isMasterExpanded);
                  }}
                  style={{
                    width: isCollapsed ? 'auto' : '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isCollapsed ? 'center' : 'space-between',
                    padding: isCollapsed ? '0.65rem 1rem' : '0.65rem 0.85rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: isMasterSubActive(currentPage) ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                    color: isMasterSubActive(currentPage) ? '#818cf8' : 'var(--text-secondary)',
                    fontWeight: isMasterSubActive(currentPage) ? 600 : 500,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                    transition: 'all 0.15s ease',
                  }}
                  title={isCollapsed ? 'Master' : undefined}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: isCollapsed ? '0' : '0.85rem', minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <Sliders size={19} color={isMasterSubActive(currentPage) ? '#818cf8' : 'currentColor'} style={{ flexShrink: 0 }} />
                    {!isCollapsed && (
                      <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }}>
                        Master
                      </span>
                    )}
                  </div>
                  {!isCollapsed && (isMasterExpanded ? <ChevronUp size={16} style={{ flexShrink: 0 }} /> : <ChevronDown size={16} style={{ flexShrink: 0 }} />)}
                </button>

                {!isCollapsed && isMasterExpanded && (
                  <div style={{ padding: '0.2rem 0 0.35rem 0.5rem', margin: '0.15rem 0 0.35rem 0.75rem', borderLeft: '1.5px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                    {[
                      { key: 'templates', label: 'Templates', slugs: ['quotation-formats', 'invoice-management', 'wbs-templates', 'labour-discipline-templates', 'terms'] },
                      { key: 'workforce', label: 'Workforce & Employees', slugs: ['employees', 'labour', 'labour-masters'] },
                      { key: 'project_work', label: 'Project & Work Masters', slugs: ['project-types', 'allocation-categories', 'units', 'communities', 'calendars'] },
                      { key: 'procurement', label: 'Procurement & Inventory', slugs: ['materials', 'equipment', 'stores'] },
                      { key: 'financial', label: 'Financial & Config', slugs: ['currency', 'taxes'] },
                    ].map((cat) => {
                      const catItems = masterSubmenu.filter((s) => cat.slugs.includes(s.tabSlug || ''));
                      if (catItems.length === 0) return null;
                      const hasActiveChild = catItems.some((subItem) =>
                        isMasterSubActive(currentPage) && (
                          subItem.tabSlug
                            ? currentMasterTabSlug === subItem.tabSlug
                            : (!currentMasterTabSlug || currentMasterTabSlug === 'project-types')
                        )
                      );
                      const isCatOpen = Boolean(expandedMasterCats[cat.key] || hasActiveChild);
                      return (
                        <div key={cat.key} style={{ display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                          <button
                            type="button"
                            onClick={() => setExpandedMasterCats((prev) => ({ ...prev, [cat.key]: !isCatOpen }))}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between',
                              padding: '0.35rem 0.55rem',
                              borderRadius: '6px',
                              border: 'none',
                              background: hasActiveChild ? 'rgba(79, 70, 229, 0.08)' : 'transparent',
                              color: hasActiveChild ? '#818cf8' : 'var(--text-secondary)',
                              fontWeight: 700,
                              fontSize: '0.73rem',
                              textTransform: 'uppercase',
                              letterSpacing: '0.03em',
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span>{cat.label}</span>
                            {isCatOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                          </button>
                          {isCatOpen && (
                            <div style={{ paddingLeft: '0.35rem', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                              {catItems.map((subItem) => {
                                const isSubActive = isMasterSubActive(currentPage) && (
                                  subItem.tabSlug
                                    ? currentMasterTabSlug === subItem.tabSlug
                                    : (!currentMasterTabSlug || currentMasterTabSlug === 'project-types')
                                );
                                const SubIcon = subItem.icon;
                                return (
                                  <button
                                    key={subItem.id}
                                    onClick={() => handleNav(subItem.id)}
                                    style={{
                                      width: '100%',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '0.6rem',
                                      padding: '0.4rem 0.6rem',
                                      borderRadius: '8px',
                                      border: 'none',
                                      background: isSubActive ? '#4f46e5' : 'transparent',
                                      color: isSubActive ? '#ffffff' : 'var(--text-secondary)',
                                      fontWeight: isSubActive ? 600 : 500,
                                      fontSize: '0.82rem',
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      minWidth: 0,
                                      boxShadow: isSubActive ? '0 2px 8px rgba(79, 70, 229, 0.35)' : 'none',
                                      transition: 'all 0.15s ease',
                                    }}
                                    title={translateText(subItem.label)}
                                  >
                                    <SubIcon size={14} color={isSubActive ? '#ffffff' : 'currentColor'} style={{ flexShrink: 0 }} />
                                    <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }}>
                                      {translateText(subItem.label)}
                                    </span>
                                  </button>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* GPS Attendance (Super Admin/Admin: all/company, Manager: under staff, Employee: self) */}
            {renderNavButton(
              'attendance',
              isEmployee ? 'My Attendance' : (isManager ? 'Team Attendance' : 'GPS Attendance'),
              CalendarCheck,
              currentPage === 'attendance',
              hasPermission('attendance', 'view') || hasPermission('attendance.view_own') || hasPermission('attendance.view_team') || hasPermission('attendance.view_company')
            )}

            {/* 7.5 HR Management (Accordion) */}
            {(() => {
              const hrItems = [
                { id: 'hr/dashboard', label: 'HR Dashboard', show: hasPermission('hr.dashboard.view') },
                { id: 'hr/employees', label: 'Employee Management', show: hasPermission('employees', 'view') && !isEmployee },
                { id: 'hr/attendance', label: 'Attendance Management', show: hasPermission('attendance', 'view') || hasPermission('attendance.view_own') },
                { id: 'hr/leaves', label: 'Leave Management', show: hasPermission('hr.leave.view') },
                { id: 'hr/shifts', label: 'Shift & Working Hours', show: hasPermission('hr.shift.view') },
                { id: 'hr/payroll', label: 'Payroll Management', show: hasPermission('hr.payroll.view') },
                { id: 'hr/salary-structures', label: 'Salary Structure', show: hasPermission('hr.salary.view') },
                { id: 'hr/advances', label: 'Salary Advances & Deductions', show: hasPermission('hr.advance.view') },
                { id: 'hr/payslips', label: 'Payslips', show: hasPermission('hr.payslip.view') },
                { id: 'hr/reports', label: 'HR Reports', show: hasPermission('hr.reports.view') },
                { id: 'hr/settings', label: 'HR Settings', show: hasPermission('hr.settings.manage') },
              ].filter((i) => i.show);
              if (!hrItems.length) return null;
              return (
                <div style={{ display: 'flex', flexDirection: 'column', width: '100%', alignItems: isCollapsed ? 'center' : 'stretch' }}>
                  <button
                    onClick={() => {
                      if (isCollapsed) handleNav(hrItems[0].id);
                      else setIsHrExpanded(!isHrExpanded);
                    }}
                    style={{
                      width: isCollapsed ? 'auto' : '100%',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: isCollapsed ? 'center' : 'space-between',
                      padding: isCollapsed ? '0.65rem 1rem' : '0.65rem 0.85rem',
                      borderRadius: '10px',
                      border: 'none',
                      background: isHrSubActive(currentPage) ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                      color: isHrSubActive(currentPage) ? '#818cf8' : 'var(--text-secondary)',
                      fontWeight: isHrSubActive(currentPage) ? 600 : 500,
                      fontSize: '0.9rem',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                      <Users size={18} />
                      {!isCollapsed && <span>HR Management</span>}
                    </div>
                    {!isCollapsed && (isHrExpanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />)}
                  </button>
                  {!isCollapsed && isHrExpanded && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.18rem', paddingLeft: '1.15rem', marginTop: '0.2rem' }}>
                      {hrItems.map((item) => {
                        const active = currentPage === item.id;
                        return (
                          <button
                            key={item.id}
                            onClick={() => handleNav(item.id)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              gap: '0.55rem',
                              textAlign: 'left',
                              padding: '0.45rem 0.75rem',
                              borderRadius: '8px',
                              border: 'none',
                              background: active ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)' : 'transparent',
                              color: active ? '#ffffff' : 'var(--text-secondary)',
                              fontWeight: active ? 600 : 500,
                              fontSize: '0.81rem',
                              boxShadow: active ? '0 4px 12px rgba(99, 102, 241, 0.25)' : 'none',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease',
                            }}
                          >
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* 8. Reports Menu (Accordion) */}
            {!isEmployee && filteredReportsSubmenu.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', width: '100%', alignItems: isCollapsed ? 'center' : 'stretch' }}>
                <button
                  onClick={() => {
                    if (isCollapsed) handleNav(filteredReportsSubmenu[0].id);
                    else setIsReportsExpanded(!isReportsExpanded);
                  }}
                  style={{
                    width: isCollapsed ? 'auto' : '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: isCollapsed ? 'center' : 'space-between',
                    padding: isCollapsed ? '0.65rem 1rem' : '0.65rem 0.85rem',
                    borderRadius: '10px',
                    border: 'none',
                    background: isReportsSubActive(currentPage) ? 'rgba(79, 70, 229, 0.12)' : 'transparent',
                    color: isReportsSubActive(currentPage) ? '#818cf8' : 'var(--text-secondary)',
                    fontWeight: isReportsSubActive(currentPage) ? 600 : 500,
                    fontSize: '0.9rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    minWidth: 0,
                    transition: 'all 0.15s ease',
                  }}
                  title={isCollapsed ? 'Reports' : undefined}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: isCollapsed ? '0' : '0.85rem', minWidth: 0, flex: 1, textAlign: 'left' }}>
                    <FileBarChart size={19} color={isReportsSubActive(currentPage) ? '#818cf8' : 'currentColor'} style={{ flexShrink: 0 }} />
                    {!isCollapsed && (
                      <span style={{ flex: 1, textAlign: 'left', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', lineHeight: 1.3 }}>
                        Reports
                      </span>
                    )}
                  </div>
                  {!isCollapsed && (isReportsExpanded ? <ChevronUp size={16} style={{ flexShrink: 0 }} /> : <ChevronDown size={16} style={{ flexShrink: 0 }} />)}
                </button>

                {!isCollapsed && isReportsExpanded && (
                  <div style={{ padding: '0.2rem 0 0.35rem 0.5rem', margin: '0.15rem 0 0.35rem 0.75rem', borderLeft: '1.5px solid var(--border-color)', display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                    {filteredReportsSubmenu.map((subItem) => (
                      <button
                        key={subItem.id}
                        onClick={() => handleNav(subItem.id)}
                        style={{
                          width: '100%',
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.65rem',
                          padding: '0.45rem 0.65rem',
                          borderRadius: '8px',
                          border: 'none',
                          background: subItem.isActive ? '#4f46e5' : 'transparent',
                          color: subItem.isActive ? '#ffffff' : 'var(--text-secondary)',
                          fontWeight: subItem.isActive ? 600 : 500,
                          fontSize: '0.84rem',
                          cursor: 'pointer',
                          textAlign: 'left',
                          minWidth: 0,
                          transition: 'all 0.15s ease',
                        }}
                        title={translateText(subItem.label)}
                      >
                        <subItem.icon size={15} color={subItem.isActive ? '#ffffff' : 'currentColor'} style={{ flexShrink: 0 }} />
                        <span
                          style={{
                            flex: 1,
                            textAlign: 'left',
                            whiteSpace: 'nowrap',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            lineHeight: 1.3,
                          }}
                        >
                          {translateText(subItem.label)}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </nav>
        )}

        {/* ── Section Divider ── */}
        <div style={{ height: '1px', background: 'var(--border-color)', margin: '1.25rem 0.5rem 1rem 0.5rem' }}></div>

        {/* ── OTHER SECTION ── */}
        {!isCollapsed && (
          <div style={{ fontSize: '0.7rem', textTransform: 'uppercase', color: 'var(--text-muted)', padding: '0 0.5rem 0.4rem 0.5rem', fontWeight: 700, textAlign: 'left' }}>
            OTHER
          </div>
        )}

        <nav style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem', alignItems: isCollapsed ? 'center' : 'stretch' }}>
          {(isSuperOrAdmin || hasPermission('role.manage'))
            ? renderNavButton('settings', isSuperAdmin ? 'Settings' : 'Settings & Roles', isSuperAdmin ? Settings : User, isSettingsActive(currentPage))
            : renderNavButton('profile', 'Profile & Security', User, isSettingsActive(currentPage))}
          {/* Single-Organization Mode: Organizations menu hidden */}
          {renderNavButton('support', 'Support', HelpCircle, currentPage === 'support')}
        </nav>
      </div>

      {/* Bottom Brand Card */}
      {!isCollapsed && (
        <div style={{
          margin: '0.5rem 0.85rem 1rem 0.85rem',
          padding: '0.75rem 0.85rem',
          borderRadius: '12px',
          background: 'rgba(79, 70, 229, 0.08)',
          border: '1px solid rgba(79, 70, 229, 0.15)',
          display: 'flex',
          alignItems: 'center',
          gap: '0.75rem',
          flexShrink: 0,
          minWidth: 0,
        }}>
          <div style={{
            width: '32px',
            height: '32px',
            borderRadius: '8px',
            background: 'rgba(79, 70, 229, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#818cf8',
            flexShrink: 0
          }}>
            <Rocket size={16} />
          </div>
          <div style={{ minWidth: 0, flex: 1, overflow: 'hidden', textAlign: 'left' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', textAlign: 'left' }}>
              PMS Construction
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden', textAlign: 'left' }}>
              Building the future
            </div>
          </div>
        </div>
      )}
    </aside>
  );
};
