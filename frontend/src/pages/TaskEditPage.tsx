import React, { useState, useEffect } from 'react';
import { FormPageLayout } from '../components/common/FormPageLayout';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { FormTextarea } from '../components/forms/FormTextarea';
import { WbsTypeBadge } from '../components/common/WbsTypeBadge';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { apiRequest } from '../services/api';
import { showSuccess, showError } from '../utils/toast';
import { Wbs, Employee, Labour, Project, Task } from '../types';
import { MultiSelectDropdown } from '../components/common/MultiSelectDropdown';
import { SearchableSelect } from '../components/common/SearchableSelect';
import { Modal } from '../components/common/Modal';
import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import {
  CheckSquare,
  Users,
  Package,
  AlertTriangle,
  CheckCircle2,
  Plus,
  Trash2,
  Building2,
  Activity,
} from 'lucide-react';

interface TaskEditPageProps {
  projectId: number;
  taskId?: number;
  onNavigate: (page: string) => void;
}

const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const TaskEditPage: React.FC<TaskEditPageProps> = ({
  projectId,
  taskId,
  onNavigate,
}) => {
  const { isLabourEnabled, isMaterialEnabled, isDisciplineEnabled, clientModuleConfiguration } = useWorkCategory();
  const { moduleFilter } = useModuleFilter();

  const [project, setProject] = useState<Project | null>(null);
  const [wbsList, setWbsList] = useState<Wbs[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [labours, setLabours] = useState<Labour[]>([]);
  const [materialsMaster, setMaterialsMaster] = useState<any[]>([]);
  const [storesList, setStoresList] = useState<any[]>([]);
  const [vendorsList, setVendorsList] = useState<any[]>([]);
  const [projectProgress, setProjectProgress] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Form State
  const [taskCode, setTaskCode] = useState('');
  const [taskName, setTaskName] = useState('');
  const [selectedWbsId, setSelectedWbsId] = useState('');
  const [moduleType, setModuleType] = useState<'discipline' | 'labour' | 'materials'>(() => {
    if (moduleFilter === 'labour' || clientModuleConfiguration === 'labour_only') return 'labour';
    if (moduleFilter === 'materials' || clientModuleConfiguration === 'materials_only') return 'materials';
    return 'discipline';
  });
  const [ownershipType, setOwnershipType] = useState<'self' | 'vendor'>('self');
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [vendorAllocations, setVendorAllocations] = useState<Array<{
    ownership_type: 'vendor' | 'self';
    vendor_id: string;
    scope_name: string;
    planned_hours: number;
    estimated_quantity: number;
    unit: string;
    allocated_cost: number;
    progress_percentage: number;
    status: 'pending' | 'in_progress' | 'completed' | 'delayed';
  }>>([]);
  const [budgetAmount, setBudgetAmount] = useState<number | string>(0);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [status, setStatus] = useState<'pending' | 'in_progress' | 'completed' | 'delayed'>('in_progress');
  const [progressPercentage, setProgressPercentage] = useState<number>(0);
  const [assignedEmployeeId, setAssignedEmployeeId] = useState('');
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<(string | number)[]>([]);
  const [assignedLabourId, setAssignedLabourId] = useState('');
  const [labourAllocations, setLabourAllocations] = useState<Array<{
    labour_id: string;
    work_date: string;
    hours: number;
    rate: number;
    amount: number;
    work_description: string;
  }>>([]);
  const [usedMaterials, setUsedMaterials] = useState<Array<{
    material_id: string;
    store_id: string;
    material_name: string;
    quantity: number;
    unit: string;
    rate: number;
    amount: number;
    available_stock?: number;
  }>>([]);
  const [plannedHours, setPlannedHours] = useState<number | string>(8.0);
  const [actualHours, setActualHours] = useState<number>(0.0);
  const [employeeLogs, setEmployeeLogs] = useState<Array<{
    timesheet_id: number;
    employee_name: string;
    employee_code?: string;
    log_date: string;
    working_hours: number;
    comment?: string;
  }>>([]);
  const [description, setDescription] = useState('');
  const [quickAddLabourRowIdx, setQuickAddLabourRowIdx] = useState<number | null>(null);
  const [newLabourForm, setNewLabourForm] = useState({ name: '', labour_type: 'direct_labour', standard_rate: '0', payment_type: 'hourly' });
  const [isSavingQuickLabour, setIsSavingQuickLabour] = useState(false);
  const [quickAddMaterialRowIdx, setQuickAddMaterialRowIdx] = useState<number | null>(null);
  const [newMaterialForm, setNewMaterialForm] = useState({ material_name: '', unit: 'NOS', standard_rate: '0' });
  const [isSavingQuickMaterial, setIsSavingQuickMaterial] = useState(false);

  const selectedWbs = wbsList.find((w) => String(w.id || w.wbs_id) === selectedWbsId);
  const wbsType = selectedWbs?.wbs_type || 'labour_material';

  const numPlanned = typeof plannedHours === 'string' ? (parseFloat(plannedHours) || 0) : (Number(plannedHours) || 0);
  const numActual = typeof actualHours === 'string' ? (parseFloat(actualHours) || 0) : (Number(actualHours) || 0);

  const remainingHours = Math.max(numPlanned - numActual, 0);
  const extraHours = Math.max(numActual - numPlanned, 0);

  useEffect(() => {
    const loadData = async () => {
      setIsLoading(true);
      const reqs: Promise<any>[] = [
        apiRequest<Project>(`/projects/${projectId}`),
        apiRequest<Wbs[]>(`/projects/${projectId}/wbs`),
        apiRequest<Employee[]>('/employees'),
        apiRequest<Labour[]>('/labours'),
        apiRequest<any[]>('/materials/master'),
        apiRequest<any[]>('/vendors?status=active'),
        apiRequest<any>(`/project-first/projects/${projectId}/progress`),
        apiRequest<any[]>('/procurement/stores'),
      ];
      if (taskId) {
        reqs.unshift(apiRequest<Task>(`/tasks/${taskId}`));
      }

      const results = await Promise.all(reqs);
      let tRes: any = null;
      let pRes: any, wRes: any, eRes: any, lRes: any, mRes: any, vRes: any, progRes: any, sRes: any;
      if (taskId) {
        [tRes, pRes, wRes, eRes, lRes, mRes, vRes, progRes, sRes] = results;
      } else {
        [pRes, wRes, eRes, lRes, mRes, vRes, progRes, sRes] = results;
      }

      if (pRes.success && pRes.data) setProject(pRes.data);
      if (wRes.success && wRes.data) {
        setWbsList(wRes.data);
        if (!taskId && wRes.data.length > 0) {
          const firstLabourWbs = wRes.data.find((w: any) => w.wbs_type !== 'material') || wRes.data[0];
          setSelectedWbsId(String(firstLabourWbs.id || firstLabourWbs.wbs_id));
        }
      }
      if (eRes.success && eRes.data) setEmployees(eRes.data);
      if (lRes.success && lRes.data) setLabours(lRes.data);
      if (mRes?.success && Array.isArray(mRes.data)) setMaterialsMaster(mRes.data);
      if (vRes?.success && Array.isArray(vRes.data)) setVendorsList(vRes.data);
      if (progRes?.success && progRes.data) setProjectProgress(progRes.data);
      if (sRes?.success && Array.isArray(sRes.data)) setStoresList(sRes.data);

      if (taskId && tRes?.success && tRes?.data) {
        const t: any = tRes.data;
        setTaskCode(t.task_code || '');
        setTaskName(t.task_name || '');
        setSelectedWbsId(String(t.wbs_id || ''));
        if (t.module_type) setModuleType(t.module_type);
        setOwnershipType(t.ownership_type || (t.vendor_id ? 'vendor' : 'self'));
        setSelectedVendorId(t.vendor_id ? String(t.vendor_id) : '');
        setBudgetAmount(t.budget_amount !== undefined && t.budget_amount !== null ? Number(t.budget_amount) : 0);
        setStartDate(t.start_date ? t.start_date.split('T')[0] : '');
        const target = t.target_date || t.end_date || '';
        setEndDate(target ? target.split('T')[0] : '');
        setStatus((t.status as any) || 'in_progress');
        setProgressPercentage(t.progress_percentage || 0);
        const initialEmpIds = (t.assigned_employees && t.assigned_employees.length > 0)
          ? t.assigned_employees.map((e: any) => e.employee_id)
          : (t.assigned_employee_id ? [t.assigned_employee_id] : []);
        setAssignedEmployeeIds(initialEmpIds);
        setAssignedEmployeeId(t.assigned_employee_id ? String(t.assigned_employee_id) : (initialEmpIds[0] ? String(initialEmpIds[0]) : ''));
        const assignedLabId = t.assigned_labour_id 
          ? String(t.assigned_labour_id) 
          : (t.assigned_labours?.[0]?.labour_id 
              ? String(t.assigned_labours[0].labour_id) 
              : (t.allocations?.[0]?.labour_id 
                  ? String(t.allocations[0].labour_id) 
                  : ''));
        setAssignedLabourId(assignedLabId);
        if (Array.isArray(t.allocations) && t.allocations.length > 0) {
          setLabourAllocations(t.allocations.map((a: any) => ({
            labour_id: String(a.labour_id || ''),
            work_date: a.work_date ? String(a.work_date).split('T')[0] : getTodayStr(),
            hours: Number(a.hours || 0),
            rate: Number(a.rate || 0),
            amount: Number(a.amount || 0),
            work_description: a.work_description || '',
          })));
        } else if (assignedLabId) {
          setLabourAllocations([{
            labour_id: assignedLabId,
            work_date: t.start_date ? String(t.start_date).split('T')[0] : getTodayStr(),
            hours: Number(t.planned_hours || 0),
            rate: 0,
            amount: 0,
            work_description: '',
          }]);
        }
        if (Array.isArray(t.used_materials) && t.used_materials.length > 0) {
          setUsedMaterials(t.used_materials.map((m: any) => ({
            material_id: String(m.material_id || ''),
            store_id: m.store_id ? String(m.store_id) : '1',
            material_name: m.material_name || '',
            quantity: Number(m.quantity || 0),
            unit: m.unit || 'Nos',
            rate: Number(m.rate || 0),
            amount: Number(m.amount || 0),
          })));
        }
        if (Array.isArray(t.vendor_allocations) && t.vendor_allocations.length > 0) {
          setVendorAllocations(t.vendor_allocations.map((va: any) => ({
            ownership_type: va.ownership_type === 'self' ? 'self' : 'vendor',
            vendor_id: va.vendor_id ? String(va.vendor_id) : '',
            scope_name: va.scope_name || '',
            planned_hours: Number(va.planned_hours || 0),
            estimated_quantity: Number(va.estimated_quantity || 0),
            unit: va.unit || 'L.S',
            allocated_cost: Number(va.allocated_cost || 0),
            progress_percentage: Number(va.progress_percentage || 0),
            status: va.status || 'pending',
          })));
        }

        // Map planned hours from planned_hours or estimated_hours
        const rawPlanned = t.planned_hours !== undefined && t.planned_hours !== null 
          ? t.planned_hours 
          : t.estimated_hours;
        const parsedPlanned = Number(rawPlanned);
        setPlannedHours(!isNaN(parsedPlanned) ? parsedPlanned : 0);

        // Map actual hours from actual_hours
        const rawActual = t.actual_hours !== undefined && t.actual_hours !== null 
          ? t.actual_hours 
          : 0;
        const parsedActual = Number(rawActual);
        setActualHours(!isNaN(parsedActual) ? parsedActual : 0);

        // Fetch employee-wise daily timesheet logs (hours only, no costing)
        try {
          const tsRes = await apiRequest<any>(`/timesheets/task/${taskId}/history`);
          if (tsRes?.success && tsRes?.data) {
            const logs = Array.isArray(tsRes.data.logs) ? tsRes.data.logs : [];
            setEmployeeLogs(logs);
            const loggedHrs = Number(tsRes.data.total_logged_hours || 0);
            if (loggedHrs > 0 && (!parsedActual || parsedActual < loggedHrs)) {
              setActualHours(loggedHrs);
            }
          }
        } catch {
          setEmployeeLogs([]);
        }

        setDescription(t.description || '');
      } else if (taskId && (!tRes?.success || !tRes?.data)) {
        showError(tRes?.message || 'Failed to load task details.');
      } else if (!taskId) {
        const projPrefix = pRes?.data?.project_code ? String(pRes.data.project_code).replace(/\s+/g, '') : String(projectId);
        setStartDate(getTodayStr());
        setEndDate(getTodayStr());
        setStatus('pending');
        setTaskCode(`TSK-${projPrefix}-${String(Date.now()).slice(-4)}`);
        setPlannedHours(8.0);
        setActualHours(0.0);
      }
      setIsLoading(false);
    };

    if (projectId) loadData();
  }, [taskId, projectId]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskName.trim()) {
      showError('Please enter a valid task name.');
      return;
    }
    if (!selectedWbsId) {
      showError('Please select a valid Discipline.');
      return;
    }
    if (startDate && endDate && endDate < startDate) {
      showError('End date cannot be earlier than start date.');
      return;
    }

    setIsSubmitting(true);
    const wbsNum = Number(selectedWbsId);
    const empIdNum = Number(assignedEmployeeId);
    const labIdNum = Number(assignedLabourId);

    const canShowLabour = isLabourEnabled;
    const canShowMaterials = isMaterialEnabled;
    const labourCost = canShowLabour ? labourAllocations.reduce((s, a) => s + (Number(a.amount) || 0), 0) : 0;
    const materialCost = canShowMaterials ? usedMaterials.reduce((s, m) => s + (Number(m.amount) || 0), 0) : 0;
    const computedTaskCost = labourCost + materialCost;

    const payload: any = {
      project_id: projectId,
      task_code: taskCode,
      task_name: taskName,
      module_type: moduleType,
      ownership_type: ownershipType,
      vendor_id: ownershipType === 'vendor' && selectedVendorId ? Number(selectedVendorId) : null,
      budget_amount: Number(budgetAmount) > 0 ? Number(budgetAmount) : computedTaskCost,
      start_date: startDate || undefined,
      target_date: endDate || undefined,
      end_date: endDate || undefined,
      status: status,
      progress_percentage: Number(progressPercentage) || 0,
      estimated_hours: numPlanned,
      planned_hours: numPlanned,
      description: description,
    };

    if (wbsNum > 0) {
      payload.wbs_id = wbsNum;
    }
    const finalEmpIds = canShowLabour
      ? Array.from(new Set([
          ...assignedEmployeeIds.map(Number).filter(id => !isNaN(id) && id > 0),
          ...(empIdNum > 0 ? [empIdNum] : [])
        ]))
      : [];
    payload.assigned_employee_ids = finalEmpIds;

    const validAllocs = canShowLabour
      ? labourAllocations.filter((a) => Number(a.labour_id) > 0).map((a) => ({
          labour_id: Number(a.labour_id),
          work_date: a.work_date || startDate || endDate || getTodayStr(),
          hours: Number(a.hours) || 0,
          rate: Number(a.rate) || 0,
          amount: Number(a.amount) || 0,
          work_description: a.work_description || '',
        }))
      : [];

    if (validAllocs.length > 0) {
      payload.allocations = validAllocs;
    } else if (canShowLabour && labIdNum > 0) {
      payload.allocations = [{
        labour_id: labIdNum,
        work_date: startDate || endDate || getTodayStr(),
      }];
    } else {
      payload.allocations = [];
    }

    payload.used_materials = canShowMaterials
      ? usedMaterials.filter((m) => Number(m.material_id) > 0).map((m) => ({
          material_id: Number(m.material_id),
          store_id: m.store_id ? Number(m.store_id) : 1,
          material_name: m.material_name,
          quantity: Number(m.quantity) || 0,
          unit: m.unit || 'Nos',
          rate: Number(m.rate) || 0,
          amount: Number(m.amount) || 0,
        }))
      : [];

    payload.vendor_allocations = vendorAllocations
      .filter((va) => va.ownership_type === 'self' || Number(va.vendor_id) > 0)
      .map((va) => ({
        ownership_type: va.ownership_type,
        vendor_id: va.ownership_type === 'vendor' && va.vendor_id ? Number(va.vendor_id) : null,
        scope_name: va.scope_name || null,
        planned_hours: Number(va.planned_hours || 0),
        estimated_quantity: Number(va.estimated_quantity || 0),
        unit: va.unit || 'L.S',
        allocated_cost: Number(va.allocated_cost || 0),
        progress_percentage: Number(va.progress_percentage || 0),
        status: va.status || 'pending',
      }));

    let res: any;
    if (taskId) {
      res = await apiRequest(`/tasks/${taskId}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
    } else {
      res = await apiRequest('/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
    }
    setIsSubmitting(false);

    if (res.success) {
      showSuccess(taskId ? 'Task updated successfully.' : 'Task created successfully.');
      onNavigate(`project/workspace/${projectId}/tasks`);
    } else {
      showError(res.message || (taskId ? 'Failed to update task.' : 'Failed to create task.'));
    }
  };

  if (isLoading) {
    return (
      <div style={{ padding: '4rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
        <LoadingSpinner />
        <span style={{ color: 'var(--text-secondary)' }}>Loading task...</span>
      </div>
    );
  }

  const breadcrumbs = [
    { label: 'Project', onClick: () => onNavigate('project/workspace') },
    { label: project?.project_name || 'Project Workspace', onClick: () => onNavigate(`project/workspace/${projectId}/tasks`) },
    { label: 'Task Management', onClick: () => onNavigate(`project/workspace/${projectId}/tasks`) },
    { label: taskId ? (taskCode || 'Edit Task') : 'Add Task' },
  ];

  const canShowLabour = isLabourEnabled;
  const canShowMaterials = isMaterialEnabled;
  const labourCostTotal = canShowLabour ? labourAllocations.reduce((s, a) => s + (Number(a.amount) || 0), 0) : 0;
  const materialCostTotal = canShowMaterials ? usedMaterials.reduce((s, m) => s + (Number(m.amount) || 0), 0) : 0;
  const totalTaskCost = labourCostTotal + materialCostTotal;
  const selectedWbsBudget = Number((selectedWbs as any)?.budget_amount || 0);
  const selectedWbsPlannedHours = Number((selectedWbs as any)?.planned_hours || 0);
  const effectiveTaskBudget = Math.max(Number(budgetAmount) || 0, totalTaskCost);
  const isOverDisciplineBudget = selectedWbsBudget > 0 && effectiveTaskBudget > selectedWbsBudget;
  const isOverDisciplineHours = selectedWbsPlannedHours > 0 && numPlanned > selectedWbsPlannedHours;
  const projSummary = projectProgress?.project_summary;
  const projPct = Number(projSummary?.actual_progress || 0);

  return (
    <>
    <FormPageLayout
      breadcrumbs={breadcrumbs}
      title={taskId ? `Edit Task: ${taskCode || 'Details'}` : 'Add Task'}
      subtitle={taskId ? 'Update task details, schedule, module costing, and assignees' : 'Create a new project task, schedule, module costing, and assignees'}
      onCancel={() => onNavigate(`project/workspace/${projectId}/tasks`)}
      onSubmit={handleSubmit}
      isSubmitting={isSubmitting}
      saveButtonText={isSubmitting ? 'Saving...' : taskId ? 'Save Changes' : 'Create Task'}
    >
      {/* Project Completed Work Status Banner */}
      {projSummary && (
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            padding: '1rem 1.25rem',
            marginBottom: '1rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <div style={{ width: 38, height: 38, borderRadius: '10px', background: 'rgba(16, 185, 129, 0.12)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#10b981' }}>
              <Activity size={18} />
            </div>
            <div>
              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                Project Completed Work Status
              </div>
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                {projPct.toFixed(1)}% Completed • {projSummary.completed_tasks || 0} / {projSummary.total_tasks || 0} Tasks Done
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
            <div style={{ minWidth: '140px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.75rem', color: 'var(--text-secondary)', marginBottom: '0.25rem' }}>
                <span>Progress</span>
                <span style={{ fontWeight: 700, color: '#10b981' }}>{projPct.toFixed(1)}%</span>
              </div>
              <div style={{ height: 6, borderRadius: 999, background: 'var(--border-color)', overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, projPct))}%`, background: '#10b981', borderRadius: 999 }} />
              </div>
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Hours: <strong style={{ color: 'var(--text-primary)' }}>{Number(projSummary.actual_hours || 0).toFixed(1)}</strong> / {Number(projSummary.planned_hours || 0).toFixed(1)} hrs
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
              Active Module:{' '}
              <span style={{ padding: '0.15rem 0.5rem', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.12)', color: '#6366f1', fontWeight: 700, fontSize: '0.75rem' }}>
                {moduleFilter === 'all' ? 'All Modules' : moduleFilter.toUpperCase()}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Discipline Costing / Hours Alert */}
      {(isOverDisciplineBudget || isOverDisciplineHours) && (
        <div
          style={{
            background: 'rgba(239, 68, 68, 0.08)',
            border: '1px solid rgba(239, 68, 68, 0.35)',
            borderRadius: '10px',
            padding: '0.85rem 1.1rem',
            marginBottom: '1rem',
            display: 'flex',
            alignItems: 'center',
            gap: '0.65rem',
            color: '#dc2626',
            fontSize: '0.85rem',
            fontWeight: 600,
          }}
        >
          <AlertTriangle size={18} />
          <div>
            {isOverDisciplineBudget && (
              <span>
                Costing Alert: Task cost/budget ({effectiveTaskBudget.toLocaleString()}) exceeds decided discipline budget ({selectedWbsBudget.toLocaleString()}).{' '}
              </span>
            )}
            {isOverDisciplineHours && (
              <span>
                Hours Alert: Planned hours ({numPlanned}) exceed decided discipline hours ({selectedWbsPlannedHours}).
              </span>
            )}
          </div>
        </div>
      )}

      {/* Task KPI Summary Strip */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.85rem',
          marginBottom: '1rem',
        }}
      >
        <div style={{ background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Task Progress</div>
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', marginTop: '0.25rem' }}>
            <span style={{ fontSize: '1.35rem', fontWeight: 800, color: '#4f46e5' }}>{progressPercentage}%</span>
            <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
              Hours-wise: {numPlanned > 0 ? Math.min(100, Math.round((numActual / numPlanned) * 100)) : 0}%
            </span>
          </div>
          <div style={{ height: 5, borderRadius: 999, background: 'var(--border-color)', marginTop: '0.45rem', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${Math.min(100, Math.max(0, progressPercentage))}%`, background: '#4f46e5', borderRadius: 999 }} />
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Hours (Actual / Planned)</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            {numActual.toFixed(1)} / {numPlanned.toFixed(1)}h
          </div>
          <div style={{ fontSize: '0.74rem', color: remainingHours > 0 ? '#059669' : '#ef4444', marginTop: '0.2rem', fontWeight: 600 }}>
            Remaining: {remainingHours.toFixed(1)}h
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Task Budget / Cost</div>
          <div style={{ fontSize: '1.25rem', fontWeight: 800, color: isOverDisciplineBudget ? '#dc2626' : '#059669', marginTop: '0.25rem' }}>
            {effectiveTaskBudget.toLocaleString()}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            {selectedWbsBudget > 0 ? `Discipline Cap: ${selectedWbsBudget.toLocaleString()}` : 'No discipline cap set'}
          </div>
        </div>

        <div style={{ background: 'var(--bg-card)', borderRadius: '10px', border: '1px solid var(--border-color)', padding: '0.9rem 1.1rem' }}>
          <div style={{ fontSize: '0.73rem', fontWeight: 700, color: 'var(--text-secondary)', textTransform: 'uppercase' }}>Module &amp; Execution</div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.3rem', textTransform: 'capitalize' }}>
            {moduleType} • {ownershipType === 'vendor' ? 'Vendor' : 'Own Team'}
          </div>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Status: <strong style={{ textTransform: 'capitalize' }}>{status.replace('_', ' ')}</strong>
          </div>
        </div>
      </div>

      {/* 1. Task Details Card */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
        }}
      >
        <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0 0 1.25rem 0', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <CheckSquare size={18} color="#6366f1" />
          <span>Task Details</span>
        </h3>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '1.25rem' }}>
          <div>
            <FormInput
              label="Project (Locked)"
              value={project ? `${project.project_name} (${project.project_code})` : `Project #${projectId}`}
              disabled
            />
          </div>

          <div>
            <FormInput
              label="Task Code (Auto-Generated)"
              value={taskCode}
              onChange={(e) => setTaskCode(e.target.value)}
              readOnly={!taskId}
              required
            />
          </div>

          <div>
            <FormInput
              label="Task Name"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              placeholder="Enter task name..."
              required
            />
          </div>

          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <label style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                Discipline {taskId ? '(Locked)' : '*'}
              </label>
              {selectedWbs && <WbsTypeBadge type={wbsType} size="sm" />}
            </div>
            <select
              value={selectedWbsId}
              onChange={(e) => setSelectedWbsId(e.target.value)}
              disabled={Boolean(taskId)}
              required
              style={{
                width: '100%',
                padding: '0.65rem 0.85rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: taskId ? 'var(--bg-secondary, rgba(0,0,0,0.04))' : 'var(--input-bg)',
                color: taskId ? 'var(--text-secondary)' : 'var(--text-primary)',
                cursor: taskId ? 'not-allowed' : 'default',
                fontSize: '0.85rem',
              }}
            >
              <option value="">Select Discipline...</option>
              {wbsList.map((w) => (
                <option 
                  key={w.id || w.wbs_id} 
                  value={String(w.id || w.wbs_id)}
                  disabled={w.wbs_type === 'material'}
                >
                  {w.wbs_code} - {w.wbs_name} {w.wbs_type === 'material' ? '(Material Only)' : ''}
                </option>
              ))}
            </select>
            {taskId && (
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                🔒 Project and Discipline are locked to this task and cannot be modified.
              </div>
            )}
          </div>

          <div>
            <FormInput
              label="Start Date"
              type="date"
              value={startDate}
              min={startDate && startDate < getTodayStr() ? startDate : getTodayStr()}
              onChange={(e) => {
                const val = e.target.value;
                setStartDate(val);
                if (endDate && endDate < val) {
                  setEndDate(val);
                }
              }}
              required
            />
          </div>

          <div>
            <FormInput
              label="End Date"
              type="date"
              value={endDate}
              min={startDate ? startDate : getTodayStr()}
              onChange={(e) => setEndDate(e.target.value)}
              required
            />
          </div>

          <div>
            <FormSelect
              label="Status"
              value={status}
              onChange={(e) => setStatus(e.target.value as any)}
              options={[
                { value: 'in_progress', label: 'In Progress' },
                { value: 'pending', label: 'Pending' },
                { value: 'completed', label: 'Completed' },
                { value: 'delayed', label: 'Delayed' },
              ]}
              required
            />
          </div>

          <div>
            {(() => {
              const hoursPct = numPlanned > 0 ? Math.min(100, Math.round((numActual / numPlanned) * 100)) : 0;
              const costPct = Number(budgetAmount) > 0 ? Math.min(100, Math.round((totalTaskCost / Number(budgetAmount)) * 100)) : 0;
              const matPct = Number(budgetAmount) > 0 ? Math.min(100, Math.round((materialCostTotal / Number(budgetAmount)) * 100)) : 0;
              const autoPct = moduleType === 'materials' ? matPct : (moduleType === 'labour' ? hoursPct : (totalTaskCost > 0 && Number(budgetAmount) > 0 ? costPct : hoursPct));
              const autoLabel = moduleType === 'materials' ? 'Sync from Material Cost' : (moduleType === 'labour' ? 'Sync from Hours' : (totalTaskCost > 0 && Number(budgetAmount) > 0 ? 'Sync from Cost' : 'Sync from Hours'));
              return (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.2rem' }}>
                  <span style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {moduleType === 'materials' ? `Material-wise: ${matPct}%` : `Hours-wise: ${hoursPct}%`}
                  </span>
                  {(numPlanned > 0 || (Number(budgetAmount) > 0 && totalTaskCost > 0)) && (
                    <button
                      type="button"
                      onClick={() => {
                        setProgressPercentage(autoPct);
                        if (autoPct >= 100) setStatus('completed');
                        else if (autoPct > 0 && status === 'pending') setStatus('in_progress');
                      }}
                      style={{
                        fontSize: '0.72rem',
                        fontWeight: 700,
                        color: '#4f46e5',
                        background: 'rgba(79, 70, 229, 0.1)',
                        border: '1px solid rgba(79, 70, 229, 0.25)',
                        borderRadius: '6px',
                        padding: '0.15rem 0.5rem',
                        cursor: 'pointer',
                      }}
                    >
                      {autoLabel} ({autoPct}%)
                    </button>
                  )}
                </div>
              );
            })()}
            <FormInput
              label="Progress % (0 - 100)"
              type="number"
              min="0"
              max="100"
              value={progressPercentage}
              onChange={(e) => {
                const val = Math.min(100, Math.max(0, parseInt(e.target.value) || 0));
                setProgressPercentage(val);
                if (val >= 100) setStatus('completed');
                else if (val > 0 && status === 'pending') setStatus('in_progress');
              }}
            />
            <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
              Updates discipline progress &amp; unlocks matching vendor quotation payment slabs automatically.
            </div>
          </div>

          <div>
            <FormSelect
              label="Task Module"
              value={moduleType}
              onChange={(e) => setModuleType(e.target.value as any)}
              disabled={moduleFilter !== 'all'}
              options={[
                ...(isDisciplineEnabled ? [{ value: 'discipline', label: 'Discipline Work' }] : []),
                ...(isLabourEnabled ? [{ value: 'labour', label: 'Labour & Staff' }] : []),
                ...(isMaterialEnabled ? [{ value: 'materials', label: 'Materials' }] : []),
              ]}
            />
          </div>

          <div>
            <FormSelect
              label="Work Ownership"
              value={ownershipType}
              onChange={(e) => {
                const next = e.target.value as 'self' | 'vendor';
                setOwnershipType(next);
                if (next === 'self') setSelectedVendorId('');
              }}
              options={[
                { value: 'self', label: 'Own / In-House Execution' },
                { value: 'vendor', label: 'Vendor / Subcontractor' },
              ]}
            />
          </div>

          {ownershipType === 'vendor' && (
            <div>
              <SearchableSelect
                label="Assigned Vendor"
                placeholder="Search vendor..."
                value={selectedVendorId}
                onChange={(val) => setSelectedVendorId(String(val))}
                options={vendorsList.map((v: any) => ({
                  value: String(v.vendor_id),
                  label: v.vendor_name,
                  code: v.vendor_code,
                  subLabel: v.category_type ? `Category: ${v.category_type}` : undefined,
                }))}
              />
            </div>
          )}

          <div>
            <FormInput
              label={`Task Budget / Costing${selectedWbsBudget > 0 ? ` (Discipline Max: ${selectedWbsBudget.toLocaleString()})` : ''}`}
              type="number"
              min="0"
              step="0.01"
              value={budgetAmount}
              onChange={(e) => setBudgetAmount(e.target.value)}
            />
            {totalTaskCost > 0 && (
              <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Computed Resource Cost: <strong>{totalTaskCost.toLocaleString()}</strong> (Labour: {labourCostTotal.toLocaleString()} + Materials: {materialCostTotal.toLocaleString()})
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Assignment Card */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Users size={18} color="#22c55e" />
            <span>{canShowLabour ? 'Staff, Labour & Hours Costing' : 'Task Hours & Schedule'}</span>
          </h3>
          {canShowLabour && (
            <button
              type="button"
              onClick={() =>
                setLabourAllocations((prev) => [
                  ...prev,
                  {
                    labour_id: '',
                    work_date: startDate || endDate || getTodayStr(),
                    hours: 8,
                    rate: 0,
                    amount: 0,
                    work_description: '',
                  },
                ])
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'rgba(34, 197, 94, 0.1)',
                color: '#16a34a',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> Add Labour Costing
            </button>
          )}
        </div>

        {canShowLabour && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            <div>
              <MultiSelectDropdown
                label="Assign Staff / Employees (Multiple Allocation)"
                placeholder="Search and select employees..."
                options={employees.map((emp) => ({
                  value: emp.employee_id,
                  label: `${emp.name || `${emp.first_name || ''} ${emp.last_name || ''}`.trim()} (${emp.employee_code}) - ${emp.role_name || 'Staff'}`
                }))}
                selectedValues={assignedEmployeeIds}
                onChange={(vals) => {
                  setAssignedEmployeeIds(vals);
                  if (vals.length > 0) setAssignedEmployeeId(String(vals[0]));
                  else setAssignedEmployeeId('');
                }}
              />
            </div>

            {labourAllocations.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Labour / Contractor Allocations (Total: {labourCostTotal.toLocaleString()})
                </div>
                {labourAllocations.map((alloc, idx) => (
                  <div
                    key={idx}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'minmax(200px, 2fr) 130px 90px 100px 110px auto',
                      gap: '0.65rem',
                      alignItems: 'end',
                      padding: '0.75rem',
                      borderRadius: '8px',
                      border: '1px solid var(--border-color)',
                      background: 'var(--bg-secondary, rgba(0,0,0,0.02))',
                    }}
                  >
                    <div>
                      <SearchableSelect
                        label={idx === 0 ? 'Labour / Contractor' : undefined}
                        placeholder="Select labour..."
                        value={alloc.labour_id}
                        addNewLabel="+ Add New Labour / Contractor"
                        onAddNew={() => {
                          setNewLabourForm({ name: '', labour_type: 'direct_labour', standard_rate: '0', payment_type: 'hourly' });
                          setQuickAddLabourRowIdx(idx);
                        }}
                        onChange={(val) => {
                          const lab = labours.find((l) => String(l.labour_id) === String(val));
                          const defaultRate = Number((lab as any)?.daily_rate || (lab as any)?.hourly_rate || (lab as any)?.rate || 0);
                          setLabourAllocations((prev) =>
                            prev.map((row, i) => {
                              if (i !== idx) return row;
                              const rate = row.rate > 0 ? row.rate : defaultRate;
                              return {
                                ...row,
                                labour_id: String(val),
                                rate,
                                amount: Number((Number(row.hours || 0) * rate).toFixed(2)),
                              };
                            })
                          );
                          if (idx === 0) setAssignedLabourId(String(val));
                        }}
                        options={labours.map((lab) => ({
                          value: String(lab.labour_id),
                          label: lab.name || lab.labour_name || 'Labour',
                          subLabel: `${lab.labour_type === 'contractor' ? 'Contractor' : 'Direct Labour'}${lab.contractor_name ? ` (via ${lab.contractor_name})` : ''}`,
                        }))}
                      />
                    </div>
                    <div>
                      <FormInput
                        label={idx === 0 ? 'Work Date' : ''}
                        type="date"
                        value={alloc.work_date}
                        onChange={(e) =>
                          setLabourAllocations((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, work_date: e.target.value } : row))
                          )
                        }
                      />
                    </div>
                    <div>
                      <FormInput
                        label={idx === 0 ? 'Hours' : ''}
                        type="number"
                        min="0"
                        step="0.5"
                        value={alloc.hours}
                        onChange={(e) => {
                          const hours = parseFloat(e.target.value) || 0;
                          setLabourAllocations((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, hours, amount: Number((hours * Number(row.rate || 0)).toFixed(2)) } : row
                            )
                          );
                        }}
                      />
                    </div>
                    <div>
                      <FormInput
                        label={idx === 0 ? 'Rate' : ''}
                        type="number"
                        min="0"
                        step="0.01"
                        value={alloc.rate}
                        onChange={(e) => {
                          const rate = parseFloat(e.target.value) || 0;
                          setLabourAllocations((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, rate, amount: Number((Number(row.hours || 0) * rate).toFixed(2)) } : row
                            )
                          );
                        }}
                      />
                    </div>
                    <div>
                      <FormInput
                        label={idx === 0 ? 'Amount' : ''}
                        type="number"
                        min="0"
                        step="0.01"
                        value={alloc.amount}
                        onChange={(e) => {
                          const amount = parseFloat(e.target.value) || 0;
                          setLabourAllocations((prev) =>
                            prev.map((row, i) => (i === idx ? { ...row, amount } : row))
                          );
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setLabourAllocations((prev) => prev.filter((_, i) => i !== idx))}
                      title="Remove allocation"
                      style={{
                        padding: '0.55rem',
                        borderRadius: '8px',
                        border: '1px solid rgba(239, 68, 68, 0.3)',
                        background: 'rgba(239, 68, 68, 0.08)',
                        color: '#ef4444',
                        cursor: 'pointer',
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Hours Breakdown */}
        <div
          style={{
            marginTop: '1.5rem',
            padding: '1rem',
            borderRadius: '10px',
            background: 'var(--border-color)',
            border: '1px solid var(--border-color)',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
            gap: '1rem',
          }}
        >
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '0.25rem' }}>
              PLANNED HOURS
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              value={plannedHours}
              onChange={(e) => setPlannedHours(e.target.value)}
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--input-bg)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.9rem',
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '0.25rem' }}>
              ACTUAL HOURS (FROM LOGS)
            </label>
            <input
              type="number"
              value={actualHours}
              readOnly
              tabIndex={-1}
              title="Actual hours are automatically calculated from employee timesheets and labour work logs."
              style={{
                width: '100%',
                padding: '0.55rem 0.75rem',
                borderRadius: '6px',
                border: '1px solid var(--border-color)',
                background: 'var(--input-bg)',
                color: 'var(--text-primary)',
                fontWeight: 600,
                fontSize: '0.9rem',
                cursor: 'not-allowed',
                opacity: 0.85,
              }}
            />
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '0.25rem' }}>
              REMAINING HOURS
            </label>
            <div style={{ padding: '0.55rem 0.75rem', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.08)', color: '#818cf8', fontWeight: 700, fontSize: '0.9rem' }}>
              {remainingHours.toFixed(2)}
            </div>
          </div>

          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600, marginBottom: '0.25rem' }}>
              EXTRA HOURS
            </label>
            <div style={{ padding: '0.55rem 0.75rem', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.08)', color: '#ef4444', fontWeight: 700, fontSize: '0.9rem' }}>
              {extraHours.toFixed(2)}
            </div>
          </div>
        </div>

        {/* Employee-wise Daily Hours (from Timesheet Logs - Hours Only, No Costing) */}
        {taskId && (
          <div style={{ marginTop: '1rem', padding: '1rem', borderRadius: '10px', border: '1px solid var(--border-color)', background: 'var(--bg-card)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.65rem' }}>
              <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                Employee Timesheet Logs (Daily Hours)
              </div>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                Total Logged: <strong style={{ color: 'var(--text-primary)' }}>{employeeLogs.reduce((s, l) => s + Number(l.working_hours || 0), 0).toFixed(2)}h</strong> ({employeeLogs.length} {employeeLogs.length === 1 ? 'entry' : 'entries'})
              </div>
            </div>
            {employeeLogs.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)', padding: '0.35rem 0' }}>
                No employee timesheet hours logged for this task yet.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.82rem' }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                      <th style={{ padding: '0.5rem 0.6rem' }}>Employee</th>
                      <th style={{ padding: '0.5rem 0.6rem' }}>Work Date</th>
                      <th style={{ padding: '0.5rem 0.6rem', textAlign: 'right' }}>Hours</th>
                      <th style={{ padding: '0.5rem 0.6rem' }}>Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {employeeLogs.map((log) => (
                      <tr key={log.timesheet_id} style={{ borderBottom: '1px dashed var(--border-color)', color: 'var(--text-primary)' }}>
                        <td style={{ padding: '0.5rem 0.6rem', fontWeight: 600 }}>
                          {log.employee_name}
                          {log.employee_code ? <span style={{ color: 'var(--text-secondary)', fontWeight: 400 }}> ({log.employee_code})</span> : null}
                        </td>
                        <td style={{ padding: '0.5rem 0.6rem' }}>{log.log_date ? String(log.log_date).slice(0, 10) : '-'}</td>
                        <td style={{ padding: '0.5rem 0.6rem', textAlign: 'right', fontWeight: 600 }}>{Number(log.working_hours || 0).toFixed(2)}h</td>
                        <td style={{ padding: '0.5rem 0.6rem', color: 'var(--text-secondary)' }}>{log.comment || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. Materials Used & Costing (Visible when Materials module is active) */}
      {canShowMaterials && (
        <div
          style={{
            background: 'var(--bg-card)',
            borderRadius: '12px',
            border: '1px solid var(--border-color)',
            padding: '1.5rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.25rem', flexWrap: 'wrap', gap: '0.75rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Package size={18} color="#f59e0b" />
              <span>Materials Used & Costing (Total: {materialCostTotal.toLocaleString()})</span>
            </h3>
            <button
              type="button"
              onClick={() =>
                setUsedMaterials((prev) => [
                  ...prev,
                  { material_id: '', store_id: String(storesList[0]?.store_id || 1), material_name: '', quantity: 1, unit: 'Nos', rate: 0, amount: 0 },
                ])
              }
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.35rem',
                padding: '0.4rem 0.75rem',
                borderRadius: '8px',
                border: '1px solid var(--border-color)',
                background: 'rgba(245, 158, 11, 0.12)',
                color: '#d97706',
                fontWeight: 600,
                fontSize: '0.8rem',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} /> Add Material
            </button>
          </div>

          {usedMaterials.length === 0 ? (
            <div style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', padding: '0.75rem', borderRadius: '8px', border: '1px dashed var(--border-color)' }}>
              No materials added to this task yet. Click "Add Material" to record material usage and costing.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {usedMaterials.map((mat, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'minmax(180px, 2fr) minmax(140px, 1.2fr) 85px 80px 95px 105px auto',
                    gap: '0.65rem',
                    alignItems: 'end',
                    padding: '0.75rem',
                    borderRadius: '8px',
                    border: '1px solid var(--border-color)',
                    background: 'var(--bg-secondary, rgba(0,0,0,0.02))',
                  }}
                >
                  <div>
                    <SearchableSelect
                      label={idx === 0 ? 'Material' : undefined}
                      placeholder="Select material..."
                      value={mat.material_id}
                      addNewLabel="+ Add New Material"
                      onAddNew={() => {
                        setNewMaterialForm({ material_name: '', unit: 'NOS', standard_rate: '0' });
                        setQuickAddMaterialRowIdx(idx);
                      }}
                      onChange={async (val) => {
                        const m = materialsMaster.find((item: any) => String(item.material_id) === String(val));
                        const rate = Number(m?.billing_rate || m?.rate || 0);
                        let avail: number | undefined = undefined;
                        if (val) {
                          try {
                            const stId = mat.store_id || String(storesList[0]?.store_id || 1);
                            const availRes: any = await apiRequest(`/procurement/materials/${val}/availability?project_id=${projectId}&store_id=${stId}`);
                            if (availRes?.success && availRes.data) {
                              avail = Number(availRes.data.available_qty ?? availRes.data.store_available ?? 0);
                            }
                          } catch {}
                        }
                        setUsedMaterials((prev) =>
                          prev.map((row, i) =>
                            i === idx
                              ? {
                                  ...row,
                                  material_id: String(val),
                                  material_name: m?.material_name || '',
                                  unit: m?.unit || row.unit || 'Nos',
                                  rate,
                                  available_stock: avail,
                                  amount: Number((Number(row.quantity || 0) * rate).toFixed(2)),
                                }
                              : row
                          )
                        );
                      }}
                      options={materialsMaster.map((m: any) => ({
                        value: String(m.material_id),
                        label: m.material_name,
                        code: m.material_code,
                        subLabel: m.unit ? `Unit: ${m.unit}` : undefined,
                      }))}
                    />
                    {mat.available_stock !== undefined && (
                      <div style={{ fontSize: '0.72rem', color: mat.quantity > mat.available_stock ? '#dc2626' : '#059669', marginTop: '0.2rem', fontWeight: 600 }}>
                        Available Stock: {mat.available_stock} {mat.unit}
                      </div>
                    )}
                  </div>
                  <div>
                    <FormSelect
                      label={idx === 0 ? 'Warehouse / Store' : ''}
                      value={mat.store_id}
                      onChange={async (e) => {
                        const stId = e.target.value;
                        let avail = mat.available_stock;
                        if (mat.material_id) {
                          try {
                            const availRes: any = await apiRequest(`/procurement/materials/${mat.material_id}/availability?project_id=${projectId}&store_id=${stId}`);
                            if (availRes?.success && availRes.data) {
                              avail = Number(availRes.data.available_qty ?? availRes.data.store_available ?? 0);
                            }
                          } catch {}
                        }
                        setUsedMaterials((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, store_id: stId, available_stock: avail } : row))
                        );
                      }}
                      options={
                        storesList.length > 0
                          ? storesList.map((s: any) => ({ value: String(s.store_id), label: s.store_name }))
                          : [{ value: '1', label: 'Main Store' }]
                      }
                    />
                  </div>
                  <div>
                    <FormInput
                      label={idx === 0 ? 'Qty' : ''}
                      type="number"
                      min="0"
                      step="0.01"
                      value={mat.quantity}
                      onChange={(e) => {
                        const quantity = parseFloat(e.target.value) || 0;
                        setUsedMaterials((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, quantity, amount: Number((quantity * Number(row.rate || 0)).toFixed(2)) } : row
                          )
                        );
                      }}
                    />
                  </div>
                  <div>
                    <FormInput
                      label={idx === 0 ? 'Unit' : ''}
                      value={mat.unit}
                      onChange={(e) =>
                        setUsedMaterials((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, unit: e.target.value } : row))
                        )
                      }
                    />
                  </div>
                  <div>
                    <FormInput
                      label={idx === 0 ? 'Rate' : ''}
                      type="number"
                      min="0"
                      step="0.01"
                      value={mat.rate}
                      onChange={(e) => {
                        const rate = parseFloat(e.target.value) || 0;
                        setUsedMaterials((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, rate, amount: Number((Number(row.quantity || 0) * rate).toFixed(2)) } : row
                          )
                        );
                      }}
                    />
                  </div>
                  <div>
                    <FormInput
                      label={idx === 0 ? 'Amount' : ''}
                      type="number"
                      min="0"
                      step="0.01"
                      value={mat.amount}
                      onChange={(e) => {
                        const amount = parseFloat(e.target.value) || 0;
                        setUsedMaterials((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, amount } : row))
                        );
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setUsedMaterials((prev) => prev.filter((_, i) => i !== idx))}
                    title="Remove material"
                    style={{
                      padding: '0.55rem',
                      borderRadius: '8px',
                      border: '1px solid rgba(239, 68, 68, 0.3)',
                      background: 'rgba(239, 68, 68, 0.08)',
                      color: '#ef4444',
                      cursor: 'pointer',
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Multi-Vendor / Split Task Allocations */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', flexWrap: 'wrap', gap: '0.75rem' }}>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, color: 'var(--text-primary)', margin: 0, display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Building2 size={18} color="#8b5cf6" />
            <span>Multi-Vendor / Split Task Distribution</span>
          </h3>
          <button
            type="button"
            onClick={() =>
              setVendorAllocations((prev) => [
                ...prev,
                {
                  ownership_type: 'vendor',
                  vendor_id: '',
                  scope_name: '',
                  planned_hours: 0,
                  estimated_quantity: 0,
                  unit: 'L.S',
                  allocated_cost: 0,
                  progress_percentage: 0,
                  status: 'pending',
                },
              ])
            }
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '0.35rem',
              padding: '0.4rem 0.75rem',
              borderRadius: '8px',
              border: '1px solid var(--border-color)',
              background: 'rgba(139, 92, 246, 0.12)',
              color: '#7c3aed',
              fontWeight: 600,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <Plus size={14} /> Add Vendor / Own Split
          </button>
        </div>
        {vendorAllocations.length === 0 ? (
          <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
            Optional: Split this task across multiple vendors (e.g. 50% Vendor A, 50% Vendor B) or mix Vendor + Own work with separate hours, costing, and progress.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            {vendorAllocations.map((va, idx) => (
              <div
                key={idx}
                style={{
                  display: 'grid',
                  gridTemplateColumns: '130px minmax(170px, 1.5fr) minmax(130px, 1fr) 85px 100px 85px auto',
                  gap: '0.6rem',
                  alignItems: 'end',
                  padding: '0.75rem',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color)',
                  background: 'var(--bg-secondary, rgba(0,0,0,0.02))',
                }}
              >
                <FormSelect
                  label={idx === 0 ? 'Ownership' : ''}
                  value={va.ownership_type}
                  onChange={(e) =>
                    setVendorAllocations((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, ownership_type: e.target.value as 'vendor' | 'self', vendor_id: e.target.value === 'self' ? '' : row.vendor_id } : row
                      )
                    )
                  }
                  options={[
                    { value: 'vendor', label: 'Vendor' },
                    { value: 'self', label: 'Own Work' },
                  ]}
                />
                {va.ownership_type === 'vendor' ? (
                  <SearchableSelect
                    label={idx === 0 ? 'Vendor' : undefined}
                    placeholder="Select vendor..."
                    value={va.vendor_id}
                    onChange={(val) =>
                      setVendorAllocations((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, vendor_id: String(val) } : row))
                      )
                    }
                    options={vendorsList.map((v: any) => ({
                      value: String(v.vendor_id),
                      label: v.vendor_name,
                      code: v.vendor_code,
                    }))}
                  />
                ) : (
                  <FormInput label={idx === 0 ? 'Team' : ''} value="Internal / Own Team" disabled />
                )}
                <FormInput
                  label={idx === 0 ? 'Scope / Split' : ''}
                  value={va.scope_name}
                  placeholder="e.g. Phase 1 (50%)"
                  onChange={(e) =>
                    setVendorAllocations((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, scope_name: e.target.value } : row))
                    )
                  }
                />
                <FormInput
                  label={idx === 0 ? 'Hours' : ''}
                  type="number"
                  min="0"
                  step="0.5"
                  value={va.planned_hours}
                  onChange={(e) =>
                    setVendorAllocations((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, planned_hours: parseFloat(e.target.value) || 0 } : row))
                    )
                  }
                />
                <FormInput
                  label={idx === 0 ? 'Cost' : ''}
                  type="number"
                  min="0"
                  step="0.01"
                  value={va.allocated_cost}
                  onChange={(e) =>
                    setVendorAllocations((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, allocated_cost: parseFloat(e.target.value) || 0 } : row))
                    )
                  }
                />
                <FormInput
                  label={idx === 0 ? 'Prog %' : ''}
                  type="number"
                  min="0"
                  max="100"
                  value={va.progress_percentage}
                  onChange={(e) =>
                    setVendorAllocations((prev) =>
                      prev.map((row, i) => (i === idx ? { ...row, progress_percentage: parseFloat(e.target.value) || 0 } : row))
                    )
                  }
                />
                <button
                  type="button"
                  onClick={() => setVendorAllocations((prev) => prev.filter((_, i) => i !== idx))}
                  style={{
                    padding: '0.55rem',
                    borderRadius: '8px',
                    border: '1px solid rgba(239, 68, 68, 0.3)',
                    background: 'rgba(239, 68, 68, 0.08)',
                    color: '#ef4444',
                    cursor: 'pointer',
                  }}
                >
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Description Card */}
      <div
        style={{
          background: 'var(--bg-card)',
          borderRadius: '12px',
          border: '1px solid var(--border-color)',
          padding: '1.5rem',
        }}
      >
        <FormTextarea
          label="Description & Scope of Work"
          value={description}
          onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setDescription(e.target.value)}
          rows={4}
        />
      </div>
    </FormPageLayout>
    <Modal isOpen={quickAddLabourRowIdx !== null} onClose={() => setQuickAddLabourRowIdx(null)} title="Add New Labour / Contractor" size="sm">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newLabourForm.name.trim()) return;
          setIsSavingQuickLabour(true);
          try {
            const res = await apiRequest<any>('/labours', {
              method: 'POST',
              body: JSON.stringify({
                name: newLabourForm.name.trim(),
                labour_type: newLabourForm.labour_type,
                standard_rate: Number(newLabourForm.standard_rate || 0),
                payment_type: newLabourForm.payment_type,
              }),
            });
            if (res.success && res.data) {
              const lRes = await apiRequest<Labour[]>('/labours');
              if (lRes.success && lRes.data) setLabours(lRes.data);
              const createdId = String(res.data.labour_id || res.data.id || '');
              const rate = Number(newLabourForm.standard_rate || 0);
              if (createdId && quickAddLabourRowIdx !== null) {
                setLabourAllocations((prev) =>
                  prev.map((row, i) =>
                    i === quickAddLabourRowIdx
                      ? { ...row, labour_id: createdId, rate: row.rate > 0 ? row.rate : rate, amount: Number((Number(row.hours || 0) * (row.rate > 0 ? row.rate : rate)).toFixed(2)) }
                      : row
                  )
                );
              }
              setQuickAddLabourRowIdx(null);
            }
          } finally {
            setIsSavingQuickLabour(false);
          }
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label className="form-label">Name *</label>
            <input className="form-input" required value={newLabourForm.name} onChange={(e) => setNewLabourForm({ ...newLabourForm, name: e.target.value })} placeholder="e.g. Rajesh Kumar" />
          </div>
          <div>
            <label className="form-label">Type</label>
            <select className="form-select" value={newLabourForm.labour_type} onChange={(e) => setNewLabourForm({ ...newLabourForm, labour_type: e.target.value })}>
              <option value="direct_labour">Direct Labour</option>
              <option value="contractor">Contractor</option>
              <option value="temporary">Temporary</option>
            </select>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Payment Type</label>
              <select className="form-select" value={newLabourForm.payment_type} onChange={(e) => setNewLabourForm({ ...newLabourForm, payment_type: e.target.value })}>
                <option value="hourly">Hourly</option>
                <option value="daily">Daily</option>
              </select>
            </div>
            <div>
              <label className="form-label">Standard Rate</label>
              <input type="number" step="0.01" min="0" className="form-input" value={newLabourForm.standard_rate} onChange={(e) => setNewLabourForm({ ...newLabourForm, standard_rate: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setQuickAddLabourRowIdx(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={isSavingQuickLabour}>{isSavingQuickLabour ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </form>
    </Modal>
    <Modal isOpen={quickAddMaterialRowIdx !== null} onClose={() => setQuickAddMaterialRowIdx(null)} title="Add New Material" size="sm">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!newMaterialForm.material_name.trim()) return;
          setIsSavingQuickMaterial(true);
          try {
            const res = await apiRequest<any>('/materials', {
              method: 'POST',
              body: JSON.stringify({
                material_name: newMaterialForm.material_name.trim(),
                unit: newMaterialForm.unit.trim() || 'NOS',
                standard_rate: Number(newMaterialForm.standard_rate || 0),
              }),
            });
            if (res.success && res.data) {
              const mRes = await apiRequest<any[]>('/materials');
              if (mRes.success && Array.isArray(mRes.data)) setMaterialsMaster(mRes.data);
              const createdId = String(res.data.material_id || res.data.id || '');
              const rate = Number(newMaterialForm.standard_rate || 0);
              if (createdId && quickAddMaterialRowIdx !== null) {
                setUsedMaterials((prev) =>
                  prev.map((row, i) =>
                    i === quickAddMaterialRowIdx
                      ? { ...row, material_id: createdId, unit: newMaterialForm.unit.trim() || 'NOS', rate, amount: Number((Number(row.quantity || 0) * rate).toFixed(2)) }
                      : row
                  )
                );
              }
              setQuickAddMaterialRowIdx(null);
            }
          } finally {
            setIsSavingQuickMaterial(false);
          }
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
          <div>
            <label className="form-label">Material Name *</label>
            <input className="form-input" required value={newMaterialForm.material_name} onChange={(e) => setNewMaterialForm({ ...newMaterialForm, material_name: e.target.value })} placeholder="e.g. Portland Cement" />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
            <div>
              <label className="form-label">Unit</label>
              <input className="form-input" value={newMaterialForm.unit} onChange={(e) => setNewMaterialForm({ ...newMaterialForm, unit: e.target.value })} placeholder="e.g. BAG, KG, NOS" />
            </div>
            <div>
              <label className="form-label">Standard Rate</label>
              <input type="number" step="0.01" min="0" className="form-input" value={newMaterialForm.standard_rate} onChange={(e) => setNewMaterialForm({ ...newMaterialForm, standard_rate: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', marginTop: '0.5rem' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setQuickAddMaterialRowIdx(null)}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={isSavingQuickMaterial}>{isSavingQuickMaterial ? 'Saving...' : 'Save'}</button>
          </div>
        </div>
      </form>
    </Modal>
  </>
  );
};
