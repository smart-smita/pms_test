import React, { useEffect, useState } from 'react';
import { apiRequest } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { useModuleFilter } from '../../../context/ModuleFilterContext';
import { useAuth } from '../../../context/AuthContext';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { Modal } from '../../common/Modal';
import { showSuccess, showError } from '../../../utils/toast';
import { ChevronDown, ChevronRight, Plus, Clock, Layers, Edit, Trash2, Users, Download, Eye, BarChart2, Wrench, Package } from 'lucide-react';
import { QuotationCostingAndPdfPanels } from './QuotationCostingAndPdfPanels';
import { TaskManagementTab } from './TaskManagementTab';
import { GanttTab } from './GanttTab';
import { WorkspaceSlabsTab } from './WorkspaceSlabsTab';
import { WorkspaceBillingPipelineTab } from './WorkspaceBillingPipelineTab';

interface WorkspaceQuotationsTabProps {
  projectId: number;
  projectName?: string;
  currencySymbol?: string;
  onRefreshParent: () => void;
  onSelectTab: (tab: string) => void;
  onNavigate?: (page: string) => void;
}

export const WorkspaceQuotationsTab: React.FC<WorkspaceQuotationsTabProps> = ({
  projectId,
  projectName,
  currencySymbol = 'AED',
  onRefreshParent,
  onSelectTab,
  onNavigate,
}) => {
  const { moduleFilter } = useModuleFilter();
  const { user, hasPermission } = useAuth();
  const isEmployee = String(user?.role_name || '').toLowerCase() === 'employee';
  const canViewCosting = !isEmployee && (hasPermission('vendor_pnl.view') || hasPermission('reports', 'view'));
  const canViewVendorBilling = !isEmployee && (hasPermission('vendor_invoice.view') || hasPermission('vendor_payment.view') || hasPermission('vendor_receipt.view') || hasPermission('quotations', 'update'));
  const canManageQuotations = !isEmployee && (hasPermission('quotations', 'create') || hasPermission('quotations', 'update'));
  const canManageTasks = hasPermission('tasks', 'create');
  const canRaiseDemand = !isEmployee && (hasPermission('customer_demand.create') || hasPermission('demands', 'create'));
  const [subSection, setSubSection] = useState<'overview' | 'work' | 'tasks' | 'gantt' | 'costing' | 'slabs' | 'surveys' | 'demands' | 'invoices' | 'receipts' | 'history'>('work');
  const [summary, setSummary] = useState<any>(null);
  const [selectedQuotationId, setSelectedQuotationId] = useState<number | null>(null);
  const [discData, setDiscData] = useState<any>(null);
  const [execDashboard, setExecDashboard] = useState<any>(null);
  const [disciplinePlans, setDisciplinePlans] = useState<any[]>([]);
  const [quotationSlabs, setQuotationSlabs] = useState<any[]>([]);
  const [expandedDiscIds, setExpandedDiscIds] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [masterDisciplines, setMasterDisciplines] = useState<any[]>([]);

  // Extra Quotation Modal
  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [extraForm, setExtraForm] = useState({ extra_reason: '', subtotal_amount: '', tax_percentage: '5', slab_name: '' });

  // Add / Edit Discipline Modal (Quotation-Wise)
  const [isDiscModalOpen, setIsDiscModalOpen] = useState(false);
  const [editingDisc, setEditingDisc] = useState<any>(null);
  const [discForm, setDiscForm] = useState({
    discipline_id: '',
    discipline_name: '',
    unit: 'lump_sum',
    quantity: '1',
    rate: '',
    amount: '',
    planned_hours: '',
    start_date: '',
    end_date: '',
    description: '',
  });

  // Add Task Modal (Scoped to Selected Quotation + Discipline)
  const [taskTargetDisc, setTaskTargetDisc] = useState<any>(null);
  const [taskForm, setTaskForm] = useState({
    task_name: '',
    estimated_hours: '8',
    budget_amount: '0',
    start_date: new Date().toISOString().slice(0, 10),
    target_date: '',
    priority: 'medium',
    description: '',
    employee_ids: [] as number[],
  });

  // Multi-Employee Log Hours Modal
  const [logTask, setLogTask] = useState<any>(null);
  const [employees, setEmployees] = useState<any[]>([]);
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);
  const [logForm, setLogForm] = useState({ log_date: new Date().toISOString().slice(0, 10), working_hours: '8', cost: '', comment: '' });

  const fmt = (v: any) => `${currencySymbol} ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const loadSummary = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/quotations/summary`);
      if (res.success && res.data) {
        setSummary(res.data);
        const list = res.data.quotations || [];
        if (list.length > 0 && (!selectedQuotationId || !list.some((q: any) => q.quotation_id === selectedQuotationId))) {
          setSelectedQuotationId(list[0].quotation_id);
        }
      }
    } catch {
      showError('Failed to load project quotations summary');
    } finally {
      setLoading(false);
    }
  };

  const loadDisciplines = async (qId: number) => {
    try {
      const [res, plansRes, slabsRes, dashRes] = await Promise.all([
        apiRequest<any>(`/quotations/${qId}/disciplines/progress`),
        apiRequest<any[]>(`/project-first/projects/${projectId}/plans`).catch(() => ({ success: false, data: [] })),
        apiRequest<any>(`/quotations/${qId}/slabs/status`).catch(() => ({ success: false, data: null })),
        apiRequest<any>(`/quotations/${qId}/execution-dashboard`).catch(() => ({ success: false, data: null })),
      ]);
      if (res.success && res.data) {
        setDiscData(res.data);
        const expanded: Record<number, boolean> = {};
        (res.data.disciplines || []).forEach((d: any) => {
          expanded[d.id] = true;
        });
        setExpandedDiscIds(expanded);
      }
      setDisciplinePlans(plansRes?.success && Array.isArray(plansRes.data) ? plansRes.data : []);
      setQuotationSlabs(slabsRes?.success && Array.isArray(slabsRes.data?.slabs) ? slabsRes.data.slabs : []);
      setExecDashboard(dashRes?.success ? dashRes.data : null);
    } catch {
      setDiscData(null);
    }
  };

  const handleVendorSlabAction = async (slabId: number, action: 'achieve' | 'approve') => {
    const res = await apiRequest(`/project-first/vendor-slabs/${slabId}/${action}`, { method: 'POST' });
    if (res.success) {
      showSuccess(action === 'achieve' ? 'Milestone marked achieved' : 'Slab approved for payment');
      if (selectedQuotationId) loadDisciplines(selectedQuotationId);
    } else {
      showError(res.message || 'Failed to update slab');
    }
  };

  const handleVendorSlabInvoice = async (pl: any, slab: any) => {
    const res = await apiRequest('/project-first/vendor-invoices', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        vendor_id: pl.vendor_id,
        vendor_quotation_id: pl.vendor_quotation_id,
        vendor_slab_id: slab.id,
        discipline_plan_id: pl.id,
        wbs_id: pl.project_wbs_id,
        invoice_number: `VI-${projectId}-${slab.id}-${Date.now().toString().slice(-4)}`,
        invoice_date: new Date().toISOString().split('T')[0],
        subtotal_amount: Number(slab.calculated_amount || 0),
        tax_percentage: 0,
      }),
    });
    if (res.success) {
      showSuccess(`Vendor invoice generated for ${slab.slab_name}`);
      if (selectedQuotationId) loadDisciplines(selectedQuotationId);
    } else {
      showError(res.message || 'Failed to generate vendor invoice');
    }
  };

  useEffect(() => {
    loadSummary();
    apiRequest<any[]>('/employees').then((r) => {
      if (r.success && Array.isArray(r.data)) {
        setEmployees(
          r.data.filter(
            (e: any) => !['super admin', 'superadmin', 'admin'].includes(String(e.role_name || '').trim().toLowerCase())
          )
        );
      }
    }).catch(() => {});
    apiRequest<any[]>('/disciplines').then((r) => {
      if (r.success && Array.isArray(r.data)) setMasterDisciplines(r.data);
    }).catch(() => {});
  }, [projectId]);

  useEffect(() => {
    if (selectedQuotationId) loadDisciplines(selectedQuotationId);
  }, [selectedQuotationId]);

  const handleCreateExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotationId) return;
    const res = await apiRequest(`/quotations/${selectedQuotationId}/extra`, {
      method: 'POST',
      body: JSON.stringify({
        extra_reason: extraForm.extra_reason,
        subtotal_amount: Number(extraForm.subtotal_amount),
        tax_percentage: Number(extraForm.tax_percentage || 0),
        slab_name: extraForm.slab_name || undefined,
      }),
    });
    if (res.success) {
      showSuccess('Extra quotation created');
      setIsExtraOpen(false);
      setExtraForm({ extra_reason: '', subtotal_amount: '', tax_percentage: '5', slab_name: '' });
      await loadSummary();
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to create extra quotation');
    }
  };

  const openAddDiscipline = () => {
    setEditingDisc(null);
    setDiscForm({
      discipline_id: '',
      discipline_name: '',
      unit: 'lump_sum',
      quantity: '1',
      rate: '',
      amount: '',
      planned_hours: '',
      start_date: '',
      end_date: '',
      description: '',
    });
    setIsDiscModalOpen(true);
  };

  const openEditDiscipline = (d: any) => {
    setEditingDisc(d);
    setDiscForm({
      discipline_id: d.discipline_id ? String(d.discipline_id) : '',
      discipline_name: d.discipline_name || '',
      unit: d.unit || 'lump_sum',
      quantity: String(d.quantity ?? 1),
      rate: String(d.rate ?? ''),
      amount: String(d.amount ?? ''),
      planned_hours: String(d.planned_hours ?? ''),
      start_date: d.start_date ? String(d.start_date).slice(0, 10) : '',
      end_date: d.end_date ? String(d.end_date).slice(0, 10) : '',
      description: d.description || '',
    });
    setIsDiscModalOpen(true);
  };

  const handleSaveDiscipline = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotationId || !discForm.discipline_name.trim()) {
      return showError('Discipline name is required');
    }
    const payload = {
      discipline_id: discForm.discipline_id ? Number(discForm.discipline_id) : null,
      discipline_name: discForm.discipline_name.trim(),
      unit: discForm.unit,
      quantity: Number(discForm.quantity || 1),
      rate: Number(discForm.rate || discForm.amount || 0),
      amount: discForm.amount !== '' ? Number(discForm.amount) : Number(discForm.quantity || 1) * Number(discForm.rate || 0),
      planned_hours: Number(discForm.planned_hours || 0),
      start_date: discForm.start_date || null,
      end_date: discForm.end_date || null,
      description: discForm.description || null,
    };
    const res = editingDisc
      ? await apiRequest(`/quotations/${selectedQuotationId}/disciplines/${editingDisc.id}`, { method: 'PUT', body: JSON.stringify(payload) })
      : await apiRequest(`/quotations/${selectedQuotationId}/disciplines`, { method: 'POST', body: JSON.stringify(payload) });
    if (res.success) {
      showSuccess(editingDisc ? 'Quotation discipline updated' : 'Discipline added to quotation');
      setIsDiscModalOpen(false);
      await loadDisciplines(selectedQuotationId);
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to save discipline');
    }
  };

  const handleDeleteDiscipline = async (d: any) => {
    if (!selectedQuotationId) return;
    if (!window.confirm(`Remove discipline "${d.discipline_name}" from this quotation?`)) return;
    const res = await apiRequest(`/quotations/${selectedQuotationId}/disciplines/${d.id}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Discipline removed from quotation');
      await loadDisciplines(selectedQuotationId);
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to delete discipline');
    }
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedQuotationId || !taskTargetDisc || !taskForm.task_name.trim()) {
      return showError('Task name is required');
    }
    const res = await apiRequest(`/quotations/${selectedQuotationId}/disciplines/${taskTargetDisc.id}/tasks`, {
      method: 'POST',
      body: JSON.stringify({
        task_name: taskForm.task_name.trim(),
        estimated_hours: Number(taskForm.estimated_hours || 0),
        budget_amount: Number(taskForm.budget_amount || 0),
        start_date: taskForm.start_date || null,
        target_date: taskForm.target_date || null,
        priority: taskForm.priority,
        description: taskForm.description || null,
        employee_ids: taskForm.employee_ids,
      }),
    });
    if (res.success) {
      showSuccess(`Task added under ${taskTargetDisc.discipline_name}`);
      setTaskTargetDisc(null);
      await loadDisciplines(selectedQuotationId);
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to add task');
    }
  };

  const handleLogHours = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logTask || selectedEmpIds.length === 0) return showError('Select at least one employee');
    const hrs = Number(logForm.working_hours);
    if (!hrs || hrs <= 0 || hrs > 24) return showError('Working hours must be between 0.25 and 24 hours');
    const res = await apiRequest('/timesheets', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        wbs_id: logTask.wbs_id || null,
        task_id: logTask.task_id,
        employee_ids: selectedEmpIds,
        log_date: logForm.log_date,
        working_hours: hrs,
        comment: logForm.comment || null,
      }),
    });
    if (res.success) {
      showSuccess('Hours logged for selected employees');
      setLogTask(null);
      if (selectedQuotationId) loadDisciplines(selectedQuotationId);
      onRefreshParent();
    } else {
      showError(res.message || 'Failed to log hours');
    }
  };

  if (loading) return <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>Loading quotations...</div>;

  const allQuotations = summary?.quotations || [];
  const modMatched = moduleFilter !== 'all'
    ? allQuotations.filter((q: any) => String(q.quotation_type || 'discipline').toLowerCase() === moduleFilter)
    : allQuotations;
  const quotations = modMatched.length > 0 ? modMatched : allQuotations;
  const activeQuote = quotations.find((q: any) => q.quotation_id === selectedQuotationId) || quotations[0];
  const metrics = summary?.metrics || { reported_percent: 0, certified_percent: 0 };
  const activeQuoteType = String(activeQuote?.quotation_type || (moduleFilter !== 'all' ? moduleFilter : 'discipline')).toLowerCase();
  const laboursList = discData?.labours || [];
  const materialsList = discData?.materials || [];
  const contractorLogs = discData?.contractor_work_logs || [];

  const totalsPreview = quotations.reduce(
    (acc: any, q: any) => {
      const total = Number(q.total_amount || 0);
      const invoiced = Number(q.invoiced_amount || 0);
      const paid = Number(q.received_amount || q.paid_amount || 0);
      acc.count += 1;
      if (q.is_extra) acc.extraValue += total;
      else acc.baseValue += total;
      acc.grandTotal += total;
      acc.invoiced += invoiced;
      acc.paid += paid;
      return acc;
    },
    { count: 0, baseValue: 0, extraValue: 0, grandTotal: 0, invoiced: 0, paid: 0 }
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      {/* Project Quotations Total Details Preview */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem', background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--border-color)' }}>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Total Quotations</div><div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{totalsPreview.count}</div></div>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Base Contract</div><div style={{ fontWeight: 700, fontSize: '0.95rem' }}>{fmt(totalsPreview.baseValue)}</div></div>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Extra Quotations</div><div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#f59e0b' }}>{fmt(totalsPreview.extraValue)}</div></div>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Grand Total Value</div><div style={{ fontWeight: 800, fontSize: '0.98rem', color: '#4f46e5' }}>{fmt(totalsPreview.grandTotal)}</div></div>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Invoiced</div><div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#0284c7' }}>{fmt(totalsPreview.invoiced)}</div></div>
        <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Paid / Received</div><div style={{ fontWeight: 700, fontSize: '0.95rem', color: '#10b981' }}>{fmt(totalsPreview.paid)}</div></div>
      </div>

      {/* Quotation Switcher Chips */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {quotations.map((q: any, idx: number) => {
            const isSel = q.quotation_id === selectedQuotationId;
            return (
              <button
                key={q.quotation_id}
                type="button"
                onClick={() => setSelectedQuotationId(q.quotation_id)}
                style={{
                  padding: '0.45rem 0.85rem',
                  borderRadius: '8px',
                  border: isSel ? '2px solid #4f46e5' : '1px solid var(--border-color)',
                  background: isSel ? 'rgba(79, 70, 229, 0.1)' : 'var(--bg-card)',
                  color: isSel ? '#4f46e5' : 'var(--text-primary)',
                  fontWeight: 700,
                  fontSize: '0.8rem',
                  cursor: 'pointer',
                }}
              >
                {q.is_extra ? `Extra #${idx}: ${q.quotation_code}` : `Original: ${q.quotation_code}`} ({fmt(q.total_amount)})
              </button>
            );
          })}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {selectedQuotationId && (
            <>
              <Button
                variant="secondary"
                onClick={() => downloadWithAuth(`/quotations/${selectedQuotationId}/pdf`, { filename: `Quotation-${activeQuote?.quotation_code || selectedQuotationId}.pdf` })}
                title="Download Quotation PDF Format"
              >
                <Download size={14} /> Quotation PDF
              </Button>
              <Button
                variant="secondary"
                onClick={() => {
                  window.history.pushState({}, '', `/quotations/view/${selectedQuotationId}`);
                  window.dispatchEvent(new PopStateEvent('popstate'));
                }}
                title="View Quotation Details & Format"
              >
                <Eye size={14} /> View Format
              </Button>
              <Button variant="secondary" onClick={() => setSubSection('gantt')} title="Open Gantt Chart">
                <BarChart2 size={14} /> Gantt Chart
              </Button>
              {canManageQuotations && (
                <Button variant="primary" onClick={openAddDiscipline}>
                  <Plus size={14} /> Add Discipline
                </Button>
              )}
            </>
          )}
          {canManageQuotations && (
            <Button
              variant="secondary"
              onClick={() => {
                window.history.pushState({}, '', `/quotations/create?project_id=${projectId}`);
                window.dispatchEvent(new PopStateEvent('popstate'));
              }}
            >
              <Plus size={14} /> New Quotation
            </Button>
          )}
          {selectedQuotationId && canManageQuotations && (
            <Button variant="secondary" onClick={() => setIsExtraOpen(true)}>
              <Plus size={14} /> Add Extra Quotation
            </Button>
          )}
        </div>
      </div>

      {/* Quotation-Wise Execution Dashboard (Strictly Filtered by Selected Quotation) */}
      {selectedQuotationId && execDashboard && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Quotation Amount</div><div style={{ fontWeight: 800, fontSize: '0.92rem' }}>{fmt(execDashboard.quotation_amount)}</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Approved Progress</div><div style={{ fontWeight: 800, fontSize: '0.92rem', color: '#4f46e5' }}>{execDashboard.approved_progress_percentage}%</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Hours (Plan / Act)</div><div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{execDashboard.planned_hours}h / {execDashboard.actual_hours}h</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Cost (Plan / Act)</div><div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{fmt(execDashboard.planned_cost)} / {fmt(execDashboard.actual_cost)}</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Tasks (Done / Total)</div><div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{execDashboard.completed_tasks} / {execDashboard.total_tasks} {execDashboard.pending_approval_tasks > 0 ? `(${execDashboard.pending_approval_tasks} Pending)` : ''}</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Eligible / Invoiced</div><div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#3b82f6' }}>{fmt(execDashboard.eligible_amount)} / {fmt(execDashboard.invoiced_amount)}</div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Paid / Outstanding</div><div style={{ fontWeight: 700, fontSize: '0.86rem', color: '#10b981' }}>{fmt(execDashboard.paid_amount)} / <span style={{ color: '#ef4444' }}>{fmt(execDashboard.outstanding_amount)}</span></div></div>
          <div><div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>Remaining Work</div><div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{execDashboard.remaining_work_percentage}%</div></div>
        </div>
      )}

      {/* Breadcrumb & 11-Section Central Quotation Workspace Navigation */}
      {selectedQuotationId && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.75rem 0.9rem' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
            <span>Project Workspace</span>
            <span>→</span>
            <strong>{projectName || `Project #${projectId}`}</strong>
            <span>→</span>
            <strong style={{ color: '#4f46e5' }}>{activeQuote?.quotation_code || `QT-${selectedQuotationId}`}</strong>
            <Badge variant="info">{activeQuoteType.toUpperCase()}</Badge>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'overview', label: '1. Quotation & PDF', show: !isEmployee && hasPermission('quotations', 'view') },
              { id: 'work', label: '2. Disciplines & Tasks', show: true },
              { id: 'tasks', label: '3. Task Management', show: hasPermission('tasks', 'view') },
              { id: 'invoices', label: '4. Vendor Demands, Invoices & Receipts', show: canViewVendorBilling },
              { id: 'costing', label: '5. Costing Report (Plan vs Actual)', show: canViewCosting },
            ].filter((sec) => sec.show).map((sec) => {
              const active = subSection === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setSubSection(sec.id as any)}
                  style={{
                    padding: '0.35rem 0.65rem',
                    borderRadius: '6px',
                    border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                    background: active ? '#4f46e5' : 'var(--bg-secondary)',
                    color: active ? '#fff' : 'var(--text-primary)',
                    fontSize: '0.74rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Split: Quotation-Wise Workspace Content + Sticky Financial Summary */}
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 300px', gap: '1rem', alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {selectedQuotationId && subSection === 'tasks' ? (
            <TaskManagementTab projectId={projectId} quotationId={selectedQuotationId} onNavigate={onNavigate} />
          ) : selectedQuotationId && subSection === 'gantt' ? (
            <GanttTab projectId={projectId} onNavigate={() => {}} />
          ) : selectedQuotationId && subSection === 'slabs' ? (
            <WorkspaceSlabsTab projectId={projectId} quotationId={selectedQuotationId} currencySymbol={currencySymbol} onRefreshParent={onRefreshParent} onSelectTab={onSelectTab} />
          ) : selectedQuotationId && subSection === 'demands' ? (
            <WorkspaceBillingPipelineTab projectId={projectId} quotationId={selectedQuotationId} currencySymbol={currencySymbol} onRefreshParent={onRefreshParent} onSelectTab={onSelectTab} />
          ) : selectedQuotationId && ['overview', 'costing', 'surveys', 'invoices', 'receipts', 'history'].includes(subSection) ? (
            <QuotationCostingAndPdfPanels
              quotationId={selectedQuotationId}
              projectId={projectId}
              currencySymbol={currencySymbol}
              section={subSection as any}
              disciplines={discData?.disciplines || []}
              onSelectSubSection={setSubSection}
              onSelectWorkspaceTab={onSelectTab}
            />
          ) : (
            <>
          {(discData?.disciplines || []).length === 0 ? (
            <div style={{ padding: '2rem', textAlign: 'center', border: '1px dashed var(--border-color)', borderRadius: '8px', color: 'var(--text-secondary)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
              <div>No disciplines added to this quotation yet.</div>
              {selectedQuotationId && (
                <Button variant="primary" onClick={openAddDiscipline}>
                  <Plus size={14} /> Add First Discipline to {activeQuote?.quotation_code || 'Quotation'}
                </Button>
              )}
            </div>
          ) : (
            (discData?.disciplines || []).map((d: any, dIdx: number) => {
              const isExp = !!expandedDiscIds[d.id];
              const dTasks = d.tasks || [];
              const completedTasksCount = dTasks.filter((t: any) => t.status === 'completed' || Number(t.progress_percentage || 0) >= 100).length;
              const taskAvgProgress = dTasks.length > 0
                ? Math.round(dTasks.reduce((s: number, t: any) => s + Number(t.progress_percentage || (t.status === 'completed' ? 100 : 0)), 0) / dTasks.length)
                : Number(d.progress_percentage || 0);
              return (
                <div key={d.id ?? `disc-${dIdx}`} style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', overflow: 'hidden' }}>
                  <div
                    onClick={() => setExpandedDiscIds((p) => ({ ...p, [d.id]: !p[d.id] }))}
                    style={{ padding: '0.8rem 1rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', cursor: 'pointer', background: 'var(--bg-secondary)' }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                      {isExp ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      <Layers size={15} color="#4f46e5" />
                      <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>{d.discipline_name}</span>
                      <Badge variant={taskAvgProgress >= 100 ? 'success' : 'info'}>{taskAvgProgress}% Progress</Badge>
                      <Badge variant={completedTasksCount === dTasks.length && dTasks.length > 0 ? 'success' : 'warning'}>
                        {completedTasksCount}/{dTasks.length} Tasks Completed
                      </Badge>
                      {(d.assigned_employees || []).length > 0 && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                          <Users size={12} /> {d.assigned_employees.length} staff
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', gap: '0.65rem', fontSize: '0.78rem', color: 'var(--text-secondary)', alignItems: 'center', flexWrap: 'wrap' }}>
                      <span>Hrs: <strong>{d.actual_hours}h</strong> / {d.planned_hours}h</span>
                      <span>Cost: <strong>{fmt(d.actual_cost)}</strong> / {fmt(d.planned_cost)}</span>
                      {canManageTasks && (
                        <Button
                          variant="secondary"
                          onClick={(e: any) => {
                            e.stopPropagation();
                            setTaskTargetDisc(d);
                            setTaskForm({
                              task_name: '',
                              estimated_hours: '8',
                              budget_amount: '0',
                              start_date: d.start_date ? String(d.start_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
                              target_date: d.end_date ? String(d.end_date).slice(0, 10) : '',
                              priority: 'medium',
                              description: '',
                              employee_ids: [],
                            });
                          }}
                        >
                          <Plus size={12} /> Add Task
                        </Button>
                      )}
                      {canManageQuotations && (
                        <>
                          <Button variant="secondary" onClick={(e: any) => { e.stopPropagation(); openEditDiscipline(d); }} title="Edit Discipline">
                            <Edit size={12} />
                          </Button>
                          <Button variant="secondary" onClick={(e: any) => { e.stopPropagation(); handleDeleteDiscipline(d); }} title="Remove Discipline">
                            <Trash2 size={12} color="#ef4444" />
                          </Button>
                        </>
                      )}
                      {canRaiseDemand && (
                        <Button variant="secondary" onClick={(e: any) => { e.stopPropagation(); setSubSection('slabs'); }}>
                          Customer Slabs %
                        </Button>
                      )}
                      {canViewVendorBilling && (
                        <Button variant="secondary" onClick={(e: any) => { e.stopPropagation(); setSubSection('invoices'); }}>
                          Vendor Invoices &amp; Receipts
                        </Button>
                      )}
                    </div>
                  </div>

                  {isExp && (
                    <div style={{ padding: '0.85rem 1rem', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
                      {d.description && (
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{d.description}</div>
                      )}
                      {(d.tasks || []).length === 0 ? (
                        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                          <span>No tasks added under this discipline yet.</span>
                          <Button
                            variant="secondary"
                            onClick={() => {
                              setTaskTargetDisc(d);
                              setTaskForm({
                                task_name: '',
                                estimated_hours: '8',
                                budget_amount: '0',
                                start_date: new Date().toISOString().slice(0, 10),
                                target_date: '',
                                priority: 'medium',
                                description: '',
                                employee_ids: [],
                              });
                            }}
                          >
                            <Plus size={12} /> Add Task
                          </Button>
                        </div>
                      ) : (
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                              <th style={{ padding: '0.4rem' }}>Task</th>
                              <th style={{ padding: '0.4rem' }}>Progress</th>
                              <th style={{ padding: '0.4rem', textAlign: 'right' }}>Hours</th>
                              <th style={{ padding: '0.4rem', textAlign: 'right' }}>Actual Cost</th>
                              <th style={{ padding: '0.4rem' }}>Employees</th>
                              <th style={{ padding: '0.4rem' }}>Task Invoices & Status</th>
                              <th style={{ padding: '0.4rem', textAlign: 'right' }}>Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {d.tasks.map((t: any) => (
                              <tr key={t.task_id} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                                <td style={{ padding: '0.4rem', fontWeight: 600 }}>{t.task_code ? `${t.task_code} • ` : ''}{t.task_name}</td>
                                <td style={{ padding: '0.4rem' }}>{t.progress_percentage || 0}%</td>
                                <td style={{ padding: '0.4rem', textAlign: 'right' }}>{Number(t.actual_hours || 0)}h / {Number(t.estimated_hours || 0)}h</td>
                                <td style={{ padding: '0.4rem', textAlign: 'right' }}>{fmt(t.actual_cost)}</td>
                                <td style={{ padding: '0.4rem' }}>
                                  {(t.assigned_employees || []).map((e: any) => e.name).join(', ') || 'Unassigned'}
                                </td>
                                <td style={{ padding: '0.4rem' }}>
                                  {(t.invoices || []).length === 0 ? (
                                    <span style={{ color: 'var(--text-muted)', fontSize: '0.74rem' }}>Not Invoiced</span>
                                  ) : (
                                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                                      {t.invoices.map((ti: any, iIdx: number) => (
                                        <div key={iIdx} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.74rem' }}>
                                          <span style={{ fontWeight: 600 }}>{ti.invoice_number}</span>
                                          <Badge variant={ti.payment_status === 'Paid' ? 'success' : ti.payment_status === 'Partial' ? 'warning' : 'danger'}>
                                            {ti.payment_status} ({fmt(ti.paid_amount)})
                                          </Badge>
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: '0.4rem', textAlign: 'right' }}>
                                  <Button
                                    variant="secondary"
                                    onClick={() => {
                                      setLogTask(t);
                                      setSelectedEmpIds((t.assigned_employees || []).map((e: any) => Number(e.employee_id)));
                                    }}
                                  >
                                    <Clock size={12} /> Log Hours
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                      {/* Vendor & Slabs-Wise Payment under this Discipline */}
                      {(() => {
                        const matchedPlans = disciplinePlans.filter((pl: any) =>
                          (d.project_wbs_id && Number(pl.project_wbs_id) === Number(d.project_wbs_id)) ||
                          (pl.discipline_name && d.discipline_name && pl.discipline_name.toLowerCase() === d.discipline_name.toLowerCase())
                        );
                        if (matchedPlans.length === 0) return null;
                        return (
                          <div style={{ marginTop: '0.5rem', padding: '0.65rem 0.8rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                            <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: '0.45rem', color: 'var(--text-primary)' }}>
                              Vendor &amp; Slabs-Wise Payment ({d.discipline_name})
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
                              {matchedPlans.map((pl: any) => (
                                <div key={pl.id} style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.5rem 0.65rem' }}>
                                  <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.4rem', fontSize: '0.76rem', marginBottom: '0.35rem' }}>
                                    <div>
                                      <strong>{pl.plan_name}</strong>
                                      {pl.vendor_name && <span style={{ marginLeft: '0.4rem', color: 'var(--text-secondary)' }}>Vendor: <strong>{pl.vendor_name}</strong></span>}
                                      {pl.quotation_number && <span style={{ marginLeft: '0.4rem', color: '#4f46e5', fontWeight: 600 }}>({pl.quotation_number})</span>}
                                    </div>
                                    <div style={{ fontWeight: 700 }}>Planned: {fmt(pl.planned_cost)}</div>
                                  </div>
                                  {Array.isArray(pl.slabs) && pl.slabs.length > 0 && (
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.75rem' }}>
                                      <thead>
                                        <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                                          <th style={{ padding: '0.3rem' }}>Slab</th>
                                          <th style={{ padding: '0.3rem' }}>Milestone</th>
                                          <th style={{ padding: '0.3rem', textAlign: 'right' }}>%</th>
                                          <th style={{ padding: '0.3rem', textAlign: 'right' }}>Amount</th>
                                          <th style={{ padding: '0.3rem', textAlign: 'right' }}>Paid</th>
                                          <th style={{ padding: '0.3rem' }}>Status</th>
                                          <th style={{ padding: '0.3rem', textAlign: 'right' }}>Pay Action</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {pl.slabs.map((s: any) => (
                                          <tr key={s.id} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                                            <td style={{ padding: '0.3rem', fontWeight: 600 }}>{s.slab_name}</td>
                                            <td style={{ padding: '0.3rem' }}>{s.milestone_name || '-'}</td>
                                            <td style={{ padding: '0.3rem', textAlign: 'right' }}>{s.slab_type === 'percentage' ? `${s.percentage}%` : 'Fixed'}</td>
                                            <td style={{ padding: '0.3rem', textAlign: 'right', fontWeight: 600 }}>{fmt(s.calculated_amount)}</td>
                                            <td style={{ padding: '0.3rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmt(s.paid_amount)}</td>
                                            <td style={{ padding: '0.3rem' }}>
                                              <Badge variant={s.status === 'paid' ? 'success' : s.status === 'invoiced' ? 'info' : 'warning'}>{s.status || 'pending'}</Badge>
                                            </td>
                                            <td style={{ padding: '0.3rem', textAlign: 'right' }}>
                                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.25rem' }}>
                                                {!s.is_milestone_achieved && (
                                                  <Button variant="secondary" style={{ padding: '0.18rem 0.4rem', fontSize: '0.7rem' }} onClick={() => handleVendorSlabAction(s.id, 'achieve')}>Achieve</Button>
                                                )}
                                                {s.is_milestone_achieved && !s.approved_for_payment && (
                                                  <Button variant="primary" style={{ padding: '0.18rem 0.4rem', fontSize: '0.7rem' }} onClick={() => handleVendorSlabAction(s.id, 'approve')}>Approve</Button>
                                                )}
                                                {s.is_milestone_achieved && s.approved_for_payment && s.status !== 'invoiced' && s.status !== 'paid' && (
                                                  <Button variant="primary" style={{ padding: '0.18rem 0.4rem', fontSize: '0.7rem' }} onClick={() => handleVendorSlabInvoice(pl, s)}>Pay / Invoice</Button>
                                                )}
                                              </div>
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })()}
                    </div>
                  )}
                </div>
              );
            })
          )}

          {/* Selected Quotation Payment Slabs Summary */}
          {quotationSlabs.length > 0 && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '0.85rem 1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  Quotation Payment Slabs ({activeQuote?.quotation_code || `QT-${selectedQuotationId}`})
                </span>
                <Button variant="secondary" style={{ padding: '0.25rem 0.55rem', fontSize: '0.74rem' }} onClick={() => setSubSection('slabs')}>
                  Manage Slabs
                </Button>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                    <th style={{ padding: '0.35rem' }}>Slab</th>
                    <th style={{ padding: '0.35rem', textAlign: 'right' }}>%</th>
                    <th style={{ padding: '0.35rem', textAlign: 'right' }}>Amount</th>
                    <th style={{ padding: '0.35rem', textAlign: 'right' }}>Paid</th>
                    <th style={{ padding: '0.35rem' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {quotationSlabs.map((qs: any, idx: number) => (
                    <tr key={qs.slab_id || qs.id || idx} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                      <td style={{ padding: '0.35rem', fontWeight: 600 }}>{qs.slab_name || qs.milestone_name}</td>
                      <td style={{ padding: '0.35rem', textAlign: 'right' }}>{Number(qs.percentage || 0)}%</td>
                      <td style={{ padding: '0.35rem', textAlign: 'right', fontWeight: 600 }}>{fmt(qs.amount || qs.slab_amount || qs.computed_amount || 0)}</td>
                      <td style={{ padding: '0.35rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmt(qs.vendor_paid_amount || qs.paid_amount || 0)}</td>
                      <td style={{ padding: '0.35rem' }}>
                        <Badge variant={qs.status === 'paid' ? 'success' : qs.is_invoiced ? 'info' : 'warning'}>{qs.status || (qs.is_invoiced ? 'invoiced' : 'pending')}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* CONTRACTORS & LABOUR ALLOCATIONS (Module: Labour / Contractor / All) */}
          {(activeQuoteType === 'labour' || moduleFilter === 'labour' || laboursList.length > 0 || contractorLogs.length > 0) && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Wrench size={15} color="#f59e0b" /> Contractors & Labour Allocations ({laboursList.length})
                </div>
                <Button variant="secondary" onClick={() => onSelectTab('labour-work')}>Open Labour / Contractor Logs</Button>
              </div>
              {laboursList.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.4rem' }}>Category</th>
                      <th style={{ padding: '0.4rem' }}>Contractor / Trade</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Workers / Hrs</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Rate</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {laboursList.map((l: any, lIdx: number) => (
                      <tr key={l.id ?? l.labour_id ?? `lab-${lIdx}`} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '0.4rem' }}>
                          <Badge variant={l.costing_category === 'contractor' || l.labour_type === 'contractor' ? 'warning' : 'info'}>
                            {l.costing_category === 'contractor' || l.labour_type === 'contractor' ? 'Contractor' : 'Labour'}
                          </Badge>
                        </td>
                        <td style={{ padding: '0.4rem', fontWeight: 600 }}>
                          {l.contractor_name ? `${l.contractor_name} — ` : ''}{l.labour_name}
                          {l.contract_type && <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginLeft: '0.4rem' }}>({l.contract_type})</span>}
                        </td>
                        <td style={{ padding: '0.4rem', textAlign: 'right' }}>{l.worker_count || 1} × {l.hours || 0}h</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right' }}>{fmt(l.rate)}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right', fontWeight: 700 }}>{fmt(l.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No contractor/labour allocations quoted on this quotation.</div>
              )}

              {contractorLogs.length > 0 && (
                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.6rem' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.35rem' }}>Recent Contractor & Labour Work Logs ({contractorLogs.length})</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', maxHeight: '160px', overflowY: 'auto' }}>
                    {contractorLogs.map((wl: any, wlIdx: number) => (
                      <div key={wl.log_id ?? wl.id ?? `wl-${wlIdx}`} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', padding: '0.35rem 0.5rem', background: 'var(--bg-secondary)', borderRadius: '6px' }}>
                        <span><strong>{wl.contractor_name || 'In-house Labour'}</strong> • {wl.task_name || 'General'} ({wl.work_date ? String(wl.work_date).slice(0, 10) : ''})</span>
                        <span>{wl.total_working_hours || 0}h • <strong>{fmt(wl.amount)}</strong></span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* MATERIALS BREAKDOWN (Module: Materials / All) */}
          {(activeQuoteType === 'materials' || moduleFilter === 'materials' || materialsList.length > 0) && (
            <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: '0.92rem', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Package size={15} color="#10b981" /> Quoted Materials Breakdown ({materialsList.length})
                </div>
                <Button variant="secondary" onClick={() => onSelectTab('materials')}>Open Material Management</Button>
              </div>
              {materialsList.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.4rem' }}>Material</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Quantity</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Rate</th>
                      <th style={{ padding: '0.4rem', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {materialsList.map((m: any, mIdx: number) => (
                      <tr key={m.id ?? m.material_id ?? `mat-${mIdx}`} style={{ borderBottom: '1px dashed var(--border-color)' }}>
                        <td style={{ padding: '0.4rem', fontWeight: 600 }}>{m.material_name}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right' }}>{m.quantity} {m.unit}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right' }}>{fmt(m.rate)}</td>
                        <td style={{ padding: '0.4rem', textAlign: 'right', fontWeight: 700 }}>{fmt(m.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No materials quoted on this quotation.</div>
              )}
            </div>
          )}
            </>
          )}
        </div>

        {/* Sticky Summary Panel */}
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1rem', position: 'sticky', top: '1rem', display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.82rem' }}>
          <div style={{ fontWeight: 800, fontSize: '0.92rem', color: 'var(--text-primary)', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.45rem' }}>
            Quotation Financial Summary
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Reported Progress:</span><strong>{metrics.reported_percent}%</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Certified (Survey) %:</span><strong style={{ color: '#4f46e5' }}>{metrics.certified_percent}%</strong></div>
          <hr style={{ borderColor: 'var(--border-color)', margin: '0.2rem 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Quotation Total:</span><strong>{fmt(activeQuote?.total_amount)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Invoiced:</span><strong style={{ color: '#3b82f6' }}>{fmt(activeQuote?.invoiced_amount)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Received:</span><strong style={{ color: '#10b981' }}>{fmt(activeQuote?.received_amount)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Outstanding:</span><strong style={{ color: '#ef4444' }}>{fmt(activeQuote?.outstanding_amount)}</strong></div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Unbilled:</span><strong style={{ color: '#f59e0b' }}>{fmt(activeQuote?.unbilled_amount)}</strong></div>
          <hr style={{ borderColor: 'var(--border-color)', margin: '0.2rem 0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Original + Extras:</span><strong>{fmt(summary?.totals?.combined_total)}</strong></div>

          {(discData?.invoices || []).length > 0 && (
            <>
              <hr style={{ borderColor: 'var(--border-color)', margin: '0.3rem 0' }} />
              <div style={{ fontWeight: 700, fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                Quotation Invoices ({discData.invoices.length})
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem', maxHeight: '180px', overflowY: 'auto' }}>
                {discData.invoices.map((inv: any, iIdx: number) => {
                  const total = Number(inv.total_amount || 0);
                  const paid = Number(inv.paid_amount || 0);
                  const statusLabel = paid >= total && total > 0 ? 'Paid' : paid > 0 ? 'Partial' : 'Unpaid';
                  return (
                    <div key={inv.invoice_id ?? inv.id ?? `inv-${iIdx}`} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.74rem', padding: '0.3rem 0.4rem', background: 'var(--bg-secondary)', borderRadius: '5px' }}>
                      <div>
                        <div style={{ fontWeight: 700 }}>{inv.invoice_number}</div>
                        <div style={{ color: 'var(--text-muted)' }}>{fmt(total)}</div>
                      </div>
                      <Badge variant={statusLabel === 'Paid' ? 'success' : statusLabel === 'Partial' ? 'warning' : 'danger'}>
                        {statusLabel}
                      </Badge>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add / Edit Quotation Discipline Modal */}
      <Modal isOpen={isDiscModalOpen} onClose={() => setIsDiscModalOpen(false)} size="md" title={editingDisc ? `Edit Discipline (${activeQuote?.quotation_code || ''})` : `Add Discipline to ${activeQuote?.quotation_code || 'Quotation'}`}>
        <form onSubmit={handleSaveDiscipline} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Master Discipline (Optional)</label>
            <select
              className="form-input"
              value={discForm.discipline_id}
              onChange={(e) => {
                const val = e.target.value;
                const found = masterDisciplines.find((m) => String(m.discipline_id ?? m.id ?? '') === val);
                setDiscForm({
                  ...discForm,
                  discipline_id: val,
                  discipline_name: found ? (found.discipline_name || found.wbs_name || found.name || '') : discForm.discipline_name,
                });
              }}
            >
              <option value="">-- Custom / Select Master Discipline --</option>
              {masterDisciplines.map((m: any, idx: number) => (
                <option key={m.discipline_id ?? m.id ?? idx} value={m.discipline_id ?? m.id ?? ''}>
                  {m.discipline_name || m.wbs_name || m.name || `Discipline ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Discipline Name *</label>
            <input className="form-input" required value={discForm.discipline_name} onChange={(e) => setDiscForm({ ...discForm, discipline_name: e.target.value })} placeholder="e.g. Architectural Design" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Unit</label>
              <input className="form-input" value={discForm.unit} onChange={(e) => setDiscForm({ ...discForm, unit: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Qty</label>
              <input type="number" step="0.01" className="form-input" value={discForm.quantity} onChange={(e) => setDiscForm({ ...discForm, quantity: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Amount ({currencySymbol})</label>
              <input type="number" step="0.01" className="form-input" value={discForm.amount} onChange={(e) => setDiscForm({ ...discForm, amount: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Planned Hours</label>
              <input type="number" step="0.5" className="form-input" value={discForm.planned_hours} onChange={(e) => setDiscForm({ ...discForm, planned_hours: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Start Date</label>
              <input type="date" className="form-input" value={discForm.start_date} onChange={(e) => setDiscForm({ ...discForm, start_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>End Date</label>
              <input type="date" className="form-input" value={discForm.end_date} onChange={(e) => setDiscForm({ ...discForm, end_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Description</label>
            <textarea className="form-input" rows={2} value={discForm.description} onChange={(e) => setDiscForm({ ...discForm, description: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsDiscModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">{editingDisc ? 'Save Changes' : 'Add Discipline'}</Button>
          </div>
        </form>
      </Modal>

      {/* Add Task to Quotation Discipline Modal */}
      <Modal isOpen={!!taskTargetDisc} onClose={() => setTaskTargetDisc(null)} size="md" title={`Add Task to ${taskTargetDisc?.discipline_name || ''}`}>
        <form onSubmit={handleCreateTask} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Task Name *</label>
            <input className="form-input" required value={taskForm.task_name} onChange={(e) => setTaskForm({ ...taskForm, task_name: e.target.value })} placeholder="e.g. Concept Floor Plans" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Est. Hours</label>
              <input type="number" step="0.5" className="form-input" value={taskForm.estimated_hours} onChange={(e) => setTaskForm({ ...taskForm, estimated_hours: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Budget ({currencySymbol})</label>
              <input type="number" step="0.01" className="form-input" value={taskForm.budget_amount} onChange={(e) => setTaskForm({ ...taskForm, budget_amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Priority</label>
              <select className="form-input" value={taskForm.priority} onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}>
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Start Date</label>
              <input type="date" className="form-input" value={taskForm.start_date} onChange={(e) => setTaskForm({ ...taskForm, start_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Target Date</label>
              <input type="date" className="form-input" value={taskForm.target_date} onChange={(e) => setTaskForm({ ...taskForm, target_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Assign Employees</label>
            <div style={{ maxHeight: '110px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.45rem', display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
              {employees.map((emp: any) => (
                <label key={emp.employee_id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.78rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={taskForm.employee_ids.includes(Number(emp.employee_id))}
                    onChange={(e) => {
                      const id = Number(emp.employee_id);
                      setTaskForm((prev) => ({
                        ...prev,
                        employee_ids: e.target.checked ? [...prev.employee_ids, id] : prev.employee_ids.filter((x) => x !== id),
                      }));
                    }}
                  />
                  <span>{emp.name} ({emp.employee_code})</span>
                </label>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setTaskTargetDisc(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Add Task</Button>
          </div>
        </form>
      </Modal>

      {/* Extra Quotation Modal */}
      <Modal isOpen={isExtraOpen} onClose={() => setIsExtraOpen(false)} size="md" title="Add Extra Quotation (Variation / Additional Work)">
        <form onSubmit={handleCreateExtra} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reason / Variation Description *</label>
            <textarea className="form-input" required rows={2} value={extraForm.extra_reason} onChange={(e) => setExtraForm({ ...extraForm, extra_reason: e.target.value })} placeholder="Mandatory reason printed on extra work invoices" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount ({currencySymbol}) *</label>
              <input type="number" step="0.01" min="0.01" required className="form-input" value={extraForm.subtotal_amount} onChange={(e) => setExtraForm({ ...extraForm, subtotal_amount: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Tax (%)</label>
              <input type="number" step="0.01" min="0" className="form-input" value={extraForm.tax_percentage} onChange={(e) => setExtraForm({ ...extraForm, tax_percentage: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsExtraOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Create Extra Quotation</Button>
          </div>
        </form>
      </Modal>

      {/* Multi-Employee Log Hours Modal */}
      <Modal isOpen={!!logTask} onClose={() => setLogTask(null)} size="md" title={`Log Hours: ${logTask?.task_name || ''}`}>
        <form onSubmit={handleLogHours} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Employees (Multi-select) *</label>
            <div style={{ maxHeight: '140px', overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.5rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
              {employees.map((emp: any) => (
                <label key={emp.employee_id} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={selectedEmpIds.includes(Number(emp.employee_id))}
                    onChange={(e) => {
                      const id = Number(emp.employee_id);
                      setSelectedEmpIds((prev) => (e.target.checked ? [...prev, id] : prev.filter((x) => x !== id)));
                    }}
                  />
                  <span>{emp.name} ({emp.employee_code})</span>
                </label>
              ))}
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.6rem' }}>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Date</label>
              <input type="date" className="form-input" value={logForm.log_date} onChange={(e) => setLogForm({ ...logForm, log_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>Total Work HRs. *</label>
              <input type="number" step="0.25" min="0.25" max="24" required className="form-input" value={logForm.working_hours} onChange={(e) => setLogForm({ ...logForm, working_hours: e.target.value })} />
            </div>
          </div>
          {selectedEmpIds.length > 1 && (
            <div style={{ fontSize: '0.74rem', color: 'var(--accent-primary)' }}>
              Hours apply once for this session (split across {selectedEmpIds.length} selected employees).
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setLogTask(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Submit Work Log</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
