import { useWorkCategory } from '../../context/WorkCategoryContext';
import { useModuleFilter } from '../../context/ModuleFilterContext';
import { useTerminology } from '../../context/TerminologyContext';
import { useAuth } from '../../context/AuthContext';
import React, { useRef, useEffect, useState } from 'react';
import {
  Home, Layers, CheckSquare, Package, MapPin, Clock,
  Users, BarChart2, FileText, ChevronLeft, ChevronRight, Building2, Wallet, FileSpreadsheet
} from 'lucide-react';

export interface WorkspaceTabItem {
  id: string;
  label: string;
  icon: any;
  badgeCount?: number;
}

interface WorkspaceTabsProps {
  activeTab: string;
  onSelectTab: (tabId: string) => void;
  hasSelectedProject: boolean;
  customerManagementType?: 'single_customer' | 'multiple_customers';
}

export const OVERVIEW_SUB_TABS = ['overview', 'disciplines', 'quotations', 'manage-work', 'vendor-quotations', 'vendor-billing', 'profit-loss', 'tasks', 'gantt', 'materials', 'timesheets', 'attendance', 'labour-work', 'planning', 'progress', 'activity-logs'];
export const BILLING_SUB_TABS = ['billing-pipeline', 'demands', 'site-surveys', 'invoices', 'receipts', 'allotments'];
export const WORK_SUB_TABS: string[] = [];

export const ALL_WORKSPACE_TABS: WorkspaceTabItem[] = [
  { id: 'list', label: 'Project List', icon: Home },
  { id: 'overview', label: '1. Project Overview', icon: Home },
  { id: 'slabs', label: '2. Customer Payment Terms', icon: Layers },
  { id: 'billing-pipeline', label: '3. Customer Demands, Survey, Invoices & Receipts', icon: FileSpreadsheet },
];

export const WorkspaceTabs: React.FC<WorkspaceTabsProps> = ({
  activeTab,
  onSelectTab,
  hasSelectedProject,
  customerManagementType,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const tabRefs = useRef<{ [key: string]: HTMLButtonElement | null }>({});
  const { isMaterialEnabled, isLabourEnabled, isDisciplineEnabled } = useWorkCategory();
  const { moduleFilter } = useModuleFilter();
  const { translateText } = useTerminology();
  const { user, hasPermission } = useAuth();
  const isEmployee = String(user?.role_name || '').toLowerCase() === 'employee';
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollability = () => {
    if (scrollContainerRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = scrollContainerRef.current;
      setCanScrollLeft(scrollLeft > 4);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
    }
  };

  useEffect(() => {
    checkScrollability();
    const handleResize = () => checkScrollability();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    const activeEl = tabRefs.current[activeTab];
    if (activeEl) {
      activeEl.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });
    }
    // Small timeout to re-check scroll bounds after scroll animation completes
    const timer = setTimeout(checkScrollability, 300);
    return () => clearTimeout(timer);
  }, [activeTab]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (scrollContainerRef.current) {
      const distance = 260;
      scrollContainerRef.current.scrollBy({
        left: direction === 'left' ? -distance : distance,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div
      style={{
        position: 'relative',
        background: 'var(--bg-card)',
        borderBottom: '1px solid var(--border-color)',
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        minWidth: 0,
      }}
    >
      {/* Scroll Left Button */}
      {canScrollLeft && (
        <button
          onClick={() => handleScroll('left')}
          style={{
            position: 'absolute',
            left: '0.25rem',
            zIndex: 10,
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--text-primary)',
          }}
          title="Scroll tabs left"
          aria-label="Scroll tabs left"
        >
          <ChevronLeft size={16} />
        </button>
      )}

      {/* Scrollable Tabs Track */}
      <div
        ref={scrollContainerRef}
        onScroll={checkScrollability}
        className="no-scrollbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.25rem',
          padding: '0 1rem',
          overflowX: 'auto',
          scrollbarWidth: 'none',
          msOverflowStyle: 'none',
          scrollBehavior: 'smooth',
          width: '100%',
          minWidth: 0,
          flexWrap: 'nowrap',
        }}
      >
        {ALL_WORKSPACE_TABS.filter((tab) => {
          if (hasSelectedProject && tab.id === 'list') {
            return false;
          }
          if (moduleFilter === 'discipline') {
            if (['materials', 'timesheets', 'attendance', 'labour-work', 'receipts'].includes(tab.id)) {
              return false;
            }
          } else if (moduleFilter === 'labour') {
            if (['materials', 'demands', 'site-surveys', 'allotments'].includes(tab.id)) {
              return false;
            }
          } else if (moduleFilter === 'materials') {
            if (['timesheets', 'attendance', 'labour-work', 'demands'].includes(tab.id)) {
              return false;
            }
          }
          if (tab.id === 'disciplines') {
            return hasPermission('discipline_management', 'view') || hasPermission('projects', 'view');
          }
          if (tab.id === 'vendor-quotations') {
            return !isEmployee && hasPermission('vendor_quotations', 'view');
          }
          if (tab.id === 'planning') {
            return !isEmployee && hasPermission('vendor_planning', 'view');
          }
          if (tab.id === 'vendor-billing') {
            return !isEmployee && (hasPermission('vendor_invoices', 'view') || hasPermission('vendor_payments', 'view'));
          }
          if (tab.id === 'activity-logs') {
            return hasPermission('task_activity_logs', 'view') || hasPermission('tasks', 'view');
          }
          if (tab.id === 'slabs') {
            return !isEmployee && (hasPermission('customer_slab.view') || hasPermission('payment_terms', 'view'));
          }
          if (tab.id === 'billing-pipeline') {
            return (
              hasPermission('customer_demand.view') ||
              hasPermission('demands', 'view') ||
              hasPermission('customer_invoice.view') ||
              hasPermission('invoices', 'view') ||
              hasPermission('site_surveys', 'view')
            );
          }
          if (tab.id === "demands") return isDisciplineEnabled && (hasPermission('customer_demand.view') || hasPermission('demands', 'view'));
          if (tab.id === "materials") return isMaterialEnabled;
          if (tab.id === "timesheets" || tab.id === "attendance" || tab.id === "labour-work") return isLabourEnabled;
          if (tab.id === "allotments") return customerManagementType === 'multiple_customers' || isDisciplineEnabled;
          if (tab.id === "receipts") return isDisciplineEnabled || isLabourEnabled;
          return true;
        }).map((tab) => {
          const Icon = tab.icon;
          const isActive =
            activeTab === tab.id ||
            (tab.id === 'overview' && OVERVIEW_SUB_TABS.includes(activeTab)) ||
            (tab.id === 'billing-pipeline' && BILLING_SUB_TABS.includes(activeTab)) ||
            (tab.id === 'manage-work' && WORK_SUB_TABS.includes(activeTab));

          const rawLabel =
            tab.id === 'manage-work' && moduleFilter === 'labour'
              ? '2. Project Disciplines'
              : tab.label;
          const displayLabel = translateText(rawLabel);

          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              onClick={() => onSelectTab(tab.id)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '0.55rem',
                padding: '0.9rem 1.15rem',
                background: 'transparent',
                border: 'none',
                borderBottom: `2.5px solid ${isActive ? '#4f46e5' : 'transparent'}`,
                marginBottom: '-1px',
                color: isActive ? '#4f46e5' : 'var(--text-secondary)',
                fontWeight: isActive ? 600 : 500,
                fontSize: '0.86rem',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                flexShrink: 0,
                transition: 'all 0.15s ease',
              }}
              title={displayLabel}
            >
              <Icon size={16} strokeWidth={isActive ? 2.5 : 2} color={isActive ? '#4f46e5' : 'currentColor'} style={{ flexShrink: 0 }} />
              <span>{displayLabel}</span>
              {tab.badgeCount !== undefined && tab.badgeCount > 0 && (
                <span
                  style={{
                    fontSize: '0.7rem',
                    padding: '0.1rem 0.4rem',
                    borderRadius: '999px',
                    background: isActive ? '#4f46e5' : 'var(--border-color)',
                    color: '#ffffff',
                    fontWeight: 700,
                    flexShrink: 0,
                  }}
                >
                  {tab.badgeCount}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Scroll Right Button */}
      {canScrollRight && (
        <button
          onClick={() => handleScroll('right')}
          style={{
            position: 'absolute',
            right: '0.25rem',
            zIndex: 10,
            width: '28px',
            height: '28px',
            borderRadius: '50%',
            background: 'var(--bg-card)',
            border: '1px solid var(--border-color)',
            boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
            color: 'var(--text-primary)',
          }}
          title="Scroll tabs right"
          aria-label="Scroll tabs right"
        >
          <ChevronRight size={16} />
        </button>
      )}
    </div>
  );
};
