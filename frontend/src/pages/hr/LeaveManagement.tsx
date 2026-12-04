import React, { useEffect, useState } from 'react';
import { CalendarOff, Plus, Check, X } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { DataTable } from '../../components/common/DataTable';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const LeaveManagement: React.FC = () => {
  const { hasPermission } = useAuth();
  const canApprove = hasPermission('hr.leave.approve');
  const canManageTypes = hasPermission('hr.settings.manage');

  const [balances, setBalances] = useState<any[]>([]);
  const [requests, setRequests] = useState<any[]>([]);
  const [leaveTypes, setLeaveTypes] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isApplyOpen, setIsApplyOpen] = useState(false);
  const [isTypeOpen, setIsTypeOpen] = useState(false);

  const [form, setForm] = useState({ leave_type_id: '', start_date: '', end_date: '', reason: '' });
  const [typeForm, setTypeForm] = useState({ leave_name: '', leave_code: '', is_paid: true, annual_allocation: '12', carry_forward_allowed: false, max_carry_forward: '0' });

  const loadAll = async () => {
    setLoading(true);
    const [bRes, rRes, tRes] = await Promise.all([
      apiRequest<any[]>('/hr/leave-balances'),
      apiRequest<any[]>('/hr/leaves'),
      apiRequest<any[]>('/hr/leave-types'),
    ]);
    if (bRes.success) setBalances(bRes.data || []);
    if (rRes.success) setRequests(rRes.data || []);
    if (tRes.success) {
      setLeaveTypes(tRes.data || []);
      if (!form.leave_type_id && tRes.data?.length) {
        setForm((f) => ({ ...f, leave_type_id: String(tRes.data![0].leave_type_id) }));
      }
    }
    setLoading(false);
  };

  useEffect(() => { loadAll(); }, []);

  const handleApply = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/leaves', { method: 'POST', body: JSON.stringify(form) });
    if (res.success) {
      showSuccess('Leave request submitted');
      setIsApplyOpen(false);
      setForm({ leave_type_id: leaveTypes[0]?.leave_type_id ? String(leaveTypes[0].leave_type_id) : '', start_date: '', end_date: '', reason: '' });
      loadAll();
    } else showError(res.message || 'Failed to apply leave');
  };

  const handleReview = async (id: number, decision: 'approve' | 'reject') => {
    const comments = window.prompt(`Optional comments for ${decision}:`) || '';
    const res = await apiRequest(`/hr/leaves/${id}/review`, { method: 'POST', body: JSON.stringify({ decision, comments }) });
    if (res.success) {
      showSuccess(`Leave ${decision}d`);
      loadAll();
    } else showError(res.message || 'Failed to review leave');
  };

  const handleCreateType = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/leave-types', { method: 'POST', body: JSON.stringify(typeForm) });
    if (res.success) {
      showSuccess('Leave type created');
      setIsTypeOpen(false);
      loadAll();
    } else showError(res.message || 'Failed to create leave type');
  };

  const columns = [
    { accessor: 'employee_name', header: 'Employee', render: (r: any) => <div><strong>{r.employee_name}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{r.employee_code}</div></div> },
    { accessor: 'leave_name', header: 'Leave Type', render: (r: any) => <Badge variant={r.is_paid ? 'info' : 'warning'}>{r.leave_name}</Badge> },
    { accessor: 'start_date', header: 'Dates', render: (r: any) => `${String(r.start_date).slice(0, 10)} → ${String(r.end_date).slice(0, 10)}` },
    { accessor: 'total_days', header: 'Days' },
    { accessor: 'reason', header: 'Reason' },
    { accessor: 'status', header: 'Status', render: (r: any) => <Badge variant={r.status === 'approved' ? 'success' : r.status === 'rejected' ? 'danger' : 'warning'}>{r.status}</Badge> },
    {
      accessor: 'actions',
      header: 'Actions',
      render: (r: any) => canApprove && ['pending', 'manager_approved'].includes(r.status) ? (
        <div style={{ display: 'flex', gap: '0.35rem' }}>
          <Button variant="primary" onClick={() => handleReview(r.leave_id, 'approve')}><Check size={13} /></Button>
          <Button variant="danger" onClick={() => handleReview(r.leave_id, 'reject')}><X size={13} /></Button>
        </div>
      ) : '—',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Leave Management"
        subtitle="Leave balances, holiday-aware leave applications, and Manager → Admin approvals"
        actions={
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {canManageTypes && <Button variant="secondary" onClick={() => setIsTypeOpen(true)}><Plus size={14} /> New Leave Type</Button>}
            <Button variant="primary" onClick={() => setIsApplyOpen(true)}><CalendarOff size={14} /> Apply Leave</Button>
          </div>
        }
      />

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.75rem' }}>
        {balances.map((b) => (
          <div key={b.leave_type_id} className="card" style={{ padding: '0.85rem 1rem' }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{b.leave_name} ({b.leave_code})</div>
            <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#4f46e5', marginTop: '0.2rem' }}>{b.remaining_days} days left</div>
            <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Allocated: {b.allocated_days} · Used: {b.used_days}</div>
          </div>
        ))}
      </div>

      <div className="card" style={{ padding: '1rem' }}>
        {loading ? <div>Loading...</div> : <DataTable columns={columns} data={requests} />}
      </div>

      <Modal isOpen={isApplyOpen} onClose={() => setIsApplyOpen(false)} title="Apply for Leave">
        <form onSubmit={handleApply} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div>
            <label className="form-label">Leave Type *</label>
            <select className="form-select" required value={form.leave_type_id} onChange={(e) => setForm({ ...form, leave_type_id: e.target.value })}>
              {leaveTypes.map((t) => <option key={t.leave_type_id} value={t.leave_type_id}>{t.leave_name} ({t.is_paid ? 'Paid' : 'Unpaid'})</option>)}
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Start Date *</label>
              <input className="form-input" type="date" required value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} />
            </div>
            <div>
              <label className="form-label">End Date *</label>
              <input className="form-input" type="date" required value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} />
            </div>
          </div>
          <div>
            <label className="form-label">Reason *</label>
            <textarea className="form-input" rows={3} required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsApplyOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Submit Request</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isTypeOpen} onClose={() => setIsTypeOpen(false)} title="Create Leave Type">
        <form onSubmit={handleCreateType} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <input className="form-input" placeholder="Leave Name *" required value={typeForm.leave_name} onChange={(e) => setTypeForm({ ...typeForm, leave_name: e.target.value })} />
          <input className="form-input" placeholder="Code (e.g. ML) *" required value={typeForm.leave_code} onChange={(e) => setTypeForm({ ...typeForm, leave_code: e.target.value })} />
          <input className="form-input" type="number" placeholder="Annual Allocation Days" value={typeForm.annual_allocation} onChange={(e) => setTypeForm({ ...typeForm, annual_allocation: e.target.value })} />
          <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.85rem' }}>
            <input type="checkbox" checked={typeForm.is_paid} onChange={(e) => setTypeForm({ ...typeForm, is_paid: e.target.checked })} /> Paid Leave
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsTypeOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Leave Type</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
