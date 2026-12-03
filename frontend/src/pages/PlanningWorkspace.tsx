import React, { useState, useEffect, useRef } from 'react';
import { Printer, Download } from 'lucide-react';
import { apiRequest } from '../services/api';
import { LoadingSpinner } from '../components/common/LoadingSpinner';
import { showSuccess, showError } from '../utils/toast';
import { useAuth } from '../context/AuthContext';
import { Modal } from '../components/common/Modal';
import { Button } from '../components/common/Button';
import { useConfirm } from '../context/ConfirmationContext';

// Planning Components
import { PlanningListTab } from '../components/planning/PlanningListTab';
import { PlanningHeader } from '../components/planning/PlanningHeader';
import { PlanningOverviewTab } from '../components/planning/PlanningOverviewTab';
import { PlanningWbsTab } from '../components/planning/PlanningWbsTab';
import { PlanningTasksTab } from '../components/planning/PlanningTasksTab';
import { PlanningDependenciesTab } from '../components/planning/PlanningDependenciesTab';
import { PlanningLabourTab } from '../components/planning/PlanningLabourTab';
import { PlanningMaterialsTab } from '../components/planning/PlanningMaterialsTab';
import { PlanningPaymentSlabsTab } from '../components/planning/PlanningPaymentSlabsTab';
import { PlanningTermsTab } from '../components/planning/PlanningTermsTab';
import { PlanningCalendarTab } from '../components/planning/PlanningCalendarTab';
import { PlanningGanttTab } from '../components/planning/PlanningGanttTab';
import { PlanningRevisionsTab } from '../components/planning/PlanningRevisionsTab';
import { PlanningValidationModal } from '../components/planning/PlanningValidationModal';
import { PlanningQuotationDiffModal } from '../components/planning/PlanningQuotationDiffModal';

interface PlanningWorkspaceProps {
  planningId?: number;
  initialTab?: string;
  onNavigate: (page: string) => void;
}

export const PlanningWorkspace: React.FC<PlanningWorkspaceProps> = ({
  planningId: propPlanningId,
  initialTab = 'overview',
  onNavigate,
}) => {
  const { user } = useAuth();
  const isAdminOrManager =
    user?.role_name === 'Admin' || user?.role_name === 'Super Admin' || user?.role_name === 'Manager';

  const [selectedPlanningId, setSelectedPlanningId] = useState<number | null>(propPlanningId || null);
  const [activeTab, setActiveTab] = useState<string>(initialTab || 'overview');
  const [planningData, setPlanningData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Validation Modal State
  const [isValidationModalOpen, setIsValidationModalOpen] = useState(false);
  const [validationResult, setValidationResult] = useState<any>(null);

  // Quotation Diff Modal State
  const [isDiffModalOpen, setIsDiffModalOpen] = useState(false);
  const [isApplyingDiff, setIsApplyingDiff] = useState(false);

  // Reject Modal State
  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectionReason, setRejectionReason] = useState('');

  // PDF Preview Modal State (Discipline Quotation Templates format)
  const [isPdfModalOpen, setIsPdfModalOpen] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [formatTemplates, setFormatTemplates] = useState<any[]>([]);
  const [selectedPdfTplId, setSelectedPdfTplId] = useState<string>('');
  const pdfIframeRef = useRef<HTMLIFrameElement | null>(null);

  const loadPlanningPdf = async (tplId?: string) => {
    if (!selectedPlanningId) return;
    setPdfLoading(true);
    try {
      const token = localStorage.getItem('access_token') || localStorage.getItem('token') || '';
      const baseUrl = (import.meta as any).env?.VITE_API_URL || 'http://localhost:5000/api/v1';
      const qs = tplId ? `?template_id=${tplId}` : '';
      const response = await fetch(`${baseUrl}/planning/${selectedPlanningId}/pdf${qs}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error('Failed to load Planning Quotation PDF');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      setPdfUrl((prev) => {
        if (prev) window.URL.revokeObjectURL(prev);
        return url;
      });
    } catch {
      showError('Failed to render updated Planning PDF');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleOpenPdfModal = async () => {
    setIsPdfModalOpen(true);
    if (formatTemplates.length === 0) {
      apiRequest<any[]>('/quotation-format-templates')
        .then((r) => {
          if (r.success && Array.isArray(r.data)) setFormatTemplates(r.data);
        })
        .catch(() => {});
    }
    const initTpl = selectedPdfTplId || (planningData?.format_template_id ? String(planningData.format_template_id) : '');
    if (initTpl && !selectedPdfTplId) setSelectedPdfTplId(initTpl);
    await loadPlanningPdf(initTpl || undefined);
  };

  const handleDownloadPlanningPdf = () => {
    if (!pdfUrl) return;
    const link = document.createElement('a');
    link.href = pdfUrl;
    link.download = `${planningData?.quotation_code || `Planning-${selectedPlanningId}`}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  useEffect(() => {
    if (propPlanningId && propPlanningId !== selectedPlanningId) {
      setSelectedPlanningId(propPlanningId);
    }
  }, [propPlanningId]);

  useEffect(() => {
    if (selectedPlanningId) {
      fetchPlanningRecord(selectedPlanningId);
    } else {
      setPlanningData(null);
    }
  }, [selectedPlanningId]);

  const fetchPlanningRecord = async (id: number) => {
    setIsLoading(true);
    try {
      const res = await apiRequest<any>(`/planning/${id}`);
      if (res.success && res.data) {
        setPlanningData(res.data);
      } else {
        showError(res.message || 'Failed to load planning record');
      }
    } catch (e: any) {
      showError('Failed to load planning data');
    }
    setIsLoading(false);
  };

  const handleSelectPlanning = (id: number) => {
    setSelectedPlanningId(id);
    setActiveTab('overview');
    onNavigate(`planning/workspace/${id}/overview`);
  };

  const handleBackToList = () => {
    setSelectedPlanningId(null);
    setPlanningData(null);
    onNavigate('planning/workspace');
  };

  // ── SAVE DRAFT ──────────────────────────────────────────────────
  const handleSaveDraft = async (dataOverride?: any) => {
    if (!selectedPlanningId || !planningData) return;
    if (planningData.status === 'approved') {
      showError('Approved planning cannot be edited directly.');
      return;
    }
    setIsSaving(true);
    try {
      const payload = dataOverride || planningData;
      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/save-draft`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      if (res.success && res.data) {
        setPlanningData(res.data);
        showSuccess('Planning draft saved successfully');
      } else {
        showError(res.message || 'Failed to save planning draft');
      }
    } catch (e: any) {
      showError(e.message || 'An error occurred while saving');
    }
    setIsSaving(false);
  };

  // ── RECALCULATE SCHEDULE ─────────────────────────────────────────
  const handleRecalculateSchedule = async () => {
    if (!selectedPlanningId) return;
    setIsSaving(true);
    try {
      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/calculate`, {
        method: 'POST',
      });
      if (res.success && res.data) {
        setPlanningData(res.data);
        showSuccess('Working days & dependencies schedule recalculated successfully!');
      } else {
        showError(res.message || 'Calculation failed');
      }
    } catch (e: any) {
      showError(e.message || 'Calculation failed');
    }
    setIsSaving(false);
  };

  // ── VALIDATE ─────────────────────────────────────────────────────
  const handleValidate = async () => {
    if (!selectedPlanningId) return;
    try {
      await handleSaveDraft();

      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/validate`, {
        method: 'POST',
      });
      if (res.success && res.data) {
        setValidationResult(res.data);
        setIsValidationModalOpen(true);
      }
    } catch (e: any) {
      showError('Validation check failed');
    }
  };

  // ── SUBMIT PLANNING ──────────────────────────────────────────────
  const handleSubmitPlanning = async () => {
    if (!selectedPlanningId) return;
    setIsSaving(true);
    try {
      // Auto-save first so the backend validates the latest edited data
      await handleSaveDraft();

      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/submit`, {
        method: 'POST',
      });
      if (res.success && res.data) {
        setPlanningData(res.data);
        setIsValidationModalOpen(false);
        showSuccess('Planning submitted for review successfully!');
      } else {
        showError(res.message || 'Submission failed');
      }
    } catch (e: any) {
      showError(e.message || 'Submission failed');
    }
    setIsSaving(false);
  };

  const { confirm } = useConfirm();

  // ── APPROVE PLANNING (CREATES / UPDATES PROJECT) ──────────────────
  const handleApprovePlanning = async () => {
    if (!selectedPlanningId) return;
    const isConfirmed = await confirm({
      title: 'Approve Planning & Execution',
      message: 'Are you sure you want to approve this plan? This will finalize dates and create or update the Project execution records.',
      confirmText: 'Approve Plan',
      type: 'success',
    });
    if (!isConfirmed) return;

    setIsSaving(true);
    try {
      const res = await apiRequest<{ project_id: number; action: string }>(
        `/planning/${selectedPlanningId}/approve`,
        { method: 'POST' }
      );

      if (res.success && res.data) {
        showSuccess(
          res.data.action === 'created'
            ? 'Plan approved! New Project created automatically.'
            : 'Plan approved! Existing Project updated with approved schedule.'
        );
        fetchPlanningRecord(selectedPlanningId);
        // Navigate to project workspace
        onNavigate(`project/workspace/${res.data.project_id}/manage-work`);
      } else {
        showError(res.message || 'Approval failed');
      }
    } catch (e: any) {
      showError(e.message || 'An error occurred during approval');
    }
    setIsSaving(false);
  };

  // ── REJECT PLANNING ──────────────────────────────────────────────
  const handleRejectPlanning = async () => {
    if (!selectedPlanningId || !rejectionReason.trim()) {
      showError('Please provide a reason for rejection');
      return;
    }

    setIsSaving(true);
    try {
      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/reject`, {
        method: 'POST',
        body: JSON.stringify({ rejection_reason: rejectionReason.trim() }),
      });

      if (res.success && res.data) {
        setPlanningData(res.data);
        setIsRejectModalOpen(false);
        setRejectionReason('');
        showSuccess('Planning rejected');
      } else {
        showError(res.message || 'Rejection failed');
      }
    } catch (e: any) {
      showError('Failed to reject planning');
    }
    setIsSaving(false);
  };

  // ── APPLY QUOTATION CHANGES ───────────────────────────────────────
  const handleApplyQuotationChanges = async () => {
    if (!selectedPlanningId) return;
    setIsApplyingDiff(true);
    try {
      const res = await apiRequest<any>(`/planning/${selectedPlanningId}/apply-quotation-changes`, {
        method: 'POST',
      });

      if (res.success && res.data) {
        setPlanningData(res.data);
        setIsDiffModalOpen(false);
        showSuccess('Quotation changes synchronized into planning draft!');
      } else {
        showError(res.message || 'Failed to apply quotation changes');
      }
    } catch (e: any) {
      showError('Failed to apply quotation changes');
    }
    setIsApplyingDiff(false);
  };

  // Local State Update Handlers
  const handleUpdateWbsList = (updatedWbs: any[], updatedTasks?: any[]) => {
    const updated = {
      ...planningData,
      wbs: updatedWbs,
      ...(updatedTasks ? { tasks: updatedTasks } : {})
    };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleSyncSlabsToDisciplineBudget = () => {
    if (!planningData) return;
    const wbsList = planningData.wbs || [];
    const slabsList = planningData.payment_slabs || [];
    const totalDisciplineBudget = wbsList.reduce(
      (sum: number, w: any) => sum + Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0),
      0
    );

    if (totalDisciplineBudget <= 0) {
      showError('Discipline budget must be greater than 0 to sync payment slabs.');
      return;
    }

    const curSym = planningData.currency_symbol || planningData.currency_code || 'AED';
    const subtotal = Number(planningData.quotation_subtotal || planningData.subtotal_amount || totalDisciplineBudget);
    const taxAmt = Number(planningData.quotation_tax_amount || planningData.total_tax_amount || planningData.tax_amount || 0);
    const discAmt = Number(planningData.quotation_discount || planningData.discount_amount || 0);
    const grandTotal = Number(planningData.quotation_total || planningData.total_budget || (subtotal - discAmt + taxAmt));

    const updatedSlabs = slabsList.map((s: any) => {
      const pct = Number(s.percentage || 0);
      const baseAmt = Number(((pct * totalDisciplineBudget) / 100).toFixed(2));
      const slabTax = Number(((pct * taxAmt) / 100).toFixed(2));
      const slabDisc = Number(((pct * discAmt) / 100).toFixed(2));
      const billedAmt = Number(((pct * grandTotal) / 100).toFixed(2));
      return {
        ...s,
        base_amount: baseAmt,
        calculated_amount: billedAmt > 0 ? billedAmt : baseAmt,
        tax_amount: slabTax,
        discount_amount: slabDisc,
      };
    });

    const updated = {
      ...planningData,
      total_budget: totalDisciplineBudget,
      payment_slabs: updatedSlabs,
    };
    setPlanningData(updated);
    handleSaveDraft(updated);
    showSuccess(`Payment slabs synchronized to Discipline Base Budget: ${curSym} ${totalDisciplineBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}`);
  };

  // Sync execution tasks to match parent discipline budgets exactly
  const handleSyncTasksToDisciplineBudget = () => {
    if (!planningData) return;
    const wbsList = planningData.wbs || [];
    const currentTasks = planningData.tasks || [];
    const updatedTasks: any[] = [];

    for (const w of wbsList) {
      const wbsBudget = Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0);
      const childTasks = currentTasks.filter((t: any) => t.planning_wbs_id === w.id);
      const dur = Number(w.duration || 5);

      if (childTasks.length === 0) {
        // Automatically add execution task
        updatedTasks.push({
          id: undefined,
          planning_wbs_id: w.id,
          wbs_name: w.wbs_name || 'Discipline',
          task_name: `Execute ${w.wbs_name || 'Discipline Work'}`,
          task_code: `TSK-${w.wbs_code || w.id}-01`,
          priority: 'medium',
          status: 'pending',
          start_date: w.start_date || null,
          end_date: w.end_date || null,
          duration: dur,
          planned_hours: dur * 8,
          budget_amount: wbsBudget,
          planned_labour_cost: wbsBudget,
          planned_material_cost: 0,
          planned_other_cost: 0,
        });
      } else if (childTasks.length === 1) {
        const t = childTasks[0];
        updatedTasks.push({
          ...t,
          budget_amount: wbsBudget,
          planned_labour_cost: wbsBudget,
          duration: Number(t.duration || dur),
          planned_hours: Number(t.duration || dur) * 8,
          start_date: t.start_date || w.start_date,
          end_date: t.end_date || w.end_date,
        });
      } else {
        const existingSum = childTasks.reduce((sum: number, t: any) => sum + Number(t.budget_amount || t.planned_labour_cost || 0), 0);
        childTasks.forEach((t: any) => {
          let allocated: number;
          if (existingSum > 0) {
            const currentCost = Number(t.budget_amount || t.planned_labour_cost || 0);
            allocated = Number(((currentCost / existingSum) * wbsBudget).toFixed(2));
          } else {
            allocated = Number((wbsBudget / childTasks.length).toFixed(2));
          }
          updatedTasks.push({
            ...t,
            budget_amount: allocated,
            planned_labour_cost: allocated,
            duration: Number(t.duration || 1),
            planned_hours: Number(t.duration || 1) * 8,
          });
        });
      }
    }

    const unlinkedTasks = currentTasks.filter((t: any) => !wbsList.some((w: any) => w.id === t.planning_wbs_id));
    const allTasks = [...updatedTasks, ...unlinkedTasks];

    const updated = {
      ...planningData,
      tasks: allTasks,
    };
    setPlanningData(updated);
    handleSaveDraft(updated);
    showSuccess(`Task execution budgets matched 100% to Discipline Budget!`);
  };

  const handleSyncAllBudgets = () => {
    handleSyncTasksToDisciplineBudget();
    handleSyncSlabsToDisciplineBudget();
  };

  const handleUpdateTasksList = (updatedTasks: any[]) => {
    const updated = { ...planningData, tasks: updatedTasks };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleUpdateDependencies = (updatedDeps: any[]) => {
    const updated = { ...planningData, dependencies: updatedDeps };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleUpdateLabourList = (updatedLabour: any[]) => {
    const updated = { ...planningData, labour: updatedLabour };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleUpdateMaterialsList = (updatedMaterials: any[]) => {
    const updated = { ...planningData, materials: updatedMaterials };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleUpdateTermsList = (updatedTerms: any[]) => {
    const updated = { ...planningData, terms_snapshots: updatedTerms };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  const handleUpdatePaymentSlabs = (updatedSlabs: any[]) => {
    const updated = { ...planningData, payment_slabs: updatedSlabs };
    setPlanningData(updated);
    handleSaveDraft(updated);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', paddingBottom: '3rem' }}>
      {selectedPlanningId ? (
        <>
          {isLoading || !planningData ? (
            <div style={{ padding: '4rem' }}>
              <LoadingSpinner />
            </div>
          ) : (
            <>
              {/* Header Bar */}
              <PlanningHeader
                planning={planningData}
                activeTab={activeTab}
                setActiveTab={setActiveTab}
                onBack={handleBackToList}
                onSaveDraft={() => handleSaveDraft()}
                onRecalculate={handleRecalculateSchedule}
                onValidate={handleValidate}
                onSubmit={handleSubmitPlanning}
                onApprove={handleApprovePlanning}
                onReject={() => setIsRejectModalOpen(true)}
                onOpenDiffModal={() => setIsDiffModalOpen(true)}
                onSyncSlabs={handleSyncSlabsToDisciplineBudget}
                onSyncTasks={handleSyncTasksToDisciplineBudget}
                onSyncAllBudgets={handleSyncAllBudgets}
                onOpenPdfModal={handleOpenPdfModal}
                isSaving={isSaving}
                isAdminOrManager={isAdminOrManager}
              />

              {/* Active Tab Content */}
              <div style={{ flex: 1 }}>
                {activeTab === 'overview' && (
                  <PlanningOverviewTab planning={planningData} onNavigateTab={setActiveTab} />
                )}
                {activeTab === 'wbs' && (
                  <PlanningWbsTab
                    planning={planningData}
                    onUpdateWbsList={handleUpdateWbsList}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'tasks' && (
                  <PlanningTasksTab
                    planning={planningData}
                    onUpdateTasksList={handleUpdateTasksList}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'dependencies' && (
                  <PlanningDependenciesTab
                    planning={planningData}
                    onUpdateDependencies={handleUpdateDependencies}
                    onRecalculateSchedule={handleRecalculateSchedule}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'labour' && (
                  <PlanningLabourTab
                    planning={planningData}
                    onUpdateLabourList={handleUpdateLabourList}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'materials' && (
                  <PlanningMaterialsTab
                    planning={planningData}
                    onUpdateMaterialsList={handleUpdateMaterialsList}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'slabs' && (
                  <PlanningPaymentSlabsTab
                    planning={planningData}
                    onUpdatePaymentSlabs={handleUpdatePaymentSlabs}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'terms' && (
                  <PlanningTermsTab
                    planning={planningData}
                    onUpdateTermsList={handleUpdateTermsList}
                    isReadOnly={planningData.status === 'approved'}
                  />
                )}
                {activeTab === 'calendar' && <PlanningCalendarTab planning={planningData} />}
                {activeTab === 'gantt' && <PlanningGanttTab planning={planningData} />}
                {activeTab === 'revisions' && <PlanningRevisionsTab planning={planningData} />}
              </div>

              {/* Validation Modal */}
              <PlanningValidationModal
                isOpen={isValidationModalOpen}
                onClose={() => setIsValidationModalOpen(false)}
                validationResult={validationResult}
                onNavigateTab={setActiveTab}
                onSubmitPlanning={handleSubmitPlanning}
              />

              {/* Quotation Diff Modal */}
              <PlanningQuotationDiffModal
                isOpen={isDiffModalOpen}
                onClose={() => setIsDiffModalOpen(false)}
                diffs={planningData.quotation_changes?.diffs || []}
                onApplyChanges={handleApplyQuotationChanges}
                isApplying={isApplyingDiff}
              />

              {/* Reject Planning Modal */}
              <Modal
                isOpen={isRejectModalOpen}
                onClose={() => setIsRejectModalOpen(false)}
                title="Reject Planning Draft"
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  <p style={{ margin: 0, fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
                    Please provide constructive feedback or reasons for rejecting this planning draft so the planner can revise and resubmit.
                  </p>
                  <div>
                    <label className="form-label">Rejection Reason / Feedback *</label>
                    <textarea
                      className="form-input"
                      rows={4}
                      placeholder="e.g., Dates exceed client milestone window; please compress Foundation duration to 10 days."
                      value={rejectionReason}
                      onChange={(e) => setRejectionReason(e.target.value)}
                    />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '0.5rem' }}>
                    <Button variant="secondary" onClick={() => setIsRejectModalOpen(false)}>
                      Cancel
                    </Button>
                    <Button variant="secondary" onClick={handleRejectPlanning} style={{ color: 'var(--danger)', borderColor: 'rgba(239, 68, 68, 0.3)' }}>
                      Confirm Rejection
                    </Button>
                  </div>
                </div>
              </Modal>

              {/* Updated Planning Quotation PDF Preview Modal (Discipline Quotation Templates) */}
              <Modal
                isOpen={isPdfModalOpen}
                onClose={() => setIsPdfModalOpen(false)}
                title="Planning Quotation PDF (Discipline Template Format)"
                size="xl"
              >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flex: 1, minWidth: '240px' }}>
                      <label className="form-label" style={{ margin: 0, whiteSpace: 'nowrap' }}>Discipline Template:</label>
                      <select
                        className="form-select"
                        value={selectedPdfTplId}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedPdfTplId(val);
                          loadPlanningPdf(val || undefined);
                        }}
                        style={{ maxWidth: '320px' }}
                      >
                        <option value="">Default Quotation Format</option>
                        {formatTemplates.map((tpl: any) => (
                          <option key={tpl.id} value={String(tpl.id)}>
                            {tpl.template_name} ({tpl.layout_variant || 'standard'})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div style={{ display: 'flex', gap: '0.5rem' }}>
                      <Button
                        variant="secondary"
                        onClick={handleDownloadPlanningPdf}
                        disabled={!pdfUrl || pdfLoading}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        <Download size={14} /> Download PDF
                      </Button>
                      <Button
                        variant="primary"
                        onClick={() => pdfIframeRef.current?.contentWindow?.print()}
                        disabled={!pdfUrl || pdfLoading}
                        style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        <Printer size={14} /> Print
                      </Button>
                    </div>
                  </div>

                  {pdfLoading ? (
                    <div style={{ padding: '4rem', display: 'flex', justifyContent: 'center' }}>
                      <LoadingSpinner />
                    </div>
                  ) : pdfUrl ? (
                    <iframe
                      ref={pdfIframeRef}
                      src={pdfUrl}
                      title="Planning Quotation PDF Preview"
                      style={{ width: '100%', height: '70vh', border: '1px solid var(--border-color)', borderRadius: '8px', background: '#fff' }}
                    />
                  ) : (
                    <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
                      Unable to load PDF preview.
                    </div>
                  )}
                </div>
              </Modal>
            </>
          )}
        </>
      ) : (
        <PlanningListTab onSelect={handleSelectPlanning} />
      )}
    </div>
  );
};
