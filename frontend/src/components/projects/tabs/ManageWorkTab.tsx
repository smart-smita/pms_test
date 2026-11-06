import React, { useState, useEffect } from 'react';
import {
  Briefcase, Layers, Plus, Clock, Upload, ArrowLeft, Calendar, FileText, CheckCircle2,
  AlertTriangle, TrendingDown, RefreshCw, Zap, CheckSquare
} from 'lucide-react';
import { apiRequest } from '../../../services/api';
import { Project, ProjectWBS } from '../../../types';
import { showSuccess, showError } from '../../../utils/toast';
import { Modal } from '../../common/Modal';
import { Button } from '../../common/Button';
import { FormInput } from '../../forms/FormInput';
import { FormSelect } from '../../forms/FormSelect';

interface Props {
  projectId: number;
  onNavigate: (path: string) => void;
  canManage: boolean;
}

const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const ManageWorkTab: React.FC<Props> = ({ projectId, onNavigate, canManage }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<number | ''>(projectId || '');
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  const [wbsList, setWbsList] = useState<ProjectWBS[]>([]);
  const [masterWbsList, setMasterWbsList] = useState<any[]>([]);
  const [projectTypes, setProjectTypes] = useState<any[]>([]);
  const [selectedProjectTypeFilter, setSelectedProjectTypeFilter] = useState<string>('all');

  // UI State
  const [isAddWbsOpen, setIsAddWbsOpen] = useState(false);
  const [isLogWorkOpen, setIsLogWorkOpen] = useState(false);
  const [selectedWbsForLog, setSelectedWbsForLog] = useState<number | ''>('');

  // Add WBS Form State
  const [wbsForm, setWbsForm] = useState({
    wbs_id: '',
    wbs_name: '',
    wbs_code: '',
    custom_wbs_name: '',
    start_date: '',
    end_date: '',
    total_hours: 0,
    budget_amount: 0,
    note: ''
  });

  // WBS Log Time Form State (ONLY WBS Name, Plan Start/End/Hrs, Actual Start/End/Hrs)
  const [logForm, setLogForm] = useState({
    wbs_id: 0,
    wbs_name: '',
    start_date: '',
    end_date: '',
    total_hours: 0,
    actual_start_date: '',
    actual_end_date: '',
    actual_hours: 0,
  });

  const [isSavingLog, setIsSavingLog] = useState(false);

  useEffect(() => {
    if (projectId && projectId !== selectedProjectId) {
      setSelectedProjectId(projectId);
    }
  }, [projectId]);

  useEffect(() => {
    fetchInitialData();
  }, []);

  useEffect(() => {
    if (selectedProjectId) {
      const pId = Number(selectedProjectId);
      if (projects.length > 0) {
        const found = projects.find(p => p.project_id === pId) || null;
        setSelectedProject(found);
        if (found && found.project_type_name) {
          setSelectedProjectTypeFilter(found.project_type_name);
        } else {
          setSelectedProjectTypeFilter('all');
        }
      }
      fetchProjectData(pId);
    } else {
      setSelectedProject(null);
      setWbsList([]);
    }
  }, [selectedProjectId, projects]);

  const fetchInitialData = async () => {
    try {
      const [pRes, ptWbsRes, ptRes] = await Promise.all([
        apiRequest<Project[]>('/projects'),
        apiRequest<{ allWbs: any[]; templateWbs: any[]; masterWbs: any[] }>('/wbs/project-type-wise'),
        apiRequest<any[]>('/masters/project-types'),
      ]);

      if (pRes.success && pRes.data) {
        setProjects(pRes.data);
        if (pRes.data.length > 0 && !selectedProjectId) {
          setSelectedProjectId(pRes.data[0].project_id);
        }
      }

      if (ptWbsRes.success && ptWbsRes.data) {
        setMasterWbsList(ptWbsRes.data.allWbs || []);
      } else {
        // Fallback to standard master list
        const fallbackRes = await apiRequest<any[]>('/wbs');
        if (fallbackRes.success && fallbackRes.data) {
          setMasterWbsList(fallbackRes.data.map((m: any) => ({
            ...m,
            raw_id: m.id || m.wbs_id,
            project_type_name: 'General / Master WBS'
          })));
        }
      }

      if (ptRes.success && ptRes.data) {
        setProjectTypes(ptRes.data);
      }
    } catch (err) {
      console.error('Error fetching initial work management data', err);
    }
  };

  const fetchProjectData = async (pId: number) => {
    try {
      const wbsRes = await apiRequest<ProjectWBS[]>(`/projects/${pId}/wbs`);
      if (wbsRes.success && wbsRes.data) {
        setWbsList(wbsRes.data);
      }
    } catch (err) {
      console.error('Error loading project WBS allocations', err);
    }
  };

  // Group master WBS items project-type-wise
  const groupedWbs = masterWbsList.reduce((acc: Record<string, any[]>, item: any) => {
    const typeName = item.project_type_name || 'General / Master WBS';
    if (!acc[typeName]) acc[typeName] = [];
    if (!acc[typeName].some((x: any) => x.wbs_name.toLowerCase() === item.wbs_name.toLowerCase())) {
      acc[typeName].push(item);
    }
    return acc;
  }, {});

  const openAddWbsModal = () => {
    const projStart = selectedProject?.start_date ? selectedProject.start_date.substring(0, 10) : getTodayStr();
    const projEnd = selectedProject?.end_date ? selectedProject.end_date.substring(0, 10) : '';
    setWbsForm({
      wbs_id: '',
      wbs_name: '',
      wbs_code: '',
      custom_wbs_name: '',
      start_date: projStart,
      end_date: projEnd,
      total_hours: 0,
      budget_amount: 0,
      note: ''
    });
    if (selectedProject?.project_type_name) {
      setSelectedProjectTypeFilter(selectedProject.project_type_name);
    } else {
      setSelectedProjectTypeFilter('all');
    }
    setIsAddWbsOpen(true);
  };

  const handleAddWbs = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      let finalWbsName = wbsForm.wbs_name;
      let finalWbsCode = wbsForm.wbs_code;
      let finalWbsId = wbsForm.wbs_id && wbsForm.wbs_id !== '__custom__' ? Number(wbsForm.wbs_id) : undefined;

      if (wbsForm.wbs_id === '__custom__') {
        if (!wbsForm.custom_wbs_name.trim()) {
          showError('Please enter a custom WBS name');
          return;
        }
        finalWbsName = wbsForm.custom_wbs_name.trim();
        finalWbsCode = `WBS-${Date.now().toString().slice(-4)}`;
        finalWbsId = undefined;
      }

      if (!finalWbsName) {
        showError('Please select or enter a WBS Name');
        return;
      }

      const payload = {
        project_id: Number(selectedProjectId),
        wbs_id: finalWbsId,
        wbs_name: finalWbsName,
        wbs_code: finalWbsCode,
        start_date: wbsForm.start_date || selectedProject?.start_date || null,
        end_date: wbsForm.end_date || selectedProject?.end_date || null,
        total_hours: Number(wbsForm.total_hours) || 0,
        budget_amount: Number(wbsForm.budget_amount) || 0,
        note: wbsForm.note
      };

      const res = await apiRequest('/wbs/project-wbs', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (res.success) {
        showSuccess(`WBS '${finalWbsName}' added to project successfully`);
        setIsAddWbsOpen(false);
        fetchProjectData(Number(selectedProjectId));
      } else {
        showError(res.message || 'Failed to add WBS');
      }
    } catch (err: any) {
      showError(err.message || 'Error adding WBS');
    }
  };

  // Open Log Time Form with ONLY WBS Name, Plan Start/End/Hrs, Actual Start/End/Hrs
  const handleOpenLog = (wbs: any) => {
    const rawStart = wbs.start_date || selectedProject?.start_date;
    const rawEnd = wbs.end_date || selectedProject?.end_date;
    const rawActStart = wbs.actual_start_date || wbs.computed_actual_start_date;
    const rawActEnd = wbs.actual_end_date || wbs.computed_actual_end_date;

    setSelectedWbsForLog(wbs.id);
    setLogForm({
      wbs_id: wbs.id,
      wbs_name: wbs.wbs_name || 'Selected WBS',
      start_date: rawStart ? rawStart.substring(0, 10) : '',
      end_date: rawEnd ? rawEnd.substring(0, 10) : '',
      total_hours: Number(wbs.total_hours) || 0,
      actual_start_date: rawActStart ? rawActStart.substring(0, 10) : '',
      actual_end_date: rawActEnd ? rawActEnd.substring(0, 10) : '',
      actual_hours: Number(wbs.actual_hours || wbs.logged_actual_hours || 0),
    });
    setIsLogWorkOpen(true);
  };

  // Save WBS Time (takes ONLY WBS Name, Plan Start & End Date, Plan Hrs, Actual Start & End Date, Actual Hrs)
  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWbsForLog) return;
    setIsSavingLog(true);

    try {
      const payload = {
        start_date: logForm.start_date || null,
        end_date: logForm.end_date || null,
        total_hours: Number(logForm.total_hours) || 0,
        actual_start_date: logForm.actual_start_date || null,
        actual_end_date: logForm.actual_end_date || null,
        actual_hours: Number(logForm.actual_hours) || 0,
      };

      const res = await apiRequest(`/wbs/project-wbs/${selectedWbsForLog}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        showSuccess(`Time and schedule for '${logForm.wbs_name}' logged successfully!`);
        setIsLogWorkOpen(false);

        // Check if an actual_end_date was logged that exceeded the planned end_date
        if (logForm.actual_end_date && logForm.end_date && logForm.actual_end_date > logForm.end_date) {
          const actEnd = new Date(logForm.actual_end_date).getTime();
          const plnEnd = new Date(logForm.end_date).getTime();
          const delayDays = Math.round((actEnd - plnEnd) / (1000 * 60 * 60 * 24));
          if (delayDays > 0) {
            await handleCascadeSchedule(selectedWbsForLog, delayDays);
          } else {
            fetchProjectData(Number(selectedProjectId));
          }
        } else {
          fetchProjectData(Number(selectedProjectId));
        }
      } else {
        showError(res.message || 'Failed to update WBS schedule');
      }
    } catch (err: any) {
      showError(err.message || 'Error updating WBS schedule');
    } finally {
      setIsSavingLog(false);
    }
  };

  const [isCascading, setIsCascading] = useState(false);

  const handleCascadeSchedule = async (sourceWbsId?: number, delayDays?: number) => {
    if (!selectedProjectId) return;
    setIsCascading(true);
    try {
      const res = await apiRequest<{ affectedCount: number; updatedWbs: any[] }>(
        `/projects/${selectedProjectId}/wbs/cascade-schedule`,
        {
          method: 'POST',
          body: JSON.stringify({
            sourceWbsId: sourceWbsId || undefined,
            delayDays: delayDays || undefined,
          }),
        }
      );
      if (res.success) {
        showSuccess(res.message || 'Sequential WBS schedule successfully auto-aligned!');
        fetchProjectData(Number(selectedProjectId));
      } else {
        showError(res.message || 'Failed to auto-align WBS schedule');
      }
    } catch (err: any) {
      showError(err.message || 'Error auto-aligning WBS schedule');
    } finally {
      setIsCascading(false);
    }
  };

  const totalWbsCount = wbsList.length;
  const totalPlannedHrs = wbsList.reduce((sum, wbs) => sum + (Number(wbs.total_hours) || 0), 0);
  const totalActualHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.actual_hours || wbs.logged_actual_hours) || 0), 0);
  const totalExtraHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.extra_hours) || 0), 0);
  const totalLowHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.low_hours) || 0), 0);
  const totalTasksCount = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.total_tasks) || 0), 0);
  const completedTasksCount = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.completed_tasks) || 0), 0);
  const overallProgress = totalPlannedHrs > 0 ? ((totalActualHrs / totalPlannedHrs) * 100).toFixed(1) : '0.0';

  const currentWbs = wbsList.find(w => w.id === selectedWbsForLog);

  return (
    <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {!isLogWorkOpen && (
        <div className="page-header" style={{ marginBottom: '0.25rem' }}>
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.35rem' }}>
              <Briefcase size={22} style={{ color: '#6366f1' }} /> Project Master / Manage Project Work
            </h1>
            <p className="page-subtitle">
              Manage project work breakdown structures, track task-wise and hours-wise progress, monitor extra/low hours, and auto-align deadline schedules.
            </p>
          </div>
        </div>
      )}

      {!isLogWorkOpen && (
        <div style={{ background: 'var(--bg-surface)', padding: '1.5rem', borderRadius: '12px', border: '1px solid var(--border-color)', marginBottom: '0.5rem' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '1rem', alignItems: 'center' }}>
            <div>
              <FormSelect
                label="Project Name"
                value={selectedProjectId}
                onChange={e => setSelectedProjectId(e.target.value ? Number(e.target.value) : '')}
                options={[
                  { value: '', label: 'Select project' },
                  ...projects.map(p => ({ value: p.project_id, label: p.project_name }))
                ]}
                style={{ width: '100%', background: 'var(--bg-card)' }}
              />
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>PROJECT TYPE</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, marginTop: '0.2rem', color: 'var(--accent-primary, #6366f1)' }}>
                {selectedProject?.project_type_name || 'General'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                Ref: PRJ-{selectedProject ? selectedProject.project_id : '-'}
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '0.75rem 1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>CLIENT NAME</div>
              <div style={{ fontSize: '0.95rem', fontWeight: 600, marginTop: '0.2rem', color: 'var(--text-primary)' }}>
                {selectedProject?.customer_name || 'Direct Client'}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                Start: {selectedProject?.start_date ? selectedProject.start_date.substring(0, 10) : '-'}
              </div>
            </div>
          </div>

          {/* Metric / KPI Cards (Enhanced with Extra Hours Overrun, Low Hours Buffer, and Tasks Summary) */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total WBS</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>{totalWbsCount}</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{totalTasksCount} child tasks</div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Layers size={18} color="#6366f1" />
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total Planned Hours</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>{totalPlannedHrs.toLocaleString()} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Allocated budget</div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Clock size={18} color="#10b981" />
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total Actual Hours</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>{totalActualHrs.toLocaleString()} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span></div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Logged via timesheet/labour</div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Upload size={18} color="#3b82f6" />
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: totalExtraHrs > 0 ? '#f59e0b' : 'var(--text-secondary)', marginBottom: '0.35rem', fontWeight: totalExtraHrs > 0 ? 600 : 400 }}>Extra Hours (Overrun)</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: totalExtraHrs > 0 ? '#f59e0b' : 'var(--text-primary)' }}>
                  {totalExtraHrs > 0 ? `+${totalExtraHrs.toLocaleString()}` : '0'} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: totalExtraHrs > 0 ? '#f59e0b' : 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {totalExtraHrs > 0 ? 'Exceeded planned hours' : 'Within planned limits'}
                </div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: totalExtraHrs > 0 ? 'rgba(245, 158, 11, 0.15)' : 'rgba(107, 114, 128, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <AlertTriangle size={18} color={totalExtraHrs > 0 ? '#f59e0b' : '#9ca3af'} />
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Low / Remaining Hours</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: '#0ea5e9' }}>
                  {totalLowHrs.toLocaleString()} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span>
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Buffer remaining to work</div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(14, 165, 233, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <TrendingDown size={18} color="#0ea5e9" />
              </div>
            </div>
            <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
              <div>
                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Overall Progress</div>
                <div style={{ fontSize: '1.6rem', fontWeight: 700, color: Number(overallProgress) >= 100 ? '#10b981' : 'var(--text-primary)' }}>{overallProgress}%</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                  {completedTasksCount}/{totalTasksCount} tasks completed
                </div>
              </div>
              <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Briefcase size={18} color="#f59e0b" />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main View: WBS Table vs Log Time View */}
      {!isLogWorkOpen ? (
        <div className="card" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <Layers size={18} style={{ color: '#6366f1' }} /> Project Work Breakdown (WBS)
              </h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                WBS allocations for {selectedProject?.project_name || 'selected project'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary"
                onClick={() => handleCascadeSchedule()}
                disabled={isCascading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}
                title="Automatically align and sequence downstream WBS start and end dates"
              >
                <Zap size={15} style={{ color: '#f59e0b' }} /> {isCascading ? 'Auto-Aligning...' : '⚡ Auto-Align Next WBS Dates'}
              </button>
              <button className="btn btn-primary" onClick={openAddWbsModal} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Plus size={16} /> Add New WBS
              </button>
            </div>
          </div>

          <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '850px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', background: 'var(--bg-card)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.75rem 0.5rem' }}>NO.</th>
                  <th style={{ minWidth: '200px', padding: '0.75rem' }}>WBS NAME</th>
                  <th style={{ minWidth: '115px', padding: '0.75rem' }}>PLAN START</th>
                  <th style={{ minWidth: '145px', padding: '0.75rem' }}>PLAN END</th>
                  <th style={{ minWidth: '100px', textAlign: 'center', padding: '0.75rem' }}>PLAN HRS</th>
                  <th style={{ minWidth: '120px', textAlign: 'center', padding: '0.75rem' }}>ACTUAL HRS</th>
                  <th style={{ minWidth: '170px', padding: '0.75rem' }}>PROGRESS</th>
                  <th style={{ minWidth: '130px', textAlign: 'right', padding: '0.75rem' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {wbsList.map((wbs: any, index) => {
                  const actHrs = Number(wbs.actual_hours || wbs.logged_actual_hours || 0);
                  const planHrs = Number(wbs.total_hours) || 0;
                  const extraHrs = Number(wbs.extra_hours || 0);
                  const lowHrs = Number(wbs.low_hours || 0);
                  const planStart = wbs.start_date ? wbs.start_date.substring(0, 10) : (selectedProject?.start_date ? selectedProject.start_date.substring(0, 10) : '-');
                  const planEnd = wbs.end_date ? wbs.end_date.substring(0, 10) : (selectedProject?.end_date ? selectedProject.end_date.substring(0, 10) : '-');

                  const totalTasks = Number(wbs.total_tasks || 0);
                  const completedTasks = Number(wbs.completed_tasks || 0);
                  const pendingTasks = Number(wbs.pending_tasks || 0);
                  const progressPct = Number(wbs.completion_percentage !== undefined ? wbs.completion_percentage : (planHrs > 0 ? (actHrs / planHrs) * 100 : 0));
                  const roundedProgress = Math.min(Math.round(progressPct * 10) / 10, 100);

                  return (
                    <tr key={wbs.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                      <td style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '0.85rem 0.5rem' }}>{index + 1}</td>
                      <td style={{ padding: '0.85rem' }}>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{wbs.wbs_name}</div>
                        {wbs.wbs_code && (
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'inline-block', marginRight: '0.5rem' }}>
                            Code: {wbs.wbs_code}
                          </span>
                        )}
                        {wbs.note && <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>• {wbs.note}</span>}
                      </td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)', padding: '0.85rem' }}>{planStart}</td>
                      <td style={{ whiteSpace: 'nowrap', color: 'var(--text-secondary)', padding: '0.85rem' }}>
                        <div>{planEnd}</div>
                        {wbs.deadline_status === 'overdue' && (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#ef4444', background: 'rgba(239, 68, 68, 0.1)', border: '1px solid rgba(239, 68, 68, 0.25)', padding: '0.15rem 0.45rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              🔴 Overdue by {wbs.days_overdue}d
                            </span>
                            <button
                              onClick={() => handleCascadeSchedule(wbs.id, wbs.days_overdue)}
                              title="Shift downstream WBS start dates by overdue delay"
                              style={{ display: 'block', fontSize: '0.7rem', color: '#6366f1', background: 'transparent', border: 'none', cursor: 'pointer', textAlign: 'left', padding: '0.15rem 0 0', textDecoration: 'underline' }}
                            >
                              ⚡ Shift Next WBS (+{wbs.days_overdue}d)
                            </button>
                          </div>
                        )}
                        {wbs.deadline_status === 'completed' && (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#10b981', background: 'rgba(16, 185, 129, 0.1)', border: '1px solid rgba(16, 185, 129, 0.25)', padding: '0.15rem 0.45rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              ✅ Completed
                            </span>
                          </div>
                        )}
                        {wbs.deadline_status === 'on_track' && (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#0ea5e9', background: 'rgba(14, 165, 233, 0.1)', border: '1px solid rgba(14, 165, 233, 0.25)', padding: '0.15rem 0.45rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.2rem' }}>
                              🟢 Due in {wbs.days_remaining}d
                            </span>
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                        <span style={{ fontWeight: 600, padding: '0.25rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '6px', fontSize: '0.82rem', border: '1px solid var(--border-color)', display: 'inline-block' }}>
                          {planHrs} hrs
                        </span>
                      </td>
                      <td style={{ textAlign: 'center', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                        <span style={{ color: extraHrs > 0 ? '#f59e0b' : '#10b981', fontWeight: 600, padding: '0.25rem 0.6rem', background: extraHrs > 0 ? 'rgba(245, 158, 11, 0.1)' : 'rgba(16, 185, 129, 0.1)', borderRadius: '6px', fontSize: '0.82rem', border: extraHrs > 0 ? '1px solid rgba(245, 158, 11, 0.25)' : '1px solid rgba(16, 185, 129, 0.2)', display: 'inline-block' }}>
                          {actHrs} hrs
                        </span>
                        {extraHrs > 0 ? (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#f59e0b', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.25)', padding: '0.12rem 0.4rem', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600, display: 'inline-block' }}>
                              ⚠️ +{extraHrs} hrs Extra
                            </span>
                          </div>
                        ) : lowHrs > 0 && actHrs > 0 ? (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#0ea5e9', background: 'rgba(14, 165, 233, 0.1)', border: '1px solid rgba(14, 165, 233, 0.25)', padding: '0.12rem 0.4rem', borderRadius: '4px', fontSize: '0.68rem', fontWeight: 600, display: 'inline-block' }}>
                              📉 {lowHrs} hrs Low
                            </span>
                          </div>
                        ) : actHrs === 0 ? (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: 'var(--text-muted)', fontSize: '0.68rem', display: 'inline-block' }}>
                              0 hrs Logged
                            </span>
                          </div>
                        ) : (
                          <div style={{ marginTop: '0.25rem' }}>
                            <span style={{ color: '#10b981', fontSize: '0.68rem', fontWeight: 600, display: 'inline-block' }}>
                              ✓ On Target
                            </span>
                          </div>
                        )}
                      </td>
                      <td style={{ minWidth: '170px', padding: '0.85rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.85rem', color: roundedProgress >= 100 ? '#10b981' : (extraHrs > 0 ? '#f59e0b' : 'var(--text-primary)') }}>
                            {roundedProgress}%
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {totalTasks > 0 ? `${completedTasks}/${totalTasks} Tasks` : `${actHrs}/${planHrs} hrs`}
                          </span>
                        </div>
                        <div style={{ width: '100%', height: '7px', background: 'var(--bg-secondary)', borderRadius: '4px', overflow: 'hidden', border: '1px solid var(--border-color)' }}>
                          <div style={{
                            width: `${roundedProgress}%`,
                            height: '100%',
                            background: roundedProgress >= 100 ? '#10b981' : (extraHrs > 0 ? '#f59e0b' : '#6366f1'),
                            borderRadius: '4px',
                            transition: 'width 0.3s ease'
                          }} />
                        </div>
                        {totalTasks > 0 ? (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'flex', gap: '0.4rem' }}>
                            <span style={{ color: '#10b981', fontWeight: 500 }}>✓ {completedTasks} Done</span>
                            <span>•</span>
                            <span style={{ color: pendingTasks > 0 ? '#f59e0b' : 'var(--text-muted)', fontWeight: 500 }}>⏳ {pendingTasks} Pending</span>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            {actHrs >= planHrs && planHrs > 0 ? 'Hours Completed' : 'Hours Calculation'}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                        <button
                          className="btn btn-primary"
                          style={{ padding: '0.45rem 0.85rem', fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}
                          onClick={() => handleOpenLog(wbs)}
                          title="Log planned & actual hours"
                        >
                          <Clock size={14} /> Log Time
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {wbsList.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
                      No WBS allocations found for this project. Click <strong>+ Add New WBS</strong> to choose from Project Type templates or add a custom WBS.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        /* ─────────────────────────────────────────────────────────────
           REQUIREMENT 2: LOG TIME UNDER WBS (ONLY WBS Name, Plan Start & End Date, Plan Hrs., Actual Start & End Date, Actual Hrs.)
           ───────────────────────────────────────────────────────────── */
        <div style={{ maxWidth: '850px', margin: '0 auto', width: '100%' }}>
          {/* Top Context Navigation Bar */}
          <div
            style={{
              marginBottom: '1.25rem',
              padding: '0.85rem 1.25rem',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.75rem',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              borderRadius: '10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setIsLogWorkOpen(false)}
                style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
              >
                <ArrowLeft size={14} /> Back to WBS List
              </Button>
              <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Project: <strong style={{ color: 'var(--text-primary)' }}>{selectedProject?.project_name || 'Project'}</strong>
                {' '}&bull;{' '}
                WBS: <strong style={{ color: 'var(--accent-primary, #6366f1)' }}>{logForm.wbs_name}</strong>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              <span>Planned: <strong style={{ color: 'var(--text-primary)' }}>{logForm.total_hours} hrs</strong></span>
              <span>Actual Logged: <strong style={{ color: 'var(--success, #10b981)' }}>{logForm.actual_hours} hrs</strong></span>
            </div>
          </div>

          {/* Log Time Sheet Form Card */}
          <div
            style={{
              width: '100%',
              padding: '1.75rem',
              borderRadius: '12px',
              background: 'var(--bg-surface)',
              border: '1px solid var(--border-color)',
              boxShadow: 'var(--shadow-md)',
            }}
          >
            <div
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                marginBottom: '1.5rem',
                borderBottom: '1px solid var(--border-color)',
                paddingBottom: '1rem',
                flexWrap: 'wrap',
                gap: '0.75rem',
              }}
            >
              <div>
                <h2
                  style={{
                    fontSize: '1.25rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    margin: 0,
                    color: 'var(--text-primary)',
                  }}
                >
                  <Clock size={20} style={{ color: '#10b981' }} /> Log WBS Schedule & Hours
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  Record planned & actual dates and work hours under WBS
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setIsLogWorkOpen(false)}>
                Cancel
              </Button>
            </div>

            <form onSubmit={handleSaveLog} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Field 1: WBS Name (Read-only) */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontWeight: 600 }}>WBS Name</label>
                <input
                  type="text"
                  className="form-input"
                  value={logForm.wbs_name}
                  disabled
                  readOnly
                  style={{
                    background: 'var(--bg-card)',
                    color: 'var(--text-primary)',
                    fontWeight: 600,
                    cursor: 'default',
                    border: '1px solid var(--border-color)',
                  }}
                />
              </div>

              {/* Section 2: Planned Schedule & Hours */}
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.1rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#6366f1', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <Calendar size={15} /> Planned Schedule & Hours
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Plan Start Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={logForm.start_date}
                      onChange={(e) => setLogForm(p => ({ ...p, start_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Plan End Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={logForm.end_date}
                      onChange={(e) => setLogForm(p => ({ ...p, end_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Plan Hrs. (Total Planned Hours)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="form-input"
                      placeholder="e.g. 40"
                      value={logForm.total_hours}
                      onChange={(e) => setLogForm(p => ({ ...p, total_hours: Number(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
              </div>

              {/* Section 3: Actual Schedule & Hours */}
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.1rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#10b981', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <CheckCircle2 size={15} /> Actual Schedule & Hours Logged
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '1rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Actual Start Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={logForm.actual_start_date}
                      onChange={(e) => setLogForm(p => ({ ...p, actual_start_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Actual End Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={logForm.actual_end_date}
                      onChange={(e) => setLogForm(p => ({ ...p, actual_end_date: e.target.value }))}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Actual Hrs. (Work Hours Logged)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.5"
                      className="form-input"
                      placeholder="e.g. 32"
                      value={logForm.actual_hours}
                      onChange={(e) => setLogForm(p => ({ ...p, actual_hours: Number(e.target.value) || 0 }))}
                    />
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <Button type="button" variant="secondary" onClick={() => setIsLogWorkOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isSavingLog} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Clock size={16} /> {isSavingLog ? 'Saving...' : 'Save Log'}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────
         REQUIREMENT 1: ADD WBS TO PROJECT (ALL WBS LIST UNDER PROJECT TYPE WISE)
         ───────────────────────────────────────────────────────────── */}
      <Modal isOpen={isAddWbsOpen} onClose={() => setIsAddWbsOpen(false)} title="Add WBS to Project">
        <form onSubmit={handleAddWbs} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          {/* Project Type Filter Helper */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Project Type: <strong style={{ color: 'var(--accent-primary, #6366f1)' }}>{selectedProject?.project_type_name || 'General'}</strong>
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Filter Types:</span>
              <select
                value={selectedProjectTypeFilter}
                onChange={e => setSelectedProjectTypeFilter(e.target.value)}
                style={{
                  padding: '0.35rem 0.65rem',
                  borderRadius: '6px',
                  fontSize: '0.78rem',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-card)',
                  color: 'var(--text-primary)'
                }}
              >
                <option value="all">All Project Types ({masterWbsList.length} items)</option>
                {Object.keys(groupedWbs).map((tName) => (
                  <option key={tName} value={tName}>
                    {tName} ({groupedWbs[tName]?.length || 0})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* WBS Select Grouped Project Type Wise */}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" style={{ fontWeight: 600 }}>
              WBS Name * <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>(Grouped Project Type Wise)</span>
            </label>
            <select
              value={wbsForm.wbs_id}
              onChange={(e) => {
                const val = e.target.value;
                if (val === '__custom__') {
                  setWbsForm(p => ({ ...p, wbs_id: '__custom__', wbs_name: '', wbs_code: '' }));
                } else {
                  const item = masterWbsList.find(m => String(m.raw_id || m.id) === val || m.wbs_name === val);
                  setWbsForm(p => ({
                    ...p,
                    wbs_id: val,
                    wbs_name: item?.wbs_name || val,
                    wbs_code: item?.wbs_code || ''
                  }));
                }
              }}
              className="form-select"
              required
              style={{ width: '100%', padding: '0.65rem 0.85rem' }}
            >
              <option value="">-- Select WBS --</option>
              <option value="__custom__">➕ + Type Custom WBS Name...</option>

              {Object.entries(groupedWbs)
                .filter(([tName]) => selectedProjectTypeFilter === 'all' || selectedProjectTypeFilter === tName)
                .map(([tName, items]) => (
                  <optgroup key={tName} label={`📁 Project Type: ${tName} (${items.length} WBS)`}>
                    {items.map((m: any, idx: number) => (
                      <option key={`${m.raw_id || idx}-${m.wbs_name}`} value={m.raw_id || m.wbs_name}>
                        {m.wbs_name} {m.wbs_code ? `(${m.wbs_code})` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </div>

          {/* Custom WBS Name Input if selected */}
          {wbsForm.wbs_id === '__custom__' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Custom WBS Name *</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g. Specialized Foundation Drilling"
                value={wbsForm.custom_wbs_name}
                onChange={e => setWbsForm(p => ({ ...p, custom_wbs_name: e.target.value }))}
                required
              />
            </div>
          )}

          {/* Dates & Hours */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
            <FormInput
              label="Plan Start Date"
              type="date"
              value={wbsForm.start_date}
              onChange={e => setWbsForm(p => ({ ...p, start_date: e.target.value }))}
            />
            <FormInput
              label="Plan End Date"
              type="date"
              value={wbsForm.end_date}
              onChange={e => setWbsForm(p => ({ ...p, end_date: e.target.value }))}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '0.85rem' }}>
            <FormInput
              label="Total Planned Hours (Plan Hrs)"
              type="number"
              min="0"
              step="0.5"
              placeholder="0"
              value={wbsForm.total_hours}
              onChange={e => setWbsForm(p => ({ ...p, total_hours: Number(e.target.value) || 0 }))}
            />
            <FormInput
              label="Budget Amount"
              type="number"
              min="0"
              step="1"
              placeholder="0.00"
              value={wbsForm.budget_amount}
              onChange={e => setWbsForm(p => ({ ...p, budget_amount: Number(e.target.value) || 0 }))}
            />
          </div>

          <FormInput
            label="Note / Description"
            type="text"
            placeholder="Optional notes for this WBS"
            value={wbsForm.note}
            onChange={e => setWbsForm(p => ({ ...p, note: e.target.value }))}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsAddWbsOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add WBS to Project
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
