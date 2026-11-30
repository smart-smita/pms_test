import React, { useEffect, useState } from 'react';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { apiRequest } from '../services/api';
import { Plus, Eye, XCircle, RefreshCw, FileText } from 'lucide-react';
import { SearchableSelect } from '../components/forms/SearchableSelect';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import { ReceiptLivePreviewModal } from '../components/receipts/ReceiptLivePreviewModal';

interface ReceiptRow {
  receipt_id: number;
  receipt_number: string;
  project_id: number;
  project_name?: string;
  customer_name?: string;
  receipt_date: string;
  payment_mode: string;
  instrument_reference: string;
  bank_name: string;
  total_amount_received: number;
  allocated_amount: number;
  unallocated_amount: number;
  is_cancelled: boolean | number;
  cancellation_reason?: string;
  clearance_status: string;
  remarks?: string;
  allocations?: any[];
}

export const Receipts: React.FC<{ projectId?: number; hideHeader?: boolean }> = ({ projectId, hideHeader = false }) => {
  const { hasPermission } = useAuth();
  const { moduleFilter } = useModuleFilter();

  const [receipts, setReceipts] = useState<ReceiptRow[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [paymentModes, setPaymentModes] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string>(projectId ? String(projectId) : '');

  // Modals
  const [isRecordModalOpen, setIsRecordModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [previewReceiptId, setPreviewReceiptId] = useState<number | null>(null);
  const [isPreviewModalOpen, setIsPreviewModalOpen] = useState(false);

  const [selectedReceipt, setSelectedReceipt] = useState<ReceiptRow | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    project_id: projectId ? String(projectId) : '',
    customer_id: '',
    project_customer_id: '',
    allocation_id: '',
    total_amount_received: '',
    receipt_date: new Date().toISOString().slice(0, 10),
    payment_mode: 'BANK_TRANSFER',
    instrument_reference: '',
    bank_name: '',
    allocation_method: 'fifo',
    remarks: '',
  });
  const [projectAllocations, setProjectAllocations] = useState<any[]>([]);

  useEffect(() => {
    fetchMasters();
  }, []);

  useEffect(() => {
    fetchReceipts();
  }, [selectedProjectId, projectId]);

  useEffect(() => {
    if (!formData.project_id) {
      setProjectAllocations([]);
      return;
    }
    const sp = projects.find((p: any) => String(p.project_id) === String(formData.project_id));
    if (sp?.customer_management_type === 'multiple_customers') {
      apiRequest<any[]>(`/projects/${formData.project_id}/allocations`)
        .then((res) => {
          if (res.success && Array.isArray(res.data)) {
            setProjectAllocations(res.data.filter((a: any) => a.project_customer_id && a.customer_id));
          } else {
            setProjectAllocations([]);
          }
        })
        .catch(() => setProjectAllocations([]));
    } else {
      setProjectAllocations([]);
    }
  }, [formData.project_id, projects]);

  const fetchMasters = async () => {
    try {
      const [projRes, modesRes] = await Promise.all([
        apiRequest<any[]>('/projects'),
        apiRequest<any[]>('/masters/payment-modes').catch(() => ({ success: true, data: [] })),
      ]);
      if (projRes.success && projRes.data) {
        setProjects(projRes.data);
      }
      if (modesRes.success && modesRes.data && modesRes.data.length > 0) {
        setPaymentModes(modesRes.data);
      } else {
        setPaymentModes([
          { mode_code: 'BANK_TRANSFER', mode_name: 'Bank Transfer' },
          { mode_code: 'UPI', mode_name: 'UPI' },
          { mode_code: 'CHEQUE', mode_name: 'Cheque' },
          { mode_code: 'CASH', mode_name: 'Cash' },
          { mode_code: 'CREDIT_CARD', mode_name: 'Credit Card' },
        ]);
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchReceipts = async () => {
    setIsLoading(true);
    try {
      const pId = projectId || (selectedProjectId ? Number(selectedProjectId) : undefined);
      const url = pId ? `/receipts?project_id=${pId}` : '/receipts';
      const res = await apiRequest<ReceiptRow[]>(url);
      if (res.success && res.data) {
        setReceipts(res.data);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to fetch receipts');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.project_id) {
      showError('Please select a project');
      return;
    }
    const sp = projects.find((p: any) => String(p.project_id) === String(formData.project_id));
    if (sp?.customer_management_type === 'multiple_customers' && !formData.project_customer_id) {
      showError('Please select a Customer / Allocation Agreement for this Multi-Customer project');
      return;
    }
    const amt = parseFloat(formData.total_amount_received);
    if (isNaN(amt) || amt <= 0) {
      showError('Please enter a valid receipt amount');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest('/receipts', {
        method: 'POST',
        body: JSON.stringify({
          project_id: Number(formData.project_id),
          customer_id: formData.customer_id ? Number(formData.customer_id) : undefined,
          project_customer_id: formData.project_customer_id ? Number(formData.project_customer_id) : undefined,
          allocation_id: formData.allocation_id ? Number(formData.allocation_id) : undefined,
          total_amount_received: amt,
          receipt_date: formData.receipt_date,
          payment_mode: formData.payment_mode,
          instrument_reference: formData.instrument_reference || 'DIRECT',
          bank_name: formData.bank_name || undefined,
          allocation_method: formData.allocation_method,
          remarks: formData.remarks || undefined,
        }),
      });

      if (res.success) {
        showSuccess('Receipt recorded and allocated successfully');
        setIsRecordModalOpen(false);
        setFormData({
          project_id: projectId ? String(projectId) : '',
          customer_id: '',
          project_customer_id: '',
          allocation_id: '',
          total_amount_received: '',
          receipt_date: new Date().toISOString().slice(0, 10),
          payment_mode: 'BANK_TRANSFER',
          instrument_reference: '',
          bank_name: '',
          allocation_method: 'fifo',
          remarks: '',
        });
        fetchReceipts();
      } else {
        showError(res.message || 'Failed to create receipt');
      }
    } catch (err: any) {
      showError(err.message || 'Error creating receipt');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCancelReceipt = async () => {
    if (!selectedReceipt) return;
    if (!cancelReason.trim()) {
      showError('Cancellation reason is required');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiRequest(`/receipts/${selectedReceipt.receipt_id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason: cancelReason }),
      });
      if (res.success) {
        showSuccess('Receipt cancelled and balances reversed');
        setIsCancelModalOpen(false);
        setSelectedReceipt(null);
        setCancelReason('');
        fetchReceipts();
      } else {
        showError(res.message || 'Failed to cancel receipt');
      }
    } catch (err: any) {
      showError(err.message || 'Error cancelling receipt');
    } finally {
      setIsSubmitting(false);
    }
  };

  const viewReceiptDetails = async (rcp: ReceiptRow) => {
    try {
      const res = await apiRequest<ReceiptRow>(`/receipts/${rcp.receipt_id}`);
      if (res.success && res.data) {
        setSelectedReceipt(res.data);
        setIsViewModalOpen(true);
      }
    } catch (err: any) {
      showError(err.message || 'Failed to load details');
    }
  };

  const columns: Column<ReceiptRow>[] = [
    {
      header: 'Receipt #',
      accessor: (r) => (
        <span style={{ fontWeight: 600, color: '#6366f1' }}>{r.receipt_number}</span>
      ),
    },
    ...(!projectId
      ? [
        {
          header: 'Project',
          accessor: (r: ReceiptRow) => (
            <div>
              <div style={{ fontWeight: 600 }}>{r.project_name || `Project #${r.project_id}`}</div>
              {r.customer_name && <small style={{ color: 'var(--text-secondary)' }}>{r.customer_name}</small>}
            </div>
          ),
        },
      ]
      : []),
    {
      header: 'Date',
      accessor: (r) => (r.receipt_date ? new Date(r.receipt_date).toLocaleDateString() : '-'),
    },
    {
      header: 'Mode',
      accessor: (r) => <Badge variant="neutral">{r.payment_mode}</Badge>,
    },
    {
      header: 'Received',
      accessor: (r) => (
        <span style={{ fontWeight: 700 }}>
          {Number(r.total_amount_received).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      header: 'Allocated',
      accessor: (r) => (
        <span style={{ color: '#10b981', fontWeight: 600 }}>
          {Number(r.allocated_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      header: 'Unallocated',
      accessor: (r) => {
        const unalloc = Number(r.unallocated_amount || 0);
        return unalloc > 0 ? (
          <span style={{ color: '#f59e0b', fontWeight: 600 }}>
            {unalloc.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </span>
        ) : (
          <span style={{ color: 'var(--text-muted)' }}>0.00</span>
        );
      },
    },
    {
      header: 'Status',
      accessor: (r) => {
        if (r.is_cancelled) return <Badge variant="danger">Cancelled</Badge>;
        return <Badge variant="success">Realised</Badge>;
      },
    },
    {
      header: 'Actions',
      accessor: (r) => (
        <div style={{ display: 'flex', gap: '0.4rem' }}>
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setPreviewReceiptId(r.receipt_id);
              setIsPreviewModalOpen(true);
            }}
            title="Live Preview Voucher with Country Design"
            style={{ color: '#059669', borderColor: '#059669' }}
          >
            <FileText size={15} />
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() => viewReceiptDetails(r)}
            title="View Allocations"
          >
            <Eye size={15} />
          </Button>
          {!r.is_cancelled && hasPermission('invoices', 'update') && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setSelectedReceipt(r);
                setCancelReason('');
                setIsCancelModalOpen(true);
              }}
              title="Cancel & Reverse Receipt"
              style={{ color: '#ef4444', borderColor: '#ef4444' }}
            >
              <XCircle size={15} />
            </Button>
          )}
        </div>
      ),
    },
  ];

  return (
    <div style={{ padding: hideHeader ? '0' : '1.5rem', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {!hideHeader && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h1 style={{ fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>
              {moduleFilter === 'discipline' ? 'Discipline Receipts & Payment Allocations' : 'Receipts & Allocations'}
            </h1>
            <p style={{ color: 'var(--text-secondary)', margin: '0.25rem 0 0' }}>
              {moduleFilter === 'discipline'
                ? 'Track customer receipts, automatic FIFO slab allocation, and unallocated advances for discipline billing'
                : 'Track customer payments, automatic FIFO slab allocation, and unallocated advances'}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
            {!projectId && (
              <div style={{ width: '220px' }}>
                <SearchableSelect
                  options={[
                    { value: '', label: 'All Projects' },
                    ...projects.map((p) => ({ value: String(p.project_id), label: `${p.project_name} (${p.project_code})` })),
                  ]}
                  value={selectedProjectId}
                  onChange={(val) => setSelectedProjectId(val)}
                  placeholder="Filter by Project"
                />
              </div>
            )}
            <Button variant="secondary" onClick={fetchReceipts} disabled={isLoading}>
              <RefreshCw size={15} />
            </Button>
            {hasPermission('invoices', 'create') && (
              <Button variant="primary" onClick={() => setIsRecordModalOpen(true)}>
                <Plus size={16} /> Record Receipt
              </Button>
            )}
          </div>
        </div>
      )}

      {/* Receipts Table */}
      <div style={{ background: 'var(--bg-card)', borderRadius: '12px', border: '1px solid var(--border-color)', padding: '1rem' }}>
        <DataTable columns={columns} data={receipts} isLoading={isLoading} />
      </div>

      {/* Record Receipt Modal */}
      <Modal isOpen={isRecordModalOpen} onClose={() => setIsRecordModalOpen(false)} title="Record Customer Receipt">
        <form onSubmit={handleCreateReceipt} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ fontSize: '0.85rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>Project *</label>
            <SearchableSelect
              options={projects.map((p) => ({ value: String(p.project_id), label: `${p.project_name} (${p.project_code})` }))}
              value={formData.project_id}
              onChange={(val) => setFormData({ ...formData, project_id: val, customer_id: '', project_customer_id: '', allocation_id: '' })}
              placeholder="Select Project"
              required
            />
          </div>

          {projectAllocations.length > 0 && (
            <div>
              <label style={{ fontSize: '0.85rem', fontWeight: 600, display: 'block', marginBottom: '0.35rem' }}>
                Customer / Allocation Agreement *
              </label>
              <select
                className="form-input"
                style={{ width: '100%' }}
                value={formData.project_customer_id}
                onChange={(e) => {
                  const pcId = e.target.value;
                  const found = projectAllocations.find((a) => String(a.project_customer_id) === pcId);
                  setFormData({
                    ...formData,
                    project_customer_id: pcId,
                    allocation_id: found ? String(found.id) : '',
                    customer_id: found ? String(found.customer_id) : '',
                  });
                }}
                required
              >
                <option value="">-- Select Customer Allocation --</option>
                {projectAllocations.map((a) => (
                  <option key={a.project_customer_id} value={String(a.project_customer_id)}>
                    {a.allocation_code} — {a.allocation_name} ({a.customer_name})
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <FormInput
              label="Amount Received *"
              type="number"
              step="0.01"
              value={formData.total_amount_received}
              onChange={(e) => setFormData({ ...formData, total_amount_received: e.target.value })}
              placeholder="0.00"
              required
            />
            <FormInput
              label="Receipt Date *"
              type="date"
              value={formData.receipt_date}
              onChange={(e) => setFormData({ ...formData, receipt_date: e.target.value })}
              required
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <FormSelect
              label="Payment Mode *"
              value={formData.payment_mode}
              onChange={(e) => setFormData({ ...formData, payment_mode: e.target.value })}
              options={paymentModes.map((m) => ({ value: m.mode_code, label: m.mode_name }))}
            />

            <FormSelect
              label="Allocation Method"
              value={formData.allocation_method}
              onChange={(e) => setFormData({ ...formData, allocation_method: e.target.value })}
              options={[
                { value: 'fifo', label: 'Auto FIFO (Oldest Slabs First)' },
                { value: 'manual_slab', label: 'Keep as Advance / Manual' },
              ]}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <FormInput
              label="UTR / Reference Number"
              value={formData.instrument_reference}
              onChange={(e) => setFormData({ ...formData, instrument_reference: e.target.value })}
              placeholder="Transaction UTR, Cheque #, etc."
            />
            <FormInput
              label="Bank Name"
              value={formData.bank_name}
              onChange={(e) => setFormData({ ...formData, bank_name: e.target.value })}
              placeholder="Payer / Deposit Bank"
            />
          </div>

          <FormInput
            label="Remarks"
            value={formData.remarks}
            onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
            placeholder="Payment notes or milestone reference"
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setIsRecordModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSubmitting}>
              Save & Allocate Receipt
            </Button>
          </div>
        </form>
      </Modal>

      {/* View Allocations Modal */}
      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title={`Receipt Details: ${selectedReceipt?.receipt_number || ''}`}>
        {selectedReceipt && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', background: 'var(--input-bg)', padding: '1rem', borderRadius: '8px' }}>
              <div>
                <small style={{ color: 'var(--text-secondary)' }}>Total Received</small>
                <div style={{ fontWeight: 700, fontSize: '1.1rem' }}>
                  {Number(selectedReceipt.total_amount_received).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <small style={{ color: 'var(--text-secondary)' }}>Allocated Amount</small>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#10b981' }}>
                  {Number(selectedReceipt.allocated_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              </div>
              <div>
                <small style={{ color: 'var(--text-secondary)' }}>Unallocated Advance</small>
                <div style={{ fontWeight: 700, fontSize: '1.1rem', color: '#f59e0b' }}>
                  {Number(selectedReceipt.unallocated_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </div>
              </div>
            </div>

            <div>
              <h4 style={{ margin: '0 0 0.5rem', fontSize: '0.95rem' }}>Allocated Slabs & Invoices</h4>
              {selectedReceipt.allocations && selectedReceipt.allocations.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '0.5rem' }}>Slab / Milestone</th>
                      <th style={{ padding: '0.5rem' }}>Invoice #</th>
                      <th style={{ padding: '0.5rem' }}>Module</th>
                      <th style={{ padding: '0.5rem', textAlign: 'right' }}>Allocated Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedReceipt.allocations.map((a: any, idx: number) => (
                      <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                        <td style={{ padding: '0.5rem', fontWeight: 600 }}>{a.slab_name || 'Direct Allocation'}</td>
                        <td style={{ padding: '0.5rem' }}>{a.invoice_number || '-'}</td>
                        <td style={{ padding: '0.5rem' }}><Badge variant="neutral">{a.module_type || 'all'}</Badge></td>
                        <td style={{ padding: '0.5rem', textAlign: 'right', fontWeight: 600 }}>
                          {Number(a.allocated_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', margin: '0.5rem 0' }}>
                  {selectedReceipt.is_cancelled ? 'Receipt is cancelled and allocations reversed.' : 'No specific allocations (unallocated advance).'}
                </p>
              )}
            </div>

            {selectedReceipt.is_cancelled && (
              <div style={{ padding: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid #ef4444', borderRadius: '8px' }}>
                <strong style={{ color: '#ef4444' }}>Cancelled Receipt:</strong>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.85rem' }}>{selectedReceipt.cancellation_reason}</p>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Cancel Receipt Modal */}
      <Modal isOpen={isCancelModalOpen} onClose={() => setIsCancelModalOpen(false)} title="Cancel & Reverse Receipt">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <p style={{ fontSize: '0.9rem', color: 'var(--text-secondary)', margin: 0 }}>
            Cancelling this receipt will reverse all allocations, restore the unpaid balances on affected payment slabs and invoices, and record an audit log reversal entry.
          </p>

          <FormInput
            label="Cancellation Reason *"
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            placeholder="e.g. Cheque bounced, duplicate entry, incorrect payment amount"
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setIsCancelModalOpen(false)}>
              Keep Receipt
            </Button>
            <Button variant="danger" onClick={handleCancelReceipt} disabled={isSubmitting}>
              Confirm Reversal
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── LIVE RECEIPT VOUCHER PREVIEW MODAL ── */}
      {isPreviewModalOpen && previewReceiptId && (
        <ReceiptLivePreviewModal
          isOpen={isPreviewModalOpen}
          onClose={() => {
            setIsPreviewModalOpen(false);
            setPreviewReceiptId(null);
          }}
          receiptId={previewReceiptId}
        />
      )}
    </div>
  );
};
