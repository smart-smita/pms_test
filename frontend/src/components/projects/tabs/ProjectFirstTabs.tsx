import React, { useEffect, useState, useCallback } from 'react';
import { apiRequest, API_BASE_URL } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { showSuccess, showError } from '../../../utils/toast';
import { Modal } from '../../common/Modal';
import { useAuth } from '../../../context/AuthContext';

const api = {
  get: async (url: string) => {
    const res = await apiRequest<any>(url);
    return { data: res };
  },
  post: async (url: string, body?: any) => {
    const res = await apiRequest<any>(url, { method: 'POST', body: JSON.stringify(body || {}) });
    if (!res.success) throw { response: { data: res } };
    return { data: res };
  },
  patch: async (url: string, body?: any) => {
    const res = await apiRequest<any>(url, { method: 'PATCH', body: JSON.stringify(body || {}) });
    if (!res.success) throw { response: { data: res } };
    return { data: res };
  },
  delete: async (url: string) => {
    const res = await apiRequest<any>(url, { method: 'DELETE' });
    if (!res.success) throw { response: { data: res } };
    return { data: res };
  },
  defaults: { baseURL: API_BASE_URL },
};

const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
  if (type === 'error') showError(msg);
  else showSuccess(msg);
};
import {
  Plus, CheckCircle, XCircle, FileText, DollarSign, Layers,
  Users, Briefcase, Clock, TrendingUp, AlertTriangle, Download,
  History, Award, ShieldCheck, Trash2, Receipt
} from 'lucide-react';

interface TabProps {
  projectId: number;
  onNavigate?: (page: string) => void;
}

const badgeStyle = (status: any): React.CSSProperties => {
  const s = String(status === 1 ? 'active' : status === 0 ? 'inactive' : (status ?? '')).toLowerCase();
  let bg = '#e2e8f0';
  let color = '#334155';
  if (['approved', 'completed', 'paid', 'active'].includes(s)) { bg = 'rgba(16,185,129,0.15)'; color = '#059669'; }
  else if (['pending', 'pending_approval', 'draft', 'eligible'].includes(s)) { bg = 'rgba(245,158,11,0.15)'; color = '#d97706'; }
  else if (['partially_paid', 'in_progress', 'in-progress', 'split'].includes(s)) { bg = 'rgba(59,130,246,0.15)'; color = '#2563eb'; }
  else if (['rejected', 'cancelled', 'delayed', 'unpaid'].includes(s)) { bg = 'rgba(239,68,68,0.15)'; color = '#dc2626'; }
  return {
    display: 'inline-block',
    padding: '0.2rem 0.6rem',
    borderRadius: '999px',
    fontSize: '0.75rem',
    fontWeight: 600,
    background: bg,
    color,
    textTransform: 'capitalize',
  };
};

const cardStyle: React.CSSProperties = {
  background: 'var(--bg-card)',
  border: '1px solid var(--border-color)',
  borderRadius: '12px',
  padding: '1.25rem',
};

const fmtMoney = (val: any, sym = '') => `${sym ? sym + ' ' : ''}${Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// ============================================================================
// 1. CONSOLIDATED PROJECT OVERVIEW & P&L
// ============================================================================
export const ProjectFirstOverviewTab: React.FC<TabProps> = ({ projectId }) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get(`/project-first/projects/${projectId}/overview`);
      setData(res.data?.data || null);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to load project overview', 'error');
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  if (loading) return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Loading consolidated project overview...</div>;
  if (!data) return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>No overview data available.</div>;

  const p = data.project_summary || {};
  const sym = p.currency_symbol || p.currency_code || '';
  const disc = data.discipline_summary || {};
  const vend = data.vendor_summary || {};
  const tasks = data.task_summary || {};
  const cost = data.cost_summary || {};
  const cust = data.customer_financial_summary || {};
  const pnl = data.profit_and_loss || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Project Header Card */}
      <div style={cardStyle}>
        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', alignItems: 'center' }}>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{p.project_code} • {p.project_category || 'General Project'}</div>
            <h2 style={{ margin: '0.2rem 0', fontSize: '1.35rem', color: 'var(--text-primary)' }}>{p.project_name}</h2>
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
              Manager: <strong>{p.manager_name || 'Unassigned'}</strong> • Country: <strong>{p.country_name || 'N/A'}</strong> • Currency: <strong>{p.currency_code || 'Default'}</strong> • Tax: <strong>{p.tax_name ? `${p.tax_name} (${p.tax_rate}%)` : 'None'}</strong>
            </div>
          </div>
          <span style={badgeStyle(p.status)}>{p.status}</span>
        </div>
      </div>

      {/* KPI Row: Discipline, Vendor, Tasks */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '1rem' }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <Layers size={18} color="#4f46e5" /> Discipline Summary
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.88rem' }}>
            <div>Total Disciplines: <strong>{disc.total_disciplines}</strong></div>
            <div>Budget: <strong>{fmtMoney(disc.total_budget, sym)}</strong></div>
            <div>Vendor-Managed: <strong>{disc.vendor_managed}</strong></div>
            <div>Self-Managed: <strong>{disc.self_managed}</strong></div>
            <div>Avg Progress: <strong>{disc.progress_percent}%</strong></div>
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <Briefcase size={18} color="#0ea5e9" /> Vendor Summary
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.88rem' }}>
            <div>Vendors: <strong>{vend.total_vendors}</strong></div>
            <div>Approved Quotes: <strong>{vend.approved_quotations}/{vend.total_quotations}</strong></div>
            <div>Vendor Cost: <strong>{fmtMoney(vend.total_vendor_cost, sym)}</strong></div>
            <div>Paid: <strong style={{ color: '#059669' }}>{fmtMoney(vend.paid_amount, sym)}</strong></div>
            <div>Outstanding: <strong style={{ color: '#dc2626' }}>{fmtMoney(vend.outstanding_amount, sym)}</strong></div>
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <CheckCircle size={18} color="#10b981" /> Task Summary
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.88rem' }}>
            <div>Total Tasks: <strong>{tasks.total}</strong></div>
            <div>Completed: <strong style={{ color: '#059669' }}>{tasks.completed}</strong></div>
            <div>In Progress: <strong>{tasks.in_progress}</strong></div>
            <div>Pending: <strong>{tasks.pending}</strong></div>
            <div>Delayed: <strong style={{ color: '#dc2626' }}>{tasks.delayed}</strong></div>
          </div>
        </div>
      </div>

      {/* Cost Summary vs Customer Financials vs P&L */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <DollarSign size={18} color="#f59e0b" /> Project Cost Breakdown (No Double Counting)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>1. Approved Discipline Vendor Cost</span>
              <strong>{fmtMoney(cost.approved_discipline_vendor_cost, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>2. Actual Internal Labour Cost</span>
              <strong>{fmtMoney(cost.actual_labour_cost, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>3. Actual Materials Cost</span>
              <strong>{fmtMoney(cost.actual_materials_cost, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>4. Other Project Expenses</span>
              <strong>{fmtMoney(cost.other_project_expenses, sym)}</strong>
            </div>
            <hr style={{ borderColor: 'var(--border-color)', margin: '0.25rem 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1rem' }}>
              <strong>Total Actual Project Cost</strong>
              <strong>{fmtMoney(cost.total_actual_project_cost, sym)}</strong>
            </div>
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <Users size={18} color="#6366f1" /> Customer Financial Summary (Preserved)
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Quotation Amount</span>
              <strong>{fmtMoney(cust.customer_quotation_amount, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Invoices ({cust.customer_invoices_count})</span>
              <strong>{fmtMoney(cust.customer_invoiced_amount, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Receipts ({cust.customer_receipts_count})</span>
              <strong style={{ color: '#059669' }}>{fmtMoney(cust.received_amount, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Outstanding</span>
              <strong style={{ color: '#dc2626' }}>{fmtMoney(cust.outstanding_amount, sym)}</strong>
            </div>
          </div>
        </div>

        <div style={cardStyle}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, marginBottom: '0.75rem' }}>
            <TrendingUp size={18} color="#10b981" /> Consolidated Profit & Loss
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', fontSize: '0.9rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Customer Revenue</span>
              <strong>{fmtMoney(pnl.customer_revenue, sym)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>Total Project Cost</span>
              <strong style={{ color: '#dc2626' }}>-{fmtMoney(pnl.total_project_cost, sym)}</strong>
            </div>
            <hr style={{ borderColor: 'var(--border-color)', margin: '0.25rem 0' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '1.05rem' }}>
              <strong>Net Profit / (Loss)</strong>
              <strong style={{ color: pnl.net_profit >= 0 ? '#059669' : '#dc2626' }}>
                {fmtMoney(pnl.net_profit, sym)}
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

// ============================================================================
// 2. DISCIPLINE MANAGEMENT & WORK OWNERSHIP (VENDOR / SELF / SPLIT)
// ============================================================================
export const DisciplinesManagementTab: React.FC<TabProps> = ({ projectId }) => {
  const { hasPermission } = useAuth();
  const [disciplines, setDisciplines] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [showDiscModal, setShowDiscModal] = useState(false);
  const [showAllocModal, setShowAllocModal] = useState<any>(null);
  const [ownTasks, setOwnTasks] = useState<any[]>([]);
  const [editingOwnTask, setEditingOwnTask] = useState<any>(null);
  const [showOwnTaskModal, setShowOwnTaskModal] = useState<any>(null);
  const [ownTaskForm, setOwnTaskForm] = useState({
    task_name: '',
    estimated_hours: '8',
    budget_amount: '0',
    start_date: new Date().toISOString().slice(0, 10),
    target_date: '',
    description: '',
  });
  const [discForm, setDiscForm] = useState({
    discipline_name: '', discipline_code: '', discipline_category: '', work_type: '',
    work_ownership: 'vendor', budget_amount: 0, total_hours: 0, planned_quantity: 0, unit: 'Sq.ft',
    start_date: '', end_date: '', description: ''
  });
  const [allocForm, setAllocForm] = useState({
    ownership_type: 'vendor', vendor_id: '', scope_description: '', budget_amount: 0, estimated_hours: 0, estimated_quantity: 0, unit: 'Sq.ft'
  });

  const load = useCallback(async () => {
    try {
      const [dRes, vRes, tRes] = await Promise.all([
        api.get(`/project-first/projects/${projectId}/disciplines`),
        api.get('/vendors?status=active'),
        api.get(`/tasks?project_id=${projectId}`),
      ]);
      setDisciplines(dRes.data?.data || []);
      setVendors(vRes.data?.data || []);
      const allTasks = Array.isArray(tRes.data?.data) ? tRes.data.data : [];
      setOwnTasks(allTasks.filter((t: any) => !t.quotation_id));
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to load disciplines', 'error');
    }
  }, [projectId]);

  const [showRevModal, setShowRevModal] = useState<any>(null);
  const [revForm, setRevForm] = useState({ revision_amount: 0, reason: '', auto_approve: true });

  const handleBudgetRevision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showRevModal) return;
    try {
      await api.post(`/project-first/projects/${projectId}/budget-revisions`, {
        project_wbs_id: showRevModal.id,
        revision_amount: Number(revForm.revision_amount || 0),
        reason: revForm.reason,
        auto_approve: revForm.auto_approve,
      });
      showToast('Discipline budget revision recorded', 'success');
      setShowRevModal(null);
      setRevForm({ revision_amount: 0, reason: '', auto_approve: true });
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to save budget revision', 'error');
    }
  };

  useEffect(() => { load(); }, [load]);

  const handleCreateDiscipline = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post(`/project-first/projects/${projectId}/disciplines`, discForm);
      showToast('Discipline added to project', 'success');
      setShowDiscModal(false);
      setDiscForm({ discipline_name: '', discipline_code: '', discipline_category: '', work_type: '', work_ownership: 'vendor', budget_amount: 0, total_hours: 0, planned_quantity: 0, unit: 'Sq.ft', start_date: '', end_date: '', description: '' });
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to add discipline', 'error');
    }
  };

  const handleCreateAllocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!showAllocModal) return;
    try {
      await api.post(`/project-first/projects/${projectId}/allocations`, {
        ...allocForm,
        project_wbs_id: showAllocModal.id,
        vendor_id: allocForm.ownership_type === 'vendor' ? Number(allocForm.vendor_id) : null,
      });
      showToast('Work ownership allocated', 'success');
      setShowAllocModal(null);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to allocate work', 'error');
    }
  };

  const handleDeleteAllocation = async (allocationId: number) => {
    try {
      await api.delete(`/project-first/projects/${projectId}/allocations/${allocationId}`);
      showToast('Allocation removed', 'success');
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Cannot remove allocation', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0 }}>Project Disciplines & Work Ownership</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Manage Electrical, Plumbing, Civil, HVAC, Carpentry, etc., and assign Vendor Work, Self/Own Work, or Split ownership.
          </p>
        </div>
        {hasPermission('discipline_management', 'create') && (
          <button className="btn btn-primary" onClick={() => setShowDiscModal(true)}>
            <Plus size={16} /> Add Discipline
          </button>
        )}
      </div>

      {disciplines.length === 0 ? (
        <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-secondary)', padding: '2.5rem' }}>
          No disciplines added to this project yet. Click <strong>Add Discipline</strong> to begin.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: '1rem' }}>
          {disciplines.map((d) => (
            <div key={d.id} style={cardStyle}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.75rem' }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <strong>{d.effective_name}</strong>
                    <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>({d.effective_code})</span>
                    <span style={badgeStyle(d.work_ownership)}>{d.work_ownership} work</span>
                    <span style={badgeStyle(d.status)}>{d.status === 1 ? 'Active' : d.status === 0 ? 'Inactive' : d.status}</span>
                    {(() => {
                      const pct = Number(d.progress_percentage ?? (Number(d.task_count || 0) > 0 ? Math.round((Number(d.completed_task_count || 0) / Number(d.task_count)) * 100) : 0));
                      return (
                        <span style={{ fontSize: '0.75rem', fontWeight: 700, padding: '0.18rem 0.55rem', borderRadius: '999px', background: pct >= 100 ? 'rgba(16,185,129,0.15)' : 'rgba(99,102,241,0.15)', color: pct >= 100 ? '#10b981' : '#6366f1' }}>
                          {pct}% Progress
                        </span>
                      );
                    })()}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.35rem' }}>
                    {(() => {
                      const totalAlloc = Array.isArray(d.allocations)
                        ? d.allocations.reduce((s: number, a: any) => s + Number(a.budget_amount || 0), 0)
                        : 0;
                      const unalloc = Math.max(Number(d.budget_amount || 0) - totalAlloc, 0);
                      return (
                        <>
                          Approved Budget: <strong>{fmtMoney(d.budget_amount)}</strong> • Allocated: <strong>{fmtMoney(totalAlloc)}</strong> • Unallocated: <strong style={{ color: unalloc <= 0 ? '#dc2626' : '#059669' }}>{fmtMoney(unalloc)}</strong> • Est. Hours: <strong>{Number(d.total_hours || 0)}h</strong> • Tasks: <strong>{d.completed_task_count}/{d.task_count}</strong>
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                  {hasPermission('discipline_management', 'approve') && (
                    <button className="btn btn-secondary" onClick={() => setShowRevModal(d)}>
                      Revise Budget
                    </button>
                  )}
                  {hasPermission('discipline_management', 'create') && (
                    <button className="btn btn-secondary" onClick={() => setShowAllocModal(d)}>
                      <Plus size={14} /> Allocate Vendor / Self Work
                    </button>
                  )}
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      setShowOwnTaskModal(d);
                      setOwnTaskForm({
                        task_name: '',
                        estimated_hours: '8',
                        budget_amount: '0',
                        start_date: d.start_date ? String(d.start_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
                        target_date: d.end_date ? String(d.end_date).slice(0, 10) : '',
                        description: '',
                      });
                    }}
                  >
                    <Plus size={14} /> Add Own Task
                  </button>
                </div>
              </div>

              {/* Allocations under this discipline */}
              {Array.isArray(d.allocations) && d.allocations.length > 0 && (
                <div style={{ marginTop: '0.85rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                    WORK ALLOCATIONS ({d.allocations.length})
                  </div>
                  <div style={{ display: 'grid', gap: '0.5rem' }}>
                    {d.allocations.map((a: any) => (
                      <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary, rgba(148,163,184,0.08))' }}>
                        <div style={{ fontSize: '0.86rem' }}>
                          <span style={badgeStyle(a.ownership_type)}>{a.ownership_type}</span>{' '}
                          <strong>{a.ownership_type === 'vendor' ? a.vendor_name : 'Internal / Self Team'}</strong>
                          {a.scope_description ? ` — ${a.scope_description}` : ''}
                          <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem' }}>
                            (Budget: {fmtMoney(a.budget_amount)}, {a.estimated_hours}h)
                          </span>
                        </div>
                        {hasPermission('discipline_management', 'delete') && (
                          <button className="btn btn-ghost" onClick={() => handleDeleteAllocation(a.id)} title="Remove allocation">
                            <Trash2 size={14} color="#ef4444" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {/* Own / Internal Tasks under this discipline */}
              {(() => {
                const discOwnTasks = ownTasks.filter((t: any) => Number(t.wbs_id) === Number(d.id));
                if (discOwnTasks.length === 0) return null;
                return (
                  <div style={{ marginTop: '0.85rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
                    <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: '0.5rem' }}>
                      OWN / INTERNAL TASKS ({discOwnTasks.length})
                    </div>
                    <div style={{ display: 'grid', gap: '0.45rem' }}>
                      {discOwnTasks.map((ot: any) => (
                        <div key={ot.task_id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', padding: '0.5rem 0.75rem', borderRadius: '8px', background: 'var(--bg-secondary, rgba(148,163,184,0.08))' }}>
                          <div style={{ fontSize: '0.84rem' }}>
                            <strong>{ot.task_name}</strong>
                            <span style={{ marginLeft: '0.5rem', ...badgeStyle(ot.status) }}>{ot.status}</span>
                            <span style={{ color: 'var(--text-secondary)', marginLeft: '0.5rem' }}>
                              Hours: <strong>{Number(ot.estimated_hours || 0)}h</strong> • Cost: <strong>{fmtMoney(ot.budget_amount || 0)}</strong> • Progress: <strong>{Number(ot.progress_percentage || 0)}%</strong>
                            </span>
                          </div>
                          <div style={{ display: 'flex', gap: '0.35rem' }}>
                            {ot.status !== 'completed' && (
                              <>
                                <button
                                  className="btn btn-secondary"
                                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.76rem' }}
                                  onClick={() => setEditingOwnTask({
                                    ...ot,
                                    estimated_hours: String(ot.estimated_hours || 0),
                                    budget_amount: String(ot.budget_amount || 0),
                                    progress_percentage: String(ot.progress_percentage || 0),
                                  })}
                                >
                                  Update
                                </button>
                                <button
                                  className="btn btn-primary"
                                  style={{ padding: '0.25rem 0.55rem', fontSize: '0.76rem', background: '#059669', borderColor: '#059669' }}
                                  onClick={async () => {
                                    try {
                                      await api.patch(`/tasks/${ot.task_id}/status`, { status: 'completed', progress_percentage: 100 });
                                      showToast('Own task marked completed', 'success');
                                      load();
                                    } catch (err: any) {
                                      showToast(err.response?.data?.message || 'Failed to complete task', 'error');
                                    }
                                  }}
                                >
                                  Complete
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          ))}
        </div>
      )}

      {showOwnTaskModal && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ ...cardStyle, width: '480px', maxWidth: '94vw', padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.35rem 0' }}>Add Own / Internal Task — {showOwnTaskModal.effective_name}</h3>
            <p style={{ margin: '0 0 0.85rem 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Tracks internal hours and costing under this discipline without generating a vendor quotation or vendor payment.
            </p>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api.post('/tasks', {
                    project_id: projectId,
                    wbs_id: showOwnTaskModal.id,
                    task_name: ownTaskForm.task_name,
                    estimated_hours: Number(ownTaskForm.estimated_hours || 0),
                    budget_amount: Number(ownTaskForm.budget_amount || 0),
                    start_date: ownTaskForm.start_date || null,
                    target_date: ownTaskForm.target_date || null,
                    description: ownTaskForm.description || null,
                    status: 'pending',
                  });
                  showToast('Own task added under discipline', 'success');
                  setShowOwnTaskModal(null);
                  load();
                } catch (err: any) {
                  showToast(err.response?.data?.message || 'Failed to add own task', 'error');
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
            >
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Task Name *</label>
                <input className="form-input" required value={ownTaskForm.task_name} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, task_name: e.target.value })} placeholder="e.g. Internal 25% Finishing Work" />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Estimated Hours *</label>
                  <input type="number" step="0.5" min="0" required className="form-input" value={ownTaskForm.estimated_hours} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, estimated_hours: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Internal Cost / Budget *</label>
                  <input type="number" step="0.01" min="0" required className="form-input" value={ownTaskForm.budget_amount} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, budget_amount: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Start Date</label>
                  <input type="date" className="form-input" value={ownTaskForm.start_date} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, start_date: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Target Date</label>
                  <input type="date" className="form-input" value={ownTaskForm.target_date} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, target_date: e.target.value })} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Description</label>
                <textarea className="form-input" rows={2} value={ownTaskForm.description} onChange={(e) => setOwnTaskForm({ ...ownTaskForm, description: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowOwnTaskModal(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Own Task</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingOwnTask && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 1000 }}>
          <div style={{ ...cardStyle, width: '440px', maxWidth: '94vw', padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.75rem 0' }}>Update Own Task — {editingOwnTask.task_name}</h3>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  const pct = Math.min(Math.max(Number(editingOwnTask.progress_percentage || 0), 0), 100);
                  const nextStatus = pct >= 100 ? 'completed' : (pct > 0 ? 'in-progress' : editingOwnTask.status);
                  await apiRequest(`/tasks/${editingOwnTask.task_id}`, {
                    method: 'PUT',
                    body: JSON.stringify({
                      estimated_hours: Number(editingOwnTask.estimated_hours || 0),
                      budget_amount: Number(editingOwnTask.budget_amount || 0),
                      progress_percentage: pct,
                      status: nextStatus,
                    }),
                  });
                  showToast('Own task updated', 'success');
                  setEditingOwnTask(null);
                  load();
                } catch (err: any) {
                  showToast(err.response?.data?.message || 'Failed to update task', 'error');
                }
              }}
              style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}
            >
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Estimated Hours *</label>
                  <input type="number" step="0.5" min="0" required className="form-input" value={editingOwnTask.estimated_hours} onChange={(e) => setEditingOwnTask({ ...editingOwnTask, estimated_hours: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Internal Cost / Budget *</label>
                  <input type="number" step="0.01" min="0" required className="form-input" value={editingOwnTask.budget_amount} onChange={(e) => setEditingOwnTask({ ...editingOwnTask, budget_amount: e.target.value })} />
                </div>
              </div>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Progress % (0 - 100) *</label>
                <input type="number" min="0" max="100" required className="form-input" value={editingOwnTask.progress_percentage} onChange={(e) => setEditingOwnTask({ ...editingOwnTask, progress_percentage: e.target.value })} />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setEditingOwnTask(null)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Update</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Discipline Modal */}
      <Modal isOpen={showDiscModal} onClose={() => setShowDiscModal(false)} title="Add Project Discipline">
        <form onSubmit={handleCreateDiscipline} style={{ display: 'grid', gap: '0.85rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label>Discipline Name *</label>
              <input className="form-input" required value={discForm.discipline_name} onChange={(e) => setDiscForm({ ...discForm, discipline_name: e.target.value })} placeholder="e.g., Electrical" />
            </div>
            <div>
              <label>Discipline Code</label>
              <input className="form-input" value={discForm.discipline_code} onChange={(e) => setDiscForm({ ...discForm, discipline_code: e.target.value })} placeholder="Auto if blank" />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label>Category</label>
              <input className="form-input" value={discForm.discipline_category} onChange={(e) => setDiscForm({ ...discForm, discipline_category: e.target.value })} placeholder="MEP / Civil" />
            </div>
            <div>
              <label>Work Type</label>
              <input className="form-input" value={discForm.work_type} onChange={(e) => setDiscForm({ ...discForm, work_type: e.target.value })} placeholder="Installation" />
            </div>
            <div>
              <label>Work Ownership</label>
              <select className="form-input" value={discForm.work_ownership} onChange={(e) => setDiscForm({ ...discForm, work_ownership: e.target.value })}>
                <option value="vendor">Vendor Work</option>
                <option value="self">Self / Own Work</option>
                <option value="split">Split (Vendor + Self)</option>
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
            <div><label>Budget</label><input type="number" className="form-input" value={discForm.budget_amount} onChange={(e) => setDiscForm({ ...discForm, budget_amount: Number(e.target.value) })} /></div>
            <div><label>Est. Hours</label><input type="number" className="form-input" value={discForm.total_hours} onChange={(e) => setDiscForm({ ...discForm, total_hours: Number(e.target.value) })} /></div>
            <div><label>Est. Qty</label><input type="number" className="form-input" value={discForm.planned_quantity} onChange={(e) => setDiscForm({ ...discForm, planned_quantity: Number(e.target.value) })} /></div>
            <div><label>Unit</label><input className="form-input" value={discForm.unit} onChange={(e) => setDiscForm({ ...discForm, unit: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowDiscModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Discipline</button>
          </div>
        </form>
      </Modal>

      {/* Allocate Vendor / Self Modal */}
      <Modal isOpen={!!showAllocModal} onClose={() => setShowAllocModal(null)} title={`Allocate Work: ${showAllocModal?.effective_name || ''}`}>
        <form onSubmit={handleCreateAllocation} style={{ display: 'grid', gap: '0.85rem' }}>
          <div>
            <label>Ownership Type</label>
            <select className="form-input" value={allocForm.ownership_type} onChange={(e) => setAllocForm({ ...allocForm, ownership_type: e.target.value })}>
              <option value="vendor">Vendor Work</option>
              <option value="self">Self / Own Work</option>
            </select>
          </div>
          {allocForm.ownership_type === 'vendor' && (
            <div>
              <label>Select Vendor *</label>
              <select className="form-input" required value={allocForm.vendor_id} onChange={(e) => setAllocForm({ ...allocForm, vendor_id: e.target.value })}>
                <option value="">-- Choose Vendor --</option>
                {vendors.map((v) => <option key={v.vendor_id} value={v.vendor_id}>{v.vendor_name} ({v.vendor_code})</option>)}
              </select>
            </div>
          )}
          <div>
            <label>Scope Description</label>
            <input className="form-input" value={allocForm.scope_description} onChange={(e) => setAllocForm({ ...allocForm, scope_description: e.target.value })} placeholder="e.g., Wiring Work / Panel Installation" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div><label>Budget</label><input type="number" className="form-input" value={allocForm.budget_amount} onChange={(e) => setAllocForm({ ...allocForm, budget_amount: Number(e.target.value) })} /></div>
            <div><label>Est. Hours</label><input type="number" className="form-input" value={allocForm.estimated_hours} onChange={(e) => setAllocForm({ ...allocForm, estimated_hours: Number(e.target.value) })} /></div>
            <div><label>Est. Qty</label><input type="number" className="form-input" value={allocForm.estimated_quantity} onChange={(e) => setAllocForm({ ...allocForm, estimated_quantity: Number(e.target.value) })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowAllocModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Allocation</button>
          </div>
        </form>
      </Modal>

      {/* Budget Revision Modal */}
      <Modal isOpen={Boolean(showRevModal)} onClose={() => setShowRevModal(null)} title={`Revise Budget: ${showRevModal?.effective_name || ''}`}>
        <form onSubmit={handleBudgetRevision} style={{ display: 'grid', gap: '0.85rem' }}>
          <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Current Approved Budget: <strong>{fmtMoney(showRevModal?.budget_amount)}</strong>
          </div>
          <div>
            <label>Revision Amount (+ / -) *</label>
            <input
              type="number"
              className="form-input"
              required
              value={revForm.revision_amount}
              onChange={(e) => setRevForm({ ...revForm, revision_amount: Number(e.target.value) })}
            />
          </div>
          <div>
            <label>Reason / Justification *</label>
            <textarea
              className="form-input"
              rows={3}
              required
              value={revForm.reason}
              onChange={(e) => setRevForm({ ...revForm, reason: e.target.value })}
              placeholder="Explain scope change or cost revision..."
            />
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.85rem' }}>
            <input
              type="checkbox"
              checked={revForm.auto_approve}
              onChange={(e) => setRevForm({ ...revForm, auto_approve: e.target.checked })}
            />
            Approve immediately (authorized manager)
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowRevModal(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Submit Revision</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ============================================================================
// 3. VENDOR QUOTATIONS TAB (DISCIPLINE-WISE, MULTI-VENDOR)
// ============================================================================
export const VendorQuotationsTab: React.FC<TabProps> = ({ projectId }) => {
  const { hasPermission } = useAuth();
  const [quotes, setQuotes] = useState<any[]>([]);
  const [disciplines, setDisciplines] = useState<any[]>([]);
  const [vendors, setVendors] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    project_wbs_id: '', vendor_id: '', quotation_scope: 'single_discipline',
    quotation_date: new Date().toISOString().slice(0, 10), valid_until: '',
    work_description: '', estimated_hours: 0, quantity: 1, unit: 'Job',
    rate: 0, labour_cost: 0, other_charges: 0, discount_type: 'none', discount_value: 0,
    tax_percentage: 0, payment_terms: '', terms_conditions: ''
  });

  const load = useCallback(async () => {
    try {
      const [qRes, dRes, vRes] = await Promise.all([
        api.get(`/project-first/vendor-quotations?project_id=${projectId}`),
        api.get(`/project-first/projects/${projectId}/disciplines`),
        api.get('/vendors?status=active'),
      ]);
      setQuotes(qRes.data?.data || []);
      setDisciplines(dRes.data?.data || []);
      setVendors(vRes.data?.data || []);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to load vendor quotations', 'error');
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.post('/project-first/vendor-quotations', {
        ...form,
        project_id: projectId,
        project_wbs_id: form.project_wbs_id ? Number(form.project_wbs_id) : null,
        vendor_id: Number(form.vendor_id),
      });
      showToast('Vendor quotation created', 'success');
      setShowModal(false);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to create vendor quotation', 'error');
    }
  };

  const handleStatus = async (id: number, status: 'approved' | 'rejected' | 'pending_approval') => {
    try {
      await api.patch(`/project-first/vendor-quotations/${id}/status`, { status });
      showToast(`Quotation ${status}`, 'success');
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Status update failed', 'error');
    }
  };

  const openPdf = async (id: number) => {
    downloadWithAuth(`/project-first/vendor-quotations/${id}/pdf`, { filename: `Vendor-Quotation-${id}.pdf` });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0 }}>Discipline-Wise Vendor Quotations</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Compulsory for vendor-managed work. Isolated from customer quotations and internal labour/material consumption.
          </p>
        </div>
        {hasPermission('vendor_quotations', 'create') && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}>
            <Plus size={16} /> New Vendor Quotation
          </button>
        )}
      </div>

      <div style={{ ...cardStyle, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.88rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: '0.6rem' }}>Quotation #</th>
              <th style={{ padding: '0.6rem' }}>Discipline</th>
              <th style={{ padding: '0.6rem' }}>Vendor</th>
              <th style={{ padding: '0.6rem' }}>Date</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Grand Total</th>
              <th style={{ padding: '0.6rem' }}>Status</th>
              <th style={{ padding: '0.6rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {quotes.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>No vendor quotations yet.</td></tr>
            ) : quotes.map((q) => (
              <tr key={q.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.6rem', fontWeight: 600 }}>{q.quotation_number} <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>R{q.revision_number}</span></td>
                <td style={{ padding: '0.6rem' }}>{q.discipline_name || 'Multi-Discipline'}</td>
                <td style={{ padding: '0.6rem' }}>{q.vendor_name}</td>
                <td style={{ padding: '0.6rem' }}>{String(q.quotation_date).slice(0, 10)}</td>
                <td style={{ padding: '0.6rem', textAlign: 'right', fontWeight: 700 }}>{fmtMoney(q.grand_total, q.currency_symbol || '')}</td>
                <td style={{ padding: '0.6rem' }}><span style={badgeStyle(q.status)}>{q.status}</span></td>
                <td style={{ padding: '0.6rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                  <button className="btn btn-secondary" onClick={() => openPdf(q.id)} title="PDF"><Download size={14} /></button>
                  {q.status !== 'approved' && hasPermission('vendor_quotations', 'approve') && (
                    <>
                      <button className="btn btn-primary" onClick={() => handleStatus(q.id, 'approved')} title="Approve"><CheckCircle size={14} /></button>
                      <button className="btn btn-secondary" onClick={() => handleStatus(q.id, 'rejected')} title="Reject"><XCircle size={14} /></button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create Vendor Quotation">
        <form onSubmit={handleCreate} style={{ display: 'grid', gap: '0.8rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label>Discipline</label>
              <select className="form-input" value={form.project_wbs_id} onChange={(e) => setForm({ ...form, project_wbs_id: e.target.value })}>
                <option value="">-- Multi-Discipline / General --</option>
                {disciplines.map((d) => <option key={d.id} value={d.id}>{d.effective_name}</option>)}
              </select>
            </div>
            <div>
              <label>Vendor *</label>
              <select className="form-input" required value={form.vendor_id} onChange={(e) => setForm({ ...form, vendor_id: e.target.value })}>
                <option value="">-- Select Vendor --</option>
                {vendors.map((v) => <option key={v.vendor_id} value={v.vendor_id}>{v.vendor_name}</option>)}
              </select>
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div><label>Quotation Date *</label><input type="date" required className="form-input" value={form.quotation_date} onChange={(e) => setForm({ ...form, quotation_date: e.target.value })} /></div>
            <div><label>Valid Until</label><input type="date" className="form-input" value={form.valid_until} onChange={(e) => setForm({ ...form, valid_until: e.target.value })} /></div>
          </div>
          <div><label>Work Description / Scope</label><textarea className="form-input" rows={2} value={form.work_description} onChange={(e) => setForm({ ...form, work_description: e.target.value })} /></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
            <div><label>Qty</label><input type="number" step="0.01" className="form-input" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })} /></div>
            <div><label>Unit</label><input className="form-input" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} /></div>
            <div><label>Rate</label><input type="number" step="0.01" className="form-input" value={form.rate} onChange={(e) => setForm({ ...form, rate: Number(e.target.value) })} /></div>
            <div><label>Tax %</label><input type="number" step="0.01" className="form-input" value={form.tax_percentage} onChange={(e) => setForm({ ...form, tax_percentage: Number(e.target.value) })} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div><label>Other Charges</label><input type="number" step="0.01" className="form-input" value={form.other_charges} onChange={(e) => setForm({ ...form, other_charges: Number(e.target.value) })} /></div>
            <div><label>Est. Hours</label><input type="number" step="0.5" className="form-input" value={form.estimated_hours} onChange={(e) => setForm({ ...form, estimated_hours: Number(e.target.value) })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Create Quotation</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ============================================================================
// 4. PLANNING & VENDOR PAYMENT SLABS
// ============================================================================
export const DisciplinePlanningTab: React.FC<TabProps> = ({ projectId }) => {
  const { hasPermission } = useAuth();
  const [plans, setPlans] = useState<any[]>([]);
  const [disciplines, setDisciplines] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    project_wbs_id: '', ownership_type: 'vendor', vendor_quotation_id: '', plan_name: '',
    planned_start_date: '', planned_end_date: '', estimated_hours: 0, planned_cost: 0, work_scope: ''
  });
  const [slabs, setSlabs] = useState([
    { slab_name: 'Advance', slab_type: 'percentage', percentage: 20, milestone_name: 'Mobilization' },
    { slab_name: 'First Milestone', slab_type: 'percentage', percentage: 40, milestone_name: '50% Completion' },
    { slab_name: 'Final Completion', slab_type: 'percentage', percentage: 40, milestone_name: 'Handover' },
  ]);

  const load = useCallback(async () => {
    try {
      const [pRes, dRes, qRes] = await Promise.all([
        api.get(`/project-first/projects/${projectId}/plans`),
        api.get(`/project-first/projects/${projectId}/disciplines`),
        api.get(`/project-first/vendor-quotations?project_id=${projectId}&status=approved`),
      ]);
      setPlans(pRes.data?.data || []);
      setDisciplines(dRes.data?.data || []);
      setQuotes(qRes.data?.data || []);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to load plans', 'error');
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const selectedQuote = quotes.find((q) => String(q.id) === String(form.vendor_quotation_id));
      await api.post('/project-first/plans', {
        ...form,
        project_id: projectId,
        project_wbs_id: Number(form.project_wbs_id),
        vendor_id: form.ownership_type === 'vendor' ? selectedQuote?.vendor_id : null,
        vendor_quotation_id: form.ownership_type === 'vendor' ? Number(form.vendor_quotation_id) : null,
        slabs: form.ownership_type === 'vendor' ? slabs : undefined,
      });
      showToast('Discipline plan created', 'success');
      setShowModal(false);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to create plan', 'error');
    }
  };

  const handleMilestone = async (slabId: number, action: 'achieve' | 'approve') => {
    try {
      await api.post(`/project-first/vendor-slabs/${slabId}/${action}`);
      showToast(action === 'achieve' ? 'Milestone achieved' : 'Slab approved for payment', 'success');
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Action failed', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0 }}>Discipline Planning & Vendor Payment Slabs</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Vendor-wise plans require approved vendor quotations; self-managed plans track internal execution.
          </p>
        </div>
        {hasPermission('vendor_planning', 'create') && (
          <button className="btn btn-primary" onClick={() => setShowModal(true)}><Plus size={16} /> New Plan</button>
        )}
      </div>

      {plans.length === 0 ? (
        <div style={{ ...cardStyle, textAlign: 'center', color: 'var(--text-secondary)', padding: '2rem' }}>No discipline plans yet.</div>
      ) : plans.map((pl) => (
        <div key={pl.id} style={cardStyle}>
          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div>
              <strong>{pl.plan_name}</strong> • {pl.discipline_name}
              <span style={{ marginLeft: '0.5rem', ...badgeStyle(pl.ownership_type) }}>{pl.ownership_type}</span>
              {pl.vendor_name && <span style={{ marginLeft: '0.5rem', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>Vendor: <strong>{pl.vendor_name}</strong> ({pl.quotation_number})</span>}
            </div>
            <div style={{ fontWeight: 700 }}>Planned Cost: {fmtMoney(pl.planned_cost)}</div>
          </div>

          {Array.isArray(pl.slabs) && pl.slabs.length > 0 && (
            <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '0.75rem', fontSize: '0.85rem' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                  <th style={{ padding: '0.45rem' }}>Slab</th>
                  <th style={{ padding: '0.45rem' }}>Milestone</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>% / Fixed</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Amount</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Paid</th>
                  <th style={{ padding: '0.45rem' }}>Status</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pl.slabs.map((s: any) => (
                  <tr key={s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.45rem', fontWeight: 600 }}>{s.slab_name}</td>
                    <td style={{ padding: '0.45rem' }}>{s.milestone_name}</td>
                    <td style={{ padding: '0.45rem', textAlign: 'right' }}>{s.slab_type === 'percentage' ? `${s.percentage}%` : 'Fixed'}</td>
                    <td style={{ padding: '0.45rem', textAlign: 'right' }}>{fmtMoney(s.calculated_amount)}</td>
                    <td style={{ padding: '0.45rem', textAlign: 'right' }}>{fmtMoney(s.paid_amount)}</td>
                    <td style={{ padding: '0.45rem' }}><span style={badgeStyle(s.status)}>{s.status}</span></td>
                    <td style={{ padding: '0.45rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                      {!s.is_milestone_achieved && (
                        <button className="btn btn-secondary" onClick={() => handleMilestone(s.id, 'achieve')} title="Mark Milestone Achieved"><Award size={13} /> Achieve</button>
                      )}
                      {s.is_milestone_achieved && !s.approved_for_payment && (
                        <button className="btn btn-primary" onClick={() => handleMilestone(s.id, 'approve')} title="Approve for Payment"><ShieldCheck size={13} /> Approve</button>
                      )}
                      {s.is_milestone_achieved && s.approved_for_payment && s.status !== 'invoiced' && s.status !== 'paid' && (
                        <button
                          className="btn btn-primary"
                          onClick={async () => {
                            try {
                              await api.post('/project-first/vendor-invoices', {
                                project_id: projectId,
                                vendor_id: pl.vendor_id,
                                vendor_quotation_id: pl.vendor_quotation_id,
                                vendor_slab_id: s.id,
                                discipline_plan_id: pl.id,
                                wbs_id: pl.project_wbs_id,
                                invoice_number: `VI-${projectId}-${s.id}-${Date.now().toString().slice(-4)}`,
                                invoice_date: new Date().toISOString().split('T')[0],
                                subtotal_amount: Number(s.calculated_amount || 0),
                                tax_percentage: 0,
                              });
                              showToast(`Vendor invoice generated for ${s.slab_name}`, 'success');
                              load();
                            } catch (err: any) {
                              showToast(err.response?.data?.message || 'Failed to generate invoice', 'error');
                            }
                          }}
                          title="Generate Vendor Invoice for this approved slab"
                        >
                          <Receipt size={13} /> Generate Invoice
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ))}

      <Modal isOpen={showModal} onClose={() => setShowModal(false)} title="Create Discipline Plan">
        <form onSubmit={handleCreate} style={{ display: 'grid', gap: '0.8rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label>Discipline *</label>
              <select className="form-input" required value={form.project_wbs_id} onChange={(e) => setForm({ ...form, project_wbs_id: e.target.value })}>
                <option value="">-- Select Discipline --</option>
                {disciplines.map((d) => <option key={d.id} value={d.id}>{d.effective_name}</option>)}
              </select>
            </div>
            <div>
              <label>Ownership Type</label>
              <select className="form-input" value={form.ownership_type} onChange={(e) => setForm({ ...form, ownership_type: e.target.value })}>
                <option value="vendor">Vendor-Managed</option>
                <option value="self">Self-Managed</option>
              </select>
            </div>
          </div>
          {form.ownership_type === 'vendor' && (
            <div>
              <label>Approved Vendor Quotation *</label>
              <select className="form-input" required value={form.vendor_quotation_id} onChange={(e) => {
                const q = quotes.find((x) => String(x.id) === e.target.value);
                setForm({ ...form, vendor_quotation_id: e.target.value, planned_cost: q ? Number(q.grand_total) : form.planned_cost });
              }}>
                <option value="">-- Select Approved Quotation --</option>
                {quotes.map((q) => <option key={q.id} value={q.id}>{q.quotation_number} - {q.vendor_name} ({fmtMoney(q.grand_total)})</option>)}
              </select>
            </div>
          )}
          <div><label>Plan Name *</label><input className="form-input" required value={form.plan_name} onChange={(e) => setForm({ ...form, plan_name: e.target.value })} placeholder="e.g., Electrical Phase 1 Plan" /></div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div><label>Start Date</label><input type="date" className="form-input" value={form.planned_start_date} onChange={(e) => setForm({ ...form, planned_start_date: e.target.value })} /></div>
            <div><label>End Date</label><input type="date" className="form-input" value={form.planned_end_date} onChange={(e) => setForm({ ...form, planned_end_date: e.target.value })} /></div>
            <div><label>Planned Cost</label><input type="number" className="form-input" value={form.planned_cost} onChange={(e) => setForm({ ...form, planned_cost: Number(e.target.value) })} /></div>
          </div>
          {form.ownership_type === 'vendor' && (
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem' }}>
              <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: '0.4rem' }}>Vendor Payment Slabs (Total: {slabs.reduce((s, x) => s + Number(x.percentage || 0), 0)}%)</div>
              {slabs.map((s, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.2fr 1.2fr 0.7fr', gap: '0.5rem', marginBottom: '0.4rem' }}>
                  <input className="form-input" value={s.slab_name} onChange={(e) => { const n = [...slabs]; n[idx].slab_name = e.target.value; setSlabs(n); }} />
                  <input className="form-input" value={s.milestone_name} onChange={(e) => { const n = [...slabs]; n[idx].milestone_name = e.target.value; setSlabs(n); }} />
                  <input type="number" className="form-input" value={s.percentage} onChange={(e) => { const n = [...slabs]; n[idx].percentage = Number(e.target.value); setSlabs(n); }} />
                </div>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Plan</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ============================================================================
// 5. 3-LEVEL PROGRESS & TIMELINE TAB
// ============================================================================
export const ProjectProgressTab: React.FC<TabProps> = ({ projectId }) => {
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    api.get(`/project-first/projects/${projectId}/progress`).then((r: any) => setData(r.data?.data)).catch(() => { });
  }, [projectId]);

  if (!data) return <div style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Loading progress analytics...</div>;
  const ps = data.project_summary || {};

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
        <div style={cardStyle}><div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Planned Progress</div><div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{ps.planned_progress}%</div></div>
        <div style={cardStyle}><div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Actual Progress</div><div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#059669' }}>{ps.actual_progress}%</div></div>
        <div style={cardStyle}><div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Completed / Total</div><div style={{ fontSize: '1.4rem', fontWeight: 700 }}>{ps.completed_tasks} / {ps.total_tasks}</div></div>
        <div style={cardStyle}><div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Delayed Tasks</div><div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#dc2626' }}>{ps.delayed_tasks}</div></div>
        <div style={cardStyle}><div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>Hours (Actual / Plan)</div><div style={{ fontSize: '1.2rem', fontWeight: 700 }}>{ps.actual_hours} / {ps.planned_hours}h</div></div>
      </div>

      <div style={cardStyle}>
        <h4 style={{ marginTop: 0 }}>Discipline-Wise Progress</h4>
        <div style={{ display: 'grid', gap: '0.6rem' }}>
          {(data.discipline_progress || []).map((d: any) => (
            <div key={d.id} style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr 2fr', gap: '0.75rem', alignItems: 'center', fontSize: '0.88rem' }}>
              <div><strong>{d.discipline_name}</strong> <span style={badgeStyle(d.work_ownership)}>{d.work_ownership}</span></div>
              <div>Tasks: {d.completed_tasks}/{d.task_count}</div>
              <div>Hours: {d.actual_hours}/{d.planned_hours}h</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <div style={{ flex: 1, height: '8px', background: '#e2e8f0', borderRadius: '999px', overflow: 'hidden' }}>
                  <div style={{ width: `${Math.min(100, d.actual_progress)}%`, height: '100%', background: '#4f46e5' }} />
                </div>
                <strong>{d.actual_progress}%</strong>
              </div>
            </div>
          ))}
        </div>
      </div>

      {(data.vendor_progress || []).length > 0 && (
        <div style={cardStyle}>
          <h4 style={{ marginTop: 0 }}>Vendor-Wise Progress</h4>
          <div style={{ display: 'grid', gap: '0.5rem' }}>
            {data.vendor_progress.map((v: any) => (
              <div key={v.vendor_id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.88rem' }}>
                <span><strong>{v.vendor_name}</strong> ({v.completed_tasks}/{v.task_count} tasks)</span>
                <strong>{v.actual_progress}%</strong>
              </div>
            ))}
          </div>
        </div>
      )}

      {(data.tasks || []).length > 0 && (
        <div style={cardStyle}>
          <h4 style={{ marginTop: 0 }}>Task-Level Progress Breakdown</h4>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
              <thead>
                <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                  <th style={{ padding: '0.45rem' }}>Task</th>
                  <th style={{ padding: '0.45rem' }}>Discipline</th>
                  <th style={{ padding: '0.45rem' }}>Ownership</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Hours (Act/Plan)</th>
                  <th style={{ padding: '0.45rem', textAlign: 'right' }}>Progress</th>
                  <th style={{ padding: '0.45rem' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {data.tasks.map((t: any) => (
                  <tr key={t.task_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.45rem', fontWeight: 600 }}>{t.task_code} - {t.task_name}</td>
                    <td style={{ padding: '0.45rem' }}>{t.discipline_name || '-'}</td>
                    <td style={{ padding: '0.45rem' }}>{t.vendor_name || (t.ownership_type === 'self' ? 'Own Work' : '-')}</td>
                    <td style={{ padding: '0.45rem', textAlign: 'right' }}>{Number(t.actual_hours || 0)} / {Number(t.estimated_hours || 0)}h</td>
                    <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 700 }}>{Number(t.progress_percentage || 0)}%</td>
                    <td style={{ padding: '0.45rem' }}><span style={badgeStyle(t.status)}>{t.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// 6. VENDOR INVOICES & VENDOR PAYMENTS TAB
// ============================================================================
export const VendorBillingTab: React.FC<TabProps & { mode?: 'invoices' | 'payments' }> = ({ projectId }) => {
  const { hasPermission } = useAuth();
  const [invoices, setInvoices] = useState<any[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [quotes, setQuotes] = useState<any[]>([]);
  const [showInvModal, setShowInvModal] = useState(false);
  const [payModalInv, setPayModalInv] = useState<any>(null);
  const [invForm, setInvForm] = useState({
    vendor_quotation_id: '', invoice_number: '', invoice_date: new Date().toISOString().slice(0, 10),
    due_date: '', subtotal_amount: 0, discount_amount: 0, tax_percentage: 0,
    advance_adjusted: 0, retention_amount: 0, adjustment_amount: 0, notes: ''
  });
  const [payForm, setPayForm] = useState({
    amount: 0, payment_date: new Date().toISOString().slice(0, 10), payment_mode: 'Bank Transfer', reference_number: '', remarks: ''
  });

  const load = useCallback(async () => {
    try {
      const [iRes, pRes, qRes] = await Promise.all([
        api.get(`/project-first/vendor-invoices?project_id=${projectId}`),
        api.get(`/project-first/projects/${projectId}/vendor-payments`),
        api.get(`/project-first/vendor-quotations?project_id=${projectId}&status=approved`),
      ]);
      setInvoices(iRes.data?.data || []);
      setPayments(pRes.data?.data || []);
      setQuotes(qRes.data?.data || []);
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to load vendor billing', 'error');
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const q = quotes.find((x) => String(x.id) === String(invForm.vendor_quotation_id));
      await api.post('/project-first/vendor-invoices', {
        ...invForm,
        project_id: projectId,
        vendor_id: q?.vendor_id,
        wbs_id: q?.project_wbs_id || null,
        vendor_quotation_id: Number(invForm.vendor_quotation_id),
      });
      showToast('Vendor invoice created', 'success');
      setShowInvModal(false);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Failed to create vendor invoice', 'error');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalInv) return;
    try {
      await api.post(`/project-first/vendor-invoices/${payModalInv.vendor_invoice_id}/payments`, payForm);
      showToast('Vendor payment voucher recorded', 'success');
      setPayModalInv(null);
      load();
    } catch (err: any) {
      showToast(err.response?.data?.message || 'Payment failed', 'error');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <h3 style={{ margin: 0 }}>Vendor Invoices & Payment Vouchers</h3>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            Track vendor bills against approved quotations/milestones, verify & approve, and issue payment vouchers.
          </p>
        </div>
        {hasPermission('vendor_invoices', 'create') && (
          <button className="btn btn-primary" onClick={() => setShowInvModal(true)}><Plus size={16} /> Record Vendor Invoice</button>
        )}
      </div>

      {/* Vendor Invoices Table */}
      <div style={{ ...cardStyle, overflowX: 'auto' }}>
        <h4 style={{ marginTop: 0 }}>Vendor Invoices</h4>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: '0.5rem' }}>Invoice #</th>
              <th style={{ padding: '0.5rem' }}>Vendor</th>
              <th style={{ padding: '0.5rem' }}>Quotation</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Payable</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Paid</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Balance</th>
              <th style={{ padding: '0.5rem' }}>Status</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.length === 0 ? (
              <tr><td colSpan={8} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>No vendor invoices recorded.</td></tr>
            ) : invoices.map((inv) => (
              <tr key={inv.vendor_invoice_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.5rem', fontWeight: 600 }}>{inv.invoice_number}</td>
                <td style={{ padding: '0.5rem' }}>{inv.resolved_vendor_name || inv.vendor_name}</td>
                <td style={{ padding: '0.5rem' }}>{inv.quotation_number || '-'}</td>
                <td style={{ padding: '0.5rem', textAlign: 'right' }}>{fmtMoney(inv.payable_amount)}</td>
                <td style={{ padding: '0.5rem', textAlign: 'right', color: '#059669' }}>{fmtMoney(inv.paid_amount)}</td>
                <td style={{ padding: '0.5rem', textAlign: 'right', color: '#dc2626', fontWeight: 600 }}>{fmtMoney(inv.balance_amount)}</td>
                <td style={{ padding: '0.5rem' }}><span style={badgeStyle(inv.payment_status)}>{inv.payment_status}</span></td>
                <td style={{ padding: '0.5rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                  <button className="btn btn-secondary" onClick={() => downloadWithAuth(`/project-first/vendor-invoices/${inv.vendor_invoice_id}/pdf`, { filename: `Vendor-Invoice-${inv.vendor_invoice_id}.pdf` })} title="PDF"><Download size={13} /></button>
                  {inv.payment_status !== 'paid' && hasPermission('vendor_payments', 'create') && (
                    <button className="btn btn-primary" onClick={() => { setPayModalInv(inv); setPayForm({ ...payForm, amount: Number(inv.balance_amount || 0) }); }}>Pay</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Vendor Payments / Vouchers Table */}
      <div style={{ ...cardStyle, overflowX: 'auto' }}>
        <h4 style={{ marginTop: 0 }}>Vendor Payment Vouchers</h4>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
              <th style={{ padding: '0.5rem' }}>Voucher #</th>
              <th style={{ padding: '0.5rem' }}>Vendor</th>
              <th style={{ padding: '0.5rem' }}>Invoice #</th>
              <th style={{ padding: '0.5rem' }}>Date</th>
              <th style={{ padding: '0.5rem' }}>Mode</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Paid Amount</th>
              <th style={{ padding: '0.5rem', textAlign: 'right' }}>Voucher PDF</th>
            </tr>
          </thead>
          <tbody>
            {payments.length === 0 ? (
              <tr><td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>No vendor payments recorded.</td></tr>
            ) : payments.map((vp) => (
              <tr key={vp.payment_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                <td style={{ padding: '0.5rem', fontWeight: 600 }}>{vp.receipt_number}</td>
                <td style={{ padding: '0.5rem' }}>{vp.vendor_name}</td>
                <td style={{ padding: '0.5rem' }}>{vp.invoice_number}</td>
                <td style={{ padding: '0.5rem' }}>{String(vp.payment_date).slice(0, 10)}</td>
                <td style={{ padding: '0.5rem' }}>{vp.payment_mode}</td>
                <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 700, color: '#059669' }}>{fmtMoney(vp.amount)}</td>
                <td style={{ padding: '0.5rem', textAlign: 'right' }}>
                  <button className="btn btn-secondary" onClick={() => downloadWithAuth(`/project-first/vendor-payments/${vp.payment_id}/pdf`, { filename: `Vendor-Receipt-${vp.payment_id}.pdf` })}>
                    <Download size={13} /> PDF
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create Vendor Invoice Modal */}
      <Modal isOpen={showInvModal} onClose={() => setShowInvModal(false)} title="Record Vendor Invoice">
        <form onSubmit={handleCreateInvoice} style={{ display: 'grid', gap: '0.8rem' }}>
          <div>
            <label>Approved Vendor Quotation *</label>
            <select className="form-input" required value={invForm.vendor_quotation_id} onChange={(e) => {
              const q = quotes.find((x) => String(x.id) === e.target.value);
              setInvForm({ ...invForm, vendor_quotation_id: e.target.value, subtotal_amount: q ? Number(q.subtotal_amount) : 0, tax_percentage: q ? Number(q.tax_percentage) : 0 });
            }}>
              <option value="">-- Select Approved Quotation --</option>
              {quotes.map((q) => <option key={q.id} value={q.id}>{q.quotation_number} - {q.vendor_name} ({fmtMoney(q.grand_total)})</option>)}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.75rem' }}>
            <div><label>Vendor Invoice # *</label><input className="form-input" required value={invForm.invoice_number} onChange={(e) => setInvForm({ ...invForm, invoice_number: e.target.value })} /></div>
            <div><label>Invoice Date *</label><input type="date" className="form-input" required value={invForm.invoice_date} onChange={(e) => setInvForm({ ...invForm, invoice_date: e.target.value })} /></div>
            <div><label>Due Date</label><input type="date" className="form-input" value={invForm.due_date} onChange={(e) => setInvForm({ ...invForm, due_date: e.target.value })} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '0.75rem' }}>
            <div><label>Subtotal *</label><input type="number" step="0.01" className="form-input" required value={invForm.subtotal_amount} onChange={(e) => setInvForm({ ...invForm, subtotal_amount: Number(e.target.value) })} /></div>
            <div><label>Tax %</label><input type="number" step="0.01" className="form-input" value={invForm.tax_percentage} onChange={(e) => setInvForm({ ...invForm, tax_percentage: Number(e.target.value) })} /></div>
            <div><label>Advance Adj.</label><input type="number" step="0.01" className="form-input" value={invForm.advance_adjusted} onChange={(e) => setInvForm({ ...invForm, advance_adjusted: Number(e.target.value) })} /></div>
            <div><label>Retention</label><input type="number" step="0.01" className="form-input" value={invForm.retention_amount} onChange={(e) => setInvForm({ ...invForm, retention_amount: Number(e.target.value) })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setShowInvModal(false)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Save Invoice</button>
          </div>
        </form>
      </Modal>

      {/* Record Payment Modal */}
      <Modal isOpen={!!payModalInv} onClose={() => setPayModalInv(null)} title={`Record Payment: ${payModalInv?.invoice_number || ''}`}>
        <form onSubmit={handleRecordPayment} style={{ display: 'grid', gap: '0.8rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div><label>Amount *</label><input type="number" step="0.01" required className="form-input" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: Number(e.target.value) })} /></div>
            <div><label>Payment Date *</label><input type="date" required className="form-input" value={payForm.payment_date} onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label>Payment Mode</label>
              <select className="form-input" value={payForm.payment_mode} onChange={(e) => setPayForm({ ...payForm, payment_mode: e.target.value })}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
                <option value="UPI / Online">UPI / Online</option>
              </select>
            </div>
            <div><label>Reference #</label><input className="form-input" value={payForm.reference_number} onChange={(e) => setPayForm({ ...payForm, reference_number: e.target.value })} /></div>
          </div>
          <div><label>Remarks</label><input className="form-input" value={payForm.remarks} onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })} /></div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setPayModalInv(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary">Record Payment Voucher</button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

// ============================================================================
// 7. PROJECT ACTIVITY LOGS TAB
// ============================================================================
export const ProjectActivityLogsTab: React.FC<TabProps> = ({ projectId }) => {
  const [logs, setLogs] = useState<any[]>([]);

  useEffect(() => {
    api.get(`/project-first/projects/${projectId}/activity-logs`).then((r: any) => setLogs(r.data?.data || [])).catch(() => { });
  }, [projectId]);

  return (
    <div style={cardStyle}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
        <History size={18} color="#4f46e5" />
        <h3 style={{ margin: 0 }}>Task & Project Activity Logs</h3>
      </div>
      {logs.length === 0 ? (
        <div style={{ color: 'var(--text-secondary)', padding: '1.5rem', textAlign: 'center' }}>No activity logs recorded yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
          {logs.map((l) => (
            <div key={l.id} style={{ padding: '0.65rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '0.86rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span><strong>{l.task_name || `Task #${l.task_id}`}</strong> • <span style={badgeStyle(l.action_type)}>{l.action_type}</span></span>
                <span style={{ color: 'var(--text-secondary)', fontSize: '0.78rem' }}>{new Date(l.created_at).toLocaleString()}</span>
              </div>
              <div style={{ marginTop: '0.3rem', color: 'var(--text-secondary)' }}>
                {l.description || 'Updated'} — by <strong>{l.user_name || 'System'}</strong>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
