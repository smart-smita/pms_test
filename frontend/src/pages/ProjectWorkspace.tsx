import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { useAuth } from '../context/AuthContext';
import React, { useState, useEffect } from 'react';
import { apiRequest } from '../services/api';
import { Project, Project360Data, Customer } from '../types';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { WorkspaceHeader } from '../components/projects/WorkspaceHeader';
import { WorkspaceTabs, OVERVIEW_SUB_TABS, BILLING_SUB_TABS, WORK_SUB_TABS } from '../components/projects/WorkspaceTabs';
import { ProjectListTab } from '../components/projects/tabs/ProjectListTab';
// Removed ManageWorkTab (disciplines & tasks are now managed strictly inside each quotation in WorkspaceQuotationsTab)
import { TaskManagementTab } from '../components/projects/tabs/TaskManagementTab';
import { MaterialTab } from '../components/projects/tabs/MaterialTab';
import { SiteSurveyTab } from '../components/projects/tabs/SiteSurveyTab';
import { TimesheetTab } from '../components/projects/tabs/TimesheetTab';
import { AttendanceTab } from '../components/projects/tabs/AttendanceTab';
import { LabourWorkTab } from '../components/projects/tabs/LabourWorkTab';
import { GanttTab } from '../components/projects/tabs/GanttTab';
import { InvoicesTab } from '../components/projects/tabs/InvoicesTab';
import { CustomerAllotmentTab } from '../components/projects/tabs/CustomerAllotmentTab';
import { WorkspaceQuotationsTab } from '../components/projects/tabs/WorkspaceQuotationsTab';
import { ProjectOverviewTab } from '../components/projects/tabs/ProjectOverviewTab';
import { WorkspaceSlabsTab } from '../components/projects/tabs/WorkspaceSlabsTab';
import { WorkspaceBillingPipelineTab } from '../components/projects/tabs/WorkspaceBillingPipelineTab';
import { DisciplineDemands } from './DisciplineDemands';
import { Receipts } from './Receipts';
import { showSuccess, showError } from '../utils/toast';
import { FolderKanban, Plus } from 'lucide-react';
import { Button } from '../components/common/Button';

interface ProjectWorkspaceProps {
  projectId?: number;
  initialTab?: string;
  onNavigate: (page: string) => void;
}

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({
  projectId: propProjectId,
  initialTab = 'list',
  onNavigate,
}) => {
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(propProjectId || null);
  const [activeTab, setActiveTab] = useState<string>(initialTab || 'list');
  const { isMaterialEnabled, isLabourEnabled, isDisciplineEnabled } = useWorkCategory();
  const { moduleFilter } = useModuleFilter();
  const { user, hasPermission } = useAuth();
  const isEmployee = String(user?.role_name || '').toLowerCase() === 'employee';
  const canSlabs = !isEmployee && (hasPermission('customer_slab.view') || hasPermission('payment_terms', 'view'));
  const canDemands = !isEmployee && (hasPermission('customer_demand.view') || hasPermission('demands', 'view'));
  const canInvoices = !isEmployee && (hasPermission('customer_invoice.view') || hasPermission('invoices', 'view'));
  const canAllotments = !isEmployee && (hasPermission('project_allocations', 'view') || hasPermission('customers', 'view'));
  const canSiteSurveys = hasPermission('site_surveys', 'view');

  useEffect(() => {
    if (moduleFilter === 'discipline') {
      if (activeTab === 'materials' || activeTab === 'timesheets' || activeTab === 'attendance' || activeTab === 'labour-work') {
        setActiveTab('manage-work');
      }
      if (activeTab === 'receipts') {
        setActiveTab('invoices');
      }
    } else {
      if (!isMaterialEnabled && activeTab === 'materials') {
        setActiveTab('manage-work');
      }
      if (!isLabourEnabled && (activeTab === 'timesheets' || activeTab === 'attendance' || activeTab === 'labour-work')) {
        setActiveTab('manage-work');
      }
    }
  }, [isMaterialEnabled, isLabourEnabled, moduleFilter, activeTab]);
  const [projectData, setProjectData] = useState<Project360Data | null>(null);
  const [isLoadingHeader, setIsLoadingHeader] = useState(false);
  const [allProjectsList, setAllProjectsList] = useState<Project[]>([]);

  useEffect(() => {
    apiRequest<Project[]>('/projects').then((res) => {
      if (res.success && res.data) setAllProjectsList(res.data);
    }).catch(() => { });
  }, []);

  // Sync prop changes
  useEffect(() => {
    if (propProjectId && Number(propProjectId) > 0) {
      setSelectedProjectId(Number(propProjectId));
      if (initialTab && initialTab !== 'list') {
        setActiveTab(initialTab);
      } else {
        setActiveTab('manage-work');
      }
    } else {
      setSelectedProjectId(null);
      setActiveTab('list');
    }
  }, [propProjectId, initialTab]);

  // Fetch project 360 header info whenever a project is selected
  useEffect(() => {
    if (selectedProjectId) {
      fetchProject360(selectedProjectId);
    } else {
      setProjectData(null);
    }
  }, [selectedProjectId]);

  const fetchProject360 = async (id: number) => {
    setIsLoadingHeader(true);
    try {
      const res = await apiRequest<Project360Data>(`/projects/${id}/360`);
      if (res.success && res.data) {
        setProjectData(res.data);
      } else {
        setSelectedProjectId(null);
        showError(res.message || 'Access Denied: You are not authorized for this project.');
      }
    } catch (e) {
      console.error('Failed to load project header data', e);
      setSelectedProjectId(null);
      showError('Access Denied: You are not authorized for this project.');
    }
    setIsLoadingHeader(false);
  };

  const handleSelectProject = (id: number) => {
    setSelectedProjectId(id);
    setActiveTab('overview');
    onNavigate(`project/workspace/${id}/overview`);
  };

  const handleTabChange = (tabId: string) => {
    if (tabId === 'list') {
      handleBackToProjectList();
      return;
    }
    const targetTab = tabId === 'billing-pipeline' && !canDemands && canSiteSurveys ? 'site-surveys' : tabId;
    setActiveTab(targetTab);
    if (selectedProjectId) {
      onNavigate(`project/workspace/${selectedProjectId}/${targetTab}`);
    } else {
      onNavigate('project/workspace');
    }
  };

  const handleBackToProjectList = () => {
    setSelectedProjectId(null);
    setProjectData(null);
    setActiveTab('list');
    onNavigate('project/workspace');
  };

  const handleToggleStatus = async () => {
    if (!selectedProjectId || !projectData?.project) return;
    const newStatus = projectData.project.status === 'active' ? 'cancelled' : 'active';
    const res = await apiRequest(`/projects/${selectedProjectId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus }),
    });
    if (res.success) {
      showSuccess(`Project marked as ${newStatus === 'active' ? 'Active' : 'Deactivated'}`);
      fetchProject360(selectedProjectId);
    } else {
      showError(res.message || 'Failed to update project status.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%', background: 'var(--bg-primary)' }}>

      {/* 1. Project Workspace Hero Banner Card */}
      {selectedProjectId && projectData?.project ? (
        <WorkspaceHeader
          project={projectData.project}
          customer={projectData.customer}
          onBack={handleBackToProjectList}
          onEdit={() => onNavigate(`project/${selectedProjectId}/edit`)}
          onExportExcel={() => showSuccess('Project report export initiated.')}
          onDuplicate={() => onNavigate(`project/new?duplicateFrom=${selectedProjectId}`)}
          onToggleStatus={handleToggleStatus}
        />
      ) : (
        /* Workspace Header Bar when viewing all projects */
        <div
          style={{
            background: 'var(--bg-card)',
            borderBottom: '1px solid var(--border-color)',
            padding: '1.25rem 1.5rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '42px',
                height: '42px',
                borderRadius: '10px',
                background: 'rgba(79, 70, 229, 0.12)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#818cf8',
              }}
            >
              <FolderKanban size={22} />
            </div>
            <div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>
                WORKSPACE
              </div>
              <h1 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Project Workspace
              </h1>
            </div>
          </div>
        </div>
      )}

      {/* 2. Horizontal Navigation Tabs Bar - ONLY visible when viewing a specific project */}
      {selectedProjectId && (
        <WorkspaceTabs
          activeTab={activeTab === 'list' ? 'overview' : activeTab}
          onSelectTab={handleTabChange}
          hasSelectedProject={true}
          customerManagementType={(projectData?.project as any)?.customer_management_type}
        />
      )}

      {/* 2.4 Contextual Sub-Navigation Bar for Project Overview & Quotation Execution */}
      {selectedProjectId && OVERVIEW_SUB_TABS.includes(activeTab) && (
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', padding: '0.65rem 1.5rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
          {[
            { id: 'overview', label: 'Project Summary' },
            { id: 'quotations', label: 'Quotation-Wise Execution' },
            ...(isLabourEnabled && moduleFilter !== 'discipline' && moduleFilter !== 'materials' ? [
              { id: 'timesheets', label: 'Timesheets' },
              { id: 'attendance', label: 'GPS Attendance' },
              { id: 'labour-work', label: 'Labour Work' },
            ] : []),
            ...(isMaterialEnabled && moduleFilter !== 'discipline' && moduleFilter !== 'labour' ? [{ id: 'materials', label: 'Materials' }] : []),
          ].map((sub) => {
            const active = activeTab === sub.id || (sub.id === 'quotations' && activeTab === 'manage-work');
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleTabChange(sub.id)}
                style={{
                  padding: '0.38rem 0.8rem',
                  borderRadius: '7px',
                  border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                  background: active ? '#4f46e5' : 'var(--bg-card)',
                  color: active ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 2.5 Contextual Sub-Navigation Bar for Demand & Invoicing / Manage Project Work */}
      {selectedProjectId && BILLING_SUB_TABS.includes(activeTab) && (
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', padding: '0.65rem 1.5rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
          {[
            { id: 'billing-pipeline', label: 'Billing & Demands Pipeline', show: canDemands },
            { id: 'site-surveys', label: 'Site Surveys', show: canSiteSurveys },
            { id: 'invoices', label: 'Customer Invoices & Receipts', show: canInvoices },
            { id: 'allotments', label: 'Customers & Units', show: canAllotments },
          ].filter((sub) => sub.show).map((sub) => {
            const active = activeTab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleTabChange(sub.id)}
                style={{
                  padding: '0.38rem 0.8rem',
                  borderRadius: '7px',
                  border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                  background: active ? '#4f46e5' : 'var(--bg-card)',
                  color: active ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {selectedProjectId && WORK_SUB_TABS.includes(activeTab) && (
        <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', padding: '0.65rem 1.5rem', background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
          {[
            { id: 'manage-work', label: moduleFilter === 'labour' ? 'Work Breakdown (WBS)' : 'Project Disciplines & Scope' },
            { id: 'tasks', label: 'Task Management' },
            { id: 'gantt', label: 'Gantt Chart' },
            ...(isLabourEnabled && moduleFilter !== 'discipline' && moduleFilter !== 'materials' ? [
              { id: 'timesheets', label: 'Timesheets' },
              { id: 'attendance', label: 'GPS Attendance' },
              { id: 'labour-work', label: 'Labour / Employee Work' },
            ] : []),
            ...(isMaterialEnabled && moduleFilter !== 'discipline' && moduleFilter !== 'labour' ? [{ id: 'materials', label: 'Material Management' }] : []),
          ].map((sub) => {
            const active = activeTab === sub.id;
            return (
              <button
                key={sub.id}
                type="button"
                onClick={() => handleTabChange(sub.id)}
                style={{
                  padding: '0.38rem 0.8rem',
                  borderRadius: '7px',
                  border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                  background: active ? '#4f46e5' : 'var(--bg-card)',
                  color: active ? '#fff' : 'var(--text-primary)',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {sub.label}
              </button>
            );
          })}
        </div>
      )}

      {/* 3. Tab Content Body */}
      <div style={{ flex: 1, padding: '1.5rem', overflowY: 'auto' }}>
        {!selectedProjectId || activeTab === 'list' ? (
          <ProjectListTab
            onSelectProject={handleSelectProject}
            onNavigate={onNavigate}
          />
        ) : (
          <>
            {activeTab === 'overview' && (
              <ProjectOverviewTab
                projectId={selectedProjectId || 0}
                projectName={projectData?.project?.project_name || ''}
                currencySymbol={(projectData?.project as any)?.currency_symbol || (projectData?.project as any)?.currency_code || 'AED'}
                customerManagementType={(projectData?.project as any)?.customer_management_type}
                onSelectTab={handleTabChange}
                onOpenQuotationWorkspace={() => handleTabChange('quotations')}
              />
            )}

            {(activeTab === 'quotations' || activeTab === 'manage-work') && (
              <WorkspaceQuotationsTab
                projectId={selectedProjectId || 0}
                projectName={projectData?.project?.project_name || ''}
                currencySymbol={(projectData?.project as any)?.currency_symbol || (projectData?.project as any)?.currency_code || 'AED'}
                onRefreshParent={() => selectedProjectId && fetchProject360(selectedProjectId)}
                onSelectTab={handleTabChange}
              />
            )}

            {activeTab === 'slabs' && (
              canSlabs ? (
                <WorkspaceSlabsTab
                  projectId={selectedProjectId || 0}
                  currencySymbol={(projectData?.project as any)?.currency_symbol || (projectData?.project as any)?.currency_code || 'AED'}
                  onRefreshParent={() => selectedProjectId && fetchProject360(selectedProjectId)}
                  onSelectTab={handleTabChange}
                />
              ) : (
                <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Access Denied: You do not have permission to view Project Payment Terms (Slabs).
                </div>
              )
            )}

            {activeTab === 'billing-pipeline' && (
              canDemands ? (
                <WorkspaceBillingPipelineTab
                  projectId={selectedProjectId || 0}
                  currencySymbol={(projectData?.project as any)?.currency_symbol || (projectData?.project as any)?.currency_code || 'AED'}
                  onRefreshParent={() => selectedProjectId && fetchProject360(selectedProjectId)}
                  onSelectTab={handleTabChange}
                />
              ) : canSiteSurveys ? (
                <SiteSurveyTab
                  projectId={selectedProjectId || 0}
                  onNavigate={onNavigate}
                />
              ) : (
                <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Access Denied: You do not have permission to view Billing &amp; Demands.
                </div>
              )
            )}

            {activeTab === 'tasks' && (
              <TaskManagementTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'materials' && (
              <MaterialTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'site-surveys' && (
              <SiteSurveyTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'timesheets' && (
              <TimesheetTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'attendance' && (
              <AttendanceTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'labour-work' && (
              <LabourWorkTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'gantt' && (
              <GanttTab
                projectId={selectedProjectId || undefined}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'allotments' && (
              canAllotments ? (
                <CustomerAllotmentTab
                  projectId={selectedProjectId || 0}
                  project={projectData?.project as any}
                  project360Data={projectData as any}
                  onNavigate={onNavigate}
                  onRefreshProject={() => selectedProjectId && fetchProject360(selectedProjectId)}
                />
              ) : (
                <div className="card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                  Access Denied: You do not have permission to view Customers &amp; Units.
                </div>
              )
            )}

            {activeTab === 'demands' && canDemands && (
              <DisciplineDemands
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {(activeTab === 'invoices' || (activeTab === 'receipts' && moduleFilter === 'discipline')) && canInvoices && (
              <InvoicesTab
                projectId={selectedProjectId || 0}
                onNavigate={onNavigate}
              />
            )}

            {activeTab === 'receipts' && moduleFilter !== 'discipline' && canInvoices && (
              <Receipts
                projectId={selectedProjectId || 0}
                hideHeader={true}
              />
            )}
          </>
        )}
      </div>
    </div>
  );
};
