import React, { useEffect, useState } from 'react';
import {
  FileText, Layers, DollarSign, TrendingUp, Briefcase, HardHat, Package,
  ArrowRight, CheckCircle2, AlertCircle, RefreshCw, ExternalLink
} from 'lucide-react';
import { apiRequest } from '../../../services/api';

interface ProjectOverviewTabProps {
  projectId: number;
  projectName?: string;
  currencySymbol?: string;
  customerManagementType?: string;
  onSelectTab: (tabId: string) => void;
  onOpenQuotationWorkspace?: (quotationId: number) => void;
}

type WorkFilter = 'all' | 'discipline' | 'labour' | 'materials';

const fmt = (val: any, cur = 'AED') => {
  const n = Number(val || 0);
  return `${cur} ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};

export const ProjectOverviewTab: React.FC<ProjectOverviewTabProps> = ({
  projectId,
  projectName,
  currencySymbol = 'AED',
  customerManagementType,
  onSelectTab,
  onOpenQuotationWorkspace,
}) => {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [workFilter, setWorkFilter] = useState<WorkFilter>('all');

  const fetchOverview = async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/overview-summary`);
      if (res.success && res.data) {
        setData(res.data);
      } else {
        setError(res.message || 'Failed to load project overview summary.');
      }
    } catch (err: any) {
      setError(err?.message || 'Failed to load project overview summary.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [projectId]);

  if (loading) {
    return (
      <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
        Loading consolidated project overview...
      </div>
    );
  }

  if (error || !data) {
    return (
      <div style={{ padding: '1.5rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', color: '#ef4444', marginBottom: '0.75rem' }}>
          <AlertCircle size={18} />
          <strong>{error || 'Overview data unavailable'}</strong>
        </div>
        <button
          type="button"
          onClick={fetchOverview}
          style={{ padding: '0.45rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', cursor: 'pointer', fontWeight: 600 }}
        >
          Retry
        </button>
      </div>
    );
  }

  const f = data.financials || {};
  const metrics = data.metrics || {};
  const quotations: any[] = data.approved_quotations || [];
  const pendingQuotations: any[] = data.pending_quotations || [];
  const disciplines: any[] = data.disciplines || [];
  const labours: any[] = data.labours || [];
  const materials: any[] = data.materials || [];
  const profitPositive = Number(f.gross_profit_loss || 0) >= 0;

  const kpiCards = [
    { label: 'Quotations', value: `${f.total_quotations || 0}`, sub: `${f.original_quotations || 0} Original • ${f.extra_quotations || 0} Extra`, accent: '#4f46e5', icon: FileText },
    { label: 'Grand Contract Value', value: fmt(f.grand_total_value, currencySymbol), sub: `Orig: ${fmt(f.original_contract_value, currencySymbol)} | Extra: ${fmt(f.approved_extra_value, currencySymbol)}`, accent: '#0ea5e9', icon: Layers },
    { label: 'Certified Progress', value: `${Number(metrics.certified_percent || 0).toFixed(1)}%`, sub: `Completed Value: ${fmt(f.completed_work_value, currencySymbol)}`, accent: '#10b981', icon: CheckCircle2 },
    { label: 'Invoiced / Received', value: fmt(f.total_invoiced, currencySymbol), sub: `Received: ${fmt(f.total_received, currencySymbol)} • Due: ${fmt(f.total_outstanding, currencySymbol)}`, accent: '#8b5cf6', icon: DollarSign },
    { label: 'Actual Work Cost', value: fmt(f.total_actual_cost, currencySymbol), sub: `Emp + Labour + Contractor + Mat`, accent: '#f59e0b', icon: Briefcase },
    { label: 'Gross Profit / Loss', value: fmt(f.gross_profit_loss, currencySymbol), sub: profitPositive ? 'Projected Margin Positive' : 'Cost Exceeds Billed/Contract', accent: profitPositive ? '#16a34a' : '#dc2626', icon: TrendingUp },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Header Strip */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            Project Overview {projectName ? `— ${projectName}` : ''}
          </h2>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
            Consolidated contract value, quotation-wise work execution, internal cost, and customer billing readiness
            {customerManagementType === 'multiple_customers' ? ' • Multi-Customer Project' : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchOverview}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
          >
            <RefreshCw size={14} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('slabs')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.85rem', borderRadius: '8px', border: '1px solid var(--border-color)', background: 'var(--bg-card)', color: 'var(--text-primary)', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
          >
            Payment Slabs <ArrowRight size={14} />
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('billing-pipeline')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', padding: '0.45rem 0.9rem', borderRadius: '8px', border: 'none', background: '#4f46e5', color: '#fff', fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}
          >
            Demand &amp; Invoicing <ArrowRight size={14} />
          </button>
        </div>
      </div>

      {/* A. Project Summary Dashboard Cards */}
      {pendingQuotations.length > 0 && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', padding: '0.7rem 1rem', borderRadius: '10px', background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.35)', fontSize: '0.8rem', color: 'var(--text-primary)' }}>
          <AlertCircle size={16} color="#d97706" style={{ flexShrink: 0 }} />
          <div>
            <strong>Pending Approval (Excluded from Project Totals &amp; Execution):</strong>{' '}
            {pendingQuotations.map((q: any) => `${q.quotation_code} (${q.approval_block_reason || 'Pending quotation/planning approval'})`).join(' • ')}
          </div>
        </div>
      )}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '0.9rem' }}>
        {kpiCards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-color)',
                borderTop: `3px solid ${c.accent}`,
                borderRadius: '10px',
                padding: '0.95rem 1rem',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.4rem' }}>
                <span style={{ fontSize: '0.74rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em', color: 'var(--text-muted)' }}>{c.label}</span>
                <Icon size={16} color={c.accent} />
              </div>
              <div style={{ fontSize: '1.2rem', fontWeight: 700, color: 'var(--text-primary)' }}>{c.value}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>{c.sub}</div>
            </div>
          );
        })}
      </div>

      {/* B. All Project Quotations Table (Click-through to Quotation-Wise Workspace) */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>All Project Quotations</h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Select any quotation to open its isolated Quotation-Wise Execution Workspace (PDF, Disciplines/Labour/Materials, Tasks, Gantt, Costing)</span>
          </div>
          <button
            type="button"
            onClick={() => onSelectTab('quotations')}
            style={{ padding: '0.4rem 0.8rem', borderRadius: '7px', border: '1px solid #4f46e5', background: 'rgba(79,70,229,0.08)', color: '#4f46e5', fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer' }}
          >
            Open Quotations Workspace
          </button>
        </div>

        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
            <thead>
              <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '0.65rem 1rem' }}>Quotation #</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Type</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Customer</th>
                <th style={{ padding: '0.65rem 0.75rem' }}>Status</th>
                <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Total Value</th>
                <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Invoiced</th>
                <th style={{ padding: '0.65rem 0.75rem', textAlign: 'right' }}>Received</th>
                <th style={{ padding: '0.65rem 1rem', textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {quotations.length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                    No quotations linked to this project yet.
                  </td>
                </tr>
              ) : (
                quotations.map((q) => (
                  <tr
                    key={q.quotation_id}
                    onClick={() => onOpenQuotationWorkspace ? onOpenQuotationWorkspace(q.quotation_id) : onSelectTab('quotations')}
                    style={{ borderTop: '1px solid var(--border-color)', cursor: 'pointer' }}
                  >
                    <td style={{ padding: '0.7rem 1rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {q.quotation_code}
                      {q.is_extra ? (
                        <span style={{ marginLeft: '0.45rem', padding: '0.12rem 0.45rem', borderRadius: '999px', fontSize: '0.68rem', background: 'rgba(245,158,11,0.14)', color: '#d97706', fontWeight: 700 }}>
                          EXTRA
                        </span>
                      ) : null}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', color: 'var(--text-muted)', textTransform: 'capitalize' }}>
                      {q.costing_type || q.quotation_type || 'standard'}
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', color: 'var(--text-primary)' }}>{q.customer_name || '—'}</td>
                    <td style={{ padding: '0.7rem 0.75rem' }}>
                      <span style={{ padding: '0.18rem 0.55rem', borderRadius: '999px', fontSize: '0.72rem', fontWeight: 600, background: q.status === 'approved' ? 'rgba(16,185,129,0.14)' : 'rgba(100,116,139,0.15)', color: q.status === 'approved' ? '#059669' : 'var(--text-muted)' }}>
                        {q.status}
                      </span>
                    </td>
                    <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{fmt(q.total_amount, currencySymbol)}</td>
                    <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right' }}>{fmt(q.invoiced_amount, currencySymbol)}</td>
                    <td style={{ padding: '0.7rem 0.75rem', textAlign: 'right', color: '#059669', fontWeight: 600 }}>{fmt(q.received_amount, currencySymbol)}</td>
                    <td style={{ padding: '0.7rem 1rem', textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (onOpenQuotationWorkspace) onOpenQuotationWorkspace(q.quotation_id);
                          else onSelectTab('quotations');
                        }}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.3rem', padding: '0.3rem 0.65rem', borderRadius: '6px', border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer' }}
                      >
                        Workspace <ExternalLink size={12} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* C. Consolidated Project Work Summary (All | Discipline | Labour | Materials) */}
      <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden' }}>
        <div style={{ padding: '0.9rem 1.15rem', borderBottom: '1px solid var(--border-color)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>Consolidated Project Work Summary</h3>
            <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Read-only roll-up across quotations — edit individual scope inside each Quotation Workspace</span>
          </div>
          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
            {[
              { id: 'all', label: `All (${disciplines.length + labours.length + materials.length})` },
              { id: 'discipline', label: `Discipline (${disciplines.length})`, icon: Briefcase },
              { id: 'labour', label: `Labour (${labours.length})`, icon: HardHat },
              { id: 'materials', label: `Materials (${materials.length})`, icon: Package },
            ].map((tab) => {
              const active = workFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setWorkFilter(tab.id as WorkFilter)}
                  style={{
                    padding: '0.35rem 0.75rem',
                    borderRadius: '7px',
                    border: active ? '1px solid #4f46e5' : '1px solid var(--border-color)',
                    background: active ? '#4f46e5' : 'var(--bg-secondary)',
                    color: active ? '#fff' : 'var(--text-primary)',
                    fontSize: '0.76rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        <div style={{ padding: '1rem 1.15rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {(workFilter === 'all' || workFilter === 'discipline') && (
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                Disciplines ({disciplines.length})
              </div>
              {disciplines.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No quotation disciplines recorded.</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', color: 'var(--text-muted)' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Quotation</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Discipline</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Tasks</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Planned / Actual Hrs</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Progress</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Quoted Value</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Actual Cost</th>
                      </tr>
                    </thead>
                    <tbody>
                      {disciplines.map((d) => (
                        <tr key={d.id} style={{ borderTop: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{d.quotation_code}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{d.discipline_name}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{d.task_count || 0}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>
                            {Number(d.planned_hours || 0).toFixed(1)}h / {Number(d.actual_hours || 0).toFixed(1)}h
                          </td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{Number(d.reported_progress || 0).toFixed(1)}%</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{fmt(d.total_amount || d.quoted_amount, currencySymbol)}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{fmt(d.actual_cost, currencySymbol)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {(workFilter === 'all' || workFilter === 'labour') && (
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                Labour &amp; Contractor Scope ({labours.length})
              </div>
              {labours.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No quotation labour items recorded.</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', color: 'var(--text-muted)' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Quotation</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Work / Trade</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Contractor</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Qty / Hours</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {labours.map((l) => (
                        <tr key={l.id} style={{ borderTop: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{l.quotation_code}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{l.description || l.labour_type || 'Labour'}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{l.contractor_name || 'In-house / Unassigned'}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{l.quantity || l.hours || 0}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{fmt(l.total_amount || l.amount, currencySymbol)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {(workFilter === 'all' || workFilter === 'materials') && (
            <div>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.45rem' }}>
                Materials Scope ({materials.length})
              </div>
              {materials.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>No quotation material items recorded.</div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                    <thead>
                      <tr style={{ background: 'var(--bg-secondary)', textAlign: 'left', color: 'var(--text-muted)' }}>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Quotation</th>
                        <th style={{ padding: '0.5rem 0.75rem' }}>Material</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Estimated Qty</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Received</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Consumed</th>
                        <th style={{ padding: '0.5rem 0.75rem', textAlign: 'right' }}>Quoted Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {materials.map((m) => (
                        <tr key={m.id} style={{ borderTop: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.55rem 0.75rem', fontWeight: 600 }}>{m.quotation_code}</td>
                          <td style={{ padding: '0.55rem 0.75rem' }}>{m.material_name || m.description || `Material #${m.material_id}`}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{Number(m.quantity || 0)}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{Number(m.received_qty || 0)}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right' }}>{Number(m.consumed_qty || 0)}</td>
                          <td style={{ padding: '0.55rem 0.75rem', textAlign: 'right', fontWeight: 600 }}>{fmt(m.total_amount || m.amount, currencySymbol)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* D. Consolidated Financial Summary (Customer Side + Internal Cost Side) */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem 1.15rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>Customer Billing Side</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.83rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Demands Raised ({f.total_demands_count || 0})</span>
              <strong>{fmt(f.total_demanded, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Customer Invoices ({f.total_invoices_count || 0})</span>
              <strong>{fmt(f.total_invoiced, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Receipts Collected</span>
              <strong style={{ color: '#059669' }}>{fmt(f.total_received, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem' }}>
              <span style={{ color: 'var(--text-muted)' }}>Customer Outstanding</span>
              <strong style={{ color: '#d97706' }}>{fmt(f.total_outstanding, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Unbilled Eligible (by Certified %)</span>
              <strong>{fmt(f.unbilled_eligible, currencySymbol)}</strong>
            </div>
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1rem 1.15rem' }}>
          <h3 style={{ margin: '0 0 0.75rem', fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>Internal Cost &amp; Margin Side</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', fontSize: '0.83rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Employee Timesheet Cost</span>
              <strong>{fmt(f.employee_cost, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Direct Labour Cost</span>
              <strong>{fmt(f.labour_cost, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Contractor Cost (Payable: {fmt(f.contractor_payables, currencySymbol)})</span>
              <strong>{fmt(f.contractor_cost, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ color: 'var(--text-muted)' }}>Material Supplier Billed (Payable: {fmt(f.supplier_payables, currencySymbol)})</span>
              <strong>{fmt(f.material_cost, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid var(--border-color)', paddingTop: '0.5rem' }}>
              <span style={{ fontWeight: 700 }}>Total Actual Cost</span>
              <strong>{fmt(f.total_actual_cost, currencySymbol)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700 }}>Gross Profit / Loss</span>
              <strong style={{ color: profitPositive ? '#16a34a' : '#dc2626' }}>{fmt(f.gross_profit_loss, currencySymbol)}</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

