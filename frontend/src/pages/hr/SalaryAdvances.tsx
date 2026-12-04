import React, { useEffect, useState } from 'react';
import { Banknote, Check, X, DollarSign } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { DataTable } from '../../components/common/DataTable';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const SalaryAdvances: React.FC = () => {
  const { user, hasPermission } = useAuth();
  const canApprove = hasPermission('hr.advance.approve');
  const isAdmin = ['super admin', 'superadmin', 'admin'].includes(String(user?.role_name || '').toLowerCase());

  const [advances, setAdvances] = useState<any[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [form, setForm] = useState({ advance_amount: '', recovery_method: 'installments', num_installments: '3', reason: '' });

  const loadData = async () => {
    const res = await apiRequest<any[]>('/hr/advances');
    if (res.success) setAdvances(res.data || []);
  };

  useEffect(() => { loadData(); }, []);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/advances', { method: 'POST', body: JSON.stringify(form) });
    if (res.success) {
      showSuccess('Salary advance request submitted');
      setIsOpen(false);
      setForm({ advance_amount: '', recovery_method: 'installments', num_installments: '3', reason: '' });
      loadData();
    } else showError(res.message || 'Failed to request advance');
  };

  const handleReview = async (id: number, decision: 'approve' | 'reject' | 'disburse') => {
    const res = await apiRequest(`/hr/advances/${id}/review`, { method: 'POST', body: JSON.stringify({ decision }) });
    if (res.success) {
      showSuccess(`Advance ${decision}d`);
      loadData();
    } else showError(res.message || 'Failed to update advance');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Salary Advances & Deductions"
        subtitle="Advance requests, Manager → Admin approval, disbursement & automatic payroll recovery"
        actions={<Button variant="primary" onClick={() => setIsOpen(true)}><Banknote size={14} /> Request Advance</Button>}
      />
      <div className="card" style={{ padding: '1rem' }}>
        <DataTable
          columns={[
            { accessor: 'employee_name', header: 'Employee', render: (a: any) => <div><strong>{a.employee_name}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{a.employee_code}</div></div> },
            { accessor: 'advance_date', header: 'Date', render: (a: any) => String(a.advance_date).slice(0, 10) },
            { accessor: 'advance_amount', header: 'Amount', render: (a: any) => Number(a.advance_amount).toLocaleString() },
            { accessor: 'recovery_method', header: 'Recovery', render: (a: any) => `${a.recovery_method} (${a.num_installments}x)` },
            { accessor: 'outstanding_balance', header: 'Outstanding', render: (a: any) => <strong>{Number(a.outstanding_balance).toLocaleString()}</strong> },
            { accessor: 'status', header: 'Status', render: (a: any) => <Badge variant={a.status === 'settled' || a.status === 'disbursed' ? 'success' : a.status === 'rejected' ? 'danger' : 'warning'}>{a.status}</Badge> },
            {
              accessor: 'advance_id',
              header: 'Actions',
              render: (a: any) => (
                <div style={{ display: 'flex', gap: '0.35rem' }}>
                  {canApprove && ['pending', 'manager_approved'].includes(a.status) && (
                    <>
                      <Button variant="primary" onClick={() => handleReview(a.advance_id, 'approve')}><Check size={13} /></Button>
                      <Button variant="danger" onClick={() => handleReview(a.advance_id, 'reject')}><X size={13} /></Button>
                    </>
                  )}
                  {isAdmin && a.status === 'approved' && (
                    <Button variant="secondary" onClick={() => handleReview(a.advance_id, 'disburse')}><DollarSign size={13} /> Disburse</Button>
                  )}
                </div>
              ),
            },
          ]}
          data={advances}
        />
      </div>

      <Modal isOpen={isOpen} onClose={() => setIsOpen(false)} title="Request Salary Advance">
        <form onSubmit={handleRequest} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input className="form-input" type="number" step="0.01" placeholder="Advance Amount *" required value={form.advance_amount} onChange={(e) => setForm({ ...form, advance_amount: e.target.value })} />
          <select className="form-select" value={form.recovery_method} onChange={(e) => setForm({ ...form, recovery_method: e.target.value })}>
            <option value="installments">Monthly Installments</option>
            <option value="full">Full Recovery Next Payroll</option>
            <option value="partial">Partial Recovery</option>
          </select>
          {form.recovery_method !== 'full' && (
            <input className="form-input" type="number" min="1" placeholder="Number of Installments" value={form.num_installments} onChange={(e) => setForm({ ...form, num_installments: e.target.value })} />
          )}
          <textarea className="form-input" rows={3} placeholder="Reason *" required value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Submit Request</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
