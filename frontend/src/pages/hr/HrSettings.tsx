import React, { useEffect, useState } from 'react';
import { Save } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const HrSettings: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('hr.settings.manage');
  const [form, setForm] = useState<any>({
    payroll_cycle_day: 1,
    salary_calc_basis: 'calendar_days',
    unpaid_leave_deduction_enabled: true,
    overtime_enabled: true,
    overtime_multiplier: 1.5,
    leave_approval_flow: 'manager_then_admin',
    advance_approval_flow: 'manager_then_admin',
    allow_multiple_punches: false,
    show_bank_details_on_payslip: true,
  });

  useEffect(() => {
    apiRequest<any>('/hr/settings').then((res) => {
      if (res.success && res.data) {
        setForm({
          ...res.data,
          unpaid_leave_deduction_enabled: Boolean(res.data.unpaid_leave_deduction_enabled),
          overtime_enabled: Boolean(res.data.overtime_enabled),
          allow_multiple_punches: Boolean(res.data.allow_multiple_punches),
          show_bank_details_on_payslip: Boolean(res.data.show_bank_details_on_payslip),
        });
      }
    });
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/settings', { method: 'PUT', body: JSON.stringify(form) });
    if (res.success) showSuccess('HR Settings saved');
    else showError(res.message || 'Failed to save HR settings');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader title="HR Settings" subtitle="Configure payroll basis, overtime rules, leave/advance approval workflows & payslip display" />
      <form onSubmit={handleSave} className="card" style={{ padding: '1.25rem', maxWidth: 680, display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
        <div>
          <label className="form-label">Salary Calculation Basis</label>
          <select className="form-select" disabled={!canManage} value={form.salary_calc_basis} onChange={(e) => setForm({ ...form, salary_calc_basis: e.target.value })}>
            <option value="calendar_days">Actual Calendar Days in Month</option>
            <option value="fixed_30_days">Fixed 30 Days / Month</option>
            <option value="working_days">Working Days Only</option>
          </select>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
          <div>
            <label className="form-label">Leave Approval Flow</label>
            <select className="form-select" disabled={!canManage} value={form.leave_approval_flow} onChange={(e) => setForm({ ...form, leave_approval_flow: e.target.value })}>
              <option value="manager_then_admin">Manager → Admin</option>
              <option value="manager_only">Manager Only</option>
              <option value="admin_only">Admin Only</option>
            </select>
          </div>
          <div>
            <label className="form-label">Overtime Multiplier</label>
            <input className="form-input" type="number" step="0.1" disabled={!canManage} value={form.overtime_multiplier} onChange={(e) => setForm({ ...form, overtime_multiplier: e.target.value })} />
          </div>
        </div>
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.88rem' }}>
          <input type="checkbox" disabled={!canManage} checked={form.unpaid_leave_deduction_enabled} onChange={(e) => setForm({ ...form, unpaid_leave_deduction_enabled: e.target.checked })} />
          Deduct Unpaid Leave (LWP) from Monthly Salary
        </label>
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.88rem' }}>
          <input type="checkbox" disabled={!canManage} checked={form.overtime_enabled} onChange={(e) => setForm({ ...form, overtime_enabled: e.target.checked })} />
          Enable Overtime Calculation in Payroll
        </label>
        <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.88rem' }}>
          <input type="checkbox" disabled={!canManage} checked={form.show_bank_details_on_payslip} onChange={(e) => setForm({ ...form, show_bank_details_on_payslip: e.target.checked })} />
          Show Bank Account Details on Payslip PDF
        </label>
        {canManage && (
          <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
            <Button variant="primary" type="submit"><Save size={14} /> Save HR Settings</Button>
          </div>
        )}
      </form>
    </div>
  );
};

