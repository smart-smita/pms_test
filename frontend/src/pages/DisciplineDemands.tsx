import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../services/api';
import { downloadWithAuth } from '../utils/authenticatedDownload';
import { showSuccess, showError } from '../utils/toast';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { DemandReceiptModal } from '../components/demands/DemandReceiptModal';
import { DemandSurveyModal } from '../components/demands/DemandSurveyModal';
import { DemandEmailModal } from '../components/demands/DemandEmailModal';
import { DemandLivePreviewModal } from '../components/demands/DemandLivePreviewModal';
import {
  FileSpreadsheet, Plus, Download, Mail, CheckCircle2,
  Clock, AlertCircle, Building2, Camera, FileText, Search, RefreshCw
} from 'lucide-react';

interface DisciplineDemandsProps {
  projectId?: number;
  onNavigate?: (page: string) => void;
}

export const DisciplineDemands: React.FC<DisciplineDemandsProps> = ({
  projectId: propProjectId,
  onNavigate,
}) => {
  const [demands, setDemands] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(propProjectId ? String(propProjectId) : '');
  const [selectedStatus, setSelectedStatus] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [summary, setSummary] = useState<any | null>(null);
  const [eligibleTasks, setEligibleTasks] = useState<any[]>([]);

  // Modals state
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isSurveyModalOpen, setIsSurveyModalOpen] = useState(false);
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [previewDemandId, setPreviewDemandId] = useState<number | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState<boolean>(false);
  const [selectedDemand, setSelectedDemand] = useState<any | null>(null);

  // Responsive Payment Modal State
  const [payingDemand, setPayingDemand] = useState<any | null>(null);
  const [paymentForm, setPaymentForm] = useState({
    received_amount: 0,
    payment_date: new Date().toISOString().split('T')[0],
    payment_method: 'bank_transfer',
    reference_number: '',
    bank_name: '',
    notes: '',
  });
  const [isSubmittingPayment, setIsSubmittingPayment] = useState(false);

  // Responsive Cancellation Confirmation Modal State
  const [cancellingDemand, setCancellingDemand] = useState<any | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false);

  useEffect(() => {
    if (propProjectId) {
      setSelectedProjectId(String(propProjectId));
    }
  }, [propProjectId]);

  // Fetch projects
  useEffect(() => {
    apiRequest<any[]>('/projects')
      .then((res) => {
        if (res.success && res.data) {
          setProjects(res.data);
          if (res.data.length > 0 && !selectedProjectId && !propProjectId) {
            setSelectedProjectId(String(res.data[0].project_id));
          }
        }
      })
      .catch(() => {});
  }, [propProjectId]);

  // Fetch summary & eligible completed tasks when selectedProjectId changes
  const fetchProjectStats = useCallback(async () => {
    if (!selectedProjectId) return;
    try {
      const [sumRes, taskRes] = await Promise.all([
        apiRequest<any>(`/demands/summary/${selectedProjectId}`),
        apiRequest<any[]>(`/demands/eligible-tasks/${selectedProjectId}`),
      ]);
      if (sumRes.success && sumRes.data) {
        setSummary(sumRes.data);
      }
      if (taskRes.success && taskRes.data) {
        setEligibleTasks(taskRes.data);
      }
    } catch {
      // quiet fail for optional stats
    }
  }, [selectedProjectId]);

  useEffect(() => {
    fetchProjectStats();
  }, [fetchProjectStats]);

  // Fetch demands
  const fetchDemands = useCallback(async () => {
    setIsLoading(true);
    try {
      const queryParams = new URLSearchParams();
      if (selectedProjectId) queryParams.append('project_id', selectedProjectId);
      if (selectedStatus) queryParams.append('status', selectedStatus);
      if (searchQuery) queryParams.append('search', searchQuery);

      const res = await apiRequest<any[]>(`/demands?${queryParams.toString()}`);
      if (res.success && res.data) {
        setDemands(res.data);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to fetch demands');
    } finally {
      setIsLoading(false);
    }
  }, [selectedProjectId, selectedStatus, searchQuery]);

  useEffect(() => {
    fetchDemands();
  }, [fetchDemands]);

  const activeProject = projects.find((p) => String(p.project_id) === String(selectedProjectId)) || projects[0];

  const formatCurr = (v: any) =>
    `₹ ${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleGenerateInvoice = async (demandId: number) => {
    try {
      const res = await apiRequest<any>(`/demands/${demandId}/generate-invoice`, { method: 'POST' });
      if (res.success) {
        showSuccess(res.message || 'Invoice generated for demand');
        fetchDemands();
      } else {
        showError(res.message || 'Failed to generate invoice');
      }
    } catch (err: any) {
      showError(err.message || 'Error generating invoice');
    }
  };

  const handleApproveDemand = async (demandId: number) => {
    try {
      const res = await apiRequest<any>(`/demands/${demandId}/approve`, { method: 'POST' });
      if (res.success) {
        showSuccess(res.message || 'Demand approved');
        fetchDemands();
      } else {
        showError(res.message || 'Failed to approve demand');
      }
    } catch (err: any) {
      showError(err.message || 'Error approving demand');
    }
  };

  const openCancelDemandModal = (demand: any) => {
    setCancellingDemand(demand);
    setCancelReason('');
  };

  const submitCancelDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancellingDemand) return;
    setIsSubmittingCancel(true);
    try {
      const res = await apiRequest<any>(`/demands/${cancellingDemand.demand_id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason.trim() || 'User requested cancellation' }),
      });
      if (res.success) {
        showSuccess(res.message || 'Demand cancelled successfully');
        setCancellingDemand(null);
        fetchDemands();
      } else {
        showError(res.message || 'Failed to cancel demand');
      }
    } catch (err: any) {
      showError(err.message || 'Error cancelling demand');
    } finally {
      setIsSubmittingCancel(false);
    }
  };

  const openRecordPaymentModal = (demand: any) => {
    const bal = Number(demand.pending_balance_amount ?? demand.now_pay_amount ?? 0);
    setPayingDemand(demand);
    setPaymentForm({
      received_amount: bal,
      payment_date: new Date().toISOString().split('T')[0],
      payment_method: 'bank_transfer',
      reference_number: `REC-${Date.now().toString().slice(-6)}`,
      bank_name: '',
      notes: `Payment received against Demand #${demand.demand_number}`,
    });
  };

  const submitRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payingDemand) return;
    const amount = Number(paymentForm.received_amount);
    if (isNaN(amount) || amount <= 0) {
      showError('Please enter a valid received amount');
      return;
    }
    setIsSubmittingPayment(true);
    try {
      const res = await apiRequest<any>(`/demands/${payingDemand.demand_id}/record-payment`, {
        method: 'POST',
        body: JSON.stringify({
          received_amount: amount,
          payment_method: paymentForm.payment_method,
          reference_number: paymentForm.reference_number || `REC-${Date.now().toString().slice(-6)}`,
          bank_name: paymentForm.bank_name || undefined,
          notes: paymentForm.notes || `Payment received against Demand #${payingDemand.demand_number}`,
        }),
      });
      if (res.success) {
        const curSym = activeProject?.currency_symbol || '₹';
        showSuccess(`Payment of ${curSym} ${amount.toLocaleString()} recorded successfully! Status: ${res.data?.new_status || 'Updated'}`);
        setPayingDemand(null);
        fetchDemands();
        fetchProjectStats();
      } else {
        showError(res.message || 'Failed to record payment');
      }
    } catch (err: any) {
      showError(err.message || 'Error recording payment');
    } finally {
      setIsSubmittingPayment(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return <Badge variant="success">Paid</Badge>;
      case 'partially_paid':
        return <Badge variant="warning">Partially Paid</Badge>;
      case 'invoiced':
        return <Badge variant="info">Invoiced</Badge>;
      case 'approved':
        return <Badge variant="info">Approved</Badge>;
      case 'sent':
        return <Badge variant="info" style={{ background: '#7c3aed', color: '#fff' }}>Sent</Badge>;
      case 'cancelled':
        return <Badge variant="cancelled" style={{ background: '#64748b', color: '#fff' }}>Cancelled</Badge>;
      case 'under_verification':
      case 'submitted':
        return <Badge variant="warning">Under Verification</Badge>;
      default:
        return <Badge variant="secondary">Draft</Badge>;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem', padding: '1.5rem' }}>
      
      {/* ── HEADER & ACTIONS ── */}
      <div
        className="glass-card"
        style={{
          padding: '1.25rem 1.5rem',
          borderRadius: '12px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
          background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.06) 0%, rgba(99, 102, 241, 0.02) 100%)',
          border: '1px solid rgba(99, 102, 241, 0.2)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: '#4f46e5',
              color: '#fff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)',
            }}
          >
            <FileSpreadsheet size={22} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.35rem', fontWeight: 800, margin: 0, color: 'var(--text-primary)' }}>
              Discipline Demand Management & Site Survey Hub
            </h1>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', margin: '0.2rem 0 0 0' }}>
              Milestone Payment Demands, Unit Commercial Breakdowns, Photographic Progress Reports & Invoicing
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          <Button
            variant="outline"
            onClick={() => setIsReceiptModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              borderColor: '#2563eb',
              color: '#2563eb',
              fontWeight: 700,
            }}
          >
            <Plus size={16} />
            <span>Generate Demand Receipt (Option 1)</span>
          </Button>

          <Button
            variant="primary"
            onClick={() => setIsSurveyModalOpen(true)}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              background: '#4f46e5',
              fontWeight: 700,
            }}
          >
            <Camera size={16} />
            <span>Demand with Site Survey (Option 2)</span>
          </Button>
        </div>
      </div>

      {/* ── FILTER BAR ── */}
      <div
        className="glass-card"
        style={{
          padding: '0.85rem 1.25rem',
          borderRadius: '10px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
          {!propProjectId && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', minWidth: '220px' }}>
              <Building2 size={16} color="var(--text-secondary)" />
              <select
                value={selectedProjectId}
                onChange={(e) => setSelectedProjectId(e.target.value)}
                className="form-input"
                style={{ width: '100%', padding: '0.45rem 0.65rem', fontSize: '0.84rem' }}
              >
                <option value="">All Discipline Projects</option>
                {projects.map((p) => (
                  <option key={p.project_id} value={p.project_id}>
                    {p.project_name} ({p.project_code || `PRJ-${p.project_id}`})
                  </option>
                ))}
              </select>
            </div>
          )}

          <select
            value={selectedStatus}
            onChange={(e) => setSelectedStatus(e.target.value)}
            className="form-input"
            style={{ padding: '0.45rem 0.65rem', fontSize: '0.84rem', minWidth: '150px' }}
          >
            <option value="">All Statuses</option>
            <option value="draft">Draft</option>
            <option value="submitted">Submitted</option>
            <option value="sent">Sent</option>
            <option value="approved">Approved</option>
            <option value="invoiced">Invoiced</option>
            <option value="partially_paid">Partially Paid</option>
            <option value="paid">Paid</option>
            <option value="cancelled">Cancelled</option>
          </select>

          <div style={{ position: 'relative', minWidth: '220px' }}>
            <Search size={15} color="var(--text-secondary)" style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              placeholder="Search by demand # or customer..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ width: '100%', padding: '0.45rem 0.65rem 0.45rem 2.2rem', fontSize: '0.84rem' }}
            />
          </div>
        </div>

        <button
          onClick={() => { fetchDemands(); fetchProjectStats(); }}
          className="btn btn-outline"
          style={{ padding: '0.45rem 0.75rem', fontSize: '0.82rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}
        >
          <RefreshCw size={14} /> Refresh
        </button>
      </div>

      {/* ── FINANCIAL KPI & COMPLETED WORK SUMMARY ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Completed Work Eligible</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#4f46e5', marginTop: '0.35rem' }}>
            {eligibleTasks.length} Task(s)
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Total Value: {formatCurr(eligibleTasks.reduce((sum, t) => sum + (Number(t.approved_quantity || 1) * Number(t.approved_rate || 0)), 0))}
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Total Demanded / Invoiced</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#2563eb', marginTop: '0.35rem' }}>
            {formatCurr(summary?.total_demanded || 0)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Invoiced: {formatCurr(summary?.total_invoiced || 0)}
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Payment Received (Receipts)</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#16a34a', marginTop: '0.35rem' }}>
            {formatCurr(summary?.total_paid || 0)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Customer Receipts Recorded
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.15rem' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Pending / Outstanding Due</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 800, color: '#dc2626', marginTop: '0.35rem' }}>
            {formatCurr(summary?.pending_balance || 0)}
          </div>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
            Awaiting Customer Clearance
          </div>
        </div>
      </div>

      {/* ── COMPLETED WORK READY FOR DEMAND ALERT ── */}
      {eligibleTasks.length > 0 && (
        <div style={{ background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.08) 0%, rgba(245, 158, 11, 0.02) 100%)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '10px', padding: '1rem 1.25rem', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: '36px', height: '36px', borderRadius: '8px', background: '#f59e0b', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Clock size={18} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>
                {eligibleTasks.length} Completed Task(s) Ready for Payment Demand Notice
              </div>
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Tasks have 100% completion verified on site. Generate demand with site survey report and dispatch to customer.
              </div>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => setIsSurveyModalOpen(true)} style={{ background: '#d97706', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Camera size={14} /> Create Demand Note for Completed Work
          </Button>
        </div>
      )}

      {/* ── DEMANDS TABLE ── */}
      <div className="glass-card" style={{ padding: '1.25rem', borderRadius: '12px', overflowX: 'auto' }}>
        {isLoading ? (
          <div style={{ padding: '3rem', textAlign: 'center' }}>
            <LoadingSpinner />
          </div>
        ) : demands.length === 0 ? (
          <div style={{ padding: '3rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <FileSpreadsheet size={36} style={{ margin: '0 auto 0.75rem', opacity: 0.4 }} />
            <div style={{ fontWeight: 600, fontSize: '0.95rem' }}>No Demands Recorded Yet</div>
            <p style={{ fontSize: '0.82rem', margin: '0.35rem 0 1.25rem' }}>
              Create a milestone Demand Note (Option 1) or Demand with Site Survey (Option 2) to begin.
            </p>
            <div style={{ display: 'flex', gap: '0.75rem', justifyContent: 'center' }}>
              <Button variant="outline" onClick={() => setIsReceiptModalOpen(true)}>
                + Demand Note (Option 1)
              </Button>
              <Button variant="primary" onClick={() => setIsSurveyModalOpen(true)}>
                + Demand with Survey (Option 2)
              </Button>
            </div>
          </div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)', background: 'var(--bg-secondary)' }}>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Demand #</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Type</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Customer / Project</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600 }}>Unit / Scope Details</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'right' }}>Grand Total</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'right' }}>Paid</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'right', color: '#2563eb' }}>Now Pay (Due)</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'right', color: '#b91c1c' }}>Pending</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'center' }}>Status</th>
                <th style={{ padding: '0.65rem 0.85rem', fontWeight: 600, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {demands.map((d) => (
                <tr key={d.demand_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                  <td style={{ padding: '0.65rem 0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {d.demand_number}
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 400 }}>
                      {d.created_at ? new Date(d.created_at).toLocaleDateString('en-IN') : ''}
                    </div>
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    {d.demand_type === 'receipt_demand' ? (
                      <span style={{ fontSize: '0.74rem', background: '#eff6ff', color: '#2563eb', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <FileText size={12} /> Demand Note (Opt 1)
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.74rem', background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5', padding: '0.2rem 0.5rem', borderRadius: '4px', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}>
                        <Camera size={12} /> Survey Report (Opt 2)
                      </span>
                    )}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{d.customer_name}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>{d.project_name}</div>
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem' }}>
                    {d.unit_number ? (
                      <div style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                        {d.unit_number} (Floor: {d.floor_number || '-'}, {d.carpet_area_sqft || '-'} sq.ft)
                      </div>
                    ) : (
                      <div style={{ fontSize: '0.8rem', color: 'var(--text-primary)' }}>
                        {d.work_description || `${d.items?.length || 0} completed scope items`}
                      </div>
                    )}
                    {d.report_number && (
                      <div style={{ fontSize: '0.72rem', color: '#6366f1' }}>
                        Report: {d.report_number}
                      </div>
                    )}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 700 }}>
                    {formatCurr(d.grand_total)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', color: '#0f766e', fontWeight: 600 }}>
                    {formatCurr(d.previously_paid_amount)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 800, color: '#1d4ed8' }}>
                    {formatCurr(d.now_pay_amount)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right', fontWeight: 600, color: '#b91c1c' }}>
                    {formatCurr(d.pending_balance_amount)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'center' }}>
                    {getStatusBadge(d.status)}
                  </td>
                  <td style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>
                    <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                      
                      {/* Live Preview Demand Note */}
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewDemandId(d.demand_id);
                          setIsPreviewModalOpen(true);
                        }}
                        className="btn btn-outline"
                        style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#4f46e5', borderColor: '#4f46e5' }}
                        title="Live Preview Demand Note with Country Design"
                      >
                        <FileText size={12} color="#4f46e5" /> Preview
                      </button>

                      {/* 1. Download Demand Note PDF */}
                      <button
                        type="button"
                        onClick={() => downloadWithAuth(`/demands/${d.demand_id}/pdf`, { filename: `Demand-${d.demand_number || d.demand_id}.pdf` })}
                        className="btn btn-outline"
                        style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        title="Download Demand Payment & Tax Details PDF"
                      >
                        <Download size={12} color="#2563eb" /> Demand PDF
                      </button>

                      {/* 2. Download Survey Report PDF (Invoice + Survey Report when invoiced) */}
                      {d.survey_id && (
                        <button
                          type="button"
                          onClick={() => downloadWithAuth(`/demands/${d.demand_id}/survey-pdf`, { filename: `${d.invoice_id ? `Invoice-${d.invoice_number || d.invoice_id}-Survey` : `Survey-${d.demand_number || d.demand_id}`}.pdf` })}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          title={d.invoice_id ? 'Download Invoice with Survey Report PDF' : 'Download Photographic Site Survey Report PDF'}
                        >
                          <Camera size={12} color="#6366f1" /> Survey PDF
                        </button>
                      )}

                      {/* 3. Generate Tax Invoice */}
                      {!d.invoice_id && (
                        <button
                          type="button"
                          onClick={() => handleGenerateInvoice(d.demand_id)}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#10b981', borderColor: '#10b981' }}
                          title="Generate Tax Invoice for this demand"
                        >
                          <FileText size={12} /> Auto-Invoice
                        </button>
                      )}

                      {/* 4. Download Invoice PDF */}
                      {d.invoice_id && (
                        <button
                          type="button"
                          onClick={() => downloadWithAuth(`/invoices/${d.invoice_id}/pdf`, { filename: `Invoice-${d.invoice_number || d.invoice_id}.pdf` })}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                          title={`Download Invoice #${d.invoice_number} PDF`}
                        >
                          <FileText size={12} color="#10b981" /> Inv PDF
                        </button>
                      )}

                      {/* 5. Dispatch Email */}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDemand(d);
                          setIsEmailModalOpen(true);
                        }}
                        className="btn btn-outline"
                        style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}
                        title="Send Demand, Survey & Invoice to Customer Email"
                      >
                        <Mail size={12} color="#f59e0b" /> Email
                      </button>

                      {/* 5b. Record Customer Payment Receipt */}
                      {d.status !== 'paid' && d.status !== 'cancelled' && (
                        <button
                          type="button"
                          onClick={() => openRecordPaymentModal(d)}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#0d9488', borderColor: '#99f6e4' }}
                          title="Record Customer Payment Receipt"
                        >
                          <CheckCircle2 size={12} color="#0d9488" /> Record Pay
                        </button>
                      )}

                      {/* 6. Cancel Demand */}
                      {d.status !== 'cancelled' && d.status !== 'paid' && (
                        <button
                          type="button"
                          onClick={() => openCancelDemandModal(d)}
                          className="btn btn-outline"
                          style={{ padding: '0.3rem 0.55rem', fontSize: '0.74rem', display: 'inline-flex', alignItems: 'center', gap: '0.25rem', color: '#ef4444', borderColor: '#fca5a5' }}
                          title="Cancel this demand"
                        >
                          Cancel
                        </button>
                      )}

                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Responsive Record Customer Payment Modal */}
      {payingDemand && (
        <Modal
          isOpen={!!payingDemand}
          onClose={() => setPayingDemand(null)}
          size="lg"
          title={
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <CheckCircle2 size={20} color="#0d9488" />
              <span>Record Customer Payment Receipt</span>
              <Badge variant="info">#{payingDemand.demand_number}</Badge>
            </div>
          }
        >
          <form onSubmit={submitRecordPayment}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Demand Financial Summary Strip */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: '0.75rem',
                background: 'var(--bg-secondary)',
                padding: '0.85rem 1rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
              }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Customer</div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {payingDemand.customer_name || activeProject?.client_name || 'Client'}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Demand Total</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {activeProject?.currency_symbol || '₹'} {Number(payingDemand.now_pay_amount || 0).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Already Paid</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#10b981' }}>
                    {activeProject?.currency_symbol || '₹'} {Number(payingDemand.paid_amount || 0).toLocaleString()}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Pending Balance</div>
                  <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#ef4444' }}>
                    {activeProject?.currency_symbol || '₹'} {Number(payingDemand.pending_balance_amount ?? payingDemand.now_pay_amount ?? 0).toLocaleString()}
                  </div>
                </div>
              </div>

              {/* Form Input Fields in Responsive Grid */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '1rem',
              }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Received Amount ({activeProject?.currency_symbol || '₹'}) *
                  </label>
                  <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                      type="number"
                      step="0.01"
                      required
                      className="form-input"
                      value={paymentForm.received_amount || ''}
                      onChange={(e) => setPaymentForm({ ...paymentForm, received_amount: Number(e.target.value) })}
                      style={{ flex: 1 }}
                    />
                    <button
                      type="button"
                      onClick={() => setPaymentForm({
                        ...paymentForm,
                        received_amount: Number(payingDemand.pending_balance_amount ?? payingDemand.now_pay_amount ?? 0),
                      })}
                      style={{
                        padding: '0.35rem 0.65rem',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        borderRadius: '6px',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-secondary)',
                        color: '#6366f1',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap',
                      }}
                      title="Set to full pending balance"
                    >
                      Pay Full
                    </button>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Payment Date *
                  </label>
                  <input
                    type="date"
                    required
                    className="form-input"
                    value={paymentForm.payment_date}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Payment Method *
                  </label>
                  <select
                    className="form-input"
                    value={paymentForm.payment_method}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_method: e.target.value })}
                  >
                    <option value="bank_transfer">Bank Transfer / NEFT / RTGS</option>
                    <option value="cheque">Cheque</option>
                    <option value="credit_card">Credit / Debit Card</option>
                    <option value="upi">UPI / Net Banking</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Reference / Cheque / UTR Number
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. UTR-982341 / CHQ-1029"
                    value={paymentForm.reference_number}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_number: e.target.value })}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Bank Name / Branch (Optional)
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. HDFC Bank, Emirates NBD"
                    value={paymentForm.bank_name}
                    onChange={(e) => setPaymentForm({ ...paymentForm, bank_name: e.target.value })}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                    Receipt Notes / Remarks
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Notes or milestone payment description"
                    value={paymentForm.notes}
                    onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem' }}>
                <Button type="button" variant="secondary" onClick={() => setPayingDemand(null)} disabled={isSubmittingPayment}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isSubmittingPayment} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', backgroundColor: '#0d9488' }}>
                  {isSubmittingPayment ? <RefreshCw size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}
                  <span>{isSubmittingPayment ? 'Processing...' : 'Record Payment & Issue Receipt'}</span>
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Responsive Cancel Demand Confirmation Modal */}
      {cancellingDemand && (
        <Modal
          isOpen={!!cancellingDemand}
          onClose={() => setCancellingDemand(null)}
          title={`Cancel Demand #${cancellingDemand.demand_number}`}
        >
          <form onSubmit={submitCancelDemand}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{
                padding: '0.85rem 1rem',
                backgroundColor: 'rgba(239, 68, 68, 0.08)',
                border: '1px solid rgba(239, 68, 68, 0.25)',
                borderRadius: '8px',
                color: '#dc2626',
                fontSize: '0.84rem',
              }}>
                <div style={{ fontWeight: 700, marginBottom: '0.25rem' }}>Confirm Demand Cancellation</div>
                Are you sure you want to cancel Demand <strong>#{cancellingDemand.demand_number}</strong> for amount{' '}
                <strong>{activeProject?.currency_symbol || '₹'} {Number(cancellingDemand.now_pay_amount || 0).toLocaleString()}</strong>?
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, marginBottom: '0.35rem', color: 'var(--text-primary)' }}>
                  Cancellation Reason *
                </label>
                <textarea
                  className="form-input"
                  rows={3}
                  required
                  placeholder="State the reason for cancelling this customer demand..."
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  style={{ width: '100%', resize: 'vertical' }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                <Button type="button" variant="secondary" onClick={() => setCancellingDemand(null)} disabled={isSubmittingCancel}>
                  Close
                </Button>
                <Button type="submit" variant="primary" disabled={isSubmittingCancel} style={{ backgroundColor: '#ef4444' }}>
                  {isSubmittingCancel ? 'Cancelling...' : 'Confirm Cancellation'}
                </Button>
              </div>
            </div>
          </form>
        </Modal>
      )}

      {/* Modals */}
      {isReceiptModalOpen && activeProject && (
        <DemandReceiptModal
          isOpen={isReceiptModalOpen}
          onClose={() => setIsReceiptModalOpen(false)}
          projectId={activeProject.project_id}
          customerId={activeProject.customer_id || 0}
          projectName={activeProject.project_name}
          customerName={activeProject.client_name || activeProject.customer_name || 'Client'}
          currencySymbol={activeProject.currency_symbol || 'INR'}
          onSuccess={() => fetchDemands()}
        />
      )}

      {isSurveyModalOpen && activeProject && (
        <DemandSurveyModal
          isOpen={isSurveyModalOpen}
          onClose={() => setIsSurveyModalOpen(false)}
          projectId={activeProject.project_id}
          customerId={activeProject.customer_id || 0}
          projectName={activeProject.project_name}
          customerName={activeProject.client_name || activeProject.customer_name || 'Client'}
          currencySymbol={activeProject.currency_symbol || 'INR'}
          onSuccess={() => fetchDemands()}
        />
      )}

      {isEmailModalOpen && selectedDemand && (
        <DemandEmailModal
          isOpen={isEmailModalOpen}
          onClose={() => setIsEmailModalOpen(false)}
          demand={selectedDemand}
          onSuccess={() => fetchDemands()}
        />
      )}

      {isPreviewModalOpen && previewDemandId && (
        <DemandLivePreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => {
            setIsPreviewModalOpen(false);
            setPreviewDemandId(null);
          }}
          demandId={previewDemandId}
        />
      )}
    </div>
  );
};
