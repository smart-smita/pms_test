import React, { useState } from 'react';
import {
  Layers,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  Clock,
  DollarSign,
  ChevronDown,
  ChevronRight,
  Save,
  X,
  Briefcase,
  Package,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { useConfirm } from '../../context/ConfirmationContext';
import { useModuleFilter } from '../../context/ModuleFilterContext';
import { useWorkCategory } from '../../context/WorkCategoryContext';
import { showError } from '../../utils/toast';

interface PlanningWbsTabProps {
  planning: any;
  onUpdateWbsList: (updatedWbs: any[], updatedTasks?: any[]) => void;
  isReadOnly?: boolean;
}

export const PlanningWbsTab: React.FC<PlanningWbsTabProps> = ({
  planning,
  onUpdateWbsList,
  isReadOnly = false,
}) => {
  const wbsList = planning.wbs || [];
  const tasksList = planning.tasks || [];
  const labourList = planning.labour || [];
  const materialList = planning.materials || [];

  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();

  const isDisciplineOnly =
    planning.quotation_type === 'discipline' ||
    planning.module_type === 'discipline' ||
    moduleFilter === 'discipline' ||
    clientModuleConfiguration === 'discipline_only';

  const curSym = planning.currency_symbol || planning.currency_code || 'AED';
  const minQuoteDate = planning.quotation_date
    ? String(planning.quotation_date).split('T')[0]
    : planning.created_at
    ? String(planning.created_at).split('T')[0]
    : '';

  const [expandedWbs, setExpandedWbs] = useState<Record<number, boolean>>({});
  const [editingWbsId, setEditingWbsId] = useState<number | null>(null);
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
      curr.setDate(curr.getDate() + 1); // skip Sunday if start falls on Sunday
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

  // Add WBS Modal state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newWbsName, setNewWbsName] = useState('');
  const [newWbsCode, setNewWbsCode] = useState('');
  const [newWbsType, setNewWbsType] = useState<'labour' | 'material' | 'both' | 'discipline'>('discipline');
  const [newWbsStartDate, setNewWbsStartDate] = useState(planning.start_date || '');
  const [newWbsEndDate, setNewWbsEndDate] = useState(planning.end_date || '');
  const [newWbsDuration, setNewWbsDuration] = useState(5);
  const [newWbsQty, setNewWbsQty] = useState(1);
  const [newWbsUnit, setNewWbsUnit] = useState('Sets');
  const [newWbsRate, setNewWbsRate] = useState(0);
  const [newWbsBudget, setNewWbsBudget] = useState(0);

  const toggleExpand = (id: number) => {
    setExpandedWbs((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleStartEdit = (wbs: any) => {
    if (isReadOnly) return;
    setEditingWbsId(wbs.id);
    const start = wbs.start_date ? String(wbs.start_date).split('T')[0] : '';
    const end = wbs.end_date ? String(wbs.end_date).split('T')[0] : '';
    const dur = wbs.duration || calculateWorkingDays6(start, end);
    const plannedHours = wbs.planned_hours || (dur * 8);
    const qty = Number(wbs.planned_quantity || 1);
    const rate = Number(wbs.rate || 0);
    const budget = Number(wbs.budget_amount || (qty * rate) || 0);

    setEditForm({
      ...wbs,
      wbs_type: wbs.wbs_type || 'discipline',
      start_date: start,
      end_date: end,
      duration: dur,
      planned_hours: plannedHours,
      planned_quantity: qty,
      unit: wbs.unit || 'Sets',
      rate: rate,
      budget_amount: budget,
    });
    setIsEditModalOpen(true);
  };

  const handleSaveEdit = () => {
    if (!editingWbsId) return;
    const sDate = editForm.start_date ? String(editForm.start_date).split('T')[0] : '';
    const eDate = editForm.end_date ? String(editForm.end_date).split('T')[0] : '';
    if (!sDate || !eDate) {
      return showError('Planned Start Date and Planned End Date are required');
    }
    if (minQuoteDate && sDate < minQuoteDate) {
      return showError(`Planned Start Date (${sDate}) cannot be earlier than Quotation Date (${minQuoteDate})`);
    }
    if (eDate <= sDate) {
      return showError('Planned End Date must be strictly greater than Planned Start Date');
    }
    const dur = calculateWorkingDays6(sDate, eDate);
    const plannedHours = Number(editForm.planned_hours || 0) > 0 ? Number(editForm.planned_hours) : dur * 8;
    const finalBudget = Number(editForm.budget_amount || (Number(editForm.planned_quantity || 1) * Number(editForm.rate || 0)) || 0);
    if (finalBudget < 0) {
      return showError('Discipline Budget Amount cannot be negative');
    }
    const finalEditForm = {
      ...editForm,
      start_date: sDate,
      end_date: eDate,
      duration: dur,
      planned_hours: plannedHours,
      budget_amount: finalBudget,
    };
    const updated = wbsList.map((w: any) => (w.id === editingWbsId ? { ...finalEditForm } : w));

    // Synchronize or automatically add child tasks under this discipline
    const existingChildTasks = tasksList.filter((t: any) => t.planning_wbs_id === editingWbsId);
    let updatedTasks: any[];

    if (existingChildTasks.length === 0) {
      // Automatically add an execution task under this discipline with calculated working days and planned hours (8h/d)!
      const newTask = {
        planning_wbs_id: editingWbsId,
        wbs_name: finalEditForm.wbs_name || 'Discipline',
        task_name: `Execute ${finalEditForm.wbs_name || 'Discipline Work'}`,
        task_code: `TSK-${finalEditForm.wbs_code || editingWbsId}-01`,
        priority: 'medium',
        status: 'pending',
        start_date: finalEditForm.start_date,
        end_date: finalEditForm.end_date,
        duration: dur,
        planned_hours: plannedHours,
        budget_amount: Number(finalEditForm.budget_amount || (Number(finalEditForm.planned_quantity || 1) * Number(finalEditForm.rate || 0)) || 0),
        planned_labour_cost: Number(finalEditForm.budget_amount || (Number(finalEditForm.planned_quantity || 1) * Number(finalEditForm.rate || 0)) || 0),
        planned_material_cost: 0,
        planned_other_cost: 0,
      };
      updatedTasks = [...tasksList, newTask];
    } else {
      // Synchronize existing child tasks to match discipline's new dates, duration & 8h/day planned hours
      updatedTasks = tasksList.map((t: any) => {
        if (t.planning_wbs_id === editingWbsId) {
          return {
            ...t,
            start_date: finalEditForm.start_date,
            end_date: finalEditForm.end_date,
            duration: dur,
            planned_hours: plannedHours,
            budget_amount: t.budget_amount !== undefined && t.budget_amount !== null ? t.budget_amount : finalEditForm.budget_amount,
          };
        }
        return t;
      });
    }

    onUpdateWbsList(updated, updatedTasks);
    setEditingWbsId(null);
    setIsEditModalOpen(false);
  };

  const handleCancelEdit = () => {
    setEditingWbsId(null);
    setIsEditModalOpen(false);
  };

  const { confirm } = useConfirm();

  const handleDeleteWbs = async (id: number) => {
    if (isReadOnly) return;
    const isConfirmed = await confirm({
      title: 'Remove Discipline',
      message: 'Are you sure you want to remove this discipline? Its child tasks will also be removed.',
      confirmText: 'Remove Discipline',
      type: 'danger',
    });
    if (isConfirmed) {
      const updated = wbsList.filter((w: any) => w.id !== id);
      onUpdateWbsList(updated);
    }
  };

  const handleCreateWbs = () => {
    if (!newWbsName.trim()) return;
    if (minQuoteDate && newWbsStartDate && newWbsStartDate < minQuoteDate) {
      return showError(`Planned Start Date (${newWbsStartDate}) cannot be earlier than Quotation Date (${minQuoteDate})`);
    }
    if (newWbsStartDate && newWbsEndDate && newWbsEndDate <= newWbsStartDate) {
      return showError('Planned End Date must be strictly greater than Planned Start Date');
    }

    const dur = calculateWorkingDays6(newWbsStartDate, newWbsEndDate);
    const plannedHours = dur * 8;
    const budget = Number(newWbsBudget || (newWbsQty * newWbsRate) || 0);
    const newWbs = {
      id: undefined, // newly created
      wbs_name: newWbsName.trim(),
      wbs_code: newWbsCode.trim() || `WBS-${wbsList.length + 1}`,
      wbs_type: newWbsType,
      unit: newWbsUnit || (newWbsType === 'material' ? 'Nos' : 'Sets'),
      planned_quantity: Number(newWbsQty || 1),
      rate: Number(newWbsRate || (newWbsBudget / (newWbsQty || 1)) || 0),
      budget_amount: budget,
      planned_hours: newWbsType === 'material' ? 0 : plannedHours,
      planned_labour_cost: newWbsType === 'material' ? 0 : budget,
      planned_material_cost: newWbsType === 'material' ? budget : 0,
      planned_other_cost: 0,
      start_date: newWbsStartDate || null,
      end_date: newWbsEndDate || null,
      duration: dur,
      baseline_start: newWbsStartDate || null,
      baseline_end: newWbsEndDate || null,
      baseline_duration: dur,
    };

    onUpdateWbsList([...wbsList, newWbs]);
    setIsAddModalOpen(false);
    setNewWbsName('');
    setNewWbsCode('');
    setNewWbsBudget(0);
    setNewWbsRate(0);
  };

  // Summary Metrics calculations
  const totalDisciplinesCount = wbsList.length;
  const totalDisciplineBudgetSum = wbsList.reduce(
    (sum: number, w: any) => sum + Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0),
    0
  );
  const totalWorkingDaysSum = wbsList.reduce((sum: number, w: any) => sum + Number(w.duration || 0), 0);

  // Overall timeline bounds
  const validStartDates = wbsList.map((w: any) => w.start_date).filter(Boolean).sort();
  const validEndDates = wbsList.map((w: any) => w.end_date).filter(Boolean).sort();
  const overallEarliestStart = validStartDates[0] ? String(validStartDates[0]).split('T')[0] : 'TBD';
  const overallLatestEnd = validEndDates[validEndDates.length - 1] ? String(validEndDates[validEndDates.length - 1]).split('T')[0] : 'TBD';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ── TOOLBAR & KPI SUMMARY ────────────────────────────────────── */}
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
        <div>
          <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '0.5rem', color: 'var(--text-primary)' }}>
            <Layers size={20} color="var(--accent-primary)" />
            Discipline Planning & Work Packages ({totalDisciplinesCount} Disciplines)
          </h3>
          <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
            Configure working start & end dates, duration, quantities, rates, and turnkey discipline budgets.
          </p>
        </div>

        {!isReadOnly && (
          <Button
            variant="primary"
            onClick={() => setIsAddModalOpen(true)}
            style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.85rem', fontWeight: 600 }}
          >
            <Plus size={16} /> Add Discipline
          </Button>
        )}
      </div>

      {/* ── 3 KPI SUMMARY CARDS ───────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '1rem' }}>
        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Disciplines Configured
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            {totalDisciplinesCount} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-secondary)' }}>Packages</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            {tasksList.length} total child tasks linked
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Working Schedule Window
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--accent-primary)', marginTop: '0.25rem' }}>
            {overallEarliestStart} → {overallLatestEnd}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Cumulative duration: {totalWorkingDaysSum} working days
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderRadius: '10px' }}>
          <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', fontWeight: 600, textTransform: 'uppercase' }}>
            Total Discipline Budget
          </div>
          <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--success)', marginTop: '0.25rem' }}>
            {curSym} {totalDisciplineBudgetSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
            Matches quotation subtotal basis
          </div>
        </div>
      </div>

      {/* ── DISCIPLINE TABLE ────────────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: '0', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem', textAlign: 'left' }}>
          <thead>
            <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-secondary)' }}>
              <th style={{ padding: '0.85rem 1rem', width: '40px' }}></th>
              <th style={{ padding: '0.85rem 1rem' }}>Discipline Name & Code</th>
              <th style={{ padding: '0.85rem 1rem' }}>Type</th>
              <th style={{ padding: '0.85rem 1rem' }}>Baseline Dates</th>
              <th style={{ padding: '0.85rem 1rem' }}>Current Planned Dates</th>
              <th style={{ padding: '0.85rem 1rem' }}>Working Days & Hours</th>
              {isDisciplineOnly ? (
                <>
                  <th style={{ padding: '0.85rem 1rem' }}>Planned Qty & Unit</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Unit Rate</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Discipline Budget</th>
                </>
              ) : (
                <>
                  <th style={{ padding: '0.85rem 1rem' }}>Labour Cost</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Material Cost</th>
                  <th style={{ padding: '0.85rem 1rem' }}>Total Budget</th>
                </>
              )}
              {!isReadOnly && <th style={{ padding: '0.85rem 1rem', textAlign: 'right' }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {wbsList.map((wbs: any, idx: number) => {
              const isEditing = editingWbsId === wbs.id;
              const isExpanded = !!expandedWbs[wbs.id];
              const childTasks = tasksList.filter((t: any) => t.planning_wbs_id === wbs.id);
              const childLabour = labourList.filter((l: any) => l.planning_wbs_id === wbs.id);
              const childMaterials = materialList.filter((m: any) => m.planning_wbs_id === wbs.id);

              return (
                <React.Fragment key={wbs.id || idx}>
                  <tr
                    style={{
                      borderBottom: '1px solid var(--border-color)',
                      background: isEditing ? 'rgba(59, 130, 246, 0.05)' : 'transparent',
                    }}
                  >
                    {/* Expand toggle */}
                    <td style={{ padding: '0.85rem 0.5rem 0.85rem 1rem', textAlign: 'center' }}>
                      <button
                        onClick={() => toggleExpand(wbs.id)}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-secondary)' }}
                      >
                        {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                      </button>
                    </td>

                    {/* WBS Name & Code */}
                    <td style={{ padding: '0.85rem 1rem' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          <input
                            type="text"
                            className="form-input"
                            value={editForm.wbs_name || ''}
                            onChange={(e) => setEditForm({ ...editForm, wbs_name: e.target.value })}
                            style={{ fontSize: '0.85rem', padding: '0.3rem 0.5rem' }}
                          />
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Discipline Code"
                            value={editForm.wbs_code || ''}
                            onChange={(e) => setEditForm({ ...editForm, wbs_code: e.target.value })}
                            style={{ fontSize: '0.75rem', padding: '0.2rem 0.4rem' }}
                          />
                        </div>
                      ) : (
                        <div>
                          <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{wbs.wbs_name}</span>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{wbs.wbs_code || `WBS-${idx + 1}`}</div>
                        </div>
                      )}
                    </td>

                    {/* Type */}
                    <td style={{ padding: '0.85rem 1rem' }}>
                      <Badge variant={wbs.wbs_type === 'material' ? 'warning' : wbs.wbs_type === 'both' ? 'info' : 'success'}>
                        {wbs.wbs_type?.toUpperCase()}
                      </Badge>
                    </td>

                    {/* Baseline Dates */}
                    <td style={{ padding: '0.85rem 1rem', color: 'var(--text-muted)', fontSize: '0.8rem' }}>
                      <div>{wbs.baseline_start ? String(wbs.baseline_start).split('T')[0] : 'N/A'}</div>
                      <div>→ {wbs.baseline_end ? String(wbs.baseline_end).split('T')[0] : 'N/A'}</div>
                    </td>

                    {/* Current Planned Dates */}
                    <td style={{ padding: '0.85rem 1rem' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                          <input
                            type="date"
                            className="form-input"
                            value={editForm.start_date ? String(editForm.start_date).split('T')[0] : ''}
                            onChange={(e) => {
                              const sDate = e.target.value;
                              const dur = calculateWorkingDays6(sDate, editForm.end_date);
                              setEditForm({ ...editForm, start_date: sDate, duration: dur, planned_hours: dur * 8 });
                            }}
                            style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem' }}
                          />
                          <input
                            type="date"
                            className="form-input"
                            value={editForm.end_date ? String(editForm.end_date).split('T')[0] : ''}
                            onChange={(e) => {
                              const eDate = e.target.value;
                              const dur = calculateWorkingDays6(editForm.start_date, eDate);
                              setEditForm({ ...editForm, end_date: eDate, duration: dur, planned_hours: dur * 8 });
                            }}
                            style={{ fontSize: '0.78rem', padding: '0.2rem 0.4rem' }}
                          />
                        </div>
                      ) : (
                        <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                          <div>{wbs.start_date ? String(wbs.start_date).split('T')[0] : 'TBD'}</div>
                          <div style={{ color: 'var(--text-secondary)', fontWeight: 400 }}>
                            → {wbs.end_date ? String(wbs.end_date).split('T')[0] : 'TBD'}
                          </div>
                        </div>
                      )}
                    </td>

                    {/* Working Days & Planned Hours Duration */}
                    <td style={{ padding: '0.85rem 1rem' }}>
                      {isEditing ? (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.2rem' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                            <input
                              type="number"
                              className="form-input"
                              min="1"
                              value={editForm.duration || 1}
                              onChange={(e) => {
                                const dur = Math.max(1, Number(e.target.value));
                                const newEnd = calculateEndDate6(editForm.start_date, dur);
                                setEditForm({
                                  ...editForm,
                                  duration: dur,
                                  end_date: newEnd || editForm.end_date,
                                  planned_hours: dur * 8,
                                });
                              }}
                              style={{ width: '65px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                            />
                            <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Days</span>
                          </div>
                          <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                            {(editForm.duration || 1) * 8} hrs (8h/d)
                          </span>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.25rem' }}>
                          <Badge variant="info">
                            {wbs.duration || calculateWorkingDays6(wbs.start_date, wbs.end_date)} Days
                          </Badge>
                          <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                            <Clock size={11} style={{ display: 'inline', marginRight: '3px', verticalAlign: 'middle' }} />
                            {wbs.planned_hours || (wbs.duration || calculateWorkingDays6(wbs.start_date, wbs.end_date)) * 8} hrs
                          </span>
                        </div>
                      )}
                    </td>

                    {/* Cost Columns (Discipline vs Labour/Material) */}
                    {isDisciplineOnly ? (
                      <>
                        <td style={{ padding: '0.85rem 1rem', color: 'var(--text-primary)' }}>
                          {wbs.planned_quantity || 1} {wbs.unit || 'Nos'}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                          {curSym} {Number(wbs.rate || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </td>
                      </>
                    ) : (
                      <>
                        <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                          {curSym} {Number(wbs.planned_labour_cost || 0).toLocaleString()}
                        </td>
                        <td style={{ padding: '0.85rem 1rem', color: 'var(--text-secondary)' }}>
                          {curSym} {Number(wbs.planned_material_cost || 0).toLocaleString()}
                        </td>
                      </>
                    )}

                    {/* Total Budget */}
                    <td style={{ padding: '0.85rem 1rem' }}>
                      {isEditing ? (
                        <input
                          type="number"
                          className="form-input"
                          value={editForm.budget_amount || 0}
                          onChange={(e) => setEditForm({ ...editForm, budget_amount: Number(e.target.value) })}
                          style={{ width: '90px', fontSize: '0.8rem', padding: '0.2rem 0.4rem' }}
                        />
                      ) : (
                        <span style={{ fontWeight: 700, color: 'var(--success)' }}>
                          {curSym} {Number(wbs.budget_amount || (Number(wbs.planned_quantity || 1) * Number(wbs.rate || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>

                    {/* Action Buttons */}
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
                            <Button variant="secondary" onClick={() => handleStartEdit(wbs)} style={{ padding: '0.3rem 0.5rem' }}>
                              <Edit2 size={13} />
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() => handleDeleteWbs(wbs.id)}
                              style={{ padding: '0.3rem 0.5rem', color: 'var(--danger)' }}
                            >
                              <Trash2 size={13} />
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>

                  {/* Expanded child section: Tasks, Labour, Materials preview */}
                  {isExpanded && (
                    <tr style={{ background: 'var(--bg-secondary)', borderBottom: '1px solid var(--border-color)' }}>
                      <td colSpan={10} style={{ padding: '1rem 1.5rem' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                          {/* Child Tasks */}
                          <div>
                            <div style={{ fontWeight: 600, fontSize: '0.82rem', color: 'var(--text-secondary)', marginBottom: '0.4rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                              <Briefcase size={14} color="var(--accent-primary)" /> Tasks ({childTasks.length})
                            </div>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
                              {childTasks.map((t: any) => (
                                <div
                                  key={t.id}
                                  style={{
                                    padding: '0.45rem 0.75rem',
                                    borderRadius: '6px',
                                    background: 'var(--bg-primary)',
                                    border: '1px solid var(--border-color)',
                                    fontSize: '0.8rem',
                                    display: 'flex',
                                    gap: '0.6rem',
                                    alignItems: 'center',
                                  }}
                                >
                                  <strong>{t.task_name}</strong>
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    {t.start_date ? String(t.start_date).split('T')[0] : 'TBD'} → {t.end_date ? String(t.end_date).split('T')[0] : 'TBD'}
                                  </span>
                                  <Badge variant="neutral">{t.duration}d</Badge>
                                </div>
                              ))}
                              {childTasks.length === 0 && (
                                <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>No tasks under this discipline yet.</span>
                              )}
                            </div>
                          </div>

                          {/* Child Labour & Materials summary */}
                          {isDisciplineOnly ? (
                            <div style={{ display: 'flex', gap: '2rem', fontSize: '0.8rem', color: 'var(--text-secondary)', borderTop: '1px dashed var(--border-color)', paddingTop: '0.5rem' }}>
                              <span>Rate: <strong>{curSym} {Number(wbs.rate || 0).toLocaleString()} / {wbs.unit || 'Nos'}</strong></span>
                              <span>Discipline Scope Budget: <strong style={{ color: 'var(--success)' }}>{curSym} {Number(wbs.budget_amount || (Number(wbs.planned_quantity || 1) * Number(wbs.rate || 0))).toLocaleString(undefined, { minimumFractionDigits: 2 })}</strong></span>
                            </div>
                          ) : (
                            <div style={{ display: 'flex', gap: '2rem', fontSize: '0.8rem', color: 'var(--text-secondary)', borderTop: '1px dashed var(--border-color)', paddingTop: '0.5rem' }}>
                              <span>Labour items: <strong>{childLabour.length}</strong> (Planned: {curSym} {childLabour.reduce((sum: number, l: any) => sum + Number(l.amount || 0), 0).toLocaleString()})</span>
                              <span>Material items: <strong>{childMaterials.length}</strong> (Planned: {curSym} {childMaterials.reduce((sum: number, m: any) => sum + Number(m.amount || 0), 0).toLocaleString()})</span>
                            </div>
                          )}
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
            {wbsList.length === 0 && (
              <tr>
                <td colSpan={10} style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
                  No disciplines configured. Click "Add Discipline" to start.
                </td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr style={{ background: 'var(--bg-secondary)', borderTop: '2px solid var(--border-color)', fontWeight: 700 }}>
              <td colSpan={5} style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                Total Planning Schedule & Budget:
              </td>
              <td style={{ padding: '0.85rem 1rem' }}>
                <Badge variant="info">{totalWorkingDaysSum} Days Total</Badge>
              </td>
              {isDisciplineOnly ? (
                <>
                  <td colSpan={2} style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                    Discipline Net Subtotal:
                  </td>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--success)', fontSize: '0.98rem' }}>
                    {curSym} {totalDisciplineBudgetSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </>
              ) : (
                <>
                  <td colSpan={2} style={{ padding: '0.85rem 1rem', textAlign: 'right', color: 'var(--text-secondary)' }}>
                    Total Budget:
                  </td>
                  <td style={{ padding: '0.85rem 1rem', color: 'var(--success)', fontSize: '0.98rem' }}>
                    {curSym} {totalDisciplineBudgetSum.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </td>
                </>
              )}
              {!isReadOnly && <td></td>}
            </tr>
          </tfoot>
        </table>
      </div>

      {/* ── ADD DISCIPLINE MODAL ────────────────────────────────────────────── */}
      <Modal isOpen={isAddModalOpen} onClose={() => setIsAddModalOpen(false)} title="Add Discipline">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">Discipline Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g., Electrical Installation & Conduiting"
              value={newWbsName}
              onChange={(e) => setNewWbsName(e.target.value)}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Discipline Code</label>
              <input
                type="text"
                className="form-input"
                placeholder="e.g., WBS-01"
                value={newWbsCode}
                onChange={(e) => setNewWbsCode(e.target.value)}
              />
            </div>
            <div>
              <label className="form-label">Discipline Scope Type</label>
              <select
                className="form-select"
                value={newWbsType}
                onChange={(e: any) => setNewWbsType(e.target.value)}
              >
                <option value="discipline">Discipline (Turnkey / Commercial Scope)</option>
                <option value="labour">Labour Only Scope</option>
                <option value="material">Material Only Scope</option>
                <option value="both">Combined (Labour + Material)</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Planned Start Date</label>
              <input
                type="date"
                className="form-input"
                value={newWbsStartDate}
                onChange={(e) => {
                  const s = e.target.value;
                  setNewWbsStartDate(s);
                  const dur = calculateWorkingDays6(s, newWbsEndDate);
                  setNewWbsDuration(dur);
                }}
              />
            </div>
            <div>
              <label className="form-label">Planned End Date</label>
              <input
                type="date"
                className="form-input"
                value={newWbsEndDate}
                onChange={(e) => {
                  const end = e.target.value;
                  setNewWbsEndDate(end);
                  const dur = calculateWorkingDays6(newWbsStartDate, end);
                  setNewWbsDuration(dur);
                }}
              />
            </div>
            <div>
              <label className="form-label">Working Days (6-Day Week)</label>
              <input
                type="number"
                min="1"
                className="form-input"
                value={newWbsDuration}
                onChange={(e) => {
                  const dur = Math.max(1, Number(e.target.value));
                  setNewWbsDuration(dur);
                  const newEnd = calculateEndDate6(newWbsStartDate, dur);
                  if (newEnd) setNewWbsEndDate(newEnd);
                }}
              />
            </div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '0.82rem' }}>
            <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Clock size={15} color="var(--accent-primary)" />
              Planned Hours (8 hrs/day × {newWbsDuration} working days):
            </span>
            <strong style={{ fontSize: '1rem', color: 'var(--accent-primary)' }}>
              {newWbsDuration * 8} hrs
            </strong>
          </div>

          {isDisciplineOnly && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
              <div>
                <label className="form-label">Planned Quantity</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={newWbsQty}
                  onChange={(e) => {
                    const q = Number(e.target.value);
                    setNewWbsQty(q);
                    setNewWbsBudget(Number((q * newWbsRate).toFixed(2)));
                  }}
                />
              </div>
              <div>
                <label className="form-label">Unit of Measure</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Sets, Lot, Nos"
                  value={newWbsUnit}
                  onChange={(e) => setNewWbsUnit(e.target.value)}
                />
              </div>
              <div>
                <label className="form-label">Unit Rate ({curSym})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={newWbsRate}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    setNewWbsRate(r);
                    setNewWbsBudget(Number((newWbsQty * r).toFixed(2)));
                  }}
                />
              </div>
            </div>
          )}

          <div>
            <label className="form-label">Discipline Budget Amount ({curSym})</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={newWbsBudget}
              onChange={(e) => setNewWbsBudget(Number(e.target.value))}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleCreateWbs}>
              Add Discipline
            </Button>
          </div>
        </div>
      </Modal>

      {/* ── EDIT DISCIPLINE MODAL ───────────────────────────────────────────── */}
      <Modal isOpen={isEditModalOpen} onClose={handleCancelEdit} title={`Edit Discipline: ${editForm.wbs_name || 'Discipline'}`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">Discipline Name *</label>
            <input
              type="text"
              className="form-input"
              value={editForm.wbs_name || ''}
              onChange={(e) => setEditForm({ ...editForm, wbs_name: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Discipline Code</label>
              <input
                type="text"
                className="form-input"
                value={editForm.wbs_code || ''}
                onChange={(e) => setEditForm({ ...editForm, wbs_code: e.target.value })}
              />
            </div>
            <div>
              <label className="form-label">Discipline Scope Type</label>
              <select
                className="form-select"
                value={editForm.wbs_type || 'discipline'}
                onChange={(e: any) => setEditForm({ ...editForm, wbs_type: e.target.value })}
              >
                <option value="discipline">Discipline (Turnkey / Commercial Scope)</option>
                <option value="labour">Labour Only Scope</option>
                <option value="material">Material Only Scope</option>
                <option value="both">Combined (Labour + Material)</option>
              </select>
            </div>
          </div>

          {/* Breakdown for Labour and Material when scope type includes them */}
          {(editForm.wbs_type === 'labour' || editForm.wbs_type === 'material' || editForm.wbs_type === 'both') && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '1rem', background: 'var(--bg-secondary)', padding: '0.85rem', borderRadius: '6px' }}>
              {(editForm.wbs_type === 'labour' || editForm.wbs_type === 'both') && (
                <>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Planned Labour Hours</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={editForm.planned_hours || 0}
                      onChange={(e) => setEditForm({ ...editForm, planned_hours: Number(e.target.value) })}
                    />
                  </div>
                  <div>
                    <label className="form-label" style={{ fontSize: '0.78rem' }}>Planned Labour Cost ({curSym})</label>
                    <input
                      type="number"
                      min="0"
                      className="form-input"
                      value={editForm.planned_labour_cost || 0}
                      onChange={(e) => {
                        const lc = Number(e.target.value);
                        const mc = Number(editForm.planned_material_cost || 0);
                        const oc = Number(editForm.planned_other_cost || 0);
                        setEditForm({ ...editForm, planned_labour_cost: lc, budget_amount: lc + mc + oc });
                      }}
                    />
                  </div>
                </>
              )}
              {(editForm.wbs_type === 'material' || editForm.wbs_type === 'both') && (
                <div>
                  <label className="form-label" style={{ fontSize: '0.78rem' }}>Planned Material Cost ({curSym})</label>
                  <input
                    type="number"
                    min="0"
                    className="form-input"
                    value={editForm.planned_material_cost || 0}
                    onChange={(e) => {
                      const mc = Number(e.target.value);
                      const lc = Number(editForm.planned_labour_cost || 0);
                      const oc = Number(editForm.planned_other_cost || 0);
                      setEditForm({ ...editForm, planned_material_cost: mc, budget_amount: lc + mc + oc });
                    }}
                  />
                </div>
              )}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Planned Start Date</label>
              <input
                type="date"
                className="form-input"
                min={minQuoteDate || undefined}
                value={editForm.start_date ? String(editForm.start_date).split('T')[0] : ''}
                onChange={(e) => {
                  const s = e.target.value;
                  const dur = calculateWorkingDays6(s, editForm.end_date);
                  setEditForm({ ...editForm, start_date: s, duration: dur, planned_hours: dur * 8 });
                }}
              />
            </div>
            <div>
              <label className="form-label">Planned End Date</label>
              <input
                type="date"
                className="form-input"
                min={editForm.start_date ? String(editForm.start_date).split('T')[0] : (minQuoteDate || undefined)}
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
                  const newEnd = calculateEndDate6(editForm.start_date, dur);
                  setEditForm({ ...editForm, duration: dur, end_date: newEnd || editForm.end_date, planned_hours: dur * 8 });
                }}
              />
            </div>
          </div>

          <div style={{ background: 'var(--bg-secondary)', padding: '0.65rem 0.85rem', borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '0.75rem', fontSize: '0.82rem' }}>
            <span style={{ color: 'var(--text-secondary)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
              <Clock size={15} color="var(--accent-primary)" />
              Planned Hours (Auto: {editForm.duration || 1}d × 8h = {(editForm.duration || 1) * 8} hrs — Editable):
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <input
                type="number"
                min="1"
                step="0.5"
                className="form-input"
                style={{ width: '110px', textAlign: 'right', fontWeight: 700, color: 'var(--accent-primary)' }}
                value={editForm.planned_hours ?? (editForm.duration || 1) * 8}
                onChange={(e) => setEditForm({ ...editForm, planned_hours: Number(e.target.value) })}
              />
              <span style={{ fontWeight: 700, color: 'var(--text-secondary)' }}>hrs</span>
            </div>
          </div>

          {isDisciplineOnly && (
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '1rem' }}>
              <div>
                <label className="form-label">Planned Quantity</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={editForm.planned_quantity || 1}
                  onChange={(e) => {
                    const q = Number(e.target.value);
                    const rate = Number(editForm.rate || 0);
                    setEditForm({ ...editForm, planned_quantity: q, budget_amount: Number((q * rate).toFixed(2)) });
                  }}
                />
              </div>
              <div>
                <label className="form-label">Unit of Measure</label>
                <input
                  type="text"
                  className="form-input"
                  value={editForm.unit || 'Sets'}
                  onChange={(e) => setEditForm({ ...editForm, unit: e.target.value })}
                />
              </div>
              <div>
                <label className="form-label">Unit Rate ({curSym})</label>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  className="form-input"
                  value={editForm.rate || 0}
                  onChange={(e) => {
                    const r = Number(e.target.value);
                    const q = Number(editForm.planned_quantity || 1);
                    setEditForm({ ...editForm, rate: r, budget_amount: Number((q * r).toFixed(2)) });
                  }}
                />
              </div>
            </div>
          )}

          <div>
            <label className="form-label">Discipline Budget Amount ({curSym})</label>
            <input
              type="number"
              min="0"
              step="0.01"
              className="form-input"
              value={editForm.budget_amount || 0}
              onChange={(e) => setEditForm({ ...editForm, budget_amount: Number(e.target.value) })}
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1rem' }}>
            <Button variant="secondary" onClick={handleCancelEdit}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSaveEdit}>
              Save Changes
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
