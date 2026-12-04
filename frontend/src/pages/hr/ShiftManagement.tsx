import React, { useEffect, useState } from 'react';
import { Clock, Plus, Users } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { PageHeader } from '../../components/common/PageHeader';
import { Button } from '../../components/common/Button';
import { Badge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { DataTable } from '../../components/common/DataTable';
import { showError, showSuccess } from '../../utils/toast';
import { useAuth } from '../../context/AuthContext';

export const ShiftManagement: React.FC = () => {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('hr.shift.manage');

  const [shifts, setShifts] = useState<any[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [assignShiftId, setAssignShiftId] = useState<number | null>(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState<number[]>([]);

  const [form, setForm] = useState({
    shift_name: '',
    shift_type: 'general',
    start_time: '09:00',
    end_time: '18:00',
    break_minutes: '60',
    grace_minutes: '15',
    overtime_eligible: true,
    overtime_rate_multiplier: '1.5',
  });

  const loadData = async () => {
    const [sRes, eRes] = await Promise.all([
      apiRequest<any[]>('/hr/shifts'),
      canManage ? apiRequest<any[]>('/employees') : Promise.resolve({ success: true, data: [] }),
    ]);
    if (sRes.success) setShifts(sRes.data || []);
    if (eRes.success) setEmployees(eRes.data || []);
  };

  useEffect(() => { loadData(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/hr/shifts', { method: 'POST', body: JSON.stringify(form) });
    if (res.success) {
      showSuccess('Shift created');
      setIsModalOpen(false);
      loadData();
    } else showError(res.message || 'Failed to create shift');
  };

  const handleAssign = async () => {
    if (!assignShiftId || selectedEmpIds.length === 0) return showError('Select at least one employee');
    const res = await apiRequest(`/hr/shifts/${assignShiftId}/assign`, {
      method: 'POST',
      body: JSON.stringify({ employee_ids: selectedEmpIds }),
    });
    if (res.success) {
      showSuccess('Shift assigned');
      setAssignShiftId(null);
      setSelectedEmpIds([]);
      loadData();
    } else showError(res.message || 'Failed to assign shift');
  };

  const columns = [
    { accessor: 'shift_name', header: 'Shift Name', render: (s: any) => <strong>{s.shift_name}</strong> },
    { accessor: 'shift_type', header: 'Type', render: (s: any) => <Badge variant="info">{s.shift_type}</Badge> },
    { accessor: 'start_time', header: 'Timing', render: (s: any) => `${s.start_time} – ${s.end_time}` },
    { accessor: 'break_minutes', header: 'Break (min)' },
    { accessor: 'grace_minutes', header: 'Grace (min)' },
    { accessor: 'overtime_eligible', header: 'Overtime', render: (s: any) => s.overtime_eligible ? `${s.overtime_rate_multiplier}x` : 'No' },
    {
      accessor: 'actions',
      header: 'Assign',
      render: (s: any) => canManage ? (
        <Button variant="secondary" onClick={() => { setAssignShiftId(s.shift_id); setSelectedEmpIds([]); }}>
          <Users size={13} /> Assign Staff
        </Button>
      ) : '—',
    },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      <PageHeader
        title="Shift & Working Hours"
        subtitle="Configure General, Day, Night, Rotational & Custom shifts with grace and overtime rules"
        actions={canManage && <Button variant="primary" onClick={() => setIsModalOpen(true)}><Plus size={14} /> New Shift</Button>}
      />
      <div className="card" style={{ padding: '1rem' }}>
        <DataTable columns={columns} data={shifts} />
      </div>

      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Create Shift">
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
          <input className="form-input" placeholder="Shift Name *" required value={form.shift_name} onChange={(e) => setForm({ ...form, shift_name: e.target.value })} />
          <select className="form-select" value={form.shift_type} onChange={(e) => setForm({ ...form, shift_type: e.target.value })}>
            <option value="general">General Shift</option>
            <option value="day">Day Shift</option>
            <option value="night">Night Shift</option>
            <option value="rotational">Rotational Shift</option>
            <option value="custom">Custom Shift</option>
          </select>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div><label className="form-label">Start Time</label><input className="form-input" type="time" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} /></div>
            <div><label className="form-label">End Time</label><input className="form-input" type="time" value={form.end_time} onChange={(e) => setForm({ ...form, end_time: e.target.value })} /></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.6rem' }}>
            <div><label className="form-label">Break (min)</label><input className="form-input" type="number" value={form.break_minutes} onChange={(e) => setForm({ ...form, break_minutes: e.target.value })} /></div>
            <div><label className="form-label">Grace (min)</label><input className="form-input" type="number" value={form.grace_minutes} onChange={(e) => setForm({ ...form, grace_minutes: e.target.value })} /></div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsModalOpen(false)}>Cancel</Button>
            <Button variant="primary" type="submit"><Clock size={14} /> Save Shift</Button>
          </div>
        </form>
      </Modal>

      <Modal isOpen={!!assignShiftId} onClose={() => setAssignShiftId(null)} title="Assign Shift to Employees">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ maxHeight: 260, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
            {employees.map((emp) => (
              <label key={emp.employee_id} style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', fontSize: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={selectedEmpIds.includes(emp.employee_id)}
                  onChange={(e) => {
                    setSelectedEmpIds((prev) => e.target.checked ? [...prev, emp.employee_id] : prev.filter((id) => id !== emp.employee_id));
                  }}
                />
                <span>{emp.name} ({emp.employee_code})</span>
              </label>
            ))}
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setAssignShiftId(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleAssign}>Assign Shift</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
