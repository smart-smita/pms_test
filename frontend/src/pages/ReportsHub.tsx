import React, { useState, useEffect } from 'react';
import {
  FileBarChart2,
  Briefcase,
  TrendingUp,
  Scale,
  Wallet,
  Receipt,
  Wrench,
  Users,
  CalendarCheck,
  Package,
} from 'lucide-react';
import { ProjectWorkReport } from './ProjectWorkReport';
import { ProjectProfitLossReport } from './ProjectProfitLossReport';
import { PlannedVsActualReport } from './PlannedVsActualReport';
import { CollectionsVsSpendingReport } from './CollectionsVsSpendingReport';
import { InvoiceAgingReport } from './InvoiceAgingReport';
import { EquipmentUtilizationReport } from './EquipmentUtilizationReport';
import { Reports as AttendanceReports } from './Reports';
import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';

export interface ReportsHubProps {
  initialTab?: string;
  initialReport?: string;
  onNavigate?: (page: string) => void;
}

export const ReportsHub: React.FC<ReportsHubProps> = ({
  initialTab,
  initialReport,
  onNavigate,
}) => {
  const { isLabourEnabled, isMaterialEnabled, isDisciplineEnabled, clientModuleConfiguration } = useWorkCategory();
  const { moduleFilter } = useModuleFilter();

  // Determine active module workspace (mirrors Sidebar logic exactly)
  const isLabourWorkspace =
    clientModuleConfiguration === 'labour_only' ||
    (clientModuleConfiguration === 'all_modules' && moduleFilter === 'labour');
  const isMaterialsWorkspace =
    clientModuleConfiguration === 'materials_only' ||
    (clientModuleConfiguration === 'all_modules' && moduleFilter === 'materials');
  const isDisciplineWorkspace =
    clientModuleConfiguration === 'discipline_only' ||
    (clientModuleConfiguration === 'all_modules' && moduleFilter === 'discipline');

  // Determine initial active tab
  const getStartingTab = () => {
    if (initialTab) return initialTab;
    if (initialReport) {
      if (initialReport === 'project-profit-loss' || initialReport === 'profit-loss') return 'profit-loss';
      if (initialReport === 'planned-vs-actual') return 'planned-vs-actual';
      if (initialReport === 'collections-spending' || initialReport === 'cost') return 'collections-spending';
      if (initialReport === 'invoice-aging' || initialReport === 'invoice') return 'invoice-aging';
      if (initialReport === 'equipment') return 'equipment';
      if (
        initialReport === 'attendance' ||
        initialReport.startsWith('emp-') ||
        initialReport.startsWith('lab-')
      )
        return 'attendance';
      return 'project-work';
    }
    return 'project-work';
  };

  const [activeTab, setActiveTab] = useState<string>(getStartingTab);

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  // All tabs with per-module visibility flags
  // Equipment Fleet: hidden in Discipline and Labour modules (user requirement)
  // Attendance: only in Labour module
  // Collections vs Spending: shown in Discipline and Material (not Labour)
  // Invoice Aging: shown in Discipline only (not Labour/Material by themselves)
  const allTabs = [
    { id: 'project-work',          label: 'Work & Progress',          icon: Briefcase,      showInDisc: true,  showInLabour: true,  showInMaterial: true },
    { id: 'profit-loss',           label: 'Financial P&L',            icon: TrendingUp,     showInDisc: true,  showInLabour: true,  showInMaterial: true },
    { id: 'planned-vs-actual',     label: 'Planned vs Actual',        icon: Scale,          showInDisc: true,  showInLabour: true,  showInMaterial: true },
    { id: 'collections-spending',  label: 'Collections vs Spending',  icon: Wallet,         showInDisc: true,  showInLabour: false, showInMaterial: true },
    { id: 'invoice-aging',         label: 'Invoice Aging',            icon: Receipt,        showInDisc: true,  showInLabour: false, showInMaterial: false },
    { id: 'equipment',             label: 'Equipment Fleet',          icon: Wrench,         showInDisc: false, showInLabour: false, showInMaterial: true },
    { id: 'attendance',            label: 'Staff Attendance & Cost',  icon: CalendarCheck,  showInDisc: false, showInLabour: true,  showInMaterial: false },
  ];

  // Filter tabs based on active workspace/module
  const tabs = allTabs.filter((tab) => {
    if (isDisciplineWorkspace) return tab.showInDisc;
    if (isLabourWorkspace) return tab.showInLabour;
    if (isMaterialsWorkspace) return tab.showInMaterial;
    // "All" module or no specific module selected → show all tabs
    return true;
  });

  // Ensure the active tab is still valid; if not, fall back to first available tab
  const validActiveTab = tabs.find((t) => t.id === activeTab) ? activeTab : (tabs[0]?.id || 'project-work');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Top Reports Navigation Bar */}
      <div
        style={{
          background: 'var(--bg-card)',
          border: '1px solid var(--border-color)',
          borderRadius: '12px',
          padding: '0.6rem 0.8rem',
          display: 'flex',
          alignItems: 'center',
          gap: '0.5rem',
          overflowX: 'auto',
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '0.5rem',
            padding: '0.4rem 0.8rem',
            borderRight: '1px solid var(--border-color)',
            marginRight: '0.25rem',
            fontWeight: 700,
            fontSize: '0.9rem',
            color: 'var(--text-primary)',
            whiteSpace: 'nowrap',
          }}
        >
          <FileBarChart2 size={18} style={{ color: '#6366f1' }} />
          <span>Reports Hub</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', flex: 1, minWidth: 'max-content' }}>
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = validActiveTab === tab.id;

            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: 'none',
                  background: isActive
                    ? 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)'
                    : 'transparent',
                  color: isActive ? '#ffffff' : 'var(--text-secondary)',
                  fontWeight: isActive ? 600 : 500,
                  fontSize: '0.82rem',
                  cursor: 'pointer',
                  transition: 'all 0.15s ease',
                  whiteSpace: 'nowrap',
                }}
                onMouseEnter={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = 'var(--bg-primary)';
                    e.currentTarget.style.color = 'var(--text-primary)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (!isActive) {
                    e.currentTarget.style.background = 'transparent';
                    e.currentTarget.style.color = 'var(--text-secondary)';
                  }
                }}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Report View Container */}
      <div style={{ width: '100%' }}>
        {validActiveTab === 'project-work' && <ProjectWorkReport />}
        {validActiveTab === 'profit-loss' && <ProjectProfitLossReport />}
        {validActiveTab === 'planned-vs-actual' && <PlannedVsActualReport />}
        {validActiveTab === 'collections-spending' && <CollectionsVsSpendingReport />}
        {validActiveTab === 'invoice-aging' && <InvoiceAgingReport />}
        {validActiveTab === 'equipment' && <EquipmentUtilizationReport />}
        {validActiveTab === 'attendance' && (
          <AttendanceReports initialReport={initialReport || 'emp-attendance-1'} />
        )}
      </div>
    </div>
  );
};
