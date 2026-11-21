import React, { useState, useEffect } from 'react';
import {
  Briefcase, Layers, Plus, Clock, Upload, ArrowLeft, Calendar, FileText, CheckCircle2,
  AlertTriangle, TrendingDown, RefreshCw, Zap, CheckSquare, DollarSign
} from 'lucide-react';
import { apiRequest } from '../../../services/api';
import { Project, ProjectWBS } from '../../../types';
import { showSuccess, showError } from '../../../utils/toast';
import { Modal } from '../../common/Modal';
import { Button } from '../../common/Button';
import { FormInput } from '../../forms/FormInput';
import { FormSelect } from '../../forms/FormSelect';
import { useModuleFilter } from '../../../context/ModuleFilterContext';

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

  // Quick Log Time Modal State
  const [employees, setEmployees] = useState<any[]>([]);
  const [projectTasks, setProjectTasks] = useState<any[]>([]);
  const [isQuickLogModalOpen, setIsQuickLogModalOpen] = useState(false);
  const [quickLogTargetWbs, setQuickLogTargetWbs] = useState<any>(null);
  const [quickLogForm, setQuickLogForm] = useState({
    task_id: '',
    employee_ids: [] as string[],
    employee_id: '',
    log_date: getTodayStr(),
    working_hours: '8',
    comment: '',
  });
  const [isSubmittingQuickLog, setIsSubmittingQuickLog] = useState(false);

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
    progress_percent: 0,
    status: 'in_progress',
    note: '',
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
      const [pRes, ptWbsRes, ptRes, empRes] = await Promise.all([
        apiRequest<Project[]>('/projects'),
        apiRequest<{ allWbs: any[]; templateWbs: any[]; masterWbs: any[] }>('/wbs/project-type-wise'),
        apiRequest<any[]>('/masters/project-types'),
        apiRequest<any[]>('/employees'),
      ]);

      if (pRes.success && pRes.data) {
        setProjects(pRes.data);
        if (pRes.data.length > 0 && !selectedProjectId) {
          setSelectedProjectId(pRes.data[0].project_id);
        }
      }

      if (empRes.success && empRes.data) {
        setEmployees(empRes.data);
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
      const [wbsRes, taskRes] = await Promise.all([
        apiRequest<ProjectWBS[]>(`/projects/${pId}/wbs`),
        apiRequest<any[]>(`/tasks?project_id=${pId}`),
      ]);
      if (wbsRes.success && wbsRes.data) {
        setWbsList(wbsRes.data);
      }
      if (taskRes.success && taskRes.data) {
        setProjectTasks(taskRes.data);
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

  // Open Log Time / Progress Form
  const handleOpenLog = (wbs: any) => {
    const rawStart = wbs.start_date || selectedProject?.start_date;
    const rawEnd = wbs.end_date || selectedProject?.end_date;
    const rawActStart = wbs.actual_start_date || wbs.computed_actual_start_date;
    const rawActEnd = wbs.actual_end_date || wbs.computed_actual_end_date;
    const rawProgress = Number(wbs.completion_percentage !== undefined ? wbs.completion_percentage : (wbs.progress_percent !== undefined ? wbs.progress_percent : 0));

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
      progress_percent: rawProgress,
      status: wbs.status ? String(wbs.status) : (rawProgress >= 100 ? 'completed' : 'in_progress'),
      note: wbs.note || '',
    });
    setIsLogWorkOpen(true);
  };

  // Save WBS Time / Progress
  const handleSaveLog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWbsForLog) return;
    setIsSavingLog(true);

    try {
      const payload: any = {
        start_date: logForm.start_date || null,
        end_date: logForm.end_date || null,
        actual_start_date: logForm.actual_start_date || null,
        actual_end_date: logForm.actual_end_date || null,
        note: logForm.note || null,
      };

      if (isDisciplineMode) {
        payload.progress_percent = Number(logForm.progress_percent || 0);
        payload.status = Number(logForm.progress_percent) >= 100 ? 1 : 0;
        payload.total_hours = Number(logForm.total_hours) || 0;
        payload.actual_hours = Number(logForm.actual_hours) || 0;
      } else {
        payload.total_hours = Number(logForm.total_hours) || 0;
        payload.actual_hours = Number(logForm.actual_hours) || 0;
      }

      const res = await apiRequest(`/wbs/project-wbs/${selectedWbsForLog}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      if (res.success) {
        showSuccess(isDisciplineMode 
          ? `Progress for '${logForm.wbs_name}' updated to ${logForm.progress_percent}%!` 
          : `Time and schedule for '${logForm.wbs_name}' logged successfully!`);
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

  // Open Quick Log Time Modal for a Discipline/WBS
  const handleOpenQuickLog = (wbs: any) => {
    setQuickLogTargetWbs(wbs);
    const wbsTasks = projectTasks.filter(t => t.wbs_id === wbs.id || t.wbs_id === wbs.wbs_id);
    const defaultEmpId = employees.length > 0 ? String(employees[0].employee_id || employees[0].id) : '';
    setQuickLogForm({
      task_id: wbsTasks.length > 0 ? String(wbsTasks[0].task_id) : '',
      employee_id: defaultEmpId,
      employee_ids: defaultEmpId ? [defaultEmpId] : [],
      log_date: getTodayStr(),
      working_hours: '8',
      comment: `Work on ${wbs.wbs_name}`,
    });
    setIsQuickLogModalOpen(true);
  };

  // Save Quick Timesheet / Log Time
  const handleSaveQuickLog = async (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = parseFloat(quickLogForm.working_hours);
    if (isNaN(hrs) || hrs <= 0) {
      showError('Please enter valid working hours');
      return;
    }
    const selectedEmps = (quickLogForm.employee_ids && quickLogForm.employee_ids.length > 0)
      ? quickLogForm.employee_ids
      : (quickLogForm.employee_id ? [quickLogForm.employee_id] : []);

    if (selectedEmps.length === 0) {
      showError('Please select at least one employee / worker');
      return;
    }

    setIsSubmittingQuickLog(true);
    try {
      const res = await apiRequest('/timesheets', {
        method: 'POST',
        body: JSON.stringify({
          project_id: Number(selectedProjectId),
          wbs_id: quickLogTargetWbs?.id,
          task_id: quickLogForm.task_id ? Number(quickLogForm.task_id) : null,
          employee_ids: selectedEmps.map(Number),
          employee_id: Number(selectedEmps[0]),
          log_date: quickLogForm.log_date,
          working_hours: hrs,
          comment: quickLogForm.comment,
        }),
      });

      if (res.success) {
        showSuccess(`Logged ${hrs} hrs for ${selectedEmps.length} worker(s) on '${quickLogTargetWbs?.wbs_name}' successfully!`);
        setIsQuickLogModalOpen(false);
        fetchProjectData(Number(selectedProjectId));
      } else {
        showError(res.message || 'Failed to log working hours');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to log working hours');
    } finally {
      setIsSubmittingQuickLog(false);
    }
  };

  const { moduleFilter } = useModuleFilter();
  const isDisciplineMode = moduleFilter === 'discipline' || ((selectedProject as any)?.module_types?.includes('discipline') && !(selectedProject as any)?.module_types?.includes('labour'));

  const totalWbsCount = wbsList.length;
  const totalPlannedHrs = wbsList.reduce((sum, wbs) => sum + (Number(wbs.total_hours) || 0), 0);
  const totalActualHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.actual_hours || wbs.logged_actual_hours) || 0), 0);
  const totalExtraHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.extra_hours) || 0), 0);
  const totalLowHrs = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.low_hours) || 0), 0);
  const totalTasksCount = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.total_tasks) || 0), 0);
  const completedTasksCount = wbsList.reduce((sum, wbs: any) => sum + (Number(wbs.completed_tasks) || 0), 0);
  const overallProgress = totalPlannedHrs > 0 ? ((totalActualHrs / totalPlannedHrs) * 100).toFixed(1) : '0.0';

  const totalDisciplineBudget = wbsList.reduce((sum, w: any) => sum + Number(w.budget_amount || 0), 0) || Number(selectedProject?.budget_amount || 0);
  const completedDisciplineValue = wbsList.reduce((sum, w: any) => {
    const pct = Number(w.completion_percentage !== undefined ? w.completion_percentage : (w.progress_percent || 0));
    const b = Number(w.budget_amount || 0);
    return sum + (b * (pct / 100));
  }, 0);
  const remainingDisciplineValue = Math.max(totalDisciplineBudget - completedDisciplineValue, 0);
  const currencySymbol = (selectedProject as any)?.currency_symbol || '₹';
  const disciplineOverallProgress = wbsList.length > 0 
    ? (wbsList.reduce((acc, w: any) => acc + Number(w.completion_percentage !== undefined ? w.completion_percentage : (w.progress_percent || 0)), 0) / wbsList.length).toFixed(1)
    : '0.0';

  const currentWbs = wbsList.find(w => w.id === selectedWbsForLog);

  return (
    <div style={{ width: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
      {!isLogWorkOpen && (
        <div className="page-header" style={{ marginBottom: '0.25rem' }}>
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '1.35rem' }}>
              <Briefcase size={22} style={{ color: '#6366f1' }} /> {isDisciplineMode ? 'Project Disciplines & Scope Management' : 'Project Master / Manage Project Work'}
            </h1>
            <p className="page-subtitle">
              {isDisciplineMode 
                ? 'Manage project disciplines, track milestone progress and budget execution, and auto-align deadline schedules.'
                : 'Manage project work breakdown structures, track task-wise and hours-wise progress, monitor extra/low hours, and auto-align deadline schedules.'}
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

          {/* Metric / KPI Cards */}
          {isDisciplineMode ? (
            /* Discipline Mode KPI Cards: Total Disciplines, Contract Value, Planned Hours, Actual Hours, Completed Scope Value, Balance Scope, Progress */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total Disciplines</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 700, color: 'var(--text-primary)' }}>{totalWbsCount}</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>{totalTasksCount} child tasks</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Layers size={18} color="#6366f1" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total Contract Budget</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#10b981' }}>
                    {currencySymbol} {totalDisciplineBudget.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Allocated budget</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <DollarSign size={18} color="#10b981" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Discipline Planned Hrs</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                    {totalPlannedHrs.toLocaleString()} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Total discipline hours</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(99, 102, 241, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Clock size={18} color="#6366f1" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Actual Logged Hrs</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#3b82f6' }}>
                    {totalActualHrs.toLocaleString()} <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', fontWeight: 500 }}>hrs</span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Executed discipline hours</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(59, 130, 246, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Upload size={18} color="#3b82f6" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Completed Scope Value</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#10b981' }}>
                    {currencySymbol} {completedDisciplineValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Executed progress value</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(16, 185, 129, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <CheckCircle2 size={18} color="#10b981" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Balance Scope Value</div>
                  <div style={{ fontSize: '1.4rem', fontWeight: 700, color: '#0ea5e9' }}>
                    {currencySymbol} {remainingDisciplineValue.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>Pending execution</div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(14, 165, 233, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <TrendingDown size={18} color="#0ea5e9" />
                </div>
              </div>

              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Overall Progress</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 700, color: Number(disciplineOverallProgress) >= 100 ? '#10b981' : 'var(--text-primary)' }}>{disciplineOverallProgress}%</div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                    {completedTasksCount}/{totalTasksCount} tasks completed
                  </div>
                </div>
                <div style={{ width: '38px', height: '38px', borderRadius: '8px', background: 'rgba(245, 158, 11, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Briefcase size={18} color="#f59e0b" />
                </div>
              </div>
            </div>
          ) : (
            /* Workforce / Hours Mode KPI Cards */
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginTop: '1.5rem' }}>
              <div style={{ background: 'var(--bg-card)', padding: '1.1rem 1.25rem', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', border: '1px solid var(--border-color)' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginBottom: '0.35rem' }}>Total WBS Tasks</div>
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
          )}
        </div>
      )}

      {/* Main View: WBS Table vs Log Time View */}
      {!isLogWorkOpen ? (
        <div className="card" style={{ background: 'var(--bg-surface)', border: '1px solid var(--border-color)', borderRadius: '12px', padding: '1.5rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.5rem', flexWrap: 'wrap', gap: '1rem' }}>
            <div>
              <h2 style={{ fontSize: '1.15rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.5rem', margin: 0 }}>
                <Layers size={18} style={{ color: '#6366f1' }} /> Project Disciplines
              </h2>
              <p style={{ margin: '0.2rem 0 0', fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Discipline allocations for {selectedProject?.project_name || 'selected project'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
              <button
                className="btn btn-secondary"
                onClick={() => handleCascadeSchedule()}
                disabled={isCascading}
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}
                title="Automatically align and sequence downstream discipline start and end dates"
              >
                <Zap size={15} style={{ color: '#f59e0b' }} /> {isCascading ? 'Auto-Aligning...' : '⚡ Auto-Align Next Discipline Dates'}
              </button>
              <button className="btn btn-primary" onClick={openAddWbsModal} style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                <Plus size={16} /> Add New Discipline
              </button>
            </div>
          </div>

          <div className="table-responsive" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
            <table className="table" style={{ width: '100%', borderCollapse: 'collapse', minWidth: '850px' }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', background: 'var(--bg-card)' }}>
                  <th style={{ width: '45px', textAlign: 'center', padding: '0.75rem 0.5rem' }}>NO.</th>
                  <th style={{ minWidth: '200px', padding: '0.75rem' }}>{isDisciplineMode ? 'DISCIPLINE NAME & SCOPE' : 'WBS / TASK NAME'}</th>
                  <th style={{ minWidth: '115px', padding: '0.75rem' }}>PLAN START</th>
                  <th style={{ minWidth: '145px', padding: '0.75rem' }}>PLAN END</th>
                  {isDisciplineMode && (
                    <th style={{ minWidth: '110px', textAlign: 'center', padding: '0.75rem' }}>UNIT & QTY</th>
                  )}
                  <th style={{ minWidth: '100px', textAlign: 'center', padding: '0.75rem' }}>PLAN HRS</th>
                  <th style={{ minWidth: '120px', textAlign: 'center', padding: '0.75rem' }}>ACTUAL HRS</th>
                  {isDisciplineMode && (
                    <th style={{ minWidth: '130px', textAlign: 'center', padding: '0.75rem' }}>BUDGET ({currencySymbol})</th>
                  )}
                  <th style={{ minWidth: '170px', padding: '0.75rem' }}>PROGRESS</th>
                  <th style={{ minWidth: '130px', textAlign: 'right', padding: '0.75rem' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {wbsList.map((wbs: any, index) => {
                  const actHrs = Number(wbs.actual_hours || wbs.logged_actual_hours || 0);
                  const planHrs = Number(wbs.total_hours) || Number(wbs.planned_hours) || 0;
                  const extraHrs = Number(wbs.extra_hours || 0);
                  const lowHrs = Number(wbs.low_hours || 0);
                  const planStart = wbs.start_date ? wbs.start_date.substring(0, 10) : (selectedProject?.start_date ? selectedProject.start_date.substring(0, 10) : '-');
                  const planEnd = wbs.end_date ? wbs.end_date.substring(0, 10) : (selectedProject?.end_date ? selectedProject.end_date.substring(0, 10) : '-');

                  const totalTasks = Number(wbs.total_tasks || 0);
                  const completedTasks = Number(wbs.completed_tasks || 0);
                  const pendingTasks = Number(wbs.pending_tasks || 0);

                  // Discipline progress: strictly based on completed number of tasks when child tasks exist, otherwise hours-wise
                  const taskProgressPct = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;
                  const hoursProgressPct = planHrs > 0 ? Math.min((actHrs / planHrs) * 100, 100) : 0;
                  const progressPct = totalTasks > 0 
                    ? taskProgressPct 
                    : (wbs.completion_percentage !== undefined ? Number(wbs.completion_percentage) : hoursProgressPct);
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
                      {isDisciplineMode && (
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                          <span style={{ fontWeight: 600, padding: '0.25rem 0.6rem', background: 'var(--bg-secondary)', borderRadius: '6px', fontSize: '0.82rem', border: '1px solid var(--border-color)', display: 'inline-block' }}>
                            {wbs.planned_quantity || 1} {wbs.unit || 'L.S'}
                          </span>
                        </td>
                      )}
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
                        ) : null}
                      </td>
                      {isDisciplineMode && (
                        <td style={{ textAlign: 'center', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                          <span style={{ color: '#10b981', fontWeight: 700, padding: '0.25rem 0.6rem', background: 'rgba(16, 185, 129, 0.1)', borderRadius: '6px', fontSize: '0.84rem', border: '1px solid rgba(16, 185, 129, 0.25)', display: 'inline-block' }}>
                            {currencySymbol} {Number(wbs.budget_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                          </span>
                          {Number(wbs.rate || 0) > 0 && (
                            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: '0.2rem' }}>
                              Rate: {currencySymbol} {Number(wbs.rate).toLocaleString()}
                            </div>
                          )}
                        </td>
                      )}
                      <td style={{ minWidth: '170px', padding: '0.85rem' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.3rem' }}>
                          <span style={{ fontWeight: 700, fontSize: '0.85rem', color: roundedProgress >= 100 ? '#10b981' : (extraHrs > 0 ? '#f59e0b' : 'var(--text-primary)') }}>
                            {roundedProgress}%
                          </span>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                            {totalTasks > 0 ? `${completedTasks}/${totalTasks} Tasks (${roundedProgress}%)` : (isDisciplineMode ? `${roundedProgress}% Executed` : `${actHrs}/${planHrs} hrs`)}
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
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.25rem', display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.25rem' }}>
                            <span style={{ color: completedTasks > 0 ? '#10b981' : 'var(--text-muted)', fontWeight: 500 }}>
                              ✓ {completedTasks} Done &bull; ⏳ {pendingTasks} Pending
                            </span>
                            <span style={{ color: '#6366f1', fontWeight: 600 }}>
                              {actHrs}/{planHrs} hrs ({planHrs > 0 ? Math.round((actHrs / planHrs) * 100) : 0}%)
                            </span>
                          </div>
                        ) : (
                          <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                            {roundedProgress >= 100 ? 'Discipline Completed' : `${roundedProgress}% Progress (${actHrs}/${planHrs} hrs)`}
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap', padding: '0.85rem' }}>
                        <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'flex-end', alignItems: 'center' }}>
                          <button
                            className="btn btn-secondary"
                            style={{
                              padding: '0.4rem 0.65rem',
                              fontSize: '0.78rem',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '0.3rem',
                              borderColor: 'rgba(99, 102, 241, 0.4)',
                              color: '#6366f1',
                              background: 'rgba(99, 102, 241, 0.05)',
                              fontWeight: 600,
                            }}
                            onClick={() => handleOpenQuickLog(wbs)}
                            title="Log working hours for this discipline / tasks"
                          >
                            <Clock size={13} /> Log Time
                          </button>
                          <button
                            className="btn btn-primary"
                            style={{ padding: '0.4rem 0.75rem', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '0.3rem' }}
                            onClick={() => handleOpenLog(wbs)}
                            title={isDisciplineMode ? "Update discipline progress and schedule" : "Log planned & actual hours"}
                          >
                            {isDisciplineMode ? <CheckSquare size={13} /> : <Clock size={13} />} 
                            {isDisciplineMode ? 'Update Progress' : 'Log Time'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {wbsList.length === 0 && (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--text-secondary)' }}>
                      No discipline allocations found for this project. Click <strong>+ Add New Discipline</strong> to choose from Project Type templates or add a custom discipline.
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
                <ArrowLeft size={14} /> Back to Disciplines
              </Button>
              <div style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                Project: <strong style={{ color: 'var(--text-primary)' }}>{selectedProject?.project_name || 'Project'}</strong>
                {' '}&bull;{' '}
                Discipline: <strong style={{ color: 'var(--accent-primary, #6366f1)' }}>{logForm.wbs_name}</strong>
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
                  {isDisciplineMode ? <CheckSquare size={20} style={{ color: '#10b981' }} /> : <Clock size={20} style={{ color: '#10b981' }} />}
                  {isDisciplineMode ? 'Update Discipline Progress & Schedule' : 'Log Discipline Schedule & Hours'}
                </h2>
                <p style={{ margin: '0.25rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  {isDisciplineMode 
                    ? 'Record execution progress percentage, actual milestone dates, and completion status.'
                    : 'Record planned & actual dates and work hours under Discipline.'}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setIsLogWorkOpen(false)}>
                Cancel
              </Button>
            </div>

            <form onSubmit={handleSaveLog} style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Field 1: Discipline Name (Read-only) */}
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label" style={{ fontWeight: 600 }}>Discipline Name</label>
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

              {/* Section 2: Planned Schedule */}
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.1rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#6366f1', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <Calendar size={15} /> Planned Schedule {isDisciplineMode ? '' : '& Hours'}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: isDisciplineMode ? 'repeat(auto-fit, minmax(200px, 1fr))' : 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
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
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>{isDisciplineMode ? 'Discipline Plan Hrs' : 'Plan Hrs (Total Planned Hours)'}</label>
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

              {/* Section 3: Actual Progress or Schedule */}
              <div style={{ background: 'var(--bg-card)', border: '1px solid var(--border-color)', borderRadius: '10px', padding: '1.1rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#10b981', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <CheckCircle2 size={15} /> {isDisciplineMode ? 'Actual Milestone Progress & Execution' : 'Actual Schedule & Hours Logged'}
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
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>{isDisciplineMode ? 'Discipline Actual Logged Hrs' : 'Actual Hrs. (Work Hours Logged)'}</label>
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
                  {isDisciplineMode && (
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.25rem' }}>
                        <label className="form-label" style={{ fontSize: '0.8rem', margin: 0 }}>
                          Progress: <strong style={{ color: '#10b981' }}>{logForm.progress_percent}%</strong>
                        </label>
                        <div style={{ display: 'flex', gap: '0.35rem' }}>
                          {currentWbs && Number(currentWbs.total_tasks) > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const tComp = Math.round((Number(currentWbs.completed_tasks || 0) / Number(currentWbs.total_tasks || 1)) * 100);
                                setLogForm(p => ({ ...p, progress_percent: tComp }));
                              }}
                              className="btn btn-secondary"
                              style={{ padding: '0.15rem 0.45rem', fontSize: '0.68rem', borderRadius: '4px' }}
                              title="Sync progress from completed tasks count"
                            >
                              ⚡ Tasks: {Math.round((Number(currentWbs.completed_tasks || 0) / Number(currentWbs.total_tasks || 1)) * 100)}%
                            </button>
                          )}
                          {logForm.total_hours > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                const hComp = Math.min(100, Math.round((Number(logForm.actual_hours || 0) / Number(logForm.total_hours || 1)) * 100));
                                setLogForm(p => ({ ...p, progress_percent: hComp }));
                              }}
                              className="btn btn-secondary"
                              style={{ padding: '0.15rem 0.45rem', fontSize: '0.68rem', borderRadius: '4px' }}
                              title="Sync progress from logged hours"
                            >
                              ⏱ Hours: {Math.min(100, Math.round((Number(logForm.actual_hours || 0) / Number(logForm.total_hours || 1)) * 100))}%
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <input
                          type="range"
                          min="0"
                          max="100"
                          step="5"
                          value={logForm.progress_percent}
                          onChange={(e) => setLogForm(p => ({ ...p, progress_percent: Number(e.target.value) || 0 }))}
                          style={{ flex: 1, accentColor: '#10b981' }}
                        />
                        <input
                          type="number"
                          min="0"
                          max="100"
                          className="form-input"
                          style={{ width: '70px', textAlign: 'center' }}
                          value={logForm.progress_percent}
                          onChange={(e) => setLogForm(p => ({ ...p, progress_percent: Math.min(100, Math.max(0, Number(e.target.value) || 0)) }))}
                        />
                      </div>
                    </div>
                  )}
                </div>

                {isDisciplineMode && (
                  <div style={{ marginTop: '1rem' }}>
                    <label className="form-label" style={{ fontSize: '0.8rem' }}>Execution Remarks / Scope Notes</label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Rough-in plumbing completed, tested under 6 bar pressure"
                      value={logForm.note}
                      onChange={(e) => setLogForm(p => ({ ...p, note: e.target.value }))}
                    />
                  </div>
                )}
              </div>

              {/* Actions */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem', paddingTop: '1rem', borderTop: '1px solid var(--border-color)' }}>
                <Button type="button" variant="secondary" onClick={() => setIsLogWorkOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" variant="primary" disabled={isSavingLog} style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  {isDisciplineMode ? <CheckSquare size={16} /> : <Clock size={16} />} 
                  {isSavingLog ? 'Saving...' : (isDisciplineMode ? 'Save Progress' : 'Save Log')}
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

          {/* Discipline Select Grouped Project Type Wise */}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label className="form-label" style={{ fontWeight: 600 }}>
              Discipline Name * <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 400 }}>(Grouped Project Type Wise)</span>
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
              <option value="">-- Select Discipline --</option>
              <option value="__custom__">➕ + Type Custom Discipline Name...</option>

              {Object.entries(groupedWbs)
                .filter(([tName]) => selectedProjectTypeFilter === 'all' || selectedProjectTypeFilter === tName)
                .map(([tName, items]) => (
                  <optgroup key={tName} label={`📁 Project Type: ${tName} (${items.length} Disciplines)`}>
                    {items.map((m: any, idx: number) => (
                      <option key={`${m.raw_id || idx}-${m.wbs_name}`} value={m.raw_id || m.wbs_name}>
                        {m.wbs_name} {m.wbs_code ? `(${m.wbs_code})` : ''}
                      </option>
                    ))}
                  </optgroup>
                ))}
            </select>
          </div>

          {/* Custom Discipline Name Input if selected */}
          {wbsForm.wbs_id === '__custom__' && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label">Custom Discipline Name *</label>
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
            placeholder="Optional notes for this discipline"
            value={wbsForm.note}
            onChange={e => setWbsForm(p => ({ ...p, note: e.target.value }))}
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsAddWbsOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Discipline to Project
            </button>
          </div>
        </form>
      </Modal>

      {/* ── MODAL: QUICK LOG TIME FOR DISCIPLINE ── */}
      {isQuickLogModalOpen && quickLogTargetWbs && (
        <Modal
          isOpen={isQuickLogModalOpen}
          onClose={() => setIsQuickLogModalOpen(false)}
          title={`Log Working Hours: ${quickLogTargetWbs.wbs_name}`}
        >
          <form onSubmit={handleSaveQuickLog} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ padding: '0.75rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', fontSize: '0.82rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.25rem' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Discipline:</span>
                <strong style={{ color: 'var(--text-primary)' }}>{quickLogTargetWbs.wbs_name}</strong>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Plan vs Actual:</span>
                <span>
                  <strong>{Number(quickLogTargetWbs.total_hours || 0)} hrs planned</strong> &bull;{' '}
                  <span style={{ color: '#10b981', fontWeight: 700 }}>{Number(quickLogTargetWbs.actual_hours || quickLogTargetWbs.logged_actual_hours || 0)} hrs logged</span>
                </span>
              </div>
            </div>

            {/* Select Child Task if available */}
            {projectTasks.filter(t => t.wbs_id === quickLogTargetWbs.id || t.wbs_id === quickLogTargetWbs.wbs_id).length > 0 && (
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Specific Task (Optional)
                </label>
                <select
                  value={quickLogForm.task_id}
                  onChange={(e) => setQuickLogForm({ ...quickLogForm, task_id: e.target.value })}
                  className="form-input"
                  style={{ width: '100%' }}
                >
                  <option value="">General Work on {quickLogTargetWbs.wbs_name}</option>
                  {projectTasks
                    .filter(t => t.wbs_id === quickLogTargetWbs.id || t.wbs_id === quickLogTargetWbs.wbs_id)
                    .map((t) => (
                      <option key={t.task_id} value={String(t.task_id)}>
                        {t.task_name} (Plan: {Number(t.estimated_hours || 0)}h, Status: {t.status})
                      </option>
                    ))}
                </select>
              </div>
            )}

            {/* Multi-Employee Selector */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', margin: 0 }}>
                  Select Employees / Workers *{' '}
                  <span style={{ color: '#4f46e5', fontWeight: 700 }}>
                    ({(quickLogForm.employee_ids || []).length} selected)
                  </span>
                </label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const allIds = employees.map(e => String(e.employee_id || e.id));
                      setQuickLogForm({
                        ...quickLogForm,
                        employee_ids: allIds,
                        employee_id: allIds[0] || '',
                      });
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: '#4f46e5',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Select All
                  </button>
                  <span style={{ color: 'var(--border-color)' }}>|</span>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickLogForm({
                        ...quickLogForm,
                        employee_ids: [],
                        employee_id: '',
                      });
                    }}
                    style={{
                      background: 'transparent',
                      border: 'none',
                      color: 'var(--text-secondary)',
                      fontSize: '0.72rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 0,
                    }}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div
                style={{
                  maxHeight: '160px',
                  overflowY: 'auto',
                  border: '1px solid var(--border-color)',
                  borderRadius: '8px',
                  padding: '0.4rem',
                  background: 'var(--bg-card)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.3rem',
                }}
              >
                {employees.map((emp) => {
                  const empIdStr = String(emp.employee_id || emp.id);
                  const isChecked = (quickLogForm.employee_ids || []).includes(empIdStr);
                  return (
                    <label
                      key={empIdStr}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.5rem',
                        padding: '0.35rem 0.5rem',
                        borderRadius: '6px',
                        background: isChecked ? 'rgba(79, 70, 229, 0.08)' : 'transparent',
                        cursor: 'pointer',
                        fontSize: '0.8rem',
                        transition: 'background 0.15s ease',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={(e) => {
                          const current = quickLogForm.employee_ids || [];
                          const updated = e.target.checked
                            ? [...current, empIdStr]
                            : current.filter(id => id !== empIdStr);
                          setQuickLogForm({
                            ...quickLogForm,
                            employee_ids: updated,
                            employee_id: updated[0] || '',
                          });
                        }}
                      />
                      <span style={{ fontWeight: isChecked ? 600 : 400, color: isChecked ? '#4f46e5' : 'var(--text-primary)' }}>
                        {emp.name || emp.employee_name}
                      </span>
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginLeft: 'auto' }}>
                        {emp.designation || 'Staff'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Log Date *
                </label>
                <input
                  type="date"
                  required
                  value={quickLogForm.log_date}
                  onChange={(e) => setQuickLogForm({ ...quickLogForm, log_date: e.target.value })}
                  className="form-input"
                  style={{ width: '100%' }}
                />
              </div>

              <div>
                <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                  Working Hours (hrs per person) *
                </label>
                <input
                  type="number"
                  step="0.5"
                  min="0.5"
                  max="24"
                  required
                  value={quickLogForm.working_hours}
                  onChange={(e) => setQuickLogForm({ ...quickLogForm, working_hours: e.target.value })}
                  className="form-input"
                  placeholder="e.g. 8.0"
                  style={{ width: '100%', fontSize: '1rem', fontWeight: 700 }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.3rem', display: 'block' }}>
                Work Log Remarks / Note
              </label>
              <input
                type="text"
                value={quickLogForm.comment}
                onChange={(e) => setQuickLogForm({ ...quickLogForm, comment: e.target.value })}
                className="form-input"
                placeholder="Brief description of work done"
                style={{ width: '100%' }}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
              <Button variant="secondary" type="button" onClick={() => setIsQuickLogModalOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={isSubmittingQuickLog} style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                <Clock size={14} /> {isSubmittingQuickLog ? 'Logging...' : 'Save Work Log'}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
