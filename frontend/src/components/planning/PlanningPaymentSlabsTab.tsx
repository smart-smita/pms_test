import React, { useState } from 'react';
import {
  DollarSign,
  Plus,
  Trash2,
  Edit2,
  Calendar,
  CheckCircle2,
  AlertCircle,
  Save,
  ArrowUpDown,
  FileCheck,
  Layers,
  Sparkles,
  TrendingUp,
  RefreshCcw,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { Modal } from '../common/Modal';
import { useConfirm } from '../../context/ConfirmationContext';
import { showError } from '../../utils/toast';

interface PlanningPaymentSlabsTabProps {
  planning: any;
  onUpdatePaymentSlabs: (updatedSlabs: any[]) => void;
  isReadOnly?: boolean;
}

export const PlanningPaymentSlabsTab: React.FC<PlanningPaymentSlabsTabProps> = ({
  planning,
  onUpdatePaymentSlabs,
  isReadOnly = false,
}) => {
  const slabsList = planning.payment_slabs || [];
  const curSym = planning.currency_symbol || planning.currency_code || 'AED';
  const grandTotal = Number(
    planning.quotation_total ||
    planning.total_budget ||
    planning.total_amount ||
    0
  );

  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<any>({});
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newSlabForm, setNewSlabForm] = useState<any>({
    slab_name: '',
    milestone_name: '',
    percentage: 20,
    calculated_amount: 0,
    due_date: '',
    invoice_rule: 'milestone_completed',
  });

  const { confirm } = useConfirm();

  // Calculate total percentage allocated
  const totalPercentage = slabsList.reduce(
    (sum: number, s: any) => sum + Number(s.percentage || 0),
    0
  );
  const totalAllocatedAmount = slabsList.reduce(
    (sum: number, s: any) => sum + Number(s.calculated_amount || s.fixed_amount || 0),
    0
  );
  const isPercentComplete = Math.abs(totalPercentage - 100) < 0.01;

  // Calculate total discipline budget for 3-way matching (Main amount without discount/tax)
  const disciplineBudget = (planning.wbs || []).reduce(
    (sum: number, w: any) => sum + Number(w.budget_amount || 0),
    0
  ) || Number(planning.subtotal_amount || planning.total_budget || grandTotal);

  // Slabs base amount without discount/taxes for execution budget parity
  const totalBaseAmount = slabsList.reduce((sum: number, s: any) => {
    if (s.base_amount != null) return sum + Number(s.base_amount);
    const pct = Number(s.percentage || 0);
    return sum + (disciplineBudget > 0 ? (pct * disciplineBudget) / 100 : Number(s.calculated_amount || 0));
  }, 0);

  const slabsDelta = Math.abs(totalBaseAmount - disciplineBudget);
  const isSlabsBudgetMatched = slabsDelta < 0.05;

  const handleStartEdit = (slab: any, index: number) => {
    if (isReadOnly) return;
    setEditingIndex(index);
    setEditForm({ ...slab });
  };

  const handleEditChange = (field: string, value: any) => {
    const updated = { ...editForm, [field]: value };
    if (field === 'percentage' && grandTotal > 0) {
      const pct = parseFloat(value) || 0;
      updated.calculated_amount = Number(((pct * grandTotal) / 100).toFixed(2));
    } else if (field === 'calculated_amount' && grandTotal > 0) {
      const amt = parseFloat(value) || 0;
      updated.percentage = Number(((amt / grandTotal) * 100).toFixed(2));
    }
    setEditForm(updated);
  };

  const handleSaveEdit = () => {
    if (editingIndex === null) return;
    const updated = [...slabsList];
    const pct = Number(editForm.percentage || 0);
    if (pct < 0 || pct > 100) {
      showError('Slab percentage must be between 0% and 100%.');
      return;
    }
    const otherPct = slabsList.reduce((sum: number, s: any, idx: number) => sum + (idx === editingIndex ? 0 : Number(s.percentage || 0)), 0);
    if (otherPct + pct > 100.01) {
      showError(`Total payment slab percentage cannot exceed 100%. Maximum allowed for this slab is ${Math.max(0, Number((100 - otherPct).toFixed(2)))}%.`);
      return;
    }
    const baseAmt = editForm.base_amount != null
      ? Number(editForm.base_amount)
      : (disciplineBudget > 0 ? (pct * disciplineBudget) / 100 : Number(editForm.calculated_amount || 0));
    const taxAmt = Number(planning.quotation_tax_amount || planning.total_tax_amount || planning.tax_amount || 0);
    const discAmt = Number(planning.quotation_discount || planning.discount_amount || 0);
    const slabTax = editForm.tax_amount != null ? Number(editForm.tax_amount) : Number(((pct * taxAmt) / 100).toFixed(2));
    const slabDisc = editForm.discount_amount != null ? Number(editForm.discount_amount) : Number(((pct * discAmt) / 100).toFixed(2));

    updated[editingIndex] = {
      ...editForm,
      percentage: pct,
      base_amount: Number(baseAmt.toFixed(2)),
      calculated_amount: Number(editForm.calculated_amount || 0),
      tax_amount: slabTax,
      discount_amount: slabDisc,
    };
    onUpdatePaymentSlabs(updated);
    setEditingIndex(null);
  };

  const handleDeleteSlab = async (index: number) => {
    if (isReadOnly) return;
    const isConfirmed = await confirm({
      title: 'Delete Milestone Slab',
      message: 'Are you sure you want to remove this milestone payment slab from planning?',
      confirmText: 'Delete Slab',
      type: 'danger',
    });
    if (isConfirmed) {
      const updated = slabsList.filter((_: any, idx: number) => idx !== index);
      // Re-index sort order
      const reindexed = updated.map((s: any, idx: number) => ({ ...s, sort_order: idx + 1 }));
      onUpdatePaymentSlabs(reindexed);
    }
  };

  const handleAddSlab = () => {
    if (!newSlabForm.slab_name.trim()) return;
    const pct = parseFloat(newSlabForm.percentage) || 0;
    if (pct <= 0 || pct > 100) {
      showError('Slab percentage must be greater than 0% and at most 100%.');
      return;
    }
    if (totalPercentage + pct > 100.01) {
      showError(`Total payment slab percentage cannot exceed 100%. Remaining available: ${Math.max(0, Number((100 - totalPercentage).toFixed(2)))}%.`);
      return;
    }
    const calcAmt = newSlabForm.calculated_amount || (grandTotal > 0 ? (pct * grandTotal) / 100 : 0);
    const baseAmt = disciplineBudget > 0 ? (pct * disciplineBudget) / 100 : calcAmt;
    const taxAmt = Number(planning.quotation_tax_amount || planning.total_tax_amount || planning.tax_amount || 0);
    const discAmt = Number(planning.quotation_discount || planning.discount_amount || 0);
    const slabTax = Number(((pct * taxAmt) / 100).toFixed(2));
    const slabDisc = Number(((pct * discAmt) / 100).toFixed(2));

    const newSlab = {
      slab_name: newSlabForm.slab_name.trim(),
      milestone_name: newSlabForm.milestone_name.trim() || newSlabForm.slab_name.trim(),
      percentage: pct,
      base_amount: Number(baseAmt.toFixed(2)),
      calculated_amount: Number(calcAmt.toFixed(2)),
      tax_amount: slabTax,
      discount_amount: slabDisc,
      paid_amount: 0,
      due_date: newSlabForm.due_date || null,
      invoice_rule: newSlabForm.invoice_rule || 'milestone_completed',
      sort_order: slabsList.length + 1,
      status: 'pending',
    };

    onUpdatePaymentSlabs([...slabsList, newSlab]);
    setIsAddModalOpen(false);
    setNewSlabForm({
      slab_name: '',
      milestone_name: '',
      percentage: 20,
      calculated_amount: 0,
      due_date: '',
      invoice_rule: 'milestone_completed',
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* ── TOP TOOLBAR & ALLOCATION GAUGE ─────────────────────────── */}
      <div
        className="glass-card"
        style={{
          padding: "1.25rem 1.5rem",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "1rem",
        }}
      >
        <div>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
            <DollarSign size={20} color="var(--accent-primary)" />
            <h3 style={{ margin: 0, fontSize: "1.15rem", fontWeight: 600 }}>
              Payment Slabs & Milestones Schedule ({slabsList.length} Milestones)
            </h3>
            <Badge variant={isPercentComplete ? "success" : "warning"}>
              {totalPercentage.toFixed(1)}% / 100% Allocated
            </Badge>
          </div>
          <p style={{ margin: "0.25rem 0 0 0", fontSize: "0.82rem", color: "var(--text-secondary)" }}>
            Configure client billing milestones, trigger stages, and payment percentages derived from approved quotation terms.
          </p>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "1rem", flexWrap: "wrap" }}>
          <div style={{ textAlign: "right", fontSize: "0.82rem" }}>
            <span style={{ color: "var(--text-secondary)" }}>Discipline Base: </span>
            <strong style={{ color: "var(--text-primary)", fontSize: "0.95rem" }}>
              {curSym} {disciplineBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </strong>
            <div style={{ fontSize: "0.75rem", color: isSlabsBudgetMatched ? "var(--success)" : "var(--warning)" }}>
              Billed Total: {curSym} {totalAllocatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
            </div>
          </div>

          {!isReadOnly && (
            <div style={{ display: "flex", alignItems: "center", gap: "0.6rem" }}>
              {!isSlabsBudgetMatched && disciplineBudget > 0 && (
                <Button
                  variant="secondary"
                  onClick={() => {
                    const subtotal = Number(planning.quotation_subtotal || planning.subtotal_amount || disciplineBudget);
                    const taxAmt = Number(planning.quotation_tax_amount || planning.total_tax_amount || planning.tax_amount || 0);
                    const discAmt = Number(planning.quotation_discount || planning.discount_amount || 0);
                    const grandTotalAmt = Number(planning.quotation_total || planning.total_budget || (subtotal - discAmt + taxAmt));

                    const updated = slabsList.map((s: any) => {
                      const pct = Number(s.percentage || 0);
                      const baseAmt = Number(((pct * disciplineBudget) / 100).toFixed(2));
                      const slabTax = Number(((pct * taxAmt) / 100).toFixed(2));
                      const slabDisc = Number(((pct * discAmt) / 100).toFixed(2));
                      const billedAmt = Number(((pct * grandTotalAmt) / 100).toFixed(2));
                      return {
                        ...s,
                        base_amount: baseAmt,
                        calculated_amount: billedAmt > 0 ? billedAmt : baseAmt,
                        tax_amount: slabTax,
                        discount_amount: slabDisc,
                      };
                    });
                    onUpdatePaymentSlabs(updated);
                  }}
                  title="Recalculate milestone amounts from current Discipline Budget"
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.4rem",
                    fontSize: "0.82rem",
                    borderColor: "#f59e0b",
                    color: "#b45309",
                    background: "rgba(245, 158, 11, 0.1)",
                  }}
                >
                  <RefreshCcw size={14} /> Sync Amounts to Discipline Budget
                </Button>
              )}

              <Button
                variant="primary"
                onClick={() => {
                  const remainingPct = Math.max(0, 100 - totalPercentage);
                  const remainingAmt = grandTotal > 0 ? (remainingPct * grandTotal) / 100 : 0;
                  setNewSlabForm({
                    slab_name: `Milestone ${slabsList.length + 1}`,
                    milestone_name: "",
                    percentage: Number(remainingPct.toFixed(2)) || 10,
                    calculated_amount: Number(remainingAmt.toFixed(2)) || 0,
                    due_date: "",
                    invoice_rule: "milestone_completed",
                  });
                  setIsAddModalOpen(true);
                }}
                style={{ display: "flex", alignItems: "center", gap: "0.4rem", fontSize: "0.85rem" }}
              >
                <Plus size={16} /> Add Milestone Slab
              </Button>
            </div>
          )}
        </div>
      </div>
      {/* ── KPI METRICS CARDS ────────────────────────────────────────── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '1rem' }}>
        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid var(--accent-primary)' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Milestone Slabs
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--text-primary)', marginTop: '0.25rem' }}>
            {slabsList.length} <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>Stages</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Layers size={13} color="var(--accent-primary)" /> Billing schedule breakdowns
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderLeft: `4px solid ${isPercentComplete ? 'var(--success)' : 'var(--warning)'}` }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Slab Allocation
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: isPercentComplete ? 'var(--success)' : 'var(--warning)', marginTop: '0.25rem' }}>
            {totalPercentage.toFixed(1)}% <span style={{ fontSize: '0.85rem', fontWeight: 500, color: 'var(--text-muted)' }}>/ 100%</span>
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Sparkles size={13} color={isPercentComplete ? 'var(--success)' : 'var(--warning)'} /> {isPercentComplete ? '100% Fully Distributed' : `Remaining: ${(100 - totalPercentage).toFixed(1)}%`}
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderLeft: '4px solid #10b981' }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Slabs Scheduled Value
          </div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: '#10b981', marginTop: '0.25rem' }}>
            {curSym} {totalAllocatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <DollarSign size={13} color="#10b981" /> Customer Billed Value (incl. Tax/Disc)
          </div>
        </div>

        <div className="glass-card" style={{ padding: '1rem 1.25rem', borderLeft: `4px solid ${isSlabsBudgetMatched ? 'var(--success)' : '#f59e0b'}` }}>
          <div style={{ fontSize: '0.75rem', fontWeight: 600, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            Discipline Base Parity
          </div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700, color: isSlabsBudgetMatched ? 'var(--success)' : '#f59e0b', marginTop: '0.25rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
            {isSlabsBudgetMatched ? (
              <>
                <CheckCircle2 size={18} color="var(--success)" /> Matched ({curSym} {totalBaseAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })})
              </>
            ) : (
              <>
                <AlertCircle size={18} color="#f59e0b" /> Delta: {curSym} {slabsDelta.toLocaleString(undefined, { minimumFractionDigits: 2 })}
              </>
            )}
          </div>
          <div style={{ fontSize: '0.75rem', color: 'var(--text-secondary)', marginTop: '0.3rem' }}>
            Discipline Subtotal: {curSym} {disciplineBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* ── ALLOCATION PROGRESS BAR ─────────────────────────────────── */}
      <div style={{ width: '100%', height: '6px', background: 'var(--bg-secondary)', borderRadius: '3px', overflow: 'hidden' }}>
        <div
          style={{
            height: '100%',
            width: `${Math.min(100, totalPercentage)}%`,
            background: isPercentComplete
              ? 'var(--success)'
              : totalPercentage > 100
                ? 'var(--danger)'
                : 'var(--accent-primary)',
            transition: 'width 0.3s ease',
          }}
        />
      </div>

      {/* ── SLABS TABLE ────────────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: "0", overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
          <thead>
            <tr style={{ background: "var(--bg-secondary)", borderBottom: "1px solid var(--border-color)", color: "var(--text-secondary)" }}>
              <th style={{ padding: "0.85rem 1rem", width: "40px" }}>#</th>
              <th style={{ padding: "0.85rem 1rem" }}>Milestone / Slab Name</th>
              <th style={{ padding: "0.85rem 1rem" }}>Description / Trigger Stage</th>
              <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Percentage (%)</th>
              <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Base Budget ({curSym})</th>
              <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Tax & Discount ({curSym})</th>
              <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Billed Total ({curSym})</th>
              <th style={{ padding: "0.85rem 1rem" }}>Due Date</th>
              <th style={{ padding: "0.85rem 1rem" }}>Invoice Trigger Rule</th>
              <th style={{ padding: "0.85rem 1rem" }}>Status</th>
              {!isReadOnly && <th style={{ padding: "0.85rem 1rem", textAlign: "right" }}>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {slabsList.length === 0 ? (
              <tr>
                <td colSpan={!isReadOnly ? 11 : 10} style={{ padding: "3rem", textAlign: "center", color: "var(--text-muted)" }}>
                  No payment slabs configured yet. Click "Add Milestone Slab" to schedule payment milestones.
                </td>
              </tr>
            ) : (
              slabsList.map((slab: any, idx: number) => {
                const isEditing = editingIndex === idx;
                const pct = Number(slab.percentage || 0);
                const baseAmt = slab.base_amount != null
                  ? Number(slab.base_amount)
                  : (disciplineBudget > 0 ? (pct * disciplineBudget) / 100 : Number(slab.calculated_amount || 0));
                const billedTotal = Number(slab.calculated_amount || slab.fixed_amount || baseAmt);
                const taxAmt = slab.tax_amount != null ? Number(slab.tax_amount) : 0;
                const discAmt = slab.discount_amount != null ? Number(slab.discount_amount) : 0;
                const netTaxDisc = (slab.tax_amount != null || slab.discount_amount != null)
                  ? (taxAmt - discAmt)
                  : Math.round((billedTotal - baseAmt) * 100) / 100;

                return (
                  <tr
                    key={slab.id || idx}
                    style={{
                      borderBottom: "1px solid var(--border-color)",
                      background: isEditing ? "rgba(59, 130, 246, 0.05)" : "transparent",
                    }}
                  >
                    {/* Index */}
                    <td style={{ padding: "0.85rem 1rem", color: "var(--text-muted)" }}>
                      {slab.sort_order || idx + 1}
                    </td>

                    {/* Slab Name */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      {isEditing ? (
                        <input
                          type="text"
                          className="form-input"
                          value={editForm.slab_name || ""}
                          onChange={(e) => handleEditChange("slab_name", e.target.value)}
                          style={{ fontSize: "0.85rem", padding: "0.25rem 0.5rem" }}
                        />
                      ) : (
                        <div style={{ fontWeight: 600, color: "var(--text-primary)" }}>
                          {slab.slab_name || `Milestone ${idx + 1}`}
                        </div>
                      )}
                    </td>

                    {/* Milestone Stage / Description */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      {isEditing ? (
                        <input
                          type="text"
                          className="form-input"
                          placeholder="e.g., Upon completion of Foundation stage"
                          value={editForm.milestone_name || editForm.description || ""}
                          onChange={(e) => handleEditChange("milestone_name", e.target.value)}
                          style={{ fontSize: "0.82rem", padding: "0.25rem 0.5rem", width: "220px" }}
                        />
                      ) : (
                        <div style={{ color: "var(--text-secondary)", fontSize: "0.82rem" }}>
                          {slab.milestone_name || slab.description || "Execution milestone completion"}
                        </div>
                      )}
                    </td>

                    {/* Percentage */}
                    <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          max="100"
                          className="form-input"
                          value={editForm.percentage ?? 0}
                          onChange={(e) => handleEditChange("percentage", e.target.value)}
                          style={{ width: "75px", textAlign: "right", fontSize: "0.85rem", padding: "0.25rem 0.4rem" }}
                        />
                      ) : (
                        <span style={{ fontWeight: 600, color: "var(--accent-primary)" }}>
                          {Number(slab.percentage || 0).toFixed(1)}%
                        </span>
                      )}
                    </td>

                    {/* Base Budget Amount */}
                    <td style={{ padding: "0.85rem 1rem", textAlign: "right", color: "var(--text-primary)", fontWeight: 600 }}>
                      {curSym} {baseAmt.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>

                    {/* Tax & Discount Breakdown */}
                    <td style={{ padding: "0.85rem 1rem", textAlign: "right", fontSize: "0.82rem" }}>
                      <span style={{
                        color: netTaxDisc > 0 ? "#10b981" : netTaxDisc < 0 ? "#ef4444" : "var(--text-muted)",
                        fontWeight: 600
                      }}>
                        {netTaxDisc > 0 ? "+" : ""}{curSym} {netTaxDisc.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                    </td>

                    {/* Billed Total Amount */}
                    <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                      {isEditing ? (
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="form-input"
                          value={editForm.calculated_amount ?? 0}
                          onChange={(e) => handleEditChange("calculated_amount", e.target.value)}
                          style={{ width: "100px", textAlign: "right", fontSize: "0.85rem", padding: "0.25rem 0.4rem" }}
                        />
                      ) : (
                        <span style={{ fontWeight: 700, color: "#10b981" }}>
                          {curSym} {billedTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </span>
                      )}
                    </td>

                    {/* Due Date */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      {isEditing ? (
                        <input
                          type="date"
                          className="form-input"
                          value={editForm.due_date ? String(editForm.due_date).split("T")[0] : ""}
                          onChange={(e) => handleEditChange("due_date", e.target.value)}
                          style={{ fontSize: "0.8rem", padding: "0.2rem 0.4rem" }}
                        />
                      ) : (
                        <span style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
                          {slab.due_date ? String(slab.due_date).split("T")[0] : "Linked to Progress"}
                        </span>
                      )}
                    </td>

                    {/* Invoice Trigger Rule */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      {isEditing ? (
                        <select
                          className="form-select"
                          value={editForm.invoice_rule || "milestone_completed"}
                          onChange={(e) => handleEditChange("invoice_rule", e.target.value)}
                          style={{ fontSize: "0.78rem", padding: "0.2rem 0.4rem" }}
                        >
                          <option value="milestone_completed">Upon Milestone Completion</option>
                          <option value="advance_immediate">Immediate Advance</option>
                          <option value="date_based">Calendar Due Date</option>
                          <option value="client_signoff">Client Sign-off Required</option>
                        </select>
                      ) : (
                        <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                          {slab.invoice_rule === "advance_immediate"
                            ? "Immediate Advance"
                            : slab.invoice_rule === "date_based"
                              ? "Calendar Due Date"
                              : slab.invoice_rule === "client_signoff"
                                ? "Client Sign-off"
                                : "Milestone Completion"}
                        </span>
                      )}
                    </td>

                    {/* Status */}
                    <td style={{ padding: "0.85rem 1rem" }}>
                      <Badge
                        variant={
                          slab.status === "paid"
                            ? "success"
                            : slab.status === "billed"
                              ? "info"
                              : slab.status === "ready_to_bill"
                                ? "warning"
                                : "neutral"
                        }
                      >
                        {(slab.status || "pending").replace("_", " ").toUpperCase()}
                      </Badge>
                    </td>

                    {/* Actions */}
                    {!isReadOnly && (
                      <td style={{ padding: "0.85rem 1rem", textAlign: "right" }}>
                        {isEditing ? (
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.4rem" }}>
                            <Button
                              variant="primary"
                              onClick={handleSaveEdit}
                              style={{ padding: "0.25rem 0.5rem", fontSize: "0.78rem" }}
                            >
                              <Save size={13} /> Save
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() => setEditingIndex(null)}
                              style={{ padding: "0.25rem 0.5rem", fontSize: "0.78rem" }}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "flex-end", gap: "0.4rem" }}>
                            <Button
                              variant="secondary"
                              onClick={() => handleStartEdit(slab, idx)}
                              title="Edit Milestone"
                              style={{ padding: "0.3rem", color: "var(--accent-primary)" }}
                            >
                              <Edit2 size={14} />
                            </Button>
                            <Button
                              variant="secondary"
                              onClick={() => handleDeleteSlab(idx)}
                              title="Delete Milestone"
                              style={{ padding: "0.3rem", color: "var(--danger)" }}
                            >
                              <Trash2 size={14} />
                            </Button>
                          </div>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })
            )}
          </tbody>
          <tfoot style={{ background: "var(--bg-secondary)", borderTop: "2px solid var(--border-color)", fontWeight: 600 }}>
            <tr>
              <td colSpan={3} style={{ padding: "0.9rem 1rem", color: "var(--text-primary)", textAlign: "right" }}>
                Total Payment Slabs ({slabsList.length} Milestones):
              </td>
              <td style={{ padding: "0.9rem 1rem", textAlign: "right", color: isPercentComplete ? "var(--success)" : "var(--warning)", fontWeight: 700 }}>
                {totalPercentage.toFixed(1)}%
              </td>
              <td style={{ padding: "0.9rem 1rem", textAlign: "right", color: "var(--text-primary)", fontWeight: 700, fontSize: "0.92rem" }}>
                {curSym} {totalBaseAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td style={{ padding: "0.9rem 1rem", textAlign: "right", color: (totalAllocatedAmount - totalBaseAmount) >= 0 ? "#10b981" : "#ef4444", fontWeight: 600, fontSize: "0.88rem" }}>
                {(totalAllocatedAmount - totalBaseAmount) >= 0 ? "+" : ""}{curSym} {(totalAllocatedAmount - totalBaseAmount).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td style={{ padding: "0.9rem 1rem", textAlign: "right", color: "#10b981", fontWeight: 700, fontSize: "0.95rem" }}>
                {curSym} {totalAllocatedAmount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </td>
              <td colSpan={!isReadOnly ? 4 : 3} style={{ padding: "0.9rem 1rem" }}>
                <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", fontSize: "0.8rem" }}>
                  {isSlabsBudgetMatched ? (
                    <Badge variant="success">✓ Base 100% Matches Discipline Budget</Badge>
                  ) : (
                    <Badge variant="warning">Base Delta vs Discipline: {curSym} {slabsDelta.toLocaleString(undefined, { minimumFractionDigits: 2 })}</Badge>
                  )}
                </div>
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
      {/* ── ADD SLAB MODAL ─────────────────────────────────────────── */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Payment Slab / Milestone"
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
          <div>
            <label className="form-label">Slab Name *</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Structural Framing Milestone"
              value={newSlabForm.slab_name}
              onChange={(e) => setNewSlabForm({ ...newSlabForm, slab_name: e.target.value })}
            />
          </div>

          <div>
            <label className="form-label">Description / Milestone Stage Trigger</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Upon 100% completion of steel framing inspected by SE"
              value={newSlabForm.milestone_name}
              onChange={(e) => setNewSlabForm({ ...newSlabForm, milestone_name: e.target.value })}
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Payment Percentage (%) *</label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                className="form-input"
                value={newSlabForm.percentage}
                onChange={(e) => {
                  const pct = parseFloat(e.target.value) || 0;
                  const calcAmt = grandTotal > 0 ? (pct * grandTotal) / 100 : 0;
                  setNewSlabForm({
                    ...newSlabForm,
                    percentage: pct,
                    calculated_amount: Number(calcAmt.toFixed(2)),
                  });
                }}
              />
            </div>

            <div>
              <label className="form-label">Calculated Amount ({curSym})</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className="form-input"
                value={newSlabForm.calculated_amount}
                onChange={(e) => {
                  const amt = parseFloat(e.target.value) || 0;
                  const pct = grandTotal > 0 ? (amt / grandTotal) * 100 : 0;
                  setNewSlabForm({
                    ...newSlabForm,
                    calculated_amount: amt,
                    percentage: Number(pct.toFixed(2)),
                  });
                }}
              />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '1rem' }}>
            <div>
              <label className="form-label">Target Due Date</label>
              <input
                type="date"
                className="form-input"
                value={newSlabForm.due_date}
                onChange={(e) => setNewSlabForm({ ...newSlabForm, due_date: e.target.value })}
              />
            </div>

            <div>
              <label className="form-label">Invoice Generation Rule</label>
              <select
                className="form-select"
                value={newSlabForm.invoice_rule}
                onChange={(e) => setNewSlabForm({ ...newSlabForm, invoice_rule: e.target.value })}
              >
                <option value="milestone_completed">Upon Milestone Completion</option>
                <option value="advance_immediate">Immediate Advance</option>
                <option value="date_based">Calendar Due Date</option>
                <option value="client_signoff">Client Sign-off Required</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
            <Button variant="secondary" onClick={() => setIsAddModalOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleAddSlab} disabled={!newSlabForm.slab_name.trim()}>
              Add Milestone Slab
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
