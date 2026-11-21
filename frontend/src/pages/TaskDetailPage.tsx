import React, { useState, useEffect } from 'react';
import { DetailLayout } from '../components/common/DetailLayout';
import { Badge } from '../components/common/Badge';
import { Button } from '../components/common/Button';
import { ProgressBar } from '../components/common/ProgressBar';
import { WbsTypeBadge } from '../components/common/WbsTypeBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { apiRequest } from '../services/api';
import { Task, Project } from '../types';
import { CheckSquare, Calendar, User, Clock, Layers, FileText, CheckCircle2, History, Camera, Plus, ExternalLink } from 'lucide-react';
import { CheckSquare, Calendar, User, Clock, Layers, FileText, CheckCircle2, History, Camera, Plus, ExternalLink, Trash2 } from 'lucide-react';
import { showSuccess, showError } from '../utils/toast';
import { Modal } from '../components/common/Modal';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { FormTextarea } from '../components/forms/FormTextarea';
import { useAuth } from '../context/AuthContext';

interface TaskDetailPageProps {
  projectId: number;
  taskId: number;
  onNavigate: (page: string) => void;
}

export const TaskDetailPage: React.FC<TaskDetailPageProps> = ({
  projectId,
  taskId,
  onNavigate,
}) => {
  const { user } = useAuth();
  const [task, setTask] = useState<Task | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [timesheets, setTimesheets] = useState<any[]>([]);
  const [surveys, setSurveys] = useState<any[]>([]);
  const [employeesList, setEmployeesList] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Time log modal state
  const [isLogModalOpen, setIsLogModalOpen] = useState(false);
  const [logEmployeeId, setLogEmployeeId] = useState('');
  const [logDate, setLogDate] = useState(new Date().toISOString().split('T')[0]);
  const [logWorkingHours, setLogWorkingHours] = useState('8');
  const [logOvertimeHours, setLogOvertimeHours] = useState('0');
  const [logComment, setLogComment] = useState('');
  const [isSavingLog, setIsSavingLog] = useState(false);

  const fetchTaskDetails = async () => {
    setIsLoading(true);
    const [tRes, pRes, tsRes, sRes] = await Promise.all([
    const [tRes, pRes, tsRes, sRes, empRes] = await Promise.all([
      apiRequest<Task>(`/tasks/${taskId}`),
      apiRequest<Project>(`/projects/${projectId}`),
      apiRequest<any[]>(`/timesheets/task/${taskId}/history`).catch(() => ({ success: false, data: [] })),
      apiRequest<any>(`/timesheets/task/${taskId}/history`).catch(() => ({ success: false, data: [] })),
      apiRequest<any[]>(`/site-surveys?project_id=${projectId}`).catch(() => ({ success: false, data: [] })),
      apiRequest<any[]>(`/employees`).catch(() => ({ success: false, data: [] })),
    ]);
    if (tRes.success && tRes.data) setTask(tRes.data);
    if (tRes.success && tRes.data) {
      setTask(tRes.data);
      if (tRes.data.assigned_employees && tRes.data.assigned_employees.length > 0) {
        setLogEmployeeId(String(tRes.data.assigned_employees[0].employee_id));
      } else if (tRes.data.assigned_employee_id) {
        setLogEmployeeId(String(tRes.data.assigned_employee_id));
      }
    }
    if (pRes.success && pRes.data) setProject(pRes.data);
    if (tsRes.success && Array.isArray(tsRes.data)) setTimesheets(tsRes.data);
    if (tsRes.success) {
      const logs = Array.isArray(tsRes.data)
        ? tsRes.data
        : (Array.isArray(tsRes.data?.logs) ? tsRes.data.logs : []);
      setTimesheets(logs);
    }
    if (sRes.success && Array.isArray(sRes.data)) setSurveys(sRes.data);
    if (empRes.success && Array.isArray(empRes.data)) {
      setEmployeesList(empRes.data);
      if (user?.role_id === 3 && user?.employee_id) {
        setLogEmployeeId(String(user.employee_id));
      }
    }
    setIsLoading(false);
  };

  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!logEmployeeId) {
      showError('Please select an employee');
      return;
    }
    const hrs = Number(logWorkingHours);
    if (isNaN(hrs) || hrs <= 0) {
      showError('Regular hours must be greater than 0');
      return;
    }
    const otHrs = Number(logOvertimeHours || 0);

    setIsSavingLog(true);
    const res = await apiRequest('/timesheets', {
      method: 'POST',
      body: JSON.stringify({
        project_id: projectId,
        task_id: taskId,
        wbs_id: task?.wbs_id || null,
        employee_id: Number(logEmployeeId),
        log_date: logDate,
        working_hours: hrs + otHrs,
        regular_hours: hrs,
        overtime_hours: otHrs,
        comment: logComment,
      }),
    });
    setIsSavingLog(false);

    if (res.success) {
      showSuccess('Employee time logged successfully');
      setIsLogModalOpen(false);
      setLogComment('');
      fetchTaskDetails();
    } else {
      showError(res.message || 'Failed to log employee time');
    }
  };

  const handleDeleteLog = async (timesheetId: number) => {
    if (!confirm('Are you sure you want to delete this time log?')) return;
    const res = await apiRequest(`/timesheets/${timesheetId}`, { method: 'DELETE' });
    if (res.success) {
      showSuccess('Time log removed');
      fetchTaskDetails();
    } else {
      showError(res.message || 'Failed to delete time log');
    }
  };

  useEffect(() => {
    fetchTaskDetails();
  }, [taskId, projectId]);

  if (isLoading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '50vh' }}>
        <LoadingSpinner size="lg" />
      </div>
    );
  }

  if (!task) {
    return (
      <div style={{ textAlign: 'center', padding: '3rem' }}>
        <h2>Task Not Found</h2>
        <Button variant="secondary" onClick={() => onNavigate(`project/workspace/${projectId}`)}>
          Back to Project
        </Button>
      </div>
    );
  }

  const statusVariant =
    task.status === 'completed'
      ? 'success'
      : task.status === 'in-progress'
      ? 'warning'
      : 'secondary';

  const priorityVariant =
    task.priority === 'urgent'
      ? 'danger'
      : task.priority === 'high'
      ? 'warning'
      : task.priority === 'medium'
      ? 'info'
      : 'secondary';

  const canEditTask =
    user?.role_id === 1 ||
    user?.role_id === 2 ||
    (user?.role_id === 3 && (task.assigned_employees?.some((e: any) => e.employee_id === user?.employee_id) || task.assigned_employee_id === user?.employee_id));

  return (
    <DetailLayout
      title={task.task_name}
      subtitle={`Project: ${project?.project_name || 'Loading...'} (${project?.project_code || ''})`}
      statusBadge={
        <Badge variant={statusVariant} size="lg">
          {task.status.replace('-', ' ').toUpperCase()}
        </Badge>
      }
      onBack={() => onNavigate(`project/workspace/${projectId}`)}
      actions={
        canEditTask ? (
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <Button
              variant="secondary"
              onClick={() => setIsLogModalOpen(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
            >
              <Clock size={16} />
              <span>Log Employee Time</span>
            </Button>
            <Button
              variant="primary"
              onClick={() => onNavigate(`project/workspace/${projectId}/task/edit/${taskId}`)}
            >
              Edit Task
            </Button>
          </div>
        ) : undefined
      }
    >
      {/* 1. Key Metrics Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.5rem',
        }}
      >
        <div
          style={{
            background: 'var(--bg-card)',
            padding: '1.25rem',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              background: 'rgba(56, 189, 248, 0.1)',
              color: '#38bdf8',
            }}
          >
            <CheckSquare size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Priority Level</div>
            <div style={{ marginTop: '0.25rem' }}>
              <Badge variant={priorityVariant}>{(task.priority || 'medium').toUpperCase()}</Badge>
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-card)',
            padding: '1.25rem',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              background: 'rgba(34, 197, 94, 0.1)',
              color: '#22c55e',
            }}
          >
            <Calendar size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Schedule Duration</div>
            <div style={{ fontWeight: 600, fontSize: '0.9rem', color: 'var(--text-primary)', marginTop: '0.25rem' }}>
              {task.start_date ? new Date(task.start_date).toLocaleDateString() : 'N/A'} -{' '}
              {task.end_date ? new Date(task.end_date).toLocaleDateString() : 'N/A'}
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-card)',
            padding: '1.25rem',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              background: 'rgba(234, 179, 8, 0.1)',
              color: '#eab308',
            }}
          >
            <Clock size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Estimated Effort</div>
            <div style={{ fontWeight: 600, fontSize: '1.1rem', color: 'var(--text-primary)', marginTop: '0.2rem' }}>
              {task.estimated_hours || 0} Hours
            </div>
          </div>
        </div>

        <div
          style={{
            background: 'var(--bg-card)',
            padding: '1.25rem',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            display: 'flex',
            alignItems: 'center',
            gap: '1rem',
          }}
        >
          <div
            style={{
              padding: '0.75rem',
              borderRadius: '10px',
              background: 'rgba(168, 85, 247, 0.1)',
              color: '#a855f7',
            }}
          >
            <Layers size={24} />
          </div>
          <div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Overall Progress</div>
            <div style={{ marginTop: '0.35rem', minWidth: '120px' }}>
              <ProgressBar progress={task.progress || 0} size="md" showLabel />
            </div>
          </div>
        </div>
      </div>

      {/* 2. Task Details & Team Section */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
          gap: '1.5rem',
          marginBottom: '1.5rem',
        }}
      >
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            padding: '1.5rem',
          }}
        >
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '1rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={17} color="#38bdf8" />
            <span>Task Specifications</span>
          </h3>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
            <div>
              <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'block', marginBottom: '0.25rem' }}>Description</span>
              <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                {task.description || 'No detailed description provided for this task.'}
              </p>
            </div>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Work Category / WBS Type</span>
              <WbsTypeBadge type={task.wbs_type} />
            </div>

            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.85rem', color: 'var(--text-muted)' }}>Associated Milestone / Phase</span>
              <span style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                {task.wbs_name || 'Project Root'}
              </span>
            </div>
          </div>
        </div>

        {/* Team & Assigned Personnel */}
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            padding: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <User size={17} color="#a855f7" />
              <span>Assigned Personnel ({task.assigned_employees?.length || (task.assigned_employee_name ? 1 : 0)})</span>
            </h3>
            {canEditTask && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onNavigate(`project/workspace/${projectId}/task/edit/${taskId}`)}
                style={{ fontSize: '0.78rem', padding: '0.35rem 0.65rem' }}
              >
                Manage Staff
              </Button>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
            {task.assigned_employees && task.assigned_employees.length > 0 ? (
              task.assigned_employees.map((emp: any) => (
                <div
                  key={emp.employee_id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0.65rem 0.85rem',
                    borderRadius: '8px',
                    background: 'var(--bg-primary)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                    <div
                      style={{
                        width: '32px',
                        height: '32px',
                        borderRadius: '50%',
                        background: 'rgba(99, 102, 241, 0.15)',
                        color: '#6366f1',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontWeight: 700,
                        fontSize: '0.85rem',
                      }}
                    >
                      {emp.name?.[0]?.toUpperCase() || 'E'}
                    </div>
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>{emp.name}</div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                        {emp.designation || 'Staff'} • {emp.email || 'No email'}
                      </div>
                    </div>
                  </div>
                  <Badge variant="info" size="sm">Active Staff</Badge>
                </div>
              ))
            ) : task.assigned_employee_name ? (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.65rem',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  background: 'var(--bg-primary)',
                  border: '1px solid var(--border-color)',
                }}
              >
                <div
                  style={{
                    width: '32px',
                    height: '32px',
                    borderRadius: '50%',
                    background: 'rgba(99, 102, 241, 0.15)',
                    color: '#6366f1',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontWeight: 700,
                    fontSize: '0.85rem',
                  }}
                >
                  {task.assigned_employee_name[0]?.toUpperCase()}
                </div>
                <div>
                  <div style={{ fontWeight: 600, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                    {task.assigned_employee_name}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>Primary Assignee</div>
                </div>
              </div>
            ) : (
              <div style={{ color: 'var(--text-muted)', fontSize: '0.85rem', fontStyle: 'italic', padding: '0.5rem 0' }}>
                No personnel assigned yet. Assign staff via Edit Task.
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3. Employee Working Logs & Attendance History */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
          marginBottom: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <History size={17} color="#38bdf8" />
            <span>Employee Working Hours & Logs ({timesheets.length})</span>
          </h3>
          <Button
            variant="secondary"
            variant="primary"
            size="sm"
            onClick={() => onNavigate(`project/workspace/${projectId}/timesheets/new`)}
            onClick={() => setIsLogModalOpen(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem' }}
          >
            <Plus size={14} />
            <span>Log Time</span>
            <span>Add Work Log</span>
          </Button>
        </div>

        {timesheets.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No work logs submitted for this task yet. Click "Add Work Log" to register hours.
          </div>
        ) : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.86rem' }}>
              <thead>
                <tr style={{ borderBottom: '1.5px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left' }}>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Date</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Worker</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Worker / Employee</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Regular Hrs</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'right' }}>Overtime Hrs</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'center' }}>Status</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600 }}>Remarks</th>
                  <th style={{ padding: '0.6rem 0.75rem', fontWeight: 600, textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {timesheets.map((ts, idx) => (
                  <tr key={ts.id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <tr key={ts.id || ts.timesheet_id || idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-primary)', fontWeight: 500 }}>
                        {ts.date ? new Date(ts.date).toLocaleDateString() : 'N/A'}
                        {ts.date || ts.log_date ? new Date(ts.date || ts.log_date).toLocaleDateString() : 'N/A'}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-secondary)' }}>
                        {ts.worker_name || ts.employee_name || 'N/A'}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', color: '#38bdf8', fontWeight: 600, textAlign: 'right' }}>
                        {Number(ts.regular_hours || ts.hours || 0).toFixed(1)} hrs
                        {Number(ts.regular_hours || ts.working_hours || ts.hours || 0).toFixed(1)} hrs
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', color: '#f59e0b', fontWeight: 600, textAlign: 'right' }}>
                        {Number(ts.overtime_hours || 0).toFixed(1)} hrs
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                        <Badge variant={ts.status === 'approved' ? 'success' : ts.status === 'rejected' ? 'danger' : 'info'}>
                          {ts.status || 'logged'}
                        </Badge>
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', color: 'var(--text-muted)', fontSize: '0.82rem' }}>
                        {ts.notes || ts.remarks || '-'}
                        {ts.notes || ts.remarks || ts.comment || '-'}
                      </td>
                      <td style={{ padding: '0.65rem 0.75rem', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={() => handleDeleteLog(ts.id || ts.timesheet_id)}
                          title="Delete log"
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#ef4444',
                            cursor: 'pointer',
                            padding: '0.3rem',
                            borderRadius: '4px',
                          }}
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                ))}
                  </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Modal: Log Employee Working Time */}
      <Modal
        isOpen={isLogModalOpen}
        onClose={() => setIsLogModalOpen(false)}
        title="Log Employee Working Time"
      >
        <form onSubmit={handleSaveLog} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>
              Select Employee *
            </label>
            <select
              value={logEmployeeId}
              onChange={(e) => setLogEmployeeId(e.target.value)}
              required
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'var(--input-bg)',
                color: 'var(--text-primary)',
                fontSize: '0.88rem',
                fontWeight: 600,
              }}>
                👤 {user.name} ({user.employee_code || 'EMP'}) - Logged-in Staff
              </div>
            ) : (
              <select
                value={logEmployeeId}
                onChange={(e) => setLogEmployeeId(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '0.65rem 0.85rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-primary)',
                  color: 'var(--text-primary)',
                  fontSize: '0.88rem',
                }}
              >
                <option value="">Select an Employee</option>
                {task.assigned_employees && task.assigned_employees.length > 0 ? (
                  task.assigned_employees.map((emp: any) => (
                    <option key={emp.employee_id} value={emp.employee_id}>
                      {emp.name} ({emp.employee_code || 'EMP'}) - Assigned
                    </option>
                  ))
                ) : (
                  employeesList.map((emp: any) => (
                    <option key={emp.employee_id} value={emp.employee_id}>
                      {emp.name} ({emp.employee_code || 'EMP'})
                    </option>
                  ))
                )}
              )}
              {/* Other employees */}
              <optgroup label="All Employees">
                {employeesList.map((emp) => (
                  <option key={`all_${emp.employee_id}`} value={String(emp.employee_id)}>
                    {emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim()} ({emp.employee_code}) - {emp.role_name || 'Staff'}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <FormInput
            label="Log Date *"
            type="date"
            value={logDate}
            onChange={(e) => setLogDate(e.target.value)}
            required
          />

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <FormInput
              label="Regular Working Hours *"
              type="number"
              step="0.5"
              min="0.5"
              max="24"
              value={logWorkingHours}
              onChange={(e) => setLogWorkingHours(e.target.value)}
              required
            />
            <FormInput
              label="Overtime Hours"
              type="number"
              step="0.5"
              min="0"
              max="16"
              value={logOvertimeHours}
              onChange={(e) => setLogOvertimeHours(e.target.value)}
            />
          </div>

          <FormTextarea
            label="Work Summary / Remarks"
            value={logComment}
            onChange={(e) => setLogComment(e.target.value)}
            placeholder="Describe work completed during these hours..."
            rows={3}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button variant="secondary" type="button" onClick={() => setIsLogModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" disabled={isSavingLog}>
              {isSavingLog ? 'Logging Time...' : 'Save Time Log'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* 5. Site Survey & Inspection Reports (Contextual Reports & Photo Uploads) */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '1rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Camera size={17} color="#4ade80" />
            <span>Site Survey & Inspection Reports</span>
          </h3>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => onNavigate(`project/workspace/${projectId}/site-surveys`)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem' }}
          >
            <Camera size={14} />
            <span>Upload Survey / Photos</span>
          </Button>
        </div>

        {surveys.length === 0 ? (
          <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
            No site surveys recorded for this project yet.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1rem' }}>
            {surveys.map((sv) => (
              <div
                key={sv.survey_id || sv.id}
                style={{
                  padding: '1rem',
                  borderRadius: '10px',
                  background: 'var(--bg-card)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.5rem',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--text-primary)' }}>
                    {sv.survey_code || `Survey #${sv.survey_id}`}
                  </span>
                  <Badge variant={sv.status === 'completed' ? 'success' : 'info'}>
                    {sv.status || 'Recorded'}
                  </Badge>
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Date: {sv.survey_date ? new Date(sv.survey_date).toLocaleDateString() : 'N/A'}
                </div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                  Inspector: {sv.inspector_name || sv.conducted_by_name || 'Assigned Staff'}
                </div>
                {sv.report_file_url && (
                  <a
                    href={sv.report_file_url}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      marginTop: '0.5rem',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.8rem',
                      color: '#6366f1',
                      textDecoration: 'none',
                      fontWeight: 600,
                    }}
                  >
                    <FileText size={14} />
                    <span>View Survey PDF / Report</span>
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </DetailLayout>
  );
};
