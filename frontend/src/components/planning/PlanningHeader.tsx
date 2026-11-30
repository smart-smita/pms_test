import React, { useRef, useState, useEffect } from 'react';
import {
  FileText,
  Calendar,
  Layers,
  Save,
  RefreshCcw,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  ArrowLeft,
  Clock,
  DollarSign,
  Briefcase,
  History,
  ShieldAlert,
  FolderKanban,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { useModuleFilter } from '../../context/ModuleFilterContext';
import { useWorkCategory } from '../../context/WorkCategoryContext';

interface PlanningHeaderProps {
  planning: any;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onBack: () => void;
  onSaveDraft: () => void;
  onRecalculate: () => void;
  onValidate: () => void;
  onSubmit: () => void;
  onApprove: () => void;
  onReject: () => void;
  onOpenDiffModal: () => void;
  onSyncSlabs?: () => void;
  onSyncTasks?: () => void;
  onSyncAllBudgets?: () => void;
  isSaving: boolean;
  isAdminOrManager: boolean;
}

export const PlanningHeader: React.FC<PlanningHeaderProps> = ({
  planning,
  activeTab,
  setActiveTab,
  onBack,
  onSaveDraft,
  onRecalculate,
  onValidate,
  onSubmit,
  onApprove,
  onReject,
  onOpenDiffModal,
  onSyncSlabs,
  onSyncTasks,
  onSyncAllBudgets,
  isSaving,
  isAdminOrManager,
}) => {
  const hasQuotationChanges = planning.quotation_changes?.has_changes;
  const diffCount = planning.quotation_changes?.diffs?.length || 0;

  const { moduleFilter } = useModuleFilter();
  const { clientModuleConfiguration } = useWorkCategory();

  const isDisciplineOnly =
    planning.quotation_type === 'discipline' ||
    planning.module_type === 'discipline' ||
    moduleFilter === 'discipline' ||
    clientModuleConfiguration === 'discipline_only';

  const isLabourOnly =
    planning.quotation_type === 'labour' ||
    planning.module_type === 'labour' ||
    moduleFilter === 'labour' ||
    clientModuleConfiguration === 'labour_only';

  const curSym = planning.currency_symbol || planning.currency_code || 'AED';

  const tabs = isDisciplineOnly
    ? [
        { id: 'overview', label: 'Overview', icon: <FileText size={15} /> },
        { id: 'wbs', label: 'Discipline Planning', icon: <Layers size={15} /> },
        { id: 'tasks', label: 'Task Planning', icon: <Briefcase size={15} /> },
        { id: 'dependencies', label: 'Dependencies', icon: <History size={15} /> },
        { id: 'slabs', label: 'Payment Slabs & Milestones', icon: <DollarSign size={15} /> },
        { id: 'terms', label: 'Terms & Conditions', icon: <FileText size={15} /> },
        { id: 'calendar', label: 'Calendar Rules', icon: <Calendar size={15} /> },
        { id: 'gantt', label: 'Interactive Gantt', icon: <Calendar size={15} /> },
        { id: 'revisions', label: 'Change History', icon: <History size={15} /> },
      ]
    : isLabourOnly
    ? [
        { id: 'overview', label: 'Overview', icon: <FileText size={15} /> },
        { id: 'wbs', label: 'Work Breakdown (WBS)', icon: <Layers size={15} /> },
        { id: 'tasks', label: 'Task Planning', icon: <Briefcase size={15} /> },
        { id: 'dependencies', label: 'Dependencies', icon: <History size={15} /> },
        { id: 'labour', label: 'Labour Roles & Crew', icon: <Briefcase size={15} /> },
        { id: 'slabs', label: 'Payment Slabs & Milestones', icon: <DollarSign size={15} /> },
        { id: 'terms', label: 'Terms & Conditions', icon: <FileText size={15} /> },
        { id: 'calendar', label: 'Calendar Rules', icon: <Calendar size={15} /> },
        { id: 'gantt', label: 'Interactive Gantt', icon: <Calendar size={15} /> },
        { id: 'revisions', label: 'Change History', icon: <History size={15} /> },
      ]
    : [
        { id: 'overview', label: 'Overview', icon: <FileText size={15} /> },
        { id: 'wbs', label: 'Work Breakdown (WBS)', icon: <Layers size={15} /> },
        { id: 'tasks', label: 'Task Planning', icon: <Briefcase size={15} /> },
        { id: 'dependencies', label: 'Dependencies', icon: <History size={15} /> },
        { id: 'labour', label: 'Labour', icon: <Briefcase size={15} /> },
        { id: 'materials', label: 'Materials', icon: <Layers size={15} /> },
        { id: 'slabs', label: 'Payment Slabs & Milestones', icon: <DollarSign size={15} /> },
        { id: 'terms', label: 'Terms & Conditions', icon: <FileText size={15} /> },
        { id: 'calendar', label: 'Calendar Rules', icon: <Calendar size={15} /> },
        { id: 'gantt', label: 'Interactive Gantt', icon: <Calendar size={15} /> },
        { id: 'revisions', label: 'Change History', icon: <History size={15} /> },
      ];

  const tabsScrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(false);

  const checkScrollability = () => {
    if (tabsScrollRef.current) {
      const { scrollLeft, scrollWidth, clientWidth } = tabsScrollRef.current;
      setCanScrollLeft(scrollLeft > 4);
      setCanScrollRight(scrollLeft + clientWidth < scrollWidth - 4);
    }
  };

  useEffect(() => {
    checkScrollability();
    const handleResize = () => checkScrollability();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [tabs]);

  const handleScroll = (direction: 'left' | 'right') => {
    if (tabsScrollRef.current) {
      const distance = 240;
      tabsScrollRef.current.scrollBy({
        left: direction === 'left' ? -distance : distance,
        behavior: 'smooth',
      });
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', marginBottom: '1.5rem' }}>
      {/* ── QUOTATION CHANGE DETECTION ALERT BANNER ──────────────────── */}
      {hasQuotationChanges && (
        <div
          style={{
            background: 'linear-gradient(135deg, rgba(245, 158, 11, 0.15) 0%, rgba(217, 119, 6, 0.25) 100%)',
            border: '1px solid rgba(245, 158, 11, 0.4)',
            borderRadius: '10px',
            padding: '0.85rem 1.25rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
            <AlertTriangle size={20} color="var(--warning)" />
            <div>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                Quotation Has Changed ({diffCount} differences detected)
              </span>
              <p style={{ margin: '0.1rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                The commercial quotation was modified after this planning draft was created. Review diffs and selectively apply.
              </p>
            </div>
          </div>
          <Button
            variant="secondary"
            onClick={onOpenDiffModal}
            style={{
              borderColor: 'var(--warning)',
              color: 'var(--warning)',
              display: 'flex',
              alignItems: 'center',
              gap: '0.4rem',
              fontSize: '0.82rem',
              padding: '0.4rem 0.8rem',
            }}
          >
            <History size={14} /> Review Quotation Differences
          </Button>
        </div>
      )}

      {/* ── TOP INFO & ACTION BAR ────────────────────────────────────── */}
      <div className="glass-card" style={{ padding: '1.25rem 1.5rem' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '1rem',
          }}
        >
          {/* Left Title & Metadata */}
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '1rem' }}>
            <Button
              variant="secondary"
              onClick={onBack}
              title="Back to Planning List"
              style={{ padding: '0.45rem', marginTop: '0.2rem' }}
            >
              <ArrowLeft size={16} />
            </Button>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.6rem' }}>
                <h1 style={{ fontSize: '1.35rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                  Planning: {planning.quotation_code}
                </h1>
                <Badge
                  variant={
                    planning.status === 'approved'
                      ? 'success'
                      : planning.status === 'in_review'
                      ? 'warning'
                      : planning.status === 'rejected'
                      ? 'danger'
                      : 'neutral'
                  }
                >
                  {planning.status?.replace('_', ' ').toUpperCase()}
                </Badge>
                <Badge variant="info">v{planning.version || 1}.0</Badge>
              </div>

              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '1.25rem',
                  marginTop: '0.5rem',
                  fontSize: '0.85rem',
                  color: 'var(--text-secondary)',
                }}
              >
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>Customer:</strong>{' '}
                  {planning.customer_name} ({planning.customer_code})
                </div>
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>Project:</strong>{' '}
                  {planning.project_name || planning.new_project_name || 'New Project Auto-Creation'}
                </div>
                {planning.project_type_name && (
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>Type:</strong>{' '}
                    {planning.project_type_name}
                  </div>
                )}
                <div>
                  <strong style={{ color: 'var(--text-primary)' }}>Timeline:</strong>{' '}
                  {planning.start_date ? String(planning.start_date).split('T')[0] : 'TBD'} →{' '}
                  {planning.end_date ? String(planning.end_date).split('T')[0] : 'TBD'}{' '}
                  <span style={{ color: 'var(--accent-primary)', fontWeight: 600 }}>
                    ({planning.total_duration || 0} Working Days)
                  </span>
                </div>
                {isDisciplineOnly ? (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>Subtotal:</strong>{' '}
                      <span>{curSym} {Number(planning.quotation_subtotal || planning.subtotal_amount || planning.total_budget || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    {Number(planning.quotation_discount || planning.discount_amount || 0) > 0 && (
                      <div style={{ color: 'var(--danger)' }}>
                        <strong>Discount:</strong> -{curSym} {Number(planning.quotation_discount || planning.discount_amount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </div>
                    )}
                    <div>
                      <strong style={{ color: 'var(--text-primary)' }}>Tax:</strong>{' '}
                      <span>+{curSym} {Number(planning.quotation_tax_amount || planning.total_tax_amount || planning.tax_amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div style={{ background: 'rgba(34, 197, 94, 0.1)', padding: '0.2rem 0.5rem', borderRadius: '4px' }}>
                      <strong style={{ color: 'var(--text-primary)' }}>Total Planned Budget:</strong>{' '}
                      <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                        {curSym} {Number(planning.quotation_total || planning.total_budget || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                ) : (
                  <div>
                    <strong style={{ color: 'var(--text-primary)' }}>Planned Budget:</strong>{' '}
                    <span style={{ color: 'var(--success)', fontWeight: 700 }}>
                      {curSym} {Number(planning.total_budget || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Action Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
            <Button
              variant="secondary"
              onClick={onRecalculate}
              disabled={isSaving || planning.status === 'approved'}
              title="Recalculate dependencies, working days & date roll-ups"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
            >
              <RefreshCcw size={14} /> Recalculate
            </Button>

            <Button
              variant="secondary"
              onClick={onValidate}
              title="Validate completeness, dates, and dependencies"
              style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
            >
              <ShieldAlert size={14} /> Validate
            </Button>

            {planning.status !== 'approved' && (
              <Button
                variant="secondary"
                onClick={onSaveDraft}
                disabled={isSaving}
                title="Save current planning values as draft"
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
              >
                <Save size={14} /> {isSaving ? 'Saving...' : 'Save Draft'}
              </Button>
            )}

            {planning.status === 'draft' && (
              <Button
                variant="primary"
                onClick={onSubmit}
                disabled={isSaving}
                style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.82rem' }}
              >
                <CheckCircle2 size={14} /> Submit for Review
              </Button>
            )}

            {isAdminOrManager && (planning.status === 'in_review' || planning.status === 'draft') && (
              <>
                <Button
                  variant="primary"
                  onClick={onApprove}
                  disabled={isSaving}
                  style={{
                    background: 'var(--success)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.82rem',
                  }}
                >
                  <CheckCheck size={14} /> Approve & Create/Update Project
                </Button>

                <Button
                  variant="secondary"
                  onClick={onReject}
                  disabled={isSaving}
                  style={{
                    color: 'var(--danger)',
                    borderColor: 'rgba(239, 68, 68, 0.3)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.4rem',
                    fontSize: '0.82rem',
                  }}
                >
                  <XCircle size={14} /> Reject
                </Button>
              </>
            )}
          </div>
        </div>

        {/* ── 3-WAY PLANNING AMOUNT RECONCILIATION BAR ──────────────────── */}
        {(() => {
          const wbsList = planning.wbs || [];
          const tasksList = planning.tasks || [];
          const slabsList = planning.payment_slabs || [];

          // 1. Total Discipline Budget
          const totalDisciplineBudget = wbsList.reduce((sum: number, w: any) => {
            return sum + Number(w.budget_amount || (Number(w.planned_quantity || 1) * Number(w.rate || 0)) || 0);
          }, 0);

          // 2. Total Tasks Budget
          const totalTasksBudget = tasksList.reduce((sum: number, t: any) => {
            const taskCost = Number(t.budget_amount ?? (Number(t.planned_labour_cost || 0) + Number(t.planned_material_cost || 0) + Number(t.planned_other_cost || 0)));
            return sum + taskCost;
          }, 0);

          // 3. Total Payment Slabs
          const totalSlabsAmount = slabsList.reduce((sum: number, s: any) => {
            return sum + Number(s.calculated_amount || s.fixed_amount || 0);
          }, 0);

          const tasksDiff = Math.abs(totalDisciplineBudget - totalTasksBudget);
          const isTasksBalanced = tasksList.length === 0 || tasksDiff < 1.0;
          const slabsDiff = Math.abs(totalDisciplineBudget - totalSlabsAmount);
          const isSlabsBalanced = slabsList.length === 0 || slabsDiff < 1.0;
          const isFullyBalanced = isTasksBalanced && isSlabsBalanced;

          return (
            <div
              style={{
                marginTop: '1rem',
                padding: '0.85rem 1.15rem',
                borderRadius: '8px',
                background: isFullyBalanced
                  ? 'rgba(16, 185, 129, 0.06)'
                  : 'rgba(245, 158, 11, 0.08)',
                border: isFullyBalanced
                  ? '1px solid rgba(16, 185, 129, 0.25)'
                  : '1px solid rgba(245, 158, 11, 0.35)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '0.85rem',
              }}
            >
              {/* Amounts summary pills */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '1.25rem', flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Layers size={16} color="var(--accent-primary)" />
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Discipline Budget:</span>
                  <strong style={{ fontSize: '0.92rem', color: 'var(--text-primary)' }}>
                    {curSym} {totalDisciplineBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                <span style={{ color: 'var(--border-color)' }}>•</span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Briefcase size={16} color="#6366f1" />
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Tasks Budget:</span>
                  <strong style={{ fontSize: '0.92rem', color: isTasksBalanced ? 'var(--text-primary)' : 'var(--warning)' }}>
                    {curSym} {totalTasksBudget.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>

                <span style={{ color: 'var(--border-color)' }}>•</span>

                <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <DollarSign size={16} color="#10b981" />
                  <span style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Slabs Total:</span>
                  <strong style={{ fontSize: '0.92rem', color: isSlabsBalanced ? 'var(--text-primary)' : 'var(--warning)' }}>
                    {curSym} {totalSlabsAmount.toLocaleString(undefined, { minimumFractionDigits: 2 })}
                  </strong>
                </div>
              </div>

              {/* Status pill & reconciliation indicator */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                {isFullyBalanced ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.35rem',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      color: '#10b981',
                      background: 'rgba(16, 185, 129, 0.12)',
                      padding: '0.25rem 0.65rem',
                      borderRadius: '12px',
                    }}
                  >
                    <CheckCircle2 size={13} /> Amounts 100% Matched
                  </span>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                    {!isTasksBalanced && (
                      <span
                        style={{
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          color: '#d97706',
                          background: 'rgba(245, 158, 11, 0.12)',
                          padding: '0.25rem 0.55rem',
                          borderRadius: '12px',
                        }}
                      >
                        Tasks Delta: {curSym} {(totalDisciplineBudget - totalTasksBudget).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                      </span>
                    )}
                    {!isSlabsBalanced && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                        <span
                          style={{
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            color: '#d97706',
                            background: 'rgba(245, 158, 11, 0.12)',
                            padding: '0.25rem 0.55rem',
                            borderRadius: '12px',
                          }}
                        >
                          Slabs Delta: {curSym} {(totalDisciplineBudget - totalSlabsAmount).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                        </span>
                        {onSyncSlabs && (
                          <Button
                            variant="secondary"
                            onClick={onSyncSlabs}
                            title="Recalculate payment slab amounts from Discipline Budget"
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.2rem 0.55rem',
                              background: 'rgba(245, 158, 11, 0.15)',
                              borderColor: '#f59e0b',
                              color: '#b45309',
                              fontWeight: 600,
                            }}
                          >
                            Sync Slabs
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })()}

        {/* ── TABS NAVIGATION BAR ────────────────────────────────────── */}
        <div className="procurement-tabs-wrapper" style={{ marginTop: '1.25rem', marginBottom: 0, position: 'relative' }}>
          {canScrollLeft && (
            <button
              type="button"
              onClick={() => handleScroll('left')}
              className="procurement-scroll-btn left"
              title="Scroll tabs left"
              aria-label="Scroll tabs left"
            >
              <ChevronLeft size={16} />
            </button>
          )}

          <div
            ref={tabsScrollRef}
            onScroll={checkScrollability}
            className="procurement-tabs-track no-scrollbar"
            style={{
              border: 'none',
              background: 'var(--bg-secondary)',
              padding: '0.25rem 0.35rem',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'nowrap',
              overflowX: 'auto',
              scrollbarWidth: 'none',
              msOverflowStyle: 'none',
              width: '100%',
              minWidth: 0,
            }}
          >
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`procurement-tab-btn ${isActive ? 'active' : ''}`}
                  style={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {canScrollRight && (
            <button
              type="button"
              onClick={() => handleScroll('right')}
              className="procurement-scroll-btn right"
              title="Scroll tabs right"
              aria-label="Scroll tabs right"
            >
              <ChevronRight size={16} />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
