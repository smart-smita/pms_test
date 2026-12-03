import React, { useEffect, useMemo, useState } from 'react';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { FormSelect } from '../components/forms/FormSelect';
import { FormInput } from '../components/forms/FormInput';
import { AttendanceGpsMapModal } from '../components/attendance/AttendanceGpsMapModal';
import { apiRequest } from '../services/api';
import { AttendanceLog, Task, Project } from '../types';
import { showSuccess, showError } from '../utils/toast';
import {
  MapPin,
  LogIn,
  LogOut,
  Navigation,
  Clock,
  Edit2,
  Trash2,
  Filter,
  RotateCcw,
  Settings,
  AlertCircle,
  CheckCircle2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const formatSafeTime = (dateVal: any): string => {
  if (!dateVal) return '-';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '-';
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
};

const toDateTimeLocal = (dateVal: any): string => {
  if (!dateVal) return '';
  const d = new Date(dateVal);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
};

export const Attendance: React.FC<{ projectId?: number }> = ({ projectId }) => {
  const { user } = useAuth();
  const role = user?.role_name || '';
  const isSuperAdmin = role === 'Super Admin';
  const isAdmin = role === 'Admin' || isSuperAdmin;
  const isManager = role === 'Manager';
  const isEmployee = !isAdmin && !isManager;

  const [activeSubTab, setActiveSubTab] = useState<'logs' | 'corrections'>('logs');
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [activeCheckIn, setActiveCheckIn] = useState<AttendanceLog | null>(null);
  const [dashboard, setDashboard] = useState<any>(null);
  const [corrections, setCorrections] = useState<any[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [nowClock, setNowClock] = useState(new Date());

  // Filter State
  const [filterProjectId, setFilterProjectId] = useState<number>(projectId || 0);
  const [filterEmployeeId, setFilterEmployeeId] = useState<number>(0);
  const [filterStartDate, setFilterStartDate] = useState<string>('');
  const [filterEndDate, setFilterEndDate] = useState<string>('');
  const [filterStatus, setFilterStatus] = useState<string>('');

  useEffect(() => {
    const t = setInterval(() => setNowClock(new Date()), 30000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (projectId) setFilterProjectId(projectId);
  }, [projectId]);

  // Punch In / Out GPS State
  const [isCheckInModalOpen, setIsCheckInModalOpen] = useState(false);
  const [modalProjectId, setModalProjectId] = useState<number>(projectId || 0);
  const [selectedTaskId, setSelectedTaskId] = useState<number>(0);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState<number>(0);
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [accuracyMeters, setAccuracyMeters] = useState<number | null>(null);
  const [address, setAddress] = useState<string>('');
  const [locationStatus, setLocationStatus] = useState<string>('Location requested only on Punch In / Punch Out');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Map, Edit, Delete, Correction, Settings Modals
  const [mapLog, setMapLog] = useState<any>(null);
  const [editingLog, setEditingLog] = useState<any>(null);
  const [editCheckInTime, setEditCheckInTime] = useState('');
  const [editCheckOutTime, setEditCheckOutTime] = useState('');
  const [editInAddress, setEditInAddress] = useState('');
  const [deletingLogId, setDeletingLogId] = useState<number | null>(null);

  const [isCorrModalOpen, setIsCorrModalOpen] = useState(false);
  const [corrForm, setCorrForm] = useState({
    correction_type: 'missed_punch_out' as 'missed_punch_in' | 'missed_punch_out' | 'time_adjustment',
    attendance_id: '',
    project_id: projectId ? String(projectId) : '',
    requested_date: new Date().toISOString().slice(0, 10),
    requested_check_in: '',
    requested_check_out: '',
    reason: '',
  });

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsForm, setSettingsForm] = useState<any>({
    work_start_time: '09:00:00',
    work_end_time: '18:00:00',
    late_grace_minutes: 15,
    early_leave_grace_minutes: 15,
    half_day_hours: 4,
    full_day_hours: 8,
    default_break_minutes: 60,
    max_gps_accuracy_meters: 200,
    geofence_mandatory: false,
    allow_outside_attendance: true,
  });

  const fetchAttendanceData = async () => {
    setIsLoading(true);
    const qs = new URLSearchParams();
    if (filterProjectId) qs.set('project_id', String(filterProjectId));
    if (filterEmployeeId) qs.set('employee_id', String(filterEmployeeId));
    if (filterStartDate) qs.set('start_date', filterStartDate);
    if (filterEndDate) qs.set('end_date', filterEndDate);
    if (filterStatus) qs.set('status', filterStatus);
    const qStr = qs.toString() ? `?${qs.toString()}` : '';

    const calls: Promise<any>[] = [
      apiRequest<AttendanceLog[]>(`/attendance/logs${qStr}`),
      apiRequest<AttendanceLog>('/attendance/active'),
      apiRequest<Task[]>('/tasks'),
      apiRequest<Project[]>('/projects'),
      apiRequest<any[]>('/attendance/corrections'),
    ];
    if (isAdmin) {
      calls.push(apiRequest<any>(`/attendance/dashboard${qStr}`));
      calls.push(apiRequest<any[]>('/employees'));
    } else if (isManager) {
      calls.push(Promise.resolve(null));
      calls.push(apiRequest<any[]>('/employees'));
    }

    const [lRes, aRes, tRes, pRes, cRes, dRes, eRes] = await Promise.all(calls);
    if (lRes?.success && lRes.data) setLogs(lRes.data);
    if (aRes?.success) setActiveCheckIn(aRes.data || null);
    if (tRes?.success && tRes.data) setTasks(tRes.data);
    if (pRes?.success && pRes.data) setProjects(pRes.data);
    if (cRes?.success && Array.isArray(cRes.data)) setCorrections(cRes.data);
    if (dRes?.success && dRes.data) setDashboard(dRes.data);
    if (eRes?.success && Array.isArray(eRes.data)) {
      setEmployees(eRes.data.filter((e: any) => e.status === 'active'));
    }
    setIsLoading(false);
  };

  useEffect(() => {
    fetchAttendanceData();
  }, [filterProjectId, filterEmployeeId, filterStartDate, filterEndDate, filterStatus]);

  const acquireSingleGpsReading = (): Promise<{ lat: number | null; lng: number | null; acc: number | null; addr: string }> => {
    return new Promise((resolve) => {
      setLocationStatus('Requesting one-time GPS location...');
      if (!navigator.geolocation) {
        setLocationStatus('Geolocation not supported by browser');
        return resolve({ lat: null, lng: null, acc: null, addr: 'GPS Unavailable' });
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          const acc = Math.round(pos.coords.accuracy || 0);
          const addr = `Site GPS: ${lat.toFixed(6)}, ${lng.toFixed(6)}`;
          setLatitude(lat);
          setLongitude(lng);
          setAccuracyMeters(acc);
          setAddress(addr);
          setLocationStatus(`GPS Locked (±${acc}m): ${lat.toFixed(5)}, ${lng.toFixed(5)}`);
          resolve({ lat, lng, acc, addr });
        },
        () => {
          setLocationStatus('GPS Permission Denied / Unavailable');
          setAddress('GPS Unavailable');
          resolve({ lat: null, lng: null, acc: null, addr: 'GPS Unavailable' });
        },
        { enableHighAccuracy: true, timeout: 8000 }
      );
    });
  };

  const handleOpenCheckInModal = () => {
    if (projectId) setModalProjectId(projectId);
    else if (projects.length > 0 && !modalProjectId) setModalProjectId(projects[0].project_id);
    setSelectedEmployeeId(0);
    acquireSingleGpsReading();
    setIsCheckInModalOpen(true);
  };

  const handlePerformCheckIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    const res = await apiRequest('/attendance/check-in', {
      method: 'POST',
      body: JSON.stringify({
        project_id: modalProjectId || undefined,
        task_id: selectedTaskId || undefined,
        employee_id: isAdmin && selectedEmployeeId ? selectedEmployeeId : undefined,
        latitude: latitude ?? undefined,
        longitude: longitude ?? undefined,
        accuracy_meters: accuracyMeters ?? undefined,
        address: address || undefined,
        device_info: navigator.userAgent.slice(0, 240),
      }),
    });
    setIsSubmitting(false);
    if (res.success) {
      showSuccess('GPS Punch-In recorded successfully.');
      setIsCheckInModalOpen(false);
      fetchAttendanceData();
    } else {
      showError(res.message || 'Punch-In failed.');
    }
  };

  const handlePerformCheckOut = async (attendanceId: number) => {
    setIsSubmitting(true);
    const gps = await acquireSingleGpsReading();
    const res = await apiRequest('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({
        attendance_id: attendanceId,
        latitude: gps.lat ?? undefined,
        longitude: gps.lng ?? undefined,
        accuracy_meters: gps.acc ?? undefined,
        address: gps.addr,
      }),
    });
    setIsSubmitting(false);
    if (res.success) {
      showSuccess('GPS Punch-Out recorded. Location collection stopped.');
      fetchAttendanceData();
    } else {
      showError(res.message || 'Punch-Out failed.');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const myTodayCompleted = useMemo(() => {
    if (activeCheckIn) return null;
    return logs.find(
      (l: any) =>
        Number(l.employee_id) === Number(user?.employee_id) &&
        String(l.attendance_date || '').slice(0, 10) === todayStr &&
        l.status === 'completed'
    );
  }, [logs, activeCheckIn, user?.employee_id, todayStr]);

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingLog) return;
    setIsSubmitting(true);
    const res = await apiRequest(`/attendance/${editingLog.attendance_id}`, {
      method: 'PUT',
      body: JSON.stringify({
        check_in_time: editCheckInTime,
        check_out_time: editCheckOutTime,
        in_address: editInAddress,
      }),
    });
    setIsSubmitting(false);
    if (res.success) {
      showSuccess('Attendance record updated.');
      setEditingLog(null);
      fetchAttendanceData();
    } else {
      showError(res.message || 'Failed to update record.');
    }
  };

  const handleConfirmSoftDelete = async () => {
    if (!deletingLogId) return;
    const res = await apiRequest(`/attendance/${deletingLogId}`, { method: 'DELETE' });
    setDeletingLogId(null);
    if (res.success) {
      showSuccess('Attendance record soft-deleted.');
      fetchAttendanceData();
    } else {
      showError(res.message || 'Delete failed.');
    }
  };

  const handleOpenSettings = async () => {
    const res = await apiRequest<any>('/attendance/settings');
    if (res.success && res.data) {
      setSettingsForm({
        ...res.data,
        geofence_mandatory: Boolean(res.data.geofence_mandatory),
        allow_outside_attendance: Boolean(res.data.allow_outside_attendance),
      });
    }
    setIsSettingsOpen(true);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/attendance/settings', {
      method: 'PUT',
      body: JSON.stringify({
        work_start_time: settingsForm.work_start_time,
        work_end_time: settingsForm.work_end_time,
        late_grace_minutes: Number(settingsForm.late_grace_minutes),
        early_leave_grace_minutes: Number(settingsForm.early_leave_grace_minutes),
        half_day_hours: Number(settingsForm.half_day_hours),
        full_day_hours: Number(settingsForm.full_day_hours),
        default_break_minutes: Number(settingsForm.default_break_minutes),
        max_gps_accuracy_meters: Number(settingsForm.max_gps_accuracy_meters),
        geofence_mandatory: Boolean(settingsForm.geofence_mandatory),
        allow_outside_attendance: Boolean(settingsForm.allow_outside_attendance),
      }),
    });
    if (res.success) {
      showSuccess('Attendance & geofence settings saved');
      setIsSettingsOpen(false);
    } else {
      showError(res.message || 'Failed to save settings');
    }
  };

  const handleSubmitCorrection = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await apiRequest('/attendance/corrections', {
      method: 'POST',
      body: JSON.stringify({
        attendance_id: corrForm.attendance_id ? Number(corrForm.attendance_id) : null,
        project_id: corrForm.project_id ? Number(corrForm.project_id) : null,
        correction_type: corrForm.correction_type,
        requested_date: corrForm.requested_date,
        requested_check_in: corrForm.requested_check_in ? corrForm.requested_check_in.replace('T', ' ') + ':00' : null,
        requested_check_out: corrForm.requested_check_out ? corrForm.requested_check_out.replace('T', ' ') + ':00' : null,
        reason: corrForm.reason,
      }),
    });
    if (res.success) {
      showSuccess('Correction request submitted');
      setIsCorrModalOpen(false);
      fetchAttendanceData();
    } else {
      showError(res.message || 'Failed to submit correction');
    }
  };

  const handleReviewCorrection = async (correctionId: number, action: 'approved' | 'rejected') => {
    const res = await apiRequest(`/attendance/corrections/${correctionId}/review`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (res.success) {
      showSuccess(`Correction ${action}`);
      fetchAttendanceData();
    } else {
      showError(res.message || 'Review failed');
    }
  };

  const employeeColumns: Column<AttendanceLog>[] = [
    ...(!isEmployee
      ? [
          {
            header: 'Employee',
            accessor: (r: any) => `${r.employee_name || 'Staff'} (${r.employee_code || '-'})`,
            csvAccessor: (r: any) => `${r.employee_name || 'Staff'} (${r.employee_code || '-'})`,
            sortKey: (r: any) => r.employee_name || '',
          },
        ]
      : []),
    { header: 'Date', accessor: (r: any) => String(r.attendance_date || '').slice(0, 10), sortKey: 'attendance_date' },
    {
      header: 'Project / Site',
      accessor: (r: any) => r.project_name || r.task_name || 'General Site',
      csvAccessor: (r: any) => r.project_name || r.task_name || 'General Site',
    },
    { header: 'Punch In', accessor: (r) => formatSafeTime(r.check_in_time), csvAccessor: (r) => formatSafeTime(r.check_in_time) },
    { header: 'Punch Out', accessor: (r) => formatSafeTime(r.check_out_time), csvAccessor: (r) => formatSafeTime(r.check_out_time) },
    {
      header: 'Net Hours',
      accessor: (r: any) => {
        const hrs = Number(r.net_working_hours ?? r.total_working_hours ?? 0);
        return (
          <span style={{ fontWeight: 700, color: hrs > 0 ? '#10b981' : '#f59e0b' }}>
            {hrs > 0 ? `${hrs} hrs` : 'Active'}
          </span>
        );
      },
      csvAccessor: (r: any) => `${Number(r.net_working_hours ?? r.total_working_hours ?? 0)} hrs`,
    },
    {
      header: 'GPS Status',
      accessor: (r: any) => (
        <Badge variant={r.in_status === 'inside' && !r.geofence_exception ? 'success' : 'warning'}>
          {r.in_status === 'inside' && !r.geofence_exception ? 'Verified' : 'Exception / Outside'}
        </Badge>
      ),
      csvAccessor: (r: any) => (r.in_status === 'inside' ? 'Verified' : 'Outside'),
    },
    {
      header: 'Attendance',
      accessor: (r: any) => {
        if (r.status === 'open') return <Badge variant="info">Punched In</Badge>;
        if (r.status === 'missing_checkout') return <Badge variant="danger">Incomplete</Badge>;
        return <Badge variant="success">{String(r.attendance_grade || 'Present').replace('_', ' ')}</Badge>;
      },
      csvAccessor: (r: any) => r.attendance_grade || r.status,
    },
  ];

  const modalAvailableTasks = tasks.filter((t) => !modalProjectId || Number(t.project_id) === modalProjectId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {/* Header */}
      <div className="page-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h1 className="page-title">GPS Attendance &amp; Geofence Tracking</h1>
          <p className="page-subtitle">One-time Punch In / Punch Out GPS capture with project geofencing &amp; working hours</p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <Button variant="secondary" onClick={() => setIsCorrModalOpen(true)}>
            <AlertCircle size={15} /> Missed Punch Request
          </Button>
          {isAdmin && (
            <Button variant="secondary" onClick={handleOpenSettings}>
              <Settings size={15} /> Attendance &amp; Geofence Rules
            </Button>
          )}
          <Button variant="primary" onClick={handleOpenCheckInModal}>
            <LogIn size={16} /> {isAdmin ? 'Punch / Log Attendance' : 'GPS Punch In'}
          </Button>
        </div>
      </div>

      {/* Mobile-Responsive Punch Card (Employee & Manager) */}
      {(isEmployee || isManager) && (
        <div className="glass-card" style={{ padding: '1.15rem 1.35rem', border: '1px solid rgba(79, 70, 229, 0.3)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                {nowClock.toLocaleDateString(undefined, { weekday: 'long', year: 'numeric', month: 'short', day: 'numeric' })} •{' '}
                {nowClock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div style={{ fontSize: '1.05rem', fontWeight: 800, marginTop: '0.2rem' }}>
                {activeCheckIn
                  ? `Punched In — ${(activeCheckIn as any).project_name || activeCheckIn.task_name || 'Assigned Site'}`
                  : myTodayCompleted
                    ? `Completed for Today (${Number((myTodayCompleted as any).net_working_hours ?? myTodayCompleted.total_working_hours ?? 0)} hrs)`
                    : 'Ready to Punch In'}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem', marginTop: '0.25rem' }}>
                <ShieldCheck size={14} color="#10b981" />
                <span>GPS is captured only at Punch In and Punch Out. No background tracking after Punch Out.</span>
              </div>
            </div>
            <div>
              {activeCheckIn ? (
                <Button variant="danger" onClick={() => handlePerformCheckOut(activeCheckIn.attendance_id)} disabled={isSubmitting}>
                  <LogOut size={16} /> {isSubmitting ? 'Locking GPS...' : 'Punch Out (GPS)'}
                </Button>
              ) : myTodayCompleted ? (
                <Badge variant="success">Completed for Today</Badge>
              ) : (
                <Button variant="primary" onClick={handleOpenCheckInModal}>
                  <LogIn size={16} /> Punch In (GPS)
                </Button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Admin / Super Admin Dashboard KPIs */}
      {isAdmin && dashboard && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(145px, 1fr))', gap: '0.65rem' }}>
          {[
            { label: 'Employees', val: dashboard.total_employees, color: '#4f46e5' },
            { label: 'Managers', val: dashboard.total_managers, color: '#6366f1' },
            { label: 'Present', val: dashboard.present_today, color: '#10b981' },
            { label: 'Absent', val: dashboard.absent_today, color: '#ef4444' },
            { label: 'Late Arrivals', val: dashboard.late_arrivals, color: '#f59e0b' },
            { label: 'Punched In', val: dashboard.currently_punched_in, color: '#0ea5e9' },
            { label: 'Punched Out', val: dashboard.punched_out, color: '#059669' },
            { label: 'Incomplete', val: dashboard.incomplete_attendance, color: '#dc2626' },
            { label: 'Total Hours', val: `${dashboard.total_working_hours}h`, color: 'var(--text-primary)' },
          ].map((k) => (
            <div key={k.label} className="glass-card" style={{ padding: '0.75rem 0.9rem' }}>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>{k.label}</div>
              <div style={{ fontSize: '1.1rem', fontWeight: 800, color: k.color, marginTop: '0.15rem' }}>{k.val}</div>
            </div>
          ))}
        </div>
      )}

      {/* Sub-Tabs: Attendance History vs Corrections */}
      <div style={{ display: 'flex', gap: '0.5rem' }}>
        <Button variant={activeSubTab === 'logs' ? 'primary' : 'secondary'} onClick={() => setActiveSubTab('logs')}>
          <Clock size={14} /> Attendance History ({logs.length})
        </Button>
        <Button variant={activeSubTab === 'corrections' ? 'primary' : 'secondary'} onClick={() => setActiveSubTab('corrections')}>
          <AlertCircle size={14} /> Missed Punch &amp; Corrections ({corrections.length})
        </Button>
      </div>

      {activeSubTab === 'logs' ? (
        <>
          {/* Filter Bar */}
          <div className="glass-card" style={{ padding: '0.9rem 1.15rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem', flexWrap: 'wrap' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontWeight: 600, fontSize: '0.84rem' }}>
                <Filter size={15} color="#6366f1" /> Filters:
              </span>
              <select className="form-select" value={filterProjectId} onChange={(e) => setFilterProjectId(Number(e.target.value) || 0)} style={{ width: '185px', fontSize: '0.82rem' }}>
                <option value={0}>All Projects</option>
                {projects.map((p) => (
                  <option key={p.project_id} value={p.project_id}>{p.project_name}</option>
                ))}
              </select>
              {!isEmployee && (
                <select className="form-select" value={filterEmployeeId} onChange={(e) => setFilterEmployeeId(Number(e.target.value) || 0)} style={{ width: '185px', fontSize: '0.82rem' }}>
                  <option value={0}>All Staff</option>
                  {employees.map((emp) => (
                    <option key={emp.employee_id} value={emp.employee_id}>{emp.name}</option>
                  ))}
                </select>
              )}
              <input type="date" className="form-input" value={filterStartDate} onChange={(e) => setFilterStartDate(e.target.value)} style={{ width: '145px', fontSize: '0.82rem' }} />
              <input type="date" className="form-input" value={filterEndDate} onChange={(e) => setFilterEndDate(e.target.value)} style={{ width: '145px', fontSize: '0.82rem' }} />
              <select className="form-select" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} style={{ width: '145px', fontSize: '0.82rem' }}>
                <option value="">All Statuses</option>
                <option value="open">Punched In</option>
                <option value="completed">Completed</option>
                <option value="missing_checkout">Incomplete</option>
              </select>
              {(filterProjectId || filterEmployeeId || filterStartDate || filterEndDate || filterStatus) && (
                <Button variant="secondary" onClick={() => { setFilterProjectId(0); setFilterEmployeeId(0); setFilterStartDate(''); setFilterEndDate(''); setFilterStatus(''); }}>
                  <RotateCcw size={13} /> Reset
                </Button>
              )}
            </div>
          </div>

          <div className="glass-card">
            <DataTable
              columns={employeeColumns}
              data={logs}
              searchPlaceholder="Search attendance logs..."
              exportFilename="gps_attendance_logs"
              isLoading={isLoading}
              actions={(row: AttendanceLog) => (
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <Button variant="secondary" onClick={() => setMapLog(row)} title="View GPS Map">
                    <MapPin size={13} /> Map
                  </Button>
                  {isAdmin && (
                    <>
                      <button
                        onClick={() => {
                          setEditingLog(row);
                          setEditCheckInTime(toDateTimeLocal(row.check_in_time));
                          setEditCheckOutTime(toDateTimeLocal(row.check_out_time));
                          setEditInAddress(row.in_address || '');
                        }}
                        title="Edit Record"
                        style={{ background: 'rgba(99, 102, 241, 0.1)', border: 'none', color: '#6366f1', padding: '0.4rem', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        <Edit2 size={14} />
                      </button>
                      <button
                        onClick={() => setDeletingLogId(row.attendance_id)}
                        title="Soft Delete"
                        style={{ background: 'rgba(239, 68, 68, 0.1)', border: 'none', color: '#ef4444', padding: '0.4rem', borderRadius: '6px', cursor: 'pointer' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              )}
            />
          </div>
        </>
      ) : (
        <div className="glass-card" style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border-color)', background: 'var(--bg-secondary)', textAlign: 'left' }}>
                <th style={{ padding: '0.65rem 0.85rem' }}>Employee</th>
                <th style={{ padding: '0.65rem 0.85rem' }}>Type</th>
                <th style={{ padding: '0.65rem 0.85rem' }}>Date</th>
                <th style={{ padding: '0.65rem 0.85rem' }}>Requested Times</th>
                <th style={{ padding: '0.65rem 0.85rem' }}>Reason</th>
                <th style={{ padding: '0.65rem 0.85rem' }}>Status</th>
                {(isAdmin || isManager) && <th style={{ padding: '0.65rem 0.85rem', textAlign: 'right' }}>Review</th>}
              </tr>
            </thead>
            <tbody>
              {corrections.length === 0 ? (
                <tr><td colSpan={7} style={{ padding: '1.25rem', textAlign: 'center', color: 'var(--text-muted)' }}>No correction requests found.</td></tr>
              ) : (
                corrections.map((c) => (
                  <tr key={c.correction_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                    <td style={{ padding: '0.6rem 0.85rem', fontWeight: 600 }}>{c.employee_name}</td>
                    <td style={{ padding: '0.6rem 0.85rem' }}>{String(c.correction_type || '').replace(/_/g, ' ')}</td>
                    <td style={{ padding: '0.6rem 0.85rem' }}>{String(c.requested_date || '').slice(0, 10)}</td>
                    <td style={{ padding: '0.6rem 0.85rem', fontSize: '0.78rem' }}>
                      {c.requested_check_in ? `In: ${formatSafeTime(c.requested_check_in)}` : ''}{' '}
                      {c.requested_check_out ? `Out: ${formatSafeTime(c.requested_check_out)}` : ''}
                    </td>
                    <td style={{ padding: '0.6rem 0.85rem' }}>{c.reason}</td>
                    <td style={{ padding: '0.6rem 0.85rem' }}>
                      <Badge variant={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'danger' : 'warning'}>{c.status}</Badge>
                    </td>
                    {(isAdmin || isManager) && (
                      <td style={{ padding: '0.6rem 0.85rem', textAlign: 'right' }}>
                        {c.status === 'pending' ? (
                          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.35rem' }}>
                            <Button variant="primary" onClick={() => handleReviewCorrection(c.correction_id, 'approved')}>
                              <CheckCircle2 size={12} /> Approve
                            </Button>
                            <Button variant="secondary" onClick={() => handleReviewCorrection(c.correction_id, 'rejected')} style={{ color: 'var(--danger)' }}>
                              Reject
                            </Button>
                          </div>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>By {c.reviewed_by_name || 'Reviewer'}</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* GPS Map Modal */}
      <AttendanceGpsMapModal log={mapLog} onClose={() => setMapLog(null)} />

      {/* Punch In Modal */}
      <Modal isOpen={isCheckInModalOpen} onClose={() => setIsCheckInModalOpen(false)} title="GPS Site Punch-In">
        <form noValidate onSubmit={handlePerformCheckIn}>
          {isAdmin && (
            <FormSelect
              label="Select Employee (Punch on Behalf)"
              value={selectedEmployeeId}
              onChange={(e) => setSelectedEmployeeId(parseInt(e.target.value, 10) || 0)}
              options={[
                { value: 0, label: '-- Punch In Myself --' },
                ...employees.map((emp) => ({ value: emp.employee_id, label: `${emp.name} (${emp.employee_code})` })),
              ]}
            />
          )}
          <FormSelect
            label="Project / Site *"
            value={modalProjectId}
            onChange={(e) => {
              const pId = parseInt(e.target.value, 10) || 0;
              setModalProjectId(pId);
              const matching = tasks.filter((t) => !pId || Number(t.project_id) === pId);
              setSelectedTaskId(matching.length > 0 ? matching[0].task_id : 0);
            }}
            options={[
              { value: 0, label: '-- Select Project --' },
              ...projects.map((p) => ({ value: p.project_id, label: p.project_name })),
            ]}
          />
          <FormSelect
            label="Task (Optional)"
            value={selectedTaskId}
            onChange={(e) => setSelectedTaskId(parseInt(e.target.value, 10) || 0)}
            options={[
              { value: 0, label: '-- General Site Attendance --' },
              ...modalAvailableTasks.map((t) => ({ value: t.task_id, label: `${t.task_name}` })),
            ]}
          />
          <div className="form-group">
            <label className="form-label">One-Time GPS Verification</label>
            <div style={{ padding: '0.75rem', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', fontSize: '0.82rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: latitude ? '#10b981' : 'var(--text-secondary)' }}>
                <Navigation size={15} /> {locationStatus}
              </span>
              <Button type="button" variant="secondary" onClick={acquireSingleGpsReading}>Refresh GPS</Button>
            </div>
          </div>
          <FormInput label="Site Location Note" type="text" value={address} onChange={(e) => setAddress(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCheckInModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}><LogIn size={16} /> {isSubmitting ? 'Recording...' : 'Confirm Punch In'}</Button>
          </div>
        </form>
      </Modal>

      {/* Missed Punch / Correction Modal */}
      <Modal isOpen={isCorrModalOpen} onClose={() => setIsCorrModalOpen(false)} title="Submit Missed Punch / Correction Request" size="sm">
        <form onSubmit={handleSubmitCorrection} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label className="form-label">Correction Type *</label>
            <select className="form-select" value={corrForm.correction_type} onChange={(e: any) => setCorrForm({ ...corrForm, correction_type: e.target.value })}>
              <option value="missed_punch_out">Missed Punch Out</option>
              <option value="missed_punch_in">Missed Punch In</option>
              <option value="time_adjustment">Time Adjustment</option>
            </select>
          </div>
          <div>
            <label className="form-label">Date *</label>
            <input type="date" className="form-input" required value={corrForm.requested_date} onChange={(e) => setCorrForm({ ...corrForm, requested_date: e.target.value })} />
          </div>
          <div>
            <label className="form-label">Requested Punch In</label>
            <input type="datetime-local" className="form-input" value={corrForm.requested_check_in} onChange={(e) => setCorrForm({ ...corrForm, requested_check_in: e.target.value })} />
          </div>
          <div>
            <label className="form-label">Requested Punch Out</label>
            <input type="datetime-local" className="form-input" value={corrForm.requested_check_out} onChange={(e) => setCorrForm({ ...corrForm, requested_check_out: e.target.value })} />
          </div>
          <div>
            <label className="form-label">Reason *</label>
            <textarea className="form-input" rows={3} required value={corrForm.reason} onChange={(e) => setCorrForm({ ...corrForm, reason: e.target.value })} placeholder="Explain missed punch or GPS issue..." />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCorrModalOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Submit Request</Button>
          </div>
        </form>
      </Modal>

      {/* Attendance & Geofence Settings Modal */}
      <Modal isOpen={isSettingsOpen} onClose={() => setIsSettingsOpen(false)} title="Attendance & GPS Geofence Settings" size="md">
        <form onSubmit={handleSaveSettings} style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div><label className="form-label">Work Start Time</label><input type="time" className="form-input" value={String(settingsForm.work_start_time || '09:00').slice(0, 5)} onChange={(e) => setSettingsForm({ ...settingsForm, work_start_time: `${e.target.value}:00` })} /></div>
            <div><label className="form-label">Work End Time</label><input type="time" className="form-input" value={String(settingsForm.work_end_time || '18:00').slice(0, 5)} onChange={(e) => setSettingsForm({ ...settingsForm, work_end_time: `${e.target.value}:00` })} /></div>
            <div><label className="form-label">Late Grace (mins)</label><input type="number" className="form-input" value={settingsForm.late_grace_minutes} onChange={(e) => setSettingsForm({ ...settingsForm, late_grace_minutes: Number(e.target.value) })} /></div>
            <div><label className="form-label">Default Break (mins)</label><input type="number" className="form-input" value={settingsForm.default_break_minutes} onChange={(e) => setSettingsForm({ ...settingsForm, default_break_minutes: Number(e.target.value) })} /></div>
            <div><label className="form-label">Half Day Hours</label><input type="number" step="0.5" className="form-input" value={settingsForm.half_day_hours} onChange={(e) => setSettingsForm({ ...settingsForm, half_day_hours: Number(e.target.value) })} /></div>
            <div><label className="form-label">Full Day Hours</label><input type="number" step="0.5" className="form-input" value={settingsForm.full_day_hours} onChange={(e) => setSettingsForm({ ...settingsForm, full_day_hours: Number(e.target.value) })} /></div>
            <div><label className="form-label">Max GPS Accuracy (m)</label><input type="number" className="form-input" value={settingsForm.max_gps_accuracy_meters} onChange={(e) => setSettingsForm({ ...settingsForm, max_gps_accuracy_meters: Number(e.target.value) })} /></div>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
            <input type="checkbox" checked={Boolean(settingsForm.geofence_mandatory)} onChange={(e) => setSettingsForm({ ...settingsForm, geofence_mandatory: e.target.checked })} /> Geofence Mandatory
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}>
            <input type="checkbox" checked={Boolean(settingsForm.allow_outside_attendance)} onChange={(e) => setSettingsForm({ ...settingsForm, allow_outside_attendance: e.target.checked })} /> Allow Outside-Geofence Attendance (Flag as Exception)
          </label>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsSettingsOpen(false)}>Cancel</Button>
            <Button type="submit" variant="primary">Save Settings</Button>
          </div>
        </form>
      </Modal>

      {/* Admin Edit Modal */}
      <Modal isOpen={!!editingLog} onClose={() => setEditingLog(null)} title="Edit Attendance Record">
        <form onSubmit={handleSaveEdit}>
          <FormInput label="Check-In Time" type="datetime-local" value={editCheckInTime} onChange={(e) => setEditCheckInTime(e.target.value)} />
          <FormInput label="Check-Out Time" type="datetime-local" value={editCheckOutTime} onChange={(e) => setEditCheckOutTime(e.target.value)} />
          <FormInput label="Location Address" type="text" value={editInAddress} onChange={(e) => setEditInAddress(e.target.value)} />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button type="button" variant="secondary" onClick={() => setEditingLog(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>Save Changes</Button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal isOpen={!!deletingLogId} onClose={() => setDeletingLogId(null)} title="Confirm Soft Delete">
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '1.5rem' }}>
          Are you sure you want to soft-delete this attendance record?
        </p>
        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem' }}>
          <Button variant="secondary" onClick={() => setDeletingLogId(null)}>Cancel</Button>
          <Button variant="danger" onClick={handleConfirmSoftDelete}>Soft Delete Record</Button>
        </div>
      </Modal>
    </div>
  );
};
