import React, { useEffect, useState } from 'react';
import { Plus, Wallet, UserPlus } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { DataTable } from '../../components/common/DataTable';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const SalaryStructureManagement: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('hr.salary.manage');

  const [components, setComponents] = useState<any[]>([]);
  const [structures, setStructures] = useState<any[]>([]);
  const [assignments, setAssignments] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isStructOpen, setIsStructOpen] = useState(false);
  const [isAssignOpen, setIsAssignOpen] = useState(false);
  const [isCompOpen, setIsCompOpen] = useState(false);

  const [structForm, setStructForm] = useState({ structure_name: '', pay_basis: 'monthly', currency_code: 'AED', effective_date: '' });
  const [structItems, setStructItems] = useState<Array<{ component_id: number; calc_type: string; amount_or_percent: string }>>([]);
  const [assignForm, setAssignForm] = useState({ employee_id: '', structure_id: '', pay_basis: 'monthly', base_salary: '', currency_code: 'AED', effective_from: new Date().toISOString().slice(0, 10) });
  const [compForm, setCompForm] = useState({ component_name: '', component_code: '', component_type: 'earning', calc_type: 'fixed', default_value: '0', is_statutory: false });

  const loadAll = async () => {
    const [cRes, sRes, aRes, eRes] = await Promise.all([
      apiRequest<any[]>('/hr/salary-components'),
      apiRequest<any[]>('/hr/salary-structures'),
      apiRequest<any[]>('/hr/salary-assignments'),
      canManage ? apiRequest<any[]>('/employees') : Promise.resolve({ success: true, data: [] }),
    ]);
    if (cRes.success) setComponents(cRes.data || []);
    if (sRes.success) setStructures(sRes.data || []);
    if (aRes.success) setAssignments(aRes.data || []);
    if (eRes.success) setEmployees(eRes.data || []);
  };

  useEffect(() => { loadAll(); }, []);

  const handleCreateStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/salary-structures', {
      method: 'POST',
      body: JSON.stringify({ ...structForm, items: structItems.map((i) => ({ ...i, amount_or_percent: Number(i.amount_or_percent || 0) })) }),
    });
    if (res.success) {
      showSuccess('Salary structure created');
      setIsStructOpen(false);
      loadAll();
    } else showError(res.message || 'Failed to create structure');
  };

  const handleAssignSalary = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/salary-assignments', { method: 'POST', body: JSON.stringify(assignForm) });
    if (res.success) {
      showSuccess('Salary assigned to employee');
      setIsAssignOpen(false);
      loadAll();
    } else showError(res.message || 'Failed to assign salary');
  };

  const handleCreateComp = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/salary-components', { method: 'POST', body: JSON.stringify(compForm) });
    if (res.success) {
      showSuccess('Salary component created');
      setIsCompOpen(false);
      loadAll();
    } else showError(res.message || 'Failed to create component');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Salary Structure Management"
        subtitle="Dynamic earnings & deductions, monthly/daily/hourly/contract structures & employee salary revisions"
        actions={canManage && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <Button variant="secondary" onClick={() => setIsCompOpen(true)}><Plus size={14} /> New Component</Button>
            <Button variant="secondary" onClick={() => { setStructItems([]); setIsStructOpen(true); }}><Wallet size={14} /> New Structure</Button>
            <Button variant="primary" onClick={() => setIsAssignOpen(true)}><UserPlus size={14} /> Assign Employee Salary</Button>
          </div>
        )}
      />

      <div className="card" style={{ padding: '1rem' }}>
        <h4 style={{ margin: '0 0 0.75rem' }}>Salary Structures ({structures.length})</h4>
        <DataTable
          columns={[
            { accessor: 'structure_name', header: 'Structure Name', render: (s: any) => <strong>{s.structure_name}</strong> },
            { accessor: 'pay_basis', header: 'Pay Basis', render: (s: any) => <Badge variant="info">{s.pay_basis}</Badge> },
            { accessor: 'currency_code', header: 'Currency' },
            { accessor: 'items', header: 'Components', render: (s: any) => `${(s.items || []).length} components` },
          ]}
          data={structures}
        />
      </div>

      <div className="card" style={{ padding: '1rem' }}>
        <h4 style={{ margin: '0 0 0.75rem' }}>Employee Salary Assignments &amp; Revision History</h4>
        <DataTable
          columns={[
            { accessor: 'employee_name', header: 'Employee', render: (a: any) => <strong>{a.employee_name} ({a.employee_code})</strong> },
            { accessor: 'structure_name', header: 'Structure' },
            { accessor: 'pay_basis', header: 'Basis' },
            { accessor: 'base_salary', header: 'Base Salary', render: (a: any) => `${a.currency_code} ${Number(a.base_salary || 0).toLocaleString()}` },
            { accessor: 'effective_from', header: 'Effective From', render: (a: any) => String(a.effective_from).slice(0, 10) },
            { accessor: 'is_current', header: 'Status', render: (a: any) => <Badge variant={a.is_current ? 'success' : 'neutral'}>{a.is_current ? 'Current' : 'Historical'}</Badge> },
          ]}
          data={assignments}
        />
      </div>

      <Modal isOpen={isStructOpen} onClose={() => setIsStructOpen(false)} title="Create Salary Structure">
        <form onSubmit={handleCreateStructure} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input className="form-input" placeholder="Structure Name *" required value={structForm.structure_name} onChange={(e) => setStructForm({ ...structForm, structure_name: e.target.value })} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <select className="form-select" value={structForm.pay_basis} onChange={(e) => setStructForm({ ...structForm, pay_basis: e.target.value })}>
              <option value="monthly">Monthly</option>
              <option value="daily">Daily Wage</option>
              <option value="hourly">Hourly Wage</option>
              <option value="fixed_contract">Fixed Contract</option>
            </select>
            <input className="form-input" placeholder="Currency (e.g. AED)" value={structForm.currency_code} onChange={(e) => setStructForm({ ...structForm, currency_code: e.target.value })} />
          </div>
          <div style={{ fontSize: '0.8rem', fontWeight: 600 }}>Components</div>
          {structItems.map((it, idx) => (
            <div key={idx} style={{ display: 'grid', gridTemplateColumns: '1.5fr 1fr 1fr', gap: '0.4rem' }}>
              <select className="form-select" value={it.component_id} onChange={(e) => {
                const next = [...structItems]; next[idx].component_id = Number(e.target.value); setStructItems(next);
              }}>
                {components.map((c) => <option key={c.component_id} value={c.component_id}>{c.component_name} ({c.component_type})</option>)}
              </select>
              <select className="form-select" value={it.calc_type} onChange={(e) => {
                const next = [...structItems]; next[idx].calc_type = e.target.value; setStructItems(next);
              }}>
                <option value="fixed">Fixed</option>
                <option value="percentage_of_basic">% of Basic</option>
                <option value="percentage_of_gross">% of Gross</option>
              </select>
              <input className="form-input" type="number" placeholder="Value" value={it.amount_or_percent} onChange={(e) => {
                const next = [...structItems]; next[idx].amount_or_percent = e.target.value; setStructItems(next);
              }} />
            </div>
          ))}
          <Button type="button" variant="secondary" onClick={() => components[0] && setStructItems([...structItems, { component_id: components[0].component_id, calc_type: components[0].calc_type, amount_or_percent: String(components[0].default_value || 0) }])}>
            + Add Component Row
          </Button>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsStructOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Structure</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isAssignOpen} onClose={() => setIsAssignOpen(false)} title="Assign Employee Salary">
        <form onSubmit={handleAssignSalary} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <select className="form-select" required value={assignForm.employee_id} onChange={(e) => setAssignForm({ ...assignForm, employee_id: e.target.value })}>
            <option value="">Select Employee *</option>
            {employees.map((e) => <option key={e.employee_id} value={e.employee_id}>{e.name} ({e.employee_code})</option>)}
          </select>
          <select className="form-select" required value={assignForm.structure_id} onChange={(e) => setAssignForm({ ...assignForm, structure_id: e.target.value })}>
            <option value="">Select Salary Structure *</option>
            {structures.map((s) => <option key={s.structure_id} value={s.structure_id}>{s.structure_name} ({s.pay_basis})</option>)}
          </select>
          <input className="form-input" type="number" step="0.01" placeholder="Base Salary / Rate *" required value={assignForm.base_salary} onChange={(e) => setAssignForm({ ...assignForm, base_salary: e.target.value })} />
          <input className="form-input" type="date" required value={assignForm.effective_from} onChange={(e) => setAssignForm({ ...assignForm, effective_from: e.target.value })} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsAssignOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Assign Salary</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={isCompOpen} onClose={() => setIsCompOpen(false)} title="Create Salary Component">
        <form onSubmit={handleCreateComp} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input className="form-input" placeholder="Component Name *" required value={compForm.component_name} onChange={(e) => setCompForm({ ...compForm, component_name: e.target.value })} />
          <input className="form-input" placeholder="Code *" required value={compForm.component_code} onChange={(e) => setCompForm({ ...compForm, component_code: e.target.value })} />
          <select className="form-select" value={compForm.component_type} onChange={(e) => setCompForm({ ...compForm, component_type: e.target.value })}>
            <option value="earning">Earning</option>
            <option value="deduction">Deduction</option>
          </select>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsCompOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit">Save Component</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
