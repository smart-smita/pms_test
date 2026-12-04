import React, { useState, useEffect, useCallback } from 'react';
import { apiRequest } from '../../../services/api';
import { downloadWithAuth } from '../../../utils/authenticatedDownload';
import { Modal } from '../../common/Modal';
import { Button } from '../../common/Button';
import { Badge } from '../../common/Badge';
import { LoadingSpinner } from '../../common/LoadingSpinner';
import { showSuccess, showError } from '../../../utils/toast';
import { DemandSurveyModal } from '../../demands/DemandSurveyModal';
import { DemandEmailModal } from '../../demands/DemandEmailModal';
import { InvoiceLivePreviewModal } from '../../invoices/InvoiceLivePreviewModal';
import { ReceiptLivePreviewModal } from '../../receipts/ReceiptLivePreviewModal';
import {
  Building2, Users, FileText, Layers, Receipt, Wallet, BookOpen, History,
  Plus, Trash2, Download, CheckCircle2, AlertCircle, FileSpreadsheet, Save, Camera, Mail, Eye
} from 'lucide-react';

interface CustomerAllocationWorkspaceModalProps {
  isOpen: boolean;
  onClose: () => void;
  projectId: number;
  projectCustomerId: number | null;
  currencySymbol?: string;
  onNavigate?: (page: string) => void;
  onRefreshParent: () => void;
}

interface SlabDraft {
  id?: number;
  slab_name: string;
  milestone_name?: string;
  mode: 'percentage' | 'fixed';
  percentage: number;
  fixed_amount: number;
  base_amount?: number;
  tax_amount?: number;
  discount_amount?: number;
  calculated_amount: number;
  due_date: string;
  trigger_type: 'milestone' | 'date' | 'manual';
  trigger_reference: string;
  is_invoiced?: number;
  invoice_id?: number;
  invoice_number?: string;
  status?: string;
}

type SubTab = 'overview' | 'quotations' | 'slabs' | 'demands_invoices' | 'receipts' | 'ledger' | 'history';

export const CustomerAllocationWorkspaceModal: React.FC<CustomerAllocationWorkspaceModalProps> = ({
  isOpen,
  onClose,
  projectId,
  projectCustomerId,
  currencySymbol = 'AED',
  onNavigate,
  onRefreshParent,
}) => {
  const [workspace, setWorkspace] = useState<any>(null);
  const [loading, setLoading] = useState(false);
  const [activeSubTab, setActiveSubTab] = useState<SubTab>('overview');
  const [submitting, setSubmitting] = useState(false);

  // Co-applicant form
  const [coAppForm, setCoAppForm] = useState({
    co_applicant_name: '',
    relationship: 'Co-Owner',
    contact_number: '',
    email: '',
    pan_number: '',
  });

  // Slabs builder
  const [slabMode, setSlabMode] = useState<'percentage' | 'fixed'>('percentage');
  const [slabsDraft, setSlabsDraft] = useState<SlabDraft[]>([]);
  const [isDemandModalOpen, setIsDemandModalOpen] = useState(false);
  const [previewInvoiceId, setPreviewInvoiceId] = useState<number | null>(null);
  const [previewReceiptId, setPreviewReceiptId] = useState<number | null>(null);
  const [emailDemand, setEmailDemand] = useState<any>(null);

  // Receipt creation inline form
  const [receiptForm, setReceiptForm] = useState({
    total_amount_received: '',
    receipt_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'bank_transfer',
    instrument_reference: '',
    bank_name: '',
    allocation_method: 'fifo' as 'fifo' | 'direct_invoice',
    target_invoice_id: '',
    remarks: '',
  });

  const fetchWorkspace = useCallback(async () => {
    if (!projectId || !projectCustomerId) return;
    setLoading(true);
    try {
      const res = await apiRequest<any>(`/projects/${projectId}/customers/${projectCustomerId}/workspace`);
      if (res.success && res.data) {
        setWorkspace(res.data);
        const existingSlabs = Array.isArray(res.data.slabs) ? res.data.slabs : [];
        if (existingSlabs.length > 0) {
          const isFixed = existingSlabs.some((s: any) => s.fixed_amount && Number(s.fixed_amount) > 0 && !s.percentage);
          setSlabMode(isFixed ? 'fixed' : 'percentage');
          setSlabsDraft(
            existingSlabs.map((s: any) => ({
              id: s.id,
              slab_name: s.slab_name || '',
              milestone_name: s.milestone_name || '',
              mode: s.fixed_amount && !s.percentage ? 'fixed' : 'percentage',
              percentage: Number(s.percentage || 0),
              fixed_amount: Number(s.fixed_amount || s.calculated_amount || 0),
              base_amount: s.base_amount != null ? Number(s.base_amount) : undefined,
              tax_amount: s.tax_amount != null ? Number(s.tax_amount) : undefined,
              discount_amount: s.discount_amount != null ? Number(s.discount_amount) : undefined,
              calculated_amount: Number(s.calculated_amount || 0),
              due_date: s.due_date ? String(s.due_date).split('T')[0] : '',
              trigger_type: (s.trigger_type || 'milestone') as any,
              trigger_reference: s.trigger_reference || '',
              is_invoiced: Number(s.is_invoiced || 0),
              invoice_id: s.invoice_id,
              invoice_number: s.invoice_number,
              status: s.status,
            }))
          );
        } else {
          setSlabMode('percentage');
          setSlabsDraft([
            { slab_name: 'Booking Advance', mode: 'percentage', percentage: 20, fixed_amount: 0, calculated_amount: 0, due_date: '', trigger_type: 'milestone', trigger_reference: '' },
            { slab_name: 'Execution Milestone', mode: 'percentage', percentage: 50, fixed_amount: 0, calculated_amount: 0, due_date: '', trigger_type: 'milestone', trigger_reference: '' },
            { slab_name: 'Completion & Handover', mode: 'percentage', percentage: 30, fixed_amount: 0, calculated_amount: 0, due_date: '', trigger_type: 'milestone', trigger_reference: '' },
          ]);
        }
      } else {
        showError(res.message || 'Failed to load customer workspace');
      }
    } catch (e: any) {
      showError(e.message || 'Error loading workspace');
    } finally {
      setLoading(false);
    }
  }, [projectId, projectCustomerId]);

  useEffect(() => {
    if (isOpen && projectCustomerId) {
      setActiveSubTab('overview');
      fetchWorkspace();
    }
  }, [isOpen, projectCustomerId, fetchWorkspace]);

  const customer = workspace?.customer;
  const summary = workspace?.summary || {};
  const quotations = workspace?.quotations || [];
  const demands = workspace?.demands || [];
  const invoices = workspace?.invoices || [];
  const receipts = workspace?.receipts || [];
  const coApplicants = workspace?.co_applicants || [];
  const ledger = workspace?.ledger || [];
  const history = workspace?.allocation_history || [];
  const cur = customer?.currency_code || customer?.currency_symbol || currencySymbol;

  const agreedTotal = Number(summary.total_agreement_value || customer?.agreement_value || 0);

  const fmt = (n: any) =>
    `${cur} ${Number(n || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  const handleAddCoApplicant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!coAppForm.co_applicant_name.trim()) {
      showError('Co-buyer name is required');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest(`/projects/customers/${projectCustomerId}/co-applicants`, {
        method: 'POST',
        body: JSON.stringify(coAppForm),
      });
      if (res.success) {
        showSuccess('Co-buyer / joint applicant added');
        setCoAppForm({ co_applicant_name: '', relationship: 'Co-Owner', contact_number: '', email: '', pan_number: '' });
        await fetchWorkspace();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to add co-buyer');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateQuotationForAllocation = () => {
    if (!customer) return;
    sessionStorage.setItem(
      'quotation_prefill',
      JSON.stringify({
        project_id: projectId,
        project_customer_id: projectCustomerId,
        allocation_id: customer.allocation_id,
        customer_id: customer.customer_id,
      })
    );
    onClose();
    if (onNavigate) {
      onNavigate('quotations/create');
    }
  };

  const slabPctSum = slabsDraft.reduce((s, r) => s + Number(r.percentage || 0), 0);
  const slabAmtSum = slabsDraft.reduce((s, r) => s + (slabMode === 'fixed' ? Number(r.fixed_amount || 0) : (agreedTotal * Number(r.percentage || 0)) / 100), 0);

  const handleSaveSlabs = async () => {
    if (slabsDraft.length === 0) {
      showError('Add at least one payment milestone slab.');
      return;
    }
    if (slabMode === 'percentage' && Math.abs(slabPctSum - 100) > 0.05) {
      showError(`Milestone percentages must total 100% (currently ${slabPctSum.toFixed(2)}%).`);
      return;
    }
    if (slabMode === 'fixed' && Math.abs(slabAmtSum - agreedTotal) > 0.05) {
      showError(`Fixed milestone amounts (${fmt(slabAmtSum)}) must equal Agreed Total (${fmt(agreedTotal)}).`);
      return;
    }

    setSubmitting(true);
    try {
      const payloadSlabs = slabsDraft.map((s) => ({
        id: s.id,
        slab_name: s.slab_name,
        milestone_name: s.milestone_name || s.slab_name,
        percentage: slabMode === 'percentage' ? Number(s.percentage) : undefined,
        fixed_amount: slabMode === 'fixed' ? Number(s.fixed_amount) : undefined,
        due_date: s.due_date || null,
        trigger_type: s.trigger_type,
        trigger_reference: s.trigger_reference || null,
      }));
      const res = await apiRequest(`/projects/${projectId}/customers/${projectCustomerId}/slabs`, {
        method: 'POST',
        body: JSON.stringify({ slabs: payloadSlabs }),
      });
      if (res.success) {
        showSuccess('Payment milestones saved cleanly');
        await fetchWorkspace();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to save milestones');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleGenerateSlabInvoice = async (slabId: number) => {
    setSubmitting(true);
    try {
      const res = await apiRequest(`/invoices/generate`, {
        method: 'POST',
        body: JSON.stringify({
          type: 'milestone',
          project_id: projectId,
          project_customer_id: projectCustomerId,
          allocation_id: customer?.allocation_id,
          slab_ids: [slabId],
        }),
      });
      if (res.success) {
        showSuccess('Milestone tax invoice generated');
        await fetchWorkspace();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to generate slab invoice');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRecordReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(receiptForm.total_amount_received || 0);
    if (amt <= 0) {
      showError('Receipt amount must be greater than zero');
      return;
    }
    if (receiptForm.allocation_method === 'direct_invoice' && !receiptForm.target_invoice_id) {
      showError('Select target invoice for direct allocation');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest('/receipts', {
        method: 'POST',
        body: JSON.stringify({
          project_id: projectId,
          project_customer_id: projectCustomerId,
          allocation_id: customer?.allocation_id,
          customer_id: customer?.customer_id,
          total_amount_received: amt,
          receipt_date: receiptForm.receipt_date,
          payment_mode: receiptForm.payment_mode,
          instrument_reference: receiptForm.instrument_reference || undefined,
          bank_name: receiptForm.bank_name || undefined,
          allocation_method: receiptForm.allocation_method,
          invoice_id: receiptForm.allocation_method === 'direct_invoice' ? Number(receiptForm.target_invoice_id) : undefined,
          remarks: receiptForm.remarks || undefined,
        }),
      });
      if (res.success) {
        showSuccess('Receipt voucher recorded & allocated cleanly');
        setReceiptForm({
          total_amount_received: '',
          receipt_date: new Date().toISOString().slice(0, 10),
          payment_mode: 'bank_transfer',
          instrument_reference: '',
          bank_name: '',
          allocation_method: 'fifo',
          target_invoice_id: '',
          remarks: '',
        });
        await fetchWorkspace();
        onRefreshParent();
      } else {
        showError(res.message || 'Failed to record receipt');
      }
    } catch (err: any) {
      showError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const tabs: { key: SubTab; label: string; icon: any }[] = [
    { key: 'overview', label: 'Customer Summary', icon: Users },
    { key: 'slabs', label: `Payment Slabs & Extra (${slabsDraft.length})`, icon: Layers },
    { key: 'demands_invoices', label: `Demands & Invoices (${demands.length + invoices.length})`, icon: Receipt },
    { key: 'receipts', label: `Payment Receipts (${receipts.length})`, icon: Wallet },
  ];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="2xl"
      title={
        customer ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
            <Building2 size={20} color="#6366f1" />
            <span style={{ fontWeight: 700 }}>
              {customer.customer_name} ({customer.customer_code})
            </span>
            <Badge variant="info">
              {customer.allocation_code || customer.unit_number} {customer.allocation_name ? `• ${customer.allocation_name}` : ''}
            </Badge>
          </div>
        ) : (
          'Customer Agreement Workspace'
        )
      }
    >
      <style>{`
        .customer-workspace-subtabs::-webkit-scrollbar {
          height: 4px;
        }
        .customer-workspace-subtabs::-webkit-scrollbar-thumb {
          background: rgba(99, 102, 241, 0.25);
          border-radius: 4px;
        }
      `}</style>
      {loading ? (
        <div style={{ padding: '3rem', textAlign: 'center' }}>
          <LoadingSpinner />
        </div>
      ) : !workspace ? (
        <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
          No agreement details available.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', maxHeight: '80vh', overflowY: 'auto', width: '100%', boxSizing: 'border-box' }}>
          {/* Summary KPI Strip & Quick Export Actions */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.65rem' }}>
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Agreed Value</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: 'var(--text-primary)' }}>{fmt(summary.total_agreement_value || agreedTotal)}</div>
            </div>
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Net Invoiced</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#3b82f6' }}>{fmt(summary.total_billed)}</div>
            </div>
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Paid / Collected</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#10b981' }}>{fmt(summary.grand_total_received)}</div>
            </div>
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Invoiced Outstanding</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: Number(summary.balance_outstanding) > 0 ? '#ef4444' : '#10b981' }}>
                {fmt(summary.balance_outstanding)}
              </div>
            </div>
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Unbilled Remaining</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#f59e0b' }}>{fmt(summary.unbilled_balance)}</div>
            </div>
            <div style={{ background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.3)', borderRadius: '8px', padding: '0.65rem 0.85rem' }}>
              <div style={{ fontSize: '0.72rem', color: '#6366f1', fontWeight: 600 }}>Total Balance Due</div>
              <div style={{ fontSize: '0.98rem', fontWeight: 800, color: '#4f46e5' }}>
                {fmt(summary.net_balance_due !== undefined ? summary.net_balance_due : Math.max(0, agreedTotal - Number(summary.grand_total_received || 0)))}
              </div>
            </div>
          </div>

          {/* Action Toolbar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Button variant="primary" onClick={handleCreateQuotationForAllocation}>
                <Plus size={14} /> New Quotation for Allocation
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadWithAuth(`/projects/${projectId}/customers/${projectCustomerId}/ledger/pdf`, { filename: `Ledger-${customer?.allocation_code || projectCustomerId}.pdf` })}
              >
                <Download size={14} /> Ledger PDF
              </Button>
              <Button
                variant="secondary"
                onClick={() => downloadWithAuth(`/projects/${projectId}/customers/${projectCustomerId}/ledger/excel`, { filename: `Ledger-${customer?.allocation_code || projectCustomerId}.xls` })}
              >
                <FileSpreadsheet size={14} /> Ledger Excel
              </Button>
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              {customer?.category_name || 'Allocation'} • {Number(customer?.quantity_or_size || customer?.allocated_area_sqft || 0).toLocaleString()} {customer?.unit_symbol || 'Unit'}
            </div>
          </div>

          {/* Sub-Tabs Strip (Responsive wrapping) */}
          <div
            className="customer-workspace-subtabs"
            style={{
              display: 'flex',
              gap: '0.4rem',
              borderBottom: '1px solid var(--border-color)',
              paddingBottom: '0.6rem',
              flexWrap: 'wrap',
              alignItems: 'center',
            }}
          >
            {tabs.map((t) => {
              const Icon = t.icon;
              const isAct = activeSubTab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setActiveSubTab(t.key)}
                  style={{
                    padding: '0.45rem 0.8rem',
                    borderRadius: '7px',
                    border: 'none',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.82rem',
                    fontWeight: 600,
                    background: isAct ? '#4f46e5' : 'var(--bg-secondary)',
                    color: isAct ? '#fff' : 'var(--text-secondary)',
                    flexShrink: 0,
                  }}
                >
                  <Icon size={14} /> {t.label}
                </button>
              );
            })}
          </div>

          {/* TAB 1: OVERVIEW & CO-BUYERS */}
          {activeSubTab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.9rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Commercial Agreement Breakdown</div>
                  <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', color: 'var(--text-secondary)' }}>
                    <div>Allocation Code: <strong style={{ color: 'var(--text-primary)' }}>{customer.allocation_code || customer.unit_number}</strong></div>
                    <div>Base Amount: <strong>{fmt(customer.base_amount || (customer.tax_amount ? Number(customer.agreement_value) - Number(customer.tax_amount) : customer.agreement_value))}</strong></div>
                    <div>Discount: <strong>- {fmt(customer.discount_amount || 0)}</strong></div>
                    <div>Tax ({Number(customer.tax_percentage || 0)}%): <strong style={{ color: Number(customer.tax_amount || 0) > 0 ? '#10b981' : 'inherit' }}>+ {fmt(customer.tax_amount || 0)}</strong></div>
                    <div>Agreed Total: <strong style={{ color: '#4f46e5', fontSize: '0.92rem' }}>{fmt(customer.agreement_value)}</strong></div>
                    <div>Booking Date: <strong>{customer.booking_date ? String(customer.booking_date).split('T')[0] : 'N/A'}</strong></div>
                    <div>Agreement Date: <strong>{customer.agreement_date ? String(customer.agreement_date).split('T')[0] : 'Pending'}</strong></div>
                  </div>
                </div>
                <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.9rem' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.5rem', color: 'var(--text-primary)' }}>Customer Contact & Portal Access</div>
                  <div style={{ fontSize: '0.82rem', display: 'flex', flexDirection: 'column', gap: '0.3rem', color: 'var(--text-secondary)' }}>
                    <div>Email: <strong>{customer.customer_email || '—'}</strong></div>
                    <div>Phone: <strong>{customer.customer_contact || '—'}</strong></div>
                    <div>Address: <strong>{customer.customer_address || '—'}</strong></div>
                    <div>Ownership Share: <strong>{customer.ownership_percentage || 100}%</strong></div>
                    <div>Remarks: <strong>{customer.remarks || '—'}</strong></div>
                  </div>
                </div>
              </div>

              {/* Co-Buyers Section */}
              <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.9rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.65rem', color: 'var(--text-primary)' }}>
                  Joint Owners / Co-Buyers ({coApplicants.length})
                </div>
                {coApplicants.length > 0 && (
                  <div style={{ overflowX: 'auto', marginBottom: '0.75rem' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                          <th style={{ padding: '0.4rem' }}>Name</th>
                          <th style={{ padding: '0.4rem' }}>Relationship</th>
                          <th style={{ padding: '0.4rem' }}>Contact</th>
                          <th style={{ padding: '0.4rem' }}>Email</th>
                          <th style={{ padding: '0.4rem' }}>ID / PAN</th>
                        </tr>
                      </thead>
                      <tbody>
                        {coApplicants.map((ca: any) => (
                          <tr key={ca.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '0.4rem', fontWeight: 600 }}>{ca.co_applicant_name}</td>
                            <td style={{ padding: '0.4rem' }}>{ca.relationship || 'Co-Owner'}</td>
                            <td style={{ padding: '0.4rem' }}>{ca.contact_number || '—'}</td>
                            <td style={{ padding: '0.4rem' }}>{ca.email || '—'}</td>
                            <td style={{ padding: '0.4rem' }}>{ca.id_number || ca.pan_number || '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <form onSubmit={handleAddCoApplicant} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.5rem', alignItems: 'end' }}>
                  <input
                    className="form-input"
                    placeholder="Co-buyer full name *"
                    value={coAppForm.co_applicant_name}
                    onChange={(e) => setCoAppForm({ ...coAppForm, co_applicant_name: e.target.value })}
                  />
                  <input
                    className="form-input"
                    placeholder="Relationship"
                    value={coAppForm.relationship}
                    onChange={(e) => setCoAppForm({ ...coAppForm, relationship: e.target.value })}
                  />
                  <input
                    className="form-input"
                    placeholder="Contact phone"
                    value={coAppForm.contact_number}
                    onChange={(e) => setCoAppForm({ ...coAppForm, contact_number: e.target.value })}
                  />
                  <input
                    className="form-input"
                    placeholder="Email"
                    value={coAppForm.email}
                    onChange={(e) => setCoAppForm({ ...coAppForm, email: e.target.value })}
                  />
                  <Button type="submit" variant="secondary" disabled={submitting}>
                    <Plus size={14} /> Add Co-Buyer
                  </Button>
                </form>
              </div>
            </div>
          )}

          {/* TAB 2: QUOTATIONS */}
          {activeSubTab === 'quotations' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {quotations.length === 0 ? (
                <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)', border: '1px dashed var(--border-color)', borderRadius: '8px' }}>
                  No customer quotations created for this allocation yet. Click <strong>New Quotation for Allocation</strong> above to create one.
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.55rem' }}>Code</th>
                      <th style={{ padding: '0.55rem' }}>Date</th>
                      <th style={{ padding: '0.55rem' }}>Type</th>
                      <th style={{ padding: '0.55rem', textAlign: 'right' }}>Total</th>
                      <th style={{ padding: '0.55rem' }}>Status</th>
                      <th style={{ padding: '0.55rem', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {quotations.map((q: any) => (
                      <tr key={q.quotation_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.55rem', fontWeight: 700, color: '#6366f1' }}>{q.quotation_code}</td>
                        <td style={{ padding: '0.55rem' }}>{q.quotation_date ? String(q.quotation_date).split('T')[0] : 'N/A'}</td>
                        <td style={{ padding: '0.55rem', textTransform: 'capitalize' }}>{q.quotation_type}</td>
                        <td style={{ padding: '0.55rem', textAlign: 'right', fontWeight: 600 }}>{fmt(q.total_amount)}</td>
                        <td style={{ padding: '0.55rem' }}>
                          <Badge variant={q.status === 'approved' ? 'success' : q.status === 'rejected' ? 'danger' : 'warning'}>{q.status}</Badge>
                        </td>
                        <td style={{ padding: '0.55rem', textAlign: 'right', display: 'flex', justifyContent: 'flex-end', gap: '0.4rem' }}>
                          <Button variant="secondary" onClick={() => downloadWithAuth(`/quotations/${q.quotation_id}/pdf`, { filename: `Quotation-${q.quotation_code}.pdf`, openInNewTab: true })}>
                            <Download size={13} /> PDF
                          </Button>
                          {onNavigate && (
                            <Button variant="secondary" onClick={() => { onClose(); onNavigate(`quotations/view/${q.quotation_id}`); }}>
                              View
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          )}

          {/* TAB 3: PAYMENT MILESTONES / SLABS */}
          {activeSubTab === 'slabs' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', background: 'var(--bg-secondary)', padding: '0.65rem 0.9rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
                <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                  <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>Mode:</span>
                  <button
                    type="button"
                    onClick={() => setSlabMode('percentage')}
                    style={{
                      padding: '0.3rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: slabMode === 'percentage' ? '#4f46e5' : 'var(--bg-card)',
                      color: slabMode === 'percentage' ? '#fff' : 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Percentage (%)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSlabMode('fixed')}
                    style={{
                      padding: '0.3rem 0.65rem',
                      borderRadius: '6px',
                      border: '1px solid var(--border-color)',
                      background: slabMode === 'fixed' ? '#4f46e5' : 'var(--bg-card)',
                      color: slabMode === 'fixed' ? '#fff' : 'var(--text-secondary)',
                      fontSize: '0.78rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Fixed Amount ({cur})
                  </button>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', fontSize: '0.82rem' }}>
                  {slabMode === 'percentage' ? (
                    <span style={{ fontWeight: 700, color: Math.abs(slabPctSum - 100) <= 0.05 ? '#10b981' : '#ef4444' }}>
                      {Math.abs(slabPctSum - 100) <= 0.05 ? <CheckCircle2 size={14} style={{ verticalAlign: 'middle' }} /> : <AlertCircle size={14} style={{ verticalAlign: 'middle' }} />} Total: {slabPctSum.toFixed(2)}% / 100%
                    </span>
                  ) : (
                    <span style={{ fontWeight: 700, color: Math.abs(slabAmtSum - agreedTotal) <= 0.05 ? '#10b981' : '#ef4444' }}>
                      Total: {fmt(slabAmtSum)} / {fmt(agreedTotal)}
                    </span>
                  )}
                  <Button
                    variant="secondary"
                    onClick={() => setSlabsDraft([...slabsDraft, { slab_name: '', mode: slabMode, percentage: 0, fixed_amount: 0, calculated_amount: 0, due_date: '', trigger_type: 'milestone', trigger_reference: '' }])}
                  >
                    <Plus size={13} /> Add Slab
                  </Button>
                  <Button variant="primary" onClick={handleSaveSlabs} disabled={submitting}>
                    <Save size={13} /> Save Milestones
                  </Button>
                </div>
              </div>

              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '960px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.45rem' }}>Milestone Name</th>
                      <th style={{ padding: '0.45rem', width: '100px' }}>{slabMode === 'percentage' ? 'Share (%)' : `Fixed (${cur})`}</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Base Amount</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Tax ({Number(customer?.tax_percentage || 0)}%)</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Milestone Total ({cur})</th>
                      <th style={{ padding: '0.45rem' }}>Trigger</th>
                      <th style={{ padding: '0.45rem' }}>Due Date</th>
                      <th style={{ padding: '0.45rem' }}>Status</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {slabsDraft.map((s, idx) => {
                      const isLocked = Number(s.is_invoiced) === 1;
                      const baseSubtotal = Number(customer?.base_amount || (customer?.tax_amount ? Number(customer.agreement_value) - Number(customer.tax_amount) : agreedTotal));
                      const customerTaxPct = Number(customer?.tax_percentage || 0);

                      const calcAmt = slabMode === 'percentage' ? (agreedTotal * Number(s.percentage || 0)) / 100 : Number(s.fixed_amount || 0);
                      const slabBaseAmt = s.base_amount != null
                        ? Number(s.base_amount)
                        : (slabMode === 'percentage'
                            ? (baseSubtotal * Number(s.percentage || 0)) / 100
                            : (customerTaxPct > 0 ? calcAmt / (1 + customerTaxPct / 100) : calcAmt));
                      const slabTaxAmt = s.tax_amount != null ? Number(s.tax_amount) : Math.max(0, calcAmt - slabBaseAmt);

                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.4rem' }}>
                            <input
                              className="form-input"
                              disabled={isLocked}
                              value={s.slab_name}
                              onChange={(e) => {
                                const next = [...slabsDraft];
                                next[idx].slab_name = e.target.value;
                                setSlabsDraft(next);
                              }}
                              placeholder="Milestone stage..."
                            />
                          </td>
                          <td style={{ padding: '0.4rem' }}>
                            {slabMode === 'percentage' ? (
                              <input
                                type="number"
                                step="0.01"
                                className="form-input"
                                disabled={isLocked}
                                value={s.percentage}
                                onChange={(e) => {
                                  const next = [...slabsDraft];
                                  next[idx].percentage = Number(e.target.value);
                                  setSlabsDraft(next);
                                }}
                              />
                            ) : (
                              <input
                                type="number"
                                step="0.01"
                                className="form-input"
                                disabled={isLocked}
                                value={s.fixed_amount}
                                onChange={(e) => {
                                  const next = [...slabsDraft];
                                  next[idx].fixed_amount = Number(e.target.value);
                                  setSlabsDraft(next);
                                }}
                              />
                            )}
                          </td>
                          <td style={{ padding: '0.4rem', textAlign: 'right', color: 'var(--text-secondary)' }}>{fmt(slabBaseAmt)}</td>
                          <td style={{ padding: '0.4rem', textAlign: 'right', color: slabTaxAmt > 0 ? '#10b981' : 'var(--text-secondary)', fontWeight: 600 }}>
                            {slabTaxAmt > 0 ? `+ ${fmt(slabTaxAmt)}` : '—'}
                          </td>
                          <td style={{ padding: '0.4rem', textAlign: 'right', fontWeight: 700, color: '#4f46e5' }}>{fmt(calcAmt)}</td>
                          <td style={{ padding: '0.4rem' }}>
                            <select
                              className="form-input"
                              disabled={isLocked}
                              value={s.trigger_type}
                              onChange={(e) => {
                                const next = [...slabsDraft];
                                next[idx].trigger_type = e.target.value as any;
                                setSlabsDraft(next);
                              }}
                            >
                              <option value="milestone">Work Milestone</option>
                              <option value="date">Due Date</option>
                              <option value="manual">Manual Trigger</option>
                            </select>
                          </td>
                          <td style={{ padding: '0.4rem' }}>
                            <input
                              type="date"
                              className="form-input"
                              disabled={isLocked}
                              value={s.due_date || ''}
                              onChange={(e) => {
                                const next = [...slabsDraft];
                                next[idx].due_date = e.target.value;
                                setSlabsDraft(next);
                              }}
                            />
                          </td>
                          <td style={{ padding: '0.4rem' }}>
                            <Badge variant={s.status === 'paid' ? 'success' : isLocked ? 'info' : 'secondary'}>
                              {s.invoice_number ? `${s.status || 'billed'} (${s.invoice_number})` : 'pending'}
                            </Badge>
                          </td>
                          <td style={{ padding: '0.4rem', textAlign: 'right' }}>
                            {s.id && !isLocked && (
                              <Button variant="primary" onClick={() => handleGenerateSlabInvoice(s.id!)} disabled={submitting}>
                                Generate Invoice
                              </Button>
                            )}
                            {!isLocked && (
                              <button
                                type="button"
                                onClick={() => setSlabsDraft(slabsDraft.filter((_, i) => i !== idx))}
                                style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', marginLeft: '0.4rem' }}
                                title="Remove unbilled slab"
                              >
                                <Trash2 size={14} />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 4: DEMANDS & INVOICES */}
          {activeSubTab === 'demands_invoices' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                <h4 style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-primary)' }}>Customer Demands ({demands.length})</h4>
                <Button variant="primary" onClick={() => setIsDemandModalOpen(true)}>
                  <Plus size={14} /> Raise Completed Work Demand
                </Button>
              </div>
              <div>
                {demands.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.75rem', border: '1px dashed var(--border-color)', borderRadius: '6px' }}>No demands raised for this allocation yet. Click <strong>Raise Completed Work Demand</strong> above to bill completed work.</div>
                ) : (
                  <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                    <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                          <th style={{ padding: '0.45rem' }}>Demand #</th>
                          <th style={{ padding: '0.45rem' }}>Type</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>Now Pay</th>
                          <th style={{ padding: '0.45rem' }}>Status</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {demands.map((d: any) => (
                          <tr key={d.demand_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '0.45rem', fontWeight: 700 }}>{d.demand_number}</td>
                            <td style={{ padding: '0.45rem' }}>{d.demand_type}</td>
                            <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 600 }}>{fmt(d.now_pay_amount)}</td>
                            <td style={{ padding: '0.45rem' }}><Badge variant={d.status === 'paid' ? 'success' : 'warning'}>{d.status}</Badge></td>
                            <td style={{ padding: '0.45rem', textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                              <Button variant="secondary" onClick={() => downloadWithAuth(`/demands/${d.demand_id}/pdf`, { filename: `${d.invoice_id ? `Invoice-${d.invoice_number || d.invoice_id}` : `Demand-${d.demand_number}`}.pdf`, openInNewTab: true })}>
                                <Download size={12} /> {d.invoice_id ? 'Demand PDF (Inv)' : 'Demand PDF'}
                              </Button>
                              {d.survey_id && (
                                <Button variant="secondary" onClick={() => downloadWithAuth(`/demands/${d.demand_id}/survey-pdf`, { filename: `Invoice-Survey-${d.demand_number}.pdf`, openInNewTab: true })}>
                                  <Camera size={12} /> Survey PDF
                                </Button>
                              )}
                              <Button variant="secondary" onClick={() => setEmailDemand(d)} title="Send Demand / Survey / Invoice to Customer Email">
                                <Mail size={12} /> Email
                              </Button>
                              {!d.invoice_id && d.status !== 'cancelled' && (
                                <Button
                                  variant="primary"
                                  onClick={async () => {
                                    const res = await apiRequest(`/demands/${d.demand_id}/generate-invoice`, { method: 'POST' });
                                    if (res.success) { showSuccess('Invoice generated from demand'); fetchWorkspace(); onRefreshParent(); }
                                    else showError(res.message || 'Failed');
                                  }}
                                >
                                  Convert to Invoice
                                </Button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div>
                <h4 style={{ margin: '0 0 0.5rem 0', fontSize: '0.88rem', color: 'var(--text-primary)' }}>Customer Invoices ({invoices.length})</h4>
                {invoices.length === 0 ? (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', padding: '0.75rem', border: '1px dashed var(--border-color)', borderRadius: '6px' }}>No invoices generated yet.</div>
                ) : (
                  <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                    <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                          <th style={{ padding: '0.45rem' }}>Invoice #</th>
                          <th style={{ padding: '0.45rem' }}>Date</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>Total</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>Paid</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>Balance</th>
                          <th style={{ padding: '0.45rem' }}>Status</th>
                          <th style={{ padding: '0.45rem', textAlign: 'right' }}>PDF</th>
                        </tr>
                      </thead>
                      <tbody>
                        {invoices.map((inv: any) => {
                          const bal = Math.max(0, Number(inv.total_amount || 0) - Number(inv.paid_amount || 0));
                          return (
                            <tr key={inv.invoice_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                              <td style={{ padding: '0.45rem', fontWeight: 700, color: '#4f46e5' }}>{inv.invoice_number}</td>
                              <td style={{ padding: '0.45rem' }}>{inv.invoice_date ? String(inv.invoice_date).split('T')[0] : 'N/A'}</td>
                              <td style={{ padding: '0.45rem', textAlign: 'right' }}>{fmt(inv.total_amount)}</td>
                              <td style={{ padding: '0.45rem', textAlign: 'right', color: '#10b981' }}>{fmt(inv.paid_amount || 0)}</td>
                              <td style={{ padding: '0.45rem', textAlign: 'right', color: bal > 0 ? '#ef4444' : '#10b981' }}>{fmt(bal)}</td>
                              <td style={{ padding: '0.45rem' }}><Badge variant={inv.status === 'paid' ? 'success' : 'warning'}>{inv.status}</Badge></td>
                              <td style={{ padding: '0.45rem', textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                <Button variant="secondary" onClick={() => setPreviewInvoiceId(Number(inv.invoice_id))} title="Preview & Download with Invoice Template">
                                  <Eye size={12} /> Preview &amp; PDF
                                </Button>
                                <Button
                                  variant="secondary"
                                  onClick={async () => {
                                    const res = await apiRequest(`/invoices/${inv.invoice_id}/send-email`, { method: 'POST', body: JSON.stringify({}) });
                                    if (res.success) showSuccess(`Invoice ${inv.invoice_number} emailed to customer`);
                                    else showError(res.message || 'Failed to email invoice');
                                  }}
                                  title="Send Invoice PDF to Customer Email"
                                >
                                  <Mail size={12} /> Email
                                </Button>
                                {bal > 0 && inv.status !== 'cancelled' && (
                                  <Button
                                    variant="primary"
                                    onClick={() => {
                                      setReceiptForm((prev) => ({
                                        ...prev,
                                        total_amount_received: String(bal.toFixed(2)),
                                        allocation_method: 'direct_invoice',
                                        target_invoice_id: String(inv.invoice_id),
                                      }));
                                      setActiveSubTab('receipts');
                                    }}
                                  >
                                    <Wallet size={12} /> Receipt
                                  </Button>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 5: RECEIPTS */}
          {activeSubTab === 'receipts' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <form onSubmit={handleRecordReceipt} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.9rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '0.6rem', alignItems: 'end' }}>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Amount ({cur}) *</label>
                  <input type="number" step="0.01" className="form-input" required value={receiptForm.total_amount_received} onChange={(e) => setReceiptForm({ ...receiptForm, total_amount_received: e.target.value })} placeholder="0.00" />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Receipt Date *</label>
                  <input type="date" className="form-input" required value={receiptForm.receipt_date} onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })} />
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Mode</label>
                  <select className="form-input" value={receiptForm.payment_mode} onChange={(e) => setReceiptForm({ ...receiptForm, payment_mode: e.target.value })}>
                    <option value="bank_transfer">Bank Transfer / NEFT</option>
                    <option value="cheque">Cheque</option>
                    <option value="upi">UPI / Instant</option>
                    <option value="cash">Cash</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Allocation Method</label>
                  <select className="form-input" value={receiptForm.allocation_method} onChange={(e) => setReceiptForm({ ...receiptForm, allocation_method: e.target.value as any })}>
                    <option value="fifo">FIFO (Customer Slabs/Invoices)</option>
                    <option value="direct_invoice">Specific Invoice</option>
                  </select>
                </div>
                {receiptForm.allocation_method === 'direct_invoice' && (
                  <div>
                    <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Target Invoice</label>
                    <select className="form-input" value={receiptForm.target_invoice_id} onChange={(e) => setReceiptForm({ ...receiptForm, target_invoice_id: e.target.value })}>
                      <option value="">Select Invoice...</option>
                      {invoices.filter((i: any) => i.status !== 'cancelled' && i.status !== 'paid').map((i: any) => (
                        <option key={i.invoice_id} value={i.invoice_id}>{i.invoice_number} ({fmt(i.total_amount)})</option>
                      ))}
                    </select>
                  </div>
                )}
                <div>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600 }}>Reference / UTR</label>
                  <input className="form-input" value={receiptForm.instrument_reference} onChange={(e) => setReceiptForm({ ...receiptForm, instrument_reference: e.target.value })} placeholder="UTR / Chq #" />
                </div>
                <Button type="submit" variant="primary" disabled={submitting}>
                  <Plus size={14} /> Record Receipt
                </Button>
              </form>

              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.45rem' }}>Receipt #</th>
                      <th style={{ padding: '0.45rem' }}>Date</th>
                      <th style={{ padding: '0.45rem' }}>Mode & Ref</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Amount</th>
                      <th style={{ padding: '0.45rem' }}>Status</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Voucher PDF</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receipts.map((r: any) => (
                      <tr key={r.receipt_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.45rem', fontWeight: 700, color: '#10b981' }}>{r.receipt_number}</td>
                        <td style={{ padding: '0.45rem' }}>{r.receipt_date ? String(r.receipt_date).split('T')[0] : 'N/A'}</td>
                        <td style={{ padding: '0.45rem' }}>{r.payment_mode} {r.instrument_reference ? `(${r.instrument_reference})` : ''}</td>
                        <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 600 }}>{fmt(r.total_amount_received)}</td>
                        <td style={{ padding: '0.45rem' }}>
                          <Badge variant={r.is_cancelled ? 'danger' : 'success'}>{r.is_cancelled ? 'Cancelled' : (r.clearance_status || 'realised')}</Badge>
                        </td>
                        <td style={{ padding: '0.45rem', textAlign: 'right', display: 'flex', gap: '0.35rem', justifyContent: 'flex-end' }}>
                          <Button variant="secondary" onClick={() => setPreviewReceiptId(Number(r.receipt_id))} title="Preview & Download Receipt with Selected Template">
                            <Eye size={12} /> Preview &amp; PDF
                          </Button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 6: RUNNING FINANCIAL LEDGER */}
          {activeSubTab === 'ledger' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1px solid var(--border-color)', borderRadius: '8px' }}>
                <table style={{ width: '100%', minWidth: '700px', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-muted)' }}>
                      <th style={{ padding: '0.45rem' }}>Date</th>
                      <th style={{ padding: '0.45rem' }}>Reference</th>
                      <th style={{ padding: '0.45rem' }}>Type</th>
                      <th style={{ padding: '0.45rem' }}>Particulars</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Debit (+)</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Credit (-)</th>
                      <th style={{ padding: '0.45rem', textAlign: 'right' }}>Balance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.length === 0 ? (
                      <tr><td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>No financial transactions posted yet.</td></tr>
                    ) : (
                      ledger.map((l: any, idx: number) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                          <td style={{ padding: '0.45rem' }}>{l.entry_date ? String(l.entry_date).split('T')[0] : '—'}</td>
                          <td style={{ padding: '0.45rem', fontWeight: 600 }}>{l.reference_no}</td>
                          <td style={{ padding: '0.45rem' }}><Badge variant={l.debit > 0 ? 'warning' : 'success'}>{l.entry_type}</Badge></td>
                          <td style={{ padding: '0.45rem', color: 'var(--text-secondary)' }}>{l.particulars}</td>
                          <td style={{ padding: '0.45rem', textAlign: 'right' }}>{l.debit > 0 ? fmt(l.debit) : '—'}</td>
                          <td style={{ padding: '0.45rem', textAlign: 'right', color: '#10b981' }}>{l.credit > 0 ? fmt(l.credit) : '—'}</td>
                          <td style={{ padding: '0.45rem', textAlign: 'right', fontWeight: 700 }}>{fmt(l.running_balance)}</td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: OWNERSHIP HISTORY */}
          {activeSubTab === 'history' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {history.map((h: any) => (
                <div key={h.id} style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '0.75rem', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>{h.customer_name} ({h.customer_code})</strong>
                    <div style={{ color: 'var(--text-secondary)', fontSize: '0.76rem' }}>
                      Agreed: {fmt(h.agreement_value)} • Booked: {h.booking_date ? String(h.booking_date).split('T')[0] : '—'}
                      {h.transfer_reason && ` • Note: ${h.transfer_reason}`}
                    </div>
                  </div>
                  <Badge variant={h.status === 'active' || h.status === 'booked' ? 'success' : h.status === 'transferred' ? 'info' : 'danger'}>
                    {h.status}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {isDemandModalOpen && customer && (
        <DemandSurveyModal
          isOpen={isDemandModalOpen}
          onClose={() => setIsDemandModalOpen(false)}
          projectId={projectId}
          customerId={Number(customer.customer_id)}
          quotationId={customer.quotation_id ? Number(customer.quotation_id) : undefined}
          currencySymbol={cur}
          taxPercentage={customer.tax_percentage !== undefined ? Number(customer.tax_percentage) : undefined}
          onSuccess={() => {
            setIsDemandModalOpen(false);
            fetchWorkspace();
            onRefreshParent();
          }}
        />
      )}

      {previewInvoiceId && (
        <InvoiceLivePreviewModal
          isOpen={Boolean(previewInvoiceId)}
          onClose={() => setPreviewInvoiceId(null)}
          invoiceId={previewInvoiceId}
        />
      )}

      {previewReceiptId && (
        <ReceiptLivePreviewModal
          isOpen={Boolean(previewReceiptId)}
          onClose={() => setPreviewReceiptId(null)}
          receiptId={previewReceiptId}
        />
      )}

      {emailDemand && (
        <DemandEmailModal
          isOpen={Boolean(emailDemand)}
          onClose={() => setEmailDemand(null)}
          demand={emailDemand}
          onSuccess={() => {
            setEmailDemand(null);
            fetchWorkspace();
          }}
        />
      )}
    </Modal>
  );
};

