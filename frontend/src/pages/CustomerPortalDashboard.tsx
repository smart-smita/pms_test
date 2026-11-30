import React, { useState, useEffect, useCallback } from 'react';
import {
  Building2, FileText, Receipt, CreditCard, Download, FileSpreadsheet,
  Layers, Users, Calendar, ShieldCheck, ArrowRight, RefreshCw, AlertCircle
} from 'lucide-react';
import { apiRequest } from '../services/api';
import { downloadWithAuth } from '../utils/authenticatedDownload';
import { showError } from '../utils/toast';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { LoadingSpinner } from '../components/common/LoadingSpinner';

interface CustomerPortalDashboardProps {
  currentPage?: string;
  onNavigate?: (page: string) => void;
}

type PortalTab = 'overview' | 'quotations' | 'invoices' | 'ledger';

export const CustomerPortalDashboard: React.FC<CustomerPortalDashboardProps> = ({
  currentPage = 'portal/dashboard',
  onNavigate,
}) => {
  const resolveTabFromPage = (page: string): PortalTab => {
    if (page === 'portal/quotations') return 'quotations';
    if (page === 'portal/invoices') return 'invoices';
    if (page === 'portal/ledger') return 'ledger';
    return 'overview';
  };

  const [activeTab, setActiveTab] = useState<PortalTab>(() => resolveTabFromPage(currentPage));
  const [isLoadingPortfolio, setIsLoadingPortfolio] = useState(true);
  const [isLoadingDetail, setIsLoadingDetail] = useState(false);

  const [allocations, setAllocations] = useState<any[]>([]);
  const [singleProjects, setSingleProjects] = useState<any[]>([]);
  const [selectedKind, setSelectedKind] = useState<'allocation' | 'single'>('allocation');
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const [allocationDetail, setAllocationDetail] = useState<any | null>(null);
  const [singleDetail, setSingleDetail] = useState<any | null>(null);

  useEffect(() => {
    setActiveTab(resolveTabFromPage(currentPage));
  }, [currentPage]);

  const fetchPortfolio = useCallback(async () => {
    setIsLoadingPortfolio(true);
    try {
      const res = await apiRequest<any>('/portal/my-allocations');
      if (res.success && res.data) {
        const allocs = res.data.allocations || [];
        const singles = res.data.single_customer_projects || [];
        setAllocations(allocs);
        setSingleProjects(singles);

        if (allocs.length > 0 && (selectedId === null || selectedKind === 'allocation')) {
          setSelectedKind('allocation');
          setSelectedId((prev) => prev ?? Number(allocs[0].project_customer_id));
        } else if (singles.length > 0 && selectedId === null) {
          setSelectedKind('single');
          setSelectedId(Number(singles[0].project_id));
        }
      } else {
        showError(res.message || 'Failed to load portal portfolio');
      }
    } catch (err: any) {
      showError(err.message || 'Unable to load your customer portal portfolio');
    } finally {
      setIsLoadingPortfolio(false);
    }
  }, []);

  useEffect(() => {
    fetchPortfolio();
  }, [fetchPortfolio]);

  const fetchSelectionDetail = useCallback(async () => {
    if (!selectedId) return;
    setIsLoadingDetail(true);
    try {
      if (selectedKind === 'allocation') {
        const res = await apiRequest<any>(`/portal/allocations/${selectedId}`);
        if (res.success && res.data) {
          setAllocationDetail(res.data);
          setSingleDetail(null);
        }
      } else {
        const res = await apiRequest<any>(`/portal/projects/${selectedId}`);
        if (res.success && res.data) {
          setSingleDetail(res.data);
          setAllocationDetail(null);
        }
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load financial details');
    } finally {
      setIsLoadingDetail(false);
    }
  }, [selectedKind, selectedId]);

  useEffect(() => {
    fetchSelectionDetail();
  }, [fetchSelectionDetail]);

  const switchTab = (tab: PortalTab) => {
    setActiveTab(tab);
    if (onNavigate) {
      const map: Record<PortalTab, string> = {
        overview: 'portal/dashboard',
        quotations: 'portal/quotations',
        invoices: 'portal/invoices',
        ledger: 'portal/ledger',
      };
      onNavigate(map[tab]);
    }
  };

  if (isLoadingPortfolio) {
    return (
      <div style={{ padding: '3rem', display: 'flex', justifyContent: 'center' }}>
        <LoadingSpinner />
      </div>
    );
  }

  const activeAllocSummary = selectedKind === 'allocation' ? allocationDetail?.customer : null;
  const activeSummaryMetrics = selectedKind === 'allocation' ? allocationDetail?.summary : null;
  const activeSingleProj = selectedKind === 'single' ? singleDetail?.project : null;

  const currencySymbol =
    activeAllocSummary?.currency_symbol ||
    activeSingleProj?.currency_symbol ||
    allocations.find((a) => Number(a.project_customer_id) === selectedId)?.currency_symbol ||
    singleProjects.find((p) => Number(p.project_id) === selectedId)?.currency_symbol ||
    '₹';

  const fmt = (val: any) =>
    `${currencySymbol} ${Number(val || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const activeQuotations = selectedKind === 'allocation' ? (allocationDetail?.quotations || []) : (singleDetail?.quotations || []);
  const activeSlabs = selectedKind === 'allocation' ? (allocationDetail?.slabs || []) : (singleDetail?.slabs || []);
  const activeDemands = selectedKind === 'allocation' ? (allocationDetail?.demands || []) : (singleDetail?.demands || []);
  const activeInvoices = selectedKind === 'allocation' ? (allocationDetail?.invoices || []) : (singleDetail?.invoices || []);
  const activeReceipts = selectedKind === 'allocation' ? (allocationDetail?.receipts || []) : (singleDetail?.receipts || []);
  const activeCoApplicants = selectedKind === 'allocation' ? (allocationDetail?.co_applicants || []) : [];
  const activeLedger = selectedKind === 'allocation' ? (allocationDetail?.ledger || []) : [];

  const totalAgreed = selectedKind === 'allocation'
    ? Number(activeSummaryMetrics?.agreement_value ?? activeSummaryMetrics?.agreed_amount ?? activeAllocSummary?.agreement_value ?? activeAllocSummary?.agreed_amount ?? 0)
    : Number(activeSingleProj?.approved_quotation_value || activeSingleProj?.budget_amount || 0);
  const totalInvoiced = selectedKind === 'allocation'
    ? Number(activeSummaryMetrics?.total_invoiced ?? activeSummaryMetrics?.total_billed ?? 0)
    : activeInvoices.filter((i: any) => !i.is_cancelled && !i.is_credit_note).reduce((s: number, i: any) => s + Number(i.total_amount || 0), 0);
  const totalPaid = selectedKind === 'allocation'
    ? Number(activeSummaryMetrics?.grand_total_collected ?? activeSummaryMetrics?.total_paid ?? 0)
    : activeReceipts.filter((r: any) => !r.is_cancelled).reduce((s: number, r: any) => s + Number(r.total_amount_received || 0), 0);
  const totalOutstanding = selectedKind === 'allocation'
    ? Number(activeSummaryMetrics?.balance_outstanding ?? activeSummaryMetrics?.balance_due ?? Math.max(0, totalInvoiced - totalPaid))
    : Math.max(0, totalInvoiced - totalPaid);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Portal Header */}
      <div
        className="glass-card"
        style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <ShieldCheck size={22} color="var(--accent-primary)" />
            <h1 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
              Customer Self-Service Portal
            </h1>
          </div>
          <p style={{ margin: '0.25rem 0 0', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            View your project allocations, approved quotations, milestone schedules, tax invoices, payment receipts, and account statement.
          </p>
        </div>

        <Button variant="secondary" onClick={() => { fetchPortfolio(); fetchSelectionDetail(); }}>
          <RefreshCw size={15} /> Refresh
        </Button>
      </div>

      {/* Empty State */}
      {allocations.length === 0 && singleProjects.length === 0 ? (
        <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center' }}>
          <AlertCircle size={32} color="var(--warning)" style={{ marginBottom: '0.75rem' }} />
          <h3 style={{ margin: '0 0 0.4rem', color: 'var(--text-primary)' }}>No Active Allocations or Projects Found</h3>
          <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            Your account does not currently have any allocated deliverables or active customer projects assigned.
          </p>
        </div>
      ) : (
        <>
          {/* Portfolio Switcher Cards */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))', gap: '0.9rem' }}>
            {allocations.map((al) => {
              const isSelected = selectedKind === 'allocation' && Number(selectedId) === Number(al.project_customer_id);
              return (
                <button
                  key={`alloc-${al.project_customer_id}`}
                  type="button"
                  onClick={() => {
                    setSelectedKind('allocation');
                    setSelectedId(Number(al.project_customer_id));
                  }}
                  className="glass-card"
                  style={{
                    textAlign: 'left',
                    padding: '1rem 1.1rem',
                    cursor: 'pointer',
                    border: isSelected ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)',
                    background: isSelected ? 'rgba(99, 102, 241, 0.07)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--accent-primary)', fontFamily: 'monospace' }}>
                        {al.allocation_code || `AG-${al.project_customer_id}`}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                        {al.allocation_name || al.project_name}
                      </div>
                    </div>
                    <Badge variant={al.agreement_status === 'active' || al.agreement_status === 'allocated' || al.status === 'active' ? 'success' : 'info'}>
                      {String(al.agreement_status || al.status || 'active').toUpperCase()}
                    </Badge>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.45rem' }}>
                    {al.project_name} {al.category_label || al.category_name ? `• ${al.category_label || al.category_name}` : ''}
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Agreed Value</span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {(al.currency_symbol || '₹')} {Number(al.agreement_value ?? al.agreed_amount ?? 0).toLocaleString()}
                    </strong>
                  </div>
                </button>
              );
            })}

            {singleProjects.map((sp) => {
              const isSelected = selectedKind === 'single' && Number(selectedId) === Number(sp.project_id);
              return (
                <button
                  key={`single-${sp.project_id}`}
                  type="button"
                  onClick={() => {
                    setSelectedKind('single');
                    setSelectedId(Number(sp.project_id));
                  }}
                  className="glass-card"
                  style={{
                    textAlign: 'left',
                    padding: '1rem 1.1rem',
                    cursor: 'pointer',
                    border: isSelected ? '2px solid var(--accent-primary)' : '1px solid var(--border-color)',
                    background: isSelected ? 'rgba(99, 102, 241, 0.07)' : undefined,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--info)', fontFamily: 'monospace' }}>
                        {sp.project_code}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: '0.98rem', color: 'var(--text-primary)', marginTop: '0.15rem' }}>
                        {sp.project_name}
                      </div>
                    </div>
                    <Badge variant="neutral">PROJECT</Badge>
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.45rem' }}>
                    Direct Contract Project
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Contract Value</span>
                    <strong style={{ color: 'var(--text-primary)' }}>
                      {(sp.currency_symbol || '₹')} {Number(sp.approved_quotation_value || sp.budget_amount || 0).toLocaleString()}
                    </strong>
                  </div>
                </button>
              );
            })}
          </div>

          {/* KPI Strip */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '0.9rem' }}>
            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Agreed Value</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.25rem' }}>{fmt(totalAgreed)}</div>
            </div>
            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Billed / Invoiced</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--accent-primary)', marginTop: '0.25rem' }}>{fmt(totalInvoiced)}</div>
            </div>
            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Total Paid</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: '#10b981', marginTop: '0.25rem' }}>{fmt(totalPaid)}</div>
            </div>
            <div className="glass-card" style={{ padding: '1rem' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', textTransform: 'uppercase' }}>Balance Payable</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 700, color: totalOutstanding > 0 ? '#ef4444' : '#10b981', marginTop: '0.25rem' }}>
                {fmt(totalOutstanding)}
              </div>
            </div>
          </div>

          {/* Tab Navigation */}
          <div className="glass-card" style={{ padding: '0.5rem', display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {[
              { id: 'overview', label: 'Overview & Milestones', icon: Layers },
              { id: 'quotations', label: `Quotations (${activeQuotations.length})`, icon: FileText },
              { id: 'invoices', label: `Demands, Invoices & Receipts (${activeInvoices.length + activeReceipts.length})`, icon: Receipt },
              { id: 'ledger', label: 'Statement & Ledger', icon: FileSpreadsheet },
            ].map((t) => {
              const Icon = t.icon;
              const active = activeTab === t.id;
              return (
                <Button
                  key={t.id}
                  variant={active ? 'primary' : 'secondary'}
                  size="sm"
                  onClick={() => switchTab(t.id as PortalTab)}
                >
                  <Icon size={15} /> {t.label}
                </Button>
              );
            })}
          </div>

          {isLoadingDetail ? (
            <div className="glass-card" style={{ padding: '2rem', display: 'flex', justifyContent: 'center' }}>
              <LoadingSpinner />
            </div>
          ) : (
            <>
              {/* OVERVIEW TAB */}
              {activeTab === 'overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {activeAllocSummary && (
                    <div className="glass-card" style={{ padding: '1.25rem' }}>
                      <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <Building2 size={17} color="var(--accent-primary)" /> Allocation & Agreement Summary
                      </h3>
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.9rem', fontSize: '0.85rem' }}>
                        <div><span style={{ color: 'var(--text-muted)' }}>Project:</span> <strong>{activeAllocSummary.project_name}</strong></div>
                        <div><span style={{ color: 'var(--text-muted)' }}>Allocation:</span> <strong>{activeAllocSummary.allocation_code} — {activeAllocSummary.allocation_name}</strong></div>
                        <div><span style={{ color: 'var(--text-muted)' }}>Category:</span> <strong>{activeAllocSummary.category_label || 'Deliverable'}</strong></div>
                        {activeAllocSummary.quantity_or_size && (
                          <div><span style={{ color: 'var(--text-muted)' }}>Measure:</span> <strong>{activeAllocSummary.quantity_or_size} {activeAllocSummary.unit_symbol || ''}</strong></div>
                        )}
                        <div><span style={{ color: 'var(--text-muted)' }}>Agreement Date:</span> <strong>{activeAllocSummary.agreement_date ? String(activeAllocSummary.agreement_date).slice(0, 10) : '-'}</strong></div>
                        <div><span style={{ color: 'var(--text-muted)' }}>Agreement Ref:</span> <strong>{activeAllocSummary.agreement_number || '-'}</strong></div>
                      </div>
                      {activeCoApplicants.length > 0 && (
                        <div style={{ marginTop: '1rem', paddingTop: '0.85rem', borderTop: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.4rem', marginBottom: '0.45rem' }}>
                            <Users size={15} color="var(--accent-primary)" /> Co-Buyers / Joint Holders
                          </div>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                            {activeCoApplicants.map((cb: any, idx: number) => (
                              <span key={idx} style={{ padding: '0.35rem 0.65rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.8rem' }}>
                                <strong>{cb.co_applicant_name || cb.full_name}</strong> {(cb.relationship || cb.relationship_label) ? `(${cb.relationship || cb.relationship_label})` : ''} {cb.share_percentage ? `• ${cb.share_percentage}%` : ''}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Payment Slabs */}
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <Calendar size={17} color="var(--accent-primary)" /> Payment Schedule & Milestones ({activeSlabs.length})
                    </h3>
                    {activeSlabs.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>No payment slabs scheduled yet.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                              <th style={{ padding: '0.55rem' }}>#</th>
                              <th style={{ padding: '0.55rem' }}>Milestone / Stage</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>%</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Amount</th>
                              <th style={{ padding: '0.55rem' }}>Due Date</th>
                              <th style={{ padding: '0.55rem' }}>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeSlabs.map((s: any, idx: number) => (
                              <tr key={s.id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '0.55rem' }}>{idx + 1}</td>
                                <td style={{ padding: '0.55rem', fontWeight: 600 }}>{s.slab_name || s.milestone_name}</td>
                                <td style={{ padding: '0.55rem', textAlign: 'right' }}>{s.percentage != null ? `${Number(s.percentage).toFixed(2)}%` : '-'}</td>
                                <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 600 }}>{fmt(s.total_amount ?? s.calculated_amount ?? s.fixed_amount)}</td>
                                <td style={{ padding: '0.55rem' }}>{s.due_date ? String(s.due_date).slice(0, 10) : '-'}</td>
                                <td style={{ padding: '0.55rem' }}>
                                  <Badge variant={s.payment_status === 'paid' ? 'success' : s.is_invoiced ? 'info' : 'warning'}>
                                    {s.payment_status === 'paid' ? 'PAID' : s.is_invoiced ? 'INVOICED' : 'UPCOMING'}
                                  </Badge>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* QUOTATIONS TAB */}
              {activeTab === 'quotations' && (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>Quotations</h3>
                  {activeQuotations.length === 0 ? (
                    <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>No quotations available.</p>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                            <th style={{ padding: '0.55rem' }}>Code</th>
                            <th style={{ padding: '0.55rem' }}>Date</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Subtotal</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Tax</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Grand Total</th>
                            <th style={{ padding: '0.55rem' }}>Status</th>
                            <th style={{ padding: '0.55rem' }}>PDF</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeQuotations.map((q: any) => (
                            <tr key={q.quotation_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.55rem', fontWeight: 700, fontFamily: 'monospace' }}>{q.quotation_code}</td>
                              <td style={{ padding: '0.55rem' }}>{q.quotation_date ? String(q.quotation_date).slice(0, 10) : '-'}</td>
                              <td style={{ padding: '0.55rem', textAlign: 'right' }}>{fmt(q.subtotal_amount)}</td>
                              <td style={{ padding: '0.55rem', textAlign: 'right' }}>{fmt(q.tax_amount)}</td>
                              <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(q.total_amount)}</td>
                              <td style={{ padding: '0.55rem' }}>
                                <Badge variant={q.status === 'approved' ? 'success' : 'neutral'}>{String(q.status).toUpperCase()}</Badge>
                              </td>
                              <td style={{ padding: '0.55rem' }}>
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => downloadWithAuth(`/portal/quotations/${q.quotation_id}/pdf`, { filename: `${q.quotation_code || 'Quotation'}.pdf` })}
                                >
                                  <Download size={14} /> PDF
                                </Button>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* DEMANDS, INVOICES & RECEIPTS TAB */}
              {activeTab === 'invoices' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                  {/* Demands */}
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>Demand Notes ({activeDemands.length})</h3>
                    {activeDemands.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>No demand notes raised.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                              <th style={{ padding: '0.55rem' }}>Demand #</th>
                              <th style={{ padding: '0.55rem' }}>Date</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Demand Amount</th>
                              <th style={{ padding: '0.55rem' }}>Status</th>
                              <th style={{ padding: '0.55rem' }}>PDF</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeDemands.map((d: any) => (
                              <tr key={d.demand_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '0.55rem', fontWeight: 700, fontFamily: 'monospace' }}>{d.demand_number}</td>
                                <td style={{ padding: '0.55rem' }}>{d.demand_date ? String(d.demand_date).slice(0, 10) : '-'}</td>
                                <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(d.now_pay_amount ?? d.grand_total_value)}</td>
                                <td style={{ padding: '0.55rem' }}>
                                  <Badge variant={d.status === 'paid' ? 'success' : d.status === 'cancelled' ? 'danger' : 'info'}>
                                    {String(d.status || 'issued').toUpperCase()}
                                  </Badge>
                                </td>
                                <td style={{ padding: '0.55rem' }}>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => downloadWithAuth(`/portal/demands/${d.demand_id}/pdf`, { filename: `${d.demand_number || 'Demand'}.pdf` })}
                                  >
                                    <Download size={14} /> PDF
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Invoices */}
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem' }}>Tax Invoices ({activeInvoices.length})</h3>
                    {activeInvoices.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>No invoices generated yet.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                              <th style={{ padding: '0.55rem' }}>Invoice #</th>
                              <th style={{ padding: '0.55rem' }}>Date</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Total</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Paid</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Balance</th>
                              <th style={{ padding: '0.55rem' }}>Status</th>
                              <th style={{ padding: '0.55rem' }}>PDF</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeInvoices.map((inv: any) => {
                              const bal = Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
                              return (
                                <tr key={inv.invoice_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '0.55rem', fontWeight: 700, fontFamily: 'monospace' }}>{inv.invoice_number}</td>
                                  <td style={{ padding: '0.55rem' }}>{inv.invoice_date ? String(inv.invoice_date).slice(0, 10) : '-'}</td>
                                  <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(inv.total_amount)}</td>
                                  <td style={{ padding: '0.55rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{fmt(inv.paid_amount)}</td>
                                  <td style={{ padding: '0.55rem', textAlign: 'right', color: bal > 0 ? '#ef4444' : '#10b981', fontWeight: 600 }}>{fmt(bal)}</td>
                                  <td style={{ padding: '0.55rem' }}>
                                    <Badge variant={inv.status === 'paid' ? 'success' : inv.is_cancelled ? 'danger' : 'warning'}>
                                      {String(inv.status || 'issued').toUpperCase()}
                                    </Badge>
                                  </td>
                                  <td style={{ padding: '0.55rem' }}>
                                    <Button
                                      size="sm"
                                      variant="secondary"
                                      onClick={() => downloadWithAuth(`/portal/invoices/${inv.invoice_id}/pdf`, { filename: `${inv.invoice_number || 'Invoice'}.pdf` })}
                                    >
                                      <Download size={14} /> PDF
                                    </Button>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  {/* Receipts */}
                  <div className="glass-card" style={{ padding: '1.25rem' }}>
                    <h3 style={{ margin: '0 0 0.85rem', fontSize: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <CreditCard size={17} color="#10b981" /> Payment Receipts ({activeReceipts.length})
                    </h3>
                    {activeReceipts.length === 0 ? (
                      <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: '0.86rem' }}>No payment receipts recorded yet.</p>
                    ) : (
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                          <thead>
                            <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                              <th style={{ padding: '0.55rem' }}>Receipt #</th>
                              <th style={{ padding: '0.55rem' }}>Date</th>
                              <th style={{ padding: '0.55rem' }}>Mode</th>
                              <th style={{ padding: '0.55rem' }}>Reference</th>
                              <th style={{ padding: '0.55rem', textAlign: 'right' }}>Amount Received</th>
                              <th style={{ padding: '0.55rem' }}>Voucher</th>
                            </tr>
                          </thead>
                          <tbody>
                            {activeReceipts.map((r: any) => (
                              <tr key={r.receipt_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '0.55rem', fontWeight: 700, fontFamily: 'monospace' }}>{r.receipt_number}</td>
                                <td style={{ padding: '0.55rem' }}>{r.receipt_date ? String(r.receipt_date).slice(0, 10) : '-'}</td>
                                <td style={{ padding: '0.55rem' }}>{r.payment_mode}</td>
                                <td style={{ padding: '0.55rem' }}>{r.instrument_reference || '-'}</td>
                                <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700, color: '#10b981' }}>{fmt(r.total_amount_received)}</td>
                                <td style={{ padding: '0.55rem' }}>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => downloadWithAuth(`/portal/receipts/${r.receipt_id}/pdf`, { filename: `${r.receipt_number || 'Receipt'}.pdf` })}
                                  >
                                    <Download size={14} /> PDF
                                  </Button>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* STATEMENT & LEDGER TAB */}
              {activeTab === 'ledger' && (
                <div className="glass-card" style={{ padding: '1.25rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: '1rem' }}>Statement of Account & Running Ledger</h3>
                      <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                        Chronological debits (invoices), credits (receipts & credit notes), and running balance.
                      </p>
                    </div>
                    {selectedKind === 'allocation' && selectedId && (
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => downloadWithAuth(`/portal/allocations/${selectedId}/ledger/pdf`, { filename: `Statement-${selectedId}.pdf` })}
                        >
                          <Download size={14} /> Download Statement PDF
                        </Button>
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => downloadWithAuth(`/portal/allocations/${selectedId}/ledger/excel`, { filename: `Statement-${selectedId}.xls` })}
                        >
                          <FileSpreadsheet size={14} /> Export Excel
                        </Button>
                      </div>
                    )}
                  </div>

                  {activeLedger.length === 0 ? (
                    <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
                      {selectedKind === 'single' ? (
                        <div>
                          <p style={{ margin: '0 0 0.75rem' }}>Switch to the Invoices & Receipts tab to view detailed billing documents for this contract project.</p>
                          <Button size="sm" variant="secondary" onClick={() => switchTab('invoices')}>
                            View Invoices & Receipts <ArrowRight size={14} />
                          </Button>
                        </div>
                      ) : (
                        'No ledger transactions recorded for this allocation yet.'
                      )}
                    </div>
                  ) : (
                    <div style={{ overflowX: 'auto' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                            <th style={{ padding: '0.55rem' }}>Date</th>
                            <th style={{ padding: '0.55rem' }}>Reference</th>
                            <th style={{ padding: '0.55rem' }}>Particulars</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Debit</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Credit</th>
                            <th style={{ padding: '0.55rem', textAlign: 'right' }}>Running Balance</th>
                          </tr>
                        </thead>
                        <tbody>
                          {activeLedger.map((entry: any, idx: number) => (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.55rem' }}>{(entry.entry_date || entry.txn_date) ? String(entry.entry_date || entry.txn_date).slice(0, 10) : '-'}</td>
                              <td style={{ padding: '0.55rem', fontFamily: 'monospace', fontWeight: 600 }}>{entry.reference_no || entry.ref_number || '-'}</td>
                              <td style={{ padding: '0.55rem' }}>{entry.particulars || entry.description || entry.entry_type}</td>
                              <td style={{ padding: '0.55rem', textAlign: 'right', color: Number(entry.debit || 0) > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                                {Number(entry.debit || 0) > 0 ? fmt(entry.debit) : '-'}
                              </td>
                              <td style={{ padding: '0.55rem', textAlign: 'right', color: Number(entry.credit || 0) > 0 ? '#10b981' : 'var(--text-muted)' }}>
                                {Number(entry.credit || 0) > 0 ? fmt(entry.credit) : '-'}
                              </td>
                              <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 700 }}>{fmt(entry.running_balance)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
};
