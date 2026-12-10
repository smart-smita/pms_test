import React, { useState } from 'react';
import {
  Briefcase,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  Clock,
  DollarSign,
  Save,
  X,
  Filter,
  Layers,
  ArrowRight,
  Sparkles,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { useConfirm } from '../../context/ConfirmationContext';
import { useModuleFilter } from '../../context/ModuleFilterContext';
import { useWorkCategory } from '../../context/WorkCategoryContext';
import { showError } from '../../utils/toast';

interface PlanningTasksTabProps {
  planning: any;
  onUpdateTasksList: (updatedTasks: any[]) => void;
  isReadOnly?: boolean;
}

export const PlanningTasksTab: React.FC<PlanningTasksTabProps> = ({
  planning,
  onUpdateTasksList,
  isReadOnly = false,
}) => {
  const tasksList = planning.tasks || [];
  const wbsList = planning.wbs || [];
  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();

  const isDisciplineOnly =
    planning.quotation_type === 'discipline' ||
    planning.module_type === 'discipline' ||
    moduleFilter === 'discipline' ||
    clientModuleConfiguration === 'discipline_only';

  const curSym = planning.currency_symbol || planning.currency_code || 'AED';

  const [selectedWbsFilter, setSelectedWbsFilter] = useState<string>('all');
  const [editingTaskId, setEditingTaskId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);

  // Helper 6-day work week date & working days functions (Mon-Sat, Sunday excluded)
  const calculateWorkingDays6 = (start: string, end: string): number => {
    if (!start || !end) return 1;
    const sParts = String(start).split('T')[0].split('-').map(Number);
    const eParts = String(end).split('T')[0].split('-').map(Number);
    if (sParts.length !== 3 || eParts.length !== 3) return 1;

    const s = new Date(sParts[0], sParts[1] - 1, sParts[2]);
    const e = new Date(eParts[0], eParts[1] - 1, eParts[2]);
    if (isNaN(s.getTime()) || isNaN(e.getTime()) || s > e) return 1;

    let count = 0;
    const curr = new Date(s);
    let safety = 0;
    while (curr <= e && safety < 4000) {
      if (curr.getDay() !== 0) { // Exclude Sunday (Mon-Sat = 6 working days)
        count++;
      }
      curr.setDate(curr.getDate() + 1);
      safety++;
    }
    return Math.max(1, count);
  };

  const calculateEndDate6 = (start: string, duration: number): string => {
    if (!start) return '';
    const sParts = String(start).split('T')[0].split('-').map(Number);
    if (sParts.length !== 3) return '';

    const curr = new Date(sParts[0], sParts[1] - 1, sParts[2]);
    if (isNaN(curr.getTime())) return '';

    let remaining = Math.max(1, Number(duration || 1));
    if (curr.getDay() === 0) {
      curr.setDate(curr.getDate() + 1); // skip initial Sunday
    }

    remaining--;
    let safety = 0;
    while (remaining > 0 && safety < 4000) {
      curr.setDate(curr.getDate() + 1);
      if (curr.getDay() !== 0) {
        remaining--;
      }
      safety++;
    }

    const y = curr.getFullYear();
    const m = String(curr.getMonth() + 1).padStart(2, '0');
    const d = String(curr.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  };

  // Auto-fetch remaining budget for a discipline
  const autoFetchBudgetForDiscipline = (wbsId: number, excludeTaskId?: number) => {
    const parent = wbsList.find((w: any) => w.id === Number(wbsId));
    if (!parent) return 0;
    const parentBudget = Number(parent.budget_amount || (Number(parent.planned_quantity || 1) * Number(parent.rate || 0)) || 0);
    const existingTasksSum = tasksList
      .filter((t: any) => t.planning_wbs_id === Number(wbsId) && t.id !== excludeTaskId)
      .reduce((sum: number, t: any) => sum + Number(t.budget_amount ?? (t.planned_labour_cost || 0)), 0);
    const remaining = Math.max(0, parentBudget - existingTasksSum);
    return remaining > 0 ? remaining : parentBudget;
  };

  // Add Task Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newTaskWbsId, setNewTaskWbsId] = useState<number>(wbsList[0]?.id || 0);
  const [newTaskName, setNewTaskName] = useState('');
  const [newTaskCode, setNewTaskCode] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [newTaskStartDate, setNewTaskStartDate] = useState(planning.start_date || '');
  const [newTaskEndDate, setNewTaskEndDate] = useState(planning.end_date || '');
  const [newTaskDuration, setNewTaskDuration] = useState(3);
  const [newTaskHours, setNewTaskHours] = useState(24);
  const [newTaskLabourCost, setNewTaskLabourCost] = useState(0);
  const [newTaskMaterialCost, setNewTaskMaterialCost] = useState(0);

  const handleOpenAddModal = () => {
    const initialWbs = wbsList[0];
    const initialWbsId = initialWbs?.id || 0;
    const start = initialWbs?.start_date ? String(initialWbs.start_date).split('T')[0] : (planning.start_date || '');
    const end = initialWbs?.end_date ? String(initialWbs.end_date).split('T')[0] : (planning.end_date || '');
    const dur = initialWbs?.duration || calculateWorkingDays6(start, end);
    const autoBudget = autoFetchBudgetForDiscipline(initialWbsId);

    setNewTaskWbsId(initialWbsId);
    setNewTaskName('');
    setNewTaskCode(`TSK-${tasksList.length + 1}`);
    setNewTaskStartDate(start);
    setNewTaskEndDate(end);
    setNewTaskDuration(dur);
    setNewTaskHours(dur * 8);
    setNewTaskLabourCost(autoBudget);
    setNewTaskMaterialCost(0);
    setIsAddModalOpen(true);
  };

  const handleWbsChangeInAdd = (wbsId: number) => {
    setNewTaskWbsId(wbsId);
    const parent = wbsList.find((w: any) => w.id === Number(wbsId));
    if (parent) {
      const start = parent.start_date ? String(parent.start_date).split('T')[0] : newTaskStartDate;
      const end = parent.end_date ? String(parent.end_date).split('T')[0] : newTaskEndDate;
      const dur = parent.duration || calculateWorkingDays6(start, end);
      const autoBudget = autoFetchBudgetForDiscipline(wbsId);
      setNewTaskStartDate(start);
      setNewTaskEndDate(end);
      setNewTaskDuration(dur);
      setNewTaskHours(dur * 8);
      setNewTaskLabourCost(autoBudget);
    }
  };

  const filteredTasks = tasksList.filter((t: any) => {
    if (selectedWbsFilter === 'all') return true;
    return String(t.planning_wbs_id) === selectedWbsFilter;
  });

  const handleStartEdit = (task: any) => {
    if (isReadOnly) return;
    setEditingTaskId(task.id);
    const start = task.start_date ? String(task.start_date).split('T')[0] : '';
    const end = task.end_date ? String(task.end_date).split('T')[0] : '';
    const dur = task.duration || calculateWorkingDays6(start, end);
    const hours = task.planned_hours || (dur * 8);
    const cost = Number(task.budget_amount ?? (task.planned_labour_cost || 0));

    setEditForm({
      ...task,
      start_date: start,
      end_date: end,
      duration: dur,
      planned_hours: hours,
      budget_amount: cost,
      planned_labour_cost: cost,
    });
    setIsEditModalOpen(true);
  };

  const getDiscBounds = (wbsId: any) => {
    const parent = wbsList.find((w: any) => Number(w.id) === Number(wbsId));
    return {
      parent,
      discStart: parent?.start_date ? String(parent.start_date).split('T')[0] : '',
      discEnd: parent?.end_date ? String(parent.end_date).split('T')[0] : '',
    };
  };

  const getDisciplinePendingBudget = (wbsId: any, excludeTaskId?: number | null) => {
    const parent = wbsList.find((w: any) => Number(w.id) === Number(wbsId));
    const discBudget = Number(parent?.budget_amount || (Number(parent?.planned_quantity || 1) * Number(parent?.rate || 0)) || 0);
    const usedByOtherTasks = tasksList
      .filter((t: any) => Number(t.planning_wbs_id) === Number(wbsId) && (!excludeTaskId || t.id !== excludeTaskId))
      .reduce((sum: number, t: any) => {
        const c = t.budget_amount !== undefined && t.budget_amount !== null
          ? Number(t.budget_amount)
          : (Number(t.planned_labour_cost || 0) + Number(t.planned_material_cost || 0));
        return sum + c;
      }, 0);
    return {
      discBudget,
      usedByOtherTasks,
      pendingBudget: Math.max(0, Number((discBudget - usedByOtherTasks).toFixed(2))),
    };
  };

  const handleSaveEdit = () => {
    if (!editingTaskId) return;
    const { parent, discStart, discEnd } = getDiscBounds(editForm.planning_wbs_id);
    const sDate = editForm.start_date ? String(editForm.start_date).split('T')[0] : '';
    const eDate = editForm.end_date ? String(editForm.end_date).split('T')[0] : '';
    if (sDate && eDate && eDate < sDate) {
      return showError('Task End Date cannot be earlier than Task Start Date');
    }
    if (discStart && sDate && sDate < discStart) {
      return showError(`Task Start Date (${sDate}) must be within discipline "${parent?.wbs_name}" start date (${discStart})`);
    }
    if (discEnd && eDate && eDate > discEnd) {
      return showError(`Task End Date (${eDate}) cannot exceed discipline "${parent?.wbs_name}" end date (${discEnd})`);
    }
    const cost = Number(editForm.budget_amount ?? (editForm.planned_labour_cost || 0));
    if (cost < 0) {
      return showError('Task budget cannot be negative');
    }
    const { discBudget, pendingBudget } = getDisciplinePendingBudget(editForm.planning_wbs_id, editingTaskId);
    if (discBudget > 0 && cost > pendingBudget + 0.01) {
      return showError(
        `Task budget (${curSym} ${cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}) cannot exceed discipline "${parent?.wbs_name}" pending cost (${curSym} ${pendingBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })})`
      );
    }
    const updated = tasksList.map((t: any) =>
      t.id === editingTaskId
        ? {
          ...editForm,
          start_date: sDate,
          end_date: eDate,
          duration: calculateWorkingDays6(sDate, eDate),
          wbs_name: parent?.wbs_name || t.wbs_name,
          budget_amount: cost,
          planned_labour_cost: cost,
          manually_adjusted: 1,
        }
        : t
    );
    onUpdateTasksList(updated);
    setEditingTaskId(null);
    setIsEditModalOpen(false);
  };

  const handleCancelEdit = () => {
    setEditingTaskId(null);
    setIsEditModalOpen(false);
  };

  const { confirm } = useConfirm();

  const handleDeleteTask = async (id: number) => {
    if (isReadOnly) return;
    const isConfirmed = await confirm({
      title: 'Delete Planning Task',
      message: 'Are you sure you want to delete this task?',
      confirmText: 'Delete Task',
      type: 'danger',
    });
    if (isConfirmed) {
      const updated = tasksList.filter((t: any) => t.id !== id);
      onUpdateTasksList(updated);
    }
  };

  const handleCreateTask = () => {
    if (!newTaskName.trim() || !newTaskWbsId) return;

    const { parent: parentWbs, discStart, discEnd } = getDiscBounds(newTaskWbsId);
    if (newTaskStartDate && newTaskEndDate && newTaskEndDate < newTaskStartDate) {
      return showError('Task End Date cannot be earlier than Task Start Date');
    }
    if (discStart && newTaskStartDate && newTaskStartDate < discStart) {
      return showError(`Task Start Date (${newTaskStartDate}) must be within discipline "${parentWbs?.wbs_name}" start date (${discStart})`);
    }
    if (discEnd && newTaskEndDate && newTaskEndDate > discEnd) {
      return showError(`Task End Date (${newTaskEndDate}) cannot exceed discipline "${parentWbs?.wbs_name}" end date (${discEnd})`);
    }
    const cost = isDisciplineOnly ? Number(newTaskLabourCost || 0) : (Number(newTaskLabourCost || 0) + Number(newTaskMaterialCost || 0));
    if (cost < 0) {
      return showError('Task budget cannot be negative');
    }
    const { discBudget, pendingBudget } = getDisciplinePendingBudget(newTaskWbsId);
    if (discBudget > 0 && cost > pendingBudget + 0.01) {
      return showError(
        `Task budget (${curSym} ${cost.toLocaleString(undefined, { minimumFractionDigits: 2 })}) cannot exceed discipline "${parentWbs?.wbs_name}" pending cost (${curSym} ${pendingBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })})`
      );
    }

    const newTask = {
      id: undefined,
      planning_wbs_id: Number(newTaskWbsId),
      wbs_name: parentWbs?.wbs_name || 'WBS',
      task_name: newTaskName.trim(),
      task_code: newTaskCode.trim() || `TSK-${tasksList.length + 1}`,
      priority: newTaskPriority,
      start_date: newTaskStartDate || null,
      end_date: newTaskEndDate || null,
      duration: newTaskDuration,
      baseline_start: newTaskStartDate || null,
      baseline_end: newTaskEndDate || null,
      baseline_duration: newTaskDuration,
      planned_hours: newTaskHours,
      budget_amount: cost,
      planned_labour_cost: Number(newTaskLabourCost || 0),
      planned_material_cost: Number(newTaskMaterialCost || 0),
      planned_other_cost: 0,
      manually_adjusted: 0,
      status: 'pending',
    };

    onUpdateTasksList([...tasksList, newTask]);
    setIsAddModalOpen(false);
    setNewTaskName('');
    setNewTaskCode('');
  };

  // Summary Metrics calculations
  const totalTasksCount = tasksList.length;
  const totalPlannedHoursSum = tasksList.reduce((sum: number, t: any) => sum + Number(t.planned_hours || 0), 0);
  const totalTasksBudgetSum = tasksList.reduce((sum: number, t: any) => {
    const fallbackCost = Number(t.planned_labour_cost || 0) + Number(t.planned_material_cost || 0);
    const cost = t.budget_amount !== undefined && t.budget_amount !== null ? t.budget_amount : fallbackCost;
    return sum + Number(cost || 0);
  }, 0);
  const totalDisciplineBudgetSum = wbsList.reduce(
    (sum: number, w: any) => sum + Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0),
    0
  );
  const budgetVariance = Math.abs(totalDisciplineBudgetSum - totalTasksBudgetSum);
  const isBudgetBalanced = tasksList.length === 0 || budgetVariance < 1.0;
  const totalTaskDaysSum = filteredTasks.reduce((sum: number, t: any) => sum + Number(t.duration || 0), 0);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ── TOOLBAR & FILTER BAR ─────────────────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: '1.25rem 1.5rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '1.5rem', flexWrap: 'wrap' }}>
          <div>
            <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
              <Briefcase size={20} color="var(--accent-primary)" />
              Task Execution Planning ({totalTasksCount} Tasks)
            </h3>
            <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
              Configure task dates, duration, planned hours, and cost allocations synced from discipline packages.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <Filter size={15} color="var(--text-muted)" />
            <select
              className="form-select"
              value={selectedWbsFilter}
              onChange={(e) => setSelectedWbsFilter(e.target.value)}
              style={{ fontSize: '0.82rem', minWidth: '180px' }}
            >
              <option value="all">All Disciplines ({tasksList.length})</option>
              {wbsList.map((w: any) => (
                <option key={w.id} value={String(w.id)}>
                  {w.wbs_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        {!isReadOnly && (
          <Button
            variant="primary"
            onClick={handleOpenAddModal}
            disabled={wbsList.length === 0}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}
          >
            <Plus size={16} /> Add Task
          </Button>
        )}
      </div>

      {/* ── 4 KPI SUMMARY CARDS ───────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Tasks Planned
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            {totalTasksCount} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Tasks</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Across {wbsList.length} disciplines
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Total Planned Hours
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.25rem' }}>
            {totalPlannedHoursSum.toLocaleString()} <span style={{ fontSize: '0.85rem', fontWeight: 500 }}>hrs</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Estimated workforce capacity
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Tasks Execution Budget
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: isBudgetBalanced ? 'var(--success)' : 'var(--warning)', marginTop: '0.25rem' }}>
            {curSym} {totalTasksBudgetSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Discipline Budget: {curSym} {totalDisciplineBudgetSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Budget Limit Check
          </div>
          <div style={{ fontSize: '1.1rem', fontWeight: 800, marginTop: '0.35rem' }}>
            {totalTasksBudgetSum <= totalDisciplineBudgetSum + 0.01 ? (
              <span style={{ color: '#10b981', display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                <Sparkles size={16} /> Within Discipline Budget
              </span>
            ) : (
              <span style={{ color: '#dc2626' }}>
                Exceeds by {curSym} {(totalTasksBudgetSum - totalDisciplineBudgetSum).toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </span>
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            {totalTasksBudgetSum <= totalDisciplineBudgetSum + 0.01 ? 'Tasks total ≤ Discipline total' : 'Tasks total must not exceed Discipline total'}
          </div>
        </div>
      </div>

      {/* ── TASKS TABLE ──────────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: '0', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
              <th style={{ padding: '0.85rem 1rem' }}>Task Name & Code</th>
              <th style={{ padding: '0.85rem 1rem' }}>Parent Discipline</th>
              <th style={{ padding: '0.85rem 1rem' }}>Priority</th>
              <th style={{ padding: '0.85rem 1rem' }}>Baseline Schedule</th>
              <th style={{ padding: '0.85rem 1rem' }}>Current Planned Dates</th>
              <th style={{ padding: '0.85rem 1rem' }}>Working Days</th>
              <th style={{ padding: '0.85rem 1rem' }}>Planned Hours</th>
              {isDisciplineOnly ? (
                <th style={{ padding: '0.85rem 1rem' }}>Task Budget / Cost</th>
              ) : (
                <>
                  <th style={{ padding: '0.85rem 1rem' }}>Labour Cost</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Material Cost</th>
                </>
              )}
              {!isReadOnly && <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {filteredTasks.map((task: any, idx: number) => {
              const isEditing = editingTaskId === task.id;
              const parentWbs = wbsList.find((w: any) => w.id === task.planning_wbs_id);

              return (
                <tr
                  key={task.id || idx}
                  style={{
                    borderBottom: '1px solid var(--border-color)',
                    background: isEditing ? 'rgba(59, 130, 246, 0.05)' : 'transparent',
                  }}
                >
                  {/* Task Name & Code */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <input
                          type="text"
                          className="form-input"
                          value={editForm.task_name || ''}
                          onChange={(e) => setEditForm({ ...editForm, task_name: e.target.value })}
                          style={{ fontSize: '0.85rem', padding: '0.3rem 0.5rem' }}
                        />
                        <input
                          type="text"
                          className="form-input"
                          placeholder="Task Code"
                          value={editForm.task_code || ''}
                          onChange={(e) => setEditForm({ ...editForm, task_code: e.target.value })}
                          style={{ fontSize: '0.75rem', padding: '0.2rem 0.4rem' }}
                        />
                      </div>
                    ) : (
                      <div>
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                          {task.task_name}
                          {task.manually_adjusted ? (
                            <span title="Manually Adjusted" style={{ color: 'var(--accent-primary)', fontSize: '0.7rem' }}>
                              ⚡
                            </span>
                          ) : null}
                        </div>
                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{task.task_code || `TSK-${idx + 1}`}</div>
                      </div>
                    )}
                  </td>

                  {/* Parent WBS */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <select
                        className="form-select"
                        value={editForm.planning_wbs_id}
                        onChange={(e) => setEditForm({ ...editForm, planning_wbs_id: Number(e.target.value) })}
                        style={{ fontSize: '0.8rem', padding: '0.25rem 0.4rem' }}
                      >
                        {wbsList.map((w: any) => (
                          <option key={w.id} value={w.id}>
                            {w.wbs_name}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <Badge variant="neutral">{task.wbs_name || parentWbs?.wbs_name || 'WBS'}</Badge>
                    )}
                  </td>

                  {/* Priority */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <select
                        className="form-select"
                        value={editForm.priority || 'medium'}
                        onChange={(e: any) => setEditForm({ ...editForm, priority: e.target.value })}
                        style={{ fontSize: '0.8rem', padding: '0.25rem 0.4rem' }}
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    ) : (
                      <Badge
                        variant={
                          task.priority === 'critical'
                            ? 'danger'
                            : task.priority === 'high'
                              ? 'warning'
                              : task.priority === 'low'
                                ? 'neutral'
                                : 'info'
                        }
                      >
                        {task.priority?.toUpperCase() || 'MEDIUM'}
                      </Badge>
                    )}
                  </td>

                  {/* Baseline Dates */}
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                    <div>{task.baseline_start ? String(task.baseline_start).split('T')[0] : 'N/A'}</div>
                    <div>→ {task.baseline_end ? String(task.baseline_end).split('T')[0] : 'N/A'}</div>
                  </td>

                  {/* Current Planned Dates */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        <input
                          type="date"
                          className="form-input"
                          min={getDiscBounds(editForm.planning_wbs_id).discStart || undefined}
                          max={getDiscBounds(editForm.planning_wbs_id).discEnd || undefined}
                          value={editForm.start_date ? String(editForm.start_date).split('T')[0] : ''}
                          onChange={(e) => {
                            const s = e.target.value;
                            const eStr = editForm.end_date ? String(editForm.end_date).split('T')[0] : '';
                            const dur = calculateWorkingDays6(s, eStr);
                            setEditForm({ ...editForm, start_date: s, duration: dur, planned_hours: dur * 8, manually_adjusted: 1 });
                          }}
                          style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem' }}
                        />
                        <input
                          type="date"
                          className="form-input"
                          min={(editForm.start_date ? String(editForm.start_date).split('T')[0] : '') || getDiscBounds(editForm.planning_wbs_id).discStart || undefined}
                          max={getDiscBounds(editForm.planning_wbs_id).discEnd || undefined}
                          value={editForm.end_date ? String(editForm.end_date).split('T')[0] : ''}
                          onChange={(e) => {
                            const end = e.target.value;
                            const sStr = editForm.start_date ? String(editForm.start_date).split('T')[0] : '';
                            const dur = calculateWorkingDays6(sStr, end);
                            setEditForm({ ...editForm, end_date: end, duration: dur, planned_hours: dur * 8, manually_adjusted: 1 });
                          }}
                          style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem' }}
                        />
                      </div>
                    ) : (
                      <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                        <div>{task.start_date ? String(task.start_date).split('T')[0] : 'TBD'}</div>
                        <div style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                          → {task.end_date ? String(task.end_date).split('T')[0] : 'TBD'}
                        </div>
                      </div>
                    )}
                  </td>

                  {/* Working Days Duration */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <input
                        type="number"
                        className="form-input"
                        value={editForm.duration || 1}
                        onChange={(e) => setEditForm({ ...editForm, duration: Number(e.target.value) })}
                        style={{ width: '60px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                      />
                    ) : (
                      <Badge variant="info">{task.duration || 1} Days</Badge>
                    )}
                  </td>

                  {/* Planned Hours */}
                  <td style={{ padding: '0.85rem 1rem' }}>
                    {isEditing ? (
                      <input
                        type="number"
                        className="form-input"
                        value={editForm.planned_hours || 0}
                        onChange={(e) => setEditForm({ ...editForm, planned_hours: Number(e.target.value) })}
                        style={{ width: '65px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                      />
                    ) : (
                      <span>{task.planned_hours || 0} hrs</span>
                    )}
                  </td>

                  {/* Cost Columns */}
                  {isDisciplineOnly ? (
                    <td style={{ padding: '0.85rem 1rem' }}>
                      {isEditing ? (
                        <input
                          type="number"
                          className="form-input"
                          value={editForm.planned_labour_cost ?? editForm.budget_amount ?? 0}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            setEditForm({ ...editForm, planned_labour_cost: val, budget_amount: val });
                          }}
                          style={{ width: '90px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, color: 'var(--success)' }}>
                          {curSym} {Number(task.planned_labour_cost || task.budget_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>
                  ) : (
                    <>
                      {/* Labour Cost */}
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                        {isEditing ? (
                          <input
                            type="number"
                            className="form-input"
                            value={editForm.planned_labour_cost || 0}
                            onChange={(e) => setEditForm({ ...editForm, planned_labour_cost: Number(e.target.value) })}
                            style={{ width: '80px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                          />
                        ) : (
                          `${curSym} ${Number(task.planned_labour_cost || 0).toLocaleString()}`
                        )}
                      </td>

                      {/* Material Cost */}
                      <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                        {isEditing ? (
                          <input
                            type="number"
                            className="form-input"
                            value={editForm.planned_material_cost || 0}
                            onChange={(e) => setEditForm({ ...editForm, planned_material_cost: Number(e.target.value) })}
                            style={{ width: '80px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                          />
                        ) : (
                          `${curSym} ${Number(task.planned_material_cost || 0).toLocaleString()}`
                        )}
                      </td>
                    </>
                  )}

                  {/* Actions */}
                  {!isReadOnly && (
                    <td style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end' }}>
                          <Button variant="primary" onClick={handleSaveEdit} style={{ padding: '0.3rem 0.5rem' }}>
                            <Save size={13} />
                          </Button>
                          <Button variant="secondary" onClick={handleCancelEdit} style={{ padding: '0.3rem 0.5rem' }}>
                            <X size={13} />
                          </Button>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', gap: '0.3rem', justifyContent: 'flex-end' }}>
                          <Button variant="secondary" onClick={() => handleStartEdit(task)} style={{ padding: '0.3rem 0.5rem' }}>
                            <Edit2 size={13} />
                          </Button>
                          <Button
                            variant="secondary"
                            onClick={() => handleDeleteTask(task.id)}
                            style={{ padding: '0.3rem 0.5rem', color: 'var(--danger)' }}
                          >
                            <Trash2 size={13} />
                          </Button>
                        </div>
                      )}
                    </td>
                  )}
                </tr>
              );
            })}
            {filteredTasks.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No tasks found under this filter. Click "Add Task" to create one.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-color)', fontWeight: 700 }}>
              <td colSpan={5} style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                Total Filtered Tasks Schedule & Budget:
              </td>
              <td style={{ padding: '0.85rem 1rem' }}>
                <Badge variant="info">{totalTaskDaysSum} Days Total</Badge>
              </td>
              <td style={{ padding: '0.85rem 1rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                {filteredTasks.reduce((s: number, t: any) => s + Number(t.planned_hours || 0), 0).toLocaleString()} hrs
              </td>
              {isDisciplineOnly ? (
                <td style={{ padding: '0.85rem 1rem', color: isBudgetBalanced ? 'var(--success)' : 'var(--warning)', fontSize: '0.98rem' }}>
                  {curSym} {filteredTasks.reduce((s: number, t: any) => s + Number(t.budget_amount ?? (t.planned_labour_cost || 0)), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </td>
              ) : (
                <>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                    {curSym} {filteredTasks.reduce((s: number, t: any) => s + Number(t.planned_labour_cost || 0), 0).toLocaleString()}
                  </td>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                    {curSym} {filteredTasks.reduce((s: number, t: any) => s + Number(t.planned_material_cost || 0), 0).toLocaleString()}
                  </td>
                </>
              )}
              {!isReadOnly && <td></td>}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ── ADD TASK MODAL ───────────────────────────────────────────── */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add Planning Task">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">Parent Discipline *</label>
            <select
              className="form-select"
              value={newTaskWbsId}
              onChange={(e) => handleWbsChangeInAdd(Number(e.target.value))}
            >
              {wbsList.map((w: any) => {
                const b = Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0);
                return (
                  <option key={w.id} value={w.id}>
                    {w.wbs_name} ({w.wbs_code || `WBS-${w.id}`}) — Budget: {curSym} {b.toLocaleString()}
                  </option>
                );
              })}
            </select>
            {(() => {
              const selectedParent = wbsList.find((w: any) => w.id === Number(newTaskWbsId));
              const parentBudget = Number(selectedParent?.budget_amount || (Number(selectedParent?.planned_quantity || 1) * Number(selectedParent?.rate || 0)) || 0);
              return (
                <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
                  Discipline Total Budget: <strong style={{ color: 'var(--accent-primary)' }}>{curSym} {parentBudget.toLocaleString()}</strong>. Task budget auto-populated below.
                </div>
              );
            })()}
          </div>

          <div>
            <label className="form-label">Task Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g., Trench excavation & surface clearing"
              value={newTaskName}
              onChange={(e) => setNewTaskName(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Task Code</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g., TSK-01"
                value={newTaskCode}
                onChange={(e) => setNewTaskCode(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Priority Level</label>
              <select
                className="form-select"
                value={newTaskPriority}
                onChange={(e: any) => setNewTaskPriority(e.target.value)}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Start Date</label>
              <input
                type="date"
                className="form-input"
                min={getDiscBounds(newTaskWbsId).discStart || undefined}
                max={getDiscBounds(newTaskWbsId).discEnd || undefined}
                value={newTaskStartDate}
                onChange={(e) => {
                  const s = e.target.value;
                  setNewTaskStartDate(s);
                  const dur = calculateWorkingDays6(s, newTaskEndDate);
                  setNewTaskDuration(dur);
                  setNewTaskHours(dur * 8);
                }}
              />
            </div>
            <div>
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-input"
                min={newTaskStartDate || getDiscBounds(newTaskWbsId).discStart || undefined}
                max={getDiscBounds(newTaskWbsId).discEnd || undefined}
                value={newTaskEndDate}
                onChange={(e) => {
                  const end = e.target.value;
                  setNewTaskEndDate(end);
                  const dur = calculateWorkingDays6(newTaskStartDate, end);
                  setNewTaskDuration(dur);
                  setNewTaskHours(dur * 8);
                }}
              />
            </div>
            <div>
              <label className="form-label">Working Days (6-Day Week)</label>
              <input
                type="number"
                min="1"
                className="form-input"
                value={newTaskDuration}
                onChange={(e) => {
                  const dur = Math.max(1, Number(e.target.value));
                  setNewTaskDuration(dur);
                  const newEnd = calculateEndDate6(newTaskStartDate, dur);
                  if (newEnd) setNewTaskEndDate(newEnd);
                  setNewTaskHours(dur * 8);
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isDisciplineOnly ? '1fr 1fr' : '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Planned Working Hours</label>
              <input
                type="number"
                min="0"
                className="form-input"
                value={newTaskHours}
                onChange={(e) => setNewTaskHours(Number(e.target.value))}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Default: 8 hrs / day</span>
            </div>

            {isDisciplineOnly ? (
              <div>
                <label className="form-label">Task Budget / Cost ({curSym}) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={newTaskLabourCost}
                  onChange={(e) => setNewTaskLabourCost(Number(e.target.value))}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)' }}>
                  Discipline Pending Cost: {curSym} {getDisciplinePendingBudget(newTaskWbsId).pendingBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            ) : (
              <>
                <div>
                  <label className="form-label">Labour Cost ({curSym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    value={newTaskLabourCost}
                    onChange={(e) => setNewTaskLabourCost(Number(e.target.value))}
                  />
                </div>
                <div>
                  <label className="form-label">Material Cost ({curSym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    value={newTaskMaterialCost}
                    onChange={(e) => setNewTaskMaterialCost(Number(e.target.value))}
                  />
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreateTask}>
              Create Task
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── EDIT TASK MODAL ─────────────────────────────────────────── */}
      <Modal isOpen={isEditModalOpen} onClose={handleCancelEdit} title={`Edit Planning Task: ${editForm.task_name || 'Task'}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">Parent Discipline *</label>
            <select
              className="form-select"
              value={editForm.planning_wbs_id}
              onChange={(e) => {
                const wId = Number(e.target.value);
                const parent = wbsList.find((w: any) => w.id === wId);
                const autoBudget = autoFetchBudgetForDiscipline(wId, editForm.id);
                const dStart = parent?.start_date ? String(parent.start_date).split('T')[0] : editForm.start_date;
                const dEnd = parent?.end_date ? String(parent.end_date).split('T')[0] : editForm.end_date;
                const dDur = calculateWorkingDays6(dStart, dEnd);
                setEditForm({
                  ...editForm,
                  planning_wbs_id: wId,
                  wbs_name: parent?.wbs_name || editForm.wbs_name,
                  start_date: dStart,
                  end_date: dEnd,
                  duration: dDur,
                  planned_hours: dDur * 8,
                  budget_amount: editForm.budget_amount || autoBudget,
                  planned_labour_cost: editForm.planned_labour_cost || autoBudget,
                });
              }}
            >
              {wbsList.map((w: any) => {
                const b = Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0);
                return (
                  <option key={w.id} value={w.id}>
                    {w.wbs_name} ({w.wbs_code || `WBS-${w.id}`}) — Budget: {curSym} {b.toLocaleString()}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label className="form-label">Task Name *</label>
            <input
              type="text"
              className="form-input"
              value={editForm.task_name || ''}
              onChange={(e) => setEditForm({ ...editForm, task_name: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Task Code</label>
              <input
                type="text"
                className="form-input"
                value={editForm.task_code || ''}
                onChange={(e) => setEditForm({ ...editForm, task_code: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Priority Level</label>
              <select
                className="form-select"
                value={editForm.priority || 'medium'}
                onChange={(e: any) => setEditForm({ ...editForm, priority: e.target.value })}
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="critical">Critical</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Start Date</label>
              <input
                type="date"
                className="form-input"
                min={getDiscBounds(editForm.planning_wbs_id).discStart || undefined}
                max={getDiscBounds(editForm.planning_wbs_id).discEnd || undefined}
                value={editForm.start_date ? String(editForm.start_date).split('T')[0] : ''}
                onChange={(e) => {
                  const s = e.target.value;
                  const dur = calculateWorkingDays6(s, editForm.end_date);
                  setEditForm({ ...editForm, start_date: s, duration: dur, planned_hours: dur * 8 });
                }}
              />
            </div>
            <div>
              <label className="form-label">End Date</label>
              <input
                type="date"
                className="form-input"
                min={(editForm.start_date ? String(editForm.start_date).split('T')[0] : '') || getDiscBounds(editForm.planning_wbs_id).discStart || undefined}
                max={getDiscBounds(editForm.planning_wbs_id).discEnd || undefined}
                value={editForm.end_date ? String(editForm.end_date).split('T')[0] : ''}
                onChange={(e) => {
                  const end = e.target.value;
                  const dur = calculateWorkingDays6(editForm.start_date, end);
                  setEditForm({ ...editForm, end_date: end, duration: dur, planned_hours: dur * 8 });
                }}
              />
            </div>
            <div>
              <label className="form-label">Working Days (6-Day Week)</label>
              <input
                type="number"
                min="1"
                className="form-input"
                value={editForm.duration || 1}
                onChange={(e) => {
                  const dur = Math.max(1, Number(e.target.value));
                  const { discEnd } = getDiscBounds(editForm.planning_wbs_id);
                  let newEnd = calculateEndDate6(editForm.start_date, dur) || editForm.end_date;
                  let finalDur = dur;
                  if (discEnd && newEnd && newEnd > discEnd) {
                    newEnd = discEnd;
                    finalDur = calculateWorkingDays6(editForm.start_date, discEnd);
                  }
                  setEditForm({ ...editForm, duration: finalDur, end_date: newEnd, planned_hours: finalDur * 8 });
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: isDisciplineOnly ? '1fr 1fr' : '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Planned Working Hours</label>
              <input
                type="number"
                min="0"
                className="form-input"
                value={editForm.planned_hours || 0}
                onChange={(e) => setEditForm({ ...editForm, planned_hours: Number(e.target.value) })}
              />
              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>Calculated as {editForm.duration || 1}d × 8 hrs/day</span>
            </div>

            {isDisciplineOnly ? (
              <div>
                <label className="form-label">Task Budget / Cost ({curSym}) *</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={editForm.budget_amount ?? (editForm.planned_labour_cost || 0)}
                  onChange={(e) => {
                    const cost = Number(e.target.value);
                    setEditForm({ ...editForm, budget_amount: cost, planned_labour_cost: cost });
                  }}
                />
                <span style={{ fontSize: '0.72rem', color: 'var(--accent-primary)' }}>
                  Discipline Pending Cost: {curSym} {getDisciplinePendingBudget(editForm.planning_wbs_id, editingTaskId).pendingBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                </span>
              </div>
            ) : (
              <>
                <div>
                  <label className="form-label">Labour Cost ({curSym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    value={editForm.planned_labour_cost || 0}
                    onChange={(e) => setEditForm({ ...editForm, planned_labour_cost: Number(e.target.value) })}
                  />
                </div>
                <div>
                  <label className="form-label">Material Cost ({curSym})</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    className="form-input"
                    value={editForm.planned_material_cost || 0}
                    onChange={(e) => setEditForm({ ...editForm, planned_material_cost: Number(e.target.value) })}
                  />
                </div>
              </>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={handleCancelEdit}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveEdit}>
              Save Task Changes
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
