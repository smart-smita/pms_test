import React, { useState, useEffect } from 'react';
import { useWorkCategory, ClientModuleConfiguration } from '../context/WorkCategoryContext';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../services/api';
import { Button } from '../components/common/Button';
import { Modal } from '../components/common/Modal';
import { showSuccess, showError } from '../utils/toast';
import { 
  Package, 
  Users, 
  Layers, 
  CheckCircle, 
  AlertTriangle, 
  ShieldAlert, 
  Save, 
  RotateCcw, 
  Info,
  Clock,
  Sparkles,
  Server
} from 'lucide-react';

interface ImpactStats {
  target: string;
  laboursCount: number;
  pendingTimesheetsCount: number;
  unpaidLabourPaymentsCount: number;
  materialsCount: number;
  pendingPurchaseOrdersCount: number;
  pendingIndentsCount: number;
  disciplineTemplatesCount: number;
  disciplineQuotationsCount: number;
  pendingMilestoneSlabsCount: number;
}

export const WorkCategorySettings: React.FC = () => {
  const { user } = useAuth();
  const isSuperAdmin = user?.role_name === 'Super Admin' || (user as any)?.role_id === 4 || user?.employee_code === 'SUPERADMIN001';
  const { 
    clientModuleConfiguration, 
    updateClientModuleConfiguration, 
    isLoading 
  } = useWorkCategory();

  // Local selected configuration state (Mutually exclusive: 4 options)
  const [selectedConfig, setSelectedConfig] = useState<ClientModuleConfiguration>(
    clientModuleConfiguration || 'all_modules'
  );

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [impactStats, setImpactStats] = useState<ImpactStats | null>(null);
  const [isLoadingImpact, setIsLoadingImpact] = useState(false);

  useEffect(() => {
    if (clientModuleConfiguration) {
      setSelectedConfig(clientModuleConfiguration);
    }
  }, [clientModuleConfiguration]);

  const hasUnsavedChanges = selectedConfig !== clientModuleConfiguration;

  const handleCancel = () => {
    setSelectedConfig(clientModuleConfiguration || 'all_modules');
  };

  const handleOpenConfirmation = async () => {
    if (!hasUnsavedChanges) return;

    // Fetch impact stats for Superadmin safety preview
    setIsLoadingImpact(true);
    try {
      const res = await apiRequest<ImpactStats>('/settings/work-category/impact');
      if (res.success && res.data) {
        setImpactStats(res.data);
      }
    } catch (err) {
      console.error('Failed to fetch category impact:', err);
    } finally {
      setIsLoadingImpact(false);
    }

    setIsConfirmModalOpen(true);
  };

  const handleConfirmSave = async () => {
    setIsSubmitting(true);
    try {
      const res = await updateClientModuleConfiguration(selectedConfig);
      setIsSubmitting(false);
      setIsConfirmModalOpen(false);

      if (res.success) {
        showSuccess(res.message || 'Client installation module configuration updated successfully.');
        // Notify application components
        window.dispatchEvent(new CustomEvent('moduleConfigurationChanged', { detail: selectedConfig }));
      } else {
        showError(res.message || 'Failed to update client module configuration.');
      }
    } catch (err: any) {
      setIsSubmitting(false);
      setIsConfirmModalOpen(false);
      showError(err.message || 'Failed to update client module configuration.');
    }
  };

  if (!isSuperAdmin) {
    return (
      <div className="glass-card" style={{ padding: '2.5rem', textAlign: 'center', maxWidth: '640px', margin: '2rem auto', borderRadius: '12px', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
        <ShieldAlert size={48} color="#ef4444" style={{ margin: '0 auto 1rem auto' }} />
        <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
          Access Restricted
        </h2>
        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', lineHeight: 1.5 }}>
          Only <strong>Superadmin</strong> has authorization to view or configure Client Installation Modules. 
          Client company administrators, project managers, and field staff cannot modify global installation settings.
        </p>
      </div>
    );
  }

  const options: Array<{
    key: ClientModuleConfiguration;
    title: string;
    badge: string;
    icon: any;
    color: string;
    bgHover: string;
    description: string;
    features: string[];
  }> = [
    {
      key: 'labour_only',
      title: '1. Labour Only',
      badge: 'Workforce Installation',
      icon: Users,
      color: '#10b981',
      bgHover: 'rgba(16, 185, 129, 0.08)',
      description: 'Configures this client installation exclusively for workforce management, labour timesheets, contractor tracking, and labour wage billing.',
      features: [
        'Labour Masters, Workforce Registers, Contractors',
        'Daily Timesheets & Attendance Logs',
        'Labour Costing & Wage Disbursements',
        'Labour Invoices & Receipts',
        'Materials & Discipline modules are completely hidden',
      ],
    },
    {
      key: 'materials_only',
      title: '2. Materials Only',
      badge: 'Supply Chain Installation',
      icon: Package,
      color: '#f59e0b',
      bgHover: 'rgba(245, 158, 11, 0.08)',
      description: 'Configures this client installation exclusively for materials catalog, procurement indents, purchase orders (PO), goods receipt notes (GRN), and inventory stock ledger.',
      features: [
        'Material Masters, Categories, Suppliers/Vendors',
        'Procurement Indents & Purchase Orders (PO)',
        'Goods Receipt Notes (GRN) & Stock Ledger',
        'Material Issues & Consumption Billing',
        'Labour & Discipline modules are completely hidden',
      ],
    },
    {
      key: 'discipline_only',
      title: '3. Discipline Only',
      badge: 'Turnkey Contracting Installation',
      icon: Layers,
      color: '#6366f1',
      bgHover: 'rgba(99, 102, 241, 0.08)',
      description: 'Configures this client installation exclusively for multi-discipline turnkey contracting, payment slabs, discipline WBS, task progress logs, and commercial progress invoices.',
      features: [
        'Discipline Quotation Templates & Format Templates',
        'Milestone Payment Slabs & Schedulers',
        'Discipline WBS, Scope Packages & Task Budgets',
        'Monthly RA Bills, Yearly Invoices & Customer Vouchers',
        'Labour & Materials modules are completely hidden',
      ],
    },
    {
      key: 'all_modules',
      title: '4. All Modules (Labour + Materials + Discipline)',
      badge: 'Full PMS Enterprise Suite',
      icon: CheckCircle,
      color: '#2563eb',
      bgHover: 'rgba(37, 99, 235, 0.08)',
      description: 'Enables all three independent modules simultaneously. Users can navigate between modules or operate unified multi-trade projects without cross-module logic mixing.',
      features: [
        'Full access to Labour, Materials, and Discipline modules',
        'Dedicated Module Switcher in navigation',
        'Supports single-type or multi-discipline combined projects',
        'Preserves isolated costing and billing workflows per module',
      ],
    },
  ];

  return (
    <div style={{ maxWidth: '1080px', margin: '0 auto', paddingBottom: '3rem' }}>
      {/* Header Banner */}
      <div className="glass-card" style={{ padding: '1.75rem', borderRadius: '12px', marginBottom: '1.5rem', background: 'var(--bg-card)', border: '1px solid var(--border-color)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 700, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Server size={24} color="#6366f1" /> Client Installation Module Configuration
            </h2>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', marginTop: '0.4rem', maxWidth: '720px', lineHeight: 1.5 }}>
              Select which modules are available for this individual client installation. These four options are <strong>mutually exclusive</strong>.
              The selected configuration controls application navigation, permissions, and workflow availability across the entire client deployment.
            </p>
          </div>
          <div style={{
            background: 'rgba(99, 102, 241, 0.1)',
            border: '1px solid rgba(99, 102, 241, 0.25)',
            borderRadius: '8px',
            padding: '0.5rem 0.85rem',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: '#6366f1',
            display: 'flex',
            alignItems: 'center',
            gap: '0.4rem',
          }}>
            <Sparkles size={15} /> Active: {options.find(o => o.key === clientModuleConfiguration)?.title || 'All Modules'}
          </div>
        </div>
      </div>

      {/* Exactly FOUR Mutually Exclusive Configuration Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '1.25rem', marginBottom: '1.75rem' }}>
        {options.map((opt) => {
          const Icon = opt.icon;
          const isSelected = selectedConfig === opt.key;
          const isCurrentlyActive = clientModuleConfiguration === opt.key;

          return (
            <div
              key={opt.key}
              onClick={() => setSelectedConfig(opt.key)}
              style={{
                borderRadius: '12px',
                padding: '1.35rem',
                border: isSelected ? `2px solid ${opt.color}` : '1px solid var(--border-color)',
                background: isSelected ? opt.bgHover : 'var(--bg-card)',
                boxShadow: isSelected ? `0 4px 12px ${opt.color}25` : 'none',
                position: 'relative',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    background: `${opt.color}18`,
                    color: opt.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}>
                    <Icon size={22} />
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    {isCurrentlyActive && (
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: '#dcfce7',
                        color: '#15803d',
                      }}>
                        ACTIVE
                      </span>
                    )}
                    <div style={{
                      width: '18px',
                      height: '18px',
                      borderRadius: '50%',
                      border: `2px solid ${isSelected ? opt.color : 'var(--border-color)'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: isSelected ? opt.color : 'transparent',
                    }}>
                      {isSelected && <div style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#fff' }} />}
                    </div>
                  </div>
                </div>

                <div style={{ fontSize: '0.72rem', fontWeight: 600, color: opt.color, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {opt.badge}
                </div>
                <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: 'var(--text-primary)', margin: '0.2rem 0 0.5rem 0' }}>
                  {opt.title}
                </h3>
                <p style={{ color: 'var(--text-secondary)', fontSize: '0.82rem', lineHeight: 1.45, marginBottom: '0.85rem' }}>
                  {opt.description}
                </p>

                <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem', marginTop: '0.5rem' }}>
                  <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.35rem' }}>
                    Features & Permissions:
                  </div>
                  <ul style={{ margin: 0, paddingLeft: '1.1rem', fontSize: '0.75rem', color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                    {opt.features.map((f, i) => (
                      <li key={i}>{f}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div style={{ marginTop: '1rem', paddingTop: '0.75rem', borderTop: '1px dashed var(--border-color)', textAlign: 'right' }}>
                <span style={{ fontSize: '0.76rem', fontWeight: 600, color: isSelected ? opt.color : 'var(--text-secondary)' }}>
                  {isSelected ? '✓ Selected Configuration' : 'Click to Select'}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Save Bar */}
      <div 
        className="glass-card" 
        style={{ 
          padding: '1.25rem 1.5rem', 
          borderRadius: '12px', 
          background: 'var(--bg-card)', 
          border: '1px solid var(--border-color)',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '1rem',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
          <Info size={18} color="var(--text-secondary)" />
          <span style={{ fontSize: '0.85rem', color: 'var(--text-secondary)' }}>
            {hasUnsavedChanges ? (
              <span style={{ color: '#d97706', fontWeight: 600 }}>
                Pending change: Switching installation to <strong>{options.find(o => o.key === selectedConfig)?.title}</strong>
              </span>
            ) : (
              `Current configuration is saved and active across all client accounts.`
            )}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '0.75rem' }}>
          {hasUnsavedChanges && (
            <Button
              variant="outline"
              onClick={handleCancel}
              disabled={isSubmitting}
            >
              <RotateCcw size={15} style={{ marginRight: '6px' }} /> Reset
            </Button>
          )}

          <Button
            variant="primary"
            onClick={handleOpenConfirmation}
            disabled={!hasUnsavedChanges || isSubmitting}
            style={{
              background: hasUnsavedChanges ? '#6366f1' : 'var(--bg-tertiary)',
              color: hasUnsavedChanges ? '#ffffff' : 'var(--text-secondary)',
              border: 'none',
              fontWeight: 600,
            }}
          >
            <Save size={15} style={{ marginRight: '6px' }} /> Save Installation Configuration
          </Button>
        </div>
      </div>

      {/* Confirmation & Impact Modal */}
      <Modal
        isOpen={isConfirmModalOpen}
        onClose={() => setIsConfirmModalOpen(false)}
        title="Confirm Client Installation Configuration Change"
      >
        <div style={{ padding: '0.5rem 0' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.85rem', marginBottom: '1.25rem' }}>
            <AlertTriangle size={24} color="#d97706" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <h4 style={{ fontSize: '0.98rem', fontWeight: 700, margin: 0, color: 'var(--text-primary)' }}>
                Apply {options.find(o => o.key === selectedConfig)?.title}?
              </h4>
              <p style={{ fontSize: '0.85rem', color: 'var(--text-secondary)', marginTop: '0.35rem', lineHeight: 1.5 }}>
                This will immediately update navigation, forms, and permission routes for all users in this client installation.
                Disabled module records will remain safely preserved in the database.
              </p>
            </div>
          </div>

          {/* Impact Stats Preview */}
          {isLoadingImpact ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
              Calculating module records impact...
            </div>
          ) : impactStats && (
            <div style={{ background: 'var(--bg-primary)', padding: '1rem', borderRadius: '8px', marginBottom: '1.25rem', border: '1px solid var(--border-color)' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-primary)', marginBottom: '0.5rem' }}>
                Safe Preservation Summary:
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.5rem', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                <div>• Labour Records: <strong>{impactStats.laboursCount}</strong></div>
                <div>• Pending Timesheets: <strong>{impactStats.pendingTimesheetsCount}</strong></div>
                <div>• Material Catalog: <strong>{impactStats.materialsCount}</strong></div>
                <div>• Purchase Orders: <strong>{impactStats.pendingPurchaseOrdersCount}</strong></div>
                <div>• Discipline Quotations: <strong>{impactStats.disciplineQuotationsCount}</strong></div>
                <div>• Milestone Slabs: <strong>{impactStats.pendingMilestoneSlabsCount}</strong></div>
              </div>
              <div style={{ fontSize: '0.72rem', color: '#10b981', marginTop: '0.6rem', fontWeight: 600 }}>
                ✓ No existing records will be deleted or modified.
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.25rem' }}>
            <Button
              variant="outline"
              onClick={() => setIsConfirmModalOpen(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={handleConfirmSave}
              disabled={isSubmitting}
              style={{ background: '#6366f1', color: '#fff', border: 'none', fontWeight: 600 }}
            >
              {isSubmitting ? 'Applying Configuration...' : 'Confirm & Apply'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default WorkCategorySettings;
