import { useWorkCategory } from '../context/WorkCategoryContext';
import { useModuleFilter } from '../context/ModuleFilterContext';
import React, { useEffect, useState, useMemo } from 'react';
import { DataTable, Column } from '../components/common/DataTable';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';
import { FormInput } from '../components/forms/FormInput';
import { FormSelect } from '../components/forms/FormSelect';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { apiRequest, parseApiErrors, apiService } from '../services/api';
import { downloadWithAuth } from '../utils/authenticatedDownload';
import { Task, Project, Employee } from '../types';
import { showSuccess, showError, showWarning } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { Plus, Edit, Trash2, RefreshCw, Eye, Calendar, Filter, RotateCcw, Package, AlertTriangle, FileText, Clock, ExternalLink, MapPin, DollarSign } from 'lucide-react';
import { ConfirmDeleteModal } from '../components/common/ConfirmDeleteModal';
import { RequirePermission } from '../components/common/RequirePermission';
import { LogHistoryModal } from '../components/common/LogHistoryModal';
import { LabourCombobox } from '../components/common/LabourCombobox';
import { EmployeeMultiSelect } from '../components/common/EmployeeMultiSelect';

const getTodayStr = () => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export const Tasks: React.FC<{ projectId?: number; quotationId?: number; onNavigate?: (page: string) => void }> = ({ projectId: propProjectId, quotationId: propQuotationId, onNavigate }) => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role_name === 'Super Admin' || user?.role_id === 4 || user?.employee_code === 'SUPERADMIN001';
  const isAdmin = user?.role_name === 'Admin' || isSuperAdmin;
  const canManage = user?.role_name === 'Admin' || isSuperAdmin || user?.role_name === 'Manager';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectWbs, setProjectWbs] = useState<any[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [labours, setLabours] = useState<any[]>([]);
  const [materialsMaster, setMaterialsMaster] = useState<any[]>([]);
  const [equipmentMaster, setEquipmentMaster] = useState<any[]>([]);
  const { isMaterialEnabled, isLabourEnabled } = useWorkCategory();
  const [isLoading, setIsLoading] = useState(true);

  // Cascading Filter State
  const [filterProjectId, setFilterProjectId] = useState<number>(propProjectId || 0);
  const [filterWbsId, setFilterWbsId] = useState<number>(0);
  const [filterDisciplines, setFilterDisciplines] = useState<any[]>([]);
  const [disciplinePlans, setDisciplinePlans] = useState<any[]>([]);
  const [vendorInvoices, setVendorInvoices] = useState<any[]>([]);
  const [projectSlabsData, setProjectSlabsData] = useState<any>(null);
  const [taskSearchQuery, setTaskSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<'discipline' | 'table'>('discipline');
  const [paySlabTarget, setPaySlabTarget] = useState<{ plan: any; slab: any; invoice: any } | null>(null);
  const [paySlabForm, setPaySlabForm] = useState({
    payment_date: new Date().toISOString().slice(0, 10),
    amount: '',
    payment_mode: 'Bank Transfer',
    reference_number: '',
    remarks: '',
  });
  const [payingSlab, setPayingSlab] = useState(false);

  // Task Create/Edit Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewDetailsOpen, setIsViewDetailsOpen] = useState(false);
  const [viewingTask, setViewingTask] = useState<Task | null>(null);
  const [isLoadingTaskDetails, setIsLoadingTaskDetails] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);

  // Delete Modal State
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingTask, setDeletingTask] = useState<{ id: number; name: string } | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Task Form State
  const [projectId, setProjectId] = useState<number>(0);
  const [wbsId, setWbsId] = useState<number>(0);
  const [taskCode, setTaskCode] = useState('');
  const [assignedEmployeeIds, setAssignedEmployeeIds] = useState<string[]>([]);
  const [allocations, setAllocations] = useState<any[]>([]);
  const [taskName, setTaskName] = useState('');
  const [description, setDescription] = useState('');
  const [workerCount, setWorkerCount] = useState<number | string>(1);
  const [workingHours, setWorkingHours] = useState<number | string>(0);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [targetTime, setTargetTime] = useState('');
  const [priority, setPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [progressPercentage, setProgressPercentage] = useState<number>(0);
  const [taskBudgetAmount, setTaskBudgetAmount] = useState<number | ''>('');
  const { moduleFilter } = useModuleFilter();
  const isDisciplineMode = moduleFilter === 'discipline';
  const [taskAddress, setTaskAddress] = useState('');
  const [latitude, setLatitude] = useState('');
  const [longitude, setLongitude] = useState('');
  const [dependencies, setDependencies] = useState<{predecessor_task_id: number, dependency_type: string, lag_days?: number}[]>([]);
  const [usedMaterials, setUsedMaterials] = useState<any[]>([]);
  const [editingMaterialIndex, setEditingMaterialIndex] = useState<number | null>(null);
  const [materialForm, setMaterialForm] = useState({
    material_id: '',
    material_name: '',
    quantity: '',
    unit: 'Nos',
    rate: '',
    used_date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const resetMaterialForm = () => {
    setMaterialForm({
      material_id: '',
      material_name: '',
      quantity: '',
      unit: 'Nos',
      rate: '',
      used_date: startDate || new Date().toISOString().split('T')[0],
      notes: '',
    });
    setEditingMaterialIndex(null);
  };

  // Combined Materials & Equipment Master Options
  const combinedMaterialOptions = useMemo(() => {
    const list: Array<{
      key: string;
      id?: number;
      name: string;
      type: 'material' | 'equipment';
      code: string;
      unit: string;
      rate: number;
      available_stock?: number | string;
      status?: string;
      label: string;
    }> = [];

    if (Array.isArray(materialsMaster)) {
      materialsMaster.forEach((m: any) => {
        const rate = Number(m.billing_rate ?? m.rate ?? m.purchase_rate ?? 0);
        list.push({
          key: `mat-${m.material_id}`,
          id: m.material_id,
          name: m.material_name,
          type: 'material',
          code: m.material_code || '',
          unit: m.unit || 'Nos',
          rate: rate,
          available_stock: m.available_stock ?? 0,
          label: `[Material] ${m.material_name} (${m.material_code || 'MAT'}) | Stock: ${m.available_stock ?? 0} ${m.unit || 'Nos'} | Rate: ₹${rate}`,
        });
      });
    }

    if (Array.isArray(equipmentMaster)) {
      equipmentMaster.forEach((eq: any) => {
        const rate = Number(eq.rental_rate || eq.internal_hourly_rate || 0);
        const unit = eq.rental_rate_unit || 'Hours';
        list.push({
          key: `eq-${eq.id}`,
          id: eq.id,
          name: eq.equipment_name,
          type: 'equipment',
          code: eq.equipment_code || '',
          unit: unit,
          rate: rate,
          status: eq.status || 'available',
          label: `[Equipment] ${eq.equipment_name} (${eq.equipment_code || 'EQP'}) | Status: ${eq.status || 'Available'} | Rate: ₹${rate}/${unit}`,
        });
      });
    }

    return list;
  }, [materialsMaster, equipmentMaster]);

  const handleMaterialSelect = (val: string) => {
    const trimmed = val.trim().toLowerCase();
    const matched = combinedMaterialOptions.find(
      (opt: any) => opt.name.toLowerCase() === trimmed ||
               opt.label.toLowerCase() === trimmed ||
               (opt.code && opt.code.toLowerCase() === trimmed) ||
               (opt.id && String(opt.id) === val.trim())
    );

    if (matched) {
      setMaterialForm(prev => ({
        ...prev,
        material_name: matched.name,
        material_id: matched.type === 'material' && matched.id ? String(matched.id) : '',
        unit: matched.unit || prev.unit || 'Nos',
        rate: String(matched.rate || prev.rate || ''),
        notes: matched.type === 'equipment' ? (prev.notes ? prev.notes : `Equipment: ${matched.name} (${matched.code})`) : prev.notes,
      }));
    } else {
      setMaterialForm(prev => ({
        ...prev,
        material_name: val,
        material_id: '',
      }));
    }
  };

  const selectedMasterOption = combinedMaterialOptions.find(
    (opt: any) => (materialForm.material_id && opt.type === 'material' && String(opt.id) === String(materialForm.material_id)) ||
             (materialForm.material_name && opt.name.toLowerCase() === materialForm.material_name.trim().toLowerCase())
  );

  // Auto-calculate Worker Count based on allocated labour workers count
  useEffect(() => {
    if (isModalOpen) {
      setWorkerCount(allocations.length > 0 ? allocations.length : 1);
    }
  }, [allocations, isModalOpen]);

  // Status State
  const [status, setStatus] = useState<'pending' | 'in-progress' | 'completed' | 'delayed' | 'on-hold' | 'cancelled'>('pending');
  const [statusUpdatingId, setStatusUpdatingId] = useState<number>(0);

  // Log History Modal State
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyTaskId, setHistoryTaskId] = useState<number | null>(null);

  // Log Timesheet Modal State
  const [isTimesheetModalOpen, setIsTimesheetModalOpen] = useState(false);
  const [timesheetTask, setTimesheetTask] = useState<Task | null>(null);
  const [timesheetEmployeeIds, setTimesheetEmployeeIds] = useState<string[]>([]);
  const [timesheetForm, setTimesheetForm] = useState({
    employee_id: user?.employee_id || (user as any)?.id || '',
    log_date: new Date().toISOString().split('T')[0],
    working_hours: '',
    cost: '',
    comment: '',
  });
  const [isLoggingTimesheet, setIsLoggingTimesheet] = useState(false);

  // Labour Creation Modal State
  const [isCreateLabourModalOpen, setIsCreateLabourModalOpen] = useState(false);
  const [createLabourForm, setCreateLabourForm] = useState({
    name: '',
    contact_number: '',
    aadhar_id: '',
    labour_type: 'direct_labour' as 'direct_labour' | 'contractor'
  });

  // Labour Allocation Form State
  const [allocationForm, setAllocationForm] = useState<{
    work_log_id?: number;
    work_date: string;
    labour_id: string;
    amount: string;
    payment_status: string;
    work_description: string;
  }>({
    work_date: '',
    labour_id: '',
    amount: '',
    payment_status: 'paid',
    work_description: ''
  });
  const [editingAllocIndex, setEditingAllocIndex] = useState<number | null>(null);

  const resetAllocationForm = () => {
    setAllocationForm({
      work_log_id: undefined,
      work_date: startDate || new Date().toISOString().split('T')[0],
      labour_id: '',
      amount: '',
      payment_status: 'paid',
      work_description: ''
    });
    setEditingAllocIndex(null);
  };

  // Errors
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Selected project & currency
  const selectedProject = projects.find(p => Number(p.project_id) === Number(projectId));
  const currencySymbol = (selectedProject as any)?.currency_symbol || (selectedProject as any)?.currency_code || (tasks[0] as any)?.currency_symbol || (tasks[0] as any)?.currency_code || 'AED';

  // WBS dependency validation checks
  const selectedWbs = projectWbs.find(w => Number(w.id) === Number(wbsId) || Number(w.wbs_id) === Number(wbsId));
  const wbsTotalHours = Number(selectedWbs?.total_hours || selectedWbs?.planned_hours || 0);
  const wbsBudgetAmount = Number(selectedWbs?.budget_amount || selectedWbs?.planned_cost || 0);
  const wbsPlannedQty = Number(selectedWbs?.planned_quantity || 0);

  const parsedWorkingHours = Number(workingHours) || 0;
  const isHoursExceeded = wbsTotalHours > 0 && parsedWorkingHours > wbsTotalHours;

  // Global work category dynamic costing
  const totalLabourCost = isLabourEnabled ? allocations.reduce((sum, a) => sum + Number(a.amount || 0), 0) : 0;
  const totalMaterialCost = isMaterialEnabled ? usedMaterials.reduce((sum, m) => sum + Number(m.amount || 0), 0) : 0;
  const totalTaskCost = totalLabourCost + totalMaterialCost;
  const isCostExceeded = wbsBudgetAmount > 0 && totalTaskCost > wbsBudgetAmount;

  const totalMaterialQty = isMaterialEnabled ? usedMaterials.reduce((sum, m) => sum + Number(m.quantity || 0), 0) : 0;
  const isQtyExceeded = isMaterialEnabled && wbsPlannedQty > 0 && totalMaterialQty > wbsPlannedQty;

  const fetchData = async () => {
    setIsLoading(true);
    const promises: Promise<any>[] = [
      apiRequest<Task[]>('/tasks'),
      apiRequest<Project[]>('/projects'),
      apiRequest<Employee[]>('/employees'),
      apiRequest<any[]>('/labours'),
      apiRequest<any[]>('/materials/master'),
      apiRequest<any[]>('/equipment'),
    ];

    const [tRes, pRes, eRes, lRes, matRes, eqRes] = await Promise.all(promises);

    if (tRes.success && tRes.data) setTasks(tRes.data);
    if (pRes?.success && pRes.data) setProjects(pRes.data);
    if (eRes?.success && eRes.data) {
      setEmployees(
        eRes.data.filter(
          (e: Employee) =>
            e.status === 'active' &&
            !['super admin', 'superadmin', 'admin'].includes(String(e.role_name || '').trim().toLowerCase())
        )
      );
    }
    if (lRes?.success && lRes.data) setLabours(lRes.data);
    if (matRes?.success && matRes.data) setMaterialsMaster(matRes.data);
    if (eqRes?.success && eqRes.data) setEquipmentMaster(eqRes.data);

    setIsLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Sync propProjectId if provided from tab or routing
  useEffect(() => {
    if (propProjectId !== undefined) {
      setFilterProjectId(propProjectId);
      if (propProjectId) {
        setProjectId(propProjectId);
      }
    }
  }, [propProjectId]);

  const loadProjectSlabsAndPlans = async (projId: number) => {
    if (!projId) {
      setDisciplinePlans([]);
      setProjectSlabsData(null);
      return;
    }
    try {
      const [plansRes, slabsRes, viRes] = await Promise.all([
        apiRequest<any[]>(`/project-first/projects/${projId}/plans`).catch(() => ({ success: false, data: [] })),
        apiRequest<any>(`/projects/${projId}/slabs/status`).catch(() => ({ success: false, data: null })),
        apiRequest<any[]>(`/project-first/vendor-invoices?project_id=${projId}`).catch(() => ({ success: false, data: [] })),
      ]);
      setDisciplinePlans(plansRes?.success && Array.isArray(plansRes.data) ? plansRes.data : []);
      setProjectSlabsData(slabsRes?.success ? slabsRes.data : null);
      setVendorInvoices(viRes?.success && Array.isArray(viRes.data) ? viRes.data : []);
    } catch {
      setDisciplinePlans([]);
      setProjectSlabsData(null);
    }
  };

  // Cascading Disciplines & Slabs fetch for top filter
  useEffect(() => {
    const activeProjId = filterProjectId || propProjectId || 0;
    if (activeProjId) {
      apiService.get<any[]>(`/projects/${activeProjId}/wbs`).then((res) => {
        if (res.success && res.data) {
          setFilterDisciplines(res.data);
        } else {
          setFilterDisciplines([]);
        }
      });
      loadProjectSlabsAndPlans(activeProjId);
    } else {
      setFilterDisciplines([]);
      setFilterWbsId(0);
      setDisciplinePlans([]);
      setProjectSlabsData(null);
    }
  }, [filterProjectId, propProjectId]);

  const handleSlabMilestoneAction = async (slabId: number, action: 'achieve' | 'approve') => {
    const res = await apiRequest(`/project-first/vendor-slabs/${slabId}/${action}`, { method: 'POST' });
    if (res.success) {
      showSuccess(action === 'achieve' ? 'Milestone marked achieved' : 'Slab approved for payment');
      const activeProjId = filterProjectId || propProjectId || 0;
      if (activeProjId) loadProjectSlabsAndPlans(activeProjId);
    } else {
      showError(res.message || 'Failed to update slab');
    }
  };

  const handleCreateSlabInvoice = async (pl: any, slab: any) => {
    const activeProjId = filterProjectId || propProjectId || pl.project_id || 0;
    const res = await apiRequest('/project-first/vendor-invoices', {
      method: 'POST',
      body: JSON.stringify({
        project_id: activeProjId,
        vendor_id: pl.vendor_id,
        vendor_quotation_id: pl.vendor_quotation_id,
        vendor_slab_id: slab.id,
        discipline_plan_id: pl.id,
        wbs_id: pl.project_wbs_id,
        invoice_number: `VI-${activeProjId}-${slab.id}-${Date.now().toString().slice(-4)}`,
        invoice_date: new Date().toISOString().split('T')[0],
        subtotal_amount: Number(slab.calculated_amount || 0),
        tax_percentage: 0,
      }),
    });
    if (res.success) {
      showSuccess(`Vendor invoice generated for ${slab.slab_name}`);
      if (activeProjId) loadProjectSlabsAndPlans(activeProjId);
    } else {
      showError(res.message || 'Failed to generate vendor invoice');
    }
  };

  const handleSubmitTaskProgress = async (row: any) => {
    const res = await apiRequest(`/tasks/${row.task_id}/submit-progress`, {
      method: 'POST',
      body: JSON.stringify({
        progress_percentage: Number(row.progress_percentage || 0),
        actual_hours: Number(row.actual_hours || 0),
        remarks: `Submitted ${Number(row.progress_percentage || 0)}% progress for approval`,
      }),
    });
    if (res.success) {
      showSuccess('Task progress submitted for manager approval');
      fetchData();
    } else {
      showError(res.message || 'Failed to submit progress');
    }
  };

  const handleApproveTaskProgress = async (row: any, action: 'approve' | 'reject') => {
    const res = await apiRequest(`/tasks/${row.task_id}/approve-progress`, {
      method: 'POST',
      body: JSON.stringify({
        action,
        rejection_reason: action === 'reject' ? 'Progress rejected by manager' : undefined,
      }),
    });
    if (res.success) {
      showSuccess(action === 'approve' ? 'Task progress approved' : 'Task progress rejected');
      fetchData();
    } else {
      showError(res.message || `Failed to ${action} progress`);
    }
  };

  const openPayVendorModal = (pl: any, slab: any) => {
    const matchedInv = vendorInvoices.find((vi: any) => Number(vi.vendor_slab_id) === Number(slab.id));
    const rem = Math.max(Number(slab.calculated_amount || 0) - Number(slab.paid_amount || 0), 0);
    setPaySlabTarget({ plan: pl, slab, invoice: matchedInv || null });
    setPaySlabForm({
      payment_date: new Date().toISOString().slice(0, 10),
      amount: String(rem > 0 ? rem : Number(slab.calculated_amount || 0)),
      payment_mode: 'Bank Transfer',
      reference_number: '',
      remarks: `Task progress payment for ${slab.slab_name}`,
    });
  };

  const handleRecordVendorSlabPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paySlabTarget) return;
    const { plan, slab, invoice } = paySlabTarget;
    if (!invoice?.id) {
      return showError('Please generate the vendor invoice first before recording payment');
    }
    const activeProjId = filterProjectId || propProjectId || plan.project_id || 0;
    setPayingSlab(true);
    try {
      const res = await apiRequest<any>('/project-first/vendor-payments', {
        method: 'POST',
        body: JSON.stringify({
          project_id: activeProjId,
          vendor_id: plan.vendor_id,
          vendor_invoice_id: invoice.id,
          payment_date: paySlabForm.payment_date,
          amount: Number(paySlabForm.amount),
          payment_mode: paySlabForm.payment_mode,
          reference_number: paySlabForm.reference_number || undefined,
          remarks: paySlabForm.remarks || undefined,
        }),
      });
      if (res.success) {
        showSuccess('Vendor payment recorded & receipt generated');
        const payId = res.data?.id || res.data?.payment_id;
        if (payId) {
          downloadWithAuth(`/project-first/vendor-payments/${payId}/pdf`, {
            filename: `Vendor-Receipt-${payId}.pdf`,
          });
        }
        setPaySlabTarget(null);
        if (activeProjId) loadProjectSlabsAndPlans(activeProjId);
      } else {
        showError(res.message || 'Failed to record vendor payment');
      }
    } finally {
      setPayingSlab(false);
    }
  };

  // Form WBS fetch (all WBS types)
  useEffect(() => {
    if (projectId) {
      apiRequest<any[]>(`/projects/${projectId}/wbs`).then((res) => {
        if (res.success && res.data) {
          setProjectWbs(res.data);
          if (!wbsId && res.data.length > 0) {
            setWbsId(res.data[0].id);
          }
        } else {
          setProjectWbs([]);
        }
      });
    } else {
      setProjectWbs([]);
    }
  }, [projectId]);

  const openCreateModal = () => {
    const targetProjId = propProjectId || filterProjectId || projects[0]?.project_id || 0;
    if (onNavigate && targetProjId > 0) {
      onNavigate(`project/workspace/${targetProjId}/tasks/new`);
      return;
    }
    setEditingTask(null);
    setProjectId(propProjectId || projects[0]?.project_id || 0);
    setWbsId(0);
    setTaskCode(`TSK-${String(Date.now()).slice(-4)}`);
    setAssignedEmployeeIds(user?.employee_id ? [String(user.employee_id)] : []);
    setAllocations([]);
    setUsedMaterials([]);
    resetMaterialForm();
    setTaskBudgetAmount('');
    setTaskName('');
    setDescription('');
    setWorkerCount(1);
    setWorkingHours(8);
    const today = getTodayStr();
    setStartDate(today);
    setStartTime('09:00');
    setTargetDate(today);
    setTargetTime('18:00');
    setPriority('medium');
    setProgressPercentage(0);
    setTaskAddress('');
    setLatitude('');
    setLongitude('');
    setDependencies([]);
    setStatus('pending');
    setFormErrors({});
    setIsModalOpen(true);
  };

  const openEditModal = async (t: Task) => {
    if (onNavigate && t.project_id) {
      onNavigate(`project/workspace/${t.project_id}/tasks/${t.task_id}/edit`);
      return;
    }
    setEditingTask(t);
    setProjectId(t.project_id);
    setWbsId(t.wbs_id || 0);
    setFormErrors({});
    
    // Support multiple employees (initial fast populate from row)
    if ((t as any).assigned_employees && Array.isArray((t as any).assigned_employees) && (t as any).assigned_employees.length > 0) {
      setAssignedEmployeeIds((t as any).assigned_employees.map((e: any) => String(e.employee_id)));
    } else if (t.assigned_employee_id) {
      setAssignedEmployeeIds([String(t.assigned_employee_id)]);
    } else {
      setAssignedEmployeeIds([]);
    }
    
    // Initial populate from row
    const initialUsedMaterials = (t as any).used_materials || (t as any).materials || [];
    setUsedMaterials(Array.isArray(initialUsedMaterials) ? initialUsedMaterials : []);

    if (Array.isArray(t.allocations) && t.allocations.length > 0) {
      setAllocations(t.allocations.map((a: any) => ({
        work_log_id: a.work_log_id,
        labour_id: String(a.labour_id || ''),
        work_date: a.work_date ? a.work_date.split('T')[0] : '',
        amount: String(a.amount ?? ''),
        work_description: a.work_description || '',
        payment_status: a.payment_status?.toLowerCase() || 'pending',
      })));
    } else {
      setAllocations([]);
    }

    setTaskCode(t.task_code || '');
    setTaskName(t.task_name);

    // Parse and extract clean human-readable description if stored as JSON
    let cleanDesc = t.description || '';
    if (cleanDesc.trim().startsWith('{') || cleanDesc.trim().startsWith('[')) {
      try {
        const parsed = JSON.parse(cleanDesc.trim());
        if (typeof parsed === 'object' && parsed !== null) {
          cleanDesc = parsed.note || parsed.description || parsed.work_description || '';
          if (!cleanDesc) {
            cleanDesc = Object.entries(parsed)
              .filter(([_, v]) => typeof v === 'string' || typeof v === 'number')
              .map(([k, v]) => `${k.replace(/_/g, ' ')}: ${v}`)
              .join(', ');
          }
        }
      } catch (_e) {}
    }
    setDescription(cleanDesc);

    setWorkerCount(t.required_worker_count);
    setWorkingHours(Number(t.estimated_hours));
    setTaskBudgetAmount((t as any).budget_amount !== undefined && (t as any).budget_amount !== null ? Number((t as any).budget_amount) : '');
    setStartDate(t.start_date ? t.start_date.split('T')[0] : '');
    setStartTime(t.start_time || '');
    setTargetDate(t.target_date ? t.target_date.split('T')[0] : '');
    setTargetTime(t.target_time || '');
    setPriority((t as any).priority || 'medium');

    // Automatic progress calculation from actual vs estimated hours if available
    const est = Number(t.estimated_hours || 0);
    const act = Number(t.actual_hours || 0);
    const autoP = est > 0 ? Math.min(100, Math.round((act / est) * 100)) : 0;
    setProgressPercentage(t.progress_percentage !== undefined && t.progress_percentage !== null && t.progress_percentage > 0 ? t.progress_percentage : autoP);

    setTaskAddress((t as any).task_address || '');
    setLatitude((t as any).latitude || '');
    setLongitude((t as any).longitude || '');
    setStatus(t.status as any);

    resetMaterialForm();
    resetAllocationForm();
    setIsModalOpen(true);

    // Concurrently fetch complete saved data from server to ensure 100% data fidelity (no race conditions)
    try {
      const [taskRes, allocRes, depRes] = await Promise.all([
        apiRequest<any>(`/tasks/${t.task_id}`),
        apiService.get<any[]>(`/tasks/${t.task_id}/allocations`),
        apiService.get<any[]>(`/tasks/${t.task_id}/dependencies`),
      ]);

      if (taskRes.success && taskRes.data) {
        const fresh = taskRes.data;
        if (fresh.assigned_employees && Array.isArray(fresh.assigned_employees) && fresh.assigned_employees.length > 0) {
          setAssignedEmployeeIds(fresh.assigned_employees.map((e: any) => String(e.employee_id)));
        } else if (fresh.assigned_employee_id) {
          setAssignedEmployeeIds([String(fresh.assigned_employee_id)]);
        }

        const freshMats = fresh.used_materials || fresh.materials;
        if (Array.isArray(freshMats)) {
          setUsedMaterials(freshMats);
        }
      }

      if (allocRes.success && Array.isArray(allocRes.data)) {
        setAllocations(
          allocRes.data.map((a: any) => ({
            work_log_id: a.work_log_id,
            labour_id: String(a.labour_id || ''),
            work_date: a.work_date ? a.work_date.split('T')[0] : '',
            amount: String(a.amount ?? ''),
            work_description: a.work_description || '',
            payment_status: a.payment_status?.toLowerCase() || 'pending',
          }))
        );
      }

      if (depRes.success && Array.isArray(depRes.data)) {
        setDependencies(depRes.data.map((d: any) => ({
          predecessor_task_id: d.predecessor_task_id,
          dependency_type: d.dependency_type || 'FS',
          lag_days: d.lag_days || 0
        })));
      }
    } catch (err) {
      console.error('Error fetching full task edit details:', err);
    }
  };

  const openStatusModal = (t: Task) => {
    setEditingTask(t);
    setStatusUpdatingId(t.task_id);
    setStatus(t.status as any);
    setIsStatusModalOpen(true);
  };

  const openViewLogs = (t: Task) => {
    setHistoryTaskId(t.task_id);
    setIsHistoryModalOpen(true);
  };

  const renderFormattedDescription = (desc?: string) => {
    if (!desc || !desc.trim()) {
      return <span style={{ color: 'var(--text-muted)' }}>No detailed scope of work provided for this task.</span>;
    }
    const trimmed = desc.trim();
    if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
      try {
        const parsed = JSON.parse(trimmed);
        if (typeof parsed === 'string') return <span style={{ whiteSpace: 'pre-wrap' }}>{parsed}</span>;
        if (typeof parsed === 'object' && parsed !== null) {
          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {parsed.note && (
                <div style={{ fontWeight: 600, color: 'var(--text-primary)', fontSize: '0.9rem' }}>
                  {parsed.note}
                </div>
              )}
              {parsed.description && (
                <div style={{ color: 'var(--text-primary)' }}>
                  {parsed.description}
                </div>
              )}
              {parsed.work_description && (
                <div style={{ color: 'var(--text-primary)' }}>
                  {parsed.work_description}
                </div>
              )}
              {Object.entries(parsed)
                .filter(([k]) => !['note', 'description', 'work_description'].includes(k))
                .map(([key, val]: [string, any]) => {
                  if (Array.isArray(val)) {
                    if (val.length === 0) return null;
                    return (
                      <div key={key} style={{ background: 'var(--bg-card)', padding: '0.5rem 0.75rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                        <div style={{ fontWeight: 700, fontSize: '0.75rem', textTransform: 'uppercase', color: '#6366f1', marginBottom: '0.35rem' }}>
                          {key.replace(/_/g, ' ')} ({val.length})
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
                          {val.map((item: any, i: number) => {
                            const label = typeof item === 'object' && item !== null
                              ? (item.name || item.material_name || item.labour_name || item.contractor_name || item.role || item.title || JSON.stringify(item))
                              : String(item);
                            const qty = typeof item === 'object' && item !== null && (item.quantity || item.hours)
                              ? ` (${item.quantity || item.hours} ${item.unit || 'hrs'})`
                              : '';
                            return (
                              <span key={i} style={{ background: 'rgba(99,102,241,0.12)', color: 'var(--text-primary)', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.8rem', fontWeight: 500 }}>
                                {label}{qty}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  }
                  if (typeof val === 'object' && val !== null) {
                    return (
                      <div key={key} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                        <strong style={{ textTransform: 'capitalize', color: 'var(--text-muted)' }}>{key.replace(/_/g, ' ')}: </strong>
                        <span>{JSON.stringify(val)}</span>
                      </div>
                    );
                  }
                  return (
                    <div key={key} style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                      <strong style={{ textTransform: 'capitalize', color: 'var(--text-muted)' }}>{key.replace(/_/g, ' ')}: </strong>
                      <span style={{ color: 'var(--text-primary)' }}>{String(val)}</span>
                    </div>
                  );
                })}
            </div>
          );
        }
      } catch (_e) {}
    }
    return <span style={{ whiteSpace: 'pre-wrap' }}>{desc}</span>;
  };

  const openViewDetails = async (t: Task) => {
    setViewingTask(t);
    setIsViewDetailsOpen(true);
    setIsLoadingTaskDetails(true);
    try {
      const res = await apiRequest<Task>(`/tasks/${t.task_id}`);
      if (res.success && res.data) {
        setViewingTask(res.data);
      }
    } catch (err) {
      console.error('Failed to load full task details:', err);
    } finally {
      setIsLoadingTaskDetails(false);
    }
  };

  const openLogTimesheetModal = (t: Task) => {
    setTimesheetTask(t);
    const isUserAdmin = ['super admin', 'superadmin', 'admin'].includes(String(user?.role_name || '').trim().toLowerCase());
    const validEmpIdSet = new Set(employees.map((e) => String(e.employee_id)));
    const rawAssigned = (t as any).assigned_employee_ids && Array.isArray((t as any).assigned_employee_ids)
      ? (t as any).assigned_employee_ids.map(String)
      : ((t as any).assigned_to ? [String((t as any).assigned_to)] : (!isUserAdmin && user?.employee_id ? [String(user.employee_id)] : []));
    const assigned = rawAssigned.filter((id: string) => validEmpIdSet.has(id));
    setTimesheetEmployeeIds(assigned.length > 0 ? assigned : (employees[0] ? [String(employees[0].employee_id)] : []));
    setTimesheetForm({
      employee_id: assigned[0] || '',
      log_date: new Date().toISOString().split('T')[0],
      working_hours: '',
      cost: '',
      comment: '',
    });
    setIsTimesheetModalOpen(true);
  };

  const handleSaveTimesheet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!timesheetTask) return;
    if (timesheetEmployeeIds.length === 0) {
      showError('Please select at least one employee');
      return;
    }
    const hrs = Number(timesheetForm.working_hours);
    if (!hrs || hrs <= 0) {
      showError('Please enter valid work hours greater than 0');
      return;
    }
    if (hrs > 24) {
      showError('Working hours cannot exceed 24 hours per log');
      return;
    }

    const today = getTodayStr();
    if (timesheetForm.log_date && timesheetForm.log_date < today) {
      showError('Log date cannot be a past date');
      return;
    }

    setIsLoggingTimesheet(true);
    try {
      const res = await apiService.post('/timesheets', {
        project_id: timesheetTask.project_id,
        wbs_id: timesheetTask.wbs_id || null,
        task_id: timesheetTask.task_id,
        employee_ids: timesheetEmployeeIds.map(Number),
        log_date: timesheetForm.log_date,
        working_hours: hrs,
        comment: timesheetForm.comment || null,
      });

      if (res.success) {
        showSuccess(`Timesheet logged successfully (${hrs}h applied once across ${timesheetEmployeeIds.length} employee(s))`);
        setIsTimesheetModalOpen(false);
        setTimesheetTask(null);
        fetchData();
      } else {
        showError((res as any).message || 'Failed to log timesheets for selected employees');
      }
    } catch (err: any) {
      showError(err.message || 'Failed to log timesheet');
    } finally {
      setIsLoggingTimesheet(false);
    }
  };

  const handleInitiateCreateLabour = (name: string, type: 'direct_labour' | 'contractor') => {
    setCreateLabourForm({ name, labour_type: type, contact_number: '', aadhar_id: '' });
    setIsCreateLabourModalOpen(true);
  };

  const handleCreateLabourSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createLabourForm.name.trim() || !createLabourForm.contact_number.trim()) {
      showError('Name and Contact Number are required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await apiService.post<any>('/labours', {
        ...createLabourForm,
        status: 'active'
      });
      if (res.success && res.data) {
        showSuccess('Labour created successfully.');
        const newLabour = {
          labour_id: res.data.labour_id,
          name: res.data.name,
          labour_type: res.data.labour_type,
          sub_worker_count: 0
        };
        setLabours([...labours, newLabour]);
        setAllocationForm({ ...allocationForm, labour_id: String(newLabour.labour_id) });
        setIsCreateLabourModalOpen(false);
      } else {
        showError(res.message || 'Failed to create labour.');
      }
    } catch (err: any) {
      showError(err.message || 'An error occurred.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleAddMaterial = () => {
    if (!materialForm.material_name.trim()) {
      showError('Please select or enter a material name.');
      return;
    }
    const qty = Number(materialForm.quantity || 0);
    if (qty <= 0) {
      showError('Please enter a valid material quantity greater than 0.');
      return;
    }

    // Material stock availability validation (for physical materials with inventory)
    if (selectedMasterOption && selectedMasterOption.type === 'material') {
      const availStock = Number(selectedMasterOption.available_stock || 0);
      if (availStock <= 0) {
        showError(`Material "${selectedMasterOption.name}" is currently out of stock (Available: 0 ${selectedMasterOption.unit || 'Nos'}). Cannot add to task.`);
        return;
      }
      if (qty > availStock) {
        showError(`Requested quantity (${qty}) exceeds available stock (${availStock} ${selectedMasterOption.unit || 'Nos'}).`);
        return;
      }
    }

    // Material used date validation against task start & target dates
    if (startDate && materialForm.used_date && materialForm.used_date < startDate) {
      showError(`Material used date (${materialForm.used_date}) cannot be earlier than task start date (${startDate}).`);
      return;
    }
    if (targetDate && materialForm.used_date && materialForm.used_date > targetDate) {
      showError(`Material used date (${materialForm.used_date}) cannot be later than task end date (${targetDate}).`);
      return;
    }

    const rt = Number(materialForm.rate || 0);
    const amt = qty * rt;
    const materialEntry = {
      material_id: materialForm.material_id ? Number(materialForm.material_id) : undefined,
      material_name: materialForm.material_name.trim(),
      used_date: materialForm.used_date,
      quantity: qty,
      unit: materialForm.unit || 'Nos',
      rate: rt,
      amount: amt,
      notes: materialForm.notes || '',
    };

    if (editingMaterialIndex !== null) {
      const next = [...usedMaterials];
      next[editingMaterialIndex] = materialEntry;
      setUsedMaterials(next);
      showSuccess('Material updated successfully.');
    } else {
      setUsedMaterials([...usedMaterials, materialEntry]);
      showSuccess('Material added.');
    }

    resetMaterialForm();
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrors({});

    // Manual frontend date/time validation
    const today = getTodayStr();
    if (!editingTask && startDate && startDate < today) {
      setFormErrors({ start_date: 'Start date cannot be a past date.' });
      return;
    }
    if (!editingTask && targetDate && targetDate < today) {
      setFormErrors({ target_date: 'End date cannot be a past date.' });
      return;
    }
    if (startDate && targetDate) {
      if (targetDate < startDate) {
        setFormErrors({ target_date: 'End date cannot be earlier than start date.' });
        return;
      }
      const startDateTime = new Date(`${startDate}T${startTime || '00:00:00'}`);
      const endDateTime = new Date(`${targetDate}T${targetTime || '23:59:59'}`);
      if (endDateTime < startDateTime) {
        setFormErrors({ target_date: 'End date/time cannot be earlier than start date/time.' });
        return;
      }
    }

    if (!projectId || !wbsId) {
      setFormErrors({ project_id: !projectId ? 'Required' : '', wbs_id: !wbsId ? 'Required' : '' });
      return;
    }

    const sanitizedEmployeeIds = assignedEmployeeIds
      .map(id => parseInt(id, 10))
      .filter(id => !isNaN(id) && id > 0);

    if (isLabourEnabled && sanitizedEmployeeIds.length === 0 && allocations.length === 0) {
      setFormErrors({ assigned_employee_ids: 'Please select an employee or add a labour allocation.' });
      return;
    }

    setIsSubmitting(true);
    const parsedWorkerCount = typeof workerCount === 'string' ? parseInt(workerCount, 10) || 1 : workerCount;
    const finalWorkerCount = Math.max(parsedWorkerCount, sanitizedEmployeeIds.length, 1);

    const payload: any = {
      project_id: projectId,
      wbs_id: wbsId,
      task_code: taskCode,
      task_name: taskName,
      description,
      budget_amount: taskBudgetAmount !== '' ? Number(taskBudgetAmount) : 0,
      required_worker_count: finalWorkerCount,
      estimated_hours: typeof workingHours === 'string' ? parseFloat(workingHours) || 0 : workingHours,
      start_date: startDate || undefined,
      start_time: startTime || undefined,
      target_date: targetDate || undefined,
      target_time: targetTime || undefined,
      status,
      priority,
      progress_percentage: progressPercentage,
      assigned_employee_ids: sanitizedEmployeeIds,
      allocations: allocations.map(a => ({
        ...a,
        labour_id: typeof a.labour_id === 'string' ? parseInt(a.labour_id, 10) || 0 : a.labour_id,
        amount: typeof a.amount === 'string' ? parseFloat(a.amount) || 0 : a.amount
      })),
      task_address: taskAddress,
      latitude: latitude ? parseFloat(latitude) : undefined,
      longitude: longitude ? parseFloat(longitude) : undefined,
      used_materials: usedMaterials
    };

    if (editingTask) {
      const res = await apiRequest(`/tasks/${editingTask.task_id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      if (res.success) {
        showSuccess('Task updated successfully.');
        setIsModalOpen(false);
        fetchData();
      } else {
        if (res.errors) setFormErrors(parseApiErrors(res.errors));
        showError(res.message || 'Failed to update task.');
      }
    } else {
      const res = await apiRequest('/tasks', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res.success) {
        showSuccess('Task created successfully.');
        setIsModalOpen(false);
        fetchData();
      } else {
        if (res.errors) setFormErrors(parseApiErrors(res.errors));
        showError(res.message || 'Failed to create task.');
      }
    }
    setIsSubmitting(false);
  };

  const handleDelete = (id: number, name: string) => {
    setDeletingTask({ id, name });
    setIsDeleteModalOpen(true);
  };

  const confirmDelete = async () => {
    if (!deletingTask) return;
    setIsDeleting(true);
    const res = await apiRequest(`/tasks/${deletingTask.id}`, { method: 'DELETE' });
    setIsDeleting(false);
    if (res.success) {
      showSuccess('Task deleted successfully.');
      setIsDeleteModalOpen(false);
      fetchData();
    } else {
      showError(res.message || 'Failed to delete task.');
    }
  };

  const handleStatusSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!statusUpdatingId) return;

    setIsSubmitting(true);
    const res = await apiRequest(`/tasks/${statusUpdatingId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });

    if (res.success) {
      showSuccess('Task status updated successfully.');
      setIsStatusModalOpen(false);
      fetchData();
    } else {
      showError(res.message || 'Failed to update task status.');
    }
    setIsSubmitting(false);
  };

  const formatDateTime = (dateStr?: string, timeStr?: string) => {
    if (!dateStr) return '-';
    const d = new Date(dateStr).toLocaleDateString();
    if (timeStr) return `${d} ${timeStr}`;
    return d;
  };

  // Filter tasks based on selected Project, Quotation & Discipline
  const filteredTasks = tasks.filter((t) => {
    if (filterProjectId && t.project_id !== filterProjectId) return false;
    if (propQuotationId && Number((t as any).quotation_id) !== Number(propQuotationId)) return false;
    if (filterWbsId && t.wbs_id !== filterWbsId) return false;
    if (taskSearchQuery.trim()) {
      const q = taskSearchQuery.trim().toLowerCase();
      const hay = `${t.task_name || ''} ${t.task_code || ''} ${t.project_name || ''} ${t.wbs_name || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Group filtered tasks Discipline-wise and attach matching Quotation Payment Slabs
  const disciplineGroups = useMemo(() => {
    const groupsMap = new Map<string, {
      key: string;
      wbsId: number;
      disciplineName: string;
      projectName: string;
      tasks: Task[];
      plans: any[];
    }>();

    const getDisciplineKey = (t: any) => {
      const wId = Number(t.wbs_id || 0);
      const wName = (t.wbs_name || t.discipline_name || '').trim();
      return wId > 0 ? `wbs-${wId}` : (wName ? `name-${wName.toLowerCase()}` : 'unassigned');
    };

    for (const t of filteredTasks) {
      const key = getDisciplineKey(t);
      if (!groupsMap.has(key)) {
        groupsMap.set(key, {
          key,
          wbsId: Number((t as any).wbs_id || 0),
          disciplineName: (t as any).wbs_name || (t as any).discipline_name || 'General / Unassigned Discipline',
          projectName: (t as any).project_name || '',
          tasks: [],
          plans: [],
        });
      }
      groupsMap.get(key)!.tasks.push(t);
    }

    // Also include disciplines that have vendor plans/slabs even if 0 tasks match (when not scoped to a single quotation)
    if (!taskSearchQuery.trim() && !propQuotationId) {
      for (const pl of disciplinePlans) {
        if (filterWbsId && Number(pl.project_wbs_id) !== Number(filterWbsId)) continue;
        const wId = Number(pl.project_wbs_id || 0);
        const key = wId > 0 ? `wbs-${wId}` : `name-${String(pl.discipline_name || '').toLowerCase()}`;
        if (!groupsMap.has(key)) {
          groupsMap.set(key, {
            key,
            wbsId: wId,
            disciplineName: pl.discipline_name || 'Discipline',
            projectName: '',
            tasks: [],
            plans: [],
          });
        }
      }
    }

    // Attach vendor plans & slabs to each discipline group
    for (const grp of groupsMap.values()) {
      grp.plans = disciplinePlans.filter((pl) =>
        (grp.wbsId > 0 && Number(pl.project_wbs_id) === grp.wbsId) ||
        (pl.discipline_name && pl.discipline_name.toLowerCase() === grp.disciplineName.toLowerCase())
      );
    }

    return Array.from(groupsMap.values());
  }, [filteredTasks, disciplinePlans, filterWbsId, taskSearchQuery]);

  const columns: Column<Task>[] = isDisciplineMode ? [
    { header: 'Project', accessor: (r) => r.project_name || '-', sortKey: 'project_name' },
    { header: 'Discipline', accessor: (r) => r.wbs_name || '-', sortKey: 'wbs_name' },
    { header: 'Task / Scope Name', accessor: 'task_name', sortKey: 'task_name' },
    {
      header: 'Working Hours',
      accessor: (r: Task) => {
        const est = Number(r.estimated_hours || 0);
        const act = Number(r.actual_hours || 0);
        const rem = Math.max(est - act, 0);
        const alloc = r.allocation_status || (act > est ? 'Hours Exceeded' : act >= est * 0.85 ? 'Near Limit' : 'Within Allocation');
        const badgeBg = alloc === 'Hours Exceeded' ? 'rgba(239, 68, 68, 0.12)' : alloc === 'Near Limit' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)';
        const badgeColor = alloc === 'Hours Exceeded' ? '#ef4444' : alloc === 'Near Limit' ? '#f59e0b' : '#10b981';

        return (
          <div>
            <div style={{ fontWeight: 600 }}>Plan: {est}h <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>(Rem: {rem}h)</span></div>
            <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>Actual: {act}h</div>
            <div style={{ marginTop: '0.2rem' }}>
              <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: '4px', background: badgeBg, color: badgeColor, fontWeight: 700 }}>
                {alloc}
              </span>
            </div>
          </div>
        );
      },
      csvAccessor: (r: Task) => `Plan: ${r.estimated_hours || 0}h, Actual: ${r.actual_hours || 0}h`,
      sortKey: 'estimated_hours',
    },
    {
      header: 'Costing & Budget',
      accessor: (r: any) => {
        const planCost = Number(r.budget_amount || (Number(r.planned_labour_cost || 0) + Number(r.planned_material_cost || 0) + Number(r.planned_other_cost || 0)) || r.cost || 0);
        const actCost = Number(r.actual_cost || 0);
        const isCostExceeded = planCost > 0 && actCost > planCost;
        const isNearCost = planCost > 0 && !isCostExceeded && actCost >= planCost * 0.85;
        const costBadgeBg = isCostExceeded ? 'rgba(239, 68, 68, 0.12)' : isNearCost ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)';
        const costBadgeColor = isCostExceeded ? '#ef4444' : isNearCost ? '#f59e0b' : '#10b981';
        const costBadgeText = isCostExceeded ? 'Budget Exceeded' : isNearCost ? 'Near Budget' : (actCost > 0 ? 'Within Budget' : 'Allocated');

        return (
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              Plan: {currencySymbol} {planCost > 0 ? planCost.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '0.00'}
            </div>
            <div style={{ fontSize: '0.75rem', color: isCostExceeded ? '#ef4444' : '#10b981', fontWeight: 600 }}>
              Actual: {currencySymbol} {actCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            {planCost > 0 && (
              <div style={{ marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: '4px', background: costBadgeBg, color: costBadgeColor, fontWeight: 700 }}>
                  {costBadgeText}
                </span>
              </div>
            )}
          </div>
        );
      },
      csvAccessor: (r: any) => `Plan: ${r.budget_amount || 0}, Actual: ${r.actual_cost || 0}`,
      sortKey: (r: any) => Number(r.budget_amount || r.cost || 0),
    },
    {
      header: 'Start Date & Time',
      accessor: (r) => formatDateTime(r.start_date, r.start_time),
      csvAccessor: (r) => formatDateTime(r.start_date, r.start_time),
      sortKey: (r) => `${r.start_date || ''} ${r.start_time || ''}`,
    },
    {
      header: 'End Date & Time',
      accessor: (r) => formatDateTime(r.target_date, r.target_time),
      csvAccessor: (r) => formatDateTime(r.target_date, r.target_time),
      sortKey: (r) => `${r.target_date || ''} ${r.target_time || ''}`,
    },
    {
      header: 'Progress',
      accessor: (r: any) => {
        const pct = Number(r.progress_percentage || (r.status === 'completed' ? 100 : 0));
        return (
          <div style={{ minWidth: '85px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 600, marginBottom: '0.15rem' }}>
              <span>{pct}%</span>
            </div>
            <div style={{ width: '100%', height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#10b981' : '#6366f1' }} />
            </div>
          </div>
        );
      },
      sortKey: (r: any) => Number(r.progress_percentage || 0),
    },
    {
      header: 'Status',
      accessor: (r) => (
        <Badge
          variant={
            r.status === 'completed'
              ? 'success'
              : r.status === 'in-progress'
              ? 'info'
              : r.status === 'delayed'
              ? 'danger'
              : r.status === 'cancelled'
              ? 'danger'
              : 'warning'
          }
        >
          {r.status}
        </Badge>
      ),
      csvAccessor: (r) => r.status.charAt(0).toUpperCase() + r.status.slice(1),
      sortKey: 'status',
    },
  ] : [
    { header: 'Project', accessor: (r) => r.project_name || '-', sortKey: 'project_name' },
    { header: 'Discipline', accessor: (r) => r.wbs_name || '-', sortKey: 'wbs_name' },
    { header: 'Task Name', accessor: 'task_name', sortKey: 'task_name' },
    ...((isAdmin || canManage)
      ? [
          {
            header: 'Employee Name',
            accessor: (r: Task) => (
              <span style={{ fontWeight: 500 }}>
                {r.assigned_employees && r.assigned_employees.length > 0 ? (
                  r.assigned_employees.map((e) => e.name).join(', ')
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>Unassigned</span>
                )}
              </span>
            ),
            csvAccessor: (r: Task) => r.assigned_employees?.map((e) => e.name).join(', ') || 'Unassigned',
            sortKey: (r: Task) => r.assigned_employees?.map((e) => e.name).join(', ') || '',
          },
        ]
      : []),
    ...((isAdmin || canManage)
      ? [
          {
            header: 'Assigned Labours',
            accessor: (r: Task) => (
              <span style={{ fontWeight: 500 }}>
                {r.assigned_labours && r.assigned_labours.length > 0 ? (
                  r.assigned_labours.map((l) => l.name).join(', ')
                ) : (
                  <span style={{ color: 'var(--text-muted)' }}>-</span>
                )}
              </span>
            ),
            csvAccessor: (r: Task) => r.assigned_labours?.map((l) => l.name).join(', ') || '-',
            sortKey: (r: Task) => r.assigned_labours?.map((l) => l.name).join(', ') || '',
          },
        ]
      : []),
    { header: 'Worker Count', accessor: 'required_worker_count', sortKey: 'required_worker_count' },
    {
      header: 'Working Hours',
      accessor: (r: Task) => {
        const est = Number(r.estimated_hours || 0);
        const act = Number(r.actual_hours || 0);
        const rem = Math.max(est - act, 0);
        const alloc = r.allocation_status || (act > est ? 'Hours Exceeded' : act >= est * 0.85 ? 'Near Limit' : 'Within Allocation');
        const badgeBg = alloc === 'Hours Exceeded' ? 'rgba(239, 68, 68, 0.12)' : alloc === 'Near Limit' ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)';
        const badgeColor = alloc === 'Hours Exceeded' ? '#ef4444' : alloc === 'Near Limit' ? '#f59e0b' : '#10b981';

        return (
          <div>
            <div style={{ fontWeight: 600 }}>Plan: {est}h <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>(Rem: {rem}h)</span></div>
            <div style={{ fontSize: '0.75rem', color: '#10b981', fontWeight: 600 }}>Actual: {act}h</div>
            <div style={{ marginTop: '0.2rem' }}>
              <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: '4px', background: badgeBg, color: badgeColor, fontWeight: 700 }}>
                {alloc}
              </span>
            </div>
          </div>
        );
      },
      csvAccessor: (r: Task) => `${r.estimated_hours}h (Actual: ${r.actual_hours || 0}h, Rem: ${Math.max((r.estimated_hours || 0) - (r.actual_hours || 0), 0)}h)`,
      sortKey: 'estimated_hours',
    },
    {
      header: 'Costing & Budget',
      accessor: (r: any) => {
        const planCost = Number(r.budget_amount || (Number(r.planned_labour_cost || 0) + Number(r.planned_material_cost || 0) + Number(r.planned_other_cost || 0)) || 0);
        const actCost = Number(r.actual_cost || 0);
        const isCostExceeded = planCost > 0 && actCost > planCost;
        const isNearCost = planCost > 0 && !isCostExceeded && actCost >= planCost * 0.85;
        const costBadgeBg = isCostExceeded ? 'rgba(239, 68, 68, 0.12)' : isNearCost ? 'rgba(245, 158, 11, 0.12)' : 'rgba(16, 185, 129, 0.12)';
        const costBadgeColor = isCostExceeded ? '#ef4444' : isNearCost ? '#f59e0b' : '#10b981';
        const costBadgeText = isCostExceeded ? 'Budget Exceeded' : isNearCost ? 'Near Budget' : (actCost > 0 ? 'Within Budget' : 'Allocated');

        return (
          <div>
            <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
              Plan: {currencySymbol} {planCost > 0 ? planCost.toLocaleString('en-IN', { minimumFractionDigits: 2 }) : '0.00'}
            </div>
            <div style={{ fontSize: '0.75rem', color: isCostExceeded ? '#ef4444' : '#10b981', fontWeight: 600 }}>
              Actual: {currencySymbol} {actCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </div>
            {planCost > 0 && (
              <div style={{ marginTop: '0.2rem' }}>
                <span style={{ fontSize: '0.7rem', padding: '0.15rem 0.4rem', borderRadius: '4px', background: costBadgeBg, color: costBadgeColor, fontWeight: 700 }}>
                  {costBadgeText}
                </span>
              </div>
            )}
          </div>
        );
      },
      csvAccessor: (r: any) => `Plan: ${r.budget_amount || 0}, Actual: ${r.actual_cost || 0}`,
      sortKey: (r: any) => Number(r.budget_amount || 0),
    },
    {
      header: 'Start Date & Time',
      accessor: (r) => formatDateTime(r.start_date, r.start_time),
      csvAccessor: (r) => formatDateTime(r.start_date, r.start_time),
      sortKey: (r) => `${r.start_date || ''} ${r.start_time || ''}`,
    },
    {
      header: 'End Date & Time',
      accessor: (r) => formatDateTime(r.target_date, r.target_time),
      csvAccessor: (r) => formatDateTime(r.target_date, r.target_time),
      sortKey: (r) => `${r.target_date || ''} ${r.target_time || ''}`,
    },
    {
      header: 'Status',
      accessor: (r) => (
        <Badge
          variant={
            r.status === 'completed'
              ? 'success'
              : r.status === 'in-progress'
              ? 'info'
              : r.status === 'delayed'
              ? 'danger'
              : r.status === 'cancelled'
              ? 'danger'
              : 'warning'
          }
        >
          {r.status}
        </Badge>
      ),
      csvAccessor: (r) => r.status.charAt(0).toUpperCase() + r.status.slice(1),
      sortKey: 'status',
    },
  ];

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">{!(isAdmin || canManage) ? 'My Tasks' : 'Task Management'}</h1>
          <p className="page-subtitle">
            {!(isAdmin || canManage)
              ? 'View your assigned tasks and working schedules'
              : 'Manage tasks, assign responsible employees, and track complete timesheet log history'}
          </p>
        </div>
        {(isAdmin || canManage) && (
          <div className="page-actions">
            <button
              className="btn btn-primary"
              onClick={openCreateModal}
            >
              <Plus size={18} /> Create Task
            </button>
          </div>
        )}
      </div>

      {/* Quotation-Level Cost (Paid & Unpaid) + Overall Task Progress Summary */}
      {propQuotationId && (() => {
        const totalPlanCost = filteredTasks.reduce((s, t: any) => s + Number(t.budget_amount || 0), 0);
        const overallPct = filteredTasks.length > 0
          ? Math.round(filteredTasks.reduce((s, t: any) => s + Number(t.progress_percentage || (t.status === 'completed' ? 100 : 0)), 0) / filteredTasks.length)
          : 0;
        const qGroups = (projectSlabsData?.quotation_groups || []).filter((qg: any) => Number(qg.quotation_id) === Number(propQuotationId));
        const qTotal = qGroups.reduce((s: number, qg: any) => s + Number(qg.total_amount || 0), 0) || totalPlanCost;
        const qPaid = qGroups.reduce((s: number, qg: any) => s + (qg.slabs || []).reduce((ss: number, sl: any) => ss + Number(sl.paid_amount || sl.vendor_paid_amount || 0), 0), 0);
        const qUnpaid = Math.max(qTotal - qPaid, 0);
        return (
          <div className="glass-card" style={{ marginBottom: '1rem', padding: '0.85rem 1.25rem', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '0.75rem' }}>
            <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Overall Task Progress</div><div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#4f46e5' }}>{overallPct}% ({filteredTasks.length} Tasks)</div></div>
            <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Quotation / Cost Total</div><div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{currencySymbol} {qTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div>
            <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Paid</div><div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#10b981' }}>{currencySymbol} {qPaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div>
            <div><div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Unpaid / Remaining</div><div style={{ fontWeight: 800, fontSize: '1.05rem', color: '#ef4444' }}>{currencySymbol} {qUnpaid.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div></div>
          </div>
        );
      })()}

      {/* Cascading Filter Bar */}
      <div className="glass-card" style={{ marginBottom: '1.25rem', padding: '1rem 1.25rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600, color: 'var(--text-main)' }}>
            <Filter size={16} style={{ color: '#6366f1' }} /> Filter Tasks:
          </div>

          {!propProjectId && (
            <div style={{ minWidth: '200px' }}>
              <select
                className="form-input"
                value={filterProjectId}
                onChange={(e) => {
                  setFilterProjectId(parseInt(e.target.value, 10) || 0);
                  setFilterWbsId(0);
                }}
                style={{ padding: '0.45rem 0.75rem', fontSize: '0.875rem' }}
              >
                <option value={0}>All Projects</option>
                {projects.map((p) => (
                  <option key={p.project_id} value={p.project_id}>
                    {p.project_name}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div style={{ minWidth: '200px' }}>
            <select
              className="form-input"
              value={filterWbsId}
              onChange={(e) => setFilterWbsId(parseInt(e.target.value, 10) || 0)}
              disabled={!filterProjectId}
              style={{ padding: '0.45rem 0.75rem', fontSize: '0.875rem' }}
            >
              <option value={0}>{filterProjectId ? 'All Disciplines' : 'Select Project First'}</option>
              {filterDisciplines.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.wbs_name}
                </option>
              ))}
            </select>
          </div>

          {(filterProjectId !== 0 || filterWbsId !== 0 || taskSearchQuery) && (
            <Button
              variant="secondary"
              onClick={() => {
                setFilterProjectId(propProjectId || 0);
                setFilterWbsId(0);
                setTaskSearchQuery('');
              }}
              style={{ padding: '0.45rem 0.75rem', fontSize: '0.8rem' }}
            >
              <RotateCcw size={14} /> Reset Filters
            </Button>
          )}

          <div style={{ minWidth: '220px', flex: '1 1 220px', maxWidth: '320px' }}>
            <input
              type="text"
              className="form-input"
              placeholder="Search tasks, code, discipline..."
              value={taskSearchQuery}
              onChange={(e) => setTaskSearchQuery(e.target.value)}
              style={{ padding: '0.45rem 0.75rem', fontSize: '0.85rem' }}
            />
          </div>

          <div style={{ display: 'flex', gap: '0.35rem', marginLeft: 'auto', alignItems: 'center' }}>
            <span style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginRight: '0.5rem' }}>
              Showing <strong>{filteredTasks.length}</strong> of {tasks.length} tasks
            </span>
            <button
              type="button"
              className={viewMode === 'discipline' ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
              onClick={() => setViewMode('discipline')}
            >
              Discipline-Wise
            </button>
            <button
              type="button"
              className={viewMode === 'table' ? 'btn btn-primary' : 'btn btn-secondary'}
              style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem' }}
              onClick={() => setViewMode('table')}
            >
              Flat Table
            </button>
          </div>
        </div>
      </div>

      {viewMode === 'discipline' ? (
        isLoading ? (
          <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center' }}><LoadingSpinner /></div>
        ) : disciplineGroups.length === 0 ? (
          <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            No tasks found. Add tasks from Quotation &rarr; Planning or click <strong>Create Task</strong>.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
            {disciplineGroups.map((grp) => {
              const totalPlannedHrs = grp.tasks.reduce((s, t) => s + Number(t.estimated_hours || 0), 0);
              const totalActualHrs = grp.tasks.reduce((s, t) => s + Number(t.actual_hours || 0), 0);
              const totalBudget = grp.tasks.reduce((s, t) => s + Number((t as any).budget_amount || 0), 0);
              const avgProgress = grp.tasks.length > 0
                ? Math.round(grp.tasks.reduce((s, t) => s + Number((t as any).progress_percentage || (t.status === 'completed' ? 100 : 0)), 0) / grp.tasks.length)
                : 0;
              const quotationGroups = (projectSlabsData?.quotation_groups || []).filter((qg: any) =>
                !propQuotationId || Number(qg.quotation_id) === Number(propQuotationId)
              );

              return (
                <div key={grp.key} className="glass-card" style={{ padding: '1.1rem 1.25rem', borderLeft: '4px solid #6366f1' }}>
                  {/* Discipline Header */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--border-color)' }}>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-main)' }}>
                          {grp.disciplineName}
                        </h3>
                        <Badge variant="info">{grp.tasks.length} {grp.tasks.length === 1 ? 'Task' : 'Tasks'}</Badge>
                        {grp.projectName && !propProjectId && (
                          <span style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>• {grp.projectName}</span>
                        )}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap', fontSize: '0.82rem' }}>
                      <div><span style={{ color: 'var(--text-muted)' }}>Hours:</span> <strong>{totalActualHrs}h / {totalPlannedHrs}h</strong></div>
                      <div><span style={{ color: 'var(--text-muted)' }}>Budget:</span> <strong>{currencySymbol} {totalBudget.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</strong></div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: '130px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>Progress:</span>
                        <div style={{ flex: 1, height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden', minWidth: '55px' }}>
                          <div style={{ width: `${avgProgress}%`, height: '100%', background: avgProgress >= 100 ? '#10b981' : '#6366f1' }} />
                        </div>
                        <strong>{avgProgress}%</strong>
                      </div>
                    </div>
                  </div>

                  {/* Tasks Table under Discipline */}
                  {grp.tasks.length > 0 ? (
                    <div style={{ overflowX: 'auto', marginTop: '0.75rem' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
                        <thead>
                          <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)', fontSize: '0.76rem', textTransform: 'uppercase' }}>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Task</th>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Hours (Plan / Act)</th>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Budget / Cost</th>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Schedule</th>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Progress</th>
                            <th style={{ padding: '0.55rem 0.6rem' }}>Status</th>
                            <th style={{ padding: '0.55rem 0.6rem', textAlign: 'right' }}>Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {grp.tasks.map((row: any) => {
                            const est = Number(row.estimated_hours || 0);
                            const act = Number(row.actual_hours || 0);
                            const planCost = Number(row.budget_amount || (Number(row.planned_labour_cost || 0) + Number(row.planned_material_cost || 0) + Number(row.planned_other_cost || 0)) || 0);
                            const pct = Number(row.progress_percentage || (row.status === 'completed' ? 100 : 0));
                            return (
                              <tr key={row.task_id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                <td style={{ padding: '0.6rem' }}>
                                  <div style={{ fontWeight: 600 }}>{row.task_name}</div>
                                  {row.task_code && <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>#{row.task_code}</div>}
                                </td>
                                <td style={{ padding: '0.6rem' }}>
                                  <div>Plan: <strong>{est}h</strong></div>
                                  <div style={{ fontSize: '0.75rem', color: '#10b981' }}>Actual: {act}h</div>
                                </td>
                                <td style={{ padding: '0.6rem' }}>
                                  <div style={{ fontWeight: 600 }}>{currencySymbol} {planCost.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                                  {Number(row.actual_cost || 0) > 0 && (
                                    <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Act: {currencySymbol} {Number(row.actual_cost).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</div>
                                  )}
                                </td>
                                <td style={{ padding: '0.6rem', fontSize: '0.78rem' }}>
                                  <div>{formatDateTime(row.start_date, row.start_time)}</div>
                                  <div style={{ color: 'var(--text-muted)' }}>to {formatDateTime(row.target_date, row.target_time)}</div>
                                </td>
                                <td style={{ padding: '0.6rem', minWidth: '95px' }}>
                                  <div style={{ fontSize: '0.74rem', fontWeight: 600, marginBottom: '0.15rem' }}>{pct}%</div>
                                  <div style={{ width: '100%', height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
                                    <div style={{ width: `${pct}%`, height: '100%', background: pct >= 100 ? '#10b981' : '#6366f1' }} />
                                  </div>
                                </td>
                                <td style={{ padding: '0.6rem' }}>
                                  <Badge variant={row.status === 'completed' ? 'success' : row.status === 'in-progress' ? 'info' : row.status === 'delayed' || row.status === 'cancelled' ? 'danger' : 'warning'}>
                                    {row.status}
                                  </Badge>
                                </td>
                                <td style={{ padding: '0.6rem', textAlign: 'right' }}>
                                  <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
                                    <Button variant="secondary" onClick={() => openViewLogs(row)} style={{ padding: '0.3rem 0.5rem', color: '#6366f1' }} title="View Log History">
                                      <Eye size={13} /> Logs
                                    </Button>
                                    {row.status === 'completed' && (
                                      <Button variant="secondary" onClick={() => openViewDetails(row)} style={{ padding: '0.3rem 0.5rem', color: '#0284c7' }}>
                                        <FileText size={13} /> Details
                                      </Button>
                                    )}
                                    {row.status !== 'completed' && row.status !== 'cancelled' && (
                                      <Button variant="secondary" onClick={() => openLogTimesheetModal(row)} style={{ padding: '0.3rem 0.5rem', color: '#10b981' }}>
                                        <Calendar size={13} /> Time
                                      </Button>
                                    )}
                                    {(isAdmin || canManage) && row.status !== 'completed' && row.status !== 'cancelled' && (
                                      <Button variant="secondary" onClick={() => openEditModal(row)} style={{ padding: '0.3rem 0.5rem' }}>
                                        <Edit size={13} /> Edit
                                      </Button>
                                    )}
                                    {row.status !== 'completed' && row.status !== 'cancelled' && (
                                      <Button variant="secondary" onClick={() => openStatusModal(row)} style={{ padding: '0.3rem 0.5rem' }}>
                                        <RefreshCw size={13} /> Status
                                      </Button>
                                    )}
                                    {(isAdmin || canManage) && row.status !== 'completed' && row.status !== 'cancelled' && (
                                      <Button variant="secondary" onClick={() => handleDelete(row.task_id, row.task_name)} style={{ padding: '0.3rem 0.5rem', color: '#ef4444' }}>
                                        <Trash2 size={13} />
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div style={{ padding: '0.75rem 0', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
                      No tasks added under this discipline yet.
                    </div>
                  )}

                  {/* Quotation Slabs-Wise Pay Payment under Discipline (only shown in project-wide Task Management, not inside Quotation-Wise Execution) */}
                  {!propQuotationId && (grp.plans.length > 0 || quotationGroups.length > 0) && (
                    <div style={{ marginTop: '1rem', padding: '0.85rem 1rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', fontWeight: 700, fontSize: '0.86rem', color: 'var(--text-main)' }}>
                          <DollarSign size={15} style={{ color: '#10b981' }} />
                          Quotation Slabs-Wise Pay Payment ({grp.disciplineName})
                        </div>
                      </div>

                      {grp.plans.length > 0 ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                          {grp.plans.map((pl: any) => (
                            <div key={pl.id} style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.65rem 0.85rem' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.5rem', fontSize: '0.82rem' }}>
                                <div>
                                  <strong>{pl.plan_name}</strong>
                                  {pl.vendor_name && <span style={{ marginLeft: '0.5rem', color: 'var(--text-secondary)' }}>Vendor: <strong>{pl.vendor_name}</strong></span>}
                                  {pl.quotation_number && <span style={{ marginLeft: '0.5rem', color: '#6366f1', fontWeight: 600 }}>({pl.quotation_number})</span>}
                                </div>
                                <div style={{ fontWeight: 600 }}>
                                  Planned Value: {currencySymbol} {Number(pl.planned_cost || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                                </div>
                              </div>
                              {Array.isArray(pl.slabs) && pl.slabs.length > 0 ? (
                                <div style={{ overflowX: 'auto' }}>
                                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                                    <thead>
                                      <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                                        <th style={{ padding: '0.35rem 0.45rem' }}>Slab</th>
                                        <th style={{ padding: '0.35rem 0.45rem' }}>Milestone</th>
                                        <th style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>% / Fixed</th>
                                        <th style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>Slab Amount</th>
                                        <th style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>Paid</th>
                                        <th style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>Remaining</th>
                                        <th style={{ padding: '0.35rem 0.45rem' }}>Status</th>
                                        <th style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>Pay Action</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {pl.slabs.map((s: any) => {
                                        const calcAmt = Number(s.calculated_amount || 0);
                                        const paidAmt = Number(s.paid_amount || 0);
                                        const remAmt = Math.max(calcAmt - paidAmt, 0);
                                        return (
                                          <tr key={s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                            <td style={{ padding: '0.35rem 0.45rem', fontWeight: 600 }}>{s.slab_name}</td>
                                            <td style={{ padding: '0.35rem 0.45rem' }}>{s.milestone_name || '-'}</td>
                                            <td style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>{s.slab_type === 'percentage' ? `${s.percentage}%` : 'Fixed'}</td>
                                            <td style={{ padding: '0.35rem 0.45rem', textAlign: 'right', fontWeight: 600 }}>{currencySymbol} {calcAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            <td style={{ padding: '0.35rem 0.45rem', textAlign: 'right', color: '#10b981', fontWeight: 600 }}>{currencySymbol} {paidAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            <td style={{ padding: '0.35rem 0.45rem', textAlign: 'right', color: remAmt > 0 ? '#f59e0b' : 'var(--text-muted)' }}>{currencySymbol} {remAmt.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                            <td style={{ padding: '0.35rem 0.45rem' }}>
                                              <Badge variant={s.status === 'paid' ? 'success' : s.status === 'invoiced' ? 'info' : 'warning'}>{s.status || 'pending'}</Badge>
                                            </td>
                                            <td style={{ padding: '0.35rem 0.45rem', textAlign: 'right' }}>
                                              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.3rem' }}>
                                                {!s.is_milestone_achieved && (
                                                  <Button variant="secondary" style={{ padding: '0.2rem 0.45rem', fontSize: '0.73rem' }} onClick={() => handleSlabMilestoneAction(s.id, 'achieve')}>
                                                    Achieve
                                                  </Button>
                                                )}
                                                {s.is_milestone_achieved && !s.approved_for_payment && (
                                                  <Button variant="primary" style={{ padding: '0.2rem 0.45rem', fontSize: '0.73rem' }} onClick={() => handleSlabMilestoneAction(s.id, 'approve')}>
                                                    Approve Pay
                                                  </Button>
                                                )}
                                                {s.is_milestone_achieved && s.approved_for_payment && s.status !== 'invoiced' && s.status !== 'paid' && (
                                                  <Button variant="primary" style={{ padding: '0.2rem 0.45rem', fontSize: '0.73rem' }} onClick={() => handleCreateSlabInvoice(pl, s)}>
                                                    Create Invoice
                                                  </Button>
                                                )}
                                                {s.status === 'invoiced' && (
                                                  <Button variant="primary" style={{ padding: '0.2rem 0.45rem', fontSize: '0.73rem', background: '#059669', borderColor: '#059669' }} onClick={() => openPayVendorModal(pl, s)}>
                                                    Pay &amp; Receipt
                                                  </Button>
                                                )}
                                                {s.status === 'paid' && <span style={{ fontSize: '0.74rem', color: '#10b981', fontWeight: 700 }}>Paid</span>}
                                              </div>
                                            </td>
                                          </tr>
                                        );
                                      })}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No payment slabs configured for this plan.</div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                          {quotationGroups.map((qg: any) => (
                            <div key={qg.quotation_id} style={{ background: 'var(--bg-primary)', border: '1px solid var(--border-color)', borderRadius: '6px', padding: '0.6rem 0.8rem' }}>
                              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginBottom: '0.4rem' }}>
                                Quotation {qg.quotation_code} {qg.is_extra ? '(Extra)' : ''} — Total: {currencySymbol} {Number(qg.total_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                              </div>
                              <div style={{ overflowX: 'auto' }}>
                                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.78rem' }}>
                                  <thead>
                                    <tr style={{ borderBottom: '1px solid var(--border-color)', textAlign: 'left', color: 'var(--text-secondary)' }}>
                                      <th style={{ padding: '0.3rem 0.4rem' }}>Slab</th>
                                      <th style={{ padding: '0.3rem 0.4rem', textAlign: 'right' }}>%</th>
                                      <th style={{ padding: '0.3rem 0.4rem', textAlign: 'right' }}>Amount</th>
                                      <th style={{ padding: '0.3rem 0.4rem', textAlign: 'right' }}>Paid</th>
                                      <th style={{ padding: '0.3rem 0.4rem' }}>Status</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(qg.slabs || []).map((s: any) => (
                                      <tr key={s.slab_id || s.id} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                        <td style={{ padding: '0.3rem 0.4rem', fontWeight: 600 }}>{s.slab_name || s.milestone_name}</td>
                                        <td style={{ padding: '0.3rem 0.4rem', textAlign: 'right' }}>{Number(s.percentage || 0)}%</td>
                                        <td style={{ padding: '0.3rem 0.4rem', textAlign: 'right' }}>{currencySymbol} {Number(s.amount || s.slab_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                        <td style={{ padding: '0.3rem 0.4rem', textAlign: 'right', color: '#10b981' }}>{currencySymbol} {Number(s.paid_amount || s.vendor_paid_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
                                        <td style={{ padding: '0.3rem 0.4rem' }}>
                                          <Badge variant={s.status === 'paid' ? 'success' : s.is_invoiced ? 'info' : 'warning'}>{s.status || (s.is_invoiced ? 'invoiced' : 'pending')}</Badge>
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
      <div className="glass-card">
        <DataTable
          columns={columns}
          data={filteredTasks}
          searchPlaceholder="Search tasks by name, project, or discipline..."
          exportFilename="tasks"
          isLoading={isLoading}
          actions={(row) => (
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
              {/* View Logs Button (Eye Icon) */}
              <Button
                variant="secondary"
                onClick={() => openViewLogs(row)}
                style={{ padding: '0.35rem 0.6rem', color: '#6366f1', borderColor: 'rgba(99, 102, 241, 0.3)' }}
                title="View Log History"
              >
                <Eye size={14} /> Logs
              </Button>

              {/* View Details Button for Completed Tasks */}
              {row.status === 'completed' && (
                <Button
                  variant="secondary"
                  onClick={() => openViewDetails(row)}
                  style={{
                    padding: '0.35rem 0.6rem',
                    color: '#0284c7',
                    borderColor: 'rgba(2, 132, 199, 0.35)',
                    background: 'rgba(2, 132, 199, 0.08)',
                    fontWeight: 600,
                  }}
                  title="View Completed Task Details"
                >
                  <FileText size={14} /> View details
                </Button>
              )}

              {/* Log Timesheet Button (Calendar Icon) */}
              {row.status !== 'completed' && row.status !== 'cancelled' && (
                <Button
                  variant="secondary"
                  onClick={() => openLogTimesheetModal(row)}
                  style={{ padding: '0.35rem 0.6rem', color: '#10b981', borderColor: 'rgba(16, 185, 129, 0.3)' }}
                  title="Log Timesheet"
                >
                  <Calendar size={14} /> Log Time
                </Button>
              )}

              {(isAdmin || canManage) && row.status !== 'completed' && row.status !== 'cancelled' && (
                <Button variant="secondary" onClick={() => openEditModal(row)} style={{ padding: '0.35rem 0.6rem' }}>
                  <Edit size={14} /> Edit
                </Button>
              )}

              {row.status !== 'completed' && row.status !== 'cancelled' && (
                <Button variant="secondary" onClick={() => openStatusModal(row)} style={{ padding: '0.35rem 0.6rem' }}>
                  <RefreshCw size={14} /> Status
                </Button>
              )}

              {(isAdmin || canManage) && row.status !== 'completed' && row.status !== 'cancelled' && (
                <Button
                  variant="secondary"
                  onClick={() => handleDelete(row.task_id, row.task_name)}
                  style={{ padding: '0.35rem 0.6rem', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)' }}
                >
                  <Trash2 size={14} /> Delete
                </Button>
              )}
            </div>
          )}
        />
      </div>
      )}

      {/* View Task Details Modal */}
      <Modal
        isOpen={!!paySlabTarget}
        onClose={() => setPaySlabTarget(null)}
        title={`Pay Vendor & Generate Receipt — ${paySlabTarget?.slab?.slab_name || ''}`}
      >
        <form onSubmit={handleRecordVendorSlabPayment} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
          <div style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Vendor: <strong>{paySlabTarget?.plan?.vendor_name || 'Vendor'}</strong> • Invoice: <strong>{paySlabTarget?.invoice?.invoice_number || '-'}</strong>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Date *</label>
              <input type="date" required className="form-input" value={paySlabForm.payment_date} onChange={(e) => setPaySlabForm({ ...paySlabForm, payment_date: e.target.value })} />
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount ({currencySymbol}) *</label>
              <input type="number" step="0.01" min="0.01" required className="form-input" value={paySlabForm.amount} onChange={(e) => setPaySlabForm({ ...paySlabForm, amount: e.target.value })} />
            </div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.65rem' }}>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Mode *</label>
              <select className="form-input" value={paySlabForm.payment_mode} onChange={(e) => setPaySlabForm({ ...paySlabForm, payment_mode: e.target.value })}>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
                <option value="Cash">Cash</option>
                <option value="Online">Online</option>
              </select>
            </div>
            <div>
              <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Reference / Cheque No.</label>
              <input type="text" className="form-input" value={paySlabForm.reference_number} onChange={(e) => setPaySlabForm({ ...paySlabForm, reference_number: e.target.value })} placeholder="UTR / Ref #" />
            </div>
          </div>
          <div>
            <label style={{ fontSize: '0.8rem', fontWeight: 600 }}>Remarks</label>
            <input type="text" className="form-input" value={paySlabForm.remarks} onChange={(e) => setPaySlabForm({ ...paySlabForm, remarks: e.target.value })} />
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setPaySlabTarget(null)}>Cancel</Button>
            <Button type="submit" variant="primary" disabled={payingSlab}>
              {payingSlab ? 'Processing...' : 'Pay & Download Receipt'}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={isViewDetailsOpen}
        onClose={() => {
          setIsViewDetailsOpen(false);
          setViewingTask(null);
        }}
        title={
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <span>Task Details: {viewingTask?.task_name || 'Loading...'}</span>
            {viewingTask && (
              <>
                <Badge variant={viewingTask.status === 'completed' ? 'success' : viewingTask.status === 'in-progress' ? 'info' : 'warning'}>
                  {viewingTask.status.toUpperCase()}
                </Badge>
                {viewingTask.task_code && (
                  <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                    #{viewingTask.task_code}
                  </span>
                )}
              </>
            )}
          </div>
        }
        size="2xl"
      >
        {isLoadingTaskDetails ? (
          <div style={{ padding: '3rem', textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
            <LoadingSpinner />
            <span style={{ color: 'var(--text-secondary)' }}>Loading task details...</span>
          </div>
        ) : !viewingTask ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: '#ef4444' }}>
            Task not found or could not be loaded.
          </div>
        ) : (() => {
          const planned = Number(viewingTask.planned_hours ?? viewingTask.estimated_hours) || 0;
          const actual = Number(viewingTask.actual_hours) || 0;
          const remaining = Math.max(planned - actual, 0);
          const extra = Math.max(actual - planned, 0);
          const compPct = viewingTask.progress_percentage ?? (viewingTask.status === 'completed' ? 100 : 0);

          return (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
              {/* Top Metrics Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '0.85rem' }}>
                {/* Project & WBS */}
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>
                    Project & Discipline
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.9rem', color: 'var(--text-primary)' }}>{viewingTask.project_name || 'N/A'}</div>
                  <div style={{ fontSize: '0.8rem', color: '#6366f1', fontWeight: 600, marginTop: '2px' }}>
                    Discipline: {viewingTask.wbs_name || 'General Discipline'}
                  </div>
                </div>

                {/* Assigned Workforce */}
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>
                    Assigned Workforce
                  </div>
                  <div style={{ fontSize: '0.85rem', fontWeight: 600, color: 'var(--text-primary)' }}>
                    {viewingTask.assigned_employees && viewingTask.assigned_employees.length > 0
                      ? viewingTask.assigned_employees.map(e => e.name).join(', ')
                      : (viewingTask.assigned_employee_name || 'No employee assigned')}
                  </div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', marginTop: '2px' }}>
                    Labours: {viewingTask.assigned_labours && viewingTask.assigned_labours.length > 0
                      ? viewingTask.assigned_labours.map(l => l.name).join(', ')
                      : (viewingTask.assigned_labour_name || 'None')}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    Worker Count: {viewingTask.required_worker_count || 1}
                  </div>
                </div>

                {/* Timeline */}
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>
                    Execution Timeline
                  </div>
                  <div style={{ fontSize: '0.8rem' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>Start: </span>
                    <strong>{formatDateTime(viewingTask.start_date, viewingTask.start_time)}</strong>
                  </div>
                  <div style={{ fontSize: '0.8rem', marginTop: '2px' }}>
                    <span style={{ color: 'var(--text-secondary)' }}>End: </span>
                    <strong style={{ color: '#059669' }}>{formatDateTime(viewingTask.target_date, viewingTask.target_time)}</strong>
                  </div>
                </div>

                {/* Progress Card */}
                <div style={{ padding: '0.85rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', textTransform: 'uppercase', color: 'var(--text-muted)', fontWeight: 700, marginBottom: '0.25rem' }}>
                    Task Progress
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                    <span style={{ fontSize: '1rem', fontWeight: 750, color: '#16a34a' }}>{compPct}%</span>
                    <Badge variant="success">Completed</Badge>
                  </div>
                  <div style={{ height: '6px', background: 'var(--border-color)', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: `${compPct}%`, height: '100%', background: '#16a34a', borderRadius: '3px' }} />
                  </div>
                </div>
              </div>

              {/* Hours Breakdown */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <Clock size={15} color="#6366f1" /> Hours Breakdown
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>PLANNED</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>{planned.toFixed(2)}h</div>
                  </div>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'rgba(56, 189, 248, 0.08)', border: '1px solid rgba(56, 189, 248, 0.25)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 600 }}>LOGGED ACTUAL</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#0284c7', marginTop: '2px' }}>{actual.toFixed(2)}h</div>
                  </div>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 600 }}>REMAINING</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: '#6366f1', marginTop: '2px' }}>{remaining.toFixed(2)}h</div>
                  </div>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: extra > 0 ? 'rgba(239, 68, 68, 0.08)' : 'var(--bg-secondary)', border: extra > 0 ? '1px solid rgba(239, 68, 68, 0.25)' : '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.7rem', color: extra > 0 ? '#ef4444' : 'var(--text-muted)', fontWeight: 600 }}>EXTRA / OVERTIME</div>
                    <div style={{ fontSize: '1.1rem', fontWeight: 700, color: extra > 0 ? '#ef4444' : 'var(--text-primary)', marginTop: '2px' }}>{extra.toFixed(2)}h</div>
                  </div>
                </div>
              </div>

              {/* Costing & Budget Breakdown */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.75rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <DollarSign size={15} color="#10b981" /> Costing & Budget Breakdown
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.75rem' }}>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', fontWeight: 600 }}>PLANNED BUDGET</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '2px' }}>
                      {currencySymbol} {Number(viewingTask.budget_amount || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'rgba(16, 185, 129, 0.08)', border: '1px solid rgba(16, 185, 129, 0.25)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 600 }}>ACTUAL LOGGED COST</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#059669', marginTop: '2px' }}>
                      {currencySymbol} {Number(viewingTask.actual_cost || 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'rgba(99, 102, 241, 0.08)', border: '1px solid rgba(99, 102, 241, 0.25)' }}>
                    <div style={{ fontSize: '0.7rem', color: '#6366f1', fontWeight: 600 }}>REMAINING BUDGET</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#6366f1', marginTop: '2px' }}>
                      {currencySymbol} {Math.max(Number(viewingTask.budget_amount || 0) - Number(viewingTask.actual_cost || 0), 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  {Number(viewingTask.actual_cost || 0) > Number(viewingTask.budget_amount || 0) && Number(viewingTask.budget_amount || 0) > 0 && (
                    <div style={{ padding: '0.65rem 0.85rem', borderRadius: '6px', background: 'rgba(239, 68, 68, 0.08)', border: '1px solid rgba(239, 68, 68, 0.25)' }}>
                      <div style={{ fontSize: '0.7rem', color: '#ef4444', fontWeight: 600 }}>BUDGET OVERRUN</div>
                      <div style={{ fontSize: '1.05rem', fontWeight: 700, color: '#ef4444', marginTop: '2px' }}>
                        +{currencySymbol} {(Number(viewingTask.actual_cost || 0) - Number(viewingTask.budget_amount || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Description & Work Scope */}
              <div style={{ padding: '1rem', borderRadius: '8px', background: 'var(--bg-secondary)', border: '1px solid var(--border-color)' }}>
                <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.4rem' }}>
                  Description & Scope of Work
                </div>
                <div style={{ fontSize: '0.86rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  {renderFormattedDescription(viewingTask.description)}
                </div>
                {(viewingTask as any).task_address && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.5rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <MapPin size={14} color="#ef4444" />
                    <span>{(viewingTask as any).task_address}</span>
                  </div>
                )}
              </div>

              {/* Used Materials if any (when material category is enabled) */}
              {isMaterialEnabled && viewingTask.used_materials && viewingTask.used_materials.length > 0 && (
                <div style={{ padding: '1rem', borderRadius: '8px', background: 'var(--card-bg, #ffffff)', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.6rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <Package size={15} color="#d97706" /> Used Materials & Equipment ({viewingTask.used_materials.length})
                  </div>
                  <div style={{ border: '1px solid var(--border-color)', borderRadius: '6px', overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                        <tr>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'left' }}>#</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'left' }}>Item Name</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'center' }}>Date Used</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Qty</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Rate</th>
                          <th style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewingTask.used_materials.map((m: any, idx: number) => (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                            <td style={{ padding: '0.5rem 0.65rem', color: 'var(--text-muted)' }}>{idx + 1}</td>
                            <td style={{ padding: '0.5rem 0.65rem', fontWeight: 600 }}>{m.material_name}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'center' }}>{m.used_date || 'N/A'}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>{m.quantity} {m.unit || 'Nos'}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right' }}>₹{Number(m.rate || 0).toFixed(2)}</td>
                            <td style={{ padding: '0.5rem 0.65rem', textAlign: 'right', fontWeight: 700 }}>₹{Number(m.amount || 0).toFixed(2)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Modal Footer Actions */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '0.5rem', borderTop: '1px solid var(--border-color)', paddingTop: '1rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setIsViewDetailsOpen(false);
                    openViewLogs(viewingTask);
                  }}
                  style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', color: '#6366f1', borderColor: 'rgba(99, 102, 241, 0.3)' }}
                >
                  <Eye size={14} /> View Task Logs
                </Button>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  {onNavigate && (
                    <Button
                      variant="primary"
                      onClick={() => {
                        setIsViewDetailsOpen(false);
                        onNavigate(`project/workspace/${viewingTask.project_id}/tasks/${viewingTask.task_id}`);
                      }}
                      style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}
                    >
                      <ExternalLink size={14} /> Open Full Page
                    </Button>
                  )}
                  <Button variant="secondary" onClick={() => setIsViewDetailsOpen(false)}>
                    Close
                  </Button>
                </div>
              </div>
            </div>
          );
        })()}
      </Modal>

      {/* Log History Modal Component */}
      <LogHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        taskId={historyTaskId}
        onLogUpdated={fetchData}
      />

      {/* Log Timesheet Modal for specific task */}
      {timesheetTask && (
        <Modal
          isOpen={isTimesheetModalOpen}
          onClose={() => {
            setIsTimesheetModalOpen(false);
            setTimesheetTask(null);
          }}
          title="Log Time Sheet"
        >
          <form noValidate onSubmit={handleSaveTimesheet}>
            <div style={{ marginBottom: '1rem', background: 'rgba(99, 102, 241, 0.05)', padding: '0.85rem 1rem', borderRadius: '8px', border: '1px solid rgba(99, 102, 241, 0.15)' }}>
              <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Project & Discipline</div>
              <div style={{ fontWeight: 600, color: 'var(--text-main)' }}>
                {timesheetTask.project_name} &rarr; {timesheetTask.wbs_name || 'General'}
              </div>
              <div style={{ fontSize: '0.85rem', color: '#6366f1', marginTop: '0.25rem', fontWeight: 600 }}>
                Task: {timesheetTask.task_name}
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '0.5rem', marginTop: '0.65rem', paddingTop: '0.65rem', borderTop: '1px solid rgba(99, 102, 241, 0.15)', fontSize: '0.78rem' }}>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Plan Hours: </span>
                  <strong>{Number(timesheetTask.estimated_hours || 0)}h</strong>
                </div>
                <div>
                  <span style={{ color: 'var(--text-muted)' }}>Logged Actual: </span>
                  <strong style={{ color: '#059669' }}>{Number(timesheetTask.actual_hours || 0)}h</strong>
                </div>
              </div>
            </div>

            <div style={{ marginBottom: '1rem' }}>
              <EmployeeMultiSelect
                label="Employee(s) Working on this Task *"
                placeholder="Search and select employees..."
                employees={employees}
                selectedIds={timesheetEmployeeIds}
                onChange={setTimesheetEmployeeIds}
              />
            </div>

            <div className="grid-2-col">
              <FormInput
                label="Log Date *"
                type="date"
                value={timesheetForm.log_date}
                min={getTodayStr()}
                onChange={(e) => {
                  const val = e.target.value;
                  const today = getTodayStr();
                  if (val && val < today) {
                    showError('Log date cannot be a past date');
                    return;
                  }
                  setTimesheetForm({ ...timesheetForm, log_date: val });
                }}
                required
              />
              <FormInput
                label="Work HRs. *"
                type="number"
                step="0.25"
                min="0.25"
                max="24"
                placeholder="e.g. 6"
                value={timesheetForm.working_hours}
                onChange={(e) => setTimesheetForm({ ...timesheetForm, working_hours: e.target.value })}
                required
              />
            </div>

            {timesheetEmployeeIds.length > 1 && (
              <div style={{ fontSize: '0.74rem', color: 'var(--accent-primary)', marginBottom: '0.85rem' }}>
                Multiple employees selected: entered hours apply once for this session (split across {timesheetEmployeeIds.length} employees).
              </div>
            )}

            {/* Hours Exceeded Realtime Validation Banner */}
            {Number(timesheetForm.working_hours || 0) > 0 &&
             Number(timesheetTask.estimated_hours || 0) > 0 &&
             (Number(timesheetTask.actual_hours || 0) + Number(timesheetForm.working_hours || 0)) > Number(timesheetTask.estimated_hours || 0) && (
              <div style={{
                marginBottom: '1rem',
                padding: '0.55rem 0.85rem',
                background: '#fffbeb',
                border: '1px solid #fde68a',
                borderRadius: '6px',
                color: '#b45309',
                fontSize: '0.78rem',
                display: 'flex',
                alignItems: 'center',
                gap: '0.4rem',
              }}>
                <AlertTriangle size={16} style={{ flexShrink: 0, color: '#f59e0b' }} />
                <span>
                  <strong>Validation Warning:</strong> Logging {Number(timesheetForm.working_hours)} hrs will cause actual hours ({(Number(timesheetTask.actual_hours || 0) + Number(timesheetForm.working_hours)).toFixed(2)}h) to exceed the planned allocation ({Number(timesheetTask.estimated_hours || 0)}h) by {((Number(timesheetTask.actual_hours || 0) + Number(timesheetForm.working_hours)) - Number(timesheetTask.estimated_hours || 0)).toFixed(2)}h.
                </span>
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Log Description / Remarks</label>
              <textarea
                className="form-input"
                rows={3}
                placeholder="Enter work details or progress remarks..."
                value={timesheetForm.comment}
                onChange={(e) => setTimesheetForm({ ...timesheetForm, comment: e.target.value })}
              />
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsTimesheetModalOpen(false);
                  setTimesheetTask(null);
                }}
              >
                Close
              </Button>
              <Button type="submit" variant="primary" disabled={isLoggingTimesheet}>
                {isLoggingTimesheet ? 'Saving...' : 'Save Log'}
              </Button>
            </div>
          </form>
        </Modal>
      )}

      {/* Task Create/Edit Modal */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title={editingTask ? 'Edit Task' : 'Create New Task'}>
        <form noValidate onSubmit={handleSubmit}>
          <div style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '1rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>Task Details</h3>
            
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem', marginBottom: '1rem' }}>
              <FormSelect
                label="Project *"
                value={projectId}
                onChange={(e) => {
                  const pid = parseInt(e.target.value, 10) || 0;
                  setProjectId(pid);
                  setWbsId(0);
                  setFormErrors((prev) => ({ ...prev, project_id: '', wbs_id: '' }));
                  if (!editingTask) {
                    const proj = projects.find(p => p.project_id === pid);
                    if (proj) {
                      setTaskAddress(proj.project_address || '');
                      setLatitude((proj as any).latitude || '');
                      setLongitude((proj as any).longitude || '');
                    }
                  }
                }}
                options={[
                  { value: 0, label: '-- Select Project --' },
                  ...projects.map((p) => ({ value: p.project_id, label: p.project_name })),
                ]}
                required
                error={formErrors.project_id}
              />
              <FormInput
                label="Task Code (Auto-Generated)"
                type="text"
                value={taskCode}
                onChange={(e) => setTaskCode(e.target.value)}
                placeholder="Auto-generated on save"
                disabled={!editingTask}
              />
              <FormInput
                label="Task Name *"
                type="text"
                value={taskName}
                placeholder="Enter task name"
                onChange={(e) => {
                  setTaskName(e.target.value);
                  setFormErrors((prev) => ({ ...prev, task_name: '' }));
                }}
                required
                error={formErrors.task_name}
              />
              <FormSelect
                label="Discipline *"
                value={wbsId}
                onChange={(e) => {
                  setWbsId(parseInt(e.target.value, 10) || 0);
                  setFormErrors((prev) => ({ ...prev, wbs_id: '' }));
                }}
                options={[
                  { value: 0, label: 'Select Discipline' },
                  ...projectWbs.map((w) => ({ value: w.id, label: w.wbs_name })),
                ]}
                required
                error={formErrors.wbs_id}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '1rem' }}>
              <FormInput
                label="Start Date *"
                type="date"
                value={startDate}
                min={editingTask && editingTask.start_date ? editingTask.start_date.split('T')[0] : getTodayStr()}
                onChange={(e) => {
                  const val = e.target.value;
                  const today = getTodayStr();
                  if (!editingTask && val && val < today) {
                    setFormErrors((prev) => ({ ...prev, start_date: 'Start date cannot be a past date.' }));
                    return;
                  }
                  setStartDate(val);
                  setFormErrors((prev) => ({ ...prev, start_date: '' }));
                  if (targetDate && targetDate < val) {
                    setTargetDate(val);
                    setFormErrors((prev) => ({ ...prev, target_date: '' }));
                  }
                }}
                required
                error={formErrors.start_date}
              />
              <FormInput
                label="End Date *"
                type="date"
                value={targetDate}
                min={startDate ? startDate : (editingTask ? undefined : getTodayStr())}
                onChange={(e) => {
                  const val = e.target.value;
                  const today = getTodayStr();
                  if (!editingTask && val && val < today) {
                    setFormErrors((prev) => ({ ...prev, target_date: 'End date cannot be a past date.' }));
                    return;
                  }
                  if (startDate && val && val < startDate) {
                    setFormErrors((prev) => ({ ...prev, target_date: 'End date cannot be earlier than start date.' }));
                    return;
                  }
                  setTargetDate(val);
                  setFormErrors((prev) => ({ ...prev, target_date: '' }));
                }}
                required
                error={formErrors.target_date}
              />
              <FormSelect
                label="Status *"
                value={status}
                onChange={(e) => setStatus(e.target.value as any)}
                options={[
                  { value: 'pending', label: 'Pending' },
                  { value: 'in-progress', label: 'In Progress' },
                  { value: 'completed', label: 'Completed' },
                  { value: 'delayed', label: 'Delayed' },
                  { value: 'on-hold', label: 'On Hold' },
                  { value: 'cancelled', label: 'Cancelled' },
                ]}
                required
              />
              <FormSelect
                label="Priority"
                value={priority}
                onChange={(e) => setPriority(e.target.value as any)}
                options={[
                  { value: 'low', label: 'Low' },
                  { value: 'medium', label: 'Medium' },
                  { value: 'high', label: 'High' },
                  { value: 'urgent', label: 'Urgent' },
                ]}
              />
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
                  <label className="form-label" style={{ marginBottom: 0, fontSize: '0.82rem' }}>Progress % (0-100)</label>
                  {editingTask && Number(workingHours || 0) > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const est = Number(workingHours || 0);
                        const act = Number(editingTask.actual_hours || 0);
                        const autoP = est > 0 ? Math.min(100, Math.round((act / est) * 100)) : 0;
                        setProgressPercentage(autoP);
                        showSuccess(`Auto-calculated progress: ${autoP}% (${act}h done of ${est}h planned)`);
                      }}
                      style={{
                        background: 'rgba(99, 102, 241, 0.12)',
                        border: '1px solid rgba(99, 102, 241, 0.3)',
                        color: 'var(--accent-primary)',
                        fontSize: '0.72rem',
                        fontWeight: 600,
                        borderRadius: '4px',
                        padding: '0.15rem 0.45rem',
                        cursor: 'pointer',
                      }}
                      title="Auto-calculate from actual hours / planned hours"
                    >
                      ⚡ Auto: {Number(workingHours || 0) > 0 ? Math.min(100, Math.round((Number(editingTask.actual_hours || 0) / Number(workingHours || 1)) * 100)) : 0}%
                    </button>
                  )}
                </div>
                <FormInput
                  label=""
                  type="number"
                  min="0"
                  max="100"
                  value={progressPercentage}
                  onChange={(e) => setProgressPercentage(parseInt(e.target.value) || 0)}
                />
              </div>
            </div>
          </div>

          <div style={{ marginBottom: '1.5rem' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.75rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.5rem' }}>Assignment</h3>
            <EmployeeMultiSelect
              employees={employees}
              selectedIds={assignedEmployeeIds}
              onChange={(ids) => {
                setAssignedEmployeeIds(ids);
                setFormErrors((prev) => ({ ...prev, assigned_employee_ids: '' }));
              }}
              error={formErrors.assigned_employee_ids}
            />
          </div>

          {/* Planned Hours & Log Time Tracking */}
          <div style={{ marginBottom: '1.5rem', background: 'var(--bg-card)', padding: '1rem', borderRadius: '8px', border: '1px solid var(--border-color)' }}>
            <h4 style={{ fontSize: '0.88rem', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '0.75rem' }}>
              Planned Hours & Execution (Log-Time Driven)
            </h4>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem' }}>
              <div>
                <FormInput
                  label="Planned Hours *"
                  type="number"
                  step="any"
                  min="0"
                  value={workingHours}
                  placeholder="e.g. 40"
                  onChange={(e) => {
                    setWorkingHours(e.target.value === '' ? '' : parseFloat(e.target.value));
                    setFormErrors((prev) => ({ ...prev, estimated_hours: '' }));
                  }}
                  error={formErrors.estimated_hours}
                />
                {isHoursExceeded && (
                  <div style={{
                    marginTop: '0.35rem',
                    padding: '0.4rem 0.6rem',
                    background: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '6px',
                    color: '#b45309',
                    fontSize: '0.75rem',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.35rem'
                  }}>
                    <AlertTriangle size={14} style={{ flexShrink: 0 }} />
                    <span>
                      <strong>Notice:</strong> Task hours ({parsedWorkingHours} hrs) exceed parent Discipline allocated hours ({wbsTotalHours} hrs).
                    </span>
                  </div>
                )}
                {wbsTotalHours > 0 && !isHoursExceeded && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                    Parent Discipline allocation: {wbsTotalHours} hrs
                  </div>
                )}
              </div>
              <div>
                <FormInput
                  label="Actual Logged Hours"
                  type="number"
                  value={editingTask?.actual_hours || 0.00}
                  readOnly
                  disabled
                />
                <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Derived from timesheets & work logs
                </div>
              </div>
              <div>
                <FormInput
                  label="Remaining Hours"
                  type="number"
                  value={editingTask ? Math.max((Number(editingTask.estimated_hours || 0) - Number(editingTask.actual_hours || 0)), 0) : workingHours || 0.00}
                  readOnly
                  disabled
                />
              </div>
            </div>
          </div>

          <div className="form-group" style={{ marginBottom: '1.5rem' }}>
            <label className="form-label">Description</label>
            <textarea 
              className="form-input" 
              rows={4} 
              value={description} 
              onChange={(e) => setDescription(e.target.value)} 
              placeholder="Enter task description..." 
            />
          </div>

          {/* Labour / Contractor Daily Allocation (respects Global Work Category Settings) */}
          {isLabourEnabled && !isDisciplineMode && (
            <div className="form-group" style={{ marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem', marginTop: '1.5rem' }}>
              <div style={{ background: '#6366f1', color: 'white', padding: '0.75rem 1rem', borderTopLeftRadius: '8px', borderTopRightRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
                <Calendar size={16} /> Labour / Contractor Daily Allocation
              </div>
              <div style={{ border: '1px solid #e2e8f0', borderTop: 'none', padding: '1.5rem', borderBottomLeftRadius: '8px', borderBottomRightRadius: '8px' }}>
                <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.5rem' }}>
                  Add daily work allocation records for workers on this task. Each worker can work multiple dates, and multiple workers can be allocated per date.
                </p>

              {(!startDate || !targetDate) && (
                <div style={{ padding: '0.75rem', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', borderRadius: '6px', fontSize: '0.85rem', marginBottom: '1rem' }}>
                  Please select Task <strong>Start Date</strong> and <strong>End Date</strong> above before adding allocations.
                </div>
              )}

              <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Work Date <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="date"
                      className="form-input"
                      value={allocationForm.work_date}
                      min={startDate}
                      max={targetDate}
                      disabled={!startDate || !targetDate}
                      onChange={(e) => setAllocationForm({ ...allocationForm, work_date: e.target.value })}
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>
                  <div style={{ minWidth: '200px' }}>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Select Labour / Contractor <span style={{ color: '#ef4444' }}>*</span></label>
                    <LabourCombobox
                      selectedLabourId={allocationForm.labour_id}
                      labours={labours}
                      onSelectLabour={(l) => setAllocationForm({ ...allocationForm, labour_id: l ? String(l.labour_id) : '' })}
                      onInitiateCreate={handleInitiateCreateLabour}
                      disabled={!startDate || !targetDate}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Amount ({currencySymbol}) <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      className="form-input"
                      value={allocationForm.amount}
                      disabled={!startDate || !targetDate}
                      onChange={(e) => setAllocationForm({ ...allocationForm, amount: e.target.value })}
                      placeholder="Enter amount..."
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Payment Status</label>
                    <select
                      className="form-input"
                      value={allocationForm.payment_status}
                      disabled={!startDate || !targetDate}
                      onChange={(e) => setAllocationForm({ ...allocationForm, payment_status: e.target.value })}
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    >
                      <option value="paid">Paid</option>
                      <option value="pending">Pending</option>
                    </select>
                  </div>
                  <div style={{ minWidth: '200px' }}>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Remarks / Notes</label>
                    <input
                      type="text"
                      className="form-input"
                      value={allocationForm.work_description}
                      disabled={!startDate || !targetDate}
                      onChange={(e) => setAllocationForm({ ...allocationForm, work_description: e.target.value })}
                      placeholder="Optional notes / remarks"
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem', paddingTop: '0.75rem', borderTop: '1px dashed #cbd5e1' }}>
                  {editingAllocIndex !== null && (
                    <Button
                      type="button"
                      variant="secondary"
                      onClick={resetAllocationForm}
                      style={{ padding: '0.45rem 1rem', fontSize: '0.85rem' }}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="primary"
                    disabled={!startDate || !targetDate || !allocationForm.work_date || !allocationForm.labour_id || !allocationForm.amount}
                    onClick={() => {
                      if (editingAllocIndex !== null) {
                        const newAlloc = [...allocations];
                        newAlloc[editingAllocIndex] = { ...allocations[editingAllocIndex], ...allocationForm };
                        setAllocations(newAlloc);
                      } else {
                        setAllocations([...allocations, { ...allocationForm }]);
                      }
                      resetAllocationForm();
                    }}
                    style={{ padding: '0.45rem 1.25rem', fontSize: '0.85rem', background: editingAllocIndex !== null ? '#f59e0b' : '#6366f1', borderColor: editingAllocIndex !== null ? '#f59e0b' : '#6366f1' }}
                  >
                    {editingAllocIndex !== null ? <><Edit size={14} /> Update Allocation</> : <><Plus size={14} /> Add Allocation</>}
                  </Button>
                </div>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
                <table style={{ width: '100%', minWidth: '700px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem', textAlign: 'left' }}>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Date</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Labour / Contractor</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Type</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Amount ({currencySymbol})</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Payment Status</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', borderBottom: '1px solid var(--border-color)' }}>Remarks</th>
                      <th style={{ padding: '0.75rem', borderBottom: '1px solid var(--border-color)', width: '70px', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocations.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No allocations added.
                        </td>
                      </tr>
                    ) : (
                      allocations.map((alloc, idx) => {
                        const labour = labours.find(l => l.labour_id === Number(alloc.labour_id));
                        return (
                          <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '0.85rem' }}>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                              {alloc.work_date ? new Date(alloc.work_date).toLocaleDateString('en-GB') : '-'}
                            </td>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{labour?.name || 'Unknown'}</div>
                              <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>(L{String(labour?.labour_id).padStart(3, '0')})</div>
                            </td>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                              {labour?.labour_type === 'contractor' ? (
                                <span style={{ background: '#fef3c7', color: '#d97706', padding: '0.2rem 0.4rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600 }}>Contractor</span>
                              ) : (
                                <span style={{ background: '#4f46e5', color: 'white', padding: '0.2rem 0.4rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600 }}>Direct Labour</span>
                              )}
                            </td>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', fontWeight: 500, color: 'var(--text-primary)' }}>
                              {currencySymbol}{Number(alloc.amount).toFixed(2)}
                            </td>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                              {alloc.payment_status?.toLowerCase() === 'paid' ? (
                                <span style={{ background: '#22c55e', color: 'white', padding: '0.2rem 0.4rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600 }}>Paid</span>
                              ) : (
                                <span style={{ background: 'var(--bg-primary)', color: 'var(--text-secondary)', border: '1px solid var(--border-color)', padding: '0.2rem 0.4rem', borderRadius: '4px', fontSize: '0.7rem', fontWeight: 600 }}>{alloc.payment_status || 'Pending'}</span>
                              )}
                            </td>
                            <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
                              {alloc.work_description || '-'}
                            </td>
                            <td style={{ padding: '0.75rem', textAlign: 'center', display: 'flex', gap: '0.4rem', justifyContent: 'center' }}>
                              <button
                                type="button"
                                onClick={() => {
                                  setAllocationForm({
                                    work_log_id: alloc.work_log_id,
                                    work_date: alloc.work_date,
                                    labour_id: alloc.labour_id.toString(),
                                    amount: alloc.amount.toString(),
                                    payment_status: alloc.payment_status?.toLowerCase() || 'pending',
                                    work_description: alloc.work_description || ''
                                  });
                                  setEditingAllocIndex(idx);
                                }}
                                style={{ background: '#38bdf8', border: 'none', color: 'white', cursor: 'pointer', padding: '0.3rem', borderRadius: '4px' }}
                                title="Edit Allocation"
                              >
                                <Edit size={12} />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const newAlloc = [...allocations];
                                  newAlloc.splice(idx, 1);
                                  setAllocations(newAlloc);
                                  if (editingAllocIndex === idx) resetAllocationForm();
                                }}
                                style={{ background: '#ef4444', border: 'none', color: 'white', cursor: 'pointer', padding: '0.3rem', borderRadius: '4px' }}
                                title="Delete Allocation"
                              >
                                <Trash2 size={12} />
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {allocations.length > 0 && (
                    <tfoot style={{ background: 'var(--bg-secondary)', fontWeight: 600 }}>
                      <tr>
                        <td colSpan={3} style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          Total Summary:
                        </td>
                        <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', color: 'var(--text-primary)' }}>
                          {currencySymbol}{allocations.reduce((sum, a) => sum + Number(a.amount || 0), 0).toFixed(2)}
                        </td>
                        <td colSpan={3} style={{ padding: '0.75rem' }}>
                          <span style={{ background: '#4f46e5', color: 'white', padding: '0.2rem 0.5rem', borderRadius: '4px', fontSize: '0.75rem' }}>
                            {allocations.length} Allocations
                          </span>
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
          )}

          {/* Used Materials & Equipment Allocation (respects Global Work Category Settings) */}
          {isMaterialEnabled && !isDisciplineMode && (
          <div className="form-group" style={{ marginBottom: '1rem', borderTop: '1px solid var(--border-color)', paddingTop: '1.5rem', marginTop: '1.5rem' }}>
            <div style={{ background: '#10b981', color: 'white', padding: '0.75rem 1rem', borderTopLeftRadius: '8px', borderTopRightRadius: '8px', display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 600 }}>
              <Package size={16} /> Used Materials & Equipment Allocation (Quantities & Costs to match Quotation)
            </div>
            <div style={{ border: '1px solid #e2e8f0', borderTop: 'none', padding: '1.5rem', borderBottomLeftRadius: '8px', borderBottomRightRadius: '8px' }}>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '1.25rem' }}>
                Add used material or equipment records for this task with quantity/duration and rate to match against planned quotation costs.
              </p>

              {/* WBS Quantity Exceeded Warning */}
              {isQtyExceeded && (
                <div style={{
                  marginBottom: '1rem',
                  padding: '0.55rem 0.85rem',
                  background: '#fffbeb',
                  border: '1px solid #fde68a',
                  borderRadius: '6px',
                  color: '#b45309',
                  fontSize: '0.82rem',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem'
                }}>
                  <AlertTriangle size={16} style={{ flexShrink: 0 }} />
                  <span>
                    <strong>Quantity Exceeded:</strong> Total material quantity ({totalMaterialQty}) exceeds parent Discipline planned quantity ({wbsPlannedQty}).
                  </span>
                </div>
              )}

              <div style={{ background: '#f8fafc', padding: '1.25rem', borderRadius: '8px', border: '1px solid #e2e8f0', marginBottom: '1.5rem' }}>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '1rem', marginBottom: '1.25rem' }}>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Material / Equipment Master <span style={{ color: '#ef4444' }}>*</span></label>
                    <div style={{ position: "relative" }}>
                      <input 
                        type="text" 
                        list="materialsMasterOptions"
                        className="form-input" 
                        placeholder="Search material or equipment..." 
                        value={materialForm.material_name} 
                        onChange={(e) => handleMaterialSelect(e.target.value)} 
                        style={{ width: "100%", paddingRight: "2rem", padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                      />
                      <div style={{ position: "absolute", right: "0.5rem", top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "var(--text-muted)" }}>
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                      </div>
                    </div>
                    <datalist id="materialsMasterOptions">
                      {combinedMaterialOptions.map((opt: any) => (
                        <option key={opt.key} value={opt.name}>
                          {opt.label}
                        </option>
                      ))}
                    </datalist>

                    {selectedMasterOption && (
                      <div style={{ marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        {selectedMasterOption.type === 'equipment' ? (
                          <span style={{ fontSize: '0.75rem', color: '#0284c7', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            🚜 Equipment ({selectedMasterOption.code}) · Status: {selectedMasterOption.status || 'Available'} · Rate: ₹{selectedMasterOption.rate}/{selectedMasterOption.unit}
                          </span>
                        ) : Number(selectedMasterOption.available_stock || 0) > 0 ? (
                          <span style={{ fontSize: '0.75rem', color: '#059669', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <Package size={13} /> Available Stock: {Number(selectedMasterOption.available_stock)} {selectedMasterOption.unit || 'Nos'}
                          </span>
                        ) : (
                          <span style={{ fontSize: '0.75rem', color: '#dc2626', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                            <AlertTriangle size={13} /> Out of Stock (0 {selectedMasterOption.unit || 'Nos'} available)
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Used Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={materialForm.used_date}
                      min={startDate || undefined}
                      max={targetDate || undefined}
                      onChange={(e) => setMaterialForm({ ...materialForm, used_date: e.target.value })}
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                    {startDate && targetDate && (
                      <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)', display: 'block', marginTop: '0.2rem' }}>
                        Schedule: {startDate} to {targetDate}
                      </span>
                    )}
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Quantity <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      className="form-input"
                      value={materialForm.quantity}
                      onChange={(e) => setMaterialForm({ ...materialForm, quantity: e.target.value })}
                      placeholder="e.g. 10"
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Unit</label>
                    <input
                      type="text"
                      className="form-input"
                      value={materialForm.unit}
                      onChange={(e) => setMaterialForm({ ...materialForm, unit: e.target.value })}
                      placeholder="e.g. Nos, Kg, Bags, Mtr"
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>

                  <div>
                    <label className="form-label" style={{ fontSize: '0.8rem', fontWeight: 600 }}>Cost / Rate per Unit ({currencySymbol})</label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      className="form-input"
                      value={materialForm.rate}
                      onChange={(e) => setMaterialForm({ ...materialForm, rate: e.target.value })}
                      placeholder="e.g. 150.00"
                      style={{ padding: '0.45rem 0.65rem', fontSize: '0.85rem' }}
                    />
                  </div>
                </div>

                {/* Calculation Card & Action Row */}
                <div style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1rem',
                  paddingTop: '0.85rem',
                  borderTop: '1px dashed #cbd5e1'
                }}>
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.75rem',
                    background: '#ecfdf5',
                    border: '1px solid #a7f3d0',
                    padding: '0.5rem 1rem',
                    borderRadius: '8px'
                  }}>
                    <span style={{ fontSize: '0.85rem', color: '#065f46', fontWeight: 500 }}>
                      Calculated Total Amount:
                    </span>
                    <span style={{ fontSize: '1.15rem', fontWeight: 750, color: '#047857' }}>
                      {currencySymbol}{(Number(materialForm.quantity || 0) * Number(materialForm.rate || 0)).toFixed(2)}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                    {editingMaterialIndex !== null && (
                      <Button
                        type="button"
                        variant="secondary"
                        onClick={resetMaterialForm}
                        style={{ padding: '0.5rem 0.9rem', fontSize: '0.82rem' }}
                      >
                        Cancel Edit
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="primary"
                      onClick={handleAddMaterial}
                      disabled={!materialForm.material_name || !materialForm.quantity}
                      style={{
                        padding: '0.55rem 1.25rem',
                        fontSize: '0.875rem',
                        fontWeight: 600,
                        background: editingMaterialIndex !== null ? '#2563eb' : '#10b981',
                        borderColor: editingMaterialIndex !== null ? '#2563eb' : '#10b981',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '0.4rem',
                        borderRadius: '6px'
                      }}
                    >
                      {editingMaterialIndex !== null ? (
                        <><Edit size={16} /> Update Material</>
                      ) : (
                        <><Plus size={16} /> Add Material</>
                      )}
                    </Button>
                  </div>
                </div>
              </div>

              {/* Table of Used Materials */}
              <div style={{ overflowX: 'auto', border: '1px solid var(--border-color)', borderRadius: '4px' }}>
                <table style={{ width: '100%', minWidth: '600px', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: 'var(--bg-secondary)', color: 'var(--text-primary)', fontSize: '0.8rem', textAlign: 'left' }}>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>Date</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>Material Name</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>Quantity & Unit</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>Rate ({currencySymbol})</th>
                      <th style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>Total Amount ({currencySymbol})</th>
                      <th style={{ padding: '0.75rem', width: '85px', textAlign: 'center' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usedMaterials.length === 0 ? (
                      <tr>
                        <td colSpan={6} style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                          No materials logged for this task.
                        </td>
                      </tr>
                    ) : (
                      usedMaterials.map((m, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)', fontSize: '0.85rem' }}>
                          <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                            {m.used_date ? new Date(m.used_date).toLocaleDateString('en-GB') : '-'}
                          </td>
                          <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', fontWeight: 600 }}>
                            {m.material_name}
                          </td>
                          <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                            {m.quantity} {m.unit || 'Nos'}
                          </td>
                          <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)' }}>
                            {currencySymbol}{Number(m.rate || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '0.75rem', borderRight: '1px solid var(--border-color)', fontWeight: 600, color: 'var(--text-primary)' }}>
                            {currencySymbol}{Number(m.amount || 0).toFixed(2)}
                          </td>
                          <td style={{ padding: '0.75rem', textAlign: 'center' }}>
                            <div style={{ display: 'flex', gap: '0.35rem', justifyContent: 'center' }}>
                              <button
                                type="button"
                                title="Edit Material"
                                onClick={() => {
                                  setEditingMaterialIndex(idx);
                                  setMaterialForm({
                                    material_id: m.material_id ? String(m.material_id) : '',
                                    material_name: m.material_name || '',
                                    quantity: String(m.quantity || ''),
                                    unit: m.unit || 'Nos',
                                    rate: String(m.rate || ''),
                                    used_date: m.used_date ? m.used_date.split('T')[0] : (startDate || new Date().toISOString().split('T')[0]),
                                    notes: m.notes || '',
                                  });
                                }}
                                style={{ background: '#3b82f6', border: 'none', color: 'white', cursor: 'pointer', padding: '0.3rem 0.45rem', borderRadius: '4px', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <Edit size={12} />
                              </button>
                              <button
                                type="button"
                                title="Delete Material"
                                onClick={() => {
                                  if (editingMaterialIndex === idx) {
                                    resetMaterialForm();
                                  }
                                  const next = [...usedMaterials];
                                  next.splice(idx, 1);
                                  setUsedMaterials(next);
                                }}
                                style={{ background: '#ef4444', border: 'none', color: 'white', cursor: 'pointer', padding: '0.3rem 0.45rem', borderRadius: '4px', display: 'inline-flex', alignItems: 'center' }}
                              >
                                <Trash2 size={12} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  {usedMaterials.length > 0 && (
                    <tfoot style={{ background: 'var(--bg-secondary)', fontWeight: 600 }}>
                      <tr>
                        <td colSpan={3} style={{ padding: '0.75rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                          Total Materials Summary ({usedMaterials.length} items):
                        </td>
                        <td style={{ padding: '0.75rem', textAlign: 'right' }}>Total Material Cost:</td>
                        <td style={{ padding: '0.75rem', color: '#10b981', fontWeight: 700 }}>
                          {currencySymbol}{usedMaterials.reduce((sum, item) => sum + Number(item.amount || 0), 0).toFixed(2)}
                        </td>
                        <td></td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </div>
          </div>
          )}

          {/* Dynamic Task Costing & Category Validation Summary */}
          {isDisciplineMode ? (
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', marginTop: '1.25rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <span style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)', textTransform: 'uppercase' }}>
                    Discipline Commercial Scope Budget
                  </span>
                  <div style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.2rem' }}>
                    {currencySymbol}{Number(taskBudgetAmount || 0).toLocaleString()}
                  </div>
                </div>
                {wbsBudgetAmount > 0 && (
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Parent Discipline Budget</div>
                    <div style={{ fontSize: '0.95rem', fontWeight: 700, color: 'var(--text-primary)' }}>
                      {currencySymbol}{Number(wbsBudgetAmount).toLocaleString()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div style={{ background: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '1rem', marginTop: '1.25rem', marginBottom: '1rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem', flexWrap: 'wrap', gap: '0.5rem' }}>
                <span style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                  <DollarSign size={16} color="#10b981" /> Task Costing Summary & Category Status
                </span>
                <div style={{ display: 'flex', gap: '0.4rem', fontSize: '0.75rem' }}>
                  <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', background: isLabourEnabled ? 'rgba(99,102,241,0.12)' : 'rgba(239,68,68,0.1)', color: isLabourEnabled ? '#6366f1' : '#ef4444', fontWeight: 600 }}>
                    Labour: {isLabourEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                  <span style={{ padding: '0.2rem 0.5rem', borderRadius: '4px', background: isMaterialEnabled ? 'rgba(16,185,129,0.12)' : 'rgba(239,68,68,0.1)', color: isMaterialEnabled ? '#10b981' : '#ef4444', fontWeight: 600 }}>
                    Material & Equipment: {isMaterialEnabled ? 'Enabled' : 'Disabled'}
                  </span>
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '0.75rem' }}>
                {isLabourEnabled && (
                  <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Labour / Contractor Cost</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, color: '#6366f1', marginTop: '0.15rem' }}>
                      {currencySymbol}{totalLabourCost.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{allocations.length} daily allocations</div>
                  </div>
                )}

                {isMaterialEnabled && (
                  <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Material & Equipment Cost</div>
                    <div style={{ fontSize: '1rem', fontWeight: 700, color: '#10b981', marginTop: '0.15rem' }}>
                      {currencySymbol}{totalMaterialCost.toFixed(2)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)' }}>{usedMaterials.length} items logged</div>
                  </div>
                )}

                <div style={{ background: 'var(--bg-card)', padding: '0.65rem 0.85rem', borderRadius: '6px', border: '1px solid var(--border-color)' }}>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Total Task Cost</div>
                  <div style={{ fontSize: '1.05rem', fontWeight: 800, color: isCostExceeded ? '#ef4444' : 'var(--text-primary)', marginTop: '0.15rem' }}>
                    {currencySymbol}{totalTaskCost.toFixed(2)}
                  </div>
                  {wbsBudgetAmount > 0 && (
                    <div style={{ fontSize: '0.7rem', color: isCostExceeded ? '#ef4444' : '#059669', fontWeight: 600 }}>
                      {isCostExceeded ? `Exceeds budget by ${currencySymbol}${(totalTaskCost - wbsBudgetAmount).toFixed(2)}` : `Budget: ${currencySymbol}${wbsBudgetAmount.toFixed(2)}`}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : editingTask ? 'Save Task' : 'Create Task'}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Status Modal */}
      <Modal isOpen={isStatusModalOpen} onClose={() => setIsStatusModalOpen(false)} title="Change Task Status">
        <form noValidate onSubmit={handleStatusSubmit}>
          <div style={{ marginBottom: '1.5rem', background: 'rgba(99, 102, 241, 0.1)', padding: '1rem', borderRadius: '8px' }}>
            <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Task</div>
            <div style={{ fontWeight: 600 }}>{editingTask?.task_name}</div>
          </div>

          <FormSelect
            label="Select New Status"
            value={status}
            onChange={(e) => setStatus(e.target.value as any)}
            options={[
              { value: 'pending', label: 'Pending' },
              { value: 'in-progress', label: 'In Progress' },
              { value: 'completed', label: 'Completed' },
              { value: 'delayed', label: 'Delayed' },
              { value: 'on-hold', label: 'On Hold' },
              { value: 'cancelled', label: 'Cancelled' },
            ]}
            required
          />

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsStatusModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Updating...' : 'Update Status'}
            </Button>
          </div>
        </form>
      </Modal>

      {isAdmin && (
        <ConfirmDeleteModal
          isOpen={isDeleteModalOpen}
          onClose={() => setIsDeleteModalOpen(false)}
          onConfirm={confirmDelete}
          recordName={deletingTask?.name || 'this task'}
          isLoading={isDeleting}
        />
      )}

      {/* Create Labour / Contractor Modal */}
      <Modal isOpen={isCreateLabourModalOpen} onClose={() => setIsCreateLabourModalOpen(false)} title="Create New Labour / Contractor">
        <form noValidate onSubmit={handleCreateLabourSubmit}>
          <div className="form-group">
            <label className="form-label">Name *</label>
            <input
              type="text"
              className="form-input"
              value={createLabourForm.name}
              onChange={(e) => setCreateLabourForm({ ...createLabourForm, name: e.target.value })}
              required
            />
          </div>
          
          <div className="form-group">
            <FormSelect
              label="Type *"
              value={createLabourForm.labour_type}
              onChange={(e) => setCreateLabourForm({ ...createLabourForm, labour_type: e.target.value as any })}
              options={[
                { value: 'direct_labour', label: 'Direct Labour' },
                { value: 'contractor', label: 'Contractor' }
              ]}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Contact Number (10 digits) *</label>
            <input
              type="text"
              className="form-input"
              value={createLabourForm.contact_number}
              onChange={(e) => setCreateLabourForm({ ...createLabourForm, contact_number: e.target.value })}
              maxLength={10}
              placeholder="e.g. 9876543210"
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Aadhar ID (Optional)</label>
            <input
              type="text"
              className="form-input"
              value={createLabourForm.aadhar_id}
              onChange={(e) => setCreateLabourForm({ ...createLabourForm, aadhar_id: e.target.value })}
              maxLength={12}
              placeholder="e.g. 123456789012"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
            <Button type="button" variant="secondary" onClick={() => setIsCreateLabourModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={isSubmitting}>
              {isSubmitting ? 'Saving...' : 'Save Labour'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default Tasks;
