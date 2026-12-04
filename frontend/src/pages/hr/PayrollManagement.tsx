import React, { useEffect, useState } from 'react';
import { Calculator, CheckCircle2, CreditCard, Eye } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { DataTable } from '../../components/common/DataTable';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const PayrollManagement: React.FC = () => {
  const { hasPermission } = useAuth();
  const canProcess = hasPermission('hr.payroll.process');
  const canApprove = hasPermission('hr.payroll.approve');
  const canPay = hasPermission('hr.payroll.pay');

  const now = new Date();
  const [month, setMonth] = useState(String(now.getMonth() + 1));
  const [year, setYear] = useState(String(now.getFullYear()));
  const [runs, setRuns] = useState<any[]>([]);
  const [selectedRun, setSelectedRun] = useState<any>(null);
  const [items, setItems] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);

  const loadRuns = async () => {
    const res = await apiRequest<any[]>('/hr/payroll');
    if (res.success) setRuns(res.data || []);
  };

  useEffect(() => { loadRuns(); }, []);

  const openRun = async (runId: number) => {
    const res = await apiRequest<any>(`/hr/payroll/${runId}`);
    if (res.success && res.data) {
      setSelectedRun(res.data.run);
      setItems(res.data.items || []);
    }
  };

  const handleCalculate = async () => {
    setBusy(true);
    const res = await apiRequest<any>('/hr/payroll/calculate', {
      method: 'POST',
      body: JSON.stringify({ month: Number(month), year: Number(year) }),
    });
    setBusy(false);
    if (res.success && res.data) {
      showSuccess('Payroll calculated');
      setSelectedRun(res.data.run);
      setItems(res.data.items || []);
      loadRuns();
    } else showError(res.message || 'Failed to calculate payroll');
  };

  const handleApprove = async (runId: number) => {
    const res = await apiRequest<any>(`/hr/payroll/${runId}/approve`, { method: 'POST' });
    if (res.success && res.data) {
      showSuccess('Payroll approved & locked');
      setSelectedRun(res.data.run);
      setItems(res.data.items || []);
      loadRuns();
    } else showError(res.message || 'Failed to approve payroll');
  };

  const handlePayAll = async (runId: number) => {
    const res = await apiRequest<any>(`/hr/payroll/${runId}/pay`, {
      method: 'POST',
      body: JSON.stringify({ payment_mode: 'Bank Transfer' }),
    });
    if (res.success) {
      showSuccess('Salary payments recorded');
      openRun(runId);
      loadRuns();
    } else showError(res.message || 'Failed to record payments');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Payroll Management"
        subtitle="Monthly payroll processing, attendance/leave integration, approval locking & salary payout"
        actions={canProcess && (
          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <select className="form-select" style={{ width: 110 }} value={month} onChange={(e) => setMonth(e.target.value)}>
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>Month {m}</option>
              ))}
            </select>
            <input className="form-input" style={{ width: 90 }} type="number" value={year} onChange={(e) => setYear(e.target.value)} />
            <Button variant="primary" onClick={handleCalculate} disabled={busy}>
              <Calculator size={14} /> {busy ? 'Calculating...' : 'Calculate Payroll'}
            </Button>
          </div>
        )}
      />

      <div className="card" style={{ padding: '1rem' }}>
        <h4 style={{ margin: '0 0 0.75rem' }}>Payroll Runs</h4>
        <DataTable
          columns={[
            { accessor: 'payroll_month', header: 'Period', render: (r: any) => <strong>{r.payroll_month}/{r.payroll_year}</strong> },
            { accessor: 'total_employees', header: 'Employees' },
            { accessor: 'total_gross', header: 'Gross', render: (r: any) => Number(r.total_gross || 0).toLocaleString() },
            { accessor: 'total_deductions', header: 'Deductions', render: (r: any) => Number(r.total_deductions || 0).toLocaleString() },
            { accessor: 'total_net', header: 'Net Payable', render: (r: any) => <strong>{Number(r.total_net || 0).toLocaleString()}</strong> },
            { accessor: 'total_paid', header: 'Paid', render: (r: any) => Number(r.total_paid || 0).toLocaleString() },
            { accessor: 'status', header: 'Status', render: (r: any) => <Badge variant={r.status === 'paid' ? 'success' : r.status === 'approved' ? 'info' : 'warning'}>{r.status}</Badge> },
            {
              accessor: 'payroll_run_id',
              header: 'Actions',
              render: (r: any) => (
                <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
                  <Button variant="secondary" onClick={() => openRun(r.payroll_run_id)}><Eye size={13} /> View</Button>
                  {canApprove && ['draft', 'calculated', 'pending_approval'].includes(r.status) && (
                    <Button variant="primary" onClick={() => handleApprove(r.payroll_run_id)}><CheckCircle2 size={13} /> Approve</Button>
                  )}
                  {canPay && ['approved', 'partially_paid'].includes(r.status) && (
                    <Button variant="primary" onClick={() => handlePayAll(r.payroll_run_id)}><CreditCard size={13} /> Pay Salaries</Button>
                  )}
                </div>
              ),
            },
          ]}
          data={runs}
        />
      </div>

      {selectedRun && (
        <div className="card" style={{ padding: '1rem' }}>
          <h4 style={{ margin: '0 0 0.75rem' }}>
            Payroll Breakdown — {selectedRun.payroll_month}/{selectedRun.payroll_year} ({selectedRun.status})
          </h4>
          <DataTable
            columns={[
              { accessor: 'employee_name', header: 'Employee', render: (i: any) => <div><strong>{i.employee_name}</strong><div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{i.employee_code}</div></div> },
              { accessor: 'payable_days', header: 'Payable Days' },
              { accessor: 'overtime_hours', header: 'OT (h)' },
              { accessor: 'gross_salary', header: 'Gross', render: (i: any) => `${i.currency_code} ${Number(i.gross_salary).toLocaleString()}` },
              { accessor: 'advance_recovery_amount', header: 'Advance Rec.', render: (i: any) => Number(i.advance_recovery_amount || 0).toLocaleString() },
              { accessor: 'total_deductions', header: 'Total Ded.', render: (i: any) => Number(i.total_deductions).toLocaleString() },
              { accessor: 'net_salary', header: 'Net Salary', render: (i: any) => <strong>{i.currency_code} {Number(i.net_salary).toLocaleString()}</strong> },
              { accessor: 'payment_status', header: 'Paid', render: (i: any) => <Badge variant={i.payment_status === 'paid' ? 'success' : 'warning'}>{i.payment_status}</Badge> },
            ]}
            data={items}
          />
        </div>
      )}
    </div>
  );
};
